'use client';

export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
}

/**
 * Compresses large phone photos in the browser via Canvas to keep gallery loads
 * fast and Supabase Storage usage small (typically 200-350 KB WebP/JPEG).
 */
export async function compressGalleryImage(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<CompressedImageResult> {
  const originalBytes = file.size;

  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return { file, originalBytes, compressedBytes: originalBytes };
  }

  // Skip tiny already-optimized images
  if (originalBytes <= 220 * 1024 && file.type === 'image/webp') {
    return { file, originalBytes, compressedBytes: originalBytes };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image'));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) {
        return { file, originalBytes, compressedBytes: originalBytes };
      }

      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { file, originalBytes, compressedBytes: originalBytes };
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const toBlob = (mime: string) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

      let blob = await toBlob('image/webp');
      let ext = 'webp';
      let mime = 'image/webp';
      if (!blob || blob.size === 0) {
        blob = await toBlob('image/jpeg');
        ext = 'jpg';
        mime = 'image/jpeg';
      }

      if (!blob || blob.size === 0 || (blob.size >= originalBytes && scale === 1)) {
        return { file, originalBytes, compressedBytes: originalBytes };
      }

      const stem = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'photo';
      const compressedFile = new File([blob], `${stem}.${ext}`, {
        type: mime,
        lastModified: Date.now(),
      });

      return {
        file: compressedFile,
        originalBytes,
        compressedBytes: compressedFile.size,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return { file, originalBytes, compressedBytes: originalBytes };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
