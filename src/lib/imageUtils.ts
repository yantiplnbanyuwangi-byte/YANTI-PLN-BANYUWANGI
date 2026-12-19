import type { ImageMimeType } from '../types';
import { LIMITS, sanitizeMimeType } from './validation';

export interface ProcessedImageResult {
  dataUrl: string;
  mimeType: ImageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Berkas tidak dapat dimuat sebagai gambar.'));
    img.src = src;
  });
}

function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function inspectImageDimensions(file: File): Promise<{
  width: number;
  height: number;
  mimeType: ImageMimeType;
}> {
  const mimeType = sanitizeMimeType(file.type);
  if (!mimeType) {
    throw new Error('Format belum didukung. Pilih berkas JPG, PNG, WebP, atau GIF.');
  }
  if (file.size === 0 || file.size > LIMITS.maxBytes) {
    throw new Error('Ukuran foto terlalu besar. Maksimal 10 MB per foto.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    return {
      width: Math.max(1, Math.min(LIMITS.maxDimension, img.naturalWidth || 1)),
      height: Math.max(1, Math.min(LIMITS.maxDimension, img.naturalHeight || 1)),
      mimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareImageForUpload(
  file: File,
  maxEdge = 1600,
): Promise<ProcessedImageResult> {
  const mimeType = sanitizeMimeType(file.type);
  if (!mimeType) {
    throw new Error('Format belum didukung. Pilih berkas JPG, PNG, WebP, atau GIF.');
  }
  if (file.size === 0 || file.size > LIMITS.maxBytes) {
    throw new Error('Ukuran foto terlalu besar. Maksimal 10 MB per foto.');
  }

  // Keep GIF untouched to preserve animations
  if (mimeType === 'image/gif') {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawDataUrl);
    return {
      dataUrl: rawDataUrl,
      mimeType,
      sizeBytes: dataUrlByteSize(rawDataUrl),
      width: Math.max(1, Math.min(LIMITS.maxDimension, img.naturalWidth || 1)),
      height: Math.max(1, Math.min(LIMITS.maxDimension, img.naturalHeight || 1)),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = Math.max(1, img.naturalWidth || 1);
    const srcH = Math.max(1, img.naturalHeight || 1);

    const needsResize = srcW > maxEdge || srcH > maxEdge || file.size > 1.8 * 1024 * 1024;
    if (!needsResize && file.size <= 1.8 * 1024 * 1024) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return {
        dataUrl: rawDataUrl,
        mimeType,
        sizeBytes: dataUrlByteSize(rawDataUrl),
        width: Math.min(LIMITS.maxDimension, srcW),
        height: Math.min(LIMITS.maxDimension, srcH),
      };
    }

    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return {
        dataUrl: rawDataUrl,
        mimeType,
        sizeBytes: dataUrlByteSize(rawDataUrl),
        width: srcW,
        height: srcH,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const outputMime: ImageMimeType = mimeType === 'image/png' ? 'image/webp' : 'image/jpeg';
    const quality = outputMime === 'image/webp' ? 0.84 : 0.84;
    const compressedUrl = canvas.toDataURL(outputMime, quality);
    const bytes = dataUrlByteSize(compressedUrl);

    if (bytes === 0 || bytes > LIMITS.maxBytes) {
      throw new Error('Ukuran gambar setelah kompresi masih terlalu besar.');
    }

    return {
      dataUrl: compressedUrl,
      mimeType: outputMime,
      sizeBytes: bytes,
      width: Math.min(LIMITS.maxDimension, targetW),
      height: Math.min(LIMITS.maxDimension, targetH),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return isoDate;
  }
}
