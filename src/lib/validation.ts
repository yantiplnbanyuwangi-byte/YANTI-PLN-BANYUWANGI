import type { ImageMimeType } from '../types';

export const LIMITS = {
  idMax: 128,
  albumNameMax: 60,
  albumDescMax: 240,
  photoTitleMax: 100,
  photoCaptionMax: 500,
  photoLocationMax: 100,
  fileNameMax: 180,
  uploadedByNameMax: 80,
  maxBytes: 10 * 1024 * 1024,
  maxDimension: 20000,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as ImageMimeType[],
};

export const PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  date: /^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$/,
};

export function createSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`.slice(0, LIMITS.idMax);
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeDate(value: string): string {
  const trimmed = value.trim().slice(0, 10);
  return PATTERNS.date.test(trimmed) ? trimmed : '';
}

export function sanitizeMimeType(value: string): ImageMimeType | null {
  if (LIMITS.allowedMimeTypes.includes(value as ImageMimeType)) {
    return value as ImageMimeType;
  }
  return null;
}

export function titleFromFilename(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'Foto Keluarga';
  const titled = base.charAt(0).toUpperCase() + base.slice(1);
  return titled.slice(0, LIMITS.photoTitleMax);
}
