import { ArrowRight } from 'lucide-react';
import { SHOWCASE_IMAGES, STARTER_ALBUM_TEMPLATES } from '../lib/constants';
import { SafeImage } from './SafeImage';

interface AuthLandingProps {
  authLoading: boolean;
  authError: string;
  onSignIn: () => void;
}

export function AuthLanding({ authLoading, authError, onSignIn }: AuthLandingProps) {
  return (
    <main>
      {/* Hero Split */}
      <section id="beranda" className="max-w-[1200px] mx-auto px-6 sm:px-8 pt-12 sm:pt-16 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <h1
              className="font-display text-[#1C1917] font-semibold tracking-tight leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.5rem)', textWrap: 'balance' }}
            >
              Simpan setiap momen berharga keluarga.
            </h1>

            <p className="text-[15px] sm:text-base leading-relaxed text-[#57534E] max-w-md">
              Ruang sederhana dan privat untuk mengunggah foto, merapikannya ke dalam album, dan
              menulis cerita singkat di balik setiap kenangan bersama.
            </p>

            <div className="pt-2 space-y-3">
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {authLoading ? 'Menghubungkan...' : 'Masuk dengan Google'}
                {!authLoading && <ArrowRight className="w-4 h-4" />}
              </button>

              {authError && (
                <p role="alert" className="text-xs text-[#9F1239]">
                  {authError}
                </p>
              )}

              <p className="text-xs text-[#78716C]">
                Foto tersimpan pribadi di akun Google Anda dan dapat diakses kapan saja.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[420px] w-full rounded-2xl overflow-hidden bg-[#F4F4F1]">
              <SafeImage
                src={SHOWCASE_IMAGES.hero}
                alt="Ilustrasi keluarga berkumpul di meja makan hangat"
                loading="eager"
                fallbackTitle="Rumah Kenangan"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width value strip */}
        <div
          id="tentang"
          className="mt-14 pt-10 border-t border-[#E7E5E4] grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#1C1917]">01. Unggah banyak foto sekaligus</h2>
            <p className="text-sm leading-relaxed text-[#57534E]">
              Tarik dan lepaskan hingga 12 foto sekali unggah dengan penyesuaian ukuran otomatis agar
              ringan dibuka.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#1C1917]">02. Rapikan ke dalam album</h2>
            <p className="text-sm leading-relaxed text-[#57534E]">
              Kelompokkan momen liburan, perayaan, hingga keseharian lengkap dengan tanggal, lokasi,
              dan catatan.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#1C1917]">03. Pribadi dan mudah dicari</h2>
            <p className="text-sm leading-relaxed text-[#57534E]">
              Hanya akun Google Anda yang dapat melihat, mengubah, atau menghapus koleksi foto Anda.
            </p>
          </div>
        </div>
      </section>

      {/* Honest preview of album layout */}
      <section
        id="contoh-album"
        className="max-w-[1200px] mx-auto px-6 sm:px-8 pt-6 pb-20 border-t border-[#E7E5E4]"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 py-10">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917]">
              Contoh susunan album
            </h2>
            <p className="text-sm text-[#57534E]">
              Ilustrasi tampilan bagaimana foto keluarga Anda nanti tersusun rapi per tema.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-10">
          {STARTER_ALBUM_TEMPLATES.slice(1).map((item) => (
            <article key={item.name} className="space-y-3">
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F4F1]">
                <SafeImage
                  src={item.coverUrl}
                  alt={`Ilustrasi album ${item.name}`}
                  fallbackTitle={item.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[#1C1917]">{item.name}</h3>
                <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
