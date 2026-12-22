import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import JSZip from 'jszip';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  Sparkles,
  Scissors,
  Layers,
  Download,
  Check,
  ChevronRight,
  ChevronLeft,
  SkipForward,
  Zap,
  Wand2,
  Loader2,
  AlertCircle,
  RefreshCw,
  X,
  Plus,
  Trash2,
  FolderOpen,
  FileArchive,
  Monitor,
  Smartphone,
  Globe,
  Package,
  Apple,
  Terminal,
  Puzzle,
  Code2,
  MessageSquare,
  Gamepad2,
  ShoppingBag,
  AppWindow,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';
import {
  QualityMode,
  JobStage,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  formatFileSize,
  warmupBgServer,
  blobToCanvas,
  canvasToBlob,
  detectHasTransparency,
  trimTransparencyCanvas,
  renderSquareIconCanvas,
  buildIcoBlob,
  removeBackgroundViaServer,
  TrimResult,
} from '../../utils/imageProcessing';
import {
  ICON_PRESETS,
  IconPreset,
  IconPresetId,
  sanitizeFilePrefix,
  formatIconFilename,
} from '../../utils/iconPresets';

type WizardStep = 1 | 2 | 3 | 4 | 5;
type PreviewBg = 'checker-light' | 'checker-dark' | 'white' | 'black';
type PresetCategory = 'all' | IconPreset['category'];
type FolderMode = 'flat' | 'grouped';

interface GeneratedIconItem {
  size: number;
  filename: string;
  blob: Blob;
  url: string;
}

const CHECKER_LIGHT_CLASS =
  'bg-[#f3f4f6] bg-[linear-gradient(45deg,#d1d5db_25%,transparent_25%),linear-gradient(-45deg,#d1d5db_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d1d5db_75%),linear-gradient(-45deg,transparent_75%,#d1d5db_75%)] [background-size:18px_18px] [background-position:0_0,0_9px,9px_-9px,-9px_0px]';
const CHECKER_DARK_CLASS =
  'bg-[#1f2937] bg-[linear-gradient(45deg,#374151_25%,transparent_25%),linear-gradient(-45deg,#374151_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#374151_75%),linear-gradient(-45deg,transparent_75%,#374151_75%)] [background-size:18px_18px] [background-position:0_0,0_9px,9px_-9px,-9px_0px]';

const getPreviewBgClass = (bg: PreviewBg): string => {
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

const PRESET_ICON_MAP: Record<IconPresetId, React.ComponentType<{ className?: string }>> = {
  'browser-extension': Puzzle,
  windows: Monitor,
  macos: Apple,
  linux: Terminal,
  android: Smartphone,
  ios: Smartphone,
  'web-pwa': Globe,
  'electron-tauri': AppWindow,
  'microsoft-store': ShoppingBag,
  'vscode-extension': Code2,
  'bots-social': MessageSquare,
  'unity-games': Gamepad2,
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const IconGenerator: React.FC = () => {
  useToolTracker('icon-generator');
  const { language, isHebrew } = useLanguage();
  const t = translations[language];

  // Navigation state
  const [step, setStep] = useState<WizardStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WizardStep>(1);

  // Step 1: Upload
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [sourceHasAlpha, setSourceHasAlpha] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 2: Background removal (optional)
  const [qualityMode, setQualityMode] = useState<QualityMode>('fast');
  const [isRemovingBg, setIsRemovingBg] = useState<boolean>(false);
  const [jobStage, setJobStage] = useState<JobStage>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isSlowJob, setIsSlowJob] = useState<boolean>(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const [bgRemovedCanvas, setBgRemovedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [bgRemovedUrl, setBgRemovedUrl] = useState<string | null>(null);
  const [bgRemovedBlob, setBgRemovedBlob] = useState<Blob | null>(null);
  const [bgSkipped, setBgSkipped] = useState<boolean>(false);
  const [useRemovedBg, setUseRemovedBg] = useState<boolean>(false);
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker-light');
  const abortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // Step 3: Trim transparent edges (optional)
  const [applyTrim, setApplyTrim] = useState<boolean>(true);
  const [trimSkipped, setTrimSkipped] = useState<boolean>(false);
  const [paddingPercent, setPaddingPercent] = useState<number>(0);
  const [exportBgColor, setExportBgColor] = useState<string | null>(null);
  const [customExportBg, setCustomExportBg] = useState<string>('#ffffff');
  const [trimmedPreviewUrl, setTrimmedPreviewUrl] = useState<string | null>(null);
  const [framedPreviewUrl, setFramedPreviewUrl] = useState<string | null>(null);

  // Step 4: Presets & Export Config
  const [selectedPresets, setSelectedPresets] = useState<IconPresetId[]>(['browser-extension']);
  const [customSizes, setCustomSizes] = useState<number[]>([]);
  const [customSizeInput, setCustomSizeInput] = useState<string>('');
  const [customSizeError, setCustomSizeError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<PresetCategory>('all');
  const [filePrefix, setFilePrefix] = useState<string>('icon');
  const [includeIco, setIncludeIco] = useState<boolean>(true);
  const [folderMode, setFolderMode] = useState<FolderMode>('flat');

  // Step 5: Generated icons & ZIP
  const [generatedIcons, setGeneratedIcons] = useState<GeneratedIconItem[]>([]);
  const [generatedIco, setGeneratedIco] = useState<{ blob: Blob; sizes: number[] } | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipDownloaded, setZipDownloaded] = useState<boolean>(false);

  // Lifecycle & cleanup
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (bgRemovedUrl) URL.revokeObjectURL(bgRemovedUrl);
    };
  }, [bgRemovedUrl]);

  useEffect(() => {
    return () => {
      if (trimmedPreviewUrl) URL.revokeObjectURL(trimmedPreviewUrl);
    };
  }, [trimmedPreviewUrl]);

  useEffect(() => {
    return () => {
      if (framedPreviewUrl) URL.revokeObjectURL(framedPreviewUrl);
    };
  }, [framedPreviewUrl]);

  useEffect(() => {
    return () => {
      generatedIcons.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [generatedIcons]);

  // Timer for BG removal
  useEffect(() => {
    if (!isRemovingBg) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isRemovingBg]);

  // Working canvas after Step 2
  const activeAfterBgCanvas = useMemo<HTMLCanvasElement | null>(() => {
    if (useRemovedBg && bgRemovedCanvas) return bgRemovedCanvas;
    return sourceCanvas;
  }, [useRemovedBg, bgRemovedCanvas, sourceCanvas]);

  // Compute trim result dynamically whenever Step 2 output changes
  const trimResult = useMemo<TrimResult | null>(() => {
    if (!activeAfterBgCanvas) return null;
    return trimTransparencyCanvas(activeAfterBgCanvas, 1);
  }, [activeAfterBgCanvas]);

  // Final canvas going into Step 4 & Step 5
  const finalBaseCanvas = useMemo<HTMLCanvasElement | null>(() => {
    if (!activeAfterBgCanvas) return null;
    if (applyTrim && !trimSkipped && trimResult) {
      return trimResult.canvas;
    }
    return activeAfterBgCanvas;
  }, [activeAfterBgCanvas, applyTrim, trimSkipped, trimResult]);

  // Render preview URLs for Step 3
  useEffect(() => {
    if (!trimResult) {
      setTrimmedPreviewUrl(null);
      return;
    }
    let cancelled = false;
    canvasToBlob(trimResult.canvas)
      .then((blob) => {
        if (cancelled) return;
        setTrimmedPreviewUrl(URL.createObjectURL(blob));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trimResult]);

  useEffect(() => {
    if (!finalBaseCanvas) {
      setFramedPreviewUrl(null);
      return;
    }
    let cancelled = false;
    const previewCanvas = renderSquareIconCanvas(finalBaseCanvas, 320, {
      paddingPercent,
      bgColor: exportBgColor,
    });
    canvasToBlob(previewCanvas)
      .then((blob) => {
        if (cancelled) return;
        setFramedPreviewUrl(URL.createObjectURL(blob));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [finalBaseCanvas, paddingPercent, exportBgColor]);

  // Compute unique sorted sizes from selected presets + custom sizes
  const selectedUniqueSizes = useMemo<number[]>(() => {
    const sizeSet = new Set<number>(customSizes);
    selectedPresets.forEach((id) => {
      const preset = ICON_PRESETS.find((p) => p.id === id);
      preset?.sizes.forEach((s) => sizeSet.add(s));
    });
    return Array.from(sizeSet).sort((a, b) => a - b);
  }, [selectedPresets, customSizes]);

  const anySelectedPresetSuggestsIco = useMemo(
    () => selectedPresets.some((id) => ICON_PRESETS.find((p) => p.id === id)?.includesIco),
    [selectedPresets]
  );

  const sanitizedPrefix = useMemo(() => sanitizeFilePrefix(filePrefix), [filePrefix]);

  const validateFile = useCallback(
    (file: File): string | null => {
      const isImageMime = file.type.startsWith('image/');
      const hasExt = /\.(png|jpe?g|webp|gif|bmp|avif|svg|heic|heif)$/i.test(file.name);
      if (!isImageMime && !(file.type === '' && hasExt)) {
        return t.iconUnsupportedFile;
      }
      if (file.size === 0) return t.iconUnsupportedFile;
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return t.iconFileTooLarge(MAX_FILE_SIZE_MB);
      }
      return null;
    },
    [t]
  );

  const unlockAndGo = useCallback((target: WizardStep) => {
    setMaxUnlockedStep((prev) => (target > prev ? target : prev));
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleFileLoad = useCallback(
    async (file: File | null) => {
      if (!file) return;
      const err = validateFile(file);
      if (err) {
        setUploadError(err);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      abortRef.current?.abort();
      setIsRemovingBg(false);
      setUploadError(null);
      setBgError(null);

      try {
        const canvas = await blobToCanvas(file, 1024);
        const hasAlpha = detectHasTransparency(canvas);

        // Suggest prefix from uploaded filename
        const rawBase = file.name.replace(/\.[^/.]+$/, '');
        const cleanBase = sanitizeFilePrefix(rawBase);

        setSourceFile(file);
        setSourceUrl(URL.createObjectURL(file));
        setSourceCanvas(canvas);
        setSourceDims({ w: canvas.width, h: canvas.height });
        setSourceHasAlpha(hasAlpha);

        // Reset downstream steps for new image
        setBgRemovedCanvas(null);
        setBgRemovedUrl(null);
        setBgRemovedBlob(null);
        setBgSkipped(false);
        setUseRemovedBg(false);
        setApplyTrim(true);
        setTrimSkipped(false);
        setZipDownloaded(false);
        setFilePrefix(cleanBase && cleanBase.length <= 24 ? cleanBase : 'icon');
        setMaxUnlockedStep(2);

        // Silently warm up BG removal server so Step 2 is responsive
        warmupBgServer();
      } catch {
        setUploadError(t.iconUnsupportedFile);
      }
    },
    [validateFile, t]
  );

  // Support Ctrl+V paste on Step 1
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (step !== 1 || isRemovingBg) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            void handleFileLoad(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [step, isRemovingBg, handleFileLoad]);

  const handleRunBgRemoval = useCallback(
    async (modeOverride?: QualityMode) => {
      if (!sourceFile || !sourceCanvas || isRemovingBg) return;
      const modeToUse = modeOverride ?? qualityMode;
      if (modeOverride) setQualityMode(modeOverride);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsRemovingBg(true);
      setJobStage('queued');
      setIsSlowJob(false);
      setBgError(null);
      setBgSkipped(false);

      try {
        // For SVGs, send rasterized PNG blob to backend
        const uploadBlob =
          sourceFile.type === 'image/svg+xml'
            ? await canvasToBlob(sourceCanvas, 'image/png')
            : sourceFile;

        const resultBlob = await removeBackgroundViaServer({
          file: uploadBlob,
          mode: modeToUse,
          signal: controller.signal,
          onStage: (st) => {
            if (isMountedRef.current) setJobStage(st);
          },
          onSlow: () => {
            if (isMountedRef.current) setIsSlowJob(true);
          },
          errors: {
            timeout: t.iconRequestTimeout,
            processing: t.iconProcessingError,
            server: t.iconServerError,
          },
        });

        const canvas = await blobToCanvas(resultBlob);
        if (!isMountedRef.current) return;

        setBgRemovedBlob(resultBlob);
        setBgRemovedCanvas(canvas);
        setBgRemovedUrl(URL.createObjectURL(resultBlob));
        setUseRemovedBg(true);
        setBgSkipped(false);
      } catch (error) {
        if (!isMountedRef.current) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (error instanceof TypeError) {
          setBgError(t.iconNetworkError);
        } else if (error instanceof Error && error.message) {
          setBgError(error.message);
        } else {
          setBgError(t.iconProcessingError);
        }
      } finally {
        abortRef.current = null;
        if (isMountedRef.current) {
          setIsRemovingBg(false);
          setJobStage('idle');
          setIsSlowJob(false);
        }
      }
    },
    [sourceFile, sourceCanvas, isRemovingBg, qualityMode, t]
  );

  const handleCancelBgRemoval = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRemovingBg(false);
    setJobStage('idle');
    setIsSlowJob(false);
  };

  // Generate all icons when entering Step 5
  const generateAllIcons = useCallback(async () => {
    if (!finalBaseCanvas || selectedUniqueSizes.length === 0) return;
    setIsGenerating(true);
    setZipDownloaded(false);

    try {
      const items: GeneratedIconItem[] = [];
      for (const size of selectedUniqueSizes) {
        const rendered = renderSquareIconCanvas(finalBaseCanvas, size, {
          paddingPercent,
          bgColor: exportBgColor,
        });
        const blob = await canvasToBlob(rendered, 'image/png');
        items.push({
          size,
          filename: formatIconFilename(sanitizedPrefix, size),
          blob,
          url: URL.createObjectURL(blob),
        });
      }

      let icoData: { blob: Blob; sizes: number[] } | null = null;
      if (includeIco) {
        const icoEligible = items
          .filter((item) => item.size >= 16 && item.size <= 256)
          .map((item) => ({ size: item.size, blob: item.blob }));

        // If user didn't select standard ICO sizes in range, generate 16/32/48/256 automatically
        let sourceForIco = icoEligible;
        if (sourceForIco.length === 0) {
          sourceForIco = await Promise.all(
            [16, 32, 48, 256].map(async (s) => {
              const c = renderSquareIconCanvas(finalBaseCanvas, s, {
                paddingPercent,
                bgColor: exportBgColor,
              });
              return { size: s, blob: await canvasToBlob(c, 'image/png') };
            })
          );
        }

        const icoBlob = await buildIcoBlob(sourceForIco);
        icoData = {
          blob: icoBlob,
          sizes: sourceForIco.map((e) => e.size).sort((a, b) => a - b),
        };
      }

      if (!isMountedRef.current) {
        items.forEach((it) => URL.revokeObjectURL(it.url));
        return;
      }

      setGeneratedIcons(items);
      setGeneratedIco(icoData);
    } finally {
      if (isMountedRef.current) setIsGenerating(false);
    }
  }, [finalBaseCanvas, selectedUniqueSizes, paddingPercent, exportBgColor, sanitizedPrefix, includeIco]);

  useEffect(() => {
    if (step === 5) {
      void generateAllIcons();
    }
  }, [step, generateAllIcons]);

  const handleDownloadZip = async () => {
    if (generatedIcons.length === 0 || isZipping) return;
    setIsZipping(true);

    try {
      const zip = new JSZip();
      const iconBySize = new Map<number, GeneratedIconItem>();
      generatedIcons.forEach((item) => iconBySize.set(item.size, item));

      if (folderMode === 'flat' || selectedPresets.length === 0) {
        generatedIcons.forEach((item) => {
          zip.file(item.filename, item.blob);
        });
        if (generatedIco) {
          zip.file(`${sanitizedPrefix}.ico`, generatedIco.blob);
        }
      } else {
        // Grouped folder per selected platform + optional custom folder
        selectedPresets.forEach((presetId) => {
          const preset = ICON_PRESETS.find((p) => p.id === presetId);
          if (!preset) return;
          const folder = zip.folder(preset.folderName);
          if (!folder) return;
          preset.sizes.forEach((sz) => {
            const item = iconBySize.get(sz);
            if (item) {
              folder.file(item.filename, item.blob);
            }
          });
          if (preset.includesIco && generatedIco) {
            folder.file(`${sanitizedPrefix}.ico`, generatedIco.blob);
          }
        });

        if (customSizes.length > 0) {
          const customFolder = zip.folder('custom');
          customSizes.forEach((sz) => {
            const item = iconBySize.get(sz);
            if (item && customFolder) {
              customFolder.file(item.filename, item.blob);
            }
          });
        }

        if (generatedIco) {
          zip.file(`${sanitizedPrefix}.ico`, generatedIco.blob);
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, `${sanitizedPrefix}-icons.zip`);
      setZipDownloaded(true);
    } finally {
      setIsZipping(false);
    }
  };

  const handleTogglePreset = (id: IconPresetId) => {
    setSelectedPresets((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddCustomSize = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customSizeInput.trim());
    if (!Number.isInteger(parsed) || parsed < 8 || parsed > 2048) {
      setCustomSizeError(t.iconCustomSizeInvalid);
      return;
    }
    setCustomSizeError(null);
    if (!customSizes.includes(parsed)) {
      setCustomSizes((prev) => [...prev, parsed].sort((a, b) => a - b));
    }
    setCustomSizeInput('');
  };

  const handleResetAll = () => {
    abortRef.current?.abort();
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSourceFile(null);
    setSourceUrl(null);
    setSourceCanvas(null);
    setSourceDims(null);
    setSourceHasAlpha(false);
    setBgRemovedCanvas(null);
    setBgRemovedUrl(null);
    setBgRemovedBlob(null);
    setBgSkipped(false);
    setUseRemovedBg(false);
    setBgError(null);
    setIsRemovingBg(false);
    setApplyTrim(true);
    setTrimSkipped(false);
    setPaddingPercent(0);
    setExportBgColor(null);
    setGeneratedIcons([]);
    setGeneratedIco(null);
    setZipDownloaded(false);
    setMaxUnlockedStep(1);
    setStep(1);
  };

  const filteredPresets = useMemo(
    () =>
      categoryFilter === 'all'
        ? ICON_PRESETS
        : ICON_PRESETS.filter((p) => p.category === categoryFilter),
    [categoryFilter]
  );

  const trimSavedPercent = useMemo(() => {
    if (!trimResult || !trimResult.wasTrimmed) return 0;
    const origArea = trimResult.originalWidth * trimResult.originalHeight;
    const newArea = trimResult.trimmedWidth * trimResult.trimmedHeight;
    if (origArea <= 0) return 0;
    return Math.max(0, Math.round((1 - newArea / origArea) * 100));
  }, [trimResult]);

  const totalRawBytes = useMemo(() => {
    let sum = generatedIcons.reduce((acc, item) => acc + item.blob.size, 0);
    if (generatedIco) sum += generatedIco.blob.size;
    return sum;
  }, [generatedIcons, generatedIco]);

  const wizardSteps: { id: WizardStep; short: string; title: string; optional?: boolean }[] = [
    { id: 1, short: t.iconStep1Short, title: t.iconStep1Title },
    { id: 2, short: t.iconStep2Short, title: t.iconStep2Title, optional: true },
    { id: 3, short: t.iconStep3Short, title: t.iconStep3Title, optional: true },
    { id: 4, short: t.iconStep4Short, title: t.iconStep4Title },
    { id: 5, short: t.iconStep5Short, title: t.iconStep5Title },
  ];

  const isStepCompleted = (id: WizardStep): boolean => {
    if (id === 1) return Boolean(sourceFile);
    if (id === 2) return bgSkipped || Boolean(bgRemovedCanvas && useRemovedBg);
    if (id === 3) return trimSkipped || (step > 3 && Boolean(finalBaseCanvas));
    if (id === 4) return step > 4 && selectedUniqueSizes.length > 0;
    if (id === 5) return zipDownloaded;
    return false;
  };

  const bgSwatches: { id: PreviewBg; label: string; className: string }[] = [
    { id: 'checker-light', label: t.iconCheckerLight, className: CHECKER_LIGHT_CLASS },
    { id: 'checker-dark', label: t.iconCheckerDark, className: CHECKER_DARK_CLASS },
    { id: 'white', label: t.iconPreviewWhite, className: 'bg-white' },
    { id: 'black', label: t.iconPreviewBlack, className: 'bg-black' },
  ];

  const categoryTabs: { id: PresetCategory; label: string }[] = [
    { id: 'all', label: t.iconCategoryAll },
    { id: 'web', label: t.iconCategoryWeb },
    { id: 'desktop', label: t.iconCategoryDesktop },
    { id: 'mobile', label: t.iconCategoryMobile },
    { id: 'store', label: t.iconCategoryStore },
  ];

  const getBgLoadingLabel = () => {
    if (jobStage === 'queued') return t.iconBgRemoveQueued;
    if (jobStage === 'downloading') return t.iconBgRemoveDownloading;
    if (isSlowJob) return t.iconBgRemoveSlow;
    return qualityMode === 'pro' ? t.iconBgRemoveProProcessing : t.iconBgRemoveProcessing;
  };

  const PrevArrow = isHebrew ? ChevronRight : ChevronLeft;
  const NextArrow = isHebrew ? ChevronLeft : ChevronRight;

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{`${t.iconGeneratorPageTitle} | ${t.nosafix}`}</title>
        <meta name="description" content={t.iconGeneratorDescription} />
      </Helmet>

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
              <span>{t.nosafix}</span>
              <span aria-hidden="true">·</span>
              <span>PNG, ICO, ZIP</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold font-rubik text-text-dark dark:text-text-light">
              <span className="bg-gradient-to-r from-primary via-accent to-secondary bg-clip-text text-transparent">
                {t.iconGeneratorPageTitle}
              </span>
            </h1>
            <p className="text-sm md:text-base text-text-dark/70 dark:text-text-light/70 max-w-2xl">
              {t.iconGeneratorPageSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {sourceFile && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.iconStartOver}</span>
              </button>
            )}
            <ToolRating toolId="icon-generator" />
          </div>
        </header>

        {/* Horizontal 5-Step Progress Stepper */}
        <nav aria-label="Wizard steps" className="glass-card rounded-2xl p-3 sm:p-4 border border-slate-200/80 dark:border-white/10">
          <ol className="flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto">
            {wizardSteps.map((ws, index) => {
              const isCurrent = step === ws.id;
              const isReachable = ws.id <= maxUnlockedStep && !isRemovingBg;
              const done = isStepCompleted(ws.id);
              const isSkippedStep =
                (ws.id === 2 && bgSkipped) || (ws.id === 3 && trimSkipped);

              return (
                <React.Fragment key={ws.id}>
                  <li className="shrink-0">
                    <button
                      type="button"
                      disabled={!isReachable}
                      onClick={() => isReachable && setStep(ws.id)}
                      className={`group flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all whitespace-nowrap ${
                        isCurrent
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                          : isReachable
                            ? 'hover:bg-slate-200/60 dark:hover:bg-white/10 text-text-dark dark:text-text-light cursor-pointer'
                            : 'text-text-dark/40 dark:text-text-light/40 cursor-not-allowed'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold tabular-nums shrink-0 transition-colors ${
                          isCurrent
                            ? 'bg-primary text-slate-950'
                            : done && !isSkippedStep
                              ? 'bg-emerald-500 text-white'
                              : isSkippedStep
                                ? 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                : 'bg-slate-200 dark:bg-white/10 text-text-dark/70 dark:text-text-light/70'
                        }`}
                      >
                        {done && !isCurrent && !isSkippedStep ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          ws.id
                        )}
                      </span>
                      <div className="text-start hidden sm:block">
                        <div className="text-xs font-bold leading-tight">{ws.short}</div>
                        {ws.optional && !isCurrent && (
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              isSkippedStep
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'opacity-60'
                            }`}
                          >
                            {isSkippedStep ? t.iconSkippedLabel : t.iconOptionalTag}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                  {index < wizardSteps.length - 1 && (
                    <li aria-hidden="true" className="flex-1 min-w-[12px] h-px bg-slate-200 dark:bg-white/10" />
                  )}
                </React.Fragment>
              );
            })}
          </ol>
        </nav>

        {/* Main Step Workspace */}
        <main className="glass-card rounded-3xl p-5 sm:p-8 border border-slate-200/80 dark:border-white/10 min-h-[420px]">
          <input
            ref={fileInputRef}
            id="icon-generator-file-input"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/avif,image/*"
            hidden
            onChange={(e) => void handleFileLoad(e.target.files?.[0] || null)}
          />

          <AnimatePresence mode="wait">
            {/* ==================== STEP 1: UPLOAD ==================== */}
            {step === 1 && (
              <motion.section
                key="step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileLoad(e.dataTransfer.files?.[0] || null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDragging(false);
                }}
              >
                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                    1. {t.iconStep1Title}
                  </h2>
                  <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                    {t.iconUploadHint}
                  </p>
                </div>

                {uploadError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-200 text-sm"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {!sourceFile ? (
                  <label
                    htmlFor="icon-generator-file-input"
                    className={`w-full min-h-[280px] sm:min-h-[320px] p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-primary bg-primary/10'
                        : 'border-slate-300 dark:border-slate-600 hover:border-primary hover:bg-primary/5 bg-white/50 dark:bg-slate-900/30'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center mb-4">
                      <UploadCloud className="w-8 h-8 text-primary" />
                    </div>
                    <span className="text-lg sm:text-xl font-bold text-text-dark dark:text-text-light">
                      {t.iconUploadTitle}
                    </span>
                    <span className="text-xs sm:text-sm text-text-dark/60 dark:text-text-light/60 mt-2">
                      {t.iconUploadSupported}
                    </span>
                    <span className="text-xs text-text-dark/45 dark:text-text-light/45 mt-3">
                      {t.iconPasteHint}
                    </span>
                  </label>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                    <div
                      className={`relative aspect-square max-h-[320px] w-full mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 flex items-center justify-center p-6 ${getPreviewBgClass(
                        previewBg
                      )}`}
                    >
                      {sourceUrl && (
                        <img
                          src={sourceUrl}
                          alt={sourceFile.name}
                          className="max-w-full max-h-full object-contain"
                        />
                      )}
                      <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5">
                        {bgSwatches.map((sw) => (
                          <button
                            key={sw.id}
                            type="button"
                            onClick={() => setPreviewBg(sw.id)}
                            aria-label={sw.label}
                            title={sw.label}
                            className={`w-6 h-6 rounded-md border-2 transition-transform ${sw.className} ${
                              previewBg === sw.id
                                ? 'border-primary scale-110'
                                : 'border-slate-300 dark:border-slate-600 opacity-80 hover:opacity-100'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-5">
                      <div className="space-y-2 pb-4 border-b border-slate-200/80 dark:border-white/10">
                        <div className="text-lg font-bold text-text-dark dark:text-text-light truncate">
                          {sourceFile.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-text-dark/65 dark:text-text-light/65 tabular-nums">
                          {sourceDims && (
                            <span>
                              {sourceDims.w}×{sourceDims.h}px
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatFileSize(sourceFile.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {sourceHasAlpha
                              ? t.iconTransparencyDetected
                              : t.iconNoTransparencyDetected}
                          </span>
                          {sourceDims && sourceDims.w === sourceDims.h && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{t.iconSquareRatioNote}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {sourceDims && sourceDims.w !== sourceDims.h && (
                        <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 rounded-xl">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <span>{t.iconNonSquareWarning}</span>
                        </div>
                      )}

                      {sourceDims && Math.max(sourceDims.w, sourceDims.h) < 256 && (
                        <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 rounded-xl">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <span>{t.iconLowResWarning}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => unlockAndGo(2)}
                          className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 transition-all whitespace-nowrap"
                        >
                          <span>{t.iconNextStep}</span>
                          <NextArrow className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                        >
                          <UploadCloud className="w-4 h-4" />
                          <span>{t.iconReplaceImage}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.section>
            )}

            {/* ==================== STEP 2: REMOVE BACKGROUND (OPTIONAL) ==================== */}
            {step === 2 && sourceCanvas && (
              <motion.section
                key="step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                        2. {t.iconStep2Title}
                      </h2>
                      <span className="text-xs text-text-dark/55 dark:text-text-light/55">
                        · {t.iconOptionalTag}
                      </span>
                    </div>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.iconRemoveBgSubtitle}
                    </p>
                  </div>

                  {/* Background swatches */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {bgSwatches.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => setPreviewBg(sw.id)}
                        aria-label={sw.label}
                        title={sw.label}
                        className={`w-7 h-7 rounded-lg border-2 transition-transform ${sw.className} ${
                          previewBg === sw.id
                            ? 'border-primary scale-110'
                            : 'border-slate-300 dark:border-slate-600 opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Quality Mode Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isRemovingBg}
                    onClick={() => setQualityMode('fast')}
                    className={`text-start p-4 rounded-2xl border transition-all flex items-start gap-3 ${
                      qualityMode === 'fast'
                        ? 'border-primary bg-primary/10 dark:bg-primary/15'
                        : 'border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 hover:border-slate-300 dark:hover:border-white/20'
                    } ${isRemovingBg ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <Zap className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-text-dark dark:text-text-light">
                        {t.iconModeFastTitle}
                      </div>
                      <div className="text-xs text-text-dark/65 dark:text-text-light/65">
                        {t.iconModeFastDesc}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isRemovingBg}
                    onClick={() => setQualityMode('pro')}
                    className={`text-start p-4 rounded-2xl border transition-all flex items-start gap-3 ${
                      qualityMode === 'pro'
                        ? 'border-secondary bg-secondary/10 dark:bg-secondary/15'
                        : 'border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 hover:border-slate-300 dark:hover:border-white/20'
                    } ${isRemovingBg ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <Wand2 className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-text-dark dark:text-text-light">
                        {t.iconModeProTitle}
                      </div>
                      <div className="text-xs text-text-dark/65 dark:text-text-light/65">
                        {t.iconModeProDesc}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Error Alert */}
                {bgError && (
                  <div
                    role="alert"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-200 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{bgError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRunBgRemoval()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t.iconRetry}</span>
                    </button>
                  </div>
                )}

                {/* Preview Area */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-text-dark/60 dark:text-text-light/60">
                      {t.beforeLabel}
                    </div>
                    <div
                      className={`h-[240px] rounded-2xl border border-slate-200 dark:border-white/10 flex items-center justify-center p-5 overflow-hidden ${getPreviewBgClass(
                        previewBg
                      )}`}
                    >
                      {sourceUrl && (
                        <img
                          src={sourceUrl}
                          alt={t.beforeLabel}
                          className="max-w-full max-h-full object-contain"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-text-dark/60 dark:text-text-light/60">
                      <span>{t.afterLabel}</span>
                      {bgRemovedBlob && (
                        <span className="tabular-nums">{formatFileSize(bgRemovedBlob.size)}</span>
                      )}
                    </div>
                    <div
                      className={`relative h-[240px] rounded-2xl border border-slate-200 dark:border-white/10 flex items-center justify-center p-5 overflow-hidden ${getPreviewBgClass(
                        previewBg
                      )}`}
                    >
                      {isRemovingBg ? (
                        <div className="flex flex-col items-center gap-3 text-center bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm px-5 py-4 rounded-xl border border-slate-200 dark:border-white/10">
                          <Loader2 className="w-6 h-6 text-primary animate-spin" />
                          <div className="text-sm font-semibold text-text-dark dark:text-text-light">
                            {getBgLoadingLabel()}
                          </div>
                          <div className="text-xs text-text-dark/60 dark:text-text-light/60 font-mono tabular-nums">
                            {elapsedSeconds}s
                          </div>
                          <button
                            type="button"
                            onClick={handleCancelBgRemoval}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-text-dark/70 dark:text-text-light/70 hover:text-red-600 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{t.iconCancel}</span>
                          </button>
                        </div>
                      ) : bgRemovedUrl && useRemovedBg ? (
                        <img
                          src={bgRemovedUrl}
                          alt={t.afterLabel}
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <div className="text-center space-y-2 max-w-[220px]">
                          <Sparkles className="w-7 h-7 text-text-dark/30 dark:text-text-light/30 mx-auto" />
                          <p className="text-xs text-text-dark/55 dark:text-text-light/55">
                            {bgSkipped ? t.iconSkippedLabel : t.iconRunRemoveBg}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    disabled={isRemovingBg}
                    onClick={() => setStep(1)}
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.iconPrevStep}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    {!bgRemovedUrl || !useRemovedBg ? (
                      <button
                        type="button"
                        disabled={isRemovingBg}
                        onClick={() => void handleRunBgRemoval()}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 transition-all disabled:opacity-50 whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>{t.iconRunRemoveBg}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isRemovingBg}
                          onClick={() => {
                            setUseRemovedBg(false);
                            setBgSkipped(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                        >
                          <span>{t.iconUseOriginalInstead}</span>
                        </button>
                        {qualityMode !== 'pro' && (
                          <button
                            type="button"
                            disabled={isRemovingBg}
                            onClick={() => void handleRunBgRemoval('pro')}
                            className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-secondary/15 border border-secondary/30 text-secondary font-semibold text-xs sm:text-sm hover:bg-secondary/25 transition-colors whitespace-nowrap"
                          >
                            <Wand2 className="w-4 h-4" />
                            <span>{t.iconReRunWithPro}</span>
                          </button>
                        )}
                      </>
                    )}

                    {bgRemovedUrl && useRemovedBg ? (
                      <button
                        type="button"
                        disabled={isRemovingBg}
                        onClick={() => unlockAndGo(3)}
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                      >
                        <span>{t.iconNextStep}</span>
                        <NextArrow className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isRemovingBg}
                        onClick={() => {
                          setUseRemovedBg(false);
                          setBgSkipped(true);
                          unlockAndGo(3);
                        }}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <SkipForward className="w-4 h-4" />
                        <span>{t.iconSkipStep}</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 3: TRIM TRANSPARENT MARGINS (OPTIONAL) ==================== */}
            {step === 3 && activeAfterBgCanvas && trimResult && (
              <motion.section
                key="step-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                        3. {t.iconStep3Title}
                      </h2>
                      <span className="text-xs text-text-dark/55 dark:text-text-light/55">
                        · {t.iconOptionalTag}
                      </span>
                    </div>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.iconTrimSubtitle}
                    </p>
                  </div>

                  {/* Preview background swatches */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {bgSwatches.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => setPreviewBg(sw.id)}
                        aria-label={sw.label}
                        title={sw.label}
                        className={`w-7 h-7 rounded-lg border-2 transition-transform ${sw.className} ${
                          previewBg === sw.id
                            ? 'border-primary scale-110'
                            : 'border-slate-300 dark:border-slate-600 opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Live trim + framing preview */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-text-dark/65 dark:text-text-light/65">
                      <span className="font-semibold">
                        {applyTrim && !trimSkipped ? t.iconTrimAfter : t.iconTrimBefore}
                      </span>
                      <span className="tabular-nums font-mono">
                        {finalBaseCanvas
                          ? `${finalBaseCanvas.width}×${finalBaseCanvas.height}px`
                          : ''}
                      </span>
                    </div>
                    <div
                      className={`aspect-square max-h-[300px] w-full mx-auto rounded-2xl border border-slate-200 dark:border-white/10 flex items-center justify-center p-4 overflow-hidden ${getPreviewBgClass(
                        previewBg
                      )}`}
                    >
                      {(framedPreviewUrl || trimmedPreviewUrl) && (
                        <img
                          src={framedPreviewUrl || trimmedPreviewUrl || ''}
                          alt={t.iconStep3Title}
                          className="w-full h-full object-contain rounded-lg"
                        />
                      )}
                    </div>
                  </div>

                  {/* Trim controls */}
                  <div className="space-y-5">
                    {/* Trim toggle buttons */}
                    <div
                      role="radiogroup"
                      aria-label={t.iconStep3Title}
                      className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-white/10 w-full"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={applyTrim && !trimSkipped}
                        onClick={() => {
                          setApplyTrim(true);
                          setTrimSkipped(false);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                          applyTrim && !trimSkipped
                            ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                            : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        <Scissors className="w-4 h-4 shrink-0" />
                        <span>{t.iconTrimApply}</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!applyTrim || trimSkipped}
                        onClick={() => {
                          setApplyTrim(false);
                          setTrimSkipped(true);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                          !applyTrim || trimSkipped
                            ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                            : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        <span>{t.iconTrimRestore}</span>
                      </button>
                    </div>

                    {/* Trim dimension summary */}
                    <div className="text-xs text-text-dark/70 dark:text-text-light/70 pb-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center gap-2 tabular-nums">
                      {trimResult.wasTrimmed ? (
                        <>
                          <span>
                            {trimResult.originalWidth}×{trimResult.originalHeight}px
                          </span>
                          <span aria-hidden="true">→</span>
                          <span className="font-bold text-text-dark dark:text-text-light">
                            {trimResult.trimmedWidth}×{trimResult.trimmedHeight}px
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {t.iconTrimSavedInfo(trimSavedPercent)}
                          </span>
                        </>
                      ) : (
                        <span>{t.iconTrimNoChange}</span>
                      )}
                    </div>

                    {/* Safe margin slider */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <label
                          htmlFor="icon-padding-slider"
                          className="font-semibold text-text-dark dark:text-text-light"
                        >
                          {t.iconTrimPaddingLabel}
                        </label>
                        <span className="font-mono tabular-nums text-xs font-bold text-primary">
                          {paddingPercent}%
                        </span>
                      </div>
                      <input
                        id="icon-padding-slider"
                        type="range"
                        min={0}
                        max={20}
                        step={1}
                        value={paddingPercent}
                        onChange={(e) => setPaddingPercent(Number(e.target.value))}
                        className="w-full accent-primary cursor-pointer"
                      />
                      <p className="text-xs text-text-dark/55 dark:text-text-light/55">
                        {t.iconTrimPaddingHint}
                      </p>
                    </div>

                    {/* Export background color */}
                    <div className="space-y-2">
                      <div className="text-sm font-semibold text-text-dark dark:text-text-light">
                        {t.iconBgColorLabel}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExportBgColor(null)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            exportBgColor === null
                              ? 'border-primary bg-primary/15 text-text-dark dark:text-white'
                              : 'border-slate-200 dark:border-white/15 text-text-dark/70 dark:text-text-light/70'
                          }`}
                        >
                          {t.iconBgTransparent}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportBgColor('#ffffff')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            exportBgColor === '#ffffff'
                              ? 'border-primary bg-primary/15 text-text-dark dark:text-white'
                              : 'border-slate-200 dark:border-white/15 text-text-dark/70 dark:text-text-light/70'
                          }`}
                        >
                          {t.iconBgWhite}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportBgColor('#000000')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            exportBgColor === '#000000'
                              ? 'border-primary bg-primary/15 text-text-dark dark:text-white'
                              : 'border-slate-200 dark:border-white/15 text-text-dark/70 dark:text-text-light/70'
                          }`}
                        >
                          {t.iconBgBlack}
                        </button>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/15 cursor-pointer text-text-dark/75 dark:text-text-light/75">
                          <input
                            type="color"
                            value={customExportBg}
                            onChange={(e) => {
                              setCustomExportBg(e.target.value);
                              setExportBgColor(e.target.value);
                            }}
                            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                          />
                          <span>{t.iconBgCustom}</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.iconPrevStep}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setApplyTrim(false);
                        setTrimSkipped(true);
                        unlockAndGo(4);
                      }}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                    >
                      <SkipForward className="w-4 h-4" />
                      <span>{t.iconSkipStep}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTrimSkipped(false);
                        unlockAndGo(4);
                      }}
                      className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <span>{t.iconNextStep}</span>
                      <NextArrow className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 4: SELECT ICON PACKS & SIZES ==================== */}
            {step === 4 && (
              <motion.section
                key="step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                      4. {t.iconStep4Title}
                    </h2>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.iconPresetsSubtitle}
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-text-dark/70 dark:text-text-light/70 tabular-nums whitespace-nowrap">
                    {t.iconSelectedPacksCount(selectedPresets.length, selectedUniqueSizes.length)}
                  </div>
                </div>

                {/* Category Filter & Bulk Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/10 overflow-x-auto">
                    {categoryTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          categoryFilter === tab.id
                            ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                            : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPresets(ICON_PRESETS.map((p) => p.id))}
                      className="text-xs font-semibold text-accent hover:underline whitespace-nowrap"
                    >
                      {t.iconSelectAll}
                    </button>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPresets([]);
                        setCustomSizes([]);
                      }}
                      className="text-xs font-semibold text-text-dark/60 dark:text-text-light/60 hover:text-red-600 whitespace-nowrap"
                    >
                      {t.iconClearAll}
                    </button>
                  </div>
                </div>

                {/* Presets Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPresets.map((preset) => {
                    const selected = selectedPresets.includes(preset.id);
                    const PresetIcon = PRESET_ICON_MAP[preset.id] || Package;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleTogglePreset(preset.id)}
                        className={`text-start p-4 rounded-2xl border transition-all flex flex-col gap-2.5 ${
                          selected
                            ? 'border-primary bg-primary/10 dark:bg-primary/15'
                            : 'border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 hover:border-slate-300 dark:hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PresetIcon
                              className={`w-5 h-5 shrink-0 ${
                                selected
                                  ? 'text-primary'
                                  : 'text-text-dark/55 dark:text-text-light/55'
                              }`}
                            />
                            <span className="font-bold text-sm text-text-dark dark:text-text-light truncate">
                              {isHebrew ? preset.labelHe : preset.labelEn}
                            </span>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              selected
                                ? 'bg-primary border-primary text-slate-950'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        </div>
                        <div className="text-xs text-text-dark/60 dark:text-text-light/60">
                          {isHebrew ? preset.subtitleHe : preset.subtitleEn}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-text-dark/55 dark:text-text-light/55 leading-relaxed">
                          {preset.sizes.join(' · ')} px
                          {preset.includesIco ? ' + ICO' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom sizes + Output Options */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-200/80 dark:border-white/10">
                  {/* Custom sizes input */}
                  <div className="space-y-3">
                    <label
                      htmlFor="custom-size-input"
                      className="block text-sm font-bold text-text-dark dark:text-text-light"
                    >
                      {t.iconCustomSizesTitle}
                    </label>
                    <form onSubmit={handleAddCustomSize} className="flex items-center gap-2">
                      <input
                        id="custom-size-input"
                        type="number"
                        min={8}
                        max={2048}
                        value={customSizeInput}
                        onChange={(e) => {
                          setCustomSizeInput(e.target.value);
                          if (customSizeError) setCustomSizeError(null);
                        }}
                        placeholder={t.iconCustomSizePlaceholder}
                        className="flex-1 h-10 px-3.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/15 text-sm text-text-dark dark:text-text-light outline-none focus:border-primary tabular-nums"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t.iconAddCustomSize}</span>
                      </button>
                    </form>
                    {customSizeError && (
                      <p className="text-xs text-red-600 dark:text-red-400">{customSizeError}</p>
                    )}
                    {customSizes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {customSizes.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() =>
                              setCustomSizes((prev) => prev.filter((item) => item !== sz))
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-xs font-mono tabular-nums text-text-dark dark:text-text-light hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
                          >
                            <span>
                              {sz}×{sz}
                            </span>
                            <Trash2 className="w-3 h-3 opacity-60" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Naming prefix, ICO & ZIP layout */}
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="icon-prefix-input"
                        className="block text-sm font-bold text-text-dark dark:text-text-light"
                      >
                        {t.iconNamingPrefixLabel}
                      </label>
                      <input
                        id="icon-prefix-input"
                        type="text"
                        value={filePrefix}
                        onChange={(e) => setFilePrefix(e.target.value)}
                        dir="ltr"
                        className="w-full h-10 px-3.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/15 text-sm font-mono text-text-dark dark:text-text-light outline-none focus:border-primary"
                      />
                      <p className="text-xs text-text-dark/55 dark:text-text-light/55 font-mono">
                        {t.iconNamingExample(sanitizedPrefix)}
                      </p>
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeIco}
                        onChange={(e) => setIncludeIco(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-primary rounded"
                      />
                      <div>
                        <div className="text-sm font-semibold text-text-dark dark:text-text-light">
                          {t.iconIncludeIcoLabel}
                        </div>
                        <div className="text-xs text-text-dark/55 dark:text-text-light/55">
                          {t.iconIncludeIcoHint}
                          {anySelectedPresetSuggestsIco ? ' · ★' : ''}
                        </div>
                      </div>
                    </label>

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-text-dark/70 dark:text-text-light/70">
                        {t.iconFolderStructureLabel}
                      </div>
                      <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-white/10 w-full">
                        <button
                          type="button"
                          onClick={() => setFolderMode('flat')}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            folderMode === 'flat'
                              ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                              : 'text-text-dark/65 dark:text-text-light/65'
                          }`}
                        >
                          {t.iconFolderFlat}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFolderMode('grouped')}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            folderMode === 'grouped'
                              ? 'bg-white dark:bg-slate-800 text-text-dark dark:text-white shadow-sm'
                              : 'text-text-dark/65 dark:text-text-light/65'
                          }`}
                        >
                          {t.iconFolderGrouped}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live summary of files to generate */}
                {selectedUniqueSizes.length > 0 ? (
                  <div className="text-xs text-text-dark/65 dark:text-text-light/65 pt-3 border-t border-slate-200/60 dark:border-white/10 leading-relaxed">
                    <span className="font-bold text-text-dark dark:text-text-light me-2">
                      {t.iconSelectedSizesPreview} ({selectedUniqueSizes.length}):
                    </span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {selectedUniqueSizes.map((sz) => formatIconFilename(sanitizedPrefix, sz)).join(', ')}
                      {includeIco ? `, ${sanitizedPrefix}.ico` : ''}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                    {t.iconSelectAtLeastOne}
                  </p>
                )}

                {/* Actions bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.iconPrevStep}</span>
                  </button>

                  <button
                    type="button"
                    disabled={selectedUniqueSizes.length === 0}
                    onClick={() => unlockAndGo(5)}
                    className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 transition-all disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Layers className="w-4 h-4" />
                    <span>{t.iconNextStep}</span>
                    <NextArrow className="w-4 h-4" />
                  </button>
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 5: DOWNLOAD ZIP ==================== */}
            {step === 5 && (
              <motion.section
                key="step-5"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                      5. {t.iconStep5Title}
                    </h2>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.iconDownloadSubtitle}
                    </p>
                  </div>

                  {/* Primary Download ZIP CTA */}
                  <button
                    type="button"
                    disabled={isGenerating || isZipping || generatedIcons.length === 0}
                    onClick={() => void handleDownloadZip()}
                    className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-2xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm sm:text-base shadow-md hover:brightness-105 transition-all disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isZipping ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <FileArchive className="w-5 h-5" />
                    )}
                    <span>{isZipping ? t.iconBuildingZip : t.iconDownloadZipButton}</span>
                  </button>
                </div>

                {zipDownloaded && (
                  <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 text-sm font-semibold">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{t.iconDownloadedSuccess}</span>
                  </div>
                )}

                {/* Flat Metric Summary Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200/80 dark:border-white/10">
                  <div>
                    <div className="text-xs text-text-dark/55 dark:text-text-light/55">
                      {t.iconTotalFilesLabel}
                    </div>
                    <div className="text-xl font-bold tabular-nums text-text-dark dark:text-text-light mt-0.5">
                      {generatedIcons.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-text-dark/55 dark:text-text-light/55">
                      {t.iconSourceSizeLabel}
                    </div>
                    <div className="text-xl font-bold tabular-nums text-text-dark dark:text-text-light mt-0.5">
                      {finalBaseCanvas
                        ? `${finalBaseCanvas.width}×${finalBaseCanvas.height}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-text-dark/55 dark:text-text-light/55">
                      {t.iconEstimatedZipLabel}
                    </div>
                    <div className="text-xl font-bold tabular-nums text-text-dark dark:text-text-light mt-0.5">
                      {formatFileSize(totalRawBytes)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-text-dark/55 dark:text-text-light/55">
                      {folderMode === 'grouped' ? t.iconFolderGrouped : t.iconFolderFlat}
                    </div>
                    <div className="text-sm font-bold text-text-dark dark:text-text-light mt-1.5 flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                      <span>{generatedIco ? t.iconIcoIncludedLabel : t.iconIcoNotIncludedLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Preview Background Swatches */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-text-dark dark:text-text-light">
                    {t.iconFileListHeading}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {bgSwatches.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => setPreviewBg(sw.id)}
                        aria-label={sw.label}
                        title={sw.label}
                        className={`w-6 h-6 rounded-md border-2 transition-transform ${sw.className} ${
                          previewBg === sw.id
                            ? 'border-primary scale-110'
                            : 'border-slate-300 dark:border-slate-600 opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {isGenerating ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-text-dark/70 dark:text-text-light/70">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                    <span className="text-sm font-semibold">{t.iconGeneratingPreview}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                    {generatedIcons.map((item) => (
                      <div
                        key={item.filename}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/5 overflow-hidden flex flex-col"
                      >
                        <div
                          className={`h-28 flex items-center justify-center p-3 ${getPreviewBgClass(
                            previewBg
                          )}`}
                        >
                          <img
                            src={item.url}
                            alt={item.filename}
                            style={{
                              width: Math.min(84, Math.max(20, item.size)),
                              height: Math.min(84, Math.max(20, item.size)),
                            }}
                            className="object-contain"
                          />
                        </div>
                        <div className="p-3 flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-white/10">
                          <div className="min-w-0">
                            <div
                              dir="ltr"
                              className="text-xs font-mono font-bold text-text-dark dark:text-text-light truncate"
                              title={item.filename}
                            >
                              {item.filename}
                            </div>
                            <div className="text-[11px] tabular-nums text-text-dark/55 dark:text-text-light/55">
                              {item.size}×{item.size}px · {formatFileSize(item.blob.size)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerBlobDownload(item.blob, item.filename)}
                            title={t.iconDownloadSingle}
                            aria-label={`${t.iconDownloadSingle} ${item.filename}`}
                            className="p-2 rounded-lg text-text-dark/65 dark:text-text-light/65 hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {generatedIco && (
                      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/5 overflow-hidden flex flex-col">
                        <div
                          className={`h-28 flex items-center justify-center p-3 ${getPreviewBgClass(
                            previewBg
                          )}`}
                        >
                          <div className="flex flex-col items-center gap-1.5 text-text-dark/75 dark:text-text-light/75">
                            <Monitor className="w-9 h-9 text-primary" />
                            <span className="text-[10px] font-mono tabular-nums">
                              {generatedIco.sizes.length} sizes
                            </span>
                          </div>
                        </div>
                        <div className="p-3 flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-white/10">
                          <div className="min-w-0">
                            <div
                              dir="ltr"
                              className="text-xs font-mono font-bold text-text-dark dark:text-text-light truncate"
                            >
                              {sanitizedPrefix}.ico
                            </div>
                            <div className="text-[11px] tabular-nums text-text-dark/55 dark:text-text-light/55 truncate">
                              {generatedIco.sizes.join('/')} · {formatFileSize(generatedIco.blob.size)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(generatedIco.blob, `${sanitizedPrefix}.ico`)
                            }
                            title={t.iconDownloadSingle}
                            aria-label={`${t.iconDownloadSingle} ${sanitizedPrefix}.ico`}
                            className="p-2 rounded-lg text-text-dark/65 dark:text-text-light/65 hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Navigation */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.iconEditStep}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-sm font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.iconStartOver}</span>
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        <div className="pt-2">
          <AdSlot variant="responsiveBanner" accentColor="#79C9E8" />
        </div>
      </div>
    </div>
  );
};

export default IconGenerator;
