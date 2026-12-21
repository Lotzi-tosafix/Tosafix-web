import { ExportFormat } from './screenshotPresets';

export type FitMode = 'contain' | 'cover' | 'stretch';
export type BgStyle = 'blur' | 'solid' | 'transparent';

export interface FrameTransform {
  fitMode: FitMode;
  zoom: number; // 1..3 for cover mode
  panX: number; // -1..1 (0 centered)
  panY: number; // -1..1 (0 centered)
  paddingPercent: number; // 0..20 for contain mode
  borderRadius: number; // 0..48 relative to 1000px base
  bgStyle: BgStyle;
  bgColor: string;
  blurStrength: number; // 12..60 relative to 1000px base
}

export const DEFAULT_FRAME_TRANSFORM: FrameTransform = {
  fitMode: 'contain',
  zoom: 1,
  panX: 0,
  panY: 0,
  paddingPercent: 6,
  borderRadius: 16,
  bgStyle: 'blur',
  bgColor: '#0f172a',
  blurStrength: 28,
};

const drawRoundedRectPath = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
  }
  ctx.closePath();
};

/**
 * Step-down halving for sharper downscaling on UI screenshots with fine text.
 */
const stepDownCanvas = (
  sourceCanvas: HTMLCanvasElement,
  targetDrawW: number,
  targetDrawH: number
): HTMLCanvasElement => {
  let working: HTMLCanvasElement = sourceCanvas;
  while (
    working.width * 0.5 > targetDrawW &&
    working.height * 0.5 > targetDrawH &&
    working.width > 4 &&
    working.height > 4
  ) {
    const nextW = Math.max(Math.round(targetDrawW), Math.round(working.width * 0.5));
    const nextH = Math.max(Math.round(targetDrawH), Math.round(working.height * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(working, 0, 0, nextW, nextH);
    working = stepCanvas;
  }
  return working;
};

/**
 * Draw a soft blurred cover background without dark border bleed.
 */
const drawBlurredBackground = (
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  blurPx: number
) => {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  // Overscale slightly so the Gaussian blur kernel never exposes transparent edges
  const overscale = 1.18;
  const scale = Math.max(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH)) * overscale;
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (targetW - drawW) / 2;
  const offsetY = (targetH - drawH) / 2;

  // Render onto a small offscreen canvas first for fast, silky blur regardless of output resolution
  const miniW = Math.max(64, Math.min(360, Math.round(targetW * 0.25)));
  const miniH = Math.max(64, Math.min(360, Math.round((miniW / Math.max(1, targetW)) * targetH)));
  const mini = document.createElement('canvas');
  mini.width = miniW;
  mini.height = miniH;
  const miniCtx = mini.getContext('2d');

  if (miniCtx) {
    miniCtx.imageSmoothingEnabled = true;
    miniCtx.imageSmoothingQuality = 'high';
    const mScale = Math.max(miniW / Math.max(1, srcW), miniH / Math.max(1, srcH)) * overscale;
    const mw = srcW * mScale;
    const mh = srcH * mScale;
    const scaledBlur = Math.max(2, (blurPx / Math.max(1, targetW)) * miniW);
    if ('filter' in miniCtx) {
      miniCtx.filter = `blur(${scaledBlur.toFixed(1)}px) saturate(1.12)`;
    }
    miniCtx.drawImage(sourceCanvas, (miniW - mw) / 2, (miniH - mh) / 2, mw, mh);
    if ('filter' in miniCtx) {
      miniCtx.filter = 'none';
    }
    ctx.drawImage(mini, 0, 0, targetW, targetH);
  } else {
    ctx.drawImage(sourceCanvas, offsetX, offsetY, drawW, drawH);
  }

  // Subtle translucent scrim improves foreground screenshot edge separation
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(0, 0, targetW, targetH);
};

export const renderScreenshotCanvas = (
  sourceCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  transform: FrameTransform,
  exportFormat: ExportFormat = 'image/png'
): HTMLCanvasElement => {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(targetW));
  out.height = Math.max(1, Math.round(targetH));
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const w = out.width;
  const h = out.height;
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);

  // JPEG does not support alpha transparency, so always provide an opaque base fill
  const effectiveBgStyle: BgStyle =
    transform.bgStyle === 'transparent' && exportFormat === 'image/jpeg'
      ? 'solid'
      : transform.bgStyle;
  const effectiveBgColor =
    transform.bgStyle === 'transparent' && exportFormat === 'image/jpeg'
      ? '#ffffff'
      : transform.bgColor || '#0f172a';

  ctx.clearRect(0, 0, w, h);

  if (transform.fitMode === 'stretch') {
    const working = stepDownCanvas(sourceCanvas, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(working, 0, 0, w, h);
    return out;
  }

  if (transform.fitMode === 'cover') {
    const zoom = Math.max(1, Math.min(3, transform.zoom));
    const baseScale = Math.max(w / srcW, h / srcH);
    const scale = baseScale * zoom;
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const maxOffsetX = Math.max(0, (drawW - w) / 2);
    const maxOffsetY = Math.max(0, (drawH - h) / 2);
    const panX = Math.max(-1, Math.min(1, transform.panX));
    const panY = Math.max(-1, Math.min(1, transform.panY));
    const offsetX = (w - drawW) / 2 - panX * maxOffsetX;
    const offsetY = (h - drawH) / 2 - panY * maxOffsetY;

    // Fill behind transparent source screenshots if exporting JPEG
    if (exportFormat === 'image/jpeg') {
      ctx.fillStyle = effectiveBgColor;
      ctx.fillRect(0, 0, w, h);
    }

    const working = stepDownCanvas(sourceCanvas, drawW, drawH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(working, offsetX, offsetY, drawW, drawH);
    return out;
  }

  // Contain mode (fit inside frame with optional background, padding, rounded corners)
  const baseUnit = Math.min(w, h) / 1000;
  if (effectiveBgStyle === 'blur') {
    drawBlurredBackground(ctx, sourceCanvas, w, h, Math.max(8, transform.blurStrength * baseUnit));
  } else if (effectiveBgStyle === 'solid') {
    ctx.fillStyle = effectiveBgColor;
    ctx.fillRect(0, 0, w, h);
  }

  const paddingPct = Math.max(0, Math.min(20, transform.paddingPercent));
  const padX = (w * paddingPct) / 100;
  const padY = (h * paddingPct) / 100;
  const usableW = Math.max(1, w - padX * 2);
  const usableH = Math.max(1, h - padY * 2);

  const scale = Math.min(usableW / srcW, usableH / srcH);
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const offsetX = Math.round((w - drawW) / 2);
  const offsetY = Math.round((h - drawH) / 2);
  const radius = Math.round(transform.borderRadius * baseUnit);

  const working = stepDownCanvas(sourceCanvas, drawW, drawH);

  // Subtle shadow behind framed screenshot when visible padding & background exist
  if (paddingPct > 0 && effectiveBgStyle !== 'transparent') {
    ctx.save();
    drawRoundedRectPath(ctx, offsetX, offsetY, drawW, drawH, radius);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = Math.max(6, Math.round(36 * baseUnit));
    ctx.shadowOffsetY = Math.max(2, Math.round(14 * baseUnit));
    ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (radius > 0) {
    drawRoundedRectPath(ctx, offsetX, offsetY, drawW, drawH, radius);
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(working, offsetX, offsetY, drawW, drawH);
  ctx.restore();

  return out;
};

export const canvasToExportBlob = (
  canvas: HTMLCanvasElement,
  format: ExportFormat = 'image/png',
  quality = 0.92
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const q = format === 'image/png' ? undefined : Math.max(0.4, Math.min(1, quality));
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to export image'));
      },
      format,
      q
    );
  });

export const computeCoverCropStats = (
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  zoom = 1
): { croppedPctX: number; croppedPctY: number; isUpscaled: boolean } => {
  if (srcW <= 0 || srcH <= 0 || targetW <= 0 || targetH <= 0) {
    return { croppedPctX: 0, croppedPctY: 0, isUpscaled: false };
  }
  const baseScale = Math.max(targetW / srcW, targetH / srcH);
  const scale = baseScale * Math.max(1, zoom);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const croppedPctX = Math.max(0, Math.round((1 - targetW / drawW) * 100));
  const croppedPctY = Math.max(0, Math.round((1 - targetH / drawH) * 100));
  const isUpscaled = scale > 1.05;
  return { croppedPctX, croppedPctY, isUpscaled };
};
