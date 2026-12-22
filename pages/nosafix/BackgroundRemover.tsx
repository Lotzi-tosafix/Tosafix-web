import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  Scissors,
  Sparkles,
  Image as ImageIcon,
  Download,
  AlertCircle,
  RefreshCw,
  Zap,
  Wand2,
  Loader2,
  Check,
  Repeat,
  Copy,
  Columns2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';

type Action = 'remove-bg' | 'trim-only';
type QualityMode = 'fast' | 'pro';
type PreviewBg = 'checker-light' | 'checker-dark' | 'white' | 'black';
type ResultView = 'slider' | 'side-by-side';
type JobStage = 'idle' | 'queued' | 'processing' | 'downloading';

const BACKEND_BASE_URL = 'https://lotzi-fix-remover.hf.space';
const BACKEND_ASYNC_API_URL = `${BACKEND_BASE_URL}/api/remove-background/async`;
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 90;
const STEP_TIMEOUT_MS = 60_000;
const MAX_FILE_SIZE_MB = 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const CHECKER_LIGHT_CLASS =
  'bg-[#f3f4f6] bg-[linear-gradient(45deg,#d1d5db_25%,transparent_25%),linear-gradient(-45deg,#d1d5db_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d1d5db_75%),linear-gradient(-45deg,transparent_75%,#d1d5db_75%)] [background-size:20px_20px] [background-position:0_0,0_10px,10px_-10px,-10px_0px]';
const CHECKER_DARK_CLASS =
  'bg-[#1f2937] bg-[linear-gradient(45deg,#374151_25%,transparent_25%),linear-gradient(-45deg,#374151_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#374151_75%),linear-gradient(-45deg,transparent_75%,#374151_75%)] [background-size:20px_20px] [background-position:0_0,0_10px,10px_-10px,-10px_0px]';

const getPreviewBgClass = (bg: PreviewBg) => {
  switch (bg) {
    case 'checker-dark':
      return CHECKER_DARK_CLASS;
    case 'white':
      return 'bg-white';
    case 'black':
      return 'bg-black';
    default:
      return CHECKER_LIGHT_CLASS;
  }
};

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const BackgroundRemover: React.FC = () => {
  useToolTracker('background-remover');

  const { language } = useLanguage();
  const t = translations[language];

  const [action, setAction] = useState<Action>('remove-bg');
  const [qualityMode, setQualityMode] = useState<QualityMode>('fast');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [outputDims, setOutputDims] = useState<{ w: number; h: number } | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [jobStage, setJobStage] = useState<JobStage>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [elapsedOver10s, setElapsedOver10s] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker-light');
  const [resultView, setResultView] = useState<ResultView>('slider');
  const [sliderPos, setSliderPos] = useState<number>(50);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const isProcessingRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const cancelActiveJob = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const sendWarmupPing = useCallback(() => {
    try {
      fetch(`${BACKEND_BASE_URL}/`, {
        method: 'GET',
        cache: 'no-store',
      }).catch(() => {});
    } catch {
      // Ignore warm-up errors silently
    }
  }, []);

  // Silent warm-up ping on page entry so the Hugging Face backend wakes up early
  useEffect(() => {
    sendWarmupPing();
  }, [sendWarmupPing]);

  // Elapsed timer while processing
  useEffect(() => {
    if (!isProcessing) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isProcessing]);

  // Cleanup object URLs & abort pending fetch on unmount
  useEffect(() => {
    return () => {
      if (originalImageUrl) URL.revokeObjectURL(originalImageUrl);
    };
  }, [originalImageUrl]);

  useEffect(() => {
    return () => {
      if (processedImageUrl) URL.revokeObjectURL(processedImageUrl);
    };
  }, [processedImageUrl]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelActiveJob();
    };
  }, [cancelActiveJob]);

  const resetUI = () => {
    if (isProcessingRef.current) return;
    cancelActiveJob();
    if (imageInputRef.current) imageInputRef.current.value = '';
    setSelectedFile(null);
    setOriginalImageUrl(null);
    setProcessedImageUrl(null);
    setProcessedBlob(null);
    setOutputDims(null);
    setErrorMessage(null);
    setJobStage('idle');
    setElapsedOver10s(false);
    setSliderPos(50);
    setCopyState('idle');
  };

  const handleCancelProcessing = () => {
    cancelActiveJob();
    isProcessingRef.current = false;
    setIsProcessing(false);
    setJobStage('idle');
    setElapsedOver10s(false);
  };

  const validateImageFile = useCallback(
    (file: File): string | null => {
      const isRasterMime =
        file.type.startsWith('image/') && file.type !== 'image/svg+xml';
      const hasRasterExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(
        file.name
      );

      if (!isRasterMime && !(file.type === '' && hasRasterExt)) {
        return t.unsupportedFileType;
      }
      if (file.size === 0) {
        return t.unsupportedFileType;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return t.fileTooLarge(MAX_FILE_SIZE_MB);
      }
      return null;
    },
    [t]
  );

  const trimTransparency = (canvas: HTMLCanvasElement): HTMLCanvasElement => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    const { width, height } = canvas;
    let imageData: ImageData;
    try {
      imageData = ctx.getImageData(0, 0, width, height);
    } catch {
      return canvas;
    }

    const data = imageData.data;
    let top = height;
    let bottom = -1;
    let left = width;
    let right = -1;
    const alphaThreshold = 1;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = data[(y * width + x) * 4 + 3];
        if (alpha > alphaThreshold) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
    }

    if (left > right || top > bottom) {
      const emptyCanvas = document.createElement('canvas');
      emptyCanvas.width = 1;
      emptyCanvas.height = 1;
      return emptyCanvas;
    }

    const trimWidth = right - left + 1;
    const trimHeight = bottom - top + 1;

    const trimmedCanvas = document.createElement('canvas');
    trimmedCanvas.width = trimWidth;
    trimmedCanvas.height = trimHeight;
    const trimmedCtx = trimmedCanvas.getContext('2d');
    if (!trimmedCtx) return canvas;

    trimmedCtx.drawImage(
      canvas,
      left,
      top,
      trimWidth,
      trimHeight,
      0,
      0,
      trimWidth,
      trimHeight
    );
    return trimmedCanvas;
  };

  const parseErrorResponse = async (response: Response): Promise<string> => {
    try {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (data && typeof data.error === 'string' && data.error.trim()) {
          return data.error.trim();
        }
      } else {
        const text = await response.text();
        if (text) {
          try {
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
              return parsed.error.trim();
            }
          } catch {
            return text;
          }
        }
      }
    } catch {
      // Fallback below
    }
    return t.serverError(response.status, response.statusText || 'Error');
  };

  const waitWithAbort = (ms: number, signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const onAbort = () => {
        if (pollTimerRef.current !== null) {
          window.clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      pollTimerRef.current = window.setTimeout(() => {
        pollTimerRef.current = null;
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
    });

  const fetchWithStepTimeout = async (
    url: string,
    init: RequestInit,
    parentSignal: AbortSignal,
    timeoutMs: number
  ): Promise<Response> => {
    const stepController = new AbortController();
    const onParentAbort = () => stepController.abort();
    if (parentSignal.aborted) {
      stepController.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }

    let didTimeout = false;
    const stepTimer = window.setTimeout(() => {
      didTimeout = true;
      stepController.abort();
    }, timeoutMs);

    try {
      return await fetch(url, { ...init, signal: stepController.signal });
    } catch (error) {
      if (didTimeout && !parentSignal.aborted) {
        throw new Error(t.requestTimeout);
      }
      throw error;
    } finally {
      window.clearTimeout(stepTimer);
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  };

  const processImage = useCallback(
    async (options?: {
      fileOverride?: File;
      overrideMode?: QualityMode;
      overrideAction?: Action;
    }) => {
      const targetFile = options?.fileOverride ?? selectedFile;
      if (isProcessingRef.current || !targetFile) return;

      const validationError = validateImageFile(targetFile);
      if (validationError) {
        setErrorMessage(validationError);
        return;
      }

      const modeToUse = options?.overrideMode ?? qualityMode;
      const actionToUse = options?.overrideAction ?? action;
      if (options?.overrideMode) setQualityMode(options.overrideMode);
      if (options?.overrideAction) setAction(options.overrideAction);

      isProcessingRef.current = true;
      setIsProcessing(true);
      setJobStage(actionToUse === 'remove-bg' ? 'queued' : 'processing');
      setErrorMessage(null);
      setProcessedImageUrl(null);
      setProcessedBlob(null);
      setOutputDims(null);
      setElapsedOver10s(false);
      setCopyState('idle');

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        let imageBlobToProcess: Blob;

        if (actionToUse === 'trim-only') {
          imageBlobToProcess = targetFile;
        } else {
          const formData = new FormData();
          formData.append('file', targetFile);
          formData.append('mode', modeToUse);

          const createRes = await fetchWithStepTimeout(
            BACKEND_ASYNC_API_URL,
            {
              method: 'POST',
              body: formData,
            },
            controller.signal,
            STEP_TIMEOUT_MS
          );

          if (!createRes.ok) {
            const serverErrorMsg = await parseErrorResponse(createRes);
            throw new Error(serverErrorMsg);
          }

          const createData = await createRes.json();
          const jobId: string | undefined = createData?.job_id;
          if (!jobId) {
            throw new Error(t.processingError);
          }
          if (createData.status === 'error') {
            throw new Error(createData.error || t.processingError);
          }
          if (isMountedRef.current) {
            setJobStage(
              createData.status === 'processing' ? 'processing' : 'queued'
            );
          }

          let jobDone = false;
          let processingStartedAt: number | null =
            createData.status === 'processing' ? Date.now() : null;
          let consecutiveTransientErrors = 0;

          for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
            await waitWithAbort(POLL_INTERVAL_MS, controller.signal);

            let pollRes: Response;
            try {
              pollRes = await fetchWithStepTimeout(
                `${BACKEND_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}`,
                {
                  method: 'GET',
                  cache: 'no-store',
                },
                controller.signal,
                STEP_TIMEOUT_MS
              );
            } catch (pollErr) {
              if (controller.signal.aborted) throw pollErr;
              consecutiveTransientErrors += 1;
              if (consecutiveTransientErrors >= 3) {
                throw pollErr;
              }
              continue;
            }

            if (!pollRes.ok) {
              if (pollRes.status >= 500 && consecutiveTransientErrors < 2) {
                consecutiveTransientErrors += 1;
                continue;
              }
              const pollErrMsg = await parseErrorResponse(pollRes);
              throw new Error(pollErrMsg);
            }

            consecutiveTransientErrors = 0;
            const pollData = await pollRes.json();

            if (pollData.status === 'queued') {
              if (isMountedRef.current) setJobStage('queued');
            } else if (pollData.status === 'processing') {
              if (processingStartedAt === null) {
                processingStartedAt = Date.now();
              }
              const elapsedProcessingMs = Date.now() - processingStartedAt;
              const slowThresholdMs = modeToUse === 'pro' ? 45_000 : 12_000;
              if (isMountedRef.current) {
                setJobStage('processing');
                if (elapsedProcessingMs > slowThresholdMs) {
                  setElapsedOver10s(true);
                }
              }
            } else if (pollData.status === 'error') {
              throw new Error(pollData.error || t.processingError);
            } else if (pollData.status === 'done') {
              jobDone = true;
              break;
            }
          }

          if (!jobDone) {
            throw new Error(t.requestTimeout);
          }

          if (isMountedRef.current) {
            setJobStage('downloading');
          }

          const resultRes = await fetchWithStepTimeout(
            `${BACKEND_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}/result`,
            {
              method: 'GET',
              cache: 'no-store',
            },
            controller.signal,
            STEP_TIMEOUT_MS
          );

          if (!resultRes.ok) {
            const resultErrMsg = await parseErrorResponse(resultRes);
            throw new Error(resultErrMsg);
          }

          imageBlobToProcess = await resultRes.blob();
        }

        const tempObjectUrl = URL.createObjectURL(imageBlobToProcess);
        try {
          const imageElement = await new Promise<HTMLImageElement>(
            (resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () =>
                reject(new Error('Failed to decode returned PNG image'));
              img.src = tempObjectUrl;
            }
          );

          const canvas = document.createElement('canvas');
          canvas.width = imageElement.width;
          canvas.height = imageElement.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Could not initialize canvas context');
          }
          ctx.drawImage(imageElement, 0, 0);

          const trimmedCanvas = trimTransparency(canvas);
          const finalPngBlob = await new Promise<Blob | null>((resolve) =>
            trimmedCanvas.toBlob(resolve, 'image/png')
          );

          if (!finalPngBlob) {
            throw new Error('Failed to export PNG');
          }

          if (isMountedRef.current) {
            setOutputDims({ w: trimmedCanvas.width, h: trimmedCanvas.height });
            setProcessedBlob(finalPngBlob);
            setProcessedImageUrl(URL.createObjectURL(finalPngBlob));
            setSliderPos(50);
          }
        } finally {
          URL.revokeObjectURL(tempObjectUrl);
        }
      } catch (error) {
        if (!isMountedRef.current) return;
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        } else if (error instanceof TypeError) {
          setErrorMessage(t.networkError);
        } else if (error instanceof Error && error.message) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage(t.processingError);
        }
      } finally {
        cancelActiveJob();
        isProcessingRef.current = false;
        if (isMountedRef.current) {
          setIsProcessing(false);
          setJobStage('idle');
          setElapsedOver10s(false);
        }
      }
    },
    [selectedFile, validateImageFile, qualityMode, action, t, cancelActiveJob]
  );

  const handleFileSelect = useCallback(
    (file: File | null) => {
      if (!file || isProcessingRef.current) return;

      const validationError = validateImageFile(file);
      if (validationError) {
        setErrorMessage(validationError);
        if (imageInputRef.current) imageInputRef.current.value = '';
        return;
      }

      setErrorMessage(null);
      setProcessedImageUrl(null);
      setProcessedBlob(null);
      setOutputDims(null);
      setSelectedFile(file);
      setOriginalImageUrl(URL.createObjectURL(file));

      sendWarmupPing();
      void processImage({ fileOverride: file });
    },
    [validateImageFile, sendWarmupPing, processImage]
  );

  // Support Ctrl+V image paste anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isProcessingRef.current) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            handleFileSelect(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileSelect]);

  const handleCopyImage = async () => {
    if (!processedBlob) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': processedBlob }),
      ]);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('error');
      window.setTimeout(() => setCopyState('idle'), 2500);
    }
  };

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(event.target.files?.[0] || null);
  };

  const onDrop = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isProcessingRef.current) return;
    handleFileSelect(event.dataTransfer.files?.[0] || null);
  };

  const onDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!isProcessingRef.current) setIsDragging(true);
  };

  const onDragLeave = (event: React.DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const getLoadingMessage = () => {
    if (action === 'trim-only') return t.trimmingEdges;
    if (jobStage === 'queued') return t.processingQueued;
    if (jobStage === 'downloading') return t.downloadingResult;
    if (elapsedOver10s) return t.processingStillWorking;
    return qualityMode === 'pro' ? t.processingPro : t.processingFast;
  };

  const getDownloadFilename = (file: File | null) => {
    if (!file) return 'background-removed.png';
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
    return `${baseName}-no-bg.png`;
  };

  const stageOrder: { id: JobStage; label: string }[] =
    action === 'remove-bg'
      ? [
          { id: 'queued', label: t.stageQueued },
          { id: 'processing', label: t.stageProcessing },
          { id: 'downloading', label: t.stageDone },
        ]
      : [{ id: 'processing', label: t.stageProcessing }];

  const activeStageIndex = stageOrder.findIndex((s) => s.id === jobStage);

  const bgSwatches: { id: PreviewBg; label: string; className: string }[] = [
    { id: 'checker-light', label: t.checkerLight, className: CHECKER_LIGHT_CLASS },
    { id: 'checker-dark', label: t.checkerDark, className: CHECKER_DARK_CLASS },
    { id: 'white', label: t.bgWhite, className: 'bg-white' },
    { id: 'black', label: t.bgBlack, className: 'bg-black' },
  ];

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{`${t.backgroundRemoverPageTitle} | ${t.nosafix}`}</title>
        <meta name="description" content={t.backgroundRemoverDescription} />
      </Helmet>

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Clean Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
              <span>{t.nosafix}</span>
              <span aria-hidden="true">·</span>
              <span>PNG, JPG, WEBP</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold font-rubik text-text-dark dark:text-text-light">
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                {t.backgroundRemoverPageTitle}
              </span>
            </h1>
            <p className="text-sm md:text-base text-text-dark/70 dark:text-text-light/70 max-w-xl">
              {t.backgroundRemoverPageSubtitle}
            </p>
          </div>
          <div className="shrink-0">
            <ToolRating toolId="background-remover" />
          </div>
        </header>

        {/* Main Workspace Card */}
        <main
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          className={`glass-card rounded-3xl p-5 sm:p-8 border transition-colors relative overflow-hidden ${
            isDragging
              ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          {/* Subtle drag overlay when replacing an existing result */}
          {isDragging && selectedFile && !isProcessing && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/85 dark:bg-slate-950/85 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2 text-primary">
                <UploadCloud className="w-10 h-10" />
                <span className="font-bold text-base">{t.dropToReplace}</span>
              </div>
            </div>
          )}

          <input
            type="file"
            id="image-input"
            accept="image/png,image/jpeg,image/webp,image/*"
            hidden
            ref={imageInputRef}
            disabled={isProcessing}
            onChange={onFileChange}
          />

          <div className="space-y-6">
            {/* Compact Mode Toolbar (visible before results) */}
            {!processedImageUrl && (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-5 border-b border-slate-200/70 dark:border-white/10">
                {/* Action segmented toggle */}
                <div
                  role="radiogroup"
                  aria-label={t.removeBgAndTrim}
                  className="inline-flex p-1 rounded-xl bg-slate-200/60 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 w-full md:w-auto"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={action === 'remove-bg'}
                    disabled={isProcessing}
                    onClick={() => setAction('remove-bg')}
                    className={`flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                      action === 'remove-bg'
                        ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                        : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                    } ${isProcessing ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <Sparkles className="w-4 h-4 text-primary shrink-0" />
                    <span>{t.removeBgAndTrim}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={action === 'trim-only'}
                    disabled={isProcessing}
                    onClick={() => setAction('trim-only')}
                    className={`flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                      action === 'trim-only'
                        ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                        : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                    } ${isProcessing ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <Scissors className="w-4 h-4 text-secondary shrink-0" />
                    <span>{t.trimOnly}</span>
                  </button>
                </div>

                {/* Quality segmented toggle (only for Remove BG) */}
                {action === 'remove-bg' && (
                  <div
                    role="radiogroup"
                    aria-label={t.qualityModeLabel}
                    className="inline-flex p-1 rounded-xl bg-slate-200/60 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 w-full md:w-auto"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={qualityMode === 'fast'}
                      disabled={isProcessing}
                      onClick={() => setQualityMode('fast')}
                      title={t.modeFastDesc}
                      className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                        qualityMode === 'fast'
                          ? 'bg-white dark:bg-slate-800 text-primary shadow-sm'
                          : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                      } ${isProcessing ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>{t.modeFastTitle}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={qualityMode === 'pro'}
                      disabled={isProcessing}
                      onClick={() => setQualityMode('pro')}
                      title={t.modeProDesc}
                      className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                        qualityMode === 'pro'
                          ? 'bg-white dark:bg-slate-800 text-secondary shadow-sm'
                          : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                      } ${isProcessing ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <Wand2 className="w-4 h-4 shrink-0" />
                      <span>{t.modeProTitle}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Quiet description line for selected mode */}
            {!processedImageUrl && !selectedFile && (
              <p className="text-xs text-text-dark/60 dark:text-text-light/60 text-center -mt-2">
                {action === 'trim-only'
                  ? t.trimOnlyDesc
                  : qualityMode === 'pro'
                    ? t.modeProDesc
                    : t.modeFastDesc}
              </p>
            )}

            {/* Error Alert Banner */}
            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  role="alert"
                  className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-200 px-4 py-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                    <span className="text-sm font-medium">{errorMessage}</span>
                  </div>
                  {selectedFile && !isProcessing && (
                    <button
                      type="button"
                      onClick={() => processImage()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t.retryButton}</span>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {/* Upload Dropzone */}
              {!selectedFile && (
                <motion.div
                  key="dropzone"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.2 }}
                >
                  <label
                    htmlFor="image-input"
                    className={`w-full min-h-[280px] sm:min-h-[320px] p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 ${
                      isDragging
                        ? 'border-primary bg-primary/10'
                        : 'border-slate-300 dark:border-slate-600 hover:border-primary hover:bg-primary/5 bg-white/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="w-16 h-16 bg-gradient-to-br from-primary/15 to-secondary/15 rounded-2xl flex items-center justify-center mb-4">
                      <UploadCloud className="w-8 h-8 text-primary" />
                    </div>
                    <span className="text-lg sm:text-xl font-bold text-text-dark dark:text-text-light">
                      {t.selectImage}
                    </span>
                    <span className="text-xs sm:text-sm text-text-dark/60 dark:text-text-light/60 mt-2">
                      {t.supportedFiles}
                    </span>
                    <span className="text-xs text-text-dark/45 dark:text-text-light/45 mt-3">
                      {t.pasteHint}
                    </span>
                  </label>
                </motion.div>
              )}

              {/* Ready / Processing View */}
              {selectedFile && !processedImageUrl && (
                <motion.div
                  key="processing"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col items-center space-y-5 py-2"
                >
                  <div className="relative w-full max-w-md mx-auto">
                    <div className="relative w-full aspect-[4/3] rounded-2xl flex items-center justify-center bg-slate-100/90 dark:bg-slate-900/80 overflow-hidden border border-slate-200/70 dark:border-white/10">
                      {originalImageUrl ? (
                        <img
                          src={originalImageUrl}
                          alt={selectedFile.name}
                          className={`max-w-full max-h-full object-contain p-4 transition-opacity duration-300 ${
                            isProcessing ? 'opacity-65' : 'opacity-100'
                          }`}
                        />
                      ) : (
                        <ImageIcon className="w-16 h-16 text-slate-400" />
                      )}

                      {isProcessing && (
                        <motion.div
                          className="absolute left-0 w-full h-1 bg-gradient-to-r from-primary via-white to-secondary shadow-[0_0_16px_rgba(121,201,232,0.9)]"
                          initial={{ top: '0%' }}
                          animate={{ top: '100%' }}
                          transition={{
                            duration: 1.8,
                            repeat: Infinity,
                            repeatType: 'reverse',
                            ease: 'easeInOut',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* File info */}
                  <div className="flex items-center gap-2 text-xs text-text-dark/65 dark:text-text-light/65">
                    <span className="font-medium truncate max-w-[240px]">
                      {selectedFile.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatFileSize(selectedFile.size)}
                    </span>
                    {isProcessing && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{elapsedSeconds}s</span>
                      </>
                    )}
                  </div>

                  {/* Progress Steps & Cancel */}
                  {isProcessing ? (
                    <div className="w-full max-w-md space-y-4">
                      {stageOrder.length > 1 && (
                        <div className="flex items-center gap-2">
                          {stageOrder.map((st, idx) => {
                            const isDone = idx < activeStageIndex;
                            const isCurrent = idx === activeStageIndex;
                            return (
                              <React.Fragment key={st.id}>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors ${
                                      isDone
                                        ? 'bg-emerald-500 text-white'
                                        : isCurrent
                                          ? 'bg-primary text-white'
                                          : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {isDone ? <Check className="w-3 h-3" /> : idx + 1}
                                  </span>
                                  <span
                                    className={`text-xs font-medium ${
                                      isCurrent || isDone
                                        ? 'text-text-dark dark:text-text-light'
                                        : 'text-text-dark/45 dark:text-text-light/45'
                                    }`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                                {idx < stageOrder.length - 1 && (
                                  <div
                                    className={`flex-1 h-0.5 rounded-full ${
                                      isDone
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-200 dark:bg-slate-700'
                                    }`}
                                  />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      )}

                      <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-primary/10 dark:bg-primary/15 border border-primary/20"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
                          <span className="text-sm font-semibold text-text-dark dark:text-text-light truncate">
                            {getLoadingMessage()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelProcessing}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-text-dark/70 dark:text-text-light/70 hover:bg-white/70 dark:hover:bg-white/10 transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{t.cancelButton}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => processImage()}
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-md hover:brightness-105 transition-all"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          {action === 'remove-bg' ? t.submitRemoveBg : t.submitTrimOnly}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={resetUI}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>{t.uploadAnotherImage}</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Results View */}
              {processedImageUrl && (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  {/* View & Background Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* View Mode Toggle */}
                    <div className="inline-flex p-1 rounded-xl bg-slate-200/60 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 self-start">
                      <button
                        type="button"
                        onClick={() => setResultView('slider')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          resultView === 'slider'
                            ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                            : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{t.viewSlider}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultView('side-by-side')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          resultView === 'side-by-side'
                            ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                            : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        <span>{t.viewSideBySide}</span>
                      </button>
                    </div>

                    {/* Background Swatches */}
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      {bgSwatches.map((swatch) => (
                        <button
                          key={swatch.id}
                          type="button"
                          onClick={() => setPreviewBg(swatch.id)}
                          aria-label={swatch.label}
                          title={swatch.label}
                          className={`w-7 h-7 rounded-lg border-2 transition-all ${swatch.className} ${
                            previewBg === swatch.id
                              ? 'border-primary scale-110 shadow-sm'
                              : 'border-slate-300 dark:border-slate-600 opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Preview Canvas Area */}
                  {resultView === 'slider' ? (
                    <div
                      dir="ltr"
                      className={`relative w-full h-[360px] sm:h-[460px] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 select-none ${getPreviewBgClass(
                        previewBg
                      )}`}
                    >
                      {/* After (Transparent PNG) */}
                      <img
                        src={processedImageUrl}
                        alt={t.processedImage}
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-contain p-4 pointer-events-none"
                      />

                      {/* Before (Original) clipped */}
                      {originalImageUrl && (
                        <div
                          className="absolute inset-0 overflow-hidden pointer-events-none bg-slate-100 dark:bg-slate-900"
                          style={{
                            clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                          }}
                        >
                          <img
                            src={originalImageUrl}
                            alt={t.originalImage}
                            draggable={false}
                            className="w-full h-full object-contain p-4"
                          />
                        </div>
                      )}

                      {/* Divider line + handle */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.45)] pointer-events-none"
                        style={{ left: `${sliderPos}%` }}
                      >
                        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-slate-800 shadow-lg border border-slate-200 flex items-center justify-center">
                          <SlidersHorizontal className="w-4 h-4 rotate-90" />
                        </div>
                      </div>

                      {/* Subtle corner labels */}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/55 text-white text-xs font-medium backdrop-blur-sm pointer-events-none">
                        {t.beforeLabel}
                      </span>
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-black/55 text-white text-xs font-medium backdrop-blur-sm pointer-events-none">
                        {t.afterLabel}
                      </span>

                      {/* Native accessible range overlay for smooth mouse/touch/keyboard dragging */}
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={sliderPos}
                        onChange={(e) => setSliderPos(Number(e.target.value))}
                        aria-label={t.viewSlider}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
                      />
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-4 items-stretch">
                      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white/60 dark:bg-slate-900/50 p-3 flex flex-col">
                        <span className="text-xs font-semibold text-text-dark/70 dark:text-text-light/70 mb-2">
                          {t.originalImage}
                        </span>
                        <div className="w-full aspect-square rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800 overflow-hidden p-3">
                          {originalImageUrl && (
                            <img
                              src={originalImageUrl}
                              alt={t.originalImage}
                              className="max-w-full max-h-full object-contain"
                            />
                          )}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white/60 dark:bg-slate-900/50 p-3 flex flex-col">
                        <span className="text-xs font-semibold text-text-dark/70 dark:text-text-light/70 mb-2">
                          {t.processedImage}
                        </span>
                        <div
                          className={`w-full aspect-square rounded-xl flex items-center justify-center overflow-hidden p-3 ${getPreviewBgClass(
                            previewBg
                          )}`}
                        >
                          <img
                            src={processedImageUrl}
                            alt={t.processedImage}
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Output Metadata */}
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
                    {selectedFile && (
                      <span className="truncate max-w-[240px]">
                        {getDownloadFilename(selectedFile)}
                      </span>
                    )}
                    {outputDims && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {outputDims.w} × {outputDims.h} px
                        </span>
                      </>
                    )}
                    {processedBlob && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatFileSize(processedBlob.size)}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Primary Action Bar */}
                  <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
                    <a
                      href={processedImageUrl}
                      download={getDownloadFilename(selectedFile)}
                      className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-xl text-white font-bold text-sm transition-all shadow-md hover:shadow-lg hover:brightness-105 bg-gradient-to-r from-primary to-secondary w-full sm:w-auto"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.downloadImage}</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCopyImage}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:border-primary transition-colors w-full sm:w-auto"
                    >
                      {copyState === 'copied' ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-500" />
                          <span>{t.copiedImage}</span>
                        </>
                      ) : copyState === 'error' ? (
                        <>
                          <AlertCircle className="w-4 h-4 text-red-500" />
                          <span>{t.copyError}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>{t.copyImage}</span>
                        </>
                      )}
                    </button>

                    {action === 'remove-bg' && qualityMode === 'fast' && (
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => processImage({ overrideMode: 'pro' })}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-secondary/15 hover:bg-secondary/25 border border-secondary/30 text-secondary dark:text-purple-300 font-semibold text-sm transition-colors w-full sm:w-auto"
                      >
                        <Repeat className="w-4 h-4" />
                        <span>{t.retryWithPro}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={resetUI}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl text-text-dark/75 dark:text-text-light/75 hover:bg-slate-200/60 dark:hover:bg-white/10 font-semibold text-sm transition-colors w-full sm:w-auto"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{t.uploadAnotherImage}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>

        <div className="mt-8">
          <AdSlot variant="responsiveBanner" accentColor="#916ED1" />
        </div>
      </div>
    </div>
  );
};

export default BackgroundRemover;
