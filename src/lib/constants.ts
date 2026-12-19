export const SHOWCASE_IMAGES = {
  hero: '/src/assets/images/hero_family_gathering_1797722834587.jpg',
  holiday: '/src/assets/images/album_beach_holiday_1797722832839.jpg',
  celebration: '/src/assets/images/album_celebration_cake_1797722832692.jpg',
  garden: '/src/assets/images/album_morning_garden_1797722833617.jpg',
} as const;

export const ALBUM_COVER_PRESETS = [
  { label: 'Makan Bersama', url: SHOWCASE_IMAGES.hero },
  { label: 'Liburan Pantai', url: SHOWCASE_IMAGES.holiday },
  { label: 'Perayaan Rumah', url: SHOWCASE_IMAGES.celebration },
  { label: 'Pagi di Beranda', url: SHOWCASE_IMAGES.garden },
] as const;

export const STARTER_ALBUM_TEMPLATES = [
  {
    name: 'Kumpul Keluarga',
    description: 'Momen makan bersama, silaturahmi, dan obrolan hangat di rumah.',
    coverUrl: SHOWCASE_IMAGES.hero,
  },
  {
    name: 'Liburan Bersama',
    description: 'Perjalanan, pantai, dan tempat baru yang pernah dikunjungi keluarga.',
    coverUrl: SHOWCASE_IMAGES.holiday,
  },
  {
    name: 'Hari Spesial',
    description: 'Ulang tahun, syukuran, dan perayaan penting sepanjang tahun.',
    coverUrl: SHOWCASE_IMAGES.celebration,
  },
  {
    name: 'Sehari-hari',
    description: 'Potret sederhana di rumah yang selalu bikin kangen di kemudian hari.',
    coverUrl: SHOWCASE_IMAGES.garden,
  },
] as const;
