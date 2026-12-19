import type { Timestamp } from 'firebase/firestore';

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export interface AlbumRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  coverUrl: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PhotoRecord {
  id: string;
  ownerId: string;
  albumId: string;
  albumName: string;
  title: string;
  caption: string;
  takenDate: string;
  location: string;
  imageUrl: string;
  fileName: string;
  mimeType: ImageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
  isFavorite: boolean;
  uploadedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UploadDraft {
  localId: string;
  file: File;
  previewUrl: string;
  title: string;
  caption: string;
  takenDate: string;
  location: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: ImageMimeType;
}

export type GalleryView = 'galeri' | 'album';
