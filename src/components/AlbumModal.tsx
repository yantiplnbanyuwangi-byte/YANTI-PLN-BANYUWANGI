import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ALBUM_COVER_PRESETS } from '../lib/constants';
import { LIMITS } from '../lib/validation';
import type { AlbumRecord, PhotoRecord } from '../types';
import { SafeImage } from './SafeImage';

interface AlbumModalProps {
  open: boolean;
  editingAlbum: AlbumRecord | null;
  photos: PhotoRecord[];
  saving: boolean;
  onClose: () => void;
  onSave: (payload: { name: string; description: string; coverUrl: string }) => Promise<void>;
}

export function AlbumModal({
  open,
  editingAlbum,
  photos,
  saving,
  onClose,
  onSave,
}: AlbumModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState<string>(ALBUM_COVER_PRESETS[0].url);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      if (editingAlbum) {
        setName(editingAlbum.name);
        setDescription(editingAlbum.description);
        setCoverUrl(editingAlbum.coverUrl || '');
      } else {
        setName('');
        setDescription('');
        setCoverUrl(ALBUM_COVER_PRESETS[0].url);
      }
      setErrorMsg('');
    }
  }, [open, editingAlbum]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const albumPhotos = editingAlbum
    ? photos.filter((p) => p.albumId === editingAlbum.id).slice(0, 6)
    : photos.slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Nama album wajib diisi.');
      return;
    }
    setErrorMsg('');
    try {
      await onSave({
        name: trimmed,
        description: description.trim(),
        coverUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan album.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="album-modal-title"
    >
      <div className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl border border-[#E7E5E4] overflow-hidden flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E5E4]">
          <h2 id="album-modal-title" className="font-display text-xl font-semibold text-[#1C1917]">
            {editingAlbum ? 'Ubah Album' : 'Buat Album Baru'}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup jendela album"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F4F4F1] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          <div className="space-y-1.5">
            <label htmlFor="album-name" className="text-sm font-medium text-[#1C1917]">
              Nama album
            </label>
            <input
              id="album-name"
              type="text"
              required
              maxLength={LIMITS.albumNameMax}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Lebaran 2026"
              className="w-full px-3.5 py-2.5 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="album-description" className="text-sm font-medium text-[#1C1917]">
              Catatan singkat <span className="text-[#78716C] font-normal">(opsional)</span>
            </label>
            <textarea
              id="album-description"
              rows={2}
              maxLength={LIMITS.albumDescMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tuliskan cerita singkat untuk album ini"
              className="w-full px-3.5 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <p className="text-sm font-medium text-[#1C1917]">Pilih sampul album</p>
            <div className="grid grid-cols-4 gap-2">
              {ALBUM_COVER_PRESETS.map((preset) => {
                const selected = coverUrl === preset.url;
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setCoverUrl(preset.url)}
                    aria-label={`Pilih sampul ${preset.label}`}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      selected ? 'border-[#1B4332] ring-2 ring-[#1B4332]/20' : 'border-transparent hover:opacity-90'
                    }`}
                  >
                    <SafeImage src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>

            {albumPhotos.length > 0 && (
              <div className="pt-2 space-y-2">
                <p className="text-xs text-[#57534E]">Atau gunakan foto yang sudah diunggah:</p>
                <div className="grid grid-cols-4 gap-2">
                  {albumPhotos.map((photo) => {
                    const selected = coverUrl === photo.imageUrl;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setCoverUrl(photo.imageUrl)}
                        aria-label={`Pilih ${photo.title} sebagai sampul`}
                        className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          selected ? 'border-[#1B4332] ring-2 ring-[#1B4332]/20' : 'border-transparent hover:opacity-90'
                        }`}
                      >
                        <SafeImage src={photo.imageUrl} alt={photo.title} className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-sm text-[#9F1239] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-4 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#57534E] border border-[#E7E5E4] rounded-lg hover:bg-[#F4F4F1] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : editingAlbum ? 'Simpan Perubahan' : 'Buat Album'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
