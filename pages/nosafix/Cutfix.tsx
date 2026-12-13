import React, { useState, useRef, useEffect, useCallback } from 'react';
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
} from 'lucide-react';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';

type Action = 'remove-bg' | 'trim-only';
type QualityMode = 'fast' | 'pro';
type CheckerTheme = 'light' | 'dark';
type JobStage = 'idle' | 'queued' | 'processing' | 'downloading';

const BACKEND_BASE_URL = 'https://lotzi-fix-remover.hf.space';
const BACKEND_ASYNC_API_URL = `${BACKEND_BASE_URL}/api/remove-background/async`;
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 90; // 90 attempts * 2s = ~3 minutes safety limit
const STEP_TIMEOUT_MS = 60_000;
const MAX_FILE_SIZE_MB = 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const Cutfix: React.FC = () => {
  useToolTracker('cutfix');

  const { language } = useLanguage();
  const t = translations[language];

  const [action, setAction] = useState<Action>('remove-bg');
  const [qualityMode, setQualityMode] = useState<QualityMode>('fast');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [jobStage, setJobStage] = useState<JobStage>('idle');
  const [elapsedOver10s, setElapsedOver10s] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkerTheme, setCheckerTheme] = useState<CheckerTheme>('light');
  const [isDragging, setIsDragging] = useState<boolean>(false);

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
    setErrorMessage(null);
    setJobStage('idle');
    setElapsedOver10s(false);
  };

  const validateImageFile = (file: File): string | null => {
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
  };

  const handleFileSelect = (file: File | null) => {
    if (!file || isProcessingRef.current) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setErrorMessage(validationError);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }

    setErrorMessage(null);
    setProcessedImageUrl(null);
    setSelectedFile(file);
    setOriginalImageUrl(URL.createObjectURL(file));

    // Also wake backend on image selection before the user clicks submit
    sendWarmupPing();
  };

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
    // Threshold 1 preserves fine semi-transparent hair strands at the boundaries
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

  const processImage = async (overrideMode?: QualityMode) => {
    if (isProcessingRef.current || !selectedFile) return;

    const validationError = validateImageFile(selectedFile);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const modeToUse = overrideMode ?? qualityMode;
    if (overrideMode) {
      setQualityMode(overrideMode);
    }

    isProcessingRef.current = true;
    setIsProcessing(true);
    setJobStage(action === 'remove-bg' ? 'queued' : 'processing');
    setErrorMessage(null);
    setProcessedImageUrl(null);
    setElapsedOver10s(false);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let imageBlobToProcess: Blob;

      if (action === 'trim-only') {
        imageBlobToProcess = selectedFile;
      } else {
        // Step 1: Create async background removal job
        const formData = new FormData();
        // Send original file without aggressive client-side downscaling (backend handles EXIF & up to 2048px)
        formData.append('file', selectedFile);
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

        // Step 2: Poll job status every 2000ms (max 90 attempts = ~3 minutes)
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
            if (isMountedRef.current) {
              setJobStage('queued');
            }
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

        // Step 3: Download the finished transparent PNG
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
          setProcessedImageUrl(URL.createObjectURL(finalPngBlob));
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
  };

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(event.target.files?.[0] || null);
  };

  const onDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isProcessingRef.current) return;
    handleFileSelect(event.dataTransfer.files?.[0] || null);
  };

  const onDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (!isProcessingRef.current) setIsDragging(true);
  };

  const onDragLeave = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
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
    if (!file) return 'fix-remover-result.png';
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
    return `${baseName}-no-bg.png`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const pageVariants = {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -16 },
  };

  return (
    <div className="py-10 px-4">
      <div className="max-w-5xl mx-auto">
        <header className="text-center mb-10">
          <div className="inline-block p-3 rounded-[1.5rem] glass-card mb-4 shadow-sm">
            <Scissors className="w-10 h-10 text-secondary mx-auto" />
          </div>
          <h1 className="text-3xl md:text-5xl font-bold text-text-dark dark:text-text-light font-rubik">
            <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
              {t.cutfixPageTitle}
            </span>
          </h1>
          <div className="max-w-xl mx-auto mt-4 glass-card p-3 rounded-2xl border border-white/40 shadow-sm">
            <p className="text-base md:text-lg text-text-dark/70 dark:text-text-light/70 font-light">
              {t.cutfixPageSubtitle}
            </p>
          </div>
          <div className="flex justify-center w-full">
            <ToolRating toolId="cutfix" />
          </div>
        </header>

        <main className="glass-card rounded-[2.5rem] p-6 md:p-10 border border-white/40 dark:border-white/10 relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1/2 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />

          <div className="relative z-10 space-y-6">
            {/* Action Selector (Remove BG vs Trim Only) */}
            {!processedImageUrl && (
              <div className="grid md:grid-cols-2 gap-4">
                <ActionCard
                  title={t.removeBgAndTrim}
                  description={t.removeBgAndTrimDesc}
                  icon={Sparkles}
                  checked={action === 'remove-bg'}
                  disabled={isProcessing}
                  onSelect={() => {
                    if (!isProcessing) setAction('remove-bg');
                  }}
                />
                <ActionCard
                  title={t.trimOnly}
                  description={t.trimOnlyDesc}
                  icon={Scissors}
                  checked={action === 'trim-only'}
                  disabled={isProcessing}
                  onSelect={() => {
                    if (!isProcessing) setAction('trim-only');
                  }}
                />
              </div>
            )}

            {/* Quality Mode Selector (Fast vs Pro) */}
            {!processedImageUrl && action === 'remove-bg' && (
              <div className="bg-white/40 dark:bg-black/20 border border-white/40 dark:border-white/10 rounded-2xl p-4">
                <div className="text-sm font-bold text-text-dark dark:text-text-light mb-3 text-center">
                  {t.qualityModeLabel}
                </div>
                <div
                  role="radiogroup"
                  aria-label={t.qualityModeLabel}
                  className="grid sm:grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={qualityMode === 'fast'}
                    disabled={isProcessing}
                    onClick={() => setQualityMode('fast')}
                    className={`flex items-start gap-3 p-4 rounded-xl border text-start transition-all duration-200 ${
                      qualityMode === 'fast'
                        ? 'border-primary bg-primary/10 dark:bg-primary/20 shadow-sm'
                        : 'border-gray-200 dark:border-gray-700 bg-white/50 dark:bg-gray-900/40 hover:bg-white/80 dark:hover:bg-gray-900/70'
                    } ${
                      isProcessing
                        ? 'opacity-60 cursor-not-allowed pointer-events-none'
                        : 'cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        qualityMode === 'fast'
                          ? 'bg-primary text-white'
                          : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      <Zap className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-text-dark dark:text-text-light">
                          {t.modeFastTitle}
                        </span>
                        {qualityMode === 'fast' && (
                          <Check className="w-4 h-4 text-primary shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-text-dark/70 dark:text-text-light/70 mt-1 leading-relaxed">
                        {t.modeFastDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={qualityMode === 'pro'}
                    disabled={isProcessing}
                    onClick={() => setQualityMode('pro')}
                    className={`flex items-start gap-3 p-4 rounded-xl border text-start transition-all duration-200 ${
                      qualityMode === 'pro'
                        ? 'border-secondary bg-secondary/10 dark:bg-secondary/20 shadow-sm'
                        : 'border-gray-200 dark:border-gray-700 bg-white/50 dark:bg-gray-900/40 hover:bg-white/80 dark:hover:bg-gray-900/70'
                    } ${
                      isProcessing
                        ? 'opacity-60 cursor-not-allowed pointer-events-none'
                        : 'cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        qualityMode === 'pro'
                          ? 'bg-secondary text-white'
                          : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      <Wand2 className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-text-dark dark:text-text-light">
                          {t.modeProTitle}
                        </span>
                        {qualityMode === 'pro' && (
                          <Check className="w-4 h-4 text-secondary shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-text-dark/70 dark:text-text-light/70 mt-1 leading-relaxed">
                        {t.modeProDesc}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Error Alert Banner */}
            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  role="alert"
                  className="bg-red-50/90 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 px-5 py-4 rounded-2xl flex items-center gap-3 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                  <span className="text-sm font-medium flex-1">
                    {errorMessage}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            <input
              type="file"
              id="image-input"
              accept="image/png,image/jpeg,image/webp,image/*"
              hidden
              ref={imageInputRef}
              disabled={isProcessing}
              onChange={onFileChange}
            />

            <AnimatePresence mode="wait">
              {/* Upload Dropzone State */}
              {!selectedFile && (
                <motion.div
                  key="dropzone"
                  variants={pageVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  <label
                    htmlFor="image-input"
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    className={`w-full p-10 border-2 border-dashed rounded-[2rem] flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 ${
                      isDragging
                        ? 'border-primary bg-primary/15'
                        : 'border-gray-300 dark:border-gray-600 hover:border-primary hover:bg-primary/5 bg-white/30 dark:bg-black/20'
                    }`}
                  >
                    <div className="w-16 h-16 bg-white dark:bg-gray-800 rounded-full flex items-center justify-center shadow-lg mb-4">
                      <UploadCloud className="w-8 h-8 text-primary" />
                    </div>
                    <span className="text-xl font-bold text-text-dark dark:text-text-light">
                      {t.selectImage}
                    </span>
                    <span className="text-xs text-text-dark/60 dark:text-text-light/60 mt-2">
                      {t.supportedFiles}
                    </span>
                  </label>
                </motion.div>
              )}

              {/* Ready / Processing State */}
              {selectedFile && !processedImageUrl && (
                <motion.div
                  key="preview-and-process"
                  variants={pageVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="flex flex-col items-center space-y-6"
                >
                  <div className="relative w-full max-w-sm mx-auto">
                    {isProcessing && (
                      <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-r from-primary to-secondary opacity-40 blur-xl animate-pulse" />
                    )}
                    <div className="relative w-full aspect-square rounded-[2rem] flex items-center justify-center bg-white/70 dark:bg-gray-900/70 overflow-hidden shadow-xl border border-white/30 dark:border-white/10">
                      {originalImageUrl ? (
                        <img
                          src={originalImageUrl}
                          alt={selectedFile.name}
                          className={`max-w-full max-h-full object-contain p-4 transition-opacity duration-300 ${
                            isProcessing ? 'opacity-75' : 'opacity-100'
                          }`}
                        />
                      ) : (
                        <ImageIcon className="w-20 h-20 text-gray-400" />
                      )}

                      {isProcessing && (
                        <motion.div
                          className="absolute left-0 w-full h-1 bg-white/90 shadow-[0_0_16px_rgba(255,255,255,0.9)]"
                          initial={{ top: '0%' }}
                          animate={{ top: '100%' }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Selected file metadata */}
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-text-dark/70 dark:text-text-light/70">
                    <span className="font-medium truncate max-w-[240px]">
                      {selectedFile.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatFileSize(selectedFile.size)}
                    </span>
                  </div>

                  {/* Loading Status Message */}
                  {isProcessing && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center justify-center gap-3 px-5 py-3 rounded-2xl bg-primary/10 dark:bg-primary/20 border border-primary/20 text-text-dark dark:text-text-light text-center max-w-lg"
                    >
                      <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />
                      <span className="text-sm md:text-base font-bold">
                        {getLoadingMessage()}
                      </span>
                    </div>
                  )}

                  {/* Submit & Change Image Buttons */}
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => processImage()}
                      className={`inline-flex items-center justify-center gap-2 h-12 px-8 rounded-full text-white font-bold text-base transition-all shadow-lg bg-gradient-to-r from-primary to-secondary w-full sm:w-auto ${
                        isProcessing
                          ? 'opacity-60 cursor-not-allowed'
                          : 'hover:-translate-y-0.5 hover:shadow-primary/40 cursor-pointer'
                      }`}
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>{t.processingButton}</span>
                        </>
                      ) : (
                        <>
                          {action === 'remove-bg' ? (
                            <Sparkles className="w-5 h-5" />
                          ) : (
                            <Scissors className="w-5 h-5" />
                          )}
                          <span>
                            {action === 'remove-bg'
                              ? t.submitRemoveBg
                              : t.submitTrimOnly}
                          </span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={resetUI}
                      className={`inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-white/60 dark:bg-white/10 border border-white/30 dark:border-white/10 text-text-dark dark:text-text-light font-bold text-sm transition-all w-full sm:w-auto ${
                        isProcessing
                          ? 'opacity-50 cursor-not-allowed'
                          : 'hover:bg-white/90 dark:hover:bg-white/20 cursor-pointer'
                      }`}
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{t.changeImage}</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Results State */}
              {processedImageUrl && (
                <motion.div
                  key="results"
                  variants={pageVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-8"
                >
                  <div className="grid md:grid-cols-2 gap-6 items-stretch">
                    <ImageCard
                      title={t.originalImage}
                      imageUrl={originalImageUrl}
                      alt={selectedFile?.name || t.originalImage}
                    />
                    <ImageCard
                      title={t.processedImage}
                      imageUrl={processedImageUrl}
                      alt={t.processedImage}
                      isProcessed
                      checkerTheme={checkerTheme}
                      onToggleChecker={() =>
                        setCheckerTheme((prev) =>
                          prev === 'light' ? 'dark' : 'light'
                        )
                      }
                      checkerLightLabel={t.checkerLight}
                      checkerDarkLabel={t.checkerDark}
                    />
                  </div>

                  <div className="text-center flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4">
                    <a
                      href={processedImageUrl}
                      download={getDownloadFilename(selectedFile)}
                      className="inline-flex items-center justify-center gap-2 h-12 px-8 rounded-full text-white font-bold text-base transition-all transform hover:-translate-y-0.5 shadow-lg hover:shadow-primary/40 bg-gradient-to-r from-primary to-secondary w-full sm:w-auto"
                    >
                      <Download size={20} />
                      <span>{t.downloadImage}</span>
                    </a>

                    {action === 'remove-bg' && qualityMode === 'fast' && (
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => processImage('pro')}
                        className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-secondary/15 hover:bg-secondary/25 border border-secondary/30 text-secondary dark:text-white font-bold transition-all w-full sm:w-auto text-sm cursor-pointer"
                      >
                        <Repeat size={18} />
                        <span>{t.retryWithPro}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={resetUI}
                      className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-white/50 dark:bg-white/10 border border-white/20 text-text-dark dark:text-text-light font-bold transition-all transform hover:-translate-y-0.5 hover:bg-white/80 dark:hover:bg-white/20 w-full sm:w-auto backdrop-blur-md text-sm cursor-pointer"
                    >
                      <RefreshCw size={18} />
                      <span>{t.uploadAnotherImage}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
};

interface ActionCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

const ActionCard: React.FC<ActionCardProps> = ({
  title,
  description,
  icon: Icon,
  checked,
  disabled = false,
  onSelect,
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={checked}
    disabled={disabled}
    onClick={onSelect}
    className={`block w-full p-4 text-center border rounded-2xl transition-all duration-200 ${
      checked
        ? 'border-primary bg-primary/10 shadow-md'
        : 'border-gray-200 dark:border-gray-700 hover:bg-white/40 dark:hover:bg-white/5 bg-white/20 dark:bg-black/20'
    } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <div
      className={`w-10 h-10 mx-auto mb-3 rounded-xl flex items-center justify-center transition-colors ${
        checked
          ? 'bg-primary text-white'
          : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
      }`}
    >
      <Icon className="w-5 h-5" />
    </div>
    <h3
      className={`text-base font-bold transition-colors mb-0.5 ${
        checked
          ? 'text-text-dark dark:text-text-light'
          : 'text-text-dark/80 dark:text-text-light/80'
      }`}
    >
      {title}
    </h3>
    <p className="text-xs text-text-dark/60 dark:text-text-light/60">
      {description}
    </p>
  </button>
);

interface ImageCardProps {
  title: string;
  imageUrl: string | null;
  alt: string;
  isProcessed?: boolean;
  checkerTheme?: CheckerTheme;
  onToggleChecker?: () => void;
  checkerLightLabel?: string;
  checkerDarkLabel?: string;
}

const ImageCard: React.FC<ImageCardProps> = ({
  title,
  imageUrl,
  alt,
  isProcessed = false,
  checkerTheme = 'light',
  onToggleChecker,
  checkerLightLabel,
  checkerDarkLabel,
}) => {
  const lightChecker =
    'bg-[#f3f4f6] bg-[linear-gradient(45deg,#d1d5db_25%,transparent_25%),linear-gradient(-45deg,#d1d5db_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d1d5db_75%),linear-gradient(-45deg,transparent_75%,#d1d5db_75%)] [background-size:20px_20px] [background-position:0_0,0_10px,10px_-10px,-10px_0px]';
  const darkChecker =
    'bg-[#1f2937] bg-[linear-gradient(45deg,#374151_25%,transparent_25%),linear-gradient(-45deg,#374151_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#374151_75%),linear-gradient(-45deg,transparent_75%,#374151_75%)] [background-size:20px_20px] [background-position:0_0,0_10px,10px_-10px,-10px_0px]';

  const bgClass = isProcessed
    ? checkerTheme === 'dark'
      ? darkChecker
      : lightChecker
    : 'bg-gray-100 dark:bg-gray-800';

  return (
    <div className="bg-white/60 dark:bg-gray-900/60 backdrop-blur-md p-4 rounded-[2rem] shadow-xl border border-white/40 dark:border-white/10 relative flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3 min-h-[28px]">
        <h2 className="text-base font-bold text-text-dark dark:text-text-light">
          {title}
        </h2>
        {isProcessed && onToggleChecker && (
          <button
            type="button"
            onClick={onToggleChecker}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-white/80 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            {checkerTheme === 'light' ? checkerDarkLabel : checkerLightLabel}
          </button>
        )}
      </div>
      <div
        className={`w-full aspect-square rounded-2xl flex items-center justify-center ${bgClass} overflow-hidden shadow-inner p-2`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={alt}
            className="max-w-full max-h-full object-contain"
          />
        ) : (
          <ImageIcon className="w-12 h-12 text-gray-400 opacity-50" />
        )}
      </div>
    </div>
  );
};

export default Cutfix;
