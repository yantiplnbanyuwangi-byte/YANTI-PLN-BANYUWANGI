import { FolderPlus, Loader2, Trash2, UploadCloud, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { formatBytes, inspectImageDimensions } from '../lib/imageUtils';
import { LIMITS, titleFromFilename } from '../lib/validation';
import type { AlbumRecord, UploadDraft } from '../types';

interface UploadModalProps {
  open: boolean;
  albums: AlbumRecord[];
  defaultAlbumId: string;
  uploading: boolean;
  uploadProgress: { current: number; total: number } | null;
  onClose: () => void;
  onCreateQuickAlbum: (name: string) => Promise<AlbumRecord | null>;
  onSubmit: (drafts: UploadDraft[], selectedAlbumId: string) => Promise<void>;
}

export function UploadModal({
  open,
  albums,
  defaultAlbumId,
  uploading,
  uploadProgress,
  onClose,
  onCreateQuickAlbum,
  onSubmit,
}: UploadModalProps) {
  const [drafts, setDrafts] = useState<UploadDraft[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState(defaultAlbumId);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showNewAlbum, setShowNewAlbum] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSelectedAlbumId(defaultAlbumId);
      setErrorMsg('');
      setShowNewAlbum(false);
      setNewAlbumName('');
    } else {
      drafts.forEach((d) => URL.revokeObjectURL(d.previewUrl));
      setDrafts([]);
      setIsDragging(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultAlbumId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, uploading, onClose]);

  if (!open) return null;

  const addFiles = async (fileList: FileList | File[]) => {
    setErrorMsg('');
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const added: UploadDraft[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const info = await inspectImageDimensions(file);
        const previewUrl = URL.createObjectURL(file);
        added.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          previewUrl,
          title: titleFromFilename(file.name),
          caption: '',
          takenDate: today,
          location: '',
          width: info.width,
          height: info.height,
          sizeBytes: file.size,
          mimeType: info.mimeType,
        });
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : 'Gagal membaca berkas.'}`);
      }
    }

    if (added.length > 0) {
      setDrafts((prev) => [...prev, ...added].slice(0, 12));
    }
    if (errors.length > 0) {
      setErrorMsg(errors[0]);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    void addFiles(e.dataTransfer.files);
  };

  const updateDraft = (localId: string, patch: Partial<UploadDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.localId === localId ? { ...d, ...patch } : d)));
  };

  const removeDraft = (localId: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((d) => d.localId !== localId);
    });
  };

  const handleCreateAlbumInline = async () => {
    const trimmed = newAlbumName.trim();
    if (!trimmed) {
      setErrorMsg('Tuliskan nama album terlebih dahulu.');
      return;
    }
    setCreatingAlbum(true);
    setErrorMsg('');
    try {
      const created = await onCreateQuickAlbum(trimmed);
      if (created) {
        setSelectedAlbumId(created.id);
        setNewAlbumName('');
        setShowNewAlbum(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat album.');
    } finally {
      setCreatingAlbum(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (drafts.length === 0) {
      setErrorMsg('Pilih minimal satu foto untuk diunggah.');
      return;
    }
    const invalid = drafts.find((d) => !d.title.trim());
    if (invalid) {
      setErrorMsg('Setiap foto perlu memiliki judul singkat.');
      return;
    }
    setErrorMsg('');
    try {
      await onSubmit(drafts, selectedAlbumId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl border border-[#E7E5E4] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E5E4] shrink-0">
          <div>
            <h2 id="upload-modal-title" className="font-display text-xl font-semibold text-[#1C1917]">
              Unggah Foto Keluarga
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Format JPG, PNG, WebP, atau GIF · Maksimal 10 MB per foto · Hingga 12 foto sekaligus
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Tutup jendela unggah"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F4F4F1] hover:text-[#1C1917] transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Album picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="upload-album-select" className="text-sm font-medium text-[#1C1917]">
                Simpan ke album
              </label>
              <button
                type="button"
                onClick={() => setShowNewAlbum((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] hover:underline cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {showNewAlbum ? 'Batal buat album' : 'Buat album baru'}
              </button>
            </div>

            {showNewAlbum ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newAlbumName}
                  maxLength={LIMITS.albumNameMax}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  placeholder="Contoh: Liburan Jogja 2026"
                  className="flex-1 px-3.5 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                />
                <button
                  type="button"
                  disabled={creatingAlbum}
                  onClick={() => void handleCreateAlbumInline()}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {creatingAlbum ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            ) : (
              <select
                id="upload-album-select"
                value={selectedAlbumId}
                onChange={(e) => setSelectedAlbumId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
              >
                <option value="">Tanpa Album (Umum)</option>
                {albums.map((album) => (
                  <option key={album.id} value={album.id}>
                    {album.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!uploading) fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border border-dashed rounded-xl px-6 py-8 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#1B4332] bg-[#EEF4F0]'
                : 'border-[#D6D3D1] bg-[#FAFAF9] hover:border-[#1B4332]/60 hover:bg-[#F4F4F1]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void addFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <UploadCloud className="w-8 h-8 mx-auto text-[#1B4332] stroke-[1.5]" />
            <p className="mt-3 text-sm font-medium text-[#1C1917]">
              Tarik dan lepaskan foto ke sini, atau klik untuk memilih berkas
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              Resolusi tinggi akan disesuaikan otomatis agar cepat dibuka di semua perangkat
            </p>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-sm text-[#9F1239] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-4 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          {/* Selected drafts */}
          {drafts.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[#57534E]">
                <span className="font-medium text-[#1C1917] tabular-nums">
                  {drafts.length} foto siap diunggah
                </span>
                <span>Lengkapi judul atau cerita bila perlu</span>
              </div>

              <div className="divide-y divide-[#E7E5E4] border-t border-b border-[#E7E5E4]">
                {drafts.map((item) => (
                  <div key={item.localId} className="py-4 flex flex-col sm:flex-row gap-4">
                    <div className="w-full sm:w-36 aspect-[4/3] rounded-lg overflow-hidden bg-[#F4F4F1] shrink-0">
                      <img
                        src={item.previewUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <label className="sr-only" htmlFor={`title-${item.localId}`}>
                            Judul foto
                          </label>
                          <input
                            id={`title-${item.localId}`}
                            type="text"
                            required
                            maxLength={LIMITS.photoTitleMax}
                            value={item.title}
                            disabled={uploading}
                            onChange={(e) => updateDraft(item.localId, { title: e.target.value })}
                            placeholder="Judul foto"
                            className="w-full px-3 py-1.5 text-sm font-medium border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => removeDraft(item.localId)}
                          aria-label={`Hapus ${item.title}`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-[#78716C] hover:text-[#9F1239] hover:bg-[#FFF1F2] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="date"
                          value={item.takenDate}
                          disabled={uploading}
                          onChange={(e) => updateDraft(item.localId, { takenDate: e.target.value })}
                          aria-label="Tanggal foto"
                          className="px-3 py-1.5 text-xs border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] tabular-nums"
                        />
                        <input
                          type="text"
                          maxLength={LIMITS.photoLocationMax}
                          value={item.location}
                          disabled={uploading}
                          onChange={(e) => updateDraft(item.localId, { location: e.target.value })}
                          placeholder="Lokasi (opsional)"
                          className="px-3 py-1.5 text-xs border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332]"
                        />
                      </div>

                      <textarea
                        rows={2}
                        maxLength={LIMITS.photoCaptionMax}
                        value={item.caption}
                        disabled={uploading}
                        onChange={(e) => updateDraft(item.localId, { caption: e.target.value })}
                        placeholder="Cerita singkat di balik foto ini (opsional)"
                        className="w-full px-3 py-1.5 text-xs border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#1B4332] resize-none"
                      />

                      <p className="text-[11px] text-[#78716C] tabular-nums">
                        {item.file.name} · {formatBytes(item.sizeBytes)} · {item.width} × {item.height} px
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer actions inside form so submit works naturally */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="text-xs text-[#57534E] tabular-nums">
              {uploading && uploadProgress
                ? `Mengunggah ${uploadProgress.current} dari ${uploadProgress.total} foto...`
                : 'Semua foto tersimpan secara pribadi di akun Anda.'}
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#57534E] border border-[#E7E5E4] rounded-lg hover:bg-[#F4F4F1] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={uploading || drafts.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                {uploading
                  ? 'Mengunggah...'
                  : drafts.length > 0
                    ? `Unggah ${drafts.length} Foto`
                    : 'Unggah Foto'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
