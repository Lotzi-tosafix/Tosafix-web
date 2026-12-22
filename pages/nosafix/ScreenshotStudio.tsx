import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import JSZip from 'jszip';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  Download,
  Check,
  ChevronRight,
  ChevronLeft,
  SkipForward,
  Loader2,
  AlertCircle,
  RefreshCw,
  X,
  Plus,
  Trash2,
  FileArchive,
  Monitor,
  Smartphone,
  Globe,
  Apple,
  Puzzle,
  Code2,
  Gamepad2,
  ShoppingBag,
  AppWindow,
  Crop,
  Maximize2,
  Move,
  ZoomIn,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';
import {
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  formatFileSize,
  blobToCanvas,
} from '../../utils/imageProcessing';
import {
  SCREENSHOT_PLATFORMS,
  ALL_SCREENSHOT_SPECS,
  ScreenshotCategory,
  ScreenshotPlatformId,
  ScreenshotSpec,
  ExportFormat,
  formatAspectRatio,
  formatExtensionFromMime,
  formatScreenshotFilename,
  sanitizeScreenshotPrefix,
  getPlatformById,
} from '../../utils/screenshotPresets';
import {
  FrameTransform,
  FitMode,
  BgStyle,
  DEFAULT_FRAME_TRANSFORM,
  renderScreenshotCanvas,
  canvasToExportBlob,
  computeCoverCropStats,
} from '../../utils/screenshotProcessing';

type WizardStep = 1 | 2 | 3 | 4;
type CategoryFilter = 'all' | ScreenshotCategory;
type FolderLayout = 'flat' | 'by-platform' | 'by-screenshot';

interface UploadedShot {
  id: string;
  file: File;
  name: string;
  url: string;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  sizeBytes: number;
}

interface CustomSpecItem extends ScreenshotSpec {
  isCustom: true;
}

interface GeneratedOutputItem {
  key: string;
  shotId: string;
  shotIndex: number;
  shotName: string;
  spec: ScreenshotSpec;
  platformFolder: string;
  filename: string;
  blob: Blob;
  url: string;
}

const CHECKER_BG_CLASS =
  'bg-[#e5e7eb] bg-[linear-gradient(45deg,#cbd5e1_25%,transparent_25%),linear-gradient(-45deg,#cbd5e1_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#cbd5e1_75%),linear-gradient(-45deg,transparent_75%,#cbd5e1_75%)] [background-size:16px_16px] [background-position:0_0,0_8px,8px_-8px,-8px_0px] dark:bg-[#1e293b] dark:bg-[linear-gradient(45deg,#334155_25%,transparent_25%),linear-gradient(-45deg,#334155_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#334155_75%),linear-gradient(-45deg,transparent_75%,#334155_75%)]';

const PLATFORM_ICON_MAP: Record<
  ScreenshotPlatformId,
  React.ComponentType<{ className?: string }>
> = {
  'chrome-web-store': Puzzle,
  'edge-addons': Globe,
  'firefox-addons': AppWindow,
  'vscode-marketplace': Code2,
  'google-play': Smartphone,
  'app-store': Apple,
  'microsoft-store': ShoppingBag,
  'macos-store': Monitor,
  steam: Gamepad2,
  'web-og': Globe,
};

const SOLID_BG_SWATCHES = ['#0f172a', '#1e293b', '#ffffff', '#f1f5f9', '#000000', '#3b82f6'];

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

const makeOverrideKey = (shotId: string, specId: string) => `${shotId}__${specId}`;

const nextId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const ScreenshotStudio: React.FC = () => {
  useToolTracker('screenshot-studio');
  const { language, isHebrew } = useLanguage();
  const t = translations[language];

  // Wizard navigation
  const [step, setStep] = useState<WizardStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WizardStep>(1);
  const [cropSkipped, setCropSkipped] = useState<boolean>(false);

  // Step 1: Uploaded screenshots
  const [shots, setShots] = useState<UploadedShot[]>([]);
  const [isDraggingUpload, setIsDraggingUpload] = useState<boolean>(false);
  const [isDecoding, setIsDecoding] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shotsRef = useRef<UploadedShot[]>([]);

  // Step 2: Platform / Spec selection & export config
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [selectedSpecIds, setSelectedSpecIds] = useState<string[]>(['cws-1280x800']);
  const [customSpecs, setCustomSpecs] = useState<CustomSpecItem[]>([]);
  const [customW, setCustomW] = useState<string>('');
  const [customH, setCustomH] = useState<string>('');
  const [customSizeError, setCustomSizeError] = useState<string | null>(null);
  const [filePrefix, setFilePrefix] = useState<string>('screenshot');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [exportQuality, setExportQuality] = useState<number>(0.92);
  const [folderLayout, setFolderLayout] = useState<FolderLayout>('by-platform');

  // Step 3: Resize / Crop settings
  const [globalTransform, setGlobalTransform] = useState<FrameTransform>({
    ...DEFAULT_FRAME_TRANSFORM,
  });
  const [overrides, setOverrides] = useState<Record<string, FrameTransform>>({});
  const [activeShotId, setActiveShotId] = useState<string | null>(null);
  const [activeSpecId, setActiveSpecId] = useState<string | null>(null);
  const [editScope, setEditScope] = useState<'global' | 'current'>('global');
  const [appliedToast, setAppliedToast] = useState<boolean>(false);
  const [previewCanvasEl, setPreviewCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    initPanX: number;
    initPanY: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  // Step 4: Generation & Downloads
  const [generatedItems, setGeneratedItems] = useState<GeneratedOutputItem[]>([]);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [genProgress, setGenProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipDownloaded, setZipDownloaded] = useState<boolean>(false);
  const [outputFilterSpec, setOutputFilterSpec] = useState<string>('all');
  const [lightboxItem, setLightboxItem] = useState<GeneratedOutputItem | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const generatedItemsRef = useRef<GeneratedOutputItem[]>([]);

  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);

  useEffect(() => {
    generatedItemsRef.current = generatedItems;
  }, [generatedItems]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
      generatedItemsRef.current.forEach((g) => URL.revokeObjectURL(g.url));
    };
  }, []);

  // All available specs (built-in + custom)
  const allSpecsMap = useMemo(() => {
    const map = new Map<string, ScreenshotSpec>();
    ALL_SCREENSHOT_SPECS.forEach((s) => map.set(s.id, s));
    customSpecs.forEach((s) => map.set(s.id, s));
    return map;
  }, [customSpecs]);

  const activeSpecs = useMemo<ScreenshotSpec[]>(() => {
    const list: ScreenshotSpec[] = [];
    selectedSpecIds.forEach((id) => {
      const spec = allSpecsMap.get(id);
      if (spec) list.push(spec);
    });
    return list;
  }, [selectedSpecIds, allSpecsMap]);

  const selectedPlatformCount = useMemo(() => {
    const set = new Set<string>();
    activeSpecs.forEach((spec) => set.add(spec.platformId));
    return set.size;
  }, [activeSpecs]);

  // Keep active preview shot & spec valid
  useEffect(() => {
    if (shots.length > 0 && (!activeShotId || !shots.some((s) => s.id === activeShotId))) {
      setActiveShotId(shots[0].id);
    } else if (shots.length === 0) {
      setActiveShotId(null);
    }
  }, [shots, activeShotId]);

  useEffect(() => {
    if (
      activeSpecs.length > 0 &&
      (!activeSpecId || !activeSpecs.some((sp) => sp.id === activeSpecId))
    ) {
      setActiveSpecId(activeSpecs[0].id);
    } else if (activeSpecs.length === 0) {
      setActiveSpecId(null);
    }
  }, [activeSpecs, activeSpecId]);

  const activeShot = useMemo(
    () => shots.find((s) => s.id === activeShotId) || shots[0] || null,
    [shots, activeShotId]
  );

  const activeSpec = useMemo(
    () => activeSpecs.find((s) => s.id === activeSpecId) || activeSpecs[0] || null,
    [activeSpecs, activeSpecId]
  );

  const currentOverrideKey =
    activeShot && activeSpec ? makeOverrideKey(activeShot.id, activeSpec.id) : '';
  const hasCurrentOverride = Boolean(currentOverrideKey && overrides[currentOverrideKey]);

  const getTransformFor = useCallback(
    (shotId: string, specId: string): FrameTransform => {
      const ov = overrides[makeOverrideKey(shotId, specId)];
      return ov || globalTransform;
    },
    [overrides, globalTransform]
  );

  const activeTransform = useMemo<FrameTransform>(() => {
    if (activeShot && activeSpec && overrides[currentOverrideKey]) {
      return overrides[currentOverrideKey];
    }
    return globalTransform;
  }, [activeShot, activeSpec, currentOverrideKey, overrides, globalTransform]);

  // Automatically sync editScope display when switching between items
  useEffect(() => {
    if (hasCurrentOverride) {
      setEditScope('current');
    } else {
      setEditScope('global');
    }
  }, [currentOverrideKey, hasCurrentOverride]);

  const updateActiveTransform = useCallback(
    (patch: Partial<FrameTransform>) => {
      if (editScope === 'current' && activeShot && activeSpec) {
        const key = makeOverrideKey(activeShot.id, activeSpec.id);
        setOverrides((prev) => ({
          ...prev,
          [key]: { ...(prev[key] || globalTransform), ...patch },
        }));
      } else {
        setGlobalTransform((prev) => ({ ...prev, ...patch }));
      }
      setZipDownloaded(false);
    },
    [editScope, activeShot, activeSpec, globalTransform]
  );

  const handleResetOverride = () => {
    if (!currentOverrideKey) return;
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[currentOverrideKey];
      return next;
    });
    setEditScope('global');
  };

  const handleApplyToAll = () => {
    const chosen = { ...activeTransform };
    setGlobalTransform(chosen);
    setOverrides({});
    setEditScope('global');
    setAppliedToast(true);
    window.setTimeout(() => setAppliedToast(false), 2000);
  };

  // File validation & multi-upload
  const validateFile = useCallback(
    (file: File): boolean => {
      const isImageMime = file.type.startsWith('image/');
      const hasExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
      if (!isImageMime && !(file.type === '' && hasExt)) return false;
      if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) return false;
      return true;
    },
    []
  );

  const handleFilesAdd = useCallback(
    async (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList);
      setUploadError(null);
      setIsDecoding(true);

      let skipped = 0;
      const added: UploadedShot[] = [];

      for (const file of files) {
        if (!validateFile(file)) {
          skipped += 1;
          continue;
        }
        try {
          const canvas = await blobToCanvas(file, 1920);
          added.push({
            id: nextId(),
            file,
            name: file.name || `screenshot-${shotsRef.current.length + added.length + 1}.png`,
            url: URL.createObjectURL(file),
            canvas,
            width: canvas.width,
            height: canvas.height,
            sizeBytes: file.size,
          });
        } catch {
          skipped += 1;
        }
      }

      if (!isMountedRef.current) {
        added.forEach((a) => URL.revokeObjectURL(a.url));
        return;
      }

      if (added.length > 0) {
        setShots((prev) => {
          const combined = [...prev, ...added];
          if (prev.length === 0) {
            const rawBase = added[0].name.replace(/\.[^/.]+$/, '');
            const cleanBase = sanitizeScreenshotPrefix(rawBase);
            if (cleanBase && cleanBase.length <= 24) {
              setFilePrefix(cleanBase);
            }
          }
          return combined;
        });
        setMaxUnlockedStep((prev) => (prev < 2 ? 2 : prev));
        setZipDownloaded(false);
      }

      if (skipped > 0) {
        setUploadError(
          added.length > 0
            ? t.sfSomeFilesSkipped(skipped)
            : files.length === 1 && files[0].size > MAX_FILE_SIZE_BYTES
              ? t.sfFileTooLarge(MAX_FILE_SIZE_MB)
              : t.sfUnsupportedFile
        );
      }

      setIsDecoding(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [validateFile, t]
  );

  // Support Ctrl+V paste on Step 1
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (step !== 1) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length > 0) {
        e.preventDefault();
        void handleFilesAdd(pasted);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [step, handleFilesAdd]);

  const handleRemoveShot = (id: string) => {
    setShots((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((s) => s.id !== id);
    });
    setOverrides((prev) => {
      const next: Record<string, FrameTransform> = {};
      Object.keys(prev).forEach((k) => {
        if (!k.startsWith(`${id}__`)) next[k] = prev[k];
      });
      return next;
    });
  };

  const handleMoveShot = (index: number, delta: -1 | 1) => {
    setShots((prev) => {
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleClearAllShots = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
    setOverrides({});
    setMaxUnlockedStep(1);
    setStep(1);
  };

  const handleTogglePlatform = (platformId: ScreenshotPlatformId) => {
    const platform = getPlatformById(platformId);
    if (!platform) return;
    const ids = platform.specs.map((s) => s.id);
    const allSelected = ids.every((id) => selectedSpecIds.includes(id));

    if (allSelected) {
      setSelectedSpecIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedSpecIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return Array.from(next);
      });
    }
  };

  const handleToggleSpec = (specId: string) => {
    setSelectedSpecIds((prev) =>
      prev.includes(specId) ? prev.filter((id) => id !== specId) : [...prev, specId]
    );
  };

  const handleAddCustomSpec = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(customW.trim());
    const h = Number(customH.trim());
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < 100 ||
      w > 4096 ||
      h < 100 ||
      h > 4096
    ) {
      setCustomSizeError(t.sfCustomSizeInvalid);
      return;
    }
    setCustomSizeError(null);
    const id = `custom-${w}x${h}`;
    if (!allSpecsMap.has(id)) {
      const newSpec: CustomSpecItem = {
        id,
        platformId: 'web-og',
        labelHe: `מותאם (${w}×${h})`,
        labelEn: `Custom (${w}×${h})`,
        width: w,
        height: h,
        slug: `custom-${w}x${h}`,
        isCustom: true,
      };
      setCustomSpecs((prev) => [...prev, newSpec]);
    }
    setSelectedSpecIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setCustomW('');
    setCustomH('');
  };

  const unlockAndGo = useCallback((target: WizardStep) => {
    setMaxUnlockedStep((prev) => (target > prev ? target : prev));
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Live preview render on Step 3
  useEffect(() => {
    if (step !== 3 || !activeShot || !activeSpec || !previewCanvasEl) return;

    const maxPreviewW = 840;
    const maxPreviewH = 520;
    const ratio = activeSpec.width / Math.max(1, activeSpec.height);
    let pW = maxPreviewW;
    let pH = Math.round(pW / ratio);
    if (pH > maxPreviewH) {
      pH = maxPreviewH;
      pW = Math.round(pH * ratio);
    }
    pW = Math.max(180, pW);
    pH = Math.max(120, pH);

    const rendered = renderScreenshotCanvas(
      activeShot.canvas,
      pW,
      pH,
      activeTransform,
      exportFormat
    );

    previewCanvasEl.width = pW;
    previewCanvasEl.height = pH;
    const ctx = previewCanvasEl.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, pW, pH);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [step, activeShot, activeSpec, activeTransform, exportFormat, previewCanvasEl]);

  // Pointer drag-to-pan for cover mode
  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTransform.fitMode !== 'cover') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initPanX: activeTransform.panX,
      initPanY: activeTransform.panY,
    };
    setIsPanning(true);
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !activeShot || !activeSpec || !previewCanvasEl) return;
    const rect = previewCanvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const sens = 2.0 / Math.max(1, activeTransform.zoom * 0.75);
    const nextPanX = Math.max(-1, Math.min(1, drag.initPanX - (dx / rect.width) * sens));
    const nextPanY = Math.max(-1, Math.min(1, drag.initPanY - (dy / rect.height) * sens));
    updateActiveTransform({ panX: nextPanX, panY: nextPanY });
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragStateRef.current = null;
      setIsPanning(false);
    }
  };

  // Generate all final screenshots on entering Step 4
  const generateAllOutputs = useCallback(async () => {
    if (shots.length === 0 || activeSpecs.length === 0) return;

    // Clean up previous generated object URLs before building new batch
    generatedItemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    setGeneratedItems([]);
    setIsGenerating(true);
    setZipDownloaded(false);
    setOutputFilterSpec('all');

    const total = shots.length * activeSpecs.length;
    setGenProgress({ done: 0, total });

    const created: GeneratedOutputItem[] = [];
    let count = 0;

    try {
      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        for (const spec of activeSpecs) {
          if (!isMountedRef.current) {
            created.forEach((it) => URL.revokeObjectURL(it.url));
            return;
          }

          const tf = getTransformFor(shot.id, spec.id);
          const rendered = renderScreenshotCanvas(
            shot.canvas,
            spec.width,
            spec.height,
            tf,
            exportFormat
          );
          const blob = await canvasToExportBlob(rendered, exportFormat, exportQuality);
          const platform = getPlatformById(spec.platformId);
          const isCustomSpec = spec.id.startsWith('custom-');
          const filename = formatScreenshotFilename(
            filePrefix,
            i,
            spec.slug,
            spec.width,
            spec.height,
            exportFormat
          );

          created.push({
            key: `${shot.id}-${spec.id}`,
            shotId: shot.id,
            shotIndex: i,
            shotName: shot.name,
            spec,
            platformFolder: isCustomSpec ? 'custom' : platform?.folderName || 'screenshots',
            filename,
            blob,
            url: URL.createObjectURL(blob),
          });

          count += 1;
          setGenProgress({ done: count, total });
          // Yield to browser paint loop for responsive progress updates
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (!isMountedRef.current) {
        created.forEach((it) => URL.revokeObjectURL(it.url));
        return;
      }

      setGeneratedItems(created);
    } finally {
      if (isMountedRef.current) setIsGenerating(false);
    }
  }, [shots, activeSpecs, getTransformFor, exportFormat, exportQuality, filePrefix]);

  useEffect(() => {
    if (step === 4) {
      void generateAllOutputs();
    }
  }, [step, generateAllOutputs]);

  const handleDownloadZip = async () => {
    if (generatedItems.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      generatedItems.forEach((item) => {
        if (folderLayout === 'by-platform') {
          zip.folder(item.platformFolder)?.file(item.filename, item.blob);
        } else if (folderLayout === 'by-screenshot') {
          const shotFolder = `shot-${String(item.shotIndex + 1).padStart(2, '0')}`;
          zip.folder(shotFolder)?.file(item.filename, item.blob);
        } else {
          zip.file(item.filename, item.blob);
        }
      });

      const safePrefix = sanitizeScreenshotPrefix(filePrefix);
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, `${safePrefix}-screenshots.zip`);
      setZipDownloaded(true);
    } finally {
      setIsZipping(false);
    }
  };

  const handleResetAll = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    generatedItems.forEach((g) => URL.revokeObjectURL(g.url));
    setShots([]);
    setGeneratedItems([]);
    setOverrides({});
    setGlobalTransform({ ...DEFAULT_FRAME_TRANSFORM });
    setSelectedSpecIds(['cws-1280x800']);
    setCustomSpecs([]);
    setCropSkipped(false);
    setZipDownloaded(false);
    setUploadError(null);
    setMaxUnlockedStep(1);
    setStep(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const filteredPlatforms = useMemo(
    () =>
      categoryFilter === 'all'
        ? SCREENSHOT_PLATFORMS
        : SCREENSHOT_PLATFORMS.filter((p) => p.category === categoryFilter),
    [categoryFilter]
  );

  const visibleOutputs = useMemo(
    () =>
      outputFilterSpec === 'all'
        ? generatedItems
        : generatedItems.filter((item) => item.spec.id === outputFilterSpec),
    [generatedItems, outputFilterSpec]
  );

  const totalRawBytes = useMemo(
    () => generatedItems.reduce((sum, item) => sum + item.blob.size, 0),
    [generatedItems]
  );

  const activeCropStats = useMemo(() => {
    if (!activeShot || !activeSpec) return null;
    return computeCoverCropStats(
      activeShot.width,
      activeShot.height,
      activeSpec.width,
      activeSpec.height,
      activeTransform.zoom
    );
  }, [activeShot, activeSpec, activeTransform.zoom]);

  const wizardSteps: { id: WizardStep; short: string; title: string; optional?: boolean }[] = [
    { id: 1, short: t.sfStep1Short, title: t.sfStep1Title },
    { id: 2, short: t.sfStep2Short, title: t.sfStep2Title },
    { id: 3, short: t.sfStep3Short, title: t.sfStep3Title, optional: true },
    { id: 4, short: t.sfStep4Short, title: t.sfStep4Title },
  ];

  const isStepCompleted = (id: WizardStep): boolean => {
    if (id === 1) return shots.length > 0;
    if (id === 2) return step > 2 && activeSpecs.length > 0;
    if (id === 3) return cropSkipped || step > 3;
    if (id === 4) return zipDownloaded;
    return false;
  };

  const categoryTabs: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: t.sfCatAll },
    { id: 'extensions', label: t.sfCatExtensions },
    { id: 'mobile', label: t.sfCatMobile },
    { id: 'desktop', label: t.sfCatDesktop },
    { id: 'web', label: t.sfCatWeb },
  ];

  const exampleFilename = activeSpecs[0]
    ? formatScreenshotFilename(
        filePrefix,
        0,
        activeSpecs[0].slug,
        activeSpecs[0].width,
        activeSpecs[0].height,
        exportFormat
      )
    : `${sanitizeScreenshotPrefix(filePrefix)}-01-screenshot-1280x800.${formatExtensionFromMime(
        exportFormat
      )}`;

  const PrevArrow = isHebrew ? ChevronRight : ChevronLeft;
  const NextArrow = isHebrew ? ChevronLeft : ChevronRight;

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{`${t.screenshotStudioPageTitle} | ${t.nosafix}`}</title>
        <meta name="description" content={t.screenshotStudioDescription} />
      </Helmet>

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
              <span>{t.nosafix}</span>
              <span aria-hidden="true">·</span>
              <span>PNG, JPG, WebP, ZIP</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold font-rubik text-text-dark dark:text-text-light">
              <span className="bg-gradient-to-r from-primary via-accent to-secondary bg-clip-text text-transparent">
                {t.screenshotStudioPageTitle}
              </span>
            </h1>
            <p className="text-sm md:text-base text-text-dark/70 dark:text-text-light/70 max-w-2xl">
              {t.screenshotStudioPageSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {shots.length > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.sfStartOver}</span>
              </button>
            )}
            <ToolRating toolId="screenshot-studio" />
          </div>
        </header>

        {/* Horizontal 4-Step Progress Stepper */}
        <nav
          aria-label="Wizard steps"
          className="glass-card rounded-2xl p-3 sm:p-4 border border-slate-200/80 dark:border-white/10"
        >
          <ol className="flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto">
            {wizardSteps.map((ws, index) => {
              const isCurrent = step === ws.id;
              const isReachable =
                ws.id <= maxUnlockedStep && (ws.id === 1 || shots.length > 0);
              const done = isStepCompleted(ws.id);
              const isSkippedStep = ws.id === 3 && cropSkipped;

              return (
                <React.Fragment key={ws.id}>
                  <li className="shrink-0">
                    <button
                      type="button"
                      disabled={!isReachable}
                      onClick={() => isReachable && setStep(ws.id)}
                      className={`group flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all whitespace-nowrap shrink-0 ${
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
                            {isSkippedStep ? t.sfSkippedLabel : t.sfOptionalTag}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                  {index < wizardSteps.length - 1 && (
                    <li
                      aria-hidden="true"
                      className="flex-1 min-w-[16px] h-px bg-slate-200 dark:bg-white/10"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </ol>
        </nav>

        {/* Main Workspace */}
        <main className="glass-card rounded-3xl p-5 sm:p-8 border border-slate-200/80 dark:border-white/10 min-h-[420px]">
          <input
            ref={fileInputRef}
            id="screenshot-studio-file-input"
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/*"
            hidden
            onChange={(e) => void handleFilesAdd(e.target.files)}
          />

          <AnimatePresence mode="wait">
            {/* ==================== STEP 1: UPLOAD ==================== */}
            {step === 1 && (
              <motion.section
                key="sf-step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingUpload(false);
                  void handleFilesAdd(e.dataTransfer.files);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingUpload(true);
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDraggingUpload(false);
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                      1. {t.sfStep1Title}
                    </h2>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.sfUploadHint}
                    </p>
                  </div>
                  {shots.length > 0 && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-semibold text-text-dark dark:text-text-light hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t.sfAddMore}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAllShots}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.sfClearImages}</span>
                      </button>
                    </div>
                  )}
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

                {shots.length === 0 ? (
                  <label
                    htmlFor="screenshot-studio-file-input"
                    className={`w-full min-h-[280px] sm:min-h-[320px] p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                      isDraggingUpload
                        ? 'border-primary bg-primary/10'
                        : 'border-slate-300 dark:border-slate-600 hover:border-primary hover:bg-primary/5 bg-white/50 dark:bg-slate-900/30'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center mb-4">
                      {isDecoding ? (
                        <Loader2 className="w-8 h-8 text-primary animate-spin" />
                      ) : (
                        <UploadCloud className="w-8 h-8 text-primary" />
                      )}
                    </div>
                    <span className="text-lg sm:text-xl font-bold text-text-dark dark:text-text-light">
                      {t.sfUploadTitle}
                    </span>
                    <span className="text-xs sm:text-sm text-text-dark/60 dark:text-text-light/60 mt-2">
                      {t.sfUploadSupported}
                    </span>
                    <span className="text-xs text-text-dark/45 dark:text-text-light/45 mt-3">
                      {t.sfPasteHint}
                    </span>
                  </label>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between text-xs text-text-dark/65 dark:text-text-light/65 tabular-nums border-b border-slate-200/80 dark:border-white/10 pb-3">
                      <span>{t.sfUploadedCount(shots.length)}</span>
                      <span>{t.sfLocalNote}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {shots.map((shot, idx) => (
                        <div
                          key={shot.id}
                          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[16/10] bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center overflow-hidden">
                            <img
                              src={shot.url}
                              alt={shot.name}
                              className="w-full h-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveShot(shot.id)}
                              aria-label={t.sfRemoveImage}
                              title={t.sfRemoveImage}
                              className="absolute top-2 end-2 w-7 h-7 rounded-lg bg-slate-900/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="p-3.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold text-text-dark dark:text-text-light truncate">
                                {idx + 1}. {shot.name}
                              </div>
                              <div className="text-[11px] text-text-dark/60 dark:text-text-light/60 tabular-nums">
                                {shot.width}×{shot.height}px · {formatFileSize(shot.sizeBytes)} ·{' '}
                                {formatAspectRatio(shot.width, shot.height)}
                              </div>
                            </div>

                            {shots.length > 1 && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveShot(idx, -1)}
                                  aria-label={t.sfMoveEarlier}
                                  title={t.sfMoveEarlier}
                                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-white/10 flex items-center justify-center text-text-dark/70 dark:text-text-light/70 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                >
                                  <PrevArrow className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === shots.length - 1}
                                  onClick={() => handleMoveShot(idx, 1)}
                                  aria-label={t.sfMoveLater}
                                  title={t.sfMoveLater}
                                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-white/10 flex items-center justify-center text-text-dark/70 dark:text-text-light/70 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                >
                                  <NextArrow className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      <label
                        htmlFor="screenshot-studio-file-input"
                        className={`min-h-[180px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer transition-colors ${
                          isDraggingUpload
                            ? 'border-primary bg-primary/10'
                            : 'border-slate-300 dark:border-slate-600 hover:border-primary hover:bg-primary/5'
                        }`}
                      >
                        <Plus className="w-6 h-6 text-primary" />
                        <span className="text-xs font-semibold text-text-dark dark:text-text-light">
                          {t.sfAddMore}
                        </span>
                      </label>
                    </div>

                    <div className="flex items-center justify-end pt-2 border-t border-slate-200/80 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => unlockAndGo(2)}
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 transition-all whitespace-nowrap shrink-0"
                      >
                        <span>{t.sfNextStep}</span>
                        <NextArrow className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </motion.section>
            )}

            {/* ==================== STEP 2: PLATFORM & SIZES ==================== */}
            {step === 2 && (
              <motion.section
                key="sf-step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                      2. {t.sfStep2Title}
                    </h2>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.sfPlatformSubtitle}
                    </p>
                  </div>
                  <div className="text-xs font-medium text-text-dark/70 dark:text-text-light/70 tabular-nums shrink-0">
                    {t.sfSelectedSummary(
                      selectedPlatformCount,
                      activeSpecs.length,
                      shots.length * activeSpecs.length
                    )}
                  </div>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/5">
                    {categoryTabs.map((tab) => {
                      const active = categoryFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCategoryFilter(tab.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-text-light'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  {selectedSpecIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSpecIds([])}
                      className="text-xs font-semibold text-text-dark/60 dark:text-text-light/60 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.sfClearSelection}
                    </button>
                  )}
                </div>

                {/* Platform Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPlatforms.map((platform) => {
                    const Icon = PLATFORM_ICON_MAP[platform.id] || Monitor;
                    const platformSpecIds = platform.specs.map((s) => s.id);
                    const selectedCount = platformSpecIds.filter((id) =>
                      selectedSpecIds.includes(id)
                    ).length;
                    const allSelected = selectedCount === platformSpecIds.length;
                    const someSelected = selectedCount > 0;

                    return (
                      <div
                        key={platform.id}
                        className={`rounded-2xl border p-4 transition-colors space-y-3 ${
                          someSelected
                            ? 'border-primary bg-primary/5 dark:bg-primary/10'
                            : 'border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                someSelected
                                  ? 'bg-primary text-slate-950'
                                  : 'bg-slate-200/80 dark:bg-white/10 text-text-dark/70 dark:text-text-light/70'
                              }`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-text-dark dark:text-text-light truncate">
                                {isHebrew ? platform.labelHe : platform.labelEn}
                              </div>
                              <div className="text-xs text-text-dark/60 dark:text-text-light/60">
                                {isHebrew ? platform.subtitleHe : platform.subtitleEn}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleTogglePlatform(platform.id)}
                            aria-label={t.sfSelectPlatformAll}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              allSelected
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                : 'bg-slate-200/70 dark:bg-white/10 text-text-dark/75 dark:text-text-light/75 hover:bg-slate-300/70 dark:hover:bg-white/20'
                            }`}
                          >
                            {allSelected
                              ? `${selectedCount}/${platformSpecIds.length}`
                              : someSelected
                                ? `${selectedCount}/${platformSpecIds.length}`
                                : '+'}
                          </button>
                        </div>

                        {/* Individual spec toggles */}
                        <div className="divide-y divide-slate-200/70 dark:divide-white/10 border-t border-slate-200/70 dark:border-white/10 pt-1">
                          {platform.specs.map((spec) => {
                            const isChecked = selectedSpecIds.includes(spec.id);
                            return (
                              <button
                                key={spec.id}
                                type="button"
                                onClick={() => handleToggleSpec(spec.id)}
                                className="w-full py-2 px-1 flex items-center justify-between gap-2 text-start hover:bg-black/[0.02] dark:hover:bg-white/[0.03] rounded-lg transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      isChecked
                                        ? 'bg-primary border-primary text-slate-950'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <span className="text-xs font-medium text-text-dark dark:text-text-light truncate">
                                    {isHebrew ? spec.labelHe : spec.labelEn}
                                  </span>
                                </div>
                                <span className="text-[11px] text-text-dark/60 dark:text-text-light/60 font-mono tabular-nums shrink-0">
                                  {spec.width}×{spec.height} ·{' '}
                                  {formatAspectRatio(spec.width, spec.height)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Custom size & Active specs summary */}
                <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Custom Size Form */}
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-text-dark dark:text-text-light">
                      {t.sfCustomSizeTitle}
                    </div>
                    <form onSubmit={handleAddCustomSpec} className="flex items-center gap-2">
                      <input
                        type="number"
                        min={100}
                        max={4096}
                        value={customW}
                        onChange={(e) => setCustomW(e.target.value)}
                        placeholder={t.sfWidthPlaceholder}
                        className="w-28 h-10 px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-slate-900/60 text-sm text-text-dark dark:text-text-light tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <span className="text-text-dark/50 dark:text-text-light/50 text-sm">×</span>
                      <input
                        type="number"
                        min={100}
                        max={4096}
                        value={customH}
                        onChange={(e) => setCustomH(e.target.value)}
                        placeholder={t.sfHeightPlaceholder}
                        className="w-28 h-10 px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-slate-900/60 text-sm text-text-dark dark:text-text-light tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t.sfAddSize}</span>
                      </button>
                    </form>
                    {customSizeError && (
                      <p className="text-xs text-red-600 dark:text-red-400">{customSizeError}</p>
                    )}

                    {/* Custom added specs */}
                    {customSpecs.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {customSpecs.map((cs) => (
                          <div
                            key={cs.id}
                            className="flex items-center justify-between text-xs text-text-dark/80 dark:text-text-light/80 py-1 border-b border-slate-200/50 dark:border-white/5"
                          >
                            <span className="tabular-nums">
                              {cs.width}×{cs.height}px · {formatAspectRatio(cs.width, cs.height)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomSpecs((prev) => prev.filter((item) => item.id !== cs.id));
                                setSelectedSpecIds((prev) => prev.filter((id) => id !== cs.id));
                              }}
                              className="text-text-dark/50 hover:text-red-600 dark:text-text-light/50 dark:hover:text-red-400"
                              aria-label={t.sfRemoveImage}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Export options */}
                  <div className="space-y-4">
                    <div className="text-sm font-bold text-text-dark dark:text-text-light">
                      {t.sfExportOptionsTitle}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-medium text-text-dark/70 dark:text-text-light/70">
                          {t.sfPrefixLabel}
                        </span>
                        <input
                          type="text"
                          value={filePrefix}
                          onChange={(e) => setFilePrefix(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-slate-900/60 text-sm text-text-dark dark:text-text-light focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </label>

                      <div className="space-y-1">
                        <span className="text-xs font-medium text-text-dark/70 dark:text-text-light/70 block">
                          {t.sfFormatLabel}
                        </span>
                        <div className="inline-flex w-full p-1 rounded-xl bg-slate-200/70 dark:bg-white/5">
                          {(
                            [
                              { mime: 'image/png', label: 'PNG' },
                              { mime: 'image/jpeg', label: 'JPG' },
                              { mime: 'image/webp', label: 'WebP' },
                            ] as { mime: ExportFormat; label: string }[]
                          ).map((fmt) => (
                            <button
                              key={fmt.mime}
                              type="button"
                              onClick={() => setExportFormat(fmt.mime)}
                              className={`flex-1 h-8 rounded-lg text-xs font-semibold transition-colors ${
                                exportFormat === fmt.mime
                                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                                  : 'text-text-dark/65 dark:text-text-light/65'
                              }`}
                            >
                              {fmt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {exportFormat !== 'image/png' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-text-dark/70 dark:text-text-light/70">
                            {t.sfQualityLabel}
                          </span>
                          <span className="font-mono tabular-nums text-text-dark dark:text-text-light">
                            {Math.round(exportQuality * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={1}
                          step={0.02}
                          value={exportQuality}
                          onChange={(e) => setExportQuality(Number(e.target.value))}
                          className="w-full accent-primary"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <span className="text-xs font-medium text-text-dark/70 dark:text-text-light/70 block">
                        {t.sfFolderLayoutLabel}
                      </span>
                      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 w-full">
                        {(
                          [
                            { id: 'by-platform', label: t.sfFolderByPlatform },
                            { id: 'by-screenshot', label: t.sfFolderByScreenshot },
                            { id: 'flat', label: t.sfFolderFlat },
                          ] as { id: FolderLayout; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFolderLayout(opt.id)}
                            className={`flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              folderLayout === opt.id
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                                : 'text-text-dark/65 dark:text-text-light/65'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-[11px] text-text-dark/55 dark:text-text-light/55 font-mono truncate">
                      {t.sfExampleLabel(exampleFilename)}
                    </p>
                  </div>
                </div>

                {activeSpecs.length === 0 && (
                  <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 rounded-xl">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{t.sfSelectAtLeastOne}</span>
                  </div>
                )}

                {/* Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.sfPrevStep}</span>
                  </button>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={activeSpecs.length === 0}
                      onClick={() => {
                        setCropSkipped(true);
                        unlockAndGo(4);
                      }}
                      className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-text-dark/80 dark:text-text-light/80 font-semibold text-xs sm:text-sm hover:bg-white dark:hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                    >
                      <SkipForward className="w-4 h-4" />
                      <span>{t.sfSkipStep}</span>
                    </button>

                    <button
                      type="button"
                      disabled={activeSpecs.length === 0}
                      onClick={() => {
                        setCropSkipped(false);
                        unlockAndGo(3);
                      }}
                      className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0"
                    >
                      <span>{t.sfNextStep}</span>
                      <NextArrow className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 3: RESIZE / CROP (OPTIONAL) ==================== */}
            {step === 3 && activeShot && activeSpec && (
              <motion.section
                key="sf-step-3"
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
                        3. {t.sfStep3Title}
                      </h2>
                      <span className="text-xs text-text-dark/55 dark:text-text-light/55">
                        · {t.sfOptionalTag}
                      </span>
                    </div>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.sfCropSubtitle}
                    </p>
                  </div>

                  {/* Scope segmented toggle */}
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditScope('global')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        editScope === 'global'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-text-dark/65 dark:text-text-light/65'
                      }`}
                    >
                      {t.sfScopeAll}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditScope('current')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        editScope === 'current'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-text-dark/65 dark:text-text-light/65'
                      }`}
                    >
                      {t.sfScopeCurrent}
                    </button>
                  </div>
                </div>

                {/* Screenshot & Spec selectors */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {shots.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-text-dark/65 dark:text-text-light/65">
                        {t.sfSelectScreenshotLabel}
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {shots.map((s, idx) => {
                          const active = s.id === activeShot.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setActiveShotId(s.id)}
                              className={`shrink-0 flex items-center gap-2 p-1.5 pe-3 rounded-xl border transition-colors ${
                                active
                                  ? 'border-primary bg-primary/10'
                                  : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                              }`}
                            >
                              <img
                                src={s.url}
                                alt={s.name}
                                className="w-10 h-7 object-cover rounded-md bg-slate-200 dark:bg-slate-800"
                              />
                              <span className="text-xs font-semibold tabular-nums text-text-dark dark:text-text-light whitespace-nowrap">
                                #{idx + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeSpecs.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-text-dark/65 dark:text-text-light/65">
                        {t.sfSelectSpecLabel}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeSpecs.map((sp) => {
                          const active = sp.id === activeSpec.id;
                          const hasOv = Boolean(
                            activeShot && overrides[makeOverrideKey(activeShot.id, sp.id)]
                          );
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => setActiveSpecId(sp.id)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                                active
                                  ? 'border-primary bg-primary text-slate-950'
                                  : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/5 text-text-dark dark:text-text-light hover:border-slate-300'
                              }`}
                            >
                              {sp.width}×{sp.height}
                              {hasOv ? ' *' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Canvas Preview + Controls split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Live Canvas Preview */}
                  <div className="lg:col-span-7 space-y-3">
                    <div
                      className={`relative rounded-2xl border border-slate-200 dark:border-white/10 p-4 sm:p-6 flex items-center justify-center min-h-[300px] sm:min-h-[380px] overflow-hidden ${CHECKER_BG_CLASS}`}
                    >
                      <canvas
                        ref={setPreviewCanvasEl}
                        onPointerDown={handlePreviewPointerDown}
                        onPointerMove={handlePreviewPointerMove}
                        onPointerUp={handlePreviewPointerUp}
                        onPointerCancel={handlePreviewPointerUp}
                        className={`max-w-full max-h-[420px] rounded-md shadow-md touch-none ${
                          activeTransform.fitMode === 'cover'
                            ? isPanning
                              ? 'cursor-grabbing'
                              : 'cursor-grab'
                            : 'cursor-default'
                        }`}
                      />
                    </div>

                    {/* Preview metadata & helpful notes */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-dark/65 dark:text-text-light/65 tabular-nums">
                      <span>
                        {activeShot.width}×{activeShot.height}px → {activeSpec.width}×
                        {activeSpec.height}px ({formatAspectRatio(activeSpec.width, activeSpec.height)})
                      </span>
                      {activeTransform.fitMode === 'cover' && (
                        <span className="inline-flex items-center gap-1">
                          <Move className="w-3.5 h-3.5" />
                          {t.sfDragHint}
                        </span>
                      )}
                    </div>

                    {activeCropStats &&
                      activeTransform.fitMode === 'cover' &&
                      (activeCropStats.croppedPctX > 2 || activeCropStats.croppedPctY > 2) && (
                        <div className="text-xs text-text-dark/70 dark:text-text-light/70 bg-slate-100/90 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3.5 py-2 rounded-xl">
                          {t.sfCropStatsWarning(
                            activeCropStats.croppedPctX,
                            activeCropStats.croppedPctY
                          )}
                        </div>
                      )}

                    {activeCropStats &&
                      activeTransform.fitMode === 'cover' &&
                      activeCropStats.croppedPctX <= 2 &&
                      activeCropStats.croppedPctY <= 2 && (
                        <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-3.5 py-2 rounded-xl">
                          {t.sfExactFitNote}
                        </div>
                      )}

                    {activeCropStats?.isUpscaled && (
                      <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2 rounded-xl">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {t.sfUpscaleWarning(
                            activeShot.width,
                            activeShot.height,
                            activeSpec.width,
                            activeSpec.height
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Controls Column */}
                  <div className="lg:col-span-5 space-y-5">
                    {/* Fit Mode */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-text-dark dark:text-text-light flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                        <span>{t.sfFitModeLabel}</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {(
                          [
                            {
                              id: 'contain',
                              icon: Maximize2,
                              title: t.sfModeContain,
                              desc: t.sfModeContainDesc,
                            },
                            {
                              id: 'cover',
                              icon: Crop,
                              title: t.sfModeCover,
                              desc: t.sfModeCoverDesc,
                            },
                            {
                              id: 'stretch',
                              icon: Move,
                              title: t.sfModeStretch,
                              desc: t.sfModeStretchDesc,
                            },
                          ] as {
                            id: FitMode;
                            icon: React.ComponentType<{ className?: string }>;
                            title: string;
                            desc: string;
                          }[]
                        ).map((mode) => {
                          const ModeIcon = mode.icon;
                          const active = activeTransform.fitMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => updateActiveTransform({ fitMode: mode.id })}
                              className={`text-start p-3 rounded-xl border flex items-start gap-3 transition-colors ${
                                active
                                  ? 'border-primary bg-primary/10 dark:bg-primary/15'
                                  : 'border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 hover:border-slate-300 dark:hover:border-white/20'
                              }`}
                            >
                              <ModeIcon
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  active ? 'text-primary' : 'text-text-dark/60 dark:text-text-light/60'
                                }`}
                              />
                              <div>
                                <div className="text-xs font-bold text-text-dark dark:text-text-light">
                                  {mode.title}
                                </div>
                                <div className="text-[11px] text-text-dark/60 dark:text-text-light/60">
                                  {mode.desc}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Contain Mode Controls */}
                    {activeTransform.fitMode === 'contain' && (
                      <div className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-white/10">
                        <div className="space-y-2">
                          <span className="text-xs font-bold text-text-dark dark:text-text-light block">
                            {t.sfBgStyleLabel}
                          </span>
                          <div className="inline-flex w-full p-1 rounded-xl bg-slate-200/70 dark:bg-white/5">
                            {(
                              [
                                { id: 'blur', label: t.sfBgBlur },
                                { id: 'solid', label: t.sfBgSolid },
                                { id: 'transparent', label: t.sfBgTransparent },
                              ] as { id: BgStyle; label: string }[]
                            ).map((bg) => (
                              <button
                                key={bg.id}
                                type="button"
                                onClick={() => updateActiveTransform({ bgStyle: bg.id })}
                                className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  activeTransform.bgStyle === bg.id
                                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                                    : 'text-text-dark/65 dark:text-text-light/65'
                                }`}
                              >
                                {bg.label}
                              </button>
                            ))}
                          </div>
                          {activeTransform.bgStyle === 'transparent' &&
                            exportFormat === 'image/jpeg' && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                {t.sfBgJpegNote}
                              </p>
                            )}
                        </div>

                        {activeTransform.bgStyle === 'solid' && (
                          <div className="flex flex-wrap items-center gap-2">
                            {SOLID_BG_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateActiveTransform({ bgColor: hex })}
                                aria-label={hex}
                                className={`w-7 h-7 rounded-lg border-2 transition-transform ${
                                  activeTransform.bgColor.toLowerCase() === hex
                                    ? 'border-primary scale-110'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                            <input
                              type="color"
                              value={activeTransform.bgColor}
                              onChange={(e) => updateActiveTransform({ bgColor: e.target.value })}
                              aria-label="Custom background color"
                              className="w-8 h-7 rounded-md cursor-pointer bg-transparent border border-slate-300 dark:border-slate-600"
                            />
                          </div>
                        )}

                        {activeTransform.bgStyle === 'blur' && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-text-dark/70 dark:text-text-light/70">
                                {t.sfBlurLabel}
                              </span>
                              <span className="font-mono tabular-nums text-text-dark dark:text-text-light">
                                {activeTransform.blurStrength}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={60}
                              step={2}
                              value={activeTransform.blurStrength}
                              onChange={(e) =>
                                updateActiveTransform({ blurStrength: Number(e.target.value) })
                              }
                              className="w-full accent-primary"
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-text-dark/70 dark:text-text-light/70">
                              {t.sfPaddingLabel}
                            </span>
                            <span className="font-mono tabular-nums text-text-dark dark:text-text-light">
                              {activeTransform.paddingPercent}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={18}
                            step={1}
                            value={activeTransform.paddingPercent}
                            onChange={(e) =>
                              updateActiveTransform({ paddingPercent: Number(e.target.value) })
                            }
                            className="w-full accent-primary"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-text-dark/70 dark:text-text-light/70">
                              {t.sfRadiusLabel}
                            </span>
                            <span className="font-mono tabular-nums text-text-dark dark:text-text-light">
                              {activeTransform.borderRadius}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={48}
                            step={2}
                            value={activeTransform.borderRadius}
                            onChange={(e) =>
                              updateActiveTransform({ borderRadius: Number(e.target.value) })
                            }
                            className="w-full accent-primary"
                          />
                        </div>
                      </div>
                    )}

                    {/* Cover Mode Controls */}
                    {activeTransform.fitMode === 'cover' && (
                      <div className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-white/10">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 text-text-dark/70 dark:text-text-light/70">
                              <ZoomIn className="w-3.5 h-3.5" />
                              {t.sfZoomLabel}
                            </span>
                            <span className="font-mono tabular-nums text-text-dark dark:text-text-light">
                              {activeTransform.zoom.toFixed(2)}×
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.05}
                            value={activeTransform.zoom}
                            onChange={(e) =>
                              updateActiveTransform({ zoom: Number(e.target.value) })
                            }
                            className="w-full accent-primary"
                          />
                        </div>

                        <div className="space-y-2">
                          <span className="text-xs font-medium text-text-dark/70 dark:text-text-light/70 block">
                            {t.sfPositionLabel}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: t.sfPosCenter, panX: 0, panY: 0 },
                              { label: t.sfPosTop, panX: 0, panY: -1 },
                              { label: t.sfPosBottom, panX: 0, panY: 1 },
                              { label: t.sfPosLeft, panX: -1, panY: 0 },
                              { label: t.sfPosRight, panX: 1, panY: 0 },
                            ].map((anchor) => (
                              <button
                                key={anchor.label}
                                type="button"
                                onClick={() =>
                                  updateActiveTransform({ panX: anchor.panX, panY: anchor.panY })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-medium text-text-dark dark:text-text-light hover:border-primary transition-colors"
                              >
                                {anchor.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => updateActiveTransform({ zoom: 1, panX: 0, panY: 0 })}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          {t.sfResetCrop}
                        </button>
                      </div>
                    )}

                    {/* Apply / Override actions */}
                    <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyToAll}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.sfApplyToAll}</span>
                      </button>

                      {hasCurrentOverride && (
                        <button
                          type="button"
                          onClick={handleResetOverride}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-text-dark/75 dark:text-text-light/75 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                        >
                          {t.sfResetOverride}
                        </button>
                      )}

                      {appliedToast && (
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          {t.sfAppliedToAllToast}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.sfPrevStep}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCropSkipped(false);
                      unlockAndGo(4);
                    }}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-sm hover:brightness-105 transition-all whitespace-nowrap shrink-0"
                  >
                    <span>{t.sfNextStep}</span>
                    <NextArrow className="w-4 h-4" />
                  </button>
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 4: DOWNLOAD ==================== */}
            {step === 4 && (
              <motion.section
                key="sf-step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-bold font-rubik text-text-dark dark:text-text-light">
                      4. {t.sfStep4Title}
                    </h2>
                    <p className="text-sm text-text-dark/65 dark:text-text-light/65">
                      {t.sfDownloadSubtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isGenerating || isZipping || generatedItems.length === 0}
                    onClick={() => void handleDownloadZip()}
                    className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-gradient-to-r from-primary to-secondary text-slate-950 font-bold text-sm shadow-md hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0"
                  >
                    {isZipping ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : zipDownloaded ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <FileArchive className="w-4 h-4" />
                    )}
                    <span>{isZipping ? t.sfBuildingZip : t.sfDownloadZip}</span>
                  </button>
                </div>

                {zipDownloaded && (
                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-4 py-3 rounded-xl">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{t.sfDownloadedOk}</span>
                  </div>
                )}

                {isGenerating ? (
                  <div className="min-h-[260px] flex flex-col items-center justify-center gap-4 text-center">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-text-dark dark:text-text-light">
                        {t.sfGenerating}
                      </div>
                      <div className="text-xs text-text-dark/60 dark:text-text-light/60 font-mono tabular-nums">
                        {genProgress.done} / {genProgress.total}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Summary strip */}
                    <div className="grid grid-cols-3 gap-4 border-y border-slate-200/80 dark:border-white/10 py-4 text-center sm:text-start">
                      <div>
                        <div className="text-xs text-text-dark/60 dark:text-text-light/60">
                          {t.sfTotalFiles}
                        </div>
                        <div className="text-2xl font-bold font-rubik tabular-nums text-text-dark dark:text-text-light">
                          {generatedItems.length}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-text-dark/60 dark:text-text-light/60">
                          {t.sfTotalSpecs}
                        </div>
                        <div className="text-2xl font-bold font-rubik tabular-nums text-text-dark dark:text-text-light">
                          {activeSpecs.length}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-text-dark/60 dark:text-text-light/60">
                          {t.sfTotalSize}
                        </div>
                        <div className="text-2xl font-bold font-rubik tabular-nums text-text-dark dark:text-text-light">
                          {formatFileSize(totalRawBytes)}
                        </div>
                      </div>
                    </div>

                    {/* Filter tabs by target size */}
                    {activeSpecs.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 w-fit">
                        <button
                          type="button"
                          onClick={() => setOutputFilterSpec('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            outputFilterSpec === 'all'
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-text-dark/65 dark:text-text-light/65'
                          }`}
                        >
                          {t.sfFilterAll} ({generatedItems.length})
                        </button>
                        {activeSpecs.map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => setOutputFilterSpec(sp.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                              outputFilterSpec === sp.id
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                                : 'text-text-dark/65 dark:text-text-light/65'
                            }`}
                          >
                            {sp.width}×{sp.height}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Output Gallery */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {visibleOutputs.map((item) => (
                        <div
                          key={item.key}
                          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setLightboxItem(item)}
                            className={`relative aspect-[16/10] w-full flex items-center justify-center p-2 overflow-hidden group ${CHECKER_BG_CLASS}`}
                          >
                            <img
                              src={item.url}
                              alt={item.filename}
                              className="max-w-full max-h-full object-contain rounded-sm"
                            />
                            <span className="absolute bottom-2 end-2 w-7 h-7 rounded-lg bg-slate-900/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <Eye className="w-3.5 h-3.5" />
                            </span>
                          </button>

                          <div className="p-3.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold font-mono text-text-dark dark:text-text-light truncate">
                                {item.filename}
                              </div>
                              <div className="text-[11px] text-text-dark/60 dark:text-text-light/60 tabular-nums">
                                {item.spec.width}×{item.spec.height}px ·{' '}
                                {formatFileSize(item.blob.size)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => triggerBlobDownload(item.blob, item.filename)}
                              aria-label={t.sfDownloadSingle}
                              title={t.sfDownloadSingle}
                              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-primary hover:text-slate-950 text-text-dark dark:text-text-light flex items-center justify-center transition-colors shrink-0"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.sfEditCrop}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light font-semibold text-sm hover:bg-white dark:hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.sfStartOver}</span>
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        {/* Ad Slot */}
        <div className="pt-2">
          <AdSlot variant="responsiveBanner" accentColor="#3B82F6" />
        </div>
      </div>

      {/* Lightbox Full-Size Preview Modal */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[80] bg-slate-950/85 backdrop-blur-sm p-4 sm:p-8 flex items-center justify-center"
            onClick={() => setLightboxItem(null)}
          >
            <div
              className="relative max-w-5xl w-full max-h-[90vh] bg-slate-900 border border-white/10 rounded-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-white/10 text-white">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-mono font-semibold truncate">
                    {lightboxItem.filename}
                  </div>
                  <div className="text-[11px] text-white/60 tabular-nums">
                    {lightboxItem.spec.width}×{lightboxItem.spec.height}px ·{' '}
                    {formatFileSize(lightboxItem.blob.size)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(lightboxItem.blob, lightboxItem.filename)
                    }
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary text-slate-950 text-xs font-bold hover:brightness-105 transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.sfDownloadSingle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxItem(null)}
                    aria-label={t.sfClosePreview}
                    className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className={`flex-1 p-4 flex items-center justify-center overflow-auto ${CHECKER_BG_CLASS}`}>
                <img
                  src={lightboxItem.url}
                  alt={lightboxItem.filename}
                  className="max-w-full max-h-[72vh] object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ScreenshotStudio;
