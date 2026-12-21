export type QualityMode = 'fast' | 'pro';
export type JobStage = 'idle' | 'queued' | 'processing' | 'downloading';

export const BACKEND_BASE_URL = 'https://lotzi-fix-remover.hf.space';
export const BACKEND_ASYNC_API_URL = `${BACKEND_BASE_URL}/api/remove-background/async`;
export const POLL_INTERVAL_MS = 2000;
export const MAX_POLL_ATTEMPTS = 90;
export const STEP_TIMEOUT_MS = 60_000;
export const MAX_FILE_SIZE_MB = 20;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const warmupBgServer = (): void => {
  try {
    fetch(`${BACKEND_BASE_URL}/`, {
      method: 'GET',
      cache: 'no-store',
    }).catch(() => {});
  } catch {
    // Ignore warmup failures silently
  }
};

export const loadImageElement = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });

export const blobToCanvas = async (
  blob: Blob,
  svgTargetSize = 1024
): Promise<HTMLCanvasElement> => {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(url);
    const canvas = document.createElement('canvas');
    const isSvg = blob.type === 'image/svg+xml';

    if (isSvg) {
      const natW = img.naturalWidth || img.width || svgTargetSize;
      const natH = img.naturalHeight || img.height || svgTargetSize;
      const ratio = natW / Math.max(1, natH);
      if (ratio >= 1) {
        canvas.width = svgTargetSize;
        canvas.height = Math.max(1, Math.round(svgTargetSize / ratio));
      } else {
        canvas.height = svgTargetSize;
        canvas.width = Math.max(1, Math.round(svgTargetSize * ratio));
      }
    } else {
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize canvas context');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const canvasToBlob = (
  canvas: HTMLCanvasElement,
  type = 'image/png'
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG'));
    }, type);
  });

export const detectHasTransparency = (canvas: HTMLCanvasElement): boolean => {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  const { width, height } = canvas;
  try {
    // Sample grid for speed on very large images
    const stepX = Math.max(1, Math.floor(width / 120));
    const stepY = Math.max(1, Math.floor(height / 120));
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        if (data[(y * width + x) * 4 + 3] < 250) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
};

export interface TrimResult {
  canvas: HTMLCanvasElement;
  originalWidth: number;
  originalHeight: number;
  trimmedWidth: number;
  trimmedHeight: number;
  cropBox: { left: number; top: number; right: number; bottom: number };
  wasTrimmed: boolean;
}

export const trimTransparencyCanvas = (
  canvas: HTMLCanvasElement,
  alphaThreshold = 1
): TrimResult => {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      canvas,
      originalWidth: width,
      originalHeight: height,
      trimmedWidth: width,
      trimmedHeight: height,
      cropBox: { left: 0, top: 0, right: width - 1, bottom: height - 1 },
      wasTrimmed: false,
    };
  }

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, width, height);
  } catch {
    return {
      canvas,
      originalWidth: width,
      originalHeight: height,
      trimmedWidth: width,
      trimmedHeight: height,
      cropBox: { left: 0, top: 0, right: width - 1, bottom: height - 1 },
      wasTrimmed: false,
    };
  }

  const data = imageData.data;
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;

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
    return {
      canvas,
      originalWidth: width,
      originalHeight: height,
      trimmedWidth: width,
      trimmedHeight: height,
      cropBox: { left: 0, top: 0, right: width - 1, bottom: height - 1 },
      wasTrimmed: false,
    };
  }

  const trimWidth = right - left + 1;
  const trimHeight = bottom - top + 1;
  const wasTrimmed =
    left > 0 || top > 0 || trimWidth < width || trimHeight < height;

  const trimmedCanvas = document.createElement('canvas');
  trimmedCanvas.width = trimWidth;
  trimmedCanvas.height = trimHeight;
  const trimmedCtx = trimmedCanvas.getContext('2d');
  if (!trimmedCtx) {
    return {
      canvas,
      originalWidth: width,
      originalHeight: height,
      trimmedWidth: width,
      trimmedHeight: height,
      cropBox: { left: 0, top: 0, right: width - 1, bottom: height - 1 },
      wasTrimmed: false,
    };
  }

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

  return {
    canvas: trimmedCanvas,
    originalWidth: width,
    originalHeight: height,
    trimmedWidth: trimWidth,
    trimmedHeight: trimHeight,
    cropBox: { left, top, right, bottom },
    wasTrimmed,
  };
};

/**
 * Progressive step-down canvas scaling preserves crisp edges for small icons (16px, 32px, 48px).
 */
export const renderSquareIconCanvas = (
  sourceCanvas: HTMLCanvasElement,
  size: number,
  options?: { paddingPercent?: number; bgColor?: string | null }
): HTMLCanvasElement => {
  const paddingPercent = Math.max(0, Math.min(35, options?.paddingPercent ?? 0));
  const bgColor = options?.bgColor ?? null;

  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = size;
  targetCanvas.height = size;
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return targetCanvas;

  targetCtx.clearRect(0, 0, size, size);
  if (bgColor) {
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(0, 0, size, size);
  }

  const usableSize = Math.max(1, size * (1 - (paddingPercent * 2) / 100));
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const scale = Math.min(usableSize / Math.max(1, srcW), usableSize / Math.max(1, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const offsetX = Math.round((size - drawW) / 2);
  const offsetY = Math.round((size - drawH) / 2);

  // Step-down halving for sharper downscaling when shrinking heavily
  let workingCanvas: HTMLCanvasElement = sourceCanvas;
  while (
    workingCanvas.width * 0.5 > drawW &&
    workingCanvas.height * 0.5 > drawH &&
    workingCanvas.width > 2 &&
    workingCanvas.height > 2
  ) {
    const nextW = Math.max(drawW, Math.round(workingCanvas.width * 0.5));
    const nextH = Math.max(drawH, Math.round(workingCanvas.height * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(workingCanvas, 0, 0, nextW, nextH);
    workingCanvas = stepCanvas;
  }

  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = 'high';
  targetCtx.drawImage(workingCanvas, offsetX, offsetY, drawW, drawH);

  return targetCanvas;
};

/**
 * Encodes multiple PNG-formatted icon sizes into a standard multi-resolution .ICO binary.
 * PNG-inside-ICO is natively supported by Windows Vista+, macOS, Linux, and all modern browsers.
 */
export const buildIcoBlob = async (
  entries: { size: number; blob: Blob }[]
): Promise<Blob> => {
  // ICO header dimensions use 1 byte (0 means 256px)
  const validEntries = entries
    .filter((e) => e.size >= 16 && e.size <= 256)
    .sort((a, b) => a.size - b.size);

  const buffers = await Promise.all(validEntries.map((e) => e.blob.arrayBuffer()));
  const count = validEntries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let totalSize = headerSize + dirEntrySize * count;
  for (const buf of buffers) {
    totalSize += buf.byteLength;
  }

  const out = new ArrayBuffer(totalSize);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);

  // ICONDIR header
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type: 1 = icon (.ico)
  view.setUint16(4, count, true); // Image count

  let offset = headerSize + dirEntrySize * count;

  for (let i = 0; i < count; i++) {
    const { size } = validEntries[i];
    const data = new Uint8Array(buffers[i]);
    const entryOffset = headerSize + i * dirEntrySize;

    view.setUint8(entryOffset + 0, size >= 256 ? 0 : size); // Width
    view.setUint8(entryOffset + 1, size >= 256 ? 0 : size); // Height
    view.setUint8(entryOffset + 2, 0); // Color palette count
    view.setUint8(entryOffset + 3, 0); // Reserved
    view.setUint16(entryOffset + 4, 1, true); // Color planes
    view.setUint16(entryOffset + 6, 32, true); // Bits per pixel
    view.setUint32(entryOffset + 8, data.byteLength, true); // Image data size
    view.setUint32(entryOffset + 12, offset, true); // Offset to image data

    bytes.set(data, offset);
    offset += data.byteLength;
  }

  return new Blob([out], { type: 'image/x-icon' });
};

export interface RemoveBgOptions {
  file: Blob;
  mode: QualityMode;
  signal: AbortSignal;
  onStage?: (stage: JobStage) => void;
  onSlow?: () => void;
  errors: {
    timeout: string;
    processing: string;
    server: (status: number, text: string) => string;
  };
}

const waitWithAbort = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    let timerId: number | null = null;
    const onAbort = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    timerId = window.setTimeout(() => {
      timerId = null;
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
  });

const fetchWithStepTimeout = async (
  url: string,
  init: RequestInit,
  parentSignal: AbortSignal,
  timeoutMs: number,
  timeoutMessage: string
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
      throw new Error(timeoutMessage);
    }
    throw error;
  } finally {
    window.clearTimeout(stepTimer);
    parentSignal.removeEventListener('abort', onParentAbort);
  }
};

const parseServerError = async (
  response: Response,
  fallback: (status: number, text: string) => string
): Promise<string> => {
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
    // fallback below
  }
  return fallback(response.status, response.statusText || 'Error');
};

export const removeBackgroundViaServer = async ({
  file,
  mode,
  signal,
  onStage,
  onSlow,
  errors,
}: RemoveBgOptions): Promise<Blob> => {
  onStage?.('queued');

  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);

  const createRes = await fetchWithStepTimeout(
    BACKEND_ASYNC_API_URL,
    {
      method: 'POST',
      body: formData,
    },
    signal,
    STEP_TIMEOUT_MS,
    errors.timeout
  );

  if (!createRes.ok) {
    throw new Error(await parseServerError(createRes, errors.server));
  }

  const createData = await createRes.json();
  const jobId: string | undefined = createData?.job_id;
  if (!jobId || createData.status === 'error') {
    throw new Error(createData?.error || errors.processing);
  }

  onStage?.(createData.status === 'processing' ? 'processing' : 'queued');

  let jobDone = false;
  let processingStartedAt: number | null =
    createData.status === 'processing' ? Date.now() : null;
  let consecutiveTransientErrors = 0;

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    await waitWithAbort(POLL_INTERVAL_MS, signal);

    let pollRes: Response;
    try {
      pollRes = await fetchWithStepTimeout(
        `${BACKEND_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}`,
        { method: 'GET', cache: 'no-store' },
        signal,
        STEP_TIMEOUT_MS,
        errors.timeout
      );
    } catch (pollErr) {
      if (signal.aborted) throw pollErr;
      consecutiveTransientErrors += 1;
      if (consecutiveTransientErrors >= 3) throw pollErr;
      continue;
    }

    if (!pollRes.ok) {
      if (pollRes.status >= 500 && consecutiveTransientErrors < 2) {
        consecutiveTransientErrors += 1;
        continue;
      }
      throw new Error(await parseServerError(pollRes, errors.server));
    }

    consecutiveTransientErrors = 0;
    const pollData = await pollRes.json();

    if (pollData.status === 'queued') {
      onStage?.('queued');
    } else if (pollData.status === 'processing') {
      if (processingStartedAt === null) {
        processingStartedAt = Date.now();
      }
      const elapsedProcessingMs = Date.now() - processingStartedAt;
      const slowThresholdMs = mode === 'pro' ? 45_000 : 12_000;
      onStage?.('processing');
      if (elapsedProcessingMs > slowThresholdMs) {
        onSlow?.();
      }
    } else if (pollData.status === 'error') {
      throw new Error(pollData.error || errors.processing);
    } else if (pollData.status === 'done') {
      jobDone = true;
      break;
    }
  }

  if (!jobDone) {
    throw new Error(errors.timeout);
  }

  onStage?.('downloading');

  const resultRes = await fetchWithStepTimeout(
    `${BACKEND_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}/result`,
    { method: 'GET', cache: 'no-store' },
    signal,
    STEP_TIMEOUT_MS,
    errors.timeout
  );

  if (!resultRes.ok) {
    throw new Error(await parseServerError(resultRes, errors.server));
  }

  return await resultRes.blob();
};
