import express, { Request, Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  db,
  PERSISTENT_DATA_DIR,
  initializeDatabase,
  ensureUserWorkspace,
  logWorkspaceActivity,
  backupRegisteredUsers,
  revokeToken,
  exportFullDatabaseJson,
  restoreFullDatabaseJson,
  backupFullDatabaseBinary
} from './db.js';
import { authenticate, optionalAuthenticate, requireProjectAccess, requireWorkspaceAccess, roleHierarchy, JWT_SECRET, AuthRequest } from './authMiddleware.js';
import { authRateLimiter, pinRateLimiter, uploadRateLimiter, adminRateLimiter, apiRateLimiter } from './rateLimiter.js';
import {
  isCloudSyncEnabled,
  getCloudSyncDiagnostics,
  scheduleDatabaseCloudSync,
  flushDatabaseCloudSync,
  uploadFileToCloud,
  fetchUploadFromCloud
} from './cloudSync.js';
import {
  isEmailDeliveryEnabled,
  getMailerDiagnostics,
  sendPasswordResetEmail
} from './mailer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function logActivity(
  projectId: string | string[] | null,
  moduleKey: string,
  title: string,
  details?: string,
  userId?: string,
  userName?: string
) {
  const pid = Array.isArray(projectId) ? projectId[0] : projectId;
  let workspaceId = '';
  if (pid) {
    try {
      const proj = db.prepare('SELECT workspace_id FROM projects WHERE id = ?').get(pid) as any;
      if (proj?.workspace_id) workspaceId = proj.workspace_id;
    } catch {}
  }
  logWorkspaceActivity(
    workspaceId,
    pid || null,
    userId || 'system',
    userName || 'System',
    moduleKey,
    moduleKey.toLowerCase(),
    title,
    details
  );
}

initializeDatabase();

const app = express();
const PORT = process.env.PORT || 3001;

// Trust reverse proxy (e.g. Render, Cloudflare)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Global Security Headers & HTTPS Enforcement
app.use((req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (process.env.NODE_ENV === 'production' && !isHttps && req.headers.host) {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }

  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
});

const ALLOWED_CORS_ORIGINS = new Set([
  'https://wvlab.tech',
  'https://www.wvlab.tech',
  'https://windervale-app.onrender.com',
  'http://localhost:5173',
  'http://localhost:3001',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3001',
]);

app.use(cors({
  origin: (origin, callback) => {
    // Allow same-origin requests / server-side health checks (no Origin header) and explicit allowlist
    if (!origin || ALLOWED_CORS_ORIGINS.has(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true
}));
app.use('/api', apiRateLimiter);
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Automatic real-time cloud DB sync after any successful write API call (for $0/mo Render Free persistence)
app.use((req: Request, res: Response, next) => {
  if (
    isCloudSyncEnabled() &&
    req.path.startsWith('/api/') &&
    req.path !== '/api/upload' &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
  ) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        const isCritical =
          req.path.startsWith('/api/auth/register') ||
          req.path.startsWith('/api/admin/');
        scheduleDatabaseCloudSync(isCritical);
      }
    });
  }
  next();
});

// Dedicated uploads folder for profile pictures, verification IDs & studio files
const repoUploadsDir = path.resolve(__dirname, 'uploads');
const uploadsDir = PERSISTENT_DATA_DIR
  ? path.join(PERSISTENT_DATA_DIR, 'uploads')
  : repoUploadsDir;
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const uploadStaticOptions = {
  setHeaders: (res: Response, filePath: string) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    if (filePath.endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
    }
  }
};

// Strictly protect government ID documents (both new id-doc-* uploads and legacy /uploads/* IDs)
function isProtectedIdDocument(filename: string): boolean {
  const safeName = path.basename(filename || '');
  if (!safeName) return false;
  if (safeName.startsWith('id-doc-')) return true;
  try {
    const match = db
      .prepare('SELECT user_id FROM profiles WHERE id_document_url = ? LIMIT 1')
      .get(`/uploads/${safeName}`);
    return Boolean(match);
  } catch {
    return false;
  }
}

app.use('/uploads', (req: Request, res: Response, next) => {
  const safeName = path.basename((req.path || '').replace(/^\/+/, ''));
  if (isProtectedIdDocument(safeName)) {
    if (!isAllowedAdminHost(req) || !isValidAdminPasskey(req.headers['x-admin-key'])) {
      return res.status(403).json({ error: 'Access denied: Identity verification documents are strictly restricted to the curation desk.' });
    }
    res.setHeader('Cache-Control', 'no-store, private');
  }
  next();
});

app.use('/uploads', express.static(uploadsDir, uploadStaticOptions));
if (uploadsDir !== repoUploadsDir && fs.existsSync(repoUploadsDir)) {
  app.use('/uploads', express.static(repoUploadsDir, uploadStaticOptions));
}
// Cloud fallback for uploaded portraits/IDs/files after Render Free restarts
app.get('/uploads/:filename', async (req: Request, res: Response, next) => {
  if (!isCloudSyncEnabled()) return next();
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName.includes('..')) return next();
  if (isProtectedIdDocument(safeName)) {
    if (!isAllowedAdminHost(req) || !isValidAdminPasskey(req.headers['x-admin-key'])) {
      return res.status(403).json({ error: 'Access denied: Identity verification documents are strictly restricted to the curation desk.' });
    }
    res.setHeader('Cache-Control', 'no-store, private');
  }
  try {
    const buf = await fetchUploadFromCloud(safeName);
    if (!buf) return next();
    const cachePath = path.join(uploadsDir, safeName);
    try {
      fs.writeFileSync(cachePath, buf);
    } catch {}
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    const ext = path.extname(safeName).toLowerCase();
    if (ext === '.jpg' || ext === '.jpeg') res.setHeader('Content-Type', 'image/jpeg');
    else if (ext === '.png') res.setHeader('Content-Type', 'image/png');
    else if (ext === '.webp') res.setHeader('Content-Type', 'image/webp');
    else if (ext === '.pdf') res.setHeader('Content-Type', 'application/pdf');
    return res.send(buf);
  } catch {
    return next();
  }
});

// Helper for unique IDs
function generateId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
}

// -------------------------------------------------------------
// FILE UPLOADS (Profile Pictures & Government ID Verification)
// -------------------------------------------------------------

const ALLOWED_UPLOAD_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']);
const DISALLOWED_UPLOAD_EXTENSIONS = new Set([
  'html', 'htm', 'xhtml', 'svg', 'xml', 'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx',
  'exe', 'bat', 'cmd', 'sh', 'bash', 'php', 'py', 'pl', 'rb', 'cgi', 'jar', 'vbs', 'scr'
]);

function isValidFileHeader(buffer: Buffer, ext: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  if (ext === 'png') {
    return buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
  }
  if (ext === 'webp') {
    return buffer.length >= 12 && buffer.toString('utf8', 0, 4) === 'RIFF' && buffer.toString('utf8', 8, 12) === 'WEBP';
  }
  if (ext === 'pdf') {
    return buffer.toString('utf8', 0, 4) === '%PDF';
  }
  return false;
}

function detectAllowedFormatFromMagic(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 4) return null;
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return 'jpg';
  if (buffer.length >= 12 && buffer.toString('utf8', 0, 4) === 'RIFF' && buffer.toString('utf8', 8, 12) === 'WEBP') return 'webp';
  if (buffer.toString('utf8', 0, 4) === '%PDF') return 'pdf';
  return null;
}

app.post('/api/upload', uploadRateLimiter, async (req: Request, res: Response) => {
  try {
    const { file, filename, kind } = req.body;
    if (!file || typeof file !== 'string') {
      return res.status(400).json({ error: 'No file data provided' });
    }

    let buffer: Buffer;
    let ext: string | null = null;

    const matches = file.match(/^data:([^;]+);base64,(.+)$/i);
    if (matches && matches.length === 3) {
      const mime = matches[1].toLowerCase();
      buffer = Buffer.from(matches[2], 'base64');
      if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
      else if (mime.includes('png')) ext = 'png';
      else if (mime.includes('webp')) ext = 'webp';
      else if (mime.includes('pdf')) ext = 'pdf';
    } else {
      buffer = Buffer.from(file, 'base64');
      if (filename && typeof filename === 'string' && filename.includes('.')) {
        const rawExt = path.extname(filename).toLowerCase().replace('.', '').trim();
        if (DISALLOWED_UPLOAD_EXTENSIONS.has(rawExt)) {
          return res.status(400).json({ error: `File type .${rawExt} is prohibited for security reasons.` });
        }
        if (ALLOWED_UPLOAD_EXTENSIONS.has(rawExt)) {
          ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
        }
      }
    }

    // Cap decoded file size at 10 MB per uploaded file
    if (buffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ error: 'File exceeds the 10 MB upload size limit.' });
    }

    // Detect authentic format directly from magic bytes (prevents false rejections when filename extension differs)
    const detectedFormat = detectAllowedFormatFromMagic(buffer);
    if (!detectedFormat) {
      return res.status(400).json({ error: 'Unsupported file format. Please upload a valid JPG, PNG, WEBP image, or PDF document.' });
    }
    ext = detectedFormat;

    // Verify buffer header magic bytes against specified extension
    if (!isValidFileHeader(buffer, ext)) {
      return res.status(400).json({ error: 'Corrupt or deceptive file content. File header does not match permitted format.' });
    }

    const prefix = kind === 'id_document' ? 'id-doc' : 'doc';
    const uniqueName = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.join(uploadsDir, uniqueName);
    fs.writeFileSync(targetPath, buffer);

    // Persist uploaded file to private cloud storage if configured
    if (isCloudSyncEnabled()) {
      await uploadFileToCloud(uniqueName, buffer);
    }

    const publicUrl = `/uploads/${uniqueName}`;
    return res.json({ url: publicUrl, filename: uniqueName });
  } catch (err: any) {
    console.error('File upload error:', err);
    return res.status(500).json({ error: 'Failed to process file upload' });
  }
});


const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  mumbai: { lat: 19.0760, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.2090 },
  'new delhi': { lat: 28.6139, lng: 77.2090 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  calcutta: { lat: 22.5726, lng: 88.3639 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  tokyo: { lat: 35.6762, lng: 139.6503 },
  berlin: { lat: 52.5200, lng: 13.4050 },
  london: { lat: 51.5074, lng: -0.1278 },
  paris: { lat: 48.8566, lng: 2.3522 },
  'new york': { lat: 40.7128, lng: -74.0060 },
  nyc: { lat: 40.7128, lng: -74.0060 },
  'los angeles': { lat: 34.0522, lng: -118.2437 },
  la: { lat: 34.0522, lng: -118.2437 },
  chicago: { lat: 41.8781, lng: -87.6298 },
  toronto: { lat: 43.6532, lng: -79.3832 },
  amsterdam: { lat: 52.3676, lng: 4.9041 },
  kyoto: { lat: 35.0116, lng: 135.7681 },
  seoul: { lat: 37.5665, lng: 126.9780 },
  sydney: { lat: -33.8688, lng: 151.2093 },
  melbourne: { lat: -37.8136, lng: 144.9631 },
};

const COUNTRY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  'united states': { lat: 39.8, lng: -98.5 },
  'united states of america': { lat: 39.8, lng: -98.5 },
  usa: { lat: 39.8, lng: -98.5 },
  us: { lat: 39.8, lng: -98.5 },
  canada: { lat: 56.1, lng: -106.3 },
  mexico: { lat: 23.6, lng: -102.5 },
  brazil: { lat: -14.2, lng: -51.9 },
  argentina: { lat: -38.4, lng: -63.6 },
  colombia: { lat: 4.6, lng: -74.1 },
  chile: { lat: -35.7, lng: -71.5 },
  peru: { lat: -9.2, lng: -75.0 },
  'united kingdom': { lat: 54.3, lng: -2.5 },
  uk: { lat: 54.3, lng: -2.5 },
  england: { lat: 54.3, lng: -2.5 },
  ireland: { lat: 53.4, lng: -8.2 },
  france: { lat: 46.6, lng: 2.2 },
  germany: { lat: 51.2, lng: 10.4 },
  italy: { lat: 42.5, lng: 12.6 },
  spain: { lat: 40.4, lng: -3.7 },
  portugal: { lat: 39.4, lng: -8.2 },
  netherlands: { lat: 52.1, lng: 5.3 },
  belgium: { lat: 50.5, lng: 4.5 },
  switzerland: { lat: 46.8, lng: 8.2 },
  austria: { lat: 47.5, lng: 14.5 },
  poland: { lat: 51.9, lng: 19.1 },
  sweden: { lat: 60.1, lng: 18.6 },
  norway: { lat: 60.5, lng: 8.5 },
  denmark: { lat: 56.3, lng: 9.5 },
  finland: { lat: 61.9, lng: 25.7 },
  greece: { lat: 39.1, lng: 21.8 },
  ukraine: { lat: 48.4, lng: 31.2 },
  russia: { lat: 61.5, lng: 95.0 },
  georgia: { lat: 42.3, lng: 43.4 },
  turkey: { lat: 39.0, lng: 35.2 },
  india: { lat: 22.5, lng: 79.0 },
  pakistan: { lat: 30.4, lng: 69.3 },
  bangladesh: { lat: 23.7, lng: 90.4 },
  'sri lanka': { lat: 7.9, lng: 80.8 },
  nepal: { lat: 28.4, lng: 84.1 },
  china: { lat: 35.8, lng: 104.2 },
  japan: { lat: 36.2, lng: 138.3 },
  'south korea': { lat: 36.5, lng: 127.8 },
  korea: { lat: 36.5, lng: 127.8 },
  thailand: { lat: 15.9, lng: 100.9 },
  vietnam: { lat: 14.1, lng: 108.3 },
  malaysia: { lat: 4.2, lng: 101.9 },
  singapore: { lat: 1.35, lng: 103.8 },
  indonesia: { lat: -2.5, lng: 118.0 },
  philippines: { lat: 12.9, lng: 121.8 },
  uae: { lat: 24.0, lng: 54.3 },
  'united arab emirates': { lat: 24.0, lng: 54.3 },
  'saudi arabia': { lat: 23.9, lng: 45.1 },
  lebanon: { lat: 33.9, lng: 35.9 },
  egypt: { lat: 26.8, lng: 30.8 },
  morocco: { lat: 31.8, lng: -7.1 },
  nigeria: { lat: 9.1, lng: 8.7 },
  kenya: { lat: -0.02, lng: 37.9 },
  'south africa': { lat: -30.6, lng: 22.9 },
  australia: { lat: -25.3, lng: 133.8 },
  'new zealand': { lat: -41.5, lng: 172.5 },
};

function resolveCoordinates(cityName?: string, countryName?: string): { lat: number; lng: number } {
  if (countryName) {
    const cleanedCountry = countryName.toLowerCase().trim();
    if (COUNTRY_COORDINATES[cleanedCountry]) {
      return COUNTRY_COORDINATES[cleanedCountry];
    }
    for (const [k, v] of Object.entries(COUNTRY_COORDINATES)) {
      if (k.length >= 4 && cleanedCountry.includes(k)) {
        return v;
      }
    }
  }
  if (cityName) {
    const cleaned = cityName.toLowerCase().trim();
    for (const [k, v] of Object.entries(CITY_COORDINATES)) {
      if (cleaned.includes(k) || k.includes(cleaned)) {
        return v;
      }
    }
    for (const [k, v] of Object.entries(COUNTRY_COORDINATES)) {
      if (k.length >= 4 && cleaned.includes(k)) {
        return v;
      }
    }
  }
  return { lat: 22.5, lng: 79.0 };
}

// -------------------------------------------------------------
// AUTHENTICATION & SESSIONS
// -------------------------------------------------------------

// Register with mandatory versioned legal consent & strict field enforcement
app.post('/api/auth/register', authRateLimiter, (req: Request, res: Response) => {
  const {
    username,
    email, password, name, disciplines, practices, location, country, bio,
    latitude, longitude, acceptances,
    avatar_url, avatar_public, id_document_url, id_document_type, portfolio_url, offerings, collaboration_interests
  } = req.body;

  const rawUsername = (username || '').toLowerCase().trim().replace(/^@/, '');
  if (!rawUsername) {
    return res.status(400).json({ error: 'Unique username / handle is required' });
  }

  if (!/^[a-z0-9_-]{3,20}$/.test(rawUsername)) {
    return res.status(400).json({ error: 'Username must be 3-20 characters long and contain only lowercase letters, numbers, underscores, or hyphens' });
  }

  const existingHandle = db.prepare('SELECT user_id FROM profiles WHERE LOWER(handle) = LOWER(?)').get(rawUsername);
  if (existingHandle) {
    return res.status(409).json({ error: 'This username is already taken. Please choose another.' });
  }

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Full name or mononym is required' });
  }

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Account password must be at least 8 characters' });
  }

  if (!location || typeof location !== 'string' || !location.trim()) {
    return res.status(400).json({ error: 'City / Base is required' });
  }

  if (!country || typeof country !== 'string' || !country.trim()) {
    return res.status(400).json({ error: 'Country is required' });
  }

  if (!bio || typeof bio !== 'string' || !bio.trim()) {
    return res.status(400).json({ error: 'Bio / monograph statement is required' });
  }

  if (!portfolio_url || typeof portfolio_url !== 'string' || !portfolio_url.trim()) {
    return res.status(400).json({ error: 'Portfolio or archive link is required' });
  }

  if (!offerings || typeof offerings !== 'string' || !offerings.trim()) {
    return res.status(400).json({ error: 'What you can offer is required' });
  }

  if (!collaboration_interests || typeof collaboration_interests !== 'string' || !collaboration_interests.trim()) {
    return res.status(400).json({ error: 'What you seek in collaboration is required' });
  }

  if (!disciplines || !Array.isArray(disciplines) || disciplines.length === 0) {
    return res.status(400).json({ error: 'At least one creative discipline is required' });
  }

  if (!avatar_url || typeof avatar_url !== 'string' || !avatar_url.trim()) {
    return res.status(400).json({ error: 'Monograph portrait photo is required' });
  }

  if (!id_document_url || typeof id_document_url !== 'string' || !id_document_url.trim()) {
    return res.status(400).json({ error: 'Government ID verification document is required' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  if (!acceptances || !acceptances.terms || !acceptances.privacy || !acceptances.guidelines) {
    return res.status(400).json({ error: 'Explicit acceptance of Terms, Privacy Policy, and Community Guidelines is required' });
  }

  const userId = generateId('u');
  const now = new Date().toISOString();
  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync(password, salt);
  const handle = rawUsername;

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, email_verified, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'creative', 0, ?, ?)
  `);

  const resolvedCoords = (latitude && longitude)
    ? { lat: Number(latitude), lng: Number(longitude) }
    : resolveCoordinates(location, country);

  const insertProfile = db.prepare(`
    INSERT INTO profiles (
      user_id, display_name, handle, avatar_url, location, country,
      latitude, longitude, bio, disciplines, roles_list, practices,
      interests, selected_works, external_links, availability,
      collaboration_interests, visibility, location_visibility,
      avatar_public, id_document_url, id_document_type,
      id_verification_status, verification_status, verification_submitted_at,
      approval_status, portfolio_url, offerings, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', 1, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `);

  const insertAcceptance = db.prepare(`
    INSERT INTO legal_acceptances (id, user_id, doc_type, doc_version, accepted_at, status, ip_hint)
    VALUES (?, ?, ?, ?, ?, 'accepted', ?)
  `);

  const isVerifiedId = !!id_document_url;
  const userAvatar = avatar_url || null;
  const isAvatarPublic = avatar_public !== undefined ? (avatar_public ? 1 : 0) : 1;

  const runTransaction = db.transaction(() => {
    insertUser.run(userId, email.toLowerCase().trim(), hash, name, now, now);
    insertProfile.run(
      userId,
      name,
      handle,
      userAvatar,
      location.trim(),
      country.trim(),
      resolvedCoords.lat, resolvedCoords.lng,
      bio.trim(),
      JSON.stringify(disciplines),
      JSON.stringify(disciplines),
      JSON.stringify(practices && Array.isArray(practices) && practices.length > 0 ? practices : ['Independent Practice']),
      JSON.stringify(['Independent Publishing', 'Cinema', 'Sound']),
      JSON.stringify([]),
      JSON.stringify([]),
      'Available for projects',
      collaboration_interests.trim(),
      isAvatarPublic,
      id_document_url,
      id_document_type || 'passport',
      isVerifiedId ? 'pending' : 'unverified',
      isVerifiedId ? 'pending' : 'unverified',
      isVerifiedId ? now : null,
      portfolio_url.trim(),
      offerings.trim(),
      now
    );

    insertAcceptance.run(generateId('acc'), userId, 'terms', acceptances.termsVersion || '1.0', now, req.ip || '127.0.0.1');
    insertAcceptance.run(generateId('acc'), userId, 'privacy', acceptances.privacyVersion || '1.0', now, req.ip || '127.0.0.1');
    insertAcceptance.run(generateId('acc'), userId, 'guidelines', acceptances.guidelinesVersion || '1.0', now, req.ip || '127.0.0.1');
  });

  runTransaction();

  const token = jwt.sign({ id: userId, email, name, role: 'creative' }, JWT_SECRET, { expiresIn: '7d' });
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId);

  try { backupRegisteredUsers(); } catch {}

  return res.status(201).json({
    token,
    user: { id: userId, email, name, role: 'creative', email_verified: 0 },
    profile: parseProfile(profile)
  });
});

// Check if username / handle is available
app.get('/api/auth/check-username', (req: Request, res: Response) => {
  const username = (req.query.username as string || '').toLowerCase().trim().replace(/^@/, '');
  if (!username) {
    return res.status(400).json({ available: false, error: 'Username is required' });
  }

  if (!/^[a-z0-9_-]{3,20}$/.test(username)) {
    return res.json({
      available: false,
      username,
      error: 'Username must be 3-20 characters using letters, numbers, underscores, or hyphens'
    });
  }

  const existing = db.prepare('SELECT user_id FROM profiles WHERE LOWER(handle) = LOWER(?)').get(username);
  if (existing) {
    return res.json({ available: false, username, error: 'Username already taken' });
  }

  return res.json({ available: true, username });
});

// Check if email already registered and get approval status
app.get('/api/auth/check-email', (req: Request, res: Response) => {
  const email = (req.query.email as string || '').toLowerCase().trim();
  if (!email || !email.includes('@')) {
    return res.json({ exists: false });
  }

  const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email) as any;
  if (!user) {
    return res.json({ exists: false });
  }

  const profile = db.prepare('SELECT approval_status, display_name FROM profiles WHERE user_id = ?').get(user.id) as any;
  return res.json({
    exists: true,
    name: user.name,
    approval_status: profile?.approval_status || 'pending'
  });
});

// Self-Approval Endpoint disabled: manual admission review is backend-only
app.post('/api/auth/self-approve', authenticate, (req: AuthRequest, res: Response) => {
  return res.status(403).json({
    error: 'Queue skipping disabled. Monograph admission is manually reviewed and approved by the Windervale curation desk on the backend.'
  });
});

// Login
app.post('/api/auth/login', authRateLimiter, (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim()) as any;
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
  const acceptances = db.prepare('SELECT * FROM legal_acceptances WHERE user_id = ?').all(user.id);

  return res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, email_verified: user.email_verified },
    profile: parseProfile(profile),
    legal_acceptances: acceptances
  });
});

// Logout: Invalidate JWT Session Token Server-Side
app.post('/api/auth/logout', authenticate, (req: AuthRequest, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    revokeToken(token, req.user!.id);
  }
  return res.json({ success: true, message: 'Session successfully revoked and logged out' });
});

// -------------------------------------------------------------
// OAUTH (Google & Apple Authentication)
// -------------------------------------------------------------
app.post('/api/auth/oauth', authRateLimiter, (req: Request, res: Response) => {
  try {
    const { provider, email, password, name } = req.body;
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required for authentication' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as any;

    if (!user) {
      // Practitioner is not registered yet.
      // Only registered practitioners enter the map directly.
      // New users must complete the admission application.
      return res.json({
        registered: false,
        isNewUser: true,
        email: cleanEmail,
        name: name || '',
        message: 'No registered account found for this email. Please complete the admission application.'
      });
    }

    // Strict security check: never issue a session JWT for an existing account without verifying credentials
    if (!password || typeof password !== 'string' || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password. Please verify your Windervale account password.' });
    }

    const token = jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
    const acceptances = db.prepare('SELECT * FROM legal_acceptances WHERE user_id = ?').all(user.id);

    return res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, email_verified: user.email_verified },
      profile: parseProfile(profile),
      legal_acceptances: acceptances
    });
  } catch (err: any) {
    console.error('OAuth error:', err);
    return res.status(500).json({ error: 'OAuth authentication failed' });
  }
});

function generateOneTimeRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randPart = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
    return out;
  };
  return `WV-${randPart(4)}-${randPart(4)}`;
}

// Request Password Recovery (Non-enumerating, rate-limited, auto-emails via Resend when configured)
app.post('/api/auth/forgot-password', authRateLimiter, async (req: Request, res: Response) => {
  const { email, provider } = req.body;
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const cleanEmail = email.toLowerCase().trim();
  const safeProvider = ['google', 'apple', 'email'].includes(provider) ? provider : 'email';
  const emailEnabled = isEmailDeliveryEnabled();

  try {
    const user = db.prepare('SELECT id, email, name FROM users WHERE email = ?').get(cleanEmail) as { id: string; email: string; name: string } | undefined;
    if (user) {
      const now = new Date();
      const nowIso = now.toISOString();

      if (emailEnabled) {
        const plainCode = generateOneTimeRecoveryCode();
        const codeHash = bcrypt.hashSync(plainCode, 10);
        const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

        db.prepare(`
          UPDATE password_reset_requests
          SET status = 'expired', resolved_at = ?
          WHERE user_id = ? AND status IN ('requested', 'code_issued')
        `).run(nowIso, user.id);

        db.prepare(`
          INSERT INTO password_reset_requests (id, user_id, email, provider, status, reset_code_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, 'code_issued', ?, ?, ?)
        `).run(generateId('pwr'), user.id, cleanEmail, safeProvider, codeHash, expiresAt, nowIso);

        const mailResult = await sendPasswordResetEmail(user.email, user.name, plainCode, '30 minutes');
        if (!mailResult.ok) {
          // Fall back to visible admin request if Resend rejects delivery (e.g. unverified domain)
          db.prepare(`
            INSERT INTO password_reset_requests (id, user_id, email, provider, status, created_at)
            VALUES (?, ?, ?, ?, 'requested', ?)
          `).run(generateId('pwr'), user.id, cleanEmail, safeProvider, nowIso);
        }
      } else {
        db.prepare(`
          INSERT INTO password_reset_requests (id, user_id, email, provider, status, created_at)
          VALUES (?, ?, ?, ?, 'requested', ?)
        `).run(generateId('pwr'), user.id, cleanEmail, safeProvider, nowIso);
      }
    }
  } catch (err) {
    console.error('Password recovery request error:', err);
  }

  return res.json({
    success: true,
    autoSent: emailEnabled,
    message: emailEnabled
      ? 'If an account exists for this email, a one-time recovery code has been sent to your inbox. Check your inbox (and spam folder) and enter it below.'
      : 'Recovery request logged. If an account exists for this email, the Windervale Curation Desk will send your one-time recovery code shortly.'
  });
});

// Complete Password Recovery with Admin-Issued One-Time Code (24h expiry, single-use, bcrypt verified)
app.post('/api/auth/complete-password-reset', authRateLimiter, (req: Request, res: Response) => {
  const { email, resetCode, newPassword } = req.body;
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (!resetCode || typeof resetCode !== 'string' || resetCode.trim().length < 6) {
    return res.status(400).json({ error: 'Please enter the recovery code provided by Windervale.' });
  }
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanCode = resetCode.trim().toUpperCase();
  const nowIso = new Date().toISOString();

  const candidates = db.prepare(`
    SELECT * FROM password_reset_requests
    WHERE email = ? AND status = 'code_issued' AND reset_code_hash IS NOT NULL
    ORDER BY created_at DESC
    LIMIT 5
  `).all(cleanEmail) as any[];

  const matched = candidates.find(c => {
    if (c.expires_at && c.expires_at < nowIso) return false;
    try {
      return bcrypt.compareSync(cleanCode, c.reset_code_hash);
    } catch {
      return false;
    }
  });

  if (!matched) {
    return res.status(401).json({ error: 'Invalid or expired recovery code. Please request a fresh code from Windervale.' });
  }

  const hash = bcrypt.hashSync(newPassword, bcrypt.genSaltSync(10));
  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, nowIso, matched.user_id);
    db.prepare("UPDATE password_reset_requests SET status = 'completed', resolved_at = ? WHERE id = ?").run(nowIso, matched.id);
    db.prepare("UPDATE password_reset_requests SET status = 'expired', resolved_at = ? WHERE user_id = ? AND status IN ('requested', 'code_issued') AND id != ?")
      .run(nowIso, matched.user_id, matched.id);
  });
  tx();

  try { backupRegisteredUsers(); } catch {}

  return res.json({
    success: true,
    message: 'Password updated! You can now sign in with your new password.'
  });
});

// -------------------------------------------------------------
// LEGAL COVENANTS & POLICIES (Terms, Privacy, Cookies, Guidelines)
// -------------------------------------------------------------
app.get('/api/legal/documents', (req: Request, res: Response) => {
  const documents = [
    {
      doc_type: 'terms_of_service',
      title: 'Terms of Creative Covenant & Studio Protocol',
      version: '2.0',
      last_updated: '2026-09-01',
      summary: 'Windervale is an autonomous studio operating environment for unmediated creative work. Mutual consensus, project intellectual property retention, and verified colophon attribution govern all collaborations.',
      content: `1. AUTONOMOUS CREATIVE INTEGRITY\nWindervale provides infrastructure for genuine creative practitioners. Projects, media assets, scripts, stems, and rough cuts remain 100% the intellectual property of their respective creators and designated project rights ledgers.\n\n2. RIGHTS & EQUITABLE WATERFALLS\nAll project collaborations created inside the Workspace are governed by structured rights covenants. Ownership percentages and revenue splits are immutable records registered by consensus.\n\n3. NON-ALGORITHMIC PROTOCOL\nWindervale operates without algorithmic feeds, vanity metrics, or synthetic ranking. Collaboration requests and curation desk submissions are unmediated exchanges between human practitioners.`
    },
    {
      doc_type: 'privacy_policy',
      title: 'Practitioner Privacy & Data Autonomy Covenant',
      version: '2.0',
      last_updated: '2026-09-01',
      summary: 'We respect practitioner data sovereignty. No tracking pixels, no advertising cookies, no data brokerage, and zero surveillance telemetry.',
      content: `1. DATA COLLECTION PRINCIPLE\nWe collect only essential account information (name, email, portfolio links, and creative disciplines) required to maintain your studio presence on the Human Map.\n\n2. REPOSITORY & ENCRYPTION\nYour project communications, draft scripts, financial waterfall ledgers, and identity verification credentials are encrypted and never commercialized.\n\n3. RIGHT TO ERASURE & ARCHIVE EXPORT\nYou retain complete autonomy to export your project dossier and request permanent account erasure at any time.`
    },
    {
      doc_type: 'cookie_policy',
      title: 'Cookie & Local Storage Policy',
      version: '2.0',
      last_updated: '2026-09-01',
      summary: 'Windervale uses strictly essential cookies and local storage tokens for active session authentication and rights ratification. We never use third-party marketing or cross-site tracking cookies.',
      content: `1. ESSENTIAL COOKIES ONLY\nWe use secure HTTP session tokens and local storage keys (windervale_token) solely to maintain your verified creative session.\n\n2. ZERO THIRD-PARTY TRACKING\nWe do not integrate Google Analytics advertising beacons, Facebook Meta pixels, or surveillance telemetry.\n\n3. BROWSER CONTROLS\nYou can clear session tokens at any time via your browser preferences.`
    },
    {
      doc_type: 'community_guidelines',
      title: 'Community Guidelines & Practitioner Standards',
      version: '2.0',
      last_updated: '2026-09-01',
      summary: 'Guidelines fostering genuine craft, mutual respect, verified accreditation, and creative protection across global hubs.',
      content: `1. RESPECT FOR CRAFT\nEngage with fellow practitioners with professional rigor and creative respect.\n\n2. UNCOMPROMISING ATTRIBUTION\nNever appropriate, misattribute, or repurpose fellow collaborators unreleased stems, rushes, or drafts without confirmed rights ledger permissions.`
    }
  ];

  return res.json({ documents });
});

app.post('/api/legal/accept', authenticate, (req: AuthRequest, res: Response) => {
  const { doc_type, doc_version } = req.body;
  if (!doc_type) {
    return res.status(400).json({ error: 'Document type is required' });
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO legal_acceptances (id, user_id, doc_type, doc_version, accepted_at, status, ip_hint)
    VALUES (?, ?, ?, ?, ?, 'accepted', ?)
  `).run(generateId('acc'), req.user!.id, doc_type, doc_version || '2.0', now, req.ip || '127.0.0.1');

  return res.json({ success: true, message: 'Legal covenant recorded' });
});

// Get current session
app.get('/api/auth/me', authenticate, (req: AuthRequest, res: Response) => {
  const user = db.prepare('SELECT id, email, name, role, email_verified, created_at FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
  const acceptances = db.prepare('SELECT * FROM legal_acceptances WHERE user_id = ?').all(user.id);

  return res.json({
    user,
    profile: parseProfile(profile),
    legal_acceptances: acceptances,
    sessions: [
      { id: 'sess-current', device: 'Current Browser Session', location: 'Active', lastActive: new Date().toISOString() }
    ]
  });
});

// Update Profile
app.put('/api/auth/profile', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const {
    display_name, avatar_url, location, country, latitude, longitude,
    bio, disciplines, roles_list, practices, interests, selected_works,
    external_links, availability, collaboration_interests
  } = req.body;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE profiles SET
      display_name = COALESCE(?, display_name),
      avatar_url = COALESCE(?, avatar_url),
      location = COALESCE(?, location),
      country = COALESCE(?, country),
      latitude = COALESCE(?, latitude),
      longitude = COALESCE(?, longitude),
      bio = COALESCE(?, bio),
      disciplines = COALESCE(?, disciplines),
      roles_list = COALESCE(?, roles_list),
      practices = COALESCE(?, practices),
      interests = COALESCE(?, interests),
      selected_works = COALESCE(?, selected_works),
      external_links = COALESCE(?, external_links),
      availability = COALESCE(?, availability),
      collaboration_interests = COALESCE(?, collaboration_interests),
      updated_at = ?
    WHERE user_id = ?
  `).run(
    display_name,
    avatar_url,
    location,
    country,
    latitude,
    longitude,
    bio,
    disciplines ? JSON.stringify(disciplines) : null,
    roles_list ? JSON.stringify(roles_list) : null,
    practices ? JSON.stringify(practices) : null,
    interests ? JSON.stringify(interests) : null,
    selected_works ? JSON.stringify(selected_works) : null,
    external_links ? JSON.stringify(external_links) : null,
    availability,
    collaboration_interests,
    now,
    userId
  );

  if (display_name) {
    db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').run(display_name, now, userId);
  }

  const updatedProfile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId);
  return res.json({ profile: parseProfile(updatedProfile) });
});

// Update Privacy Settings
app.put('/api/auth/privacy', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { visibility, location_visibility } = req.body;

  db.prepare(`
    UPDATE profiles SET
      visibility = COALESCE(?, visibility),
      location_visibility = COALESCE(?, location_visibility),
      updated_at = ?
    WHERE user_id = ?
  `).run(visibility, location_visibility !== undefined ? (location_visibility ? 1 : 0) : null, new Date().toISOString(), userId);

  return res.json({ success: true, message: 'Privacy preferences updated successfully' });
});

// Verify Email (Self-service disabled: verified manually by Curation Desk)
app.post('/api/auth/verify-email', authenticate, (_req: AuthRequest, res: Response) => {
  return res.status(403).json({
    error: 'Email verification is completed by the Windervale Curation Desk during manual review.'
  });
});

// Password Reset / Change
app.post('/api/auth/reset-password', authRateLimiter, authenticate, (req: AuthRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || typeof currentPassword !== 'string') {
    return res.status(400).json({ error: 'Current password is required to change your password' });
  }
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }

  const user = db.prepare('SELECT id, email, name, role, password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Current password incorrect' });
  }

  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync(newPassword, salt);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, new Date().toISOString(), req.user!.id);

  // Revoke previous token and issue a fresh token for the active session
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeToken(authHeader.split(' ')[1], req.user!.id);
  }
  const freshToken = jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  return res.json({ success: true, token: freshToken, message: 'Password updated successfully' });
});

// Account Deletion Workflow (Full transactional cleanup + token revocation)
app.delete('/api/auth/account', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeToken(authHeader.split(' ')[1], userId);
  }

  const wipeSelf = db.transaction((uid: string) => {
    const safeRun = (sql: string, ...args: any[]) => {
      try { db.prepare(sql).run(...args); } catch {}
    };
    safeRun('DELETE FROM legal_acceptances WHERE user_id = ?', uid);
    safeRun('DELETE FROM notifications WHERE user_id = ?', uid);
    safeRun('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?', uid, uid);
    safeRun('DELETE FROM user_reports WHERE reporter_id = ? OR reported_id = ?', uid, uid);
    safeRun('DELETE FROM connections WHERE requester_id = ? OR recipient_id = ?', uid, uid);
    safeRun('DELETE FROM project_members WHERE user_id = ?', uid);
    safeRun('DELETE FROM workspace_members WHERE user_id = ?', uid);
    safeRun('DELETE FROM workspaces WHERE owner_id = ?', uid);
    safeRun('DELETE FROM profiles WHERE user_id = ?', uid);
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  });

  wipeSelf(userId);
  try { backupRegisteredUsers(); } catch {}

  return res.json({ success: true, message: 'Your Windervale account and all associated personal data have been completely deleted.' });
});

// -------------------------------------------------------------
// LEGAL AND CONSENT
// -------------------------------------------------------------

app.get('/api/legal/documents', (req: Request, res: Response) => {
  const docs = db.prepare('SELECT * FROM legal_documents ORDER BY doc_type').all();
  return res.json({ documents: docs });
});

app.post('/api/legal/accept', authenticate, (req: AuthRequest, res: Response) => {
  const { doc_type, doc_version } = req.body;
  if (!doc_type || !doc_version) {
    return res.status(400).json({ error: 'Document type and version are required' });
  }

  const id = generateId('acc');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO legal_acceptances (id, user_id, doc_type, doc_version, accepted_at, status, ip_hint)
    VALUES (?, ?, ?, ?, ?, 'accepted', ?)
  `).run(id, req.user!.id, doc_type, doc_version, now, req.ip || '127.0.0.1');

  return res.json({ success: true, acceptance: { id, doc_type, doc_version, accepted_at: now } });
});

// -------------------------------------------------------------
// HUMAN MAP & DISCOVERY
// -------------------------------------------------------------

app.get('/api/map/creatives', authenticate, (req: AuthRequest, res: Response) => {
  const { discipline, location, search } = req.query;
  const currentUserId = req.user?.id;

  let currentProfile: any = null;
  if (currentUserId) {
    const raw = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(currentUserId);
    currentProfile = parseProfile(raw);
  }

  let query = `
    SELECT u.id as user_id, u.name, p.display_name, p.handle, p.avatar_url,
           p.location, p.country, p.latitude, p.longitude, p.bio,
           p.disciplines, p.roles_list, p.practices, p.interests,
           p.selected_works, p.external_links, p.availability,
           p.collaboration_interests, p.location_visibility,
           p.avatar_public, p.approval_status, p.verification_status,
           p.portfolio_url, p.offerings
    FROM profiles p
    JOIN users u ON u.id = p.user_id
    WHERE p.visibility = 'public' AND p.approval_status = 'approved'
  `;

  const params: any[] = [];

  if (location) {
    query += ` AND (p.location LIKE ? OR p.country LIKE ?)`;
    params.push(`%${location}%`, `%${location}%`);
  }

  const rows = db.prepare(query).all(...params) as any[];
  let results = rows.map(r => {
    const parsed = parseProfile(r);
    if (r.avatar_public === 0) {
      parsed.avatar_url = null;
    }
    // If practitioner has disabled public location visibility, obscure specific coordinates and city
    if (r.location_visibility === 0) {
      parsed.location = 'Confidential / Decentralized';
      parsed.country = '';
      parsed.latitude = null;
      parsed.longitude = null;
    }
    const compat = calculateCompatibility(currentProfile || { disciplines: ['Filmmaker'], location: 'Mumbai' }, parsed);
    if (!compat) return null;
    return {
      ...parsed,
      match_percentage: compat.match_percentage,
      match_badge: compat.match_badge,
      match_type: compat.match_type,
      synergy_label: compat.synergy_label,
      match_reasons: compat.match_reasons
    };
  }).filter(Boolean) as any[];

  // Exclude current user and any mutually blocked users from candidate nodes
  if (currentUserId) {
    results = results.filter(r => {
      if (r.user_id === currentUserId) return false;
      const isBlocked = db.prepare(`
        SELECT id FROM user_blocks
        WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
      `).get(currentUserId, r.user_id, r.user_id, currentUserId);
      return !isBlocked;
    });
  }

  if (discipline) {
    const discStr = (discipline as string).toLowerCase();
    results = results.filter(r =>
      r.disciplines && r.disciplines.some((d: string) => d.toLowerCase().includes(discStr))
    );
  }

  if (search) {
    const s = (search as string).toLowerCase();
    results = results.filter(r =>
      r.name?.toLowerCase().includes(s) ||
      r.display_name?.toLowerCase().includes(s) ||
      r.bio?.toLowerCase().includes(s) ||
      (r.disciplines && r.disciplines.some((d: string) => d.toLowerCase().includes(s)))
    );
  }

  return res.json({
    creatives: results,
    current_user: currentProfile
  });
});

// Single Creative Profile (Strictly authenticated, strips private PII & government IDs)
app.get('/api/profile/:id', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.params.id;
  const viewerId = req.user!.id;

  const isBlocked = db.prepare(`
    SELECT id FROM user_blocks
    WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
  `).get(viewerId, userId, userId, viewerId);
  if (isBlocked) {
    return res.status(404).json({ error: 'Creative not found' });
  }

  const user = db.prepare('SELECT id, name, created_at FROM users WHERE id = ?').get(userId) as any;
  if (!user) {
    return res.status(404).json({ error: 'Creative not found' });
  }

  const profile = db.prepare(`
    SELECT user_id, display_name, handle, avatar_url, avatar_public,
           location, country, latitude, longitude, location_visibility,
           bio, disciplines, roles_list, practices, interests,
           selected_works, external_links, availability,
           collaboration_interests, visibility, approval_status,
           verification_status, portfolio_url, offerings, updated_at
    FROM profiles
    WHERE user_id = ?
  `).get(userId) as any;

  if (!profile) {
    return res.status(404).json({ error: 'Creative profile not found' });
  }

  if (userId !== viewerId && (profile.approval_status !== 'approved' || profile.visibility !== 'public')) {
    return res.status(404).json({ error: 'Creative not found' });
  }

  const parsed = parseProfile(profile);
  if (userId !== viewerId) {
    if (profile.avatar_public === 0) {
      parsed.avatar_url = null;
    }
    if (profile.location_visibility === 0) {
      parsed.location = 'Confidential / Decentralized';
      parsed.country = '';
      parsed.latitude = null;
      parsed.longitude = null;
    }
  }

  const credits = db.prepare(`
    SELECT c.*, p.title as project_title, p.project_type
    FROM credits c
    JOIN projects p ON p.id = c.project_id
    WHERE c.user_id = ?
  `).all(userId);

  return res.json({
    user,
    profile: parsed,
    credits
  });
});


// -------------------------------------------------------------
// ADMIN CURATION & APPROVALS
// -------------------------------------------------------------

const WINDERVALE_ADMIN_KEY = process.env.WINDERVALE_ADMIN_KEY || process.env.ADMIN_KEY || 'windervale-curation-desk-2026';

if (process.env.NODE_ENV === 'production' && (!process.env.WINDERVALE_ADMIN_KEY || process.env.WINDERVALE_ADMIN_KEY === 'windervale-curation-desk-2026')) {
  console.warn('[SECURITY WARNING] Running in production with default WINDERVALE_ADMIN_KEY. Configure WINDERVALE_ADMIN_KEY in environment variables.');
}

function isAllowedAdminHost(req: Request): boolean {
  const host = (req.hostname || '').toLowerCase();
  return host.endsWith('.onrender.com') || host === 'localhost' || host === '127.0.0.1';
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidAdminPasskey(candidate: unknown): boolean {
  if (typeof candidate !== 'string' || !candidate) return false;
  try {
    const row = db.prepare("SELECT value FROM admin_settings WHERE key = 'admin_passkey_hash'").get() as { value: string } | undefined;
    if (row?.value) {
      return bcrypt.compareSync(candidate, row.value);
    }
  } catch {}
  return timingSafeStringEqual(candidate, WINDERVALE_ADMIN_KEY);
}

function verifyAdmin(req: Request, res: Response, next: () => void) {
  if (!isAllowedAdminHost(req)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const adminKey = req.headers['x-admin-key'];
  if (isValidAdminPasskey(adminKey)) {
    return next();
  }
  return res.status(403).json({ error: 'Unauthorized: Invalid administrative passkey' });
}

app.post('/api/admin/verify', adminRateLimiter, (req: Request, res: Response) => {
  if (!isAllowedAdminHost(req)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const { adminKey } = req.body;
  if (isValidAdminPasskey(adminKey)) {
    return res.json({ valid: true });
  }
  return res.status(401).json({ valid: false, error: 'Incorrect administrative passkey' });
});

app.post('/api/admin/change-passkey', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const { currentPasskey, newPasskey } = req.body;
  if (!currentPasskey || !isValidAdminPasskey(currentPasskey)) {
    return res.status(401).json({ error: 'Current passkey is incorrect.' });
  }
  if (!newPasskey || typeof newPasskey !== 'string' || newPasskey.trim().length < 6) {
    return res.status(400).json({ error: 'New passkey must be at least 6 characters long.' });
  }
  try {
    const hashed = bcrypt.hashSync(newPasskey.trim(), 10);
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO admin_settings (key, value, updated_at)
      VALUES ('admin_passkey_hash', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(hashed, now);
    return res.json({ success: true, message: 'Admin passkey updated successfully.' });
  } catch (err) {
    console.error('Failed to update admin passkey:', err);
    return res.status(500).json({ error: 'Failed to save new admin passkey.' });
  }
});

app.get('/api/admin/pending-users', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const pending = db.prepare(`
    SELECT u.id as user_id, u.email, u.name, u.created_at,
           p.display_name, p.handle, p.avatar_url, p.location, p.country,
           p.latitude, p.longitude, p.bio, p.disciplines, p.roles_list,
           p.practices, p.interests, p.avatar_public, p.id_document_url,
           p.id_document_type, p.id_verification_status, p.approval_status,
           p.verification_status, p.portfolio_url, p.offerings, p.collaboration_interests
    FROM users u
    JOIN profiles p ON p.user_id = u.id
    WHERE p.approval_status = 'pending'
    ORDER BY u.created_at DESC
  `).all();

  return res.json({
    pending: pending.map(parseProfile)
  });
});

app.post('/api/admin/approve-user', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const { userId } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE profiles SET
      approval_status = 'approved',
      verification_status = 'verified',
      id_verification_status = 'verified',
      updated_at = ?
    WHERE user_id = ?
  `).run(now, userId);

  db.prepare(`
    UPDATE users SET
      email_verified = 1,
      updated_at = ?
    WHERE id = ?
  `).run(now, userId);

  const notifId = generateId('notif');
  try {
    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
      VALUES (?, ?, 'system', 'Profile Approved & Email Verified', 'Your profile and email credentials have been approved by the Windervale curation team. Welcome to the independent creative network.', '/map', 0, ?)
    `).run(notifId, userId, now);
  } catch {}

  try { backupRegisteredUsers(); } catch {}

  return res.json({ success: true, message: 'Creative approved and email verified successfully' });
});

app.post('/api/admin/verify-email', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const { userId, verified } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const isVerified = verified !== undefined ? (verified ? 1 : 0) : 1;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users SET
      email_verified = ?,
      updated_at = ?
    WHERE id = ?
  `).run(isVerified, now, userId);

  try { backupRegisteredUsers(); } catch {}

  return res.json({ success: true, email_verified: isVerified });
});

app.post('/api/admin/reject-user', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const { userId, reason } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE profiles SET
      approval_status = 'rejected',
      rejection_reason = ?,
      reviewed_at = ?,
      reviewed_by = 'Curation Desk',
      updated_at = ?
    WHERE user_id = ?
  `).run(reason || null, now, now, userId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'User profile not found' });
  }

  try { backupRegisteredUsers(); } catch {}

  return res.json({ success: true, message: 'Creative application declined' });
});

// Permanently delete a user & all associated records from the database
app.delete('/api/admin/users/:userId', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const { userId } = req.params;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId) as { id: string; role: string } | undefined;
  if (!target) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (target.role === 'admin') {
    return res.status(403).json({ error: 'Cannot delete admin account' });
  }

  try {
    const wipeUser = db.transaction((uid: string) => {
      const safeRun = (sql: string, ...args: any[]) => {
        try { db.prepare(sql).run(...args); } catch {}
      };
      safeRun('DELETE FROM revoked_tokens WHERE user_id = ?', uid);
      safeRun('DELETE FROM legal_acceptances WHERE user_id = ?', uid);
      safeRun('DELETE FROM notifications WHERE user_id = ?', uid);
      safeRun('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?', uid, uid);
      safeRun('DELETE FROM user_reports WHERE reporter_id = ? OR reported_id = ?', uid, uid);
      safeRun('DELETE FROM connections WHERE requester_id = ? OR recipient_id = ?', uid, uid);
      safeRun('DELETE FROM messages WHERE sender_id = ? OR receiver_id = ?', uid, uid);
      safeRun('DELETE FROM project_members WHERE user_id = ?', uid);
      safeRun('DELETE FROM workspace_members WHERE user_id = ?', uid);
      safeRun('DELETE FROM workspaces WHERE owner_id = ?', uid);
      safeRun('DELETE FROM profiles WHERE user_id = ?', uid);
      db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    });

    wipeUser(userId);
    try { backupRegisteredUsers(); } catch {}

    return res.json({ success: true, message: 'User profile permanently deleted.' });
  } catch (err: any) {
    console.error('Failed to permanently delete user:', err);
    return res.status(500).json({ error: 'Failed to permanently delete user profile' });
  }
});

// Admin: Generate a secure single-use 24-hour password recovery code for a user (auto-emails via Resend if configured)
app.post('/api/admin/generate-reset-code', adminRateLimiter, verifyAdmin, async (req: Request, res: Response) => {
  const { userId } = req.body;
  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(userId) as { id: string; email: string; name: string } | undefined;
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const plainCode = generateOneTimeRecoveryCode();
  const codeHash = bcrypt.hashSync(plainCode, 10);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    UPDATE password_reset_requests
    SET status = 'expired', resolved_at = ?
    WHERE user_id = ? AND status IN ('requested', 'code_issued')
  `).run(now.toISOString(), user.id);

  db.prepare(`
    INSERT INTO password_reset_requests (id, user_id, email, provider, status, reset_code_hash, expires_at, created_at)
    VALUES (?, ?, ?, 'email', 'code_issued', ?, ?, ?)
  `).run(generateId('pwr'), user.id, user.email.toLowerCase().trim(), codeHash, expiresAt, now.toISOString());

  let emailSent = false;
  if (isEmailDeliveryEnabled()) {
    const mailRes = await sendPasswordResetEmail(user.email, user.name, plainCode, '24 hours');
    emailSent = mailRes.ok;
  }

  return res.json({
    success: true,
    reset_code: plainCode,
    expires_at: expiresAt,
    email: user.email,
    name: user.name,
    email_sent: emailSent
  });
});

// Admin Enterprise Backup Trigger (Binary & JSON snapshot)
app.post('/api/admin/backup', adminRateLimiter, verifyAdmin, async (req: Request, res: Response) => {
  try {
    const jsonResult = exportFullDatabaseJson();
    const binResult = await backupFullDatabaseBinary();
    return res.json({
      success: jsonResult.success,
      json_backup: jsonResult.path,
      binary_backup: binResult.path,
      record_counts: jsonResult.counts,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Admin backup error:', err);
    return res.status(500).json({ error: 'Failed to create complete database snapshot' });
  }
});

// Admin Enterprise Restore Trigger
app.post('/api/admin/restore', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  try {
    const { backupPath } = req.body;
    const restoreResult = restoreFullDatabaseJson(backupPath);
    return res.json({
      success: restoreResult.success,
      restored_counts: restoreResult.restoredCounts,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Admin restore error:', err);
    return res.status(500).json({ error: 'Failed to restore database snapshot' });
  }
});

// -------------------------------------------------------------
// CONNECTIONS
// -------------------------------------------------------------

app.get('/api/connections', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const connections = db.prepare(`
    SELECT c.*,
           CASE WHEN c.requester_id = ? THEN u2.name ELSE u1.name END as partner_name,
           CASE WHEN c.requester_id = ? THEN p2.avatar_url ELSE p1.avatar_url END as partner_avatar,
           CASE WHEN c.requester_id = ? THEN p2.disciplines ELSE p1.disciplines END as partner_disciplines,
           CASE WHEN c.requester_id = ? THEN c.recipient_id ELSE c.requester_id END as partner_id
    FROM connections c
    JOIN users u1 ON u1.id = c.requester_id
    JOIN users u2 ON u2.id = c.recipient_id
    JOIN profiles p1 ON p1.user_id = c.requester_id
    JOIN profiles p2 ON p2.user_id = c.recipient_id
    WHERE c.requester_id = ? OR c.recipient_id = ?
    ORDER BY c.created_at DESC
  `).all(userId, userId, userId, userId, userId, userId) as any[];

  const parsed = connections.map(c => ({
    ...c,
    partner_disciplines: safeParseJson(c.partner_disciplines, [])
  }));

  return res.json({ connections: parsed });
});

app.post('/api/connections', authenticate, (req: AuthRequest, res: Response) => {
  const requesterId = req.user!.id;
  const { recipient_id, message } = req.body;

  if (!recipient_id || !message) {
    return res.status(400).json({ error: 'Recipient and connection intent message required' });
  }

  if (requesterId === recipient_id) {
    return res.status(400).json({ error: 'You cannot connect with yourself' });
  }

  const isBlocked = db.prepare(`
    SELECT id FROM user_blocks
    WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
  `).get(requesterId, recipient_id, recipient_id, requesterId);

  if (isBlocked) {
    return res.status(403).json({ error: 'Unable to establish connection with this practitioner' });
  }

  const existing = db.prepare(`
    SELECT id, status FROM connections
    WHERE (requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?)
  `).get(requesterId, recipient_id, recipient_id, requesterId) as any;

  if (existing) {
    return res.status(409).json({ error: `Connection request already exists (${existing.status})` });
  }

  const id = generateId('conn');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO connections (id, requester_id, recipient_id, message, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, requesterId, recipient_id, message, now, now);

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
    VALUES (?, ?, 'connection', 'New Connection Request', ?, ?, 0, ?)
  `).run(
    generateId('notif'),
    recipient_id,
    `${req.user!.name} requested to connect: "${message.substring(0, 60)}..."`,
    `/profile/${requesterId}`,
    now
  );

  const newConn = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
  return res.status(201).json({ success: true, connectionId: id, connection: newConn });
});

app.put('/api/connections/:id', authenticate, (req: AuthRequest, res: Response) => {
  const { status } = req.body;
  const connId = req.params.id;
  if (!['pending', 'accepted', 'declined'].includes(status)) {
    return res.status(400).json({ error: 'Invalid connection status' });
  }

  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(connId) as any;
  if (!conn) {
    return res.status(404).json({ error: 'Connection not found' });
  }

  if (conn.recipient_id !== req.user!.id) {
    return res.status(403).json({ error: 'Not authorized to respond to this connection' });
  }

  db.prepare('UPDATE connections SET status = ?, updated_at = ? WHERE id = ?').run(status, new Date().toISOString(), connId);
  return res.json({ success: true, status });
});

app.post('/api/connections/:id/accept', authenticate, (req: AuthRequest, res: Response) => {
  const connId = req.params.id;
  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(connId) as any;
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.recipient_id !== req.user!.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const now = new Date().toISOString();
  db.prepare("UPDATE connections SET status = 'accepted', updated_at = ? WHERE id = ?").run(now, connId);
  return res.json({ success: true, status: 'accepted' });
});

app.post('/api/connections/:id/decline', authenticate, (req: AuthRequest, res: Response) => {
  const connId = req.params.id;
  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(connId) as any;
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.recipient_id !== req.user!.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const now = new Date().toISOString();
  db.prepare("UPDATE connections SET status = 'declined', updated_at = ? WHERE id = ?").run(now, connId);
  return res.json({ success: true, status: 'declined' });
});

app.get('/api/connections/:id/messages', authenticate, (req: AuthRequest, res: Response) => {
  const connId = req.params.id;
  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(connId) as any;
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.requester_id !== req.user!.id && conn.recipient_id !== req.user!.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const messages = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM connection_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.connection_id = ?
    ORDER BY m.created_at ASC
  `).all(connId);

  return res.json({ messages });
});

app.post('/api/connections/:id/messages', authenticate, (req: AuthRequest, res: Response) => {
  const connId = req.params.id;
  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Message content required' });
  }

  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(connId) as any;
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.requester_id !== req.user!.id && conn.recipient_id !== req.user!.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const id = generateId('msg');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO connection_messages (id, connection_id, sender_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, connId, req.user!.id, content.trim(), now);

  const created = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM connection_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.id = ?
  `).get(id);

  return res.status(201).json({ message: created });
});

// -------------------------------------------------------------
// SAFETY, BLOCKING & ABUSE MODERATION
// -------------------------------------------------------------

app.post('/api/users/:id/block', authenticate, (req: AuthRequest, res: Response) => {
  const blockerId = req.user!.id;
  const blockedId = req.params.id;
  if (blockerId === blockedId) {
    return res.status(400).json({ error: 'You cannot block yourself' });
  }

  const id = generateId('blk');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO user_blocks (id, blocker_id, blocked_id, created_at)
    VALUES (?, ?, ?, ?)
  `).run(id, blockerId, blockedId, now);

  // Sever connections between these practitioners
  db.prepare(`
    DELETE FROM connections
    WHERE (requester_id = ? AND recipient_id = ?)
       OR (requester_id = ? AND recipient_id = ?)
  `).run(blockerId, blockedId, blockedId, blockerId);

  return res.json({ success: true, message: 'Practitioner blocked successfully' });
});

app.post('/api/users/:id/unblock', authenticate, (req: AuthRequest, res: Response) => {
  const blockerId = req.user!.id;
  const blockedId = req.params.id;
  db.prepare(`
    DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
  `).run(blockerId, blockedId);

  return res.json({ success: true, message: 'Practitioner unblocked successfully' });
});

app.get('/api/users/blocked', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const blocked = db.prepare(`
    SELECT ub.blocked_id as user_id, u.name, p.display_name, p.avatar_url, p.handle
    FROM user_blocks ub
    JOIN users u ON u.id = ub.blocked_id
    LEFT JOIN profiles p ON p.user_id = ub.blocked_id
    WHERE ub.blocker_id = ?
  `).all(userId);

  return res.json({ blocked });
});

app.post('/api/users/:id/report', authenticate, (req: AuthRequest, res: Response) => {
  const reporterId = req.user!.id;
  const reportedId = req.params.id;
  const { reason, details } = req.body;
  if (!reason || typeof reason !== 'string' || !reason.trim()) {
    return res.status(400).json({ error: 'Report reason is required' });
  }

  const id = generateId('rep');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_reports (id, reporter_id, reported_id, reason, details, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, reporterId, reportedId, reason.trim(), details || '', now);

  return res.json({ success: true, message: 'Report submitted to Windervale moderation desk' });
});

// Admin Approval & Verification endpoints
app.post('/api/admin/approve-user/:id', adminRateLimiter, verifyAdmin, (req: Request, res: Response) => {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE profiles SET
      approval_status = 'approved',
      verification_status = 'verified',
      id_verification_status = 'verified',
      updated_at = ?
    WHERE user_id = ?
  `).run(now, req.params.id);

  try { backupRegisteredUsers(); } catch {}

  return res.json({ success: true, approval_status: 'approved' });
});

app.post('/api/auth/submit-verification', authenticate, (req: AuthRequest, res: Response) => {
  const now = new Date().toISOString();
  db.prepare("UPDATE profiles SET verification_status = 'pending', verification_submitted_at = ?, updated_at = ? WHERE user_id = ?").run(now, now, req.user!.id);
  return res.json({ success: true, verification_status: 'pending' });
});

// -------------------------------------------------------------
// STANDARD COVENANT TERMS
// -------------------------------------------------------------
const STANDARD_COVENANT_TERMS = `1. CREATIVE INTEGRITY & AUTONOMY
The creative vision, source materials, and moral rights remain attributed to the contributing practitioners. No unilateral commercial exploitation without mutual consensus.

2. RIGHTS, SPLITS & OWNERSHIP
All intellectual property created within this workspace is held in transparent proportion as recorded in the Rights Registry. Revenue and residuals follow agreed split sheets before project masters leave the studio.

3. CREDITS & HISTORICAL ARCHIVE
Every collaborator who contributes work to this project shall receive formal, immutable cinema-grade credit in the colophon archive.

4. COLLABORATIVE COMMITMENT
All participants agree to maintain open communication, document key milestones and decisions within this Workspace, and conduct production with mutual respect.`;

// -------------------------------------------------------------
// WORKSPACES (The Creative Organization & Privacy Environment)
// -------------------------------------------------------------

app.get('/api/workspaces', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  ensureUserWorkspace(userId, req.user!.name);

  const workspaces = db.prepare(`
    SELECT w.id, w.name, w.description, w.owner_id, w.is_locked,
           w.sensitive_lock_enabled, w.created_at, w.updated_at,
           wm.role as user_role,
           (w.pin_hash IS NOT NULL AND w.pin_hash != '') as has_pin,
           (w.sensitive_pin_hash IS NOT NULL AND w.sensitive_pin_hash != '') as has_sensitive_pin,
           (SELECT count(*) FROM projects WHERE workspace_id = w.id) as project_count,
           (SELECT count(*) FROM workspace_members WHERE workspace_id = w.id) as member_count
    FROM workspaces w
    JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = ?
    ORDER BY w.created_at ASC
  `).all(userId);

  return res.json({ workspaces });
});

app.post('/api/workspaces', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { name, description, pin, sensitive_pin } = req.body;

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Workspace name is required' });
  }

  const id = generateId('ws');
  const now = new Date().toISOString();
  const pinHash = pin && pin.trim().length >= 4 ? bcrypt.hashSync(pin.trim(), 10) : null;
  const sensPinHash = sensitive_pin && sensitive_pin.trim().length >= 4 ? bcrypt.hashSync(sensitive_pin.trim(), 10) : null;
  const isLocked = pinHash ? 1 : 0;
  const sensitiveEnabled = sensPinHash ? 1 : 0;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO workspaces (id, name, description, owner_id, pin_hash, is_locked, sensitive_lock_enabled, sensitive_pin_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), description || '', userId, pinHash, isLocked, sensitiveEnabled, sensPinHash, now, now);

    db.prepare(`
      INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
      VALUES (?, ?, ?, 'owner', ?)
    `).run(generateId('wm'), id, userId, now);
  });
  tx();

  logWorkspaceActivity(id, null, req.user!.id, req.user!.name, 'workspace_created', `Workspace "${name.trim()}" established`);

  const created = db.prepare(`
    SELECT id, name, description, owner_id, is_locked, sensitive_lock_enabled, created_at, updated_at,
           'owner' as user_role,
           (pin_hash IS NOT NULL AND pin_hash != '') as has_pin,
           (sensitive_pin_hash IS NOT NULL AND sensitive_pin_hash != '') as has_sensitive_pin,
           0 as project_count, 1 as member_count
    FROM workspaces WHERE id = ?
  `).get(id);

  return res.status(201).json({ workspace: created });
});

app.get('/api/workspaces/:id', authenticate, requireWorkspaceAccess('viewer'), (req: AuthRequest, res: Response) => {
  const ws = db.prepare(`
    SELECT id, name, description, owner_id, is_locked, sensitive_lock_enabled, created_at, updated_at,
           (pin_hash IS NOT NULL AND pin_hash != '') as has_pin,
           (sensitive_pin_hash IS NOT NULL AND sensitive_pin_hash != '') as has_sensitive_pin
    FROM workspaces WHERE id = ?
  `).get(req.params.id) as any;

  if (!ws) return res.status(404).json({ error: 'Workspace not found' });

  const members = db.prepare(`
    SELECT wm.*, u.name, u.email, p.avatar_url
    FROM workspace_members wm
    JOIN users u ON u.id = wm.user_id
    LEFT JOIN profiles p ON p.user_id = wm.user_id
    WHERE wm.workspace_id = ?
  `).all(req.params.id);

  const projects = db.prepare(`
    SELECT p.*,
           (SELECT count(*) FROM project_members WHERE project_id = p.id AND (is_archived = 0 OR is_archived IS NULL)) as member_count,
           (SELECT count(*) FROM workspace_tasks WHERE project_id = p.id AND status != 'completed' AND (is_archived = 0 OR is_archived IS NULL)) as pending_tasks_count
    FROM projects p
    WHERE p.workspace_id = ?
    ORDER BY p.updated_at DESC
  `).all(req.params.id);

  return res.json({ workspace: ws, members, projects });
});

app.put('/api/workspaces/:id', authenticate, requireWorkspaceAccess('admin'), (req: AuthRequest, res: Response) => {
  const { name, description } = req.body;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE workspaces SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      updated_at = ?
    WHERE id = ?
  `).run(name ? name.trim() : null, description !== undefined ? description : null, now, req.params.id);

  const updated = db.prepare(`
    SELECT id, name, description, owner_id, is_locked, sensitive_lock_enabled, created_at, updated_at,
           (pin_hash IS NOT NULL AND pin_hash != '') as has_pin,
           (sensitive_pin_hash IS NOT NULL AND sensitive_pin_hash != '') as has_sensitive_pin
    FROM workspaces WHERE id = ?
  `).get(req.params.id);

  return res.json({ workspace: updated });
});

app.put('/api/workspaces/:id/lock', authenticate, requireWorkspaceAccess('admin'), (req: AuthRequest, res: Response) => {
  const { action, current_pin, new_pin, account_password } = req.body;
  const ws = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(req.params.id) as any;
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });

  const now = new Date().toISOString();

  if (action === 'set') {
    if (!new_pin || new_pin.trim().length < 4) {
      return res.status(400).json({ error: 'PIN must be at least 4 characters or digits' });
    }
    const hash = bcrypt.hashSync(new_pin.trim(), 10);
    db.prepare('UPDATE workspaces SET pin_hash = ?, is_locked = 1, updated_at = ? WHERE id = ?').run(hash, now, ws.id);
    logWorkspaceActivity(ws.id, null, req.user!.id, req.user!.name, 'security_updated', 'Workspace lock enabled');
    return res.json({ success: true, is_locked: 1, has_pin: true });
  }

  if (action === 'remove') {
    let authorized = false;
    if (current_pin && ws.pin_hash && bcrypt.compareSync(current_pin.trim(), ws.pin_hash)) {
      authorized = true;
    } else if (account_password) {
      const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
      if (user && bcrypt.compareSync(account_password, user.password_hash)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Current PIN or account password verification failed' });
    }

    db.prepare('UPDATE workspaces SET pin_hash = NULL, is_locked = 0, updated_at = ? WHERE id = ?').run(now, ws.id);
    logWorkspaceActivity(ws.id, null, req.user!.id, req.user!.name, 'security_updated', 'Workspace lock removed');
    return res.json({ success: true, is_locked: 0, has_pin: false });
  }

  if (action === 'change') {
    if (!new_pin || new_pin.trim().length < 4) {
      return res.status(400).json({ error: 'New PIN must be at least 4 characters' });
    }
    let authorized = false;
    if (current_pin && ws.pin_hash && bcrypt.compareSync(current_pin.trim(), ws.pin_hash)) {
      authorized = true;
    } else if (account_password) {
      const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
      if (user && bcrypt.compareSync(account_password, user.password_hash)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Current PIN or account password verification failed' });
    }

    const hash = bcrypt.hashSync(new_pin.trim(), 10);
    db.prepare('UPDATE workspaces SET pin_hash = ?, is_locked = 1, updated_at = ? WHERE id = ?').run(hash, now, ws.id);
    logWorkspaceActivity(ws.id, null, req.user!.id, req.user!.name, 'security_updated', 'Workspace PIN updated');
    return res.json({ success: true, is_locked: 1, has_pin: true });
  }

  return res.status(400).json({ error: 'Invalid lock action' });
});

app.post('/api/workspaces/:id/unlock', pinRateLimiter, authenticate, requireWorkspaceAccess('viewer'), (req: AuthRequest, res: Response) => {
  const { pin } = req.body;
  const ws = db.prepare('SELECT pin_hash FROM workspaces WHERE id = ?').get(req.params.id) as any;
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });

  if (!ws.pin_hash) {
    return res.json({ success: true, unlocked: true });
  }

  if (!pin || !bcrypt.compareSync(pin.trim(), ws.pin_hash)) {
    return res.status(401).json({ error: 'Incorrect workspace PIN' });
  }

  return res.json({ success: true, unlocked: true });
});

app.post('/api/workspaces/:id/recover-pin', pinRateLimiter, authenticate, requireWorkspaceAccess('admin'), (req: AuthRequest, res: Response) => {
  const { account_password, new_pin } = req.body;
  if (!account_password || !new_pin || new_pin.trim().length < 4) {
    return res.status(400).json({ error: 'Account password and new 4+ character PIN required' });
  }

  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!user || !bcrypt.compareSync(account_password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid account password' });
  }

  const hash = bcrypt.hashSync(new_pin.trim(), 10);
  const now = new Date().toISOString();
  db.prepare('UPDATE workspaces SET pin_hash = ?, is_locked = 1, updated_at = ? WHERE id = ?').run(hash, now, req.params.id);
  logWorkspaceActivity(req.params.id, null, req.user!.id, req.user!.name, 'security_updated', 'Workspace PIN recovered via account password');

  return res.json({ success: true, unlocked: true, message: 'Workspace PIN updated successfully' });
});

app.put('/api/workspaces/:id/sensitive-lock', authenticate, requireWorkspaceAccess('admin'), (req: AuthRequest, res: Response) => {
  const { enabled, pin } = req.body;
  const ws = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(req.params.id) as any;
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });

  const now = new Date().toISOString();
  if (enabled) {
    let sensHash = ws.sensitive_pin_hash;
    if (pin && pin.trim().length >= 4) {
      sensHash = bcrypt.hashSync(pin.trim(), 10);
    } else if (!sensHash && ws.pin_hash) {
      sensHash = ws.pin_hash;
    }
    db.prepare('UPDATE workspaces SET sensitive_lock_enabled = 1, sensitive_pin_hash = ?, updated_at = ? WHERE id = ?').run(sensHash, now, ws.id);
    return res.json({ success: true, sensitive_lock_enabled: 1 });
  } else {
    db.prepare('UPDATE workspaces SET sensitive_lock_enabled = 0, updated_at = ? WHERE id = ?').run(now, ws.id);
    return res.json({ success: true, sensitive_lock_enabled: 0 });
  }
});

app.post('/api/workspaces/:id/unlock-sensitive', pinRateLimiter, authenticate, requireWorkspaceAccess('viewer'), (req: AuthRequest, res: Response) => {
  const { pin } = req.body;
  const ws = db.prepare('SELECT sensitive_lock_enabled, sensitive_pin_hash, pin_hash FROM workspaces WHERE id = ?').get(req.params.id) as any;
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });

  if (!ws.sensitive_lock_enabled) {
    return res.json({ success: true, unlocked: true });
  }

  const targetHash = ws.sensitive_pin_hash || ws.pin_hash;
  if (!targetHash) {
    return res.json({ success: true, unlocked: true });
  }

  if (!pin || !bcrypt.compareSync(pin.trim(), targetHash)) {
    return res.status(401).json({ error: 'Incorrect sensitive records PIN' });
  }

  return res.json({ success: true, unlocked: true });
});

// -------------------------------------------------------------
// PROJECTS (The Central Creative Entity)
// -------------------------------------------------------------

app.get('/api/projects', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const workspaceId = req.query.workspace_id as string | undefined;

  let query = `
    SELECT p.*, pm.role as user_role,
           (SELECT count(*) FROM project_members WHERE project_id = p.id AND (is_archived = 0 OR is_archived IS NULL)) as member_count,
           (SELECT count(*) FROM workspace_tasks WHERE project_id = p.id AND status != 'completed' AND (is_archived = 0 OR is_archived IS NULL)) as pending_tasks_count
    FROM projects p
    LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
    WHERE (p.created_by = ? OR pm.user_id = ?)
  `;
  const params: any[] = [userId, userId, userId];

  if (workspaceId) {
    query += ' AND p.workspace_id = ?';
    params.push(workspaceId);
  }

  query += ' ORDER BY p.updated_at DESC';

  const projects = db.prepare(query).all(...params);
  return res.json({ projects });
});

app.post('/api/projects', authenticate, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  let { title, project_type, description, cover_image, location, target_date, visibility, workspace_id } = req.body;

  if (!title || !project_type) {
    return res.status(400).json({ error: 'Project title and type are required' });
  }

  if (!workspace_id) {
    workspace_id = ensureUserWorkspace(userId, req.user!.name);
  }

  const projId = generateId('proj');
  const now = new Date().toISOString();

  const insertProj = db.prepare(`
    INSERT INTO projects (
      id, workspace_id, title, project_type, status, description, cover_image,
      location, target_date, visibility, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'idea', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMember = db.prepare(`
    INSERT INTO project_members (id, project_id, user_id, role, project_role, contribution_area, contribution, status, is_archived, joined_at)
    VALUES (?, ?, ?, 'owner', 'Project Lead', 'Creative Direction', 'Project Lead & Initiator', 'active', 0, ?)
  `);

  const tx = db.transaction(() => {
    insertProj.run(
      projId,
      workspace_id,
      title,
      project_type,
      description || '',
      cover_image || null,
      location || '',
      target_date || '',
      visibility || 'private',
      userId,
      now,
      now
    );
    insertMember.run(generateId('pm'), projId, userId, now);

    // Auto-seed Standard Studio Covenant upon project creation
    db.prepare(`
      INSERT INTO agreements (id, project_id, title, terms, status, participants, signed_by, effective_date, created_at)
      VALUES (?, ?, 'Standard Studio Covenant & Rights Charter', ?, 'open', ?, ?, ?, ?)
    `).run(
      generateId('agr'),
      projId,
      STANDARD_COVENANT_TERMS,
      JSON.stringify([req.user!.name || 'Practitioner']),
      JSON.stringify([]),
      now.split('T')[0],
      now
    );

    // Auto-seed permanent credit for lead
    db.prepare(`
      INSERT INTO credits (id, project_id, role_title, contributor_name, user_id, display_order, created_at)
      VALUES (?, ?, 'PROJECT LEAD / DIRECTOR', ?, ?, 1, ?)
    `).run(generateId('crd'), projId, req.user!.name || 'Practitioner', userId, now);
  });

  tx();

  logWorkspaceActivity(workspace_id, projId, userId, req.user!.name, 'project_created', `Project "${title}" initiated`);

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projId);
  return res.status(201).json({ project });
});

app.get('/api/projects/:id', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const projectId = req.params.id;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
  const members = db.prepare(`
    SELECT pm.*, u.name, u.email, p.avatar_url, p.disciplines
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    LEFT JOIN profiles p ON p.user_id = pm.user_id
    WHERE pm.project_id = ? AND (pm.is_archived = 0 OR pm.is_archived IS NULL)
  `).all(projectId) as any[];

  const userRole = members.find(m => m.user_id === req.user!.id)?.role || 'viewer';

  return res.json({
    project,
    members: members.map(m => ({ ...m, disciplines: safeParseJson(m.disciplines, []) })),
    userRole
  });
});

app.put('/api/projects/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const projectId = req.params.id;
  const {
    title, project_type, status, description,
    statement, intent, format, expected_outputs, project_owner,
    cover_image, location, target_date, visibility
  } = req.body;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE projects SET
      title = COALESCE(?, title),
      project_type = COALESCE(?, project_type),
      status = COALESCE(?, status),
      description = COALESCE(?, description),
      statement = COALESCE(?, statement),
      intent = COALESCE(?, intent),
      format = COALESCE(?, format),
      expected_outputs = COALESCE(?, expected_outputs),
      project_owner = COALESCE(?, project_owner),
      cover_image = COALESCE(?, cover_image),
      location = COALESCE(?, location),
      target_date = COALESCE(?, target_date),
      visibility = COALESCE(?, visibility),
      updated_at = ?
    WHERE id = ?
  `).run(
    title, project_type, status, description,
    statement, intent, format, expected_outputs, project_owner,
    cover_image, location, target_date, visibility,
    now, projectId
  );

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  return res.json({ project: updated });
});

app.delete('/api/projects/:id', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const projectId = req.params.id;
  db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
  return res.json({ success: true, message: 'Project deleted' });
});

// -------------------------------------------------------------
// MODULE 01: CREW (Collaborator Roster & Roles)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/members', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const includeArchived = req.query.include_archived === 'true';
  const filterClause = includeArchived ? '' : 'AND (pm.is_archived = 0 OR pm.is_archived IS NULL)';

  const members = db.prepare(`
    SELECT pm.*, u.name, u.email, p.avatar_url, p.disciplines, p.location
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    LEFT JOIN profiles p ON p.user_id = pm.user_id
    WHERE pm.project_id = ? ${filterClause}
    ORDER BY pm.joined_at ASC
  `).all(req.params.projectId) as any[];

  return res.json({
    members: members.map(m => ({ ...m, disciplines: safeParseJson(m.disciplines, []) }))
  });
});

app.post('/api/projects/:projectId/members/invite', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  let {
    user_id, email, name, role, project_role,
    responsibilities, contribution_area, contribution,
    ownership_percentage, distribution_percentage,
    notes, status, credit_title
  } = req.body;
  const projectId = req.params.projectId;

  // Resolve user if email or name provided
  if (!user_id && email) {
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase()) as any;
    if (existingUser) user_id = existingUser.id;
  }
  if (!user_id && name) {
    const existingUser = db.prepare('SELECT id FROM users WHERE name = ?').get(name.trim()) as any;
    if (existingUser) user_id = existingUser.id;
  }

  if (!user_id) {
    return res.status(400).json({ error: 'User ID or valid Windervale registered email/name required' });
  }

  const existing = db.prepare('SELECT id, is_archived FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, user_id) as any;
  if (existing) {
    if (existing.is_archived) {
      // Re-activate previously archived member
      db.prepare(`
        UPDATE project_members SET
          is_archived = 0,
          status = 'active',
          role = COALESCE(?, role),
          project_role = COALESCE(?, project_role),
          responsibilities = COALESCE(?, responsibilities),
          contribution = COALESCE(?, contribution)
        WHERE id = ?
      `).run(role, project_role, responsibilities, contribution, existing.id);
      return res.json({ success: true, memberId: existing.id, reactivated: true });
    }
    return res.status(409).json({ error: 'User is already an active project member' });
  }

  const id = generateId('pm');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO project_members (
      id, project_id, user_id, role, project_role, responsibilities,
      contribution_area, contribution, ownership_percentage, distribution_percentage,
      notes, status, agreement_status, credit_title, is_archived, joined_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    projectId,
    user_id,
    role || 'member',
    project_role || 'Collaborator',
    responsibilities || '',
    contribution_area || 'Creative Contributor',
    contribution || contribution_area || '',
    ownership_percentage !== undefined ? parseFloat(ownership_percentage) : 0,
    distribution_percentage !== undefined ? parseFloat(distribution_percentage) : 0,
    notes || '',
    status || 'active',
    'unsigned',
    credit_title || project_role || 'Collaborator',
    now
  );

  const project = db.prepare('SELECT title FROM projects WHERE id = ?').get(projectId) as any;
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(user_id) as any;

  // Auto-seed credit entry in permanent credits registry (historical guarantee)
  const creditRole = (credit_title || project_role || 'COLLABORATOR').toUpperCase();
  const existingCredit = db.prepare('SELECT id FROM credits WHERE project_id = ? AND user_id = ?').get(projectId, user_id);
  if (!existingCredit && user) {
    db.prepare(`
      INSERT INTO credits (id, project_id, role_title, contributor_name, user_id, notes, display_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, (SELECT count(*) + 1 FROM credits WHERE project_id = ?), ?)
    `).run(
      generateId('crd'),
      projectId,
      creditRole,
      user.name,
      user_id,
      contribution || '',
      projectId,
      now
    );
  }

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
    VALUES (?, ?, 'project_invite', 'Project Invitation', ?, ?, 0, ?)
  `).run(
    generateId('notif'),
    user_id,
    `You have been added to "${project.title}" as ${project_role || role || 'collaborator'}.`,
    `/workspace/${projectId}`,
    now
  );

  logWorkspaceActivity(null, projectId, req.user!.id, req.user!.name, 'crew_joined', `${user ? user.name : 'Collaborator'} joined crew as ${project_role || 'collaborator'}`);

  return res.status(201).json({ success: true, memberId: id });
});

app.put('/api/projects/:projectId/members/:memberId', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { projectId, memberId } = req.params;
  const {
    role, project_role, responsibilities, contribution_area, contribution,
    ownership_percentage, distribution_percentage, notes, status, agreement_status, credit_title
  } = req.body;

  db.prepare(`
    UPDATE project_members SET
      role = COALESCE(?, role),
      project_role = COALESCE(?, project_role),
      responsibilities = COALESCE(?, responsibilities),
      contribution_area = COALESCE(?, contribution_area),
      contribution = COALESCE(?, contribution),
      ownership_percentage = COALESCE(?, ownership_percentage),
      distribution_percentage = COALESCE(?, distribution_percentage),
      notes = COALESCE(?, notes),
      status = COALESCE(?, status),
      agreement_status = COALESCE(?, agreement_status),
      credit_title = COALESCE(?, credit_title)
    WHERE id = ? AND project_id = ?
  `).run(
    role, project_role, responsibilities, contribution_area, contribution,
    ownership_percentage !== undefined ? parseFloat(ownership_percentage) : null,
    distribution_percentage !== undefined ? parseFloat(distribution_percentage) : null,
    notes, status, agreement_status, credit_title,
    memberId, projectId
  );

  const updated = db.prepare('SELECT * FROM project_members WHERE id = ?').get(memberId);
  return res.json({ member: updated });
});

app.delete('/api/projects/:projectId/members/:memberId', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const { projectId, memberId } = req.params;
  const member = db.prepare('SELECT * FROM project_members WHERE id = ? AND project_id = ?').get(memberId, projectId) as any;
  if (!member) return res.status(404).json({ error: 'Collaborator not found' });

  // Soft archive collaborator from active roster
  db.prepare(`
    UPDATE project_members SET
      is_archived = 1,
      status = 'archived'
    WHERE id = ? AND project_id = ?
  `).run(memberId, projectId);

  // NOTE: Historical credits in `credits` table remain permanently intact!
  logWorkspaceActivity(null, projectId, req.user!.id, req.user!.name, 'crew_archived', `Collaborator archived from active roster (historical credit retained)`);

  return res.json({ success: true, message: 'Collaborator archived. Historical credits remain permanently preserved.' });
});

// -------------------------------------------------------------
// WORKSPACE: THE CORE 12 TOOLS & STUDIO HOME
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/summary', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId;

  const urgentTasks = db.prepare(`
    SELECT * FROM workspace_tasks
    WHERE project_id = ? AND status != 'completed'
    ORDER BY priority = 'urgent' DESC, deadline ASC
    LIMIT 4
  `).all(projectId);

  const recentTasks = db.prepare(`
    SELECT 'Task updated: ' || title as text, updated_at as time
    FROM workspace_tasks WHERE project_id = ?
    ORDER BY updated_at DESC LIMIT 2
  `).all(projectId) as any[];

  const recentDecisions = db.prepare(`
    SELECT 'Decision recorded: ' || title as text, created_at as time
    FROM decisions WHERE project_id = ?
    ORDER BY created_at DESC LIMIT 2
  `).all(projectId) as any[];

  const recentMemory = db.prepare(`
    SELECT 'Memory logged: ' || title as text, created_at as time
    FROM project_memory WHERE project_id = ?
    ORDER BY created_at DESC LIMIT 2
  `).all(projectId) as any[];

  const recentMembers = db.prepare(`
    SELECT u.name || ' joined crew (' || pm.contribution_area || ')' as text, pm.joined_at as time
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ?
    ORDER BY pm.joined_at DESC LIMIT 2
  `).all(projectId) as any[];

  const allActivity = [...recentTasks, ...recentDecisions, ...recentMemory, ...recentMembers]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 6);

  const toolCounts = {
    build: (db.prepare('SELECT count(*) as c FROM workspace_tasks WHERE project_id = ?').get(projectId) as any).c,
    crew: (db.prepare('SELECT count(*) as c FROM project_members WHERE project_id = ?').get(projectId) as any).c,
    capture: (db.prepare('SELECT count(*) as c FROM captures WHERE project_id = ?').get(projectId) as any).c,
    studio: (db.prepare('SELECT count(*) as c FROM studio_assets WHERE project_id = ?').get(projectId) as any).c,
    milestones: (db.prepare('SELECT count(*) as c FROM milestones WHERE project_id = ?').get(projectId) as any).c,
    memory: (db.prepare('SELECT count(*) as c FROM project_memory WHERE project_id = ?').get(projectId) as any).c,
    decisions: (db.prepare('SELECT count(*) as c FROM decisions WHERE project_id = ?').get(projectId) as any).c,
    rights: (db.prepare('SELECT count(*) as c FROM rights WHERE project_id = ?').get(projectId) as any).c,
    agreement: (db.prepare('SELECT count(*) as c FROM agreements WHERE project_id = ?').get(projectId) as any).c,
    money: (db.prepare('SELECT count(*) as c FROM financial_transactions WHERE project_id = ?').get(projectId) as any).c,
    outcome: (db.prepare('SELECT count(*) as c FROM outcomes WHERE project_id = ?').get(projectId) as any).c,
    credits: (db.prepare('SELECT count(*) as c FROM credits WHERE project_id = ?').get(projectId) as any).c,
  };

  const funding = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM financial_transactions WHERE project_id = ? AND type = 'funding'").get(projectId) as any).s;
  const expenses = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM financial_transactions WHERE project_id = ? AND type = 'expense'").get(projectId) as any).s;
  const revenue = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM financial_transactions WHERE project_id = ? AND type = 'revenue'").get(projectId) as any).s;

  const upcomingMilestones = db.prepare(`
    SELECT * FROM milestones WHERE project_id = ? AND status != 'completed' ORDER BY due_date ASC LIMIT 3
  `).all(projectId);

  const upcomingDeadlines = db.prepare(`
    SELECT t.*, u.name as assignee_name FROM workspace_tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    WHERE t.project_id = ? AND t.status != 'completed' AND t.deadline IS NOT NULL AND t.deadline != ''
    ORDER BY t.deadline ASC LIMIT 3
  `).all(projectId);

  const totalTasks = (db.prepare('SELECT count(*) as c FROM workspace_tasks WHERE project_id = ?').get(projectId) as any).c;
  const completedTasks = (db.prepare("SELECT count(*) as c FROM workspace_tasks WHERE project_id = ? AND status = 'completed'").get(projectId) as any).c;
  const totalMilestones = (db.prepare('SELECT count(*) as c FROM milestones WHERE project_id = ?').get(projectId) as any).c;
  const completedMilestones = (db.prepare("SELECT count(*) as c FROM milestones WHERE project_id = ? AND status = 'completed'").get(projectId) as any).c;
  const totalItems = totalTasks + totalMilestones;
  const completedItems = completedTasks + completedMilestones;
  const progressPercentage = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  const announcements = db.prepare(`
    SELECT pa.*, u.name as author_name FROM project_announcements pa
    JOIN users u ON u.id = pa.user_id WHERE pa.project_id = ?
    ORDER BY pa.created_at DESC LIMIT 3
  `).all(projectId);

  const pendingAgreements = db.prepare(`
    SELECT id, title, status FROM agreements WHERE project_id = ? AND status != 'agreed'
  `).all(projectId);

  return res.json({
    urgentTasks,
    recentActivity: allActivity,
    toolCounts,
    financialOverview: {
      funding,
      expenses,
      revenue,
      remaining: funding - expenses
    },
    upcomingMilestones,
    upcomingDeadlines,
    progressPercentage,
    announcements,
    pendingAgreements
  });
});

// -------------------------------------------------------------
// WORKSPACE EXPANSION: PROJECT DUPLICATION & COMPREHENSIVE EXPORT
// -------------------------------------------------------------

app.post('/api/projects/:projectId/duplicate', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const orig = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId) as any;
  if (!orig) return res.status(404).json({ error: 'Original project not found' });

  const newId = 'proj_' + Math.random().toString(36).substr(2, 9);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO projects (
      id, title, project_type, status, description, cover_image, location,
      target_date, visibility, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId,
    `${orig.title} (Copy)`,
    orig.project_type,
    'idea',
    orig.description,
    orig.cover_image,
    orig.location,
    orig.target_date,
    orig.visibility,
    req.user!.id,
    now,
    now
  );

  db.prepare(`
    INSERT INTO project_members (id, project_id, user_id, role, contribution_area, joined_at)
    VALUES (?, ?, ?, 'owner', 'Project Lead', ?)
  `).run('pm_' + Math.random().toString(36).substr(2, 9), newId, req.user!.id, now);

  logActivity(newId, '00_PROJECT', `Project duplicated from "${orig.title}"`, 'Created as new working workspace copy', req.user!.id, req.user!.name);
  return res.json({ success: true, project: { id: newId, title: `${orig.title} (Copy)` } });
});

app.get('/api/projects/:projectId/export-summary', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const members = db.prepare(`SELECT pm.*, u.name, u.email FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = ?`).all(projectId);
  const tasks = db.prepare(`SELECT * FROM workspace_tasks WHERE project_id = ?`).all(projectId);
  const milestones = db.prepare(`SELECT * FROM milestones WHERE project_id = ?`).all(projectId);
  const rights = db.prepare(`SELECT * FROM rights WHERE project_id = ?`).all(projectId);
  const agreements = db.prepare(`SELECT * FROM agreements WHERE project_id = ?`).all(projectId);
  const finances = db.prepare(`SELECT * FROM financial_transactions WHERE project_id = ?`).all(projectId);
  const distribution = db.prepare(`SELECT * FROM distribution_records WHERE project_id = ?`).all(projectId);
  const credits = db.prepare(`SELECT * FROM credits WHERE project_id = ? ORDER BY display_order ASC`).all(projectId);
  const outcomes = db.prepare(`SELECT * FROM outcomes WHERE project_id = ?`).all(projectId);
  const memory = db.prepare(`SELECT * FROM project_memory WHERE project_id = ?`).all(projectId);

  return res.json({
    project,
    exported_at: new Date().toISOString(),
    members,
    tasks,
    milestones,
    rights,
    agreements,
    finances,
    distribution,
    credits,
    outcomes,
    memory
  });
});

app.get('/api/projects/:projectId/announcements', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const items = db.prepare(`
    SELECT pa.*, u.name as author_name
    FROM project_announcements pa
    JOIN users u ON u.id = pa.user_id
    WHERE pa.project_id = ?
    ORDER BY pa.created_at DESC
  `).all(req.params.projectId);
  return res.json({ announcements: items });
});

app.post('/api/projects/:projectId/announcements', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, content, priority } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });
  const id = 'ann_' + Math.random().toString(36).substr(2, 9);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO project_announcements (id, project_id, user_id, title, content, priority, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.params.projectId, req.user!.id, title, content, priority || 'normal', now);

  logActivity(req.params.projectId, '00_PROJECT', `Announcement: "${title}"`, content.slice(0, 80), req.user!.id, req.user!.name);
  return res.json({ success: true, id });
});

app.delete('/api/projects/:projectId/announcements/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM project_announcements WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.get('/api/projects/:projectId/invitations', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const invites = db.prepare(`
    SELECT pi.*, u.name as inviter_name
    FROM project_invitations pi
    JOIN users u ON u.id = pi.invited_by
    WHERE pi.project_id = ? AND pi.status = 'pending'
    ORDER BY pi.created_at DESC
  `).all(req.params.projectId);
  return res.json({ invitations: invites });
});

app.post('/api/projects/:projectId/invitations/email', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { email, role, projectRole, contributionArea } = req.body;
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Valid email is required' });

  const id = 'inv_' + Math.random().toString(36).substr(2, 9);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO project_invitations (id, project_id, email, role, project_role, contribution_area, status, invited_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, req.params.projectId, email.toLowerCase().trim(), role || 'member', projectRole || 'Creative Collaborator', contributionArea || '', req.user!.id, now);

  logActivity(req.params.projectId, '01_CREW', `Invitation sent to ${email}`, `Invited as ${projectRole || role}`, req.user!.id, req.user!.name);
  return res.json({ success: true, id });
});

app.delete('/api/projects/:projectId/invitations/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare(`UPDATE project_invitations SET status = 'revoked' WHERE id = ? AND project_id = ?`).run(req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.post('/api/projects/:projectId/transfer-ownership', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const { newOwnerUserId } = req.body;
  if (!newOwnerUserId) return res.status(400).json({ error: 'New owner user ID required' });

  db.prepare(`UPDATE project_members SET role = 'admin' WHERE project_id = ? AND user_id = ?`).run(req.params.projectId, req.user!.id);
  db.prepare(`UPDATE project_members SET role = 'owner' WHERE project_id = ? AND user_id = ?`).run(req.params.projectId, newOwnerUserId);
  db.prepare(`UPDATE projects SET created_by = ?, updated_at = ? WHERE id = ?`).run(newOwnerUserId, new Date().toISOString(), req.params.projectId);

  logActivity(req.params.projectId, '01_CREW', 'Project ownership transferred', 'New Lead assigned', req.user!.id, req.user!.name);
  return res.json({ success: true });
});

app.get('/api/projects/:projectId/deliverables', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const items = db.prepare('SELECT * FROM production_deliverables WHERE project_id = ? ORDER BY created_at DESC').all(req.params.projectId);
  return res.json({ deliverables: items });
});

app.post('/api/projects/:projectId/deliverables', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, stage, status, responsible_person, file_url, notes } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });
  const id = 'del_' + Math.random().toString(36).substr(2, 9);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO production_deliverables (id, project_id, title, stage, status, responsible_person, file_url, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.params.projectId, title, stage || 'production', status || 'pending', responsible_person || '', file_url || '', notes || '', now, now);
  return res.json({ success: true, id });
});

app.put('/api/projects/:projectId/deliverables/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, stage, status, responsible_person, file_url, notes } = req.body;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE production_deliverables SET
      title = COALESCE(?, title),
      stage = COALESCE(?, stage),
      status = COALESCE(?, status),
      responsible_person = COALESCE(?, responsible_person),
      file_url = COALESCE(?, file_url),
      notes = COALESCE(?, notes),
      updated_at = ?
    WHERE id = ? AND project_id = ?
  `).run(title, stage, status, responsible_person, file_url, notes, now, req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.delete('/api/projects/:projectId/deliverables/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM production_deliverables WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.get('/api/projects/:projectId/submissions', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const items = db.prepare('SELECT * FROM distribution_submissions WHERE project_id = ? ORDER BY deadline ASC').all(req.params.projectId);
  return res.json({ submissions: items });
});

app.post('/api/projects/:projectId/submissions', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { name, submission_type, deadline, notification_date, fee, currency, status, platform_url, notes } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const id = 'sub_' + Math.random().toString(36).substr(2, 9);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO distribution_submissions (id, project_id, name, submission_type, deadline, notification_date, fee, currency, status, platform_url, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.params.projectId, name, submission_type || 'festival', deadline || null, notification_date || null, fee ? Number(fee) : 0, currency || 'INR', status || 'planned', platform_url || '', notes || '', now, now);
  return res.json({ success: true, id });
});

app.put('/api/projects/:projectId/submissions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { name, submission_type, deadline, notification_date, fee, currency, status, platform_url, notes } = req.body;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE distribution_submissions SET
      name = COALESCE(?, name),
      submission_type = COALESCE(?, submission_type),
      deadline = COALESCE(?, deadline),
      notification_date = COALESCE(?, notification_date),
      fee = COALESCE(?, fee),
      currency = COALESCE(?, currency),
      status = COALESCE(?, status),
      platform_url = COALESCE(?, platform_url),
      notes = COALESCE(?, notes),
      updated_at = ?
    WHERE id = ? AND project_id = ?
  `).run(name, submission_type, deadline, notification_date, fee, currency, status, platform_url, notes, now, req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.delete('/api/projects/:projectId/submissions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM distribution_submissions WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true });
});

app.get('/api/projects/:projectId/evaluations', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const item = db.prepare('SELECT * FROM project_evaluations WHERE project_id = ? ORDER BY created_at DESC LIMIT 1').get(req.params.projectId);
  return res.json({ evaluation: item || null });
});

app.post('/api/projects/:projectId/evaluations', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { objectives_achieved, key_challenges, lessons_learned, unresolved_items, overall_rating } = req.body;
  const existing = db.prepare('SELECT id FROM project_evaluations WHERE project_id = ?').get(req.params.projectId) as any;
  const now = new Date().toISOString();

  if (existing) {
    db.prepare(`
      UPDATE project_evaluations SET
        objectives_achieved = ?,
        key_challenges = ?,
        lessons_learned = ?,
        unresolved_items = ?,
        overall_rating = ?,
        recorded_by = ?
      WHERE id = ?
    `).run(objectives_achieved, key_challenges, lessons_learned, unresolved_items, overall_rating, req.user!.id, existing.id);
  } else {
    const id = 'eval_' + Math.random().toString(36).substr(2, 9);
    db.prepare(`
      INSERT INTO project_evaluations (id, project_id, objectives_achieved, key_challenges, lessons_learned, unresolved_items, overall_rating, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.params.projectId, objectives_achieved, key_challenges, lessons_learned, unresolved_items, overall_rating, req.user!.id, now);
  }

  logActivity(req.params.projectId, '11_OUTCOME', 'Project post-mortem reflection saved', 'Lessons learned documented', req.user!.id, req.user!.name);
  return res.json({ success: true });
});

// -------------------------------------------------------------
// MODULE 04: BUILD (Pipeline, Tasks & Execution)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/tasks', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const tasks = db.prepare(`
    SELECT t.*, u.name as assignee_name, m.title as milestone_title
    FROM workspace_tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    LEFT JOIN milestones m ON m.id = t.milestone_id
    WHERE t.project_id = ? AND (t.is_archived = 0 OR t.is_archived IS NULL)
    ORDER BY t.created_at DESC
  `).all(req.params.projectId);
  return res.json({ tasks });
});

app.post('/api/projects/:projectId/workspace/tasks', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, description, status, priority, assignee_id, milestone_id, category, deadline, notes } = req.body;
  if (!title) return res.status(400).json({ error: 'Task title is required' });

  const id = generateId('t');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO workspace_tasks (
      id, project_id, title, description, status, priority,
      assignee_id, milestone_id, category, deadline, notes, is_archived, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id, req.params.projectId, title.trim(), description || '',
    status || 'todo', priority || 'normal',
    assignee_id || null, milestone_id || null, category || 'Production',
    deadline || null, notes || '', now, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'task_created', `Task created: "${title.trim()}"`);

  const created = db.prepare(`
    SELECT t.*, u.name as assignee_name, m.title as milestone_title
    FROM workspace_tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    LEFT JOIN milestones m ON m.id = t.milestone_id
    WHERE t.id = ?
  `).get(id);

  return res.status(201).json({ task: created });
});

app.put('/api/projects/:projectId/workspace/tasks/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, description, status, priority, assignee_id, milestone_id, category, deadline, notes } = req.body;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE workspace_tasks SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      status = COALESCE(?, status),
      priority = COALESCE(?, priority),
      assignee_id = COALESCE(?, assignee_id),
      milestone_id = COALESCE(?, milestone_id),
      category = COALESCE(?, category),
      deadline = COALESCE(?, deadline),
      notes = COALESCE(?, notes),
      updated_at = ?
    WHERE id = ? AND project_id = ?
  `).run(
    title, description, status, priority,
    assignee_id, milestone_id, category,
    deadline, notes, now, req.params.id, req.params.projectId
  );

  const updated = db.prepare(`
    SELECT t.*, u.name as assignee_name, m.title as milestone_title
    FROM workspace_tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    LEFT JOIN milestones m ON m.id = t.milestone_id
    WHERE t.id = ?
  `).get(req.params.id);

  return res.json({ task: updated });
});

app.delete('/api/projects/:projectId/workspace/tasks/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE workspace_tasks SET is_archived = 1, updated_at = ? WHERE id = ? AND project_id = ?').run(
    new Date().toISOString(), req.params.id, req.params.projectId
  );
  return res.json({ success: true, message: 'Task archived' });
});

// -------------------------------------------------------------
// MODULE 05: CAPTURE (Fragments, Notes, Voice & References)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/captures', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const captures = db.prepare(`
    SELECT c.*, u.name as author_name
    FROM captures c
    JOIN users u ON u.id = c.created_by
    WHERE c.project_id = ? AND (c.is_archived = 0 OR c.is_archived IS NULL)
    ORDER BY c.is_pinned DESC, c.created_at DESC
  `).all(req.params.projectId) as any[];

  return res.json({
    captures: captures.map(c => ({
      ...c,
      tags: safeParseJson(c.tags, []),
      attachments: safeParseJson(c.attachments, []),
      references_list: safeParseJson(c.references_list, [])
    }))
  });
});

app.post('/api/projects/:projectId/workspace/captures', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, content, capture_type, tags, attachments, references_list, is_pinned } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required for capture' });

  const id = generateId('cap');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO captures (
      id, project_id, title, content, capture_type, tags,
      attachments, references_list, is_pinned, is_archived, last_edited_at, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    id, req.params.projectId, title || 'Fragment', content,
    capture_type || 'note', JSON.stringify(tags || []),
    JSON.stringify(attachments || []), JSON.stringify(references_list || []),
    is_pinned ? 1 : 0, now, req.user!.id, now
  );

  const created = db.prepare('SELECT * FROM captures WHERE id = ?').get(id) as any;
  return res.status(201).json({
    capture: {
      ...created,
      tags: safeParseJson(created.tags, []),
      attachments: safeParseJson(created.attachments, []),
      references_list: safeParseJson(created.references_list, [])
    }
  });
});

app.put('/api/projects/:projectId/workspace/captures/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, content, capture_type, tags, attachments, references_list, is_pinned } = req.body;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE captures SET
      title = COALESCE(?, title),
      content = COALESCE(?, content),
      capture_type = COALESCE(?, capture_type),
      tags = COALESCE(?, tags),
      attachments = COALESCE(?, attachments),
      references_list = COALESCE(?, references_list),
      is_pinned = COALESCE(?, is_pinned),
      last_edited_at = ?
    WHERE id = ? AND project_id = ?
  `).run(
    title, content, capture_type,
    tags ? JSON.stringify(tags) : null,
    attachments ? JSON.stringify(attachments) : null,
    references_list ? JSON.stringify(references_list) : null,
    is_pinned !== undefined ? (is_pinned ? 1 : 0) : null,
    now,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM captures WHERE id = ?').get(req.params.id) as any;
  if (!updated) return res.status(404).json({ error: 'Capture record not found' });

  return res.json({
    capture: {
      ...updated,
      tags: safeParseJson(updated.tags, []),
      attachments: safeParseJson(updated.attachments, []),
      references_list: safeParseJson(updated.references_list, [])
    },
    last_edited_at: now
  });
});

app.delete('/api/projects/:projectId/workspace/captures/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE captures SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Capture archived' });
});

// -------------------------------------------------------------
// MODULE 06: STUDIO (Assets, Scripts & Media)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/studio', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const assets = db.prepare(`
    SELECT s.*, u.name as uploader_name
    FROM studio_assets s
    JOIN users u ON u.id = s.uploaded_by
    WHERE s.project_id = ? AND (s.is_archived = 0 OR s.is_archived IS NULL)
    ORDER BY s.created_at DESC
  `).all(req.params.projectId) as any[];

  return res.json({
    assets: assets.map(a => ({
      ...a,
      tags: safeParseJson(a.tags, [])
    }))
  });
});

app.post('/api/projects/:projectId/workspace/studio', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { name, asset_type, file_url, file_size, tags, version, notes } = req.body;
  if (!name || !file_url) return res.status(400).json({ error: 'Asset name and file URL are required' });

  const id = generateId('sa');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO studio_assets (
      id, project_id, name, asset_type, file_url, file_size, tags, version, notes, is_archived, uploaded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id, req.params.projectId, name.trim(), asset_type || 'document',
    file_url, file_size || '1.0 MB', JSON.stringify(tags || []),
    version || 'v1.0', notes || '', req.user!.id, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'asset_uploaded', `Studio asset deposited: "${name.trim()}" (${version || 'v1.0'})`);

  const created = db.prepare('SELECT * FROM studio_assets WHERE id = ?').get(id) as any;
  return res.status(201).json({
    asset: {
      ...created,
      tags: safeParseJson(created.tags, [])
    }
  });
});

app.put('/api/projects/:projectId/workspace/studio/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { name, asset_type, file_url, file_size, tags, version, notes } = req.body;
  db.prepare(`
    UPDATE studio_assets SET
      name = COALESCE(?, name),
      asset_type = COALESCE(?, asset_type),
      file_url = COALESCE(?, file_url),
      file_size = COALESCE(?, file_size),
      tags = COALESCE(?, tags),
      version = COALESCE(?, version),
      notes = COALESCE(?, notes)
    WHERE id = ? AND project_id = ?
  `).run(
    name, asset_type, file_url, file_size,
    tags ? JSON.stringify(tags) : null,
    version, notes, req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM studio_assets WHERE id = ?').get(req.params.id) as any;
  return res.json({
    asset: {
      ...updated,
      tags: safeParseJson(updated.tags, [])
    }
  });
});

app.delete('/api/projects/:projectId/workspace/studio/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE studio_assets SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Asset archived' });
});

// -------------------------------------------------------------
// MODULE 06: STUDIO DAW & CREATIVE SUITE INTEGRATIONS
// (Ableton, Logic Pro, FL Studio, Pro Tools, DaVinci Resolve, Premiere, etc.)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/studio/daw-sessions', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const sessions = db.prepare(`
    SELECT s.*, u.name as creator_name
    FROM studio_daw_sessions s
    JOIN users u ON u.id = s.created_by
    WHERE s.project_id = ?
    ORDER BY s.updated_at DESC
  `).all(req.params.projectId) as any[];

  return res.json({
    sessions: sessions.map(s => ({
      ...s,
      plugins_used: safeParseJson(s.plugins_used, []),
      stems_manifest: safeParseJson(s.stems_manifest, [])
    }))
  });
});

app.post('/api/projects/:projectId/workspace/studio/daw-sessions', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, software, project_file_name, session_version, storage_type,
    storage_url, local_path, cloud_provider, bpm, key_signature,
    sample_rate, bit_depth, time_signature, video_resolution, frame_rate,
    color_space, plugins_used, stems_manifest, checksum_sha256,
    backup_status, rights_asset_id, lead_creative_id, notes
  } = req.body;

  if (!title || !software) {
    return res.status(400).json({ error: 'Session title and software are required' });
  }

  const id = generateId('daw');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO studio_daw_sessions (
      id, project_id, title, software, project_file_name, session_version,
      storage_type, storage_url, local_path, cloud_provider, bpm, key_signature,
      sample_rate, bit_depth, time_signature, video_resolution, frame_rate,
      color_space, plugins_used, stems_manifest, checksum_sha256, backup_status,
      rights_asset_id, lead_creative_id, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, req.params.projectId, title.trim(), software, project_file_name || null,
    session_version || 'v1.0', storage_type || 'upload', storage_url || null,
    local_path || null, cloud_provider || null, bpm ? Number(bpm) : null,
    key_signature || null, sample_rate || null, bit_depth || null,
    time_signature || null, video_resolution || null, frame_rate || null,
    color_space || null, JSON.stringify(plugins_used || []),
    JSON.stringify(stems_manifest || []), checksum_sha256 || null,
    backup_status || 'verified', rights_asset_id || null,
    lead_creative_id || null, notes || '', req.user!.id, now, now
  );

  logWorkspaceActivity(
    null, req.params.projectId, req.user!.id, req.user!.name,
    'daw_session_connected',
    `Connected ${software.toUpperCase()} project: "${title.trim()}" (${session_version || 'v1.0'})`
  );

  const created = db.prepare(`
    SELECT s.*, u.name as creator_name
    FROM studio_daw_sessions s
    JOIN users u ON u.id = s.created_by
    WHERE s.id = ?
  `).get(id) as any;

  return res.status(201).json({
    session: {
      ...created,
      plugins_used: safeParseJson(created.plugins_used, []),
      stems_manifest: safeParseJson(created.stems_manifest, [])
    }
  });
});

app.put('/api/projects/:projectId/workspace/studio/daw-sessions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, software, project_file_name, session_version, storage_type,
    storage_url, local_path, cloud_provider, bpm, key_signature,
    sample_rate, bit_depth, time_signature, video_resolution, frame_rate,
    color_space, plugins_used, stems_manifest, checksum_sha256,
    backup_status, rights_asset_id, lead_creative_id, notes
  } = req.body;

  const existing = db.prepare('SELECT * FROM studio_daw_sessions WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'DAW session not found' });
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE studio_daw_sessions SET
      title = COALESCE(?, title),
      software = COALESCE(?, software),
      project_file_name = COALESCE(?, project_file_name),
      session_version = COALESCE(?, session_version),
      storage_type = COALESCE(?, storage_type),
      storage_url = COALESCE(?, storage_url),
      local_path = COALESCE(?, local_path),
      cloud_provider = COALESCE(?, cloud_provider),
      bpm = COALESCE(?, bpm),
      key_signature = COALESCE(?, key_signature),
      sample_rate = COALESCE(?, sample_rate),
      bit_depth = COALESCE(?, bit_depth),
      time_signature = COALESCE(?, time_signature),
      video_resolution = COALESCE(?, video_resolution),
      frame_rate = COALESCE(?, frame_rate),
      color_space = COALESCE(?, color_space),
      plugins_used = COALESCE(?, plugins_used),
      stems_manifest = COALESCE(?, stems_manifest),
      checksum_sha256 = COALESCE(?, checksum_sha256),
      backup_status = COALESCE(?, backup_status),
      rights_asset_id = COALESCE(?, rights_asset_id),
      lead_creative_id = COALESCE(?, lead_creative_id),
      notes = COALESCE(?, notes),
      updated_at = ?
    WHERE id = ? AND project_id = ?
  `).run(
    title !== undefined ? title : null,
    software !== undefined ? software : null,
    project_file_name !== undefined ? project_file_name : null,
    session_version !== undefined ? session_version : null,
    storage_type !== undefined ? storage_type : null,
    storage_url !== undefined ? storage_url : null,
    local_path !== undefined ? local_path : null,
    cloud_provider !== undefined ? cloud_provider : null,
    bpm !== undefined ? (bpm ? Number(bpm) : null) : null,
    key_signature !== undefined ? key_signature : null,
    sample_rate !== undefined ? sample_rate : null,
    bit_depth !== undefined ? bit_depth : null,
    time_signature !== undefined ? time_signature : null,
    video_resolution !== undefined ? video_resolution : null,
    frame_rate !== undefined ? frame_rate : null,
    color_space !== undefined ? color_space : null,
    plugins_used !== undefined ? JSON.stringify(plugins_used) : null,
    stems_manifest !== undefined ? JSON.stringify(stems_manifest) : null,
    checksum_sha256 !== undefined ? checksum_sha256 : null,
    backup_status !== undefined ? backup_status : null,
    rights_asset_id !== undefined ? rights_asset_id : null,
    lead_creative_id !== undefined ? lead_creative_id : null,
    notes !== undefined ? notes : null,
    now,
    req.params.id,
    req.params.projectId
  );

  const updated = db.prepare(`
    SELECT s.*, u.name as creator_name
    FROM studio_daw_sessions s
    JOIN users u ON u.id = s.created_by
    WHERE s.id = ?
  `).get(req.params.id) as any;

  return res.json({
    session: {
      ...updated,
      plugins_used: safeParseJson(updated.plugins_used, []),
      stems_manifest: safeParseJson(updated.stems_manifest, [])
    }
  });
});

app.delete('/api/projects/:projectId/workspace/studio/daw-sessions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const existing = db.prepare('SELECT id, title, software FROM studio_daw_sessions WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'DAW session not found' });
  }

  db.prepare('DELETE FROM studio_daw_sessions WHERE id = ?').run(req.params.id);
  return res.json({ success: true, message: 'DAW session unlinked' });
});

// -------------------------------------------------------------
// MODULE 07: MILESTONES (Timeline & Deliverable Stages)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/milestones', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const milestones = db.prepare(`
    SELECT m.*,
           (SELECT count(*) FROM workspace_tasks WHERE milestone_id = m.id AND (is_archived = 0 OR is_archived IS NULL)) as linked_tasks_count,
           (SELECT count(*) FROM workspace_tasks WHERE milestone_id = m.id AND status = 'completed' AND (is_archived = 0 OR is_archived IS NULL)) as completed_tasks_count
    FROM milestones m
    WHERE m.project_id = ? AND (m.is_archived = 0 OR m.is_archived IS NULL)
    ORDER BY m.due_date ASC
  `).all(req.params.projectId);

  return res.json({ milestones });
});

app.post('/api/projects/:projectId/workspace/milestones', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, due_date, status, progress, deliverables, deliverable, assigned_to, notes } = req.body;
  if (!title || !due_date) return res.status(400).json({ error: 'Title and target due date required' });

  const id = generateId('ms');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO milestones (
      id, project_id, title, due_date, status, progress, deliverables, deliverable, assigned_to, notes, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, title.trim(), due_date,
    status || 'upcoming', progress || 0,
    deliverables || deliverable || '', deliverable || deliverables || '',
    assigned_to || '', notes || '', now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'milestone_created', `Milestone scheduled: "${title.trim()}" (Target: ${due_date})`);

  const created = db.prepare('SELECT * FROM milestones WHERE id = ?').get(id);
  return res.status(201).json({ milestone: created });
});

app.put('/api/projects/:projectId/workspace/milestones/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, due_date, status, progress, deliverables, deliverable, assigned_to, notes } = req.body;
  db.prepare(`
    UPDATE milestones SET
      title = COALESCE(?, title),
      due_date = COALESCE(?, due_date),
      status = COALESCE(?, status),
      progress = COALESCE(?, progress),
      deliverables = COALESCE(?, deliverables),
      deliverable = COALESCE(?, deliverable),
      assigned_to = COALESCE(?, assigned_to),
      notes = COALESCE(?, notes)
    WHERE id = ? AND project_id = ?
  `).run(
    title, due_date, status, progress,
    deliverables, deliverable, assigned_to, notes,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM milestones WHERE id = ?').get(req.params.id);
  return res.json({ milestone: updated });
});

app.delete('/api/projects/:projectId/workspace/milestones/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE milestones SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Milestone archived' });
});

// -------------------------------------------------------------
// MODULE 12: MEMORY (Archive & Project History)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/memory', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const memories = db.prepare(`
    SELECT m.*, u.name as recorder_name
    FROM project_memory m
    JOIN users u ON u.id = m.recorded_by
    WHERE m.project_id = ? AND (m.is_archived = 0 OR m.is_archived IS NULL)
    ORDER BY m.event_date DESC, m.created_at DESC
  `).all(req.params.projectId);
  return res.json({ memories });
});

app.post('/api/projects/:projectId/workspace/memory', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, event_date, event_type, summary, full_context, source_module } = req.body;
  if (!title || !summary) return res.status(400).json({ error: 'Memory title and summary are required' });

  const id = generateId('mem');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO project_memory (
      id, project_id, title, event_date, event_type, summary, full_context, source_module, is_archived, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id, req.params.projectId, title.trim(), event_date || now.split('T')[0],
    event_type || 'milestone', summary, full_context || '',
    source_module || 'memory', req.user!.id, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'memory_logged', `Memory inscribed: "${title.trim()}"`);

  const created = db.prepare('SELECT * FROM project_memory WHERE id = ?').get(id);
  return res.status(201).json({ memory: created });
});

app.put('/api/projects/:projectId/workspace/memory/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, event_date, event_type, summary, full_context, source_module } = req.body;
  db.prepare(`
    UPDATE project_memory SET
      title = COALESCE(?, title),
      event_date = COALESCE(?, event_date),
      event_type = COALESCE(?, event_type),
      summary = COALESCE(?, summary),
      full_context = COALESCE(?, full_context),
      source_module = COALESCE(?, source_module)
    WHERE id = ? AND project_id = ?
  `).run(title, event_date, event_type, summary, full_context, source_module, req.params.id, req.params.projectId);

  const updated = db.prepare('SELECT * FROM project_memory WHERE id = ?').get(req.params.id);
  return res.json({ memory: updated });
});

app.delete('/api/projects/:projectId/workspace/memory/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE project_memory SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Memory archived' });
});

// DECISIONS (Integrated Decision History)
app.get('/api/projects/:projectId/workspace/decisions', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const decisions = db.prepare(`
    SELECT * FROM decisions WHERE project_id = ? ORDER BY decision_date DESC, created_at DESC
  `).all(req.params.projectId);
  return res.json({ decisions });
});

app.post('/api/projects/:projectId/workspace/decisions', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, decision_date, why_context, details, made_by, category } = req.body;
  if (!title || !why_context) return res.status(400).json({ error: 'Title and "Why" rationale required' });

  const id = generateId('dec');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO decisions (id, project_id, title, decision_date, why_context, details, made_by, category, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.params.projectId, title, decision_date || now.split('T')[0], why_context, details || '', made_by || req.user!.name, category || 'Creative Direction', now);

  const created = db.prepare('SELECT * FROM decisions WHERE id = ?').get(id);
  return res.status(201).json({ decision: created });
});

app.delete('/api/projects/:projectId/workspace/decisions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM decisions WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true });
});

// -------------------------------------------------------------
// MODULE 02: RIGHTS (Ownership, Licensing & Revenue Allocations)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/rights', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const rows = db.prepare(`
    SELECT * FROM rights
    WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)
    ORDER BY ownership_percentage DESC
  `).all(req.params.projectId) as any[];

  const rights = rows.map(r => ({
    ...r,
    permissions: safeParseJson(r.permissions, ['reproduce', 'distribute']),
    revenue_splits: safeParseJson(r.revenue_splits, { streaming: r.ownership_percentage, sync: r.ownership_percentage, licensing: r.ownership_percentage })
  }));

  const totalPercentage = rights.reduce((acc: number, r: any) => acc + (r.ownership_percentage || 0), 0);
  const totalRevenueShare = rights.reduce((acc: number, r: any) => acc + (r.revenue_share_percentage || r.ownership_percentage || 0), 0);
  const unallocatedPercentage = Math.max(0, 100 - totalPercentage);

  return res.json({
    rights,
    totalPercentage,
    totalRevenueShare,
    unallocatedPercentage,
    isComplete: Math.abs(totalPercentage - 100) < 0.01,
    hasOverflow: totalPercentage > 100.01,
    disclaimer: 'Windervale Rights is an autonomous internal record-keeping tool to establish creative consensus among collaborators. It does not constitute formal legal counsel.'
  });
});

app.post('/api/projects/:projectId/workspace/rights', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const {
    contributor_name, user_id, role, ownership_percentage,
    work_title, contribution_type, creator, rights_holder,
    license_type, license_duration, territory, exclusivity, usage_rights,
    revenue_share_percentage, effective_date, expiration_date,
    asset_name, asset_type, permissions, duration,
    restrictions, approval_requirements, revenue_splits,
    rights_details, notes, status
  } = req.body;

  if (!contributor_name || !role || ownership_percentage === undefined) {
    return res.status(400).json({ error: 'Contributor name, role, and percentage required' });
  }

  const newPct = parseFloat(ownership_percentage);
  const currentTotal = (db.prepare(`
    SELECT COALESCE(SUM(ownership_percentage), 0) as total FROM rights
    WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)
  `).get(req.params.projectId) as any)?.total || 0;

  if (currentTotal + newPct > 100.01) {
    return res.status(400).json({
      error: `Allocation exceeds 100%: current total is ${currentTotal}%, adding ${newPct}% would reach ${(currentTotal + newPct).toFixed(1)}%`
    });
  }

  const id = generateId('r');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO rights (
      id, project_id, contributor_name, user_id, role, ownership_percentage,
      work_title, contribution_type, creator, rights_holder, license_type, license_duration,
      territory, exclusivity, usage_rights, revenue_share_percentage, effective_date, expiration_date,
      asset_name, asset_type, permissions, duration, restrictions, approval_requirements, revenue_splits,
      rights_details, notes, status, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, contributor_name, user_id || null, role, newPct,
    work_title || asset_name || 'Project IP',
    contribution_type || 'Original Creation',
    creator || contributor_name,
    rights_holder || contributor_name,
    license_type || 'Project Exclusive',
    license_duration || duration || 'Perpetual',
    territory || 'Worldwide',
    exclusivity || 'exclusive',
    usage_rights || 'reproduce, distribute, adapt, monetize',
    revenue_share_percentage !== undefined ? parseFloat(revenue_share_percentage) : newPct,
    effective_date || now.split('T')[0],
    expiration_date || null,
    asset_name || work_title || 'Project IP',
    asset_type || 'Creative Asset',
    JSON.stringify(permissions || ['reproduce', 'distribute']),
    duration || license_duration || 'Perpetual',
    restrictions || '',
    approval_requirements || '',
    JSON.stringify(revenue_splits || { streaming: newPct, sync: newPct, licensing: newPct }),
    rights_details || '', notes || '', status || 'active', now
  );

  // Log to rights_history
  db.prepare(`
    INSERT INTO rights_history (id, right_id, project_id, version, changes_summary, changed_by, timestamp)
    VALUES (?, ?, ?, 1, ?, ?, ?)
  `).run(
    generateId('rh'), id, req.params.projectId,
    `Initial grant: ${newPct}% ownership allocated to ${contributor_name} (${role})`,
    req.user!.name, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'rights_allocated', `${newPct}% ownership granted to ${contributor_name}`);

  const created = db.prepare('SELECT * FROM rights WHERE id = ?').get(id) as any;
  return res.status(201).json({
    right: {
      ...created,
      permissions: safeParseJson(created.permissions, []),
      revenue_splits: safeParseJson(created.revenue_splits, {})
    }
  });
});

app.put('/api/projects/:projectId/workspace/rights/:id', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const {
    contributor_name, role, ownership_percentage,
    work_title, contribution_type, creator, rights_holder,
    license_type, license_duration, territory, exclusivity, usage_rights,
    revenue_share_percentage, effective_date, expiration_date,
    asset_name, asset_type, permissions, duration,
    restrictions, approval_requirements, revenue_splits,
    rights_details, notes, status
  } = req.body;

  const currentRight = db.prepare('SELECT * FROM rights WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!currentRight) return res.status(404).json({ error: 'Rights allocation not found' });

  if (ownership_percentage !== undefined) {
    const newPct = parseFloat(ownership_percentage);
    const otherTotal = (db.prepare(`
      SELECT COALESCE(SUM(ownership_percentage), 0) as total FROM rights
      WHERE project_id = ? AND id != ? AND (is_archived = 0 OR is_archived IS NULL)
    `).get(req.params.projectId, req.params.id) as any)?.total || 0;

    if (otherTotal + newPct > 100.01) {
      return res.status(400).json({
        error: `Allocation exceeds 100%: other allocations sum to ${otherTotal}%, adding ${newPct}% would reach ${(otherTotal + newPct).toFixed(1)}%`
      });
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE rights SET
      contributor_name = COALESCE(?, contributor_name),
      role = COALESCE(?, role),
      ownership_percentage = COALESCE(?, ownership_percentage),
      work_title = COALESCE(?, work_title),
      contribution_type = COALESCE(?, contribution_type),
      creator = COALESCE(?, creator),
      rights_holder = COALESCE(?, rights_holder),
      license_type = COALESCE(?, license_type),
      license_duration = COALESCE(?, license_duration),
      territory = COALESCE(?, territory),
      exclusivity = COALESCE(?, exclusivity),
      usage_rights = COALESCE(?, usage_rights),
      revenue_share_percentage = COALESCE(?, revenue_share_percentage),
      effective_date = COALESCE(?, effective_date),
      expiration_date = COALESCE(?, expiration_date),
      asset_name = COALESCE(?, asset_name),
      asset_type = COALESCE(?, asset_type),
      permissions = COALESCE(?, permissions),
      duration = COALESCE(?, duration),
      restrictions = COALESCE(?, restrictions),
      approval_requirements = COALESCE(?, approval_requirements),
      revenue_splits = COALESCE(?, revenue_splits),
      rights_details = COALESCE(?, rights_details),
      notes = COALESCE(?, notes),
      status = COALESCE(?, status)
    WHERE id = ? AND project_id = ?
  `).run(
    contributor_name, role, ownership_percentage !== undefined ? parseFloat(ownership_percentage) : null,
    work_title, contribution_type, creator, rights_holder,
    license_type, license_duration, territory, exclusivity, usage_rights,
    revenue_share_percentage !== undefined ? parseFloat(revenue_share_percentage) : null,
    effective_date, expiration_date,
    asset_name, asset_type, permissions ? JSON.stringify(permissions) : null,
    duration, restrictions, approval_requirements,
    revenue_splits ? JSON.stringify(revenue_splits) : null,
    rights_details, notes, status,
    req.params.id, req.params.projectId
  );

  // Record history
  const latestVersion = (db.prepare('SELECT count(*) as c FROM rights_history WHERE right_id = ?').get(req.params.id) as any)?.c || 1;
  db.prepare(`
    INSERT INTO rights_history (id, right_id, project_id, version, changes_summary, changed_by, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('rh'), req.params.id, req.params.projectId,
    latestVersion + 1,
    `Updated rights: ${contributor_name || currentRight.contributor_name} (${ownership_percentage ?? currentRight.ownership_percentage}%)`,
    req.user!.name, now
  );

  const updated = db.prepare('SELECT * FROM rights WHERE id = ?').get(req.params.id) as any;
  return res.json({
    right: {
      ...updated,
      permissions: safeParseJson(updated.permissions, []),
      revenue_splits: safeParseJson(updated.revenue_splits, {})
    }
  });
});

app.get('/api/projects/:projectId/workspace/rights/history', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const history = db.prepare(`
    SELECT rh.*, r.contributor_name, r.role
    FROM rights_history rh
    LEFT JOIN rights r ON r.id = rh.right_id
    WHERE rh.project_id = ?
    ORDER BY rh.timestamp DESC
  `).all(req.params.projectId);

  return res.json({ history });
});

app.delete('/api/projects/:projectId/workspace/rights/:id', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE rights SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Rights record archived' });
});

// -------------------------------------------------------------
// MODULE 02: AUTOMATED SLIP SHEETS & TIME-STAMPED IP PROTECTION
// -------------------------------------------------------------

// 1. Get all slip sheets for project
app.get('/api/projects/:projectId/workspace/slip-sheets', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const slipSheets = db.prepare(`
    SELECT s.*, u.name as creator_user_name
    FROM ip_slip_sheets s
    LEFT JOIN users u ON u.id = s.created_by
    WHERE s.project_id = ?
    ORDER BY s.timestamp_epoch DESC
  `).all(req.params.projectId) as any[];

  const parsed = slipSheets.map(s => ({
    ...s,
    permitted_uses: typeof s.permitted_uses === 'string' ? JSON.parse(s.permitted_uses || '[]') : (s.permitted_uses || [])
  }));

  return res.json({ slip_sheets: parsed });
});

// 2. Create new time-stamped slip sheet
app.post('/api/projects/:projectId/workspace/slip-sheets', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, asset_type, source_module, source_record_id,
    creator_name, creator_role, ownership_percentage,
    fingerprint_sha256, legal_covenant, permitted_uses,
    territory, exclusivity, file_name, file_size, notes
  } = req.body;

  if (!title || !asset_type || !creator_name) {
    return res.status(400).json({ error: 'Title, asset type, and creator name are required.' });
  }

  const id = generateId('slip');
  const now = new Date();
  const timestampIso = now.toISOString();
  const timestampEpoch = now.getTime();
  
  // Format official serial: WV-SLIP-YYYY-XXXX-XXXX
  const randomSuffixA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const randomSuffixB = crypto.randomBytes(2).toString('hex').toUpperCase();
  const serialNumber = `WV-SLIP-${now.getFullYear()}-${randomSuffixA}-${randomSuffixB}`;

  // If client did not provide SHA-256 fingerprint, compute deterministic hash
  const computedHash = fingerprint_sha256 && fingerprint_sha256.length === 64
    ? fingerprint_sha256
    : crypto.createHash('sha256').update(`${title}|${asset_type}|${creator_name}|${file_name || ''}|${timestampIso}|${req.params.projectId}`).digest('hex');

  const defaultCovenant = legal_covenant || `This document certifies that the creative work described herein was formally deposited, registered, and cryptographically fingerprinted in the Windervale Creative OS project registry on ${timestampIso}. The creator reserves all moral and statutory rights under international copyright agreements (Berne Convention, WIPO Copyright Treaty). Unauthorized reproduction, adaptation, distribution, AI model ingestion, or unlicensed exploitation is strictly prohibited without prior written covenant.`;

  const permittedUsesJson = JSON.stringify(permitted_uses || ['reproduce', 'distribute', 'exhibit']);

  db.prepare(`
    INSERT INTO ip_slip_sheets (
      id, project_id, serial_number, title, asset_type, source_module, source_record_id,
      creator_name, creator_role, ownership_percentage, fingerprint_sha256,
      timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
      exclusivity, verification_status, file_name, file_size, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.projectId,
    serialNumber,
    title.trim(),
    asset_type.trim(),
    source_module || 'custom',
    source_record_id || null,
    creator_name.trim(),
    creator_role || 'Creator / Rights Holder',
    ownership_percentage ?? 100,
    computedHash,
    timestampIso,
    timestampEpoch,
    defaultCovenant,
    permittedUsesJson,
    territory || 'Worldwide',
    exclusivity || 'exclusive',
    'sealed',
    file_name || null,
    file_size || null,
    notes || '',
    req.user!.id,
    timestampIso,
    timestampIso
  );

  logWorkspaceActivity(
    null,
    req.params.projectId,
    req.user!.id,
    req.user!.name,
    'ip_slip_sheet_created',
    `Time-stamped IP Slip Sheet registered for "${title.trim()}" (Serial: ${serialNumber}, SHA-256: ${computedHash.slice(0, 12)}...)`
  );

  const created = db.prepare('SELECT * FROM ip_slip_sheets WHERE id = ?').get(id) as any;
  created.permitted_uses = JSON.parse(created.permitted_uses || '[]');

  return res.status(201).json({ slip_sheet: created });
});

// 3. Convenience 1-Click: Time-stamp and generate slip sheet from Rights record
app.post('/api/projects/:projectId/workspace/slip-sheets/stamp-rights/:rightId', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const right = db.prepare('SELECT * FROM rights WHERE id = ? AND project_id = ?').get(req.params.rightId, req.params.projectId) as any;
  if (!right) {
    return res.status(404).json({ error: 'Rights record not found.' });
  }

  // Check if slip sheet already exists for this right
  const existing = db.prepare('SELECT * FROM ip_slip_sheets WHERE project_id = ? AND source_record_id = ?').get(req.params.projectId, right.id) as any;
  if (existing) {
    existing.permitted_uses = JSON.parse(existing.permitted_uses || '[]');
    return res.json({ slip_sheet: existing, message: 'Existing slip sheet retrieved' });
  }

  const id = generateId('slip');
  const now = new Date();
  const timestampIso = now.toISOString();
  const timestampEpoch = now.getTime();
  const randomSuffixA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const randomSuffixB = crypto.randomBytes(2).toString('hex').toUpperCase();
  const serialNumber = `WV-SLIP-${now.getFullYear()}-${randomSuffixA}-${randomSuffixB}`;

  const title = right.work_title || right.asset_name || `${right.contributor_name} - Creative Contribution`;
  const assetType = right.asset_type || right.contribution_type || 'Intellectual Property Asset';
  const computedHash = crypto.createHash('sha256').update(`${title}|${assetType}|${right.contributor_name}|${right.ownership_percentage}|${timestampIso}`).digest('hex');

  const covenant = `This document certifies that the creative intellectual property "${title}" by ${right.contributor_name} (${right.role}) representing a ${right.ownership_percentage}% copyright interest was deposited, registered, and cryptographically fingerprinted in the Windervale Creative OS project registry on ${timestampIso}. International copyright reservations apply under the Berne Convention and WIPO Treaties.`;

  db.prepare(`
    INSERT INTO ip_slip_sheets (
      id, project_id, serial_number, title, asset_type, source_module, source_record_id,
      creator_name, creator_role, ownership_percentage, fingerprint_sha256,
      timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
      exclusivity, verification_status, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.projectId,
    serialNumber,
    title,
    assetType,
    'rights',
    right.id,
    right.contributor_name,
    right.role,
    right.ownership_percentage,
    computedHash,
    timestampIso,
    timestampEpoch,
    covenant,
    JSON.stringify(right.permissions ? (typeof right.permissions === 'string' ? JSON.parse(right.permissions) : right.permissions) : ['reproduce', 'distribute', 'monetize']),
    right.territory || 'Worldwide',
    right.exclusivity || 'exclusive',
    'sealed',
    right.notes || '',
    req.user!.id,
    timestampIso,
    timestampIso
  );

  logWorkspaceActivity(
    null,
    req.params.projectId,
    req.user!.id,
    req.user!.name,
    'ip_slip_sheet_created',
    `Time-stamped IP Slip Sheet issued for right "${title}" (${serialNumber})`
  );

  const created = db.prepare('SELECT * FROM ip_slip_sheets WHERE id = ?').get(id) as any;
  created.permitted_uses = JSON.parse(created.permitted_uses || '[]');
  return res.status(201).json({ slip_sheet: created });
});

// 4. Convenience 1-Click: Time-stamp and generate slip sheet from DAW session or Studio Asset
app.post('/api/projects/:projectId/workspace/slip-sheets/stamp-studio/:type/:itemId', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { type, itemId } = req.params;
  let title = '';
  let assetType = '';
  let creatorName = req.user!.name;
  let creatorRole = 'Lead Creative';
  let checksum = '';
  let fileName = '';

  if (type === 'daw') {
    const daw = db.prepare('SELECT * FROM studio_daw_sessions WHERE id = ? AND project_id = ?').get(itemId, req.params.projectId) as any;
    if (!daw) return res.status(404).json({ error: 'DAW session not found' });
    title = daw.title;
    assetType = `DAW Project (${daw.software.toUpperCase()})`;
    checksum = daw.checksum_sha256 || '';
    fileName = daw.project_file_name || '';
  } else {
    const asset = db.prepare('SELECT * FROM studio_assets WHERE id = ? AND project_id = ?').get(itemId, req.params.projectId) as any;
    if (!asset) return res.status(404).json({ error: 'Studio asset not found' });
    title = asset.title;
    assetType = asset.asset_type || 'Production Asset';
    checksum = asset.checksum_sha256 || '';
    fileName = asset.file_name || '';
  }

  const id = generateId('slip');
  const now = new Date();
  const timestampIso = now.toISOString();
  const timestampEpoch = now.getTime();
  const randomSuffixA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const randomSuffixB = crypto.randomBytes(2).toString('hex').toUpperCase();
  const serialNumber = `WV-SLIP-${now.getFullYear()}-${randomSuffixA}-${randomSuffixB}`;

  const computedHash = checksum && checksum.length === 64
    ? checksum
    : crypto.createHash('sha256').update(`${title}|${assetType}|${creatorName}|${fileName}|${timestampIso}`).digest('hex');

  const covenant = `This document certifies that the creative studio asset "${title}" (${assetType}) was deposited, verified, and time-stamped in the Windervale Creative OS project registry on ${timestampIso}. Cryptographic digital fingerprint SHA-256: ${computedHash}. All rights reserved.`;

  db.prepare(`
    INSERT INTO ip_slip_sheets (
      id, project_id, serial_number, title, asset_type, source_module, source_record_id,
      creator_name, creator_role, ownership_percentage, fingerprint_sha256,
      timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
      exclusivity, verification_status, file_name, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.projectId,
    serialNumber,
    title,
    assetType,
    'studio',
    itemId,
    creatorName,
    creatorRole,
    100,
    computedHash,
    timestampIso,
    timestampEpoch,
    covenant,
    JSON.stringify(['reproduce', 'sync', 'exhibit', 'distribute']),
    'Worldwide',
    'exclusive',
    'sealed',
    fileName,
    `Studio registration from ${type.toUpperCase()}`,
    req.user!.id,
    timestampIso,
    timestampIso
  );

  const created = db.prepare('SELECT * FROM ip_slip_sheets WHERE id = ?').get(id) as any;
  created.permitted_uses = JSON.parse(created.permitted_uses || '[]');
  return res.status(201).json({ slip_sheet: created });
});

// 5. Delete / Archive a slip sheet
app.delete('/api/projects/:projectId/workspace/slip-sheets/:id', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM ip_slip_sheets WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Slip sheet record unlinked' });
});

// 6. Public / Workspace Verification Endpoint (Lookup by Serial Number or SHA-256 Hash)
app.get('/api/workspace/verify-slip-sheet/:serialOrHash', (req: Request, res: Response) => {
  const query = (req.params.serialOrHash || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'Query parameter required.' });
  }

  const record = db.prepare(`
    SELECT s.*, p.title as project_title, p.project_type, u.name as creator_user_name
    FROM ip_slip_sheets s
    JOIN projects p ON p.id = s.project_id
    LEFT JOIN users u ON u.id = s.created_by
    WHERE LOWER(s.serial_number) = LOWER(?) OR LOWER(s.fingerprint_sha256) = LOWER(?)
  `).get(query, query) as any;

  if (!record) {
    return res.status(404).json({
      verified: false,
      message: 'No registered intellectual property record matching this serial number or SHA-256 fingerprint was found in the Windervale OS Registry.'
    });
  }

  record.permitted_uses = typeof record.permitted_uses === 'string' ? JSON.parse(record.permitted_uses || '[]') : (record.permitted_uses || []);

  return res.json({
    verified: true,
    verification_badge: 'GENUINE_SEALED_RECORD',
    record
  });
});

// -------------------------------------------------------------
// MODULE 03: AGREEMENT (Covenants & Digital Confirmations)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/agreements', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  let agreements = db.prepare(`
    SELECT * FROM agreements WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) ORDER BY created_at DESC
  `).all(req.params.projectId) as any[];

  // Auto-seed Standard Studio Covenant if project currently has no agreements
  if (agreements.length === 0) {
    const agrId = generateId('agr');
    const now = new Date().toISOString();
    const members = db.prepare(`
      SELECT pm.*, u.name FROM project_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = ? AND (pm.is_archived = 0 OR pm.is_archived IS NULL)
    `).all(req.params.projectId) as any[];

    const participantNames = members.map(m => m.name || 'Practitioner');
    db.prepare(`
      INSERT INTO agreements (id, project_id, title, terms, status, participants, signed_by, effective_date, created_at)
      VALUES (?, ?, 'Standard Studio Covenant & Rights Charter', ?, 'open', ?, ?, ?, ?)
    `).run(
      agrId,
      req.params.projectId,
      STANDARD_COVENANT_TERMS,
      JSON.stringify(participantNames),
      JSON.stringify([]),
      now.split('T')[0],
      now
    );

    agreements = db.prepare(`
      SELECT * FROM agreements WHERE project_id = ? ORDER BY created_at DESC
    `).all(req.params.projectId) as any[];
  }

  return res.json({
    agreements: agreements.map(a => ({
      ...a,
      participants: safeParseJson(a.participants, []),
      signed_by: safeParseJson(a.signed_by, [])
    })),
    disclaimer: 'Windervale Agreements document creative intentions and understandings between project members. They reflect mutual consensus and should be reviewed by legal representatives if formal civil enforcement is required.'
  });
});

app.post('/api/projects/:projectId/workspace/agreements', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  const { title, terms, participants, effective_date, expiry_date, notes, rights_covered, ownership_terms, revenue_terms } = req.body;
  if (!title || !terms) return res.status(400).json({ error: 'Title and covenant terms required' });

  const id = generateId('agr');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO agreements (
      id, project_id, title, terms, status, participants, signed_by,
      effective_date, expiry_date, notes, rights_covered, ownership_terms, revenue_terms, is_archived, created_at
    ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, title.trim(), terms,
    JSON.stringify(participants || []), JSON.stringify([]),
    effective_date || null, expiry_date || null, notes || '',
    rights_covered || '', ownership_terms || '', revenue_terms || '', now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'agreement_created', `Covenant draft formulated: "${title.trim()}"`);

  const created = db.prepare('SELECT * FROM agreements WHERE id = ?').get(id) as any;
  return res.status(201).json({
    agreement: {
      ...created,
      participants: safeParseJson(created.participants, []),
      signed_by: safeParseJson(created.signed_by, [])
    }
  });
});

app.put('/api/projects/:projectId/workspace/agreements/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, terms, participants, status, effective_date, expiry_date, expiration_date, notes, rights_covered, ownership_terms, revenue_terms } = req.body;
  const resolvedExpiry = expiry_date ?? expiration_date ?? null;
  db.prepare(`
    UPDATE agreements SET
      title = COALESCE(?, title),
      terms = COALESCE(?, terms),
      participants = COALESCE(?, participants),
      status = COALESCE(?, status),
      effective_date = COALESCE(?, effective_date),
      expiry_date = COALESCE(?, expiry_date),
      notes = COALESCE(?, notes),
      rights_covered = COALESCE(?, rights_covered),
      ownership_terms = COALESCE(?, ownership_terms),
      revenue_terms = COALESCE(?, revenue_terms)
    WHERE id = ? AND project_id = ?
  `).run(
    title ?? null, terms ?? null, participants ? JSON.stringify(participants) : null,
    status ?? null, effective_date ?? null, resolvedExpiry, notes ?? null,
    rights_covered ?? null, ownership_terms ?? null, revenue_terms ?? null,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM agreements WHERE id = ?').get(req.params.id) as any;
  if (updated) {
    logActivity(
      req.params.projectId,
      '03_AGREEMENT',
      `Covenant "${updated.title}" updated`,
      `Terms & articles amended by ${req.user?.name || 'Project Member'}`,
      req.user?.id,
      req.user?.name
    );
  }

  return res.json({
    agreement: {
      ...updated,
      participants: safeParseJson(updated.participants, []),
      signed_by: safeParseJson(updated.signed_by, [])
    }
  });
});

app.put('/api/projects/:projectId/workspace/agreements/:id/sign', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const agreement = db.prepare('SELECT * FROM agreements WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!agreement) return res.status(404).json({ error: 'Agreement not found' });

  const signatures = safeParseJson(agreement.signed_by, []);
  if (signatures.some((s: any) => s.user_id === req.user!.id)) {
    return res.status(400).json({ error: 'You have already confirmed this covenant' });
  }

  const now = new Date().toISOString();
  signatures.push({
    user_id: req.user!.id,
    name: req.user!.name,
    signed_at: now
  });

  const memberCount = (db.prepare('SELECT count(*) as c FROM project_members WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)').get(req.params.projectId) as any)?.c || 1;
  const status = signatures.length >= memberCount ? 'agreed' : 'open';

  db.prepare('UPDATE agreements SET signed_by = ?, status = ? WHERE id = ?').run(JSON.stringify(signatures), status, req.params.id);

  // Sync member agreement status in project_members
  db.prepare(`
    UPDATE project_members SET agreement_status = 'signed'
    WHERE project_id = ? AND user_id = ?
  `).run(req.params.projectId, req.user!.id);

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'agreement_signed', `Covenant "${agreement.title}" confirmed by ${req.user!.name}`);

  return res.json({ success: true, signed_by: signatures, status });
});

app.delete('/api/projects/:projectId/workspace/agreements/:id', authenticate, requireProjectAccess('owner'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE agreements SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Agreement archived' });
});

// -------------------------------------------------------------
// MODULE 08: MONEY (Funding, Budgets, Revenue & Payouts)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/money', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const transactions = db.prepare(`
    SELECT m.*, u.name as recorder_name, ru.name as recipient_collaborator_name
    FROM financial_transactions m
    JOIN users u ON u.id = m.recorded_by
    LEFT JOIN users ru ON ru.id = m.recipient_user_id
    WHERE m.project_id = ? AND (m.is_archived = 0 OR m.is_archived IS NULL)
    ORDER BY m.transaction_date DESC, m.created_at DESC
  `).all(req.params.projectId) as any[];

  let totalFunding = 0;
  let totalExpenses = 0;
  let totalRevenue = 0;
  let totalDeductions = 0;
  let totalApprovedExpenses = 0;
  let totalRecoupable = 0;
  let totalRecouped = 0;

  for (const t of transactions) {
    if (t.type === 'funding') {
      totalFunding += t.amount;
    } else if (t.type === 'expense' || t.type === 'payment') {
      totalExpenses += t.amount;
      if (t.is_approved !== 0) {
        totalApprovedExpenses += t.amount;
      }
      if (t.is_recoupable === 1) {
        totalRecoupable += t.amount;
        totalRecouped += (t.recouped_amount || 0);
      }
    } else if (t.type === 'revenue') {
      totalRevenue += t.amount;
      totalDeductions += (t.deduction_amount || 0);
    }
  }

  const remaining = totalFunding + totalRevenue - totalExpenses;
  const currency = transactions[0]?.currency || 'INR';

  // Rights splits for contractual allocation
  const rightsRows = db.prepare(`
    SELECT * FROM rights WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) ORDER BY ownership_percentage DESC
  `).all(req.params.projectId) as any[];

  const distributableRevenue = Math.max(0, totalRevenue - totalDeductions - totalApprovedExpenses);

  // Compute payouts
  const payouts = rightsRows.map(r => {
    const splits = safeParseJson(r.revenue_splits, {});
    const splitPct = splits.streaming !== undefined ? Number(splits.streaming) : (r.ownership_percentage || 0);
    const grossAllocation = Math.round((splitPct / 100) * distributableRevenue);
    const netPayout = grossAllocation;

    return {
      contributorName: r.contributor_name,
      role: r.role,
      splitPercentage: splitPct,
      grossAllocation,
      priorRecoupmentDeduction: 0,
      netPayout,
      status: distributableRevenue > 0 ? 'approved' : 'pending',
      formula: `${currency} ${distributableRevenue.toLocaleString()} * ${splitPct}% = ${currency} ${netPayout.toLocaleString()}`
    };
  });

  const steps = [
    {
      label: 'Gross Project Revenue',
      amount: totalRevenue,
      type: 'gross',
      notes: 'Total gross receipts across all revenue streams'
    },
    {
      label: 'Permitted Deductions',
      amount: totalDeductions,
      type: 'deduction',
      notes: 'Distribution fees, platform commissions & processing costs'
    },
    {
      label: 'Approved Recoverable Expenses',
      amount: totalApprovedExpenses,
      type: 'expense',
      notes: 'Direct production expenses approved by project lead'
    },
    {
      label: 'Distributable Net Revenue',
      amount: distributableRevenue,
      type: 'distributable',
      formula: `Gross (${totalRevenue.toLocaleString()}) - Deductions (${totalDeductions.toLocaleString()}) - Expenses (${totalApprovedExpenses.toLocaleString()}) = ${distributableRevenue.toLocaleString()}`,
      notes: 'Net pool available for contractual split distribution'
    }
  ];

  return res.json({
    summary: {
      funding: totalFunding,
      expenses: totalExpenses,
      revenue: totalRevenue,
      remaining,
      currency
    },
    recoupment: {
      totalRecoupable,
      totalRecouped,
      remainingToRecoup: Math.max(0, totalRecoupable - totalRecouped)
    },
    waterfall: {
      grossRevenue: totalRevenue,
      deductions: totalDeductions,
      approvedExpenses: totalApprovedExpenses,
      distributableRevenue,
      currency,
      payouts,
      steps
    },
    transactions
  });
});

app.post('/api/projects/:projectId/workspace/money', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    type, amount, currency, category, description, transaction_date,
    recipient_user_id, receipt_url, is_approved, is_recoupable, deduction_amount, recipient_name, status,
    vendor_name, estimated_amount
  } = req.body;

  if (!type || !amount || !category) return res.status(400).json({ error: 'Type, amount, and category required' });

  const id = generateId('mny');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO financial_transactions (
      id, project_id, type, amount, currency, category, description,
      transaction_date, recipient_user_id, receipt_url, recorded_by, is_approved, is_recoupable,
      recouped_amount, deduction_amount, recipient_name, status, vendor_name, estimated_amount, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, type, parseFloat(amount), currency || 'INR', category, description || '',
    transaction_date || now.split('T')[0], recipient_user_id || null, receipt_url || '', req.user!.id,
    is_approved !== undefined ? Number(is_approved) : 1,
    is_recoupable !== undefined ? Number(is_recoupable) : 0,
    0,
    deduction_amount !== undefined ? parseFloat(deduction_amount) : 0,
    recipient_name || '',
    status || 'approved',
    vendor_name || '',
    estimated_amount !== undefined && estimated_amount !== '' ? parseFloat(estimated_amount) : null,
    now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'financial_recorded', `${type.toUpperCase()} recorded: ${currency || 'INR'} ${parseFloat(amount).toLocaleString()} (${category})`);

  const created = db.prepare('SELECT * FROM financial_transactions WHERE id = ?').get(id);
  return res.status(201).json({ transaction: created });
});

app.put('/api/projects/:projectId/workspace/money/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    type, amount, currency, category, description, transaction_date,
    recipient_user_id, receipt_url, is_approved, is_recoupable, deduction_amount, recipient_name, status
  } = req.body;

  db.prepare(`
    UPDATE financial_transactions SET
      type = COALESCE(?, type),
      amount = COALESCE(?, amount),
      currency = COALESCE(?, currency),
      category = COALESCE(?, category),
      description = COALESCE(?, description),
      transaction_date = COALESCE(?, transaction_date),
      recipient_user_id = COALESCE(?, recipient_user_id),
      receipt_url = COALESCE(?, receipt_url),
      is_approved = COALESCE(?, is_approved),
      is_recoupable = COALESCE(?, is_recoupable),
      deduction_amount = COALESCE(?, deduction_amount),
      recipient_name = COALESCE(?, recipient_name),
      status = COALESCE(?, status)
    WHERE id = ? AND project_id = ?
  `).run(
    type, amount !== undefined ? parseFloat(amount) : null,
    currency, category, description, transaction_date,
    recipient_user_id, receipt_url,
    is_approved !== undefined ? Number(is_approved) : null,
    is_recoupable !== undefined ? Number(is_recoupable) : null,
    deduction_amount !== undefined ? parseFloat(deduction_amount) : null,
    recipient_name, status,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM financial_transactions WHERE id = ?').get(req.params.id);
  return res.json({ transaction: updated });
});

app.put('/api/projects/:projectId/workspace/money/:id/approve', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare(`
    UPDATE financial_transactions SET is_approved = 1, status = 'approved'
    WHERE id = ? AND project_id = ?
  `).run(req.params.id, req.params.projectId);

  const updated = db.prepare('SELECT * FROM financial_transactions WHERE id = ?').get(req.params.id);
  return res.json({ transaction: updated });
});

app.delete('/api/projects/:projectId/workspace/money/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE financial_transactions SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Transaction archived' });
});

// -------------------------------------------------------------
// MODULE 09: DISTRIBUTION (Releases, Festivals, Licensing & Audience)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/distribution', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const records = db.prepare(`
    SELECT * FROM distribution_records
    WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)
    ORDER BY created_at DESC
  `).all(req.params.projectId) as any[];

  const legacyOutcomes = db.prepare(`
    SELECT * FROM outcomes 
    WHERE project_id = ? AND outcome_type IN ('release', 'screening', 'festival', 'exhibition', 'publication', 'distribution')
    ORDER BY event_date DESC
  `).all(req.params.projectId) as any[];

  const legacyConverted = legacyOutcomes.map((o) => ({
    id: `legacy-${o.id}`,
    project_id: o.project_id,
    title: o.title,
    category: o.outcome_type === 'festival' ? 'festival' : 'release',
    status: 'completed',
    target_date: o.event_date,
    platform_or_partner: o.venue_or_channel || '',
    territory_or_details: '',
    notes: o.impact_notes || '',
    external_url: o.external_url || '',
    created_at: o.created_at,
    is_legacy: true
  }));

  return res.json({ distribution: [...records, ...legacyConverted] });
});

app.post('/api/projects/:projectId/workspace/distribution', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, category, status, target_date, platform_or_partner, territory_or_details,
    notes, external_url, asset_id, licensee, duration, fee, exclusivity, approval_status, agreement_ref,
    license_type, license_duration, audience_reach, revenue_generated
  } = req.body;
  if (!title || !category) return res.status(400).json({ error: 'Title and category required' });

  const id = generateId('dst');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO distribution_records (
      id, project_id, title, category, status, target_date, platform_or_partner,
      territory_or_details, notes, external_url, asset_id, licensee, duration,
      fee, exclusivity, approval_status, agreement_ref,
      license_type, license_duration, audience_reach, revenue_generated, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, title, category, status || 'planned',
    target_date || null, platform_or_partner || '', territory_or_details || '',
    notes || '', external_url || '', asset_id || null, licensee || null,
    duration || null, fee ? parseFloat(fee) : 0, exclusivity || 'non-exclusive',
    approval_status || 'approved', agreement_ref || null,
    license_type || 'standard', license_duration || duration || '',
    audience_reach ? parseInt(audience_reach) : 0,
    revenue_generated ? parseFloat(revenue_generated) : 0,
    now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'distribution_created', `Distribution event scheduled: "${title}" (${category})`);

  const created = db.prepare('SELECT * FROM distribution_records WHERE id = ?').get(id);
  return res.status(201).json({ record: created });
});

app.put('/api/projects/:projectId/workspace/distribution/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, category, status, target_date, platform_or_partner, territory_or_details,
    notes, external_url, asset_id, licensee, duration, fee, exclusivity, approval_status,
    license_type, license_duration, audience_reach, revenue_generated
  } = req.body;

  db.prepare(`
    UPDATE distribution_records SET
      title = COALESCE(?, title),
      category = COALESCE(?, category),
      status = COALESCE(?, status),
      target_date = COALESCE(?, target_date),
      platform_or_partner = COALESCE(?, platform_or_partner),
      territory_or_details = COALESCE(?, territory_or_details),
      notes = COALESCE(?, notes),
      external_url = COALESCE(?, external_url),
      asset_id = COALESCE(?, asset_id),
      licensee = COALESCE(?, licensee),
      duration = COALESCE(?, duration),
      fee = COALESCE(?, fee),
      exclusivity = COALESCE(?, exclusivity),
      approval_status = COALESCE(?, approval_status),
      license_type = COALESCE(?, license_type),
      license_duration = COALESCE(?, license_duration),
      audience_reach = COALESCE(?, audience_reach),
      revenue_generated = COALESCE(?, revenue_generated)
    WHERE id = ? AND project_id = ?
  `).run(
    title, category, status, target_date, platform_or_partner, territory_or_details,
    notes, external_url, asset_id, licensee, duration,
    fee !== undefined ? parseFloat(fee) : null, exclusivity, approval_status,
    license_type, license_duration,
    audience_reach !== undefined ? parseInt(audience_reach) : null,
    revenue_generated !== undefined ? parseFloat(revenue_generated) : null,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM distribution_records WHERE id = ?').get(req.params.id);
  return res.json({ record: updated });
});

app.put('/api/projects/:projectId/workspace/distribution/:id/approve', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare(`
    UPDATE distribution_records SET approval_status = 'approved', status = 'active'
    WHERE id = ? AND project_id = ?
  `).run(req.params.id, req.params.projectId);

  const updated = db.prepare('SELECT * FROM distribution_records WHERE id = ?').get(req.params.id);
  return res.json({ record: updated });
});

app.post('/api/projects/:projectId/workspace/distribution/submit-windervale', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, program, format_details, notes, external_url, target_date } = req.body;
  if (!title || !program) return res.status(400).json({ error: 'Title and program required' });

  const id = generateId('dst');
  const now = new Date().toISOString();
  const fullNotes = [
    format_details ? `Format: ${format_details}` : '',
    notes ? `Curatorial Statement: ${notes}` : ''
  ].filter(Boolean).join('\n\n');

  db.prepare(`
    INSERT INTO distribution_records (id, project_id, title, category, status, target_date, platform_or_partner, territory_or_details, notes, external_url, is_archived, created_at)
    VALUES (?, ?, ?, 'windervale', 'submitted', ?, 'Windervale Editorial Board & Archive', ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, title,
    target_date || now.split('T')[0],
    `Program: ${program}`, fullNotes, external_url || '', now
  );

  const notifId = generateId('ntf');
  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
    VALUES (?, ?, 'system', 'Work Submitted to Windervale', ?, ?, 0, ?)
  `).run(
    notifId, req.user!.id,
    `Work "${title}" was submitted to the Windervale Editorial Board (${program}).`,
    `/workspace/${req.params.projectId}`, now
  );

  const created = db.prepare('SELECT * FROM distribution_records WHERE id = ?').get(id);
  return res.status(201).json({ record: created });
});

app.delete('/api/projects/:projectId/workspace/distribution/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  if (req.params.id.startsWith('legacy-')) {
    const rawId = req.params.id.replace('legacy-', '');
    db.prepare('DELETE FROM outcomes WHERE id = ? AND project_id = ?').run(rawId, req.params.projectId);
  } else {
    db.prepare('UPDATE distribution_records SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  }
  return res.json({ success: true, message: 'Distribution record archived' });
});

// -------------------------------------------------------------
// MODULE 10: CREDITS (Permanent Contributor Record)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/credits', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const credits = db.prepare(`
    SELECT c.*, u.name as linked_user_name, p.avatar_url
    FROM credits c
    LEFT JOIN users u ON u.id = c.user_id
    LEFT JOIN profiles p ON p.user_id = c.user_id
    WHERE c.project_id = ? AND (c.is_archived = 0 OR c.is_archived IS NULL)
    ORDER BY c.display_order ASC, c.created_at ASC
  `).all(req.params.projectId);
  return res.json({ credits });
});

app.post('/api/projects/:projectId/workspace/credits', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { role_title, contributor_name, user_id, notes, display_order, credit_type, display_name } = req.body;
  if (!role_title || !contributor_name) return res.status(400).json({ error: 'Role title and contributor name required' });

  const id = generateId('crd');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO credits (
      id, project_id, role_title, contributor_name, user_id,
      notes, display_order, credit_type, display_name, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, role_title.toUpperCase(), contributor_name, user_id || null,
    notes || '', display_order || 0, credit_type || 'principal', display_name || contributor_name, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'credit_inscribed', `Credit inscribed: ${contributor_name} (${role_title.toUpperCase()})`);

  const created = db.prepare('SELECT * FROM credits WHERE id = ?').get(id);
  return res.status(201).json({ credit: created });
});

app.put('/api/projects/:projectId/workspace/credits/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { role_title, contributor_name, notes, display_order, credit_type, display_name } = req.body;

  db.prepare(`
    UPDATE credits SET
      role_title = COALESCE(?, role_title),
      contributor_name = COALESCE(?, contributor_name),
      notes = COALESCE(?, notes),
      display_order = COALESCE(?, display_order),
      credit_type = COALESCE(?, credit_type),
      display_name = COALESCE(?, display_name)
    WHERE id = ? AND project_id = ?
  `).run(
    role_title ? role_title.toUpperCase() : null,
    contributor_name, notes, display_order, credit_type, display_name,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM credits WHERE id = ?').get(req.params.id);
  return res.json({ credit: updated });
});

app.post('/api/projects/:projectId/workspace/credits/sync-crew', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { projectId } = req.params;
  const members = db.prepare(`
    SELECT pm.*, u.name 
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ? AND (pm.is_archived = 0 OR pm.is_archived IS NULL)
  `).all(projectId) as any[];

  const existingCredits = db.prepare('SELECT contributor_name, role_title FROM credits WHERE project_id = ?').all(projectId) as any[];
  let addedCount = 0;

  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    const roleTitle = (m.credit_title || m.project_role || m.contribution_area || 'CREATIVE COLLABORATOR').toUpperCase();
    const alreadyExists = existingCredits.some(c => c.contributor_name === m.name && c.role_title === roleTitle);

    if (!alreadyExists) {
      db.prepare(`
        INSERT INTO credits (id, project_id, role_title, contributor_name, user_id, notes, display_order, credit_type, is_archived, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'principal', 0, ?)
      `).run(
        generateId('crd'),
        projectId,
        roleTitle,
        m.name,
        m.user_id,
        m.contribution ? `Contribution: ${m.contribution}` : (m.contribution_area ? `Area: ${m.contribution_area}` : ''),
        i + 1,
        new Date().toISOString()
      );
      addedCount++;
    }
  }

  const credits = db.prepare(`
    SELECT c.*, u.name as linked_user_name, p.avatar_url
    FROM credits c
    LEFT JOIN users u ON u.id = c.user_id
    LEFT JOIN profiles p ON p.user_id = c.user_id
    WHERE c.project_id = ? AND (c.is_archived = 0 OR c.is_archived IS NULL)
    ORDER BY c.display_order ASC, c.created_at ASC
  `).all(projectId);

  return res.json({ success: true, addedCount, credits });
});

app.delete('/api/projects/:projectId/workspace/credits/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM credits WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Credit record removed' });
});

// -------------------------------------------------------------
// MODULE 11: OUTCOME (What Happened After the Project)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/outcomes', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const outcomes = db.prepare(`
    SELECT * FROM outcomes
    WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)
    ORDER BY event_date DESC
  `).all(req.params.projectId);
  return res.json({ outcomes });
});

app.post('/api/projects/:projectId/workspace/outcomes', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, outcome_type, event_date, venue_or_channel, impact_notes, external_url,
    audience_reach, revenue_generated, awards, festival_selections, press_mentions, lessons_learned
  } = req.body;
  if (!title || !outcome_type || !event_date) return res.status(400).json({ error: 'Title, type, and date required' });

  const id = generateId('out');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO outcomes (
      id, project_id, title, outcome_type, event_date, venue_or_channel,
      impact_notes, external_url, audience_reach, revenue_generated,
      awards, festival_selections, press_mentions, lessons_learned, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, req.params.projectId, title, outcome_type, event_date, venue_or_channel || '',
    impact_notes || '', external_url || '',
    audience_reach ? parseInt(audience_reach) : 0,
    revenue_generated ? parseFloat(revenue_generated) : 0,
    awards || '', festival_selections || '', press_mentions || '', lessons_learned || '', now
  );

  // Auto-record major outcomes to Project Memory
  db.prepare(`
    INSERT INTO project_memory (id, project_id, title, event_date, event_type, summary, full_context, source_module, is_archived, recorded_by, created_at)
    VALUES (?, ?, ?, ?, 'outcome', ?, ?, 'outcome', 0, ?, ?)
  `).run(
    generateId('mem'), req.params.projectId,
    `Outcome: ${title}`, event_date,
    `${outcome_type.toUpperCase()} recorded at ${venue_or_channel || 'publication'}. ${impact_notes || ''}`,
    `Awards: ${awards || 'None'}\nPress: ${press_mentions || 'None'}\nLessons: ${lessons_learned || 'None'}`,
    req.user!.id, now
  );

  logWorkspaceActivity(null, req.params.projectId, req.user!.id, req.user!.name, 'outcome_recorded', `Outcome recorded: "${title}" (${outcome_type})`);

  const created = db.prepare('SELECT * FROM outcomes WHERE id = ?').get(id);
  return res.status(201).json({ outcome: created });
});

app.put('/api/projects/:projectId/workspace/outcomes/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const {
    title, outcome_type, event_date, venue_or_channel, impact_notes, external_url,
    audience_reach, revenue_generated, awards, festival_selections, press_mentions, lessons_learned
  } = req.body;

  db.prepare(`
    UPDATE outcomes SET
      title = COALESCE(?, title),
      outcome_type = COALESCE(?, outcome_type),
      event_date = COALESCE(?, event_date),
      venue_or_channel = COALESCE(?, venue_or_channel),
      impact_notes = COALESCE(?, impact_notes),
      external_url = COALESCE(?, external_url),
      audience_reach = COALESCE(?, audience_reach),
      revenue_generated = COALESCE(?, revenue_generated),
      awards = COALESCE(?, awards),
      festival_selections = COALESCE(?, festival_selections),
      press_mentions = COALESCE(?, press_mentions),
      lessons_learned = COALESCE(?, lessons_learned)
    WHERE id = ? AND project_id = ?
  `).run(
    title, outcome_type, event_date, venue_or_channel, impact_notes, external_url,
    audience_reach !== undefined ? parseInt(audience_reach) : null,
    revenue_generated !== undefined ? parseFloat(revenue_generated) : null,
    awards, festival_selections, press_mentions, lessons_learned,
    req.params.id, req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM outcomes WHERE id = ?').get(req.params.id);
  return res.json({ outcome: updated });
});

app.delete('/api/projects/:projectId/workspace/outcomes/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE outcomes SET is_archived = 1 WHERE id = ? AND project_id = ?').run(req.params.id, req.params.projectId);
  return res.json({ success: true, message: 'Outcome archived' });
});

// -------------------------------------------------------------
// CROSS-MODULE SEARCH & ACTIVITY LOG (Global Workspace Tools)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/search', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const { projectId } = req.params;
  const q = ((req.query.q as string) || '').trim();

  if (!q) {
    return res.json({
      query: '',
      results: { tasks: [], captures: [], assets: [], milestones: [], crew: [], rights: [], agreements: [], money: [], distribution: [], credits: [], outcomes: [], memory: [] }
    });
  }

  const likeQ = `%${q}%`;

  const tasks = db.prepare(`SELECT id, title, description, status, priority, 'build' as module FROM workspace_tasks WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR description LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const captures = db.prepare(`SELECT id, title, content, capture_type, 'capture' as module FROM captures WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR content LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const assets = db.prepare(`SELECT id, name as title, asset_type, notes, 'studio' as module FROM studio_assets WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (name LIKE ? OR notes LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const milestones = db.prepare(`SELECT id, title, due_date, status, deliverables, 'milestones' as module FROM milestones WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR deliverables LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const crew = db.prepare(`SELECT pm.id, pm.project_role, u.name as title, pm.contribution_area, 'crew' as module FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = ? AND (pm.is_archived = 0 OR pm.is_archived IS NULL) AND (u.name LIKE ? OR pm.project_role LIKE ? OR pm.contribution_area LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ, likeQ);
  const rights = db.prepare(`SELECT id, contributor_name as title, role, ownership_percentage, work_title, 'rights' as module FROM rights WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (contributor_name LIKE ? OR role LIKE ? OR work_title LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ, likeQ);
  const agreements = db.prepare(`SELECT id, title, status, terms, 'agreement' as module FROM agreements WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR terms LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const money = db.prepare(`SELECT id, category as title, type, amount, currency, description, 'money' as module FROM financial_transactions WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (category LIKE ? OR description LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const distribution = db.prepare(`SELECT id, title, category, status, platform_or_partner, 'distribution' as module FROM distribution_records WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR platform_or_partner LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const credits = db.prepare(`SELECT id, role_title, contributor_name as title, credit_type, 'credits' as module FROM credits WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (contributor_name LIKE ? OR role_title LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const outcomes = db.prepare(`SELECT id, title, outcome_type, venue_or_channel, 'outcome' as module FROM outcomes WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR venue_or_channel LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);
  const memory = db.prepare(`SELECT id, title, summary, event_type, 'memory' as module FROM project_memory WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL) AND (title LIKE ? OR summary LIKE ?) LIMIT 5`).all(projectId, likeQ, likeQ);

  return res.json({
    query: q,
    results: {
      tasks, captures, assets, milestones, crew, rights, agreements, money, distribution, credits, outcomes, memory
    }
  });
});

app.get('/api/projects/:projectId/workspace/activity', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const activities = db.prepare(`
    SELECT * FROM workspace_activities
    WHERE project_id = ?
    ORDER BY created_at DESC
    LIMIT 40
  `).all(req.params.projectId);

  return res.json({ activities });
});

// -------------------------------------------------------------
// WORKSPACE DISCUSSIONS & TEAM DIALOGUES
// -------------------------------------------------------------

app.get('/api/projects/:projectId/workspace/discussions', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const discussions = db.prepare(`
    SELECT d.*, u.name as author_name, p.avatar_url as author_avatar, pm.project_role as author_role
    FROM project_discussions d
    JOIN users u ON u.id = d.user_id
    LEFT JOIN profiles p ON p.user_id = d.user_id
    LEFT JOIN project_members pm ON pm.project_id = d.project_id AND pm.user_id = d.user_id
    WHERE d.project_id = ?
    ORDER BY d.pinned DESC, d.created_at ASC
  `).all(req.params.projectId);

  return res.json({ discussions });
});

app.post('/api/projects/:projectId/workspace/discussions', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, content, category, parent_id, pinned } = req.body;
  if (!content || typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({ error: 'Discussion message content is required' });
  }

  const id = generateId('disc');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO project_discussions (id, project_id, user_id, title, content, category, pinned, parent_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.params.projectId, req.user!.id, title || null, content.trim(), category || 'general', pinned ? 1 : 0, parent_id || null, now, now);

  logWorkspaceActivity(req.params.projectId, req.params.projectId, req.user!.id, req.user!.name, 'discussion_created', `Posted message in project discussions`);

  const created = db.prepare(`
    SELECT d.*, u.name as author_name, p.avatar_url as author_avatar, pm.project_role as author_role
    FROM project_discussions d
    JOIN users u ON u.id = d.user_id
    LEFT JOIN profiles p ON p.user_id = d.user_id
    LEFT JOIN project_members pm ON pm.project_id = d.project_id AND pm.user_id = d.user_id
    WHERE d.id = ?
  `).get(id);

  return res.status(201).json({ discussion: created });
});

app.delete('/api/projects/:projectId/workspace/discussions/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const existing = db.prepare('SELECT user_id FROM project_discussions WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Discussion message not found' });
  }

  db.prepare('DELETE FROM project_discussions WHERE id = ?').run(req.params.id);
  return res.json({ success: true, message: 'Discussion message deleted' });
});

// -------------------------------------------------------------
// CUSTOM OPEN WORKSPACE (DOCS, FILES, PRACTICE NOTES, CHECKLISTS)
// -------------------------------------------------------------

app.get('/api/projects/:projectId/custom-workspace', authenticate, requireProjectAccess('viewer'), (req: AuthRequest, res: Response) => {
  const items = db.prepare(`
    SELECT * FROM custom_workspace_items
    WHERE project_id = ?
    ORDER BY is_pinned DESC, updated_at DESC
  `).all(req.params.projectId) as any[];

  return res.json({
    items: items.map(it => ({
      ...it,
      tags: safeParseJson(it.tags, []),
      is_pinned: Boolean(it.is_pinned)
    }))
  });
});

app.post('/api/projects/:projectId/custom-workspace', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { item_type, title, content, file_url, file_type, file_size, tags, color, is_pinned } = req.body;
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Item title is required' });
  }

  const id = generateId('cws');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO custom_workspace_items (
      id, project_id, item_type, title, content, file_url, file_type,
      file_size, tags, color, is_pinned, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.projectId,
    item_type || 'doc',
    title.trim(),
    content || '',
    file_url || null,
    file_type || null,
    Number(file_size) || 0,
    JSON.stringify(tags || []),
    color || '#722F37',
    is_pinned ? 1 : 0,
    req.user!.id,
    now,
    now
  );

  logWorkspaceActivity(
    req.params.projectId,
    req.params.projectId,
    req.user!.id,
    req.user!.name,
    'custom_workspace_item_created',
    `Added custom ${item_type || 'item'}: "${title.trim()}"`
  );

  const created = db.prepare('SELECT * FROM custom_workspace_items WHERE id = ?').get(id) as any;
  return res.status(201).json({
    item: {
      ...created,
      tags: safeParseJson(created.tags, []),
      is_pinned: Boolean(created.is_pinned)
    }
  });
});

app.put('/api/projects/:projectId/custom-workspace/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const { title, content, file_url, file_type, file_size, tags, color, is_pinned } = req.body;
  const existing = db.prepare('SELECT * FROM custom_workspace_items WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Workspace item not found' });
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE custom_workspace_items
    SET title = COALESCE(?, title),
        content = COALESCE(?, content),
        file_url = COALESCE(?, file_url),
        file_type = COALESCE(?, file_type),
        file_size = COALESCE(?, file_size),
        tags = COALESCE(?, tags),
        color = COALESCE(?, color),
        is_pinned = COALESCE(?, is_pinned),
        updated_at = ?
    WHERE id = ? AND project_id = ?
  `).run(
    title !== undefined ? title : null,
    content !== undefined ? content : null,
    file_url !== undefined ? file_url : null,
    file_type !== undefined ? file_type : null,
    file_size !== undefined ? Number(file_size) : null,
    tags !== undefined ? JSON.stringify(tags) : null,
    color !== undefined ? color : null,
    is_pinned !== undefined ? (is_pinned ? 1 : 0) : null,
    now,
    req.params.id,
    req.params.projectId
  );

  const updated = db.prepare('SELECT * FROM custom_workspace_items WHERE id = ?').get(req.params.id) as any;
  return res.json({
    item: {
      ...updated,
      tags: safeParseJson(updated.tags, []),
      is_pinned: Boolean(updated.is_pinned)
    }
  });
});

app.delete('/api/projects/:projectId/custom-workspace/:id', authenticate, requireProjectAccess('member'), (req: AuthRequest, res: Response) => {
  const existing = db.prepare('SELECT id, title, item_type FROM custom_workspace_items WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Workspace item not found' });
  }

  db.prepare('DELETE FROM custom_workspace_items WHERE id = ?').run(req.params.id);

  logWorkspaceActivity(
    req.params.projectId,
    req.params.projectId,
    req.user!.id,
    req.user!.name,
    'custom_workspace_item_deleted',
    `Deleted custom ${existing.item_type || 'item'}: "${existing.title}"`
  );

  return res.json({ success: true, message: 'Item deleted' });
});

// -------------------------------------------------------------
// LIBRARY
// -------------------------------------------------------------

app.get('/api/library', (req: Request, res: Response) => {
  const { category, search } = req.query;
  let query = 'SELECT * FROM library_posts';
  const params: any[] = [];

  if (category) {
    query += ' WHERE category = ?';
    params.push(category);
  }

  query += ' ORDER BY published_at DESC';
  const posts = db.prepare(query).all(...params) as any[];

  let results = posts.map(p => ({
    ...p,
    tags: safeParseJson(p.tags, [])
  }));

  if (search) {
    const s = (search as string).toLowerCase();
    results = results.filter(p => p.title.toLowerCase().includes(s) || p.content.toLowerCase().includes(s) || p.author_name.toLowerCase().includes(s));
  }

  return res.json({ articles: results });
});

app.get('/api/library/:id', (req: Request, res: Response) => {
  const post = db.prepare('SELECT * FROM library_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Article not found' });
  return res.json({ article: { ...post, tags: safeParseJson(post.tags, []) } });
});

app.post('/api/library', authenticate, (req: AuthRequest, res: Response) => {
  const { title, subtitle, category, content, reading_time, cover_image, tags } = req.body;
  if (!title || !content || !category) return res.status(400).json({ error: 'Title, content, and category required' });

  const id = generateId('lib');
  const now = new Date().toISOString().split('T')[0];
  db.prepare(`
    INSERT INTO library_posts (id, title, subtitle, author_name, author_id, category, content, reading_time, cover_image, tags, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, title, subtitle || '', req.user!.name, req.user!.id, category, content,
    reading_time || '5 min read',
    cover_image || 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1200&q=80',
    JSON.stringify(tags || []), now
  );

  const created = db.prepare('SELECT * FROM library_posts WHERE id = ?').get(id) as any;
  return res.status(201).json({ article: { ...created, tags: safeParseJson(created.tags, []) } });
});

// -------------------------------------------------------------
// FUND
// -------------------------------------------------------------

app.get('/api/fund/grants', (req: Request, res: Response) => {
  const grants = db.prepare('SELECT * FROM fund_grants ORDER BY deadline ASC').all() as any[];
  return res.json({
    grants: grants.map(g => ({
      ...g,
      criteria: safeParseJson(g.criteria, []),
      supported_disciplines: safeParseJson(g.supported_disciplines, [])
    }))
  });
});

app.post('/api/fund/apply', authenticate, (req: AuthRequest, res: Response) => {
  const { grant_id, project_id, proposal, requested_amount } = req.body;
  if (!grant_id || !project_id || !proposal || !requested_amount) {
    return res.status(400).json({ error: 'Grant ID, project ID, proposal, and amount required' });
  }

  const id = generateId('app');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO fund_applications (id, grant_id, project_id, applicant_id, proposal, requested_amount, status, submitted_at)
    VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?)
  `).run(id, grant_id, project_id, req.user!.id, proposal, parseFloat(requested_amount), now);

  return res.status(201).json({ success: true, applicationId: id });
});

app.get('/api/fund/applications', authenticate, (req: AuthRequest, res: Response) => {
  const apps = db.prepare(`
    SELECT a.*, g.title as grant_title, g.funder_name, p.title as project_title
    FROM fund_applications a
    JOIN fund_grants g ON g.id = a.grant_id
    JOIN projects p ON p.id = a.project_id
    WHERE a.applicant_id = ?
    ORDER BY a.submitted_at DESC
  `).all(req.user!.id);
  return res.json({ applications: apps });
});

// -------------------------------------------------------------
// NOTIFICATIONS
// -------------------------------------------------------------

app.get('/api/notifications', authenticate, (req: AuthRequest, res: Response) => {
  const notifs = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30
  `).all(req.user!.id);
  return res.json({ notifications: notifs });
});

app.put('/api/notifications/:id/read', authenticate, (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  return res.json({ success: true });
});

// -------------------------------------------------------------
// GLOBAL SEARCH
// -------------------------------------------------------------

app.get('/api/search', authenticate, (req: AuthRequest, res: Response) => {
  const q = (req.query.q as string || '').toLowerCase().trim();
  const userId = req.user!.id;
  if (!q) {
    return res.json({ creatives: [], projects: [], library: [], fund: [] });
  }

  const creatives = db.prepare(`
    SELECT u.id, u.name, p.handle, p.avatar_url, p.avatar_public, p.disciplines, p.location, p.location_visibility
    FROM users u
    JOIN profiles p ON p.user_id = u.id
    WHERE (u.name LIKE ? OR p.location LIKE ? OR p.bio LIKE ?)
      AND p.visibility = 'public'
      AND p.approval_status = 'approved'
      AND u.id NOT IN (
        SELECT blocked_id FROM user_blocks WHERE blocker_id = ?
        UNION
        SELECT blocker_id FROM user_blocks WHERE blocked_id = ?
      )
    LIMIT 5
  `).all(`%${q}%`, `%${q}%`, `%${q}%`, userId, userId) as any[];

  const projects = db.prepare(`
    SELECT DISTINCT p.id, p.title, p.project_type, p.status, p.cover_image, p.description
    FROM projects p
    LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
    LEFT JOIN workspace_members wm ON wm.workspace_id = p.workspace_id AND wm.user_id = ?
    WHERE (p.title LIKE ? OR p.description LIKE ?)
      AND (p.visibility = 'public' OR p.created_by = ? OR pm.user_id IS NOT NULL OR wm.user_id IS NOT NULL)
    LIMIT 5
  `).all(userId, userId, `%${q}%`, `%${q}%`, userId);

  const library = db.prepare(`
    SELECT id, title, subtitle, author_name, category, reading_time
    FROM library_posts
    WHERE (title LIKE ? OR content LIKE ?)
    LIMIT 5
  `).all(`%${q}%`, `%${q}%`);

  const fund = db.prepare(`
    SELECT id, title, funder_name, grant_amount, currency, deadline
    FROM fund_grants
    WHERE (title LIKE ? OR description LIKE ?)
    LIMIT 5
  `).all(`%${q}%`, `%${q}%`);

  return res.json({
    creatives: creatives.map(c => ({
      id: c.id,
      name: c.name,
      handle: c.handle,
      avatar_url: c.avatar_public === 0 ? null : c.avatar_url,
      location: c.location_visibility === 0 ? 'Confidential / Decentralized' : c.location,
      disciplines: safeParseJson(c.disciplines, [])
    })),
    projects,
    library,
    fund
  });
});


// Helpers
function safeParseJson(data: any, fallback: any) {
  if (!data) return fallback;
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data);
  } catch {
    return fallback;
  }
}

function parseProfile(p: any) {
  if (!p) return null;
  return {
    ...p,
    portfolio_url: p?.portfolio_url || null,
    offerings: p?.offerings || null,
    disciplines: safeParseJson(p.disciplines, []),
    roles_list: safeParseJson(p.roles_list, []),
    practices: safeParseJson(p.practices, []),
    interests: safeParseJson(p.interests, []),
    selected_works: safeParseJson(p.selected_works, []),
    external_links: safeParseJson(p.external_links, [])
  };
}

interface MatchReason {
  category: string;
  score: string;
  detail: string;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'what', 'can', 'you',
  'want', 'offer', 'seeking', 'looking', 'open', 'project', 'projects', 'independent',
  'collaboration', 'collaborations', 'cross', 'disciplinary', 'work', 'works', 'working',
  'make', 'making', 'help', 'someone', 'people', 'creative', 'creatives', 'good', 'new',
  'things', 'all', 'any', 'some', 'interested', 'interests', 'experience', 'experienced',
  'practice', 'practices', 'craft', 'medium', 'field', 'area', 'based', 'time', 'like',
  'together', 'also', 'have', 'been', 'about', 'more', 'both', 'will', 'just', 'such'
]);

function extractKeywords(text: string): string[] {
  if (!text) return [];
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));
}

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Craft alias groups for matching intentions to disciplines and offerings
const CRAFT_ALIASES: Record<string, string[]> = {
  'music': ['musician', 'sound artist', 'sound designer', 'composer', 'songwriting', 'audio', 'producer', 'score', 'scoring'],
  'musician': ['music', 'sound artist', 'sound designer', 'composer', 'songwriting', 'vocalist', 'producer', 'instrumentalist'],
  'sound artist': ['music', 'musician', 'sound designer', 'composer', 'audio', 'sound design', 'sound'],
  'sound designer': ['sound artist', 'sound design', 'sound', 'audio', 'composer', 'music', 'foley'],
  'producer': ['music producer', 'film producer', 'producer', 'production', 'audio engineer', 'mixing'],
  'filmmaker': ['director', 'cinema', 'film', 'filmmaking', 'video', 'cinematographer', 'editor', 'screenwriter'],
  'director': ['filmmaker', 'film', 'cinema', 'directing', 'cinematographer', 'screenwriter'],
  'cinematographer': ['camera', 'dop', 'lighting', 'cinematography', 'videographer', 'director of photography'],
  'writer': ['screenwriter', 'screenplay', 'script', 'scriptwriting', 'author', 'poet', 'writing'],
  'screenwriter': ['writer', 'screenplay', 'script', 'scriptwriting', 'script writing', 'story'],
  'editor': ['video editing', 'film editor', 'post production', 'colorist', 'editing'],
  'creative coder': ['coding', 'code', 'software', 'generative art', 'interactive', 'shader', 'developer', 'web'],
  'visual artist': ['painter', 'sculptor', 'printmaker', 'illustrator', 'art', 'artist', 'installation'],
  'ceramicist': ['ceramics', 'pottery', 'clay', 'sculptor'],
  'sculptor': ['sculpture', 'ceramicist', 'spatial designer', 'installation'],
  'architect': ['architecture', 'spatial design', 'set design', 'interior design'],
  'photographer': ['photography', 'photo', 'darkroom', 'portrait', 'camera']
};

// Check if a skill or role is mentioned in text
function matchesCraftNeed(needText: string, offerText: string, disciplines: string[]): string | null {
  const needWords = extractKeywords(needText);
  if (needWords.length === 0) return null;

  // Check against disciplines
  for (const disc of disciplines) {
    const discLower = disc.toLowerCase();
    if (needWords.some(w => discLower.includes(w) || w.includes(discLower))) {
      return disc;
    }
    const aliases = CRAFT_ALIASES[discLower] || [];
    for (const alias of aliases) {
      if (needWords.some(w => alias.includes(w) || w.includes(alias))) {
        return `${disc} (${alias})`;
      }
    }
  }

  // Check against offering words
  const offerWords = extractKeywords(offerText);
  for (const nw of needWords) {
    for (const ow of offerWords) {
      if (nw === ow || (nw.length >= 4 && (ow.includes(nw) || nw.includes(ow)))) {
        return ow;
      }
    }
  }

  return null;
}

function calculateCompatibility(userProfile: any, targetProfile: any): {
  match_percentage: number;
  match_badge: string;
  match_type: 'peer' | 'complementary' | 'inquiry';
  synergy_label: string;
  match_reasons: MatchReason[];
} | null {
  const userDiscs: string[] = (userProfile?.disciplines || []).map((d: string) => String(d).toLowerCase().trim());
  const targetDiscs: string[] = (targetProfile?.disciplines || []).map((d: string) => String(d).toLowerCase().trim());

  const activeUserDiscs = userDiscs.length > 0 ? userDiscs : ['creative'];
  const activeTargetDiscs = targetDiscs.length > 0 ? targetDiscs : ['creative'];

  const userOffer: string = String(userProfile?.offerings || '').toLowerCase();
  const targetOffer: string = String(targetProfile?.offerings || '').toLowerCase();

  const userSeek: string = String(userProfile?.collaboration_interests || '').toLowerCase();
  const targetSeek: string = String(targetProfile?.collaboration_interests || '').toLowerCase();

  const userCity: string = String(userProfile?.location || '').toLowerCase();
  const targetCity: string = String(targetProfile?.location || '').toLowerCase();
  const userCountry: string = String(userProfile?.country || '').toLowerCase();
  const targetCountry: string = String(targetProfile?.country || '').toLowerCase();

  // Strict cross-production studio complement pairs (only undeniable industry production workflows)
  const crossSynergies: Record<string, string[]> = {
    'filmmaker': ['cinematographer', 'sound designer', 'composer', 'screenwriter', 'editor', 'colorist', 'producer', 'actor'],
    'director': ['cinematographer', 'sound designer', 'composer', 'screenwriter', 'editor', 'producer', 'actor'],
    'cinematographer': ['director', 'filmmaker', 'editor', 'lighting designer', 'colorist'],
    'musician': ['producer', 'audio engineer', 'mixing', 'mastering', 'vocalist', 'songwriter'],
    'sound artist': ['sound designer', 'composer', 'filmmaker', 'audio engineer'],
    'sound designer': ['filmmaker', 'director', 'game developer', 'animator', 'editor'],
    'composer': ['filmmaker', 'director', 'musician', 'orchestrator'],
    'writer': ['director', 'filmmaker', 'screenwriter', 'publisher', 'editor'],
    'screenwriter': ['director', 'filmmaker', 'producer'],
    'visual artist': ['sculptor', 'ceramicist', 'curator', 'gallerist'],
    'photographer': ['art director', 'publisher', 'magazine', 'fashion designer'],
    'creative coder': ['creative coder'],
    'ceramicist': ['sculptor', 'architect'],
    'sculptor': ['ceramicist', 'architect'],
    'architect': ['sculptor', 'ceramicist', 'interior designer', 'spatial designer']
  };

  // -------------------------------------------------------------
  // STEP 1: WHAT THEY WANT VS WHAT YOU CAN OFFER (PRIMARY FACTOR - UP TO 60%)
  // -------------------------------------------------------------
  const reasons: MatchReason[] = [];
  let offerNeedScore = 0;

  // Check if target offers what user seeks
  const targetFulfillsUser = matchesCraftNeed(userSeek, targetOffer, activeTargetDiscs);
  if (targetFulfillsUser) {
    offerNeedScore += 30;
    reasons.push({
      category: 'They Offer What You Seek',
      score: '+30%',
      detail: `They offer "${targetFulfillsUser}", directly matching your collaboration inquiry`
    });
  }

  // Check if user offers what target seeks
  const userFulfillsTarget = matchesCraftNeed(targetSeek, userOffer, activeUserDiscs);
  if (userFulfillsTarget) {
    offerNeedScore += 30;
    reasons.push({
      category: 'You Offer What They Seek',
      score: '+30%',
      detail: `Your craft and offerings fulfill what they are actively looking for: "${userFulfillsTarget}"`
    });
  }

  // -------------------------------------------------------------
  // STEP 2: DISCIPLINE SYNERGY (UP TO 20%)
  // -------------------------------------------------------------
  let disciplineScore = 0;
  let matchType: 'peer' | 'complementary' | 'inquiry' | null = null;
  let matchBadge = '';
  let crossLabel = '';

  // Check Peer Craft (Both in the same exact discipline)
  const shared = activeUserDiscs.filter(ud => activeTargetDiscs.some(td => td.includes(ud) || ud.includes(td)));
  if (shared.length > 0) {
    matchType = 'peer';
    matchBadge = 'PEER CRAFT';
    crossLabel = `Shared Medium: ${shared.map(capitalize).join(', ')}`;
    disciplineScore = 20;
    reasons.push({
      category: 'Main Discipline: Peer Craft',
      score: '+20%',
      detail: `Both practitioners work in ${shared.map(capitalize).join(', ')} (peer studio alliance)`
    });
  }

  // Check Complementary Production Craft (Natural studio pairings)
  if (!matchType) {
    for (const ud of activeUserDiscs) {
      const complementaries = crossSynergies[ud] || [];
      for (const td of activeTargetDiscs) {
        if (complementaries.some(c => td.includes(c) || c.includes(td))) {
          matchType = 'complementary';
          matchBadge = 'COMPLEMENTARY CRAFT';
          crossLabel = `${capitalize(ud)} × ${capitalize(td)}`;
          disciplineScore = 15;
          reasons.push({
            category: 'Main Discipline: Complementary Craft',
            score: '+15%',
            detail: `${crossLabel} (recognized production workflow pairing)`
          });
          break;
        }
      }
      if (matchType) break;
    }
  }

  // If there's an explicit offer/need match across crafts, mark as Project Collaborator
  if (!matchType && (targetFulfillsUser || userFulfillsTarget)) {
    matchType = 'inquiry';
    matchBadge = 'PROJECT COLLABORATOR';
    crossLabel = `${capitalize(activeUserDiscs[0])} → ${capitalize(activeTargetDiscs[0])}`;
    disciplineScore = 10;
    reasons.push({
      category: 'Project Collaboration Aligned',
      score: '+10%',
      detail: 'Stated project needs and offerings match across disciplines'
    });
  }

  // -------------------------------------------------------------
  // STRICT REJECTION: SENSELESS MATCH FILTER
  // If NEITHER person's inquiry is satisfied, AND they are NOT
  // in peer craft, AND they are NOT in complementary production craft:
  // REJECT IMMEDIATELY! (Zero match, do not show on map)
  // -------------------------------------------------------------
  if (!matchType && !targetFulfillsUser && !userFulfillsTarget) {
    return null;
  }

  // -------------------------------------------------------------
  // STEP 3: AREA & LOCATION PROXIMITY (SECONDARY FACTOR - UP TO 20%)
  // -------------------------------------------------------------
  let locationScore = 0;
  if (userCity && targetCity && (userCity.includes(targetCity) || targetCity.includes(userCity))) {
    locationScore = 20;
    reasons.push({
      category: 'Base Area: Same City',
      score: '+20%',
      detail: `Both based in ${capitalize(userProfile?.location || 'City')} (enables physical studio sessions and shared production)`
    });
  } else if (userCountry && targetCountry && (userCountry.includes(targetCountry) || targetCountry.includes(userCountry))) {
    locationScore = 10;
    reasons.push({
      category: 'Regional Area: Same Country',
      score: '+10%',
      detail: `Both located in ${capitalize(userProfile?.country || 'Region')} (regional access)`
    });
  } else {
    locationScore = 5;
    reasons.push({
      category: 'Area: Global Exchange',
      score: '+5%',
      detail: 'Remote production and digital studio exchange'
    });
  }

  const totalPoints = offerNeedScore + disciplineScore + locationScore;
  const finalPercentage = Math.min(100, Math.max(30, Math.round(totalPoints)));

  return {
    match_percentage: finalPercentage,
    match_badge: matchBadge || 'CRAFT ALLY',
    match_type: matchType || 'inquiry',
    synergy_label: crossLabel || `${capitalize(activeUserDiscs[0])} × ${capitalize(activeTargetDiscs[0])}`,
    match_reasons: reasons
  };
}

// -------------------------------------------------------------
// ADMINISTRATIVE CURATION DESK & APPLICATION MANAGEMENT
// -------------------------------------------------------------

const ADMIN_PASSKEY = WINDERVALE_ADMIN_KEY;

function requireAdmin(req: Request, res: Response, next: () => void) {
  if (!isAllowedAdminHost(req)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const key = req.headers['x-admin-key'];
  if (!isValidAdminPasskey(key)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid administrative curation passkey' });
  }
  next();
}

// Verify admin passkey alias (/api/admin/verify-key; /api/admin/verify is registered above with adminRateLimiter)
app.post('/api/admin/verify-key', adminRateLimiter, (req: Request, res: Response) => {
  if (!isAllowedAdminHost(req)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const { adminKey } = req.body;
  if (isValidAdminPasskey(adminKey)) {
    return res.json({ success: true, valid: true, message: 'Administrative access granted' });
  }
  return res.status(401).json({ error: 'Invalid administrative passkey', valid: false });
});

// View all applications with filtering and search
app.get('/api/admin/applications', requireAdmin, (req: Request, res: Response) => {
  try {
    const status = (req.query.status as string) || 'all';
    const search = (req.query.search as string || '').toLowerCase().trim();

    let query = `
      SELECT 
        u.id as user_id,
        u.email,
        u.name,
        u.role,
        u.email_verified,
        u.created_at as registered_at,
        p.display_name,
        p.handle,
        p.avatar_url,
        p.avatar_public,
        p.location,
        p.country,
        p.latitude,
        p.longitude,
        p.bio,
        p.disciplines,
        p.practices,
        p.offerings,
        p.collaboration_interests,
        p.portfolio_url,
        p.selected_works,
        p.id_document_url,
        p.id_document_type,
        p.id_verification_status,
        p.approval_status,
        p.verification_status,
        p.verification_submitted_at,
        p.rejection_reason,
        p.reviewed_at,
        p.reviewed_by,
        p.updated_at
      FROM users u
      LEFT JOIN profiles p ON u.id = p.user_id
      WHERE u.role != 'admin'
    `;

    const params: any[] = [];

    if (status !== 'all') {
      query += ` AND p.approval_status = ?`;
      params.push(status);
    }

    if (search) {
      query += ` AND (
        LOWER(u.name) LIKE ? OR
        LOWER(u.email) LIKE ? OR
        LOWER(p.location) LIKE ? OR
        LOWER(p.disciplines) LIKE ? OR
        LOWER(p.offerings) LIKE ?
      )`;
      const wild = `%${search}%`;
      params.push(wild, wild, wild, wild, wild);
    }

    query += ` ORDER BY u.created_at DESC`;

    const rows = db.prepare(query).all(...params) as any[];

    // Fetch legal acceptances and pending password reset flag for each applicant
    const acceptancesStmt = db.prepare(`
      SELECT doc_type, doc_version, accepted_at
      FROM legal_acceptances
      WHERE user_id = ?
    `);
    const resetReqStmt = db.prepare(`
      SELECT id, provider, status, created_at
      FROM password_reset_requests
      WHERE user_id = ? AND status = 'requested'
      ORDER BY created_at DESC
      LIMIT 1
    `);

    const applications = rows.map(r => {
      let disciplines: string[] = [];
      let practices: string[] = [];
      let selectedWorks: any[] = [];

      try { disciplines = JSON.parse(r.disciplines || '[]'); } catch {}
      try { practices = JSON.parse(r.practices || '[]'); } catch {}
      try { selectedWorks = JSON.parse(r.selected_works || '[]'); } catch {}

      const acceptances = acceptancesStmt.all(r.user_id);
      let pendingReset: any = null;
      try { pendingReset = resetReqStmt.get(r.user_id) || null; } catch {}

      return {
        ...r,
        disciplines,
        practices,
        selected_works: selectedWorks,
        acceptances,
        pending_reset_request: pendingReset
      };
    });

    return res.json({ applications });
  } catch (err: any) {
    console.error('Error fetching applications:', err);
    return res.status(500).json({ error: 'Failed to retrieve applications' });
  }
});

// Application Stats
app.get('/api/admin/stats', requireAdmin, (req: Request, res: Response) => {
  try {
    const totalUsers = (db.prepare("SELECT count(*) as c FROM users WHERE role != 'admin'").get() as any).c;
    const pending = (db.prepare("SELECT count(*) as c FROM profiles WHERE approval_status = 'pending'").get() as any).c;
    const approved = (db.prepare("SELECT count(*) as c FROM profiles WHERE approval_status = 'approved'").get() as any).c;
    const rejected = (db.prepare("SELECT count(*) as c FROM profiles WHERE approval_status = 'rejected'").get() as any).c;
    const totalProjects = (db.prepare("SELECT count(*) as c FROM projects").get() as any).c;

    return res.json({
      stats: {
        total_applications: totalUsers,
        pending,
        approved,
        rejected,
        total_projects: totalProjects
      },
      cloud_sync: getCloudSyncDiagnostics(),
      mailer: getMailerDiagnostics()
    });
  } catch (err: any) {
    console.error('Error fetching admin stats:', err);
    return res.status(500).json({ error: 'Failed to retrieve stats' });
  }
});

// Export applications to CSV
app.get('/api/admin/export', adminRateLimiter, requireAdmin, (req: Request, res: Response) => {
  try {
    const rows = db.prepare(`
      SELECT 
        u.id as user_id,
        u.name,
        u.email,
        u.created_at as registered_at,
        p.location,
        p.country,
        p.disciplines,
        p.offerings,
        p.collaboration_interests,
        p.portfolio_url,
        p.id_document_type,
        p.approval_status,
        p.reviewed_at
      FROM users u
      LEFT JOIN profiles p ON u.id = p.user_id
      ORDER BY u.created_at DESC
    `).all() as any[];

    let csv = 'User ID,Name,Email,Registered At,Location,Country,Disciplines,Offerings,Collaboration Seeking,Portfolio URL,ID Document Type,Approval Status,Reviewed At\n';

    for (const r of rows) {
      let discs = '';
      try { discs = JSON.parse(r.disciplines || '[]').join('; '); } catch { discs = r.disciplines || ''; }

      const sanitize = (val: string | null | undefined) => {
        if (!val) return '""';
        return `"${String(val).replace(/"/g, '""').replace(/\n/g, ' ')}"`;
      };

      csv += [
        sanitize(r.user_id),
        sanitize(r.name),
        sanitize(r.email),
        sanitize(r.registered_at),
        sanitize(r.location),
        sanitize(r.country),
        sanitize(discs),
        sanitize(r.offerings),
        sanitize(r.collaboration_interests),
        sanitize(r.portfolio_url),
        sanitize(r.id_document_type),
        sanitize(r.approval_status),
        sanitize(r.reviewed_at)
      ].join(',') + '\n';
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="windervale_applications_${Date.now()}.csv"`);
    return res.send(csv);
  } catch (err: any) {
    console.error('Error exporting applications CSV:', err);
    return res.status(500).json({ error: 'Failed to export applications' });
  }
});

// Serve frontend assets from dist in production
const candidateDistDirs = [
  path.resolve(process.cwd(), 'dist'),
  path.resolve(__dirname, '../dist'),
  path.resolve(__dirname, 'dist')
];

const distDir = candidateDistDirs.find(d => fs.existsSync(path.join(d, 'index.html')));

if (distDir) {
  console.log(`[WINDERVALE] Serving static production bundle from: ${distDir}`);
  app.use(express.static(distDir));
  // Express 5 compatible SPA fallback middleware
  app.use((req: Request, res: Response, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  console.warn('[WINDERVALE WARNING] No production dist directory found. Checked:', candidateDistDirs);
  app.get('/', (_req: Request, res: Response) => {
    res.status(200).send(`
      <!DOCTYPE html>
      <html>
        <head><title>Windervale - Initializing</title></head>
        <body style="background:#0a0a0c;color:#f3efe6;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
          <div style="text-align:center;">
            <h1 style="letter-spacing:0.2em;text-transform:uppercase;">Windervale</h1>
            <p style="color:#888;">Compiling production assets... Please refresh in a moment.</p>
          </div>
        </body>
      </html>
    `);
  });
}

const listenPort = Number(process.env.PORT) || 3001;
const server = app.listen(listenPort, '0.0.0.0', () => {
  console.log(`[WINDERVALE API] Creative Operating Environment Server running on 0.0.0.0:${listenPort}`);
  if (isCloudSyncEnabled()) {
    console.log('[WINDERVALE CLOUD SYNC] Real-time private GitHub cloud persistence ACTIVE ($0/mo permanent storage).');
  }
});

// Flush pending DB snapshot cleanly if Render spins down or restarts container
const handleShutdown = async (signal: string) => {
  console.log(`[WINDERVALE] Received ${signal} - flushing cloud persistence...`);
  try {
    if (isCloudSyncEnabled()) {
      await flushDatabaseCloudSync();
    }
  } catch {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};

process.on('SIGTERM', () => void handleShutdown('SIGTERM'));
process.on('SIGINT', () => void handleShutdown('SIGINT'));

