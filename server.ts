import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

interface FirebaseAppletConfig {
  apiKey?: string;
}

function loadFirebaseApiKey(): string {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return parsed.apiKey || '';
  } catch {
    return process.env.FIREBASE_API_KEY || '';
  }
}

const FIREBASE_API_KEY = loadFirebaseApiKey();

const FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif)$/i;

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface IdentityToolkitResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
}

async function verifyBearerToken(req: Request): Promise<VerifiedUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken || !FIREBASE_API_KEY) return null;

  try {
    const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as IdentityToolkitResponse;
    const account = data.users?.[0];
    if (!account?.localId || account.emailVerified !== true) {
      return null;
    }
    return {
      uid: account.localId,
      email: account.email || '',
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

function resolveSafeUploadPath(filename: string): string | null {
  if (!FILENAME_REGEX.test(filename)) return null;
  const safeBase = path.basename(filename);
  const resolved = path.resolve(UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/upload', async (req: Request, res: Response) => {
    const user = await verifyBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu dengan akun Google terverifikasi.' });
      return;
    }

    const body = req.body as { dataUrl?: unknown };
    if (typeof body?.dataUrl !== 'string') {
      res.status(400).json({ error: 'Format unggahan tidak valid.' });
      return;
    }

    const match = body.dataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Hanya berkas JPEG, PNG, WebP, atau GIF yang didukung.' });
      return;
    }

    const base64Payload = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Payload, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Ukuran berkas melebihi batas maksimal 10 MB.' });
      return;
    }

    const detectedMime = detectImageMime(buffer);
    if (!detectedMime || !MIME_TO_EXT[detectedMime]) {
      res.status(400).json({ error: 'Isi berkas bukan gambar yang valid.' });
      return;
    }

    const ext = MIME_TO_EXT[detectedMime];
    const filename = `${crypto.randomUUID()}${ext}`;
    const filePath = resolveSafeUploadPath(filename);
    if (!filePath) {
      res.status(500).json({ error: 'Gagal menyiapkan lokasi penyimpanan.' });
      return;
    }

    try {
      await fs.promises.writeFile(filePath, buffer, { mode: 0o600 });
      await fs.promises.writeFile(`${filePath}.owner`, user.uid, { encoding: 'utf-8', mode: 0o600 });

      res.status(201).json({
        imageUrl: `/api/media/${filename}`,
        mimeType: detectedMime,
        sizeBytes: buffer.length,
      });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan foto ke server.' });
    }
  });

  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename || '';
    const filePath = resolveSafeUploadPath(filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Foto tidak ditemukan.' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.delete('/api/media/:filename', async (req: Request, res: Response) => {
    const user = await verifyBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan untuk menghapus foto.' });
      return;
    }

    const filename = req.params.filename || '';
    const filePath = resolveSafeUploadPath(filename);
    if (!filePath) {
      res.status(400).json({ error: 'Nama berkas tidak valid.' });
      return;
    }

    const ownerFilePath = `${filePath}.owner`;
    if (fs.existsSync(ownerFilePath)) {
      const recordedOwner = (await fs.promises.readFile(ownerFilePath, 'utf-8')).trim();
      if (recordedOwner !== user.uid) {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus foto ini.' });
        return;
      }
    }

    try {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
      if (fs.existsSync(ownerFilePath)) {
        await fs.promises.unlink(ownerFilePath);
      }
      res.status(200).json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus berkas foto.' });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rumah Kenangan server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
