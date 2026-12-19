import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FolderOpen,
  FolderPlus,
  Heart,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlbumModal } from './components/AlbumModal';
import { AuthLanding } from './components/AuthLanding';
import { PhotoLightbox } from './components/PhotoLightbox';
import { SafeImage } from './components/SafeImage';
import { UploadModal } from './components/UploadModal';
import { STARTER_ALBUM_TEMPLATES } from './lib/constants';
import {
  auth,
  db,
  extractUserFriendlyError,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { formatIndonesianDate, prepareImageForUpload } from './lib/imageUtils';
import { createSafeId, LIMITS, sanitizeDate, sanitizeText } from './lib/validation';
import type { AlbumRecord, GalleryView, PhotoRecord, UploadDraft } from './types';

type SortMode = 'terbaru' | 'tanggal';

interface ToastState {
  id: number;
  message: string;
  tone: 'neutral' | 'error';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  const [view, setView] = useState<GalleryView>('galeri');
  const [selectedAlbumFilter, setSelectedAlbumFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('terbaru');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );

  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<AlbumRecord | null>(null);
  const [savingAlbum, setSavingAlbum] = useState(false);
  const [seedingAlbums, setSeedingAlbums] = useState(false);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);

  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [lightboxBusy, setLightboxBusy] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'neutral' | 'error' = 'neutral') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3600);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadUserLibrary = useCallback(async (uid: string) => {
    setDataLoading(true);
    setDataError('');
    try {
      const albumsQuery = query(
        collection(db, 'albums'),
        where('ownerId', '==', uid),
        limit(50),
      );
      const photosQuery = query(
        collection(db, 'photos'),
        where('ownerId', '==', uid),
        limit(120),
      );

      const [albumSnap, photoSnap] = await Promise.all([
        getDocs(albumsQuery).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'albums');
        }),
        getDocs(photosQuery).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'photos');
        }),
      ]);

      const loadedAlbums: AlbumRecord[] = albumSnap.docs.map((d) => d.data() as AlbumRecord);
      loadedAlbums.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });

      const loadedPhotos: PhotoRecord[] = photoSnap.docs.map((d) => d.data() as PhotoRecord);
      loadedPhotos.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });

      setAlbums(loadedAlbums);
      setPhotos(loadedPhotos);
    } catch (err) {
      setDataError(extractUserFriendlyError(err));
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setAlbums([]);
      setPhotos([]);
      setSelectedAlbumFilter('all');
      setFavoritesOnly(false);
      setLightboxPhotoId(null);
      return;
    }
    void loadUserLibrary(user.uid);
  }, [authReady, user, loadUserLibrary]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = extractUserFriendlyError(err);
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Jendela login ditutup sebelum selesai.'
          : 'Gagal masuk dengan Google. Silakan coba lagi.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Anda telah keluar dari akun.');
  };

  const createAlbumDoc = useCallback(
    async (payload: { name: string; description: string; coverUrl: string }): Promise<AlbumRecord | null> => {
      if (!user) return null;
      const id = createSafeId('alb');
      const cleanName = sanitizeText(payload.name, LIMITS.albumNameMax);
      const cleanDesc = sanitizeText(payload.description, LIMITS.albumDescMax);
      const cleanCover = payload.coverUrl.slice(0, 500);

      const docData = {
        id,
        ownerId: user.uid,
        name: cleanName,
        description: cleanDesc,
        coverUrl: cleanCover,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'albums', id), docData);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `albums/${id}`);
      }

      const localRecord: AlbumRecord = {
        id,
        ownerId: user.uid,
        name: cleanName,
        description: cleanDesc,
        coverUrl: cleanCover,
        createdAt: null,
        updatedAt: null,
      };
      setAlbums((prev) => [localRecord, ...prev]);
      return localRecord;
    },
    [user],
  );

  const handleCreateStarterAlbums = async () => {
    if (!user || seedingAlbums) return;
    setSeedingAlbums(true);
    try {
      const batch = writeBatch(db);
      const created: AlbumRecord[] = [];
      for (const tpl of STARTER_ALBUM_TEMPLATES) {
        const id = createSafeId('alb');
        batch.set(doc(db, 'albums', id), {
          id,
          ownerId: user.uid,
          name: sanitizeText(tpl.name, LIMITS.albumNameMax),
          description: sanitizeText(tpl.description, LIMITS.albumDescMax),
          coverUrl: tpl.coverUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created.push({
          id,
          ownerId: user.uid,
          name: tpl.name,
          description: tpl.description,
          coverUrl: tpl.coverUrl,
          createdAt: null,
          updatedAt: null,
        });
      }
      await batch.commit();
      setAlbums((prev) => [...created, ...prev]);
      showToast('4 album awal berhasil dibuat.');
    } catch (err) {
      showToast(extractUserFriendlyError(err), 'error');
    } finally {
      setSeedingAlbums(false);
    }
  };

  const handleSaveAlbumModal = async (payload: {
    name: string;
    description: string;
    coverUrl: string;
  }) => {
    if (!user) return;
    setSavingAlbum(true);
    try {
      if (editingAlbum) {
        const cleanName = sanitizeText(payload.name, LIMITS.albumNameMax);
        const cleanDesc = sanitizeText(payload.description, LIMITS.albumDescMax);
        const cleanCover = payload.coverUrl.slice(0, 500);
        try {
          await updateDoc(doc(db, 'albums', editingAlbum.id), {
            name: cleanName,
            description: cleanDesc,
            coverUrl: cleanCover,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `albums/${editingAlbum.id}`);
        }
        setAlbums((prev) =>
          prev.map((a) =>
            a.id === editingAlbum.id
              ? { ...a, name: cleanName, description: cleanDesc, coverUrl: cleanCover }
              : a,
          ),
        );
        // Sync denormalized albumName in loaded photos state
        if (cleanName !== editingAlbum.name) {
          setPhotos((prev) =>
            prev.map((p) => (p.albumId === editingAlbum.id ? { ...p, albumName: cleanName } : p)),
          );
        }
        showToast('Perubahan album tersimpan.');
      } else {
        await createAlbumDoc(payload);
        showToast('Album baru berhasil dibuat.');
      }
      setAlbumModalOpen(false);
      setEditingAlbum(null);
    } catch (err) {
      throw new Error(extractUserFriendlyError(err));
    } finally {
      setSavingAlbum(false);
    }
  };

  const handleDeleteAlbum = async (album: AlbumRecord) => {
    if (!user) return;
    try {
      // Detach photos belonging to this album first so no orphan references remain
      const linked = photos.filter((p) => p.albumId === album.id);
      if (linked.length > 0) {
        const batch = writeBatch(db);
        for (const p of linked) {
          batch.update(doc(db, 'photos', p.id), {
            albumId: '',
            albumName: '',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      await deleteDoc(doc(db, 'albums', album.id));
      setAlbums((prev) => prev.filter((a) => a.id !== album.id));
      setPhotos((prev) =>
        prev.map((p) => (p.albumId === album.id ? { ...p, albumId: '', albumName: '' } : p)),
      );
      if (selectedAlbumFilter === album.id) {
        setSelectedAlbumFilter('all');
      }
      setConfirmDeleteAlbumId(null);
      showToast('Album dihapus. Foto di dalamnya tetap aman di Galeri.');
    } catch (err) {
      showToast(extractUserFriendlyError(err), 'error');
    }
  };

  const handleUploadSubmit = async (drafts: UploadDraft[], selectedAlbumId: string) => {
    if (!user) return;
    setUploading(true);
    setUploadProgress({ current: 0, total: drafts.length });

    const targetAlbum = albums.find((a) => a.id === selectedAlbumId) || null;
    const uploadedRecords: PhotoRecord[] = [];
    let failedCount = 0;

    try {
      const idToken = await user.getIdToken();
      const uploaderName = sanitizeText(
        user.displayName || user.email?.split('@')[0] || 'Keluarga',
        LIMITS.uploadedByNameMax,
      );

      for (let i = 0; i < drafts.length; i += 1) {
        const item = drafts[i];
        setUploadProgress({ current: i + 1, total: drafts.length });

        try {
          const processed = await prepareImageForUpload(item.file);
          const response = await fetch('/api/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ dataUrl: processed.dataUrl }),
          });

          if (!response.ok) {
            const errBody = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(errBody.error || 'Gagal mengunggah berkas ke server.');
          }

          const media = (await response.json()) as {
            imageUrl: string;
            mimeType: PhotoRecord['mimeType'];
            sizeBytes: number;
          };

          const photoId = createSafeId('pho');
          const cleanTitle = sanitizeText(item.title, LIMITS.photoTitleMax) || 'Foto Keluarga';
          const cleanCaption = sanitizeText(item.caption, LIMITS.photoCaptionMax);
          const cleanDate = sanitizeDate(item.takenDate);
          const cleanLocation = sanitizeText(item.location, LIMITS.photoLocationMax);
          const cleanFileName = sanitizeText(item.file.name, LIMITS.fileNameMax) || 'foto.jpg';

          const payload = {
            id: photoId,
            ownerId: user.uid,
            albumId: targetAlbum ? targetAlbum.id : '',
            albumName: targetAlbum ? sanitizeText(targetAlbum.name, LIMITS.albumNameMax) : '',
            title: cleanTitle,
            caption: cleanCaption,
            takenDate: cleanDate,
            location: cleanLocation,
            imageUrl: media.imageUrl,
            fileName: cleanFileName,
            mimeType: media.mimeType,
            sizeBytes: Math.max(1, Math.min(LIMITS.maxBytes, media.sizeBytes)),
            width: Math.max(1, Math.min(LIMITS.maxDimension, processed.width)),
            height: Math.max(1, Math.min(LIMITS.maxDimension, processed.height)),
            isFavorite: false,
            uploadedByName: uploaderName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          try {
            await setDoc(doc(db, 'photos', photoId), payload);
          } catch (fsErr) {
            handleFirestoreError(fsErr, OperationType.CREATE, `photos/${photoId}`);
          }

          uploadedRecords.push({
            ...payload,
            createdAt: null,
            updatedAt: null,
          });
        } catch (itemErr) {
          failedCount += 1;
          console.error('Upload error for', item.file.name, itemErr);
        }
      }

      if (uploadedRecords.length > 0) {
        setPhotos((prev) => [...uploadedRecords, ...prev]);
        setView('galeri');
        if (targetAlbum) {
          setSelectedAlbumFilter(targetAlbum.id);
        }
        setUploadOpen(false);
        showToast(
          failedCount > 0
            ? `${uploadedRecords.length} foto berhasil diunggah, ${failedCount} gagal.`
            : `${uploadedRecords.length} foto keluarga berhasil diunggah.`,
          failedCount > 0 ? 'error' : 'neutral',
        );
      } else {
        throw new Error('Tidak ada foto yang berhasil diunggah. Periksa ukuran atau format berkas.');
      }
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleToggleFavorite = async (photo: PhotoRecord) => {
    if (!user) return;
    const nextVal = !photo.isFavorite;
    setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, isFavorite: nextVal } : p)));
    try {
      await updateDoc(doc(db, 'photos', photo.id), {
        isFavorite: nextVal,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, isFavorite: !nextVal } : p)),
      );
      showToast(extractUserFriendlyError(err), 'error');
    }
  };

  const handleUpdatePhotoDetails = async (
    photo: PhotoRecord,
    patch: {
      title: string;
      caption: string;
      takenDate: string;
      location: string;
      albumId: string;
    },
  ) => {
    if (!user) return;
    setLightboxBusy(true);
    try {
      const targetAlbum = albums.find((a) => a.id === patch.albumId) || null;
      const updates = {
        title: sanitizeText(patch.title, LIMITS.photoTitleMax),
        caption: sanitizeText(patch.caption, LIMITS.photoCaptionMax),
        takenDate: sanitizeDate(patch.takenDate),
        location: sanitizeText(patch.location, LIMITS.photoLocationMax),
        albumId: targetAlbum ? targetAlbum.id : '',
        albumName: targetAlbum ? sanitizeText(targetAlbum.name, LIMITS.albumNameMax) : '',
      };

      try {
        await updateDoc(doc(db, 'photos', photo.id), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `photos/${photo.id}`);
      }

      setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, ...updates } : p)));
      showToast('Detail foto berhasil diperbarui.');
    } catch (err) {
      throw new Error(extractUserFriendlyError(err));
    } finally {
      setLightboxBusy(false);
    }
  };

  const handleDeletePhoto = async (photo: PhotoRecord) => {
    if (!user) return;
    setLightboxBusy(true);
    try {
      try {
        await deleteDoc(doc(db, 'photos', photo.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `photos/${photo.id}`);
      }

      if (photo.imageUrl.startsWith('/api/media/')) {
        const filename = photo.imageUrl.slice('/api/media/'.length);
        const idToken = await user.getIdToken();
        void fetch(`/api/media/${encodeURIComponent(filename)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        }).catch(() => {});
      }

      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setLightboxPhotoId(null);
      showToast('Foto berhasil dihapus.');
    } catch (err) {
      showToast(extractUserFriendlyError(err), 'error');
    } finally {
      setLightboxBusy(false);
    }
  };

  const albumPhotoCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of photos) {
      if (p.albumId) {
        map.set(p.albumId, (map.get(p.albumId) || 0) + 1);
      }
    }
    return map;
  }, [photos]);

  const favoriteCount = useMemo(
    () => photos.filter((p) => p.isFavorite).length,
    [photos],
  );

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = photos.filter((photo) => {
      if (favoritesOnly && !photo.isFavorite) return false;
      if (selectedAlbumFilter === 'none' && photo.albumId !== '') return false;
      if (
        selectedAlbumFilter !== 'all' &&
        selectedAlbumFilter !== 'none' &&
        photo.albumId !== selectedAlbumFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        photo.title.toLowerCase().includes(q) ||
        photo.caption.toLowerCase().includes(q) ||
        photo.location.toLowerCase().includes(q) ||
        photo.albumName.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'tanggal') {
      return [...list].sort((a, b) => (b.takenDate || '').localeCompare(a.takenDate || ''));
    }
    return list;
  }, [photos, favoritesOnly, selectedAlbumFilter, searchQuery, sortMode]);

  const lightboxIndex = useMemo(
    () => (lightboxPhotoId ? filteredPhotos.findIndex((p) => p.id === lightboxPhotoId) : -1),
    [filteredPhotos, lightboxPhotoId],
  );
  const activeLightboxPhoto = lightboxIndex >= 0 ? filteredPhotos[lightboxIndex] : null;

  const openAlbumInGallery = (albumId: string) => {
    setFavoritesOnly(false);
    setSelectedAlbumFilter(albumId);
    setView('galeri');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-[#1C1917]">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E7E5E4]">
        <div className="max-w-[1200px] h-full mx-auto px-6 sm:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => {
              if (user) {
                setView('galeri');
                setFavoritesOnly(false);
                setSelectedAlbumFilter('all');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Rumah Kenangan
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          {user ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]">
              <button
                type="button"
                onClick={() => {
                  setView('galeri');
                  setFavoritesOnly(false);
                }}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1917] ${
                  view === 'galeri' && !favoritesOnly
                    ? 'text-[#1C1917] underline underline-offset-8 decoration-[#1B4332] decoration-2'
                    : ''
                }`}
              >
                Galeri
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('album');
                  setFavoritesOnly(false);
                }}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1917] ${
                  view === 'album'
                    ? 'text-[#1C1917] underline underline-offset-8 decoration-[#1B4332] decoration-2'
                    : ''
                }`}
              >
                Album
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('galeri');
                  setFavoritesOnly(true);
                  setSelectedAlbumFilter('all');
                }}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1917] ${
                  view === 'galeri' && favoritesOnly
                    ? 'text-[#1C1917] underline underline-offset-8 decoration-[#1B4332] decoration-2'
                    : ''
                }`}
              >
                Favorit
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]">
              <a
                href="#beranda"
                className="whitespace-nowrap shrink-0 hover:text-[#1C1917] transition-colors"
              >
                Beranda
              </a>
              <a
                href="#tentang"
                className="whitespace-nowrap shrink-0 hover:text-[#1C1917] transition-colors"
              >
                Cara Kerja
              </a>
              <a
                href="#contoh-album"
                className="whitespace-nowrap shrink-0 hover:text-[#1C1917] transition-colors"
              >
                Contoh Album
              </a>
            </nav>
          )}

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
                Unggah Foto
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleSignIn()}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                Masuk Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {!authReady ? (
          <div className="max-w-[1200px] mx-auto px-6 sm:px-8 py-24 flex flex-col items-center justify-center gap-3 text-[#57534E]">
            <Loader2 className="w-6 h-6 animate-spin text-[#1B4332]" />
            <p className="text-sm">Memuat galeri keluarga...</p>
          </div>
        ) : !user ? (
          <AuthLanding
            authLoading={authLoading}
            authError={authError}
            onSignIn={() => void handleSignIn()}
          />
        ) : (
          <main className="max-w-[1200px] mx-auto px-6 sm:px-8 py-10 space-y-8">
            {/* Editorial Workspace Heading & Summary */}
            <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E7E5E4]">
              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917]">
                  {view === 'album'
                    ? 'Album Keluarga'
                    : favoritesOnly
                      ? 'Foto Favorit'
                      : 'Galeri Keluarga'}
                </h1>
                <p className="text-sm text-[#57534E] tabular-nums">
                  <span>{photos.length} foto tersimpan</span>
                  <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                    ·
                  </span>
                  <span>{albums.length} album</span>
                  <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                    ·
                  </span>
                  <span>{favoriteCount} favorit</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#57534E]">
                {/* Mobile view switch */}
                <div className="flex md:hidden items-center gap-1 p-1 bg-[#F4F4F1] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setView('galeri');
                      setFavoritesOnly(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      view === 'galeri' && !favoritesOnly
                        ? 'bg-white text-[#1C1917] shadow-sm'
                        : 'text-[#57534E]'
                    }`}
                  >
                    Galeri
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setView('album');
                      setFavoritesOnly(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      view === 'album' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E]'
                    }`}
                  >
                    Album
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setView('galeri');
                      setFavoritesOnly(true);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      view === 'galeri' && favoritesOnly
                        ? 'bg-white text-[#1C1917] shadow-sm'
                        : 'text-[#57534E]'
                    }`}
                  >
                    Favorit
                  </button>
                </div>

                <span className="truncate max-w-[200px]" title={user.email || ''}>
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            </section>

            {dataError && (
              <div
                role="alert"
                className="bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239] text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-4"
              >
                <span>{dataError}</span>
                <button
                  type="button"
                  onClick={() => void loadUserLibrary(user.uid)}
                  className="text-xs font-medium underline cursor-pointer whitespace-nowrap"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {dataLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 py-6">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="space-y-3 animate-pulse">
                    <div className="aspect-[4/3] rounded-xl bg-[#EAEAE6]" />
                    <div className="h-4 w-2/3 bg-[#EAEAE6] rounded" />
                    <div className="h-3 w-1/3 bg-[#EAEAE6] rounded" />
                  </div>
                ))}
              </div>
            ) : view === 'album' ? (
              <section className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[#57534E]">
                    Kelompokkan foto berdasarkan acara, liburan, atau tahun.
                  </p>
                  <div className="flex items-center gap-2.5">
                    {albums.length === 0 && (
                      <button
                        type="button"
                        disabled={seedingAlbums}
                        onClick={() => void handleCreateStarterAlbums()}
                        className="px-4 py-2 text-xs font-medium text-[#1B4332] border border-[#1B4332]/30 bg-[#EEF4F0] rounded-lg hover:bg-[#E1ECE5] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {seedingAlbums ? 'Membuat...' : 'Buat 4 Album Awal'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAlbum(null);
                        setAlbumModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FolderPlus className="w-4 h-4" />
                      Album Baru
                    </button>
                  </div>
                </div>

                {albums.length === 0 ? (
                  <div className="border border-dashed border-[#D6D3D1] rounded-2xl bg-white py-16 px-6 text-center space-y-4">
                    <FolderOpen className="w-8 h-8 mx-auto text-[#78716C] stroke-[1.5]" />
                    <div className="space-y-1">
                      <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                        Belum ada album keluarga
                      </h2>
                      <p className="text-sm text-[#57534E] max-w-md mx-auto">
                        Mulai dengan membuat album baru sendiri, atau gunakan 4 template album awal
                        supaya langsung rapi.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
                    {albums.map((album) => {
                      const count = albumPhotoCounts.get(album.id) || 0;
                      const firstPhoto = photos.find((p) => p.albumId === album.id);
                      const cover = firstPhoto?.imageUrl || album.coverUrl;
                      const isConfirming = confirmDeleteAlbumId === album.id;

                      return (
                        <article key={album.id} className="group space-y-3">
                          <button
                            type="button"
                            onClick={() => openAlbumInGallery(album.id)}
                            className="block w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F4F1] text-left cursor-pointer"
                          >
                            <SafeImage
                              src={cover}
                              alt={`Sampul album ${album.name}`}
                              fallbackTitle={album.name}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </button>

                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => openAlbumInGallery(album.id)}
                                className="font-display text-lg font-semibold text-[#1C1917] hover:text-[#1B4332] transition-colors text-left cursor-pointer truncate"
                              >
                                {album.name}
                              </button>
                              <span className="text-xs text-[#78716C] tabular-nums shrink-0">
                                {count} foto
                              </span>
                            </div>

                            {album.description && (
                              <p className="text-xs leading-relaxed text-[#57534E] line-clamp-2">
                                {album.description}
                              </p>
                            )}

                            {isConfirming ? (
                              <div className="flex items-center gap-3 pt-1 text-xs">
                                <span className="text-[#57534E]">Hapus album?</span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAlbum(album)}
                                  className="font-medium text-[#9F1239] hover:underline cursor-pointer"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAlbumId(null)}
                                  className="font-medium text-[#57534E] hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-4 pt-1 text-xs text-[#78716C]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAlbum(album);
                                    setAlbumModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 hover:text-[#1C1917] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAlbumId(album.id)}
                                  className="inline-flex items-center gap-1 hover:text-[#9F1239] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Hapus
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-8">
                {/* Interactive filter & search toolbar */}
                {photos.length > 0 && (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => setSelectedAlbumFilter('all')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedAlbumFilter === 'all'
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-[#F4F4F1] text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Semua Album
                      </button>
                      {albums.map((album) => (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => setSelectedAlbumFilter(album.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            selectedAlbumFilter === album.id
                              ? 'bg-[#1B4332] text-white'
                              : 'bg-[#F4F4F1] text-[#57534E] hover:text-[#1C1917]'
                          }`}
                        >
                          {album.name}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSelectedAlbumFilter('none')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedAlbumFilter === 'none'
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-[#F4F4F1] text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Tanpa Album
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="relative flex-1 sm:w-56">
                        <Search
                          className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari judul atau lokasi..."
                          aria-label="Cari foto"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                        />
                      </div>

                      <select
                        value={sortMode}
                        onChange={(e) => setSortMode(e.target.value as SortMode)}
                        aria-label="Urutkan foto"
                        className="px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] cursor-pointer"
                      >
                        <option value="terbaru">Baru diunggah</option>
                        <option value="tanggal">Tanggal foto</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Gallery grid or honest empty state */}
                {photos.length === 0 ? (
                  <div className="border border-dashed border-[#D6D3D1] rounded-2xl bg-white py-16 px-6 text-center space-y-5">
                    <UploadCloud className="w-10 h-10 mx-auto text-[#1B4332] stroke-[1.5]" />
                    <div className="space-y-2 max-w-md mx-auto">
                      <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
                        Galeri Anda masih kosong
                      </h2>
                      <p className="text-sm text-[#57534E] leading-relaxed">
                        Unggah foto keluarga pertama Anda sekarang. Anda juga dapat menyiapkan 4
                        album awal agar setiap foto lebih mudah dikelompokkan.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4" />
                        Unggah Foto Pertama
                      </button>
                      {albums.length === 0 && (
                        <button
                          type="button"
                          disabled={seedingAlbums}
                          onClick={() => void handleCreateStarterAlbums()}
                          className="px-5 py-2.5 text-sm font-medium text-[#1B4332] bg-[#EEF4F0] rounded-lg hover:bg-[#E1ECE5] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {seedingAlbums ? 'Membuat album...' : 'Buat 4 Album Awal'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : filteredPhotos.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <p className="text-sm text-[#57534E]">
                      Tidak ada foto yang cocok dengan filter atau pencarian saat ini.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlbumFilter('all');
                        setFavoritesOnly(false);
                        setSearchQuery('');
                      }}
                      className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
                    >
                      Tampilkan semua foto
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-9">
                    {filteredPhotos.map((photo) => (
                      <article key={photo.id} className="group space-y-2.5">
                        <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F4F1]">
                          <button
                            type="button"
                            onClick={() => setLightboxPhotoId(photo.id)}
                            className="block w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332]"
                            aria-label={`Lihat foto ${photo.title}`}
                          >
                            <SafeImage
                              src={photo.imageUrl}
                              alt={photo.title}
                              fallbackTitle={photo.title}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleFavorite(photo)}
                            aria-label={
                              photo.isFavorite ? 'Hapus dari favorit' : 'Tandai sebagai favorit'
                            }
                            className={`absolute top-3 right-3 w-9 h-9 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                              photo.isFavorite
                                ? 'bg-white text-[#1B4332] shadow-sm opacity-100'
                                : 'bg-black/40 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/60'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${photo.isFavorite ? 'fill-[#1B4332]' : ''}`}
                            />
                          </button>
                        </div>

                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-[#1C1917] truncate">
                            <button
                              type="button"
                              onClick={() => setLightboxPhotoId(photo.id)}
                              className="hover:text-[#1B4332] transition-colors cursor-pointer text-left"
                            >
                              {photo.title}
                            </button>
                          </h3>
                          <p className="text-xs text-[#78716C] truncate">
                            <span>{photo.albumName || 'Tanpa Album'}</span>
                            {photo.takenDate && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span className="tabular-nums">
                                  {formatIndonesianDate(photo.takenDate)}
                                </span>
                              </>
                            )}
                            {photo.location && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span>{photo.location}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </main>
        )}
      </div>

      {/* Minimal quiet footer */}
      <footer className="border-t border-[#E7E5E4] mt-16">
        <div className="max-w-[1200px] mx-auto px-6 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#78716C]">
          <span>Rumah Kenangan · Album foto pribadi keluarga</span>
          <span>Hak cipta kenangan sepenuhnya milik Anda.</span>
        </div>
      </footer>

      {/* Modals & Lightbox */}
      <UploadModal
        open={uploadOpen}
        albums={albums}
        defaultAlbumId={
          selectedAlbumFilter !== 'all' && selectedAlbumFilter !== 'none'
            ? selectedAlbumFilter
            : ''
        }
        uploading={uploading}
        uploadProgress={uploadProgress}
        onClose={() => setUploadOpen(false)}
        onCreateQuickAlbum={async (name) => createAlbumDoc({ name, description: '', coverUrl: '' })}
        onSubmit={handleUploadSubmit}
      />

      <AlbumModal
        open={albumModalOpen}
        editingAlbum={editingAlbum}
        photos={photos}
        saving={savingAlbum}
        onClose={() => {
          setAlbumModalOpen(false);
          setEditingAlbum(null);
        }}
        onSave={handleSaveAlbumModal}
      />

      <PhotoLightbox
        photo={activeLightboxPhoto}
        albums={albums}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredPhotos.length - 1}
        busy={lightboxBusy}
        onClose={() => setLightboxPhotoId(null)}
        onPrev={() => {
          if (lightboxIndex > 0) setLightboxPhotoId(filteredPhotos[lightboxIndex - 1].id);
        }}
        onNext={() => {
          if (lightboxIndex < filteredPhotos.length - 1) {
            setLightboxPhotoId(filteredPhotos[lightboxIndex + 1].id);
          }
        }}
        onToggleFavorite={handleToggleFavorite}
        onUpdateDetails={handleUpdatePhotoDetails}
        onDelete={handleDeletePhoto}
      />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg border ${
            toast.tone === 'error'
              ? 'bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]'
              : 'bg-[#1C1917] text-white border-[#1C1917]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
