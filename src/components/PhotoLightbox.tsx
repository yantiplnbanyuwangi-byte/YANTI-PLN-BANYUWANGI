import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes, formatIndonesianDate } from '../lib/imageUtils';
import { LIMITS } from '../lib/validation';
import type { AlbumRecord, PhotoRecord } from '../types';
import { SafeImage } from './SafeImage';

interface PhotoLightboxProps {
  photo: PhotoRecord | null;
  albums: AlbumRecord[];
  hasPrev: boolean;
  hasNext: boolean;
  busy: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (photo: PhotoRecord) => Promise<void>;
  onUpdateDetails: (
    photo: PhotoRecord,
    patch: {
      title: string;
      caption: string;
      takenDate: string;
      location: string;
      albumId: string;
    },
  ) => Promise<void>;
  onDelete: (photo: PhotoRecord) => Promise<void>;
}

export function PhotoLightbox({
  photo,
  albums,
  hasPrev,
  hasNext,
  busy,
  onClose,
  onPrev,
  onNext,
  onToggleFavorite,
  onUpdateDetails,
  onDelete,
}: PhotoLightboxProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [takenDate, setTakenDate] = useState('');
  const [location, setLocation] = useState('');
  const [albumId, setAlbumId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (photo) {
      setTitle(photo.title);
      setCaption(photo.caption);
      setTakenDate(photo.takenDate);
      setLocation(photo.location);
      setAlbumId(photo.albumId);
      setEditing(false);
      setConfirmDelete(false);
      setErrorMsg('');
    }
  }, [photo]);

  useEffect(() => {
    if (!photo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (editing) {
        if (e.key === 'Escape') setEditing(false);
        return;
      }
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photo, editing, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!photo) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Judul foto tidak boleh kosong.');
      return;
    }
    setErrorMsg('');
    try {
      await onUpdateDetails(photo, {
        title: title.trim(),
        caption: caption.trim(),
        takenDate,
        location: location.trim(),
        albumId,
      });
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col lg:flex-row bg-[#0C0A09]/95"
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
    >
      {/* Image canvas */}
      <div className="relative flex-1 min-h-[45vh] flex items-center justify-center p-4 sm:p-10">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup tampilan foto"
          className="absolute top-4 right-4 lg:left-4 lg:right-auto z-10 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {hasPrev && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Foto sebelumnya"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <SafeImage
          src={photo.imageUrl}
          alt={photo.title}
          loading="eager"
          fallbackTitle={photo.title}
          className="max-h-[75vh] lg:max-h-[88vh] max-w-full w-auto object-contain rounded-md"
        />

        {hasNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Foto berikutnya"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Metadata panel */}
      <aside className="w-full lg:w-[380px] xl:w-[410px] bg-white text-[#1C1917] max-h-[50vh] lg:max-h-screen overflow-y-auto flex flex-col border-t lg:border-t-0 lg:border-l border-[#E7E5E4]">
        <div className="p-6 flex-1 space-y-6">
          {editing ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Ubah Detail Foto</h2>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Batal
                </button>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-photo-title" className="text-xs font-medium text-[#57534E]">
                  Judul
                </label>
                <input
                  id="edit-photo-title"
                  type="text"
                  required
                  maxLength={LIMITS.photoTitleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-photo-album" className="text-xs font-medium text-[#57534E]">
                  Album
                </label>
                <select
                  id="edit-photo-album"
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                >
                  <option value="">Tanpa Album (Umum)</option>
                  {albums.map((album) => (
                    <option key={album.id} value={album.id}>
                      {album.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="edit-photo-date" className="text-xs font-medium text-[#57534E]">
                    Tanggal
                  </label>
                  <input
                    id="edit-photo-date"
                    type="date"
                    value={takenDate}
                    onChange={(e) => setTakenDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="edit-photo-loc" className="text-xs font-medium text-[#57534E]">
                    Lokasi
                  </label>
                  <input
                    id="edit-photo-loc"
                    type="text"
                    maxLength={LIMITS.photoLocationMax}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Contoh: Banyuwangi"
                    className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-photo-caption" className="text-xs font-medium text-[#57534E]">
                  Cerita / Keterangan
                </label>
                <textarea
                  id="edit-photo-caption"
                  rows={4}
                  maxLength={LIMITS.photoCaptionMax}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tulis kenangan singkat tentang foto ini"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] resize-none"
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs text-[#9F1239]">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </form>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-xs text-[#57534E]">
                  <span>{photo.albumName || 'Tanpa Album'}</span>
                  {photo.takenDate && (
                    <>
                      <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                        ·
                      </span>
                      <span className="tabular-nums">{formatIndonesianDate(photo.takenDate)}</span>
                    </>
                  )}
                </p>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] leading-snug">
                  {photo.title}
                </h2>
              </div>

              {photo.caption ? (
                <p className="text-sm leading-relaxed text-[#44403C] whitespace-pre-line">
                  {photo.caption}
                </p>
              ) : (
                <p className="text-sm text-[#78716C] italic">
                  Belum ada catatan cerita untuk foto ini.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onToggleFavorite(photo)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    photo.isFavorite
                      ? 'border-[#1B4332] bg-[#EEF4F0] text-[#1B4332]'
                      : 'border-[#E7E5E4] text-[#57534E] hover:bg-[#F4F4F1] hover:text-[#1C1917]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${photo.isFavorite ? 'fill-[#1B4332] text-[#1B4332]' : ''}`}
                  />
                  {photo.isFavorite ? 'Favorit' : 'Suka'}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E7E5E4] text-[#57534E] hover:bg-[#F4F4F1] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Ubah
                </button>

                <a
                  href={photo.imageUrl}
                  download={photo.fileName}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E7E5E4] text-[#57534E] hover:bg-[#F4F4F1] hover:text-[#1C1917] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh
                </a>
              </div>

              <dl className="border-t border-[#E7E5E4] pt-5 space-y-2.5 text-xs">
                {photo.location && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#78716C]">Lokasi</dt>
                    <dd className="text-[#1C1917] font-medium text-right">{photo.location}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-[#78716C]">Diunggah oleh</dt>
                  <dd className="text-[#1C1917] text-right">{photo.uploadedByName}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#78716C]">Dimensi</dt>
                  <dd className="text-[#1C1917] tabular-nums text-right">
                    {photo.width} × {photo.height} px
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#78716C]">Ukuran</dt>
                  <dd className="text-[#1C1917] tabular-nums text-right">
                    {formatBytes(photo.sizeBytes)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#78716C]">Nama berkas</dt>
                  <dd className="text-[#57534E] text-right truncate max-w-[200px]" title={photo.fileName}>
                    {photo.fileName}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </div>

        {!editing && (
          <div className="px-6 py-4 border-t border-[#E7E5E4] bg-[#FAFAF9]">
            {confirmDelete ? (
              <div className="space-y-3">
                <p className="text-xs text-[#1C1917]">
                  Hapus foto ini secara permanen dari galeri keluarga?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onDelete(photo)}
                    className="flex-1 py-2 text-xs font-medium text-white bg-[#9F1239] rounded-lg hover:bg-[#881337] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Menghapus...' : 'Ya, Hapus'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-2 text-xs font-medium text-[#57534E] border border-[#E7E5E4] bg-white rounded-lg hover:bg-[#F4F4F1] transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9F1239] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus foto ini
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
