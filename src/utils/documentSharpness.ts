export interface DocumentImageQualityMetrics {
  width: number;
  height: number;
  blurScore: number;
  byteSize: number;
  isBlurry: boolean;
  isTooSmall: boolean;
}

function estimateDataUrlByteSize(dataUrl: string): number {
  if (!dataUrl || !dataUrl.startsWith('data:')) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1).trim();
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

/**
 * Computes real pixel dimensions and a 2D Laplacian variance sharpness score on an image
 * so blurry, blank, or tiny document uploads can be flagged accurately without blocking clear photos.
 */
export async function analyzeImageFileQuality(
  fileOrUrl: File | Blob | string,
  dataUrlOverride?: string
): Promise<DocumentImageQualityMetrics> {
  let srcUrl = dataUrlOverride || (typeof fileOrUrl === 'string' ? fileOrUrl : '');
  const rawBlobSize =
    typeof fileOrUrl !== 'string' && 'size' in fileOrUrl ? Number(fileOrUrl.size || 0) : 0;
  let createdObjectUrl = false;

  if (!srcUrl && typeof fileOrUrl !== 'string') {
    srcUrl = URL.createObjectURL(fileOrUrl);
    createdObjectUrl = true;
  }

  const byteSize =
    estimateDataUrlByteSize(dataUrlOverride || (typeof fileOrUrl === 'string' ? fileOrUrl : '')) ||
    rawBlobSize;

  if (!srcUrl || typeof document === 'undefined') {
    return {
      width: 0,
      height: 0,
      blurScore: 0,
      byteSize,
      isBlurry: false,
      isTooSmall: byteSize > 0 && byteSize < 1500,
    };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(srcUrl)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = srcUrl;
    });

    const width = img.naturalWidth || img.width || 0;
    const height = img.naturalHeight || img.height || 0;
    const isTooSmall = width < 160 || height < 120 || (byteSize > 0 && byteSize < 1500);

    // Sample onto a bounded grayscale canvas for fast Laplacian variance computation
    const sampleMax = 256;
    const scale = Math.min(1, sampleMax / Math.max(width || 1, height || 1));
    const sw = Math.max(8, Math.round((width || 1) * scale));
    const sh = Math.max(8, Math.round((height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { width, height, blurScore: 25, byteSize, isBlurry: false, isTooSmall };
    }
    ctx.drawImage(img, 0, 0, sw, sh);
    const { data } = ctx.getImageData(0, 0, sw, sh);

    const gray = new Float32Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const idx = i * 4;
      gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }

    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < sh - 1; y++) {
      const rowOffset = y * sw;
      for (let x = 1; x < sw - 1; x++) {
        const c = rowOffset + x;
        const lap =
          gray[c - sw] + gray[c - 1] + gray[c + 1] + gray[c + sw] - 4 * gray[c];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }

    const mean = count > 0 ? sum / count : 0;
    const variance = count > 0 ? Math.max(0, sumSq / count - mean * mean) : 0;
    const blurScore = Number(variance.toFixed(2));
    // Variance < 12 indicates flat/blank or severely out-of-focus / blurry upload
    const isBlurry = blurScore < 12;

    return {
      width,
      height,
      blurScore,
      byteSize,
      isBlurry,
      isTooSmall,
    };
  } catch {
    return {
      width: 0,
      height: 0,
      blurScore: 25,
      byteSize,
      isBlurry: false,
      isTooSmall: byteSize > 0 && byteSize < 1500,
    };
  } finally {
    if (createdObjectUrl) {
      URL.revokeObjectURL(srcUrl);
    }
  }
}
