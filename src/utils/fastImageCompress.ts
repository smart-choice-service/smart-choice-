export const CUSTOMER_PARTNER_PHOTO_MIN_BYTES = 50 * 1024; // 50KB
export const CUSTOMER_PARTNER_PHOTO_MAX_BYTES = 8 * 1024 * 1024; // 8MB
export const CUSTOMER_PARTNER_PHOTO_MAX_MP = 8_000_000; // 8MP
export const PARTNER_PHOTO_MAX_DIM = 1920; // Crisp HD up to ~8MP scaling
export const PARTNER_PHOTO_MAX_BYTES = 900 * 1024; // Crisp fast upload target (~900KB, accepts 50KB - 8MB)
export const PARTNER_PHOTO_HARD_LIMIT_BYTES = CUSTOMER_PARTNER_PHOTO_MAX_BYTES; // Allow up to 8MB / 8MP

export interface CompressedPhotoResult {
  dataUrl: string;
  blob: Blob;
  sizeBytes: number;
  originalBytes: number;
  compressedBytes: number;
  sizeMessage: string;
  width: number;
  height: number;
}

export function validateCustomerOrPartnerPhotoFile(file: File): {
  ok: boolean;
  error?: string;
} {
  if (!isCompressedImageFileAllowed(file)) {
    return { ok: false, error: 'Only JPG / PNG / WebP / HEIC images are allowed.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Selected photo file is empty.' };
  }
  if (file.size > CUSTOMER_PARTNER_PHOTO_MAX_BYTES) {
    return {
      ok: false,
      error: 'Photo exceeds 8MB (8MP) maximum limit. Please select a photo from 50KB to 8MB.',
    };
  }
  return { ok: true };
}

export function formatBytesHuman(bytes: number): string {
  const safe = Math.max(0, Math.round(bytes || 0));
  if (safe >= 1024 * 1024) {
    const mb = safe / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1).replace(/\.0$/, '')}MB`;
  }
  const kb = Math.max(1, Math.round(safe / 1024));
  return `${kb}KB`;
}

export function formatPhotoCompressionNotice(
  originalBytes: number,
  compressedBytes: number
): string {
  const orig = formatBytesHuman(originalBytes);
  const comp = formatBytesHuman(compressedBytes);
  if (compressedBytes >= originalBytes) {
    return `Photo Ready (${comp})`;
  }
  return `Photo ${orig} optimized to ${comp}`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : 'data:image/jpeg;base64';
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function loadImageElement(src: string, timeoutMs = 25000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Image processing timed out.'));
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error('Could not decode image.'));
    };
    img.src = src;
  });
}

function renderScaledJpegDataUrl(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): { dataUrl: string; width: number; height: number; sizeBytes: number } {
  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  // Also cap total megapixels at ~8MP (3264x2448) if a panoramic/ultra-high-res photo is picked
  const mpScale =
    naturalW * naturalH > CUSTOMER_PARTNER_PHOTO_MAX_MP
      ? Math.sqrt(CUSTOMER_PARTNER_PHOTO_MAX_MP / (naturalW * naturalH))
      : 1;
  const dimScale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const scale = Math.min(mpScale, dimScale);
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D unavailable.');
  }
  // Fill white so transparent PNGs convert cleanly to lightweight JPEGs
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl,
    width,
    height,
    sizeBytes: estimateDataUrlBytes(dataUrl),
  };
}

/**
 * Supports Customer & Partner photos from 50KB up to 8MB (8MP).
 * Preserves sharp detail for standard photos and smoothly optimizes larger photos.
 */
export async function compressPartnerPhoto(
  source: File | Blob | string,
  options?: {
    maxDim?: number;
    maxBytes?: number;
    originalBytesHint?: number;
    onProgress?: (percent: number) => void;
  }
): Promise<CompressedPhotoResult> {
  const targetMaxDim = options?.maxDim ?? PARTNER_PHOTO_MAX_DIM;
  const targetMaxBytes = Math.min(
    PARTNER_PHOTO_HARD_LIMIT_BYTES,
    Math.max(50 * 1024, options?.maxBytes ?? PARTNER_PHOTO_MAX_BYTES)
  );
  const emit = options?.onProgress;

  emit?.(10);

  let objectUrl: string | null = null;
  let imgSrc = '';
  let originalBytes = options?.originalBytesHint ?? 0;

  try {
    if (typeof source === 'string') {
      imgSrc = source.trim();
      if (!imgSrc) {
        throw new Error('Empty image source.');
      }
      if (!originalBytes && imgSrc.startsWith('data:')) {
        originalBytes = estimateDataUrlBytes(imgSrc);
      }
      // Fast-path: already a JPEG data URL under limit and dimensions within cap
      if (
        imgSrc.startsWith('data:image/jpeg') &&
        estimateDataUrlBytes(imgSrc) <= targetMaxBytes
      ) {
        try {
          const checkImg = await loadImageElement(imgSrc, 6000);
          const w = checkImg.naturalWidth || checkImg.width || 0;
          const h = checkImg.naturalHeight || checkImg.height || 0;
          if (w > 0 && h > 0 && Math.max(w, h) <= targetMaxDim && w * h <= CUSTOMER_PARTNER_PHOTO_MAX_MP) {
            emit?.(35);
            const blob = dataUrlToBlob(imgSrc);
            const resolvedOriginal = originalBytes || blob.size;
            return {
              dataUrl: imgSrc,
              blob,
              sizeBytes: blob.size,
              originalBytes: resolvedOriginal,
              compressedBytes: blob.size,
              sizeMessage: formatPhotoCompressionNotice(resolvedOriginal, blob.size),
              width: w,
              height: h,
            };
          }
        } catch {
          // fall through to re-encode
        }
      }
    } else {
      originalBytes = originalBytes || source.size || 0;
      objectUrl = URL.createObjectURL(source);
      imgSrc = objectUrl;
    }

    emit?.(22);
    const img = await loadImageElement(imgSrc, 25000);
    emit?.(35);

    const naturalW = img.naturalWidth || img.width || 0;
    const naturalH = img.naturalHeight || img.height || 0;

    // Step dimension & quality down until <= targetMaxBytes while staying crisp
    const dimSteps = [
      targetMaxDim,
      Math.min(targetMaxDim, 1440),
      Math.min(targetMaxDim, 1080),
      Math.min(targetMaxDim, 800),
      Math.min(targetMaxDim, 600),
    ];
    const qualitySteps = [0.88, 0.78, 0.66, 0.52, 0.38];

    // If source file is already compact (<= 500KB) and within dimension & 8MP limits, keep high quality
    const initialQuality =
      originalBytes > 0 && originalBytes <= 500 * 1024 && naturalW * naturalH <= CUSTOMER_PARTNER_PHOTO_MAX_MP
        ? 0.92
        : qualitySteps[0];

    let best = renderScaledJpegDataUrl(img, dimSteps[0], initialQuality);

    if (best.sizeBytes > targetMaxBytes) {
      outer: for (let dIdx = 0; dIdx < dimSteps.length; dIdx++) {
        const dim = dimSteps[dIdx];
        const qStart = dIdx === 0 ? 1 : 0;
        for (let qIdx = qStart; qIdx < qualitySteps.length; qIdx++) {
          const candidate = renderScaledJpegDataUrl(img, dim, qualitySteps[qIdx]);
          if (candidate.sizeBytes < best.sizeBytes) {
            best = candidate;
          }
          if (candidate.sizeBytes <= targetMaxBytes) {
            best = candidate;
            break outer;
          }
        }
      }
    }

    const blob = dataUrlToBlob(best.dataUrl);
    const resolvedOriginal = originalBytes || blob.size;
    return {
      dataUrl: best.dataUrl,
      blob,
      sizeBytes: blob.size,
      originalBytes: resolvedOriginal,
      compressedBytes: blob.size,
      sizeMessage: formatPhotoCompressionNotice(resolvedOriginal, blob.size),
      width: best.width,
      height: best.height,
    };
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore cleanup failure
      }
    }
  }
}

export function isCompressedImageFileAllowed(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/heic' ||
    mime === 'image/heif'
  ) {
    return true;
  }
  return (
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.webp') ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}
