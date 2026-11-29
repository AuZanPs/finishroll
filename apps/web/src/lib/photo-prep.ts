/**
 * The browser does the image work, so the Worker never decodes a photo:
 * one decode, then a watermarked preview (long edge 1600) and thumbnail
 * (long edge 480), both JPEG at 0.82. One canvas is reused for both and
 * released afterwards, and the decoded bitmap is closed as soon as it has
 * been drawn, so a batch of hundreds never holds more than a few decodes.
 */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const QUALITY = 0.82;

export type PreparedPhoto = {
  preview: Blob;
  thumb: Blob;
  width: number;
  height: number;
};

export type FileCheck = { ok: true } | { ok: false; reason: string };

export function checkFile(file: File): FileCheck {
  const isJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  if (!file.type.startsWith('image/') && !isJpeg) {
    return { ok: false, reason: 'Not an image. Skipped.' };
  }
  if (!isJpeg) return { ok: false, reason: 'Only JPEG is supported. Skipped.' };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, reason: 'Larger than 25 MB. Skipped.' };
  return { ok: true };
}

let fontsReady: Promise<unknown> | null = null;
function loadWatermarkFonts() {
  if (!fontsReady) {
    fontsReady = Promise.allSettled([
      document.fonts.load('600 40px Inter'),
      document.fonts.load('400 40px "Libre Caslon Text"'),
    ]);
  }
  return fontsReady;
}

function fit(width: number, height: number, longEdge: number) {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)) };
}

function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const long = Math.max(w, h);
  const size = Math.max(12, Math.round(long / 26));
  const text = 'FINISHROLL · PREVIEW';

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = `600 ${size}px Inter, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const stepX = ctx.measureText(text).width + size * 2.2;
  const stepY = size * 4.2;
  const span = Math.hypot(w, h);
  let row = 0;
  for (let y = -span / 2; y <= span / 2; y += stepY) {
    const offset = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = -span / 2 - stepX; x <= span / 2 + stepX; x += stepX) {
      ctx.lineWidth = Math.max(1, size / 14);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.strokeText(text, x + offset, y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillText(text, x + offset, y);
    }
    row += 1;
  }
  ctx.restore();

  // The corner wordmark on a small ink plate.
  const markSize = Math.max(14, Math.round(long / 30));
  ctx.save();
  ctx.font = `400 ${markSize}px "Libre Caslon Text", Georgia, serif`;
  ctx.textBaseline = 'alphabetic';
  const label = 'Finishroll';
  const pad = Math.round(markSize * 0.45);
  const tw = ctx.measureText(label).width;
  const bw = tw + pad * 2;
  const bh = markSize + pad * 1.4;
  const margin = Math.round(long / 60);
  const bx = w - bw - margin;
  const by = h - bh - margin;
  ctx.fillStyle = 'rgba(15, 18, 22, 0.78)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#f0f2f4';
  ctx.fillText(label, bx + pad, by + bh - pad * 0.95);
  ctx.restore();
}

function render(canvas: HTMLCanvasElement, bitmap: ImageBitmap, longEdge: number): Promise<Blob> {
  const { w, h } = fit(bitmap.width, bitmap.height, longEdge);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error("This browser can't process images."));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  drawWatermark(ctx, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Couldn't make the preview."));
      },
      'image/jpeg',
      QUALITY,
    );
  });
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  await loadWatermarkFonts();
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error("This photo couldn't be opened. The file may be damaged.");
  }
  const canvas = document.createElement('canvas');
  try {
    const preview = await render(canvas, bitmap, 1600);
    const thumb = await render(canvas, bitmap, 480);
    return { preview, thumb, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
    // A zero-sized canvas lets the browser drop its backing store at once.
    canvas.width = 0;
    canvas.height = 0;
  }
}
