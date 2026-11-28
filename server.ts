import 'dotenv/config';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import webpush from 'web-push';
import {
  hydratePlatformStoreFromCloud,
  saveUserToCloudImmediate,
  savePostToCloudImmediate,
  saveFriendMutationToCloudImmediate,
  saveConversationAndMessagesToCloudImmediate,
  saveMediaBinaryToCloud,
  readMediaBinaryFromCloud,
  deleteMediaBinaryFromCloud,
  refreshUsersFromCloud,
  refreshPlatformDeltaFromCloud,
  findCloudUserByLookupKey,
  readCloudUserById,
  releaseUserLookupIndex,
  scheduleCloudPlatformSync,
  getServerCloudWriteQuotaResetAtMs,
} from './server/firestoreStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SOLE_SUPER_ADMIN_EMAIL = 'itbloggerbd24@gmail.com';
const SOLE_SUPER_ADMIN_ID = 'user_1793188006019';
const SERVER_BUILD_ID = `juktora_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

function convertBengaliDigitsToAscii(input: string): string {
  if (!input) return '';
  const bengaliDigits = '০১২৩৪৫৬৭৮৯';
  let converted = '';
  for (const ch of input) {
    const idx = bengaliDigits.indexOf(ch);
    converted += idx !== -1 ? String(idx) : ch;
  }
  return converted;
}

function normalizeDigits(input: string): string {
  return convertBengaliDigitsToAscii(input).replace(/\D/g, '');
}

function normalizePhoneCore(digits: string): string {
  if (!digits) return '';
  let d = digits;
  if (d.startsWith('880') && d.length >= 13) {
    d = d.slice(2);
  }
  // Rocket accounts sometimes append a 12th check digit after the 11-digit mobile number
  if (d.length === 12 && d.startsWith('01')) {
    return d.slice(0, 11);
  }
  return d;
}

function canonicalizeUserPhone(raw: string): string {
  const ascii = convertBengaliDigitsToAscii(raw || '').trim();
  if (!ascii || ascii.includes('@') || /[a-zA-Z]/.test(ascii)) return '';
  const compact = ascii.replace(/[\s\-().]/g, '');
  if (!/^\+?[0-9]{8,15}$/.test(compact)) return '';
  const digitsOnly = compact.replace(/^\+/, '');
  // Canonicalize Bangladesh mobile numbers (+8801XXXXXXXXX / 8801XXXXXXXXX / 1XXXXXXXXX -> 01XXXXXXXXX)
  if (digitsOnly.startsWith('8801') && digitsOnly.length === 13) {
    return digitsOnly.slice(2);
  }
  if (/^1[3-9][0-9]{8}$/.test(digitsOnly)) {
    return `0${digitsOnly}`;
  }
  if (compact.startsWith('+') && !digitsOnly.startsWith('01')) {
    return `+${digitsOnly}`;
  }
  return digitsOnly;
}

function normalizeUserHandle(raw: string): string {
  return convertBengaliDigitsToAscii(raw || '')
    .trim()
    .replace(/^@+\s*/, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9._]/g, '');
}

const SCRYPT_PREFIX = 'scrypt1$';
const PBKDF2_PREFIX = 'pbkdf2v1$';
const PBKDF2_ITERATIONS = 100_000;

function isScryptHash(val?: string): boolean {
  return (
    typeof val === 'string' &&
    (val.startsWith(SCRYPT_PREFIX) || val.startsWith(PBKDF2_PREFIX))
  );
}

function hashPasswordScrypt(rawPass: string): string {
  const clean = String(rawPass || '').trim();
  if (!clean) return '';
  if (isScryptHash(clean)) return clean;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(clean, salt, PBKDF2_ITERATIONS, 32, 'sha256')
    .toString('hex');
  return `${PBKDF2_PREFIX}${salt}$${derived}`;
}

function verifyPasswordScrypt(inputPass: string, storedPass?: string): boolean {
  if (!storedPass) return true;
  const cleanInput = String(inputPass || '').trim();
  if (!cleanInput) return false;
  if (storedPass.startsWith(SCRYPT_PREFIX)) {
    const body = storedPass.slice(SCRYPT_PREFIX.length);
    const sep = body.indexOf('$');
    if (sep === -1) return false;
    const salt = body.slice(0, sep);
    const expectedHex = body.slice(sep + 1);
    try {
      const actualBuf = crypto.scryptSync(cleanInput, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
  if (storedPass.startsWith(PBKDF2_PREFIX)) {
    const body = storedPass.slice(PBKDF2_PREFIX.length);
    const sep = body.indexOf('$');
    if (sep === -1) return false;
    const salt = body.slice(0, sep);
    const expectedHex = body.slice(sep + 1);
    try {
      const actualBuf = crypto.pbkdf2Sync(cleanInput, salt, PBKDF2_ITERATIONS, 32, 'sha256');
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
  // Constant-time legacy fallback before auto-upgrading to hashed format
  const a = Buffer.from(cleanInput, 'utf8');
  const b = Buffer.from(String(storedPass), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function toPublicUser(raw: any, viewerId?: string, viewerIsAdmin = false): any {
  if (!raw || typeof raw !== 'object') return raw;
  const { password: _hiddenPassword, pushSubscriptions: _hiddenPushSubs, ...publicFields } = raw;
  // Zero-leak privacy: strip private email & phone from public directory responses unless owner or verified admin
  if (!viewerIsAdmin && (!viewerId || viewerId !== raw.id)) {
    delete publicFields.email;
    delete publicFields.phone;
  }
  return publicFields;
}

function sendCompressedJson(req: Request, res: Response, payload: unknown) {
  const jsonStr = JSON.stringify(payload);
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Vary', 'Accept-Encoding, X-Juktora-Viewer');
  if (acceptEnc.includes('gzip') && jsonStr.length > 1024) {
    try {
      const gz = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 6 });
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(gz.length));
      res.status(200).end(gz);
      return;
    } catch {}
  }
  res.status(200).send(jsonStr);
}

const LEGACY_DEMO_USER_IDS = new Set([
  'user_admin_1',
  'user_1',
  'user_2',
  'user_3',
  'user_4',
  'user_5',
  'user_6',
  'e2e_user_a',
  'e2e_user_b',
]);
const LEGACY_DEMO_POST_IDS = new Set(['post_1', 'post_2', 'post_3', 'post_4']);
const LEGACY_DEMO_GROUP_IDS = new Set(['group_1', 'group_2']);

interface PlatformStoreData {
  users: Record<string, any>;
  posts: Record<string, any>;
  deletedPostIds: string[];
  stories: Record<string, any>;
  groups: Record<string, any>;
  deletedGroupIds: string[];
  pages: Record<string, any>;
  deletedPageIds: string[];
  events: Record<string, any>;
  deletedEventIds: string[];
  marketplace: Record<string, any>;
  deletedMarketplaceIds: string[];
  conversations: Record<string, any>;
  messages: Record<string, any[]>;
  notifications: Record<string, any>;
  tvSubscriptions: Record<string, any>;
  tvFavorites: Record<string, string[]>;
  mailAccounts: Record<string, any>;
  mailMessages: Record<string, any>;
  messengerSessions: Record<string, any[]>;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const STORE_FILE = path.join(DATA_DIR, 'juktora-platform-store.json');
const LEGACY_STORE_FILE = path.join(path.resolve(__dirname, '.cache'), 'juktora-platform-store-v4.json');

function ensureMediaDir() {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function extensionFromMime(mimeType: string, preferredName = ''): string {
  const m = (mimeType || '').toLowerCase();
  const lowerName = (preferredName || '').toLowerCase();
  if (m.includes('zip') || lowerName.endsWith('.zip')) return 'zip';
  if (m.includes('pdf') || lowerName.endsWith('.pdf')) return 'pdf';
  if (m.includes('webm') || lowerName.endsWith('.webm')) return 'webm';
  if (m.includes('quicktime') || m.includes('mov') || lowerName.endsWith('.mov')) return 'mov';
  if (m.includes('ogg')) return m.startsWith('audio/') ? 'ogg' : 'ogv';
  if (m.includes('mpeg') || m.includes('mp3') || lowerName.endsWith('.mp3')) return 'mp3';
  if (m.includes('wav') || lowerName.endsWith('.wav')) return 'wav';
  if (m.includes('mp4') || lowerName.endsWith('.mp4') || lowerName.endsWith('.m4v')) return 'mp4';
  if (m.includes('png') || lowerName.endsWith('.png')) return 'png';
  if (m.includes('webp') || lowerName.endsWith('.webp')) return 'webp';
  if (m.includes('gif') || lowerName.endsWith('.gif')) return 'gif';
  if (m.includes('avif') || lowerName.endsWith('.avif')) return 'avif';
  if (m.includes('heic') || lowerName.endsWith('.heic')) return 'heic';
  if (m.includes('svg') || lowerName.endsWith('.svg')) return 'svg';
  if (m.includes('jpeg') || m.includes('jpg') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'jpg';
  if (m.startsWith('image/')) return 'jpg';
  if (m.startsWith('video/')) return 'mp4';
  if (m.startsWith('audio/')) return 'mp3';
  return 'bin';
}

function mimeFromExtension(mediaId: string): string {
  const lower = mediaId.toLowerCase();
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.ogv')) return 'video/ogg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  return 'video/mp4';
}

function persistLocalMediaFile(mediaId: string, mimeType: string, buf: Buffer) {
  ensureMediaDir();
  const filePath = path.join(MEDIA_DIR, mediaId);
  const metaPath = path.join(MEDIA_DIR, `${mediaId}.meta.json`);
  fs.writeFileSync(filePath, buf);
  fs.writeFileSync(
    metaPath,
    JSON.stringify({ mediaId, mimeType, size: buf.length, createdAt: Date.now() }),
    'utf-8'
  );
}

function convertPostInlineMediaToDiskUrl(post: Record<string, any>): boolean {
  if (!post || typeof post.mediaUrl !== 'string') return false;
  if (!post.mediaUrl.startsWith('data:video/') && !post.mediaUrl.startsWith('data:image/')) {
    return false;
  }
  const commaIdx = post.mediaUrl.indexOf(',');
  if (commaIdx === -1) return false;
  const header = post.mediaUrl.slice(5, commaIdx);
  const mimeType = header.split(';')[0] || (post.mediaUrl.startsWith('data:image/') ? 'image/jpeg' : 'video/mp4');
  const b64 = post.mediaUrl.slice(commaIdx + 1);
  try {
    const buf = Buffer.from(b64, 'base64');
    if (buf.length === 0) return false;
    const ext = extensionFromMime(mimeType);
    const prefix = mimeType.startsWith('image/') ? 'img' : 'vid';
    const safePostSuffix = String(post.id || Date.now())
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(-18);
    const mediaId = `${prefix}_${safePostSuffix}.${ext}`;
    persistLocalMediaFile(mediaId, mimeType, buf);
    void saveMediaBinaryToCloud(mediaId, mimeType, buf);
    post.mediaUrl = `/api/media/${mediaId}`;
    post.updatedAtMs = Math.max(Number(post.updatedAtMs) || 0, Date.now());
    return true;
  } catch {
    return false;
  }
}

async function migrateInlineBase64PostMedia(store: PlatformStoreData): Promise<boolean> {
  let migrated = false;
  for (const [pid, post] of Object.entries(store.posts)) {
    if (!post) continue;
    // Remove corrupted empty-media video stubs from old quota overflows
    if (post.mediaType === 'video' && (!post.mediaUrl || !String(post.mediaUrl).trim())) {
      delete store.posts[pid];
      if (!store.deletedPostIds.includes(pid)) {
        store.deletedPostIds.push(pid);
      }
      migrated = true;
      continue;
    }
    if (convertPostInlineMediaToDiskUrl(post)) {
      migrated = true;
    }
  }
  return migrated;
}

function createEmptyStore(): PlatformStoreData {
  return {
    users: {},
    posts: {},
    deletedPostIds: [],
    stories: {},
    groups: {},
    deletedGroupIds: [],
    pages: {},
    deletedPageIds: [],
    events: {},
    deletedEventIds: [],
    marketplace: {},
    deletedMarketplaceIds: [],
    conversations: {},
    messages: {},
    notifications: {},
    tvSubscriptions: {},
    tvFavorites: {},
    mailAccounts: {},
    mailMessages: {},
    messengerSessions: {},
  };
}

function sanitizeServerUser(raw: any): any | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  if (LEGACY_DEMO_USER_IDS.has(raw.id)) return null;

  const cleanName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Juktora User';
  let uname = typeof raw.username === 'string' ? raw.username.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '') : '';
  if (!uname) {
    const emailPrefix = typeof raw.email === 'string' && raw.email.includes('@')
      ? raw.email.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '_')
      : '';
    const nameSlug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const idSuffix = raw.id.replace(/[^0-9]/g, '').slice(-4) || 'user';
    uname = emailPrefix.length >= 3 ? emailPrefix.slice(0, 22) : nameSlug.length >= 3 ? `${nameSlug.slice(0, 18)}${idSuffix}` : `user_${idSuffix}`;
  }

  let createdAtIso = typeof raw.createdAtIso === 'string' && raw.createdAtIso ? raw.createdAtIso : '';
  if (!createdAtIso) {
    const tsMatch = raw.id.match(/^user_(\d{10,15})/);
    if (tsMatch) {
      const ms = Number(tsMatch[1]);
      if (Number.isFinite(ms) && ms > 1_600_000_000_000) {
        createdAtIso = new Date(ms).toISOString();
      }
    }
    if (!createdAtIso) {
      createdAtIso = new Date().toISOString();
    }
  }

  const lowerEmail = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const isSoleSuperAdmin =
    raw.id === SOLE_SUPER_ADMIN_ID || (Boolean(lowerEmail) && lowerEmail === SOLE_SUPER_ADMIN_EMAIL);

  let resolvedRole: 'admin' | 'user' = raw.role === 'admin' ? 'admin' : 'user';
  let resolvedAdminRole: string | undefined =
    typeof raw.adminRole === 'string' && raw.adminRole ? raw.adminRole : undefined;

  if (isSoleSuperAdmin) {
    resolvedRole = 'admin';
    resolvedAdminRole = 'super_admin';
  } else if (resolvedAdminRole === 'super_admin' || (resolvedRole === 'admin' && !resolvedAdminRole)) {
    resolvedRole = 'user';
    resolvedAdminRole = undefined;
  }

  const sanitized: Record<string, any> = {
    ...raw,
    name: cleanName,
    username: uname,
    createdAtIso,
    role: resolvedRole,
    friendIds: Array.isArray(raw.friendIds) ? raw.friendIds : [],
    pendingIncomingRequestIds: Array.isArray(raw.pendingIncomingRequestIds) ? raw.pendingIncomingRequestIds : [],
    pendingOutgoingRequestIds: Array.isArray(raw.pendingOutgoingRequestIds) ? raw.pendingOutgoingRequestIds : [],
    ignoredProfileIds: Array.isArray(raw.ignoredProfileIds) ? raw.ignoredProfileIds : [],
    ignoredByUserIds: Array.isArray(raw.ignoredByUserIds) ? raw.ignoredByUserIds : [],
    messengerIgnoredUserIds: Array.isArray(raw.messengerIgnoredUserIds) ? raw.messengerIgnoredUserIds : [],
    updatedAtMs: typeof raw.updatedAtMs === 'number' && raw.updatedAtMs > 0 ? raw.updatedAtMs : Date.now(),
  };

  if (resolvedAdminRole) {
    sanitized.adminRole = resolvedAdminRole;
  } else {
    delete sanitized.adminRole;
  }

  return sanitized;
}

function loadPlatformStore(): PlatformStoreData {
  try {
    const candidateFile = fs.existsSync(STORE_FILE)
      ? STORE_FILE
      : fs.existsSync(LEGACY_STORE_FILE)
      ? LEGACY_STORE_FILE
      : '';
    if (candidateFile) {
      const raw = fs.readFileSync(candidateFile, 'utf-8');
      const parsed = JSON.parse(raw);
      const store = createEmptyStore();
      if (parsed && typeof parsed === 'object') {
        if (parsed.users && typeof parsed.users === 'object') {
          for (const [id, u] of Object.entries(parsed.users)) {
            const clean = sanitizeServerUser(u);
            if (clean && !LEGACY_DEMO_USER_IDS.has(id)) {
              store.users[clean.id] = clean;
            }
          }
        }
        if (Array.isArray(parsed.deletedPostIds)) {
          store.deletedPostIds = parsed.deletedPostIds.filter((id: any) => typeof id === 'string');
        }
        const deletedSet = new Set(store.deletedPostIds);
        if (parsed.posts && typeof parsed.posts === 'object') {
          for (const [id, p] of Object.entries(parsed.posts as Record<string, any>)) {
            if (
              p &&
              p.id &&
              !LEGACY_DEMO_POST_IDS.has(id) &&
              !LEGACY_DEMO_USER_IDS.has(p.authorId) &&
              !deletedSet.has(id) &&
              !(p.mediaType === 'video' && (!p.mediaUrl || !String(p.mediaUrl).trim()))
            ) {
              store.posts[id] = p;
            }
          }
        }
        if (Array.isArray(parsed.deletedGroupIds)) {
          store.deletedGroupIds = parsed.deletedGroupIds.filter((id: any) => typeof id === 'string');
        }
        if (Array.isArray(parsed.deletedPageIds)) {
          store.deletedPageIds = parsed.deletedPageIds.filter((id: any) => typeof id === 'string');
        }
        if (Array.isArray(parsed.deletedEventIds)) {
          store.deletedEventIds = parsed.deletedEventIds.filter((id: any) => typeof id === 'string');
        }
        if (Array.isArray(parsed.deletedMarketplaceIds)) {
          store.deletedMarketplaceIds = parsed.deletedMarketplaceIds.filter((id: any) => typeof id === 'string');
        }
        const deletedGroupSet = new Set(store.deletedGroupIds);
        if (parsed.groups && typeof parsed.groups === 'object') {
          for (const [id, g] of Object.entries(parsed.groups as Record<string, any>)) {
            if (g && g.id && !LEGACY_DEMO_GROUP_IDS.has(id) && !deletedGroupSet.has(id)) {
              store.groups[id] = g;
            }
          }
        }
        for (const col of [
          'stories',
          'pages',
          'events',
          'marketplace',
          'conversations',
          'notifications',
          'tvSubscriptions',
          'tvFavorites',
          'mailAccounts',
          'mailMessages',
          'messengerSessions',
        ] as const) {
          if (parsed[col] && typeof parsed[col] === 'object') {
            store[col] = { ...parsed[col] };
          }
        }
        for (const id of store.deletedPageIds) delete store.pages[id];
        for (const id of store.deletedEventIds) delete store.events[id];
        for (const id of store.deletedMarketplaceIds) delete store.marketplace[id];
        if (parsed.messages && typeof parsed.messages === 'object') {
          store.messages = { ...parsed.messages };
        }
      }
      return store;
    }
  } catch (err) {
    console.error('Failed to load platform store:', err);
  }
  return createEmptyStore();
}

let platformStore: PlatformStoreData = loadPlatformStore();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function savePlatformStoreImmediate() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    // Local disk store also keeps passwords exclusively in scrypt-hashed form
    for (const u of Object.values(platformStore.users)) {
      if (u && typeof u.password === 'string' && u.password && !isScryptHash(u.password)) {
        u.password = hashPasswordScrypt(u.password);
      }
    }
    fs.writeFileSync(tmpFile, JSON.stringify(platformStore), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to save platform store:', err);
  }
  scheduleCloudPlatformSync(platformStore);
}

function scheduleSavePlatformStore() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    savePlatformStoreImmediate();
  }, 120);
}

// ===========================================================================
// WEB PUSH (VAPID) FOR CLOSED-APP / HOME-SCREEN CHAT BUBBLES & INCOMING CALLS
// ===========================================================================
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const PUSH_SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');

interface StoredVapidKeys {
  publicKey: string;
  privateKey: string;
}

function loadOrCreateVapidKeys(): StoredVapidKeys {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf-8'));
      if (parsed?.publicKey && parsed?.privateKey) {
        return { publicKey: String(parsed.publicKey), privateKey: String(parsed.privateKey) };
      }
    }
  } catch {}
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE, JSON.stringify(generated, null, 2), 'utf-8');
  } catch {}
  return generated;
}

const vapidKeys = loadOrCreateVapidKeys();
try {
  webpush.setVapidDetails('mailto:support@juktora.com', vapidKeys.publicKey, vapidKeys.privateKey);
} catch (err) {
  console.warn('WebPush VAPID init warning:', err);
}

type PushSubscriptionJSON = webpush.PushSubscription;
const userPushSubscriptions = new Map<string, PushSubscriptionJSON[]>();

try {
  if (fs.existsSync(PUSH_SUBS_FILE)) {
    const rawSubs = JSON.parse(fs.readFileSync(PUSH_SUBS_FILE, 'utf-8'));
    if (rawSubs && typeof rawSubs === 'object') {
      for (const [uid, list] of Object.entries(rawSubs)) {
        if (Array.isArray(list)) {
          userPushSubscriptions.set(
            uid,
            list.filter((s: any) => s && typeof s.endpoint === 'string')
          );
        }
      }
    }
  }
} catch {}

function savePushSubscriptionsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, PushSubscriptionJSON[]> = {};
    for (const [uid, list] of userPushSubscriptions.entries()) {
      if (list.length > 0) obj[uid] = list;
    }
    fs.writeFileSync(PUSH_SUBS_FILE, JSON.stringify(obj), 'utf-8');
  } catch {}
}

async function sendWebPushToUser(userId: string, payload: Record<string, any>): Promise<void> {
  const memSubs = userPushSubscriptions.get(userId) || [];
  const storedUserSubs: PushSubscriptionJSON[] = Array.isArray(
    platformStore.users[userId]?.pushSubscriptions
  )
    ? platformStore.users[userId].pushSubscriptions.filter(
        (s: any) => s && typeof s.endpoint === 'string'
      )
    : [];
  const mergedMap = new Map<string, PushSubscriptionJSON>();
  for (const s of [...storedUserSubs, ...memSubs]) {
    if (s && typeof s.endpoint === 'string') {
      mergedMap.set(s.endpoint, s);
    }
  }
  const subs = Array.from(mergedMap.values());
  if (subs.length === 0) return;

  const serialized = JSON.stringify(payload);
  const deadEndpoints = new Set<string>();
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, serialized, {
          TTL: 86400,
          urgency: 'high',
        });
      } catch (err: any) {
        const status = Number(err?.statusCode || 0);
        if (status === 404 || status === 410) {
          deadEndpoints.add(sub.endpoint);
        }
      }
    })
  );
  if (deadEndpoints.size > 0) {
    const remaining = subs.filter((s) => !deadEndpoints.has(s.endpoint));
    if (remaining.length > 0) {
      userPushSubscriptions.set(userId, remaining);
    } else {
      userPushSubscriptions.delete(userId);
    }
    if (platformStore.users[userId]) {
      platformStore.users[userId].pushSubscriptions = remaining;
      savePlatformStoreImmediate();
      void saveUserToCloudImmediate(platformStore.users[userId], platformStore).catch(() => {});
    }
    savePushSubscriptionsToDisk();
  }
}

function upsertServerUsers(
  incomingUsers: any[],
  viewerId = '',
  isViewerAdmin = false
): boolean {
  if (!Array.isArray(incomingUsers)) return false;
  let mutated = false;
  for (const rawUser of incomingUsers) {
    const clean = sanitizeServerUser(rawUser);
    if (!clean) continue;
    const existing = platformStore.users[clean.id];

    // Prevent non-admin client bulk syncs from overwriting OTHER existing users' server records
    if (existing && viewerId && !isViewerAdmin && clean.id !== viewerId) {
      continue;
    }

    const inTs = typeof rawUser.updatedAtMs === 'number' ? rawUser.updatedAtMs : 0;
    const exTs = existing && typeof existing.updatedAtMs === 'number' ? existing.updatedAtMs : 0;
    if (!existing || inTs >= exTs) {
      let desiredUname = clean.username;
      const takenByOther = Object.values(platformStore.users).some(
        (other: any) =>
          other.id !== clean.id && String(other.username || '').toLowerCase() === desiredUname
      );
      if (takenByOther) {
        const suffix =
          clean.id.replace(/[^0-9]/g, '').slice(-4) || String(Math.floor(Math.random() * 900 + 100));
        desiredUname = `${desiredUname.slice(0, 19)}${suffix}`;
      }
      // Never clobber server-stored password, email, or phone when a client sync omits stripped fields
      const incomingPass =
        typeof rawUser.password === 'string' && rawUser.password.trim().length > 0
          ? hashPasswordScrypt(rawUser.password.trim())
          : undefined;
      const preservedPassword =
        incomingPass ?? (existing?.password ? hashPasswordScrypt(existing.password) : undefined);
      const canonicalPhone =
        typeof clean.phone === 'string' && clean.phone.trim()
          ? canonicalizeUserPhone(clean.phone) || clean.phone.trim()
          : existing?.phone;
      const canonicalEmail =
        typeof clean.email === 'string' && clean.email.trim()
          ? clean.email.trim().toLowerCase()
          : existing?.email;

      const exRelTs = Number(existing?.relationshipUpdatedAtMs) || 0;
      const inRelTs = Number(rawUser.relationshipUpdatedAtMs) || 0;
      const preserveServerRelationships = Boolean(existing && exRelTs > inRelTs);

      const mergedUser: Record<string, any> = {
        ...existing,
        ...clean,
        username: desiredUname,
        updatedAtMs: inTs > 0 ? inTs : Date.now(),
      };
      if (preserveServerRelationships && existing) {
        mergedUser.friendIds = Array.isArray(existing.friendIds) ? existing.friendIds : [];
        mergedUser.pendingIncomingRequestIds = Array.isArray(existing.pendingIncomingRequestIds)
          ? existing.pendingIncomingRequestIds
          : [];
        mergedUser.pendingOutgoingRequestIds = Array.isArray(existing.pendingOutgoingRequestIds)
          ? existing.pendingOutgoingRequestIds
          : [];
        if (Array.isArray(existing.followerIds)) mergedUser.followerIds = existing.followerIds;
        if (Array.isArray(existing.followingIds)) mergedUser.followingIds = existing.followingIds;
        if (Array.isArray(existing.ignoredProfileIds)) mergedUser.ignoredProfileIds = existing.ignoredProfileIds;
        if (Array.isArray(existing.ignoredByUserIds)) mergedUser.ignoredByUserIds = existing.ignoredByUserIds;
        if (Array.isArray(existing.hiddenSuggestionIds)) mergedUser.hiddenSuggestionIds = existing.hiddenSuggestionIds;
        if (Array.isArray(existing.messengerIgnoredUserIds)) {
          mergedUser.messengerIgnoredUserIds = existing.messengerIgnoredUserIds;
        }
        mergedUser.relationshipUpdatedAtMs = exRelTs;
      } else if (inRelTs > 0 || exRelTs > 0) {
        mergedUser.relationshipUpdatedAtMs = Math.max(inRelTs, exRelTs);
      }

      delete mergedUser.password;
      if (preservedPassword) {
        mergedUser.password = preservedPassword;
      }
      if (canonicalPhone) {
        mergedUser.phone = canonicalPhone;
      }
      if (canonicalEmail) {
        mergedUser.email = canonicalEmail;
      }
      platformStore.users[clean.id] = mergedUser;
      mutated = true;
    } else if (existing && !existing.password && typeof rawUser.password === 'string' && rawUser.password.trim()) {
      existing.password = hashPasswordScrypt(rawUser.password.trim());
      mutated = true;
    }
  }
  return mutated;
}

function findUserInMemoryByIdentifier(rawIdentifier: string): any | null {
  const trimmed = convertBengaliDigitsToAscii(rawIdentifier || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const handle = normalizeUserHandle(trimmed);
  const canonicalPhone = canonicalizeUserPhone(trimmed);

  for (const u of Object.values(platformStore.users)) {
    if (!u || !u.id) continue;
    if (u.email && String(u.email).trim().toLowerCase() === lower) {
      return u;
    }
    if (canonicalPhone && u.phone) {
      const storedCanonical = canonicalizeUserPhone(String(u.phone));
      if (storedCanonical && storedCanonical === canonicalPhone) {
        return u;
      }
    }
    if (handle && u.username && String(u.username).trim().toLowerCase() === handle) {
      return u;
    }
  }
  return null;
}

function mergeRecordByTimestamp(
  target: Record<string, any>,
  incomingList: any[],
  skipIds?: Set<string>
): any[] {
  const changedItems: any[] = [];
  if (!Array.isArray(incomingList)) return changedItems;
  for (const item of incomingList) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id) continue;
    if (skipIds && skipIds.has(item.id)) continue;
    const existing = target[item.id];
    const inTs = typeof item.updatedAtMs === 'number' ? item.updatedAtMs : 0;
    const exTs = existing && typeof existing.updatedAtMs === 'number' ? existing.updatedAtMs : 0;
    if (!existing || inTs > exTs || (inTs === 0 && exTs === 0)) {
      const saved: Record<string, any> = {
        ...(existing || {}),
        ...item,
        updatedAtMs: inTs > 0 ? inTs : exTs > 0 ? exTs : Date.now(),
      };
      // Never allow a stripped localStorage record to erase a permanent server mediaUrl or zipAttachment
      if (existing?.mediaUrl && (!saved.mediaUrl || !String(saved.mediaUrl).trim())) {
        saved.mediaUrl = existing.mediaUrl;
      }
      if (existing?.zipAttachment && !saved.zipAttachment) {
        saved.zipAttachment = existing.zipAttachment;
      }
      if (saved.mediaType === 'video' && (!saved.mediaUrl || !String(saved.mediaUrl).trim())) {
        continue;
      }
      target[item.id] = saved;
      changedItems.push(saved);
    }
  }
  return changedItems;
}

async function runBackgroundCloudHydration() {
  try {
    await hydratePlatformStoreFromCloud(platformStore, sanitizeServerUser);
    // Ensure sole Super Admin (itbloggerbd24@gmail.com) and demote any other former super_admin permanently in Cloud + Disk
    for (const u of Object.values(platformStore.users)) {
      if (!u || !u.id) continue;
      const lowerEmail = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
      const isSoleOwner = u.id === SOLE_SUPER_ADMIN_ID || lowerEmail === SOLE_SUPER_ADMIN_EMAIL;
      if (isSoleOwner && (u.role !== 'admin' || u.adminRole !== 'super_admin')) {
        u.role = 'admin';
        u.adminRole = 'super_admin';
        u.updatedAtMs = Date.now();
        void saveUserToCloudImmediate(u, platformStore).catch(() => {});
      } else if (!isSoleOwner && (u.adminRole === 'super_admin' || u.email === 'mdmosharrafhossain260@gmail.com')) {
        if (u.role !== 'user' || u.adminRole) {
          u.role = 'user';
          delete u.adminRole;
          u.updatedAtMs = Date.now();
          void saveUserToCloudImmediate(u, platformStore).catch(() => {});
        }
      }
    }
    await migrateInlineBase64PostMedia(platformStore);
    savePlatformStoreImmediate();
  } catch (cloudErr) {
    console.error('Initial Cloud Firestore hydration warning:', cloudErr);
  }
}

async function startServer() {
  ensureMediaDir();
  if (await migrateInlineBase64PostMedia(platformStore)) {
    savePlatformStoreImmediate();
  }
  const hydrationTask = runBackgroundCloudHydration();
  // Only wait briefly on empty cold disk; never block port 3000 startup
  if (Object.keys(platformStore.users).length === 0) {
    await Promise.race([
      hydrationTask,
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  }

  const app = express();
  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const p = req.path;
    if (
      p === '/' ||
      p === '/index.html' ||
      p === '/sw.js' ||
      p === '/offline-sw.js' ||
      p === '/registerSW.js' ||
      p === '/manifest.webmanifest'
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      ok: true,
      buildId: SERVER_BUILD_ID,
      serverTime: Date.now(),
      cloudWriteQuotaResetAtMs: getServerCloudWriteQuotaResetAtMs(),
    });
  });
  const httpServer = http.createServer(app);

  // =========================================================================
  // REAL-TIME WEBSOCKET PUSH ENGINE (/api/ws) — 0ms Facebook-Style Live Updates
  // =========================================================================
  const wss = new WebSocketServer({ noServer: true });
  const wsClientUserMap = new Map<WebSocket, string>();

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', 'http://localhost');
      if (parsedUrl.pathname !== '/api/ws') {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        const initialUserId = String(parsedUrl.searchParams.get('userId') || '').trim();
        if (initialUserId) {
          wsClientUserMap.set(ws, initialUserId);
        }
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    try {
      ws.send(JSON.stringify({ type: 'connected', serverTime: Date.now() }));
    } catch {}

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(String(raw || '{}'));
        if (data?.type === 'auth') {
          const uid = String(data.userId || '').trim();
          if (uid) {
            wsClientUserMap.set(ws, uid);
          } else {
            wsClientUserMap.delete(ws);
          }
        } else if (data?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', serverTime: Date.now() }));
        }
      } catch {}
    });

    ws.on('close', () => {
      wsClientUserMap.delete(ws);
    });
    ws.on('error', () => {
      wsClientUserMap.delete(ws);
    });
  });

  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.ping();
        } catch {}
      }
    }
  }, 25_000);
  httpServer.on('close', () => clearInterval(wsHeartbeatTimer));

  interface RealtimeDeltaPayload {
    users?: any[];
    posts?: any[];
    deletedPostIds?: string[];
    stories?: any[];
    groups?: any[];
    deletedGroupIds?: string[];
    pages?: any[];
    deletedPageIds?: string[];
    events?: any[];
    deletedEventIds?: string[];
    marketplace?: any[];
    deletedMarketplaceIds?: string[];
    conversations?: any[];
    messages?: Record<string, any[]>;
    notifications?: any[];
    deletedNotificationIds?: string[];
    deletedMessage?: { conversationId: string; messageId: string };
    mailUpdate?: { userId?: string; address?: string; action?: string };
  }

  function broadcastWsDelta(delta: RealtimeDeltaPayload, targetUserIds?: string[]) {
    if (wss.clients.size === 0) return;
    const targetSet =
      Array.isArray(targetUserIds) && targetUserIds.length > 0 ? new Set(targetUserIds) : null;
    const now = Date.now();

    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const recipientId = wsClientUserMap.get(client) || '';
      const recipientRecord = recipientId ? platformStore.users[recipientId] : undefined;
      const isRecipientAdmin = Boolean(
        recipientRecord && (recipientRecord.role === 'admin' || recipientRecord.adminRole)
      );

      if (targetSet) {
        const isTargetedUser = Boolean(recipientId && targetSet.has(recipientId));
        const isAdminReceivingUserDelta = Boolean(
          isRecipientAdmin && Array.isArray(delta.users) && delta.users.length > 0
        );
        if (!isTargetedUser && !isAdminReceivingUserDelta) {
          continue;
        }
      }

      const packet: Record<string, any> = {
        type: 'delta',
        serverTime: now,
      };
      if (Array.isArray(delta.users) && delta.users.length > 0) {
        packet.users = delta.users.map((u) => toPublicUser(u, recipientId, isRecipientAdmin));
      }
      if (Array.isArray(delta.posts) && delta.posts.length > 0) packet.posts = delta.posts;
      if (Array.isArray(delta.deletedPostIds) && delta.deletedPostIds.length > 0) {
        packet.deletedPostIds = delta.deletedPostIds;
      }
      if (Array.isArray(delta.stories) && delta.stories.length > 0) packet.stories = delta.stories;
      if (Array.isArray(delta.groups) && delta.groups.length > 0) packet.groups = delta.groups;
      if (Array.isArray(delta.deletedGroupIds) && delta.deletedGroupIds.length > 0) {
        packet.deletedGroupIds = delta.deletedGroupIds;
      }
      if (Array.isArray(delta.pages) && delta.pages.length > 0) packet.pages = delta.pages;
      if (Array.isArray(delta.deletedPageIds) && delta.deletedPageIds.length > 0) {
        packet.deletedPageIds = delta.deletedPageIds;
      }
      if (Array.isArray(delta.events) && delta.events.length > 0) packet.events = delta.events;
      if (Array.isArray(delta.deletedEventIds) && delta.deletedEventIds.length > 0) {
        packet.deletedEventIds = delta.deletedEventIds;
      }
      if (Array.isArray(delta.marketplace) && delta.marketplace.length > 0) {
        packet.marketplace = delta.marketplace;
      }
      if (Array.isArray(delta.deletedMarketplaceIds) && delta.deletedMarketplaceIds.length > 0) {
        packet.deletedMarketplaceIds = delta.deletedMarketplaceIds;
      }
      if (Array.isArray(delta.conversations) && delta.conversations.length > 0) {
        packet.conversations = delta.conversations;
      }
      if (delta.messages && Object.keys(delta.messages).length > 0) {
        packet.messages = delta.messages;
      }
      if (Array.isArray(delta.notifications) && delta.notifications.length > 0) {
        packet.notifications = delta.notifications;
      }
      if (Array.isArray(delta.deletedNotificationIds) && delta.deletedNotificationIds.length > 0) {
        packet.deletedNotificationIds = delta.deletedNotificationIds;
      }
      if (delta.deletedMessage) {
        packet.deletedMessage = delta.deletedMessage;
      }

      try {
        client.send(JSON.stringify(packet));
      } catch {}
    }
  }

  function sendWsDirectToUser(userId: string, payload: Record<string, unknown>) {
    if (!userId || wss.clients.size === 0) return;
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && wsClientUserMap.get(client) === userId) {
        try {
          client.send(raw);
        } catch {}
      }
    }
  }

  function isUserConnectedOnWs(userId: string): boolean {
    if (!userId || wss.clients.size === 0) return false;
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && wsClientUserMap.get(client) === userId) {
        return true;
      }
    }
    return false;
  }

  // =========================================================================
  // PERMANENT BINARY VIDEO, ORIGINAL PHOTO & ENCRYPTED ZIP VAULT (HTTP 206 Byte-Range)
  // =========================================================================
  app.post(
    '/api/media/upload',
    express.raw({ type: () => true, limit: '500mb' }),
    async (req: Request, res: Response) => {
      try {
        const rawBody = req.body;
        const buf = Buffer.isBuffer(rawBody)
          ? rawBody
          : rawBody instanceof Uint8Array
          ? Buffer.from(rawBody)
          : Buffer.alloc(0);

        if (!buf || buf.length === 0) {
          res.status(400).json({ ok: false, error: 'Empty media file payload.' });
          return;
        }

        const preferredName = String(req.query.name || '').trim();
        const explicitNameRx =
          /\b18\s*\+|(^|[_\-\s.])(nsfw|porn|porno|pornhub|xvideos|xnxx|xhamster|onlyfans|hentai|xxx|adult18|sexvideo|sextape|blowjob|handjob|nude|nudes|nudity|naked|topless|boobs|pussy|vagina|penis|dick|cock|choti|পর্ন|নগ্ন|অশ্লীল|১৮\+)([_\-\s.]|$)/i;
        if (preferredName && explicitNameRx.test(preferredName)) {
          res.status(403).json({
            ok: false,
            safetyBlocked: true,
            error:
              'Safety Policy Block: 18+ adult or explicit photos/videos/ZIP files are strictly prohibited on Juktora.',
          });
          return;
        }

        const rawMime = String(
          req.query.mime || req.headers['x-media-mime'] || req.headers['content-type'] || 'application/octet-stream'
        )
          .split(';')[0]
          .trim()
          .toLowerCase();

        const isZip =
          rawMime.includes('zip') || preferredName.toLowerCase().endsWith('.zip');
        const safeMime = isZip
          ? 'application/zip'
          : rawMime.startsWith('video/') ||
            rawMime.startsWith('image/') ||
            rawMime.startsWith('audio/') ||
            rawMime === 'application/pdf' ||
            rawMime === 'application/octet-stream'
          ? rawMime
          : 'application/octet-stream';

        const ext = extensionFromMime(safeMime, preferredName);
        const prefix = isZip
          ? 'zip'
          : safeMime.startsWith('image/')
          ? 'img'
          : safeMime.startsWith('video/')
          ? 'vid'
          : 'file';
        const mediaId = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

        persistLocalMediaFile(mediaId, safeMime, buf);

        // Replicate asynchronously to Cloud Firestore Vault without blocking upload response
        void saveMediaBinaryToCloud(mediaId, safeMime, buf).catch(() => {});

        res.json({
          ok: true,
          mediaId,
          url: `/api/media/${mediaId}`,
          mimeType: safeMime,
          size: buf.length,
        });
      } catch (err) {
        console.error('Media upload error:', err);
        res.status(500).json({ ok: false, error: 'Failed to store uploaded media.' });
      }
    }
  );

  app.get('/api/media/:mediaId', async (req: Request, res: Response) => {
    try {
      const mediaId = String(req.params.mediaId || '').trim();
      if (!mediaId || mediaId.length > 96 || !/^[a-zA-Z0-9_.\-]+$/.test(mediaId) || mediaId.includes('..')) {
        res.status(400).end('Invalid media ID');
        return;
      }

      ensureMediaDir();
      const filePath = path.join(MEDIA_DIR, mediaId);
      const metaPath = path.join(MEDIA_DIR, `${mediaId}.meta.json`);

      if (!fs.existsSync(filePath)) {
        // Hydrate on demand from permanent Cloud Firestore Vault if local container restarted
        const cloudMedia = await readMediaBinaryFromCloud(mediaId);
        if (!cloudMedia || cloudMedia.buffer.length === 0) {
          res.status(404).end('Media not found');
          return;
        }
        persistLocalMediaFile(mediaId, cloudMedia.mimeType, cloudMedia.buffer);
      }

      let mimeType = mimeFromExtension(mediaId);
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
          if (meta && typeof meta.mimeType === 'string' && meta.mimeType) {
            mimeType = meta.mimeType;
          }
        } catch {}
      }

      const stat = fs.statSync(filePath);
      const total = stat.size;
      const range = req.headers.range;

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? Math.min(total - 1, parseInt(parts[1], 10)) : total - 1;

        if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end || start < 0) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
          return;
        }

        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunkSize));
        const stream = fs.createReadStream(filePath, { start, end });
        stream.on('error', () => res.end());
        stream.pipe(res);
      } else {
        res.status(200);
        res.setHeader('Content-Length', String(total));
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => res.end());
        stream.pipe(res);
      }
    } catch (err) {
      console.error('Media stream error:', err);
      if (!res.headersSent) {
        res.status(500).end('Failed to stream media');
      }
    }
  });

  app.use(express.json({ limit: '100mb' }));

  // =========================================================================
  // REAL-TIME LIVE BROADCAST REGISTRY (Server-Authoritative Live Sessions)
  // =========================================================================
  interface LiveCommentItem {
    id: string;
    userId: string;
    user: string;
    userAvatar?: string;
    text: string;
    createdAt: number;
  }

  interface LiveReactionItem {
    id: string;
    userId: string;
    emoji: string;
    ts: number;
  }

  interface LiveSessionRecord {
    id: string;
    hostId: string;
    hostName: string;
    hostUsername: string;
    hostAvatar: string;
    hostCover?: string;
    hostVerified?: boolean;
    hostBadgeType?: string;
    title: string;
    privacy: 'public' | 'friends';
    startedAt: number;
    lastHeartbeatAt: number;
    isCamOn: boolean;
    isMicOn: boolean;
    latestFrameDataUrl?: string;
    viewers: Record<string, number>; // viewerUserId -> lastSeenTimestamp
    peakViewers: number;
    heartCount: number;
    recentReactions: LiveReactionItem[];
    comments: LiveCommentItem[];
    starsCount: number;
  }

  const activeLiveStreams = new Map<string, LiveSessionRecord>();

  function pruneLiveStreams(now = Date.now()) {
    for (const [streamId, session] of activeLiveStreams.entries()) {
      // Remove stream if host stopped sending heartbeats for > 45s
      if (now - session.lastHeartbeatAt > 45_000) {
        activeLiveStreams.delete(streamId);
        continue;
      }
      // Prune viewers inactive for > 20s
      for (const [vId, lastSeen] of Object.entries(session.viewers)) {
        if (now - lastSeen > 20_000) {
          delete session.viewers[vId];
        }
      }
      // Keep only reactions from last 15s for lightweight polling
      session.recentReactions = session.recentReactions.filter((r) => now - r.ts <= 15_000);
    }
  }

  function serializeLiveSession(s: LiveSessionRecord, includeFrame = true) {
    const activeViewerIds = Object.keys(s.viewers);
    const viewerCount = activeViewerIds.length;
    if (viewerCount > s.peakViewers) {
      s.peakViewers = viewerCount;
    }
    return {
      id: s.id,
      hostId: s.hostId,
      hostName: s.hostName,
      hostUsername: s.hostUsername,
      hostAvatar: s.hostAvatar,
      hostCover: s.hostCover,
      hostVerified: s.hostVerified,
      hostBadgeType: s.hostBadgeType,
      title: s.title,
      privacy: s.privacy,
      startedAt: s.startedAt,
      isCamOn: s.isCamOn,
      isMicOn: s.isMicOn,
      latestFrameDataUrl: includeFrame ? s.latestFrameDataUrl : undefined,
      viewerCount,
      peakViewers: s.peakViewers,
      viewerIds: activeViewerIds,
      heartCount: s.heartCount,
      recentReactions: s.recentReactions,
      comments: s.comments.slice(-60),
      starsCount: s.starsCount,
    };
  }

  app.get('/api/live/streams', (_req: Request, res: Response) => {
    pruneLiveStreams();
    const list = Array.from(activeLiveStreams.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((s) => serializeLiveSession(s, true));
    res.json({ ok: true, streams: list, serverTime: Date.now() });
  });

  app.post('/api/live/start', (req: Request, res: Response) => {
    try {
      pruneLiveStreams();
      const b = req.body || {};
      const streamId = typeof b.id === 'string' && b.id ? b.id : `live_${Date.now()}`;
      const hostId = String(b.hostId || '');
      if (!hostId) {
        res.status(400).json({ ok: false, error: 'Missing hostId' });
        return;
      }
      // End any previous stale live session by the same host
      for (const [oldId, oldSess] of activeLiveStreams.entries()) {
        if (oldSess.hostId === hostId && oldId !== streamId) {
          activeLiveStreams.delete(oldId);
        }
      }
      const now = Date.now();
      const record: LiveSessionRecord = {
        id: streamId,
        hostId,
        hostName: String(b.hostName || 'Juktora Member'),
        hostUsername: String(b.hostUsername || 'member'),
        hostAvatar: String(b.hostAvatar || ''),
        hostCover: typeof b.hostCover === 'string' ? b.hostCover : undefined,
        hostVerified: Boolean(b.hostVerified),
        hostBadgeType: typeof b.hostBadgeType === 'string' ? b.hostBadgeType : undefined,
        title: String(b.title || '').trim(),
        privacy: b.privacy === 'friends' ? 'friends' : 'public',
        startedAt: now,
        lastHeartbeatAt: now,
        isCamOn: b.isCamOn !== false,
        isMicOn: b.isMicOn !== false,
        latestFrameDataUrl: typeof b.latestFrameDataUrl === 'string' ? b.latestFrameDataUrl : undefined,
        viewers: {},
        peakViewers: 0,
        heartCount: 0,
        recentReactions: [],
        comments: [],
        starsCount: Number(b.starsCount) || 0,
      };
      activeLiveStreams.set(streamId, record);
      res.json({ ok: true, stream: serializeLiveSession(record, false) });
    } catch (err) {
      console.error('Live start error:', err);
      res.status(500).json({ ok: false, error: 'Failed to start live session' });
    }
  });

  app.post('/api/live/heartbeat', (req: Request, res: Response) => {
    pruneLiveStreams();
    const b = req.body || {};
    const streamId = String(b.streamId || '');
    const sess = activeLiveStreams.get(streamId);
    if (!sess) {
      res.status(404).json({ ok: false, ended: true });
      return;
    }
    sess.lastHeartbeatAt = Date.now();
    if (typeof b.isCamOn === 'boolean') sess.isCamOn = b.isCamOn;
    if (typeof b.isMicOn === 'boolean') sess.isMicOn = b.isMicOn;
    if (typeof b.title === 'string') sess.title = b.title.trim();
    if (typeof b.starsCount === 'number') sess.starsCount = b.starsCount;
    if (typeof b.latestFrameDataUrl === 'string' && b.latestFrameDataUrl.startsWith('data:image/')) {
      sess.latestFrameDataUrl = b.latestFrameDataUrl;
    }
    res.json({ ok: true, stream: serializeLiveSession(sess, false) });
  });

  app.post('/api/live/watch', (req: Request, res: Response) => {
    pruneLiveStreams();
    const b = req.body || {};
    const streamId = String(b.streamId || '');
    const viewerId = String(b.viewerId || '');
    const sess = activeLiveStreams.get(streamId);
    if (!sess) {
      res.json({ ok: true, ended: true });
      return;
    }
    if (viewerId && viewerId !== sess.hostId) {
      sess.viewers[viewerId] = Date.now();
    }
    res.json({ ok: true, ended: false, stream: serializeLiveSession(sess, true) });
  });

  app.post('/api/live/leave', (req: Request, res: Response) => {
    const b = req.body || {};
    const sess = activeLiveStreams.get(String(b.streamId || ''));
    if (sess && b.viewerId) {
      delete sess.viewers[String(b.viewerId)];
    }
    res.json({ ok: true });
  });

  app.post('/api/live/comment', (req: Request, res: Response) => {
    pruneLiveStreams();
    const b = req.body || {};
    const sess = activeLiveStreams.get(String(b.streamId || ''));
    if (!sess) {
      res.status(404).json({ ok: false, ended: true });
      return;
    }
    const text = String(b.text || '').trim();
    if (text) {
      sess.comments.push({
        id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: String(b.userId || ''),
        user: String(b.user || 'Member'),
        userAvatar: typeof b.userAvatar === 'string' ? b.userAvatar : undefined,
        text: text.slice(0, 300),
        createdAt: Date.now(),
      });
      if (sess.comments.length > 100) {
        sess.comments = sess.comments.slice(-100);
      }
    }
    res.json({ ok: true, stream: serializeLiveSession(sess, false) });
  });

  app.post('/api/live/react', (req: Request, res: Response) => {
    pruneLiveStreams();
    const b = req.body || {};
    const sess = activeLiveStreams.get(String(b.streamId || ''));
    if (!sess) {
      res.status(404).json({ ok: false, ended: true });
      return;
    }
    const emoji = typeof b.emoji === 'string' && b.emoji ? b.emoji.slice(0, 8) : '❤️';
    sess.heartCount += 1;
    sess.recentReactions.push({
      id: `lr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: String(b.userId || ''),
      emoji,
      ts: Date.now(),
    });
    res.json({ ok: true, heartCount: sess.heartCount, recentReactions: sess.recentReactions });
  });

  app.post('/api/live/end', (req: Request, res: Response) => {
    const b = req.body || {};
    const streamId = String(b.streamId || '');
    const sess = activeLiveStreams.get(streamId);
    const summary = sess ? serializeLiveSession(sess, false) : null;
    activeLiveStreams.delete(streamId);
    res.json({ ok: true, summary });
  });

  // =========================================================================
  // REAL-TIME LIVE SPORTS RESULTS PROXY (Live ESPN & ESPNcricinfo Scoreboards)
  // =========================================================================
  interface LiveSportMatchItem {
    id: string;
    sport: 'cricket' | 'football' | 'basketball';
    league: string;
    state: 'in' | 'pre' | 'post';
    statusText: string;
    startTimeIso: string;
    homeTeam: {
      name: string;
      shortName: string;
      logo: string;
      score: string;
    };
    awayTeam: {
      name: string;
      shortName: string;
      logo: string;
      score: string;
    };
    note?: string;
    liveUrl: string;
    sourceSite: string;
  }

  let cachedSportsPayload: { matches: LiveSportMatchItem[]; fetchedAt: number } | null = null;
  let lastGoodSportsMatches: LiveSportMatchItem[] = [];

  function formatCricketShortName(rawName: string): string {
    const n = rawName.trim();
    const known: Record<string, string> = {
      Bangladesh: 'BAN',
      India: 'IND',
      Pakistan: 'PAK',
      Australia: 'AUS',
      England: 'ENG',
      'New Zealand': 'NZ',
      'South Africa': 'SA',
      'Sri Lanka': 'SL',
      Afghanistan: 'AFG',
      'West Indies': 'WI',
      Ireland: 'IRE',
      Zimbabwe: 'ZIM',
      Scotland: 'SCO',
      Netherlands: 'NED',
      Nepal: 'NEP',
      UAE: 'UAE',
      Oman: 'OMA',
      Namibia: 'NAM',
      USA: 'USA',
    };
    for (const [k, abbr] of Object.entries(known)) {
      if (n.toLowerCase() === k.toLowerCase()) return abbr;
    }
    const words = n.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return words.map((w) => w[0]).join('').toUpperCase().slice(0, 4);
    }
    return n.slice(0, 3).toUpperCase();
  }

  async function fetchEspnScoreboardFeed(
    url: string,
    sport: 'cricket' | 'football' | 'basketball',
    fallbackLeague: string,
    sourceSite: string,
    defaultLiveUrl: string
  ): Promise<LiveSportMatchItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; JuktoraLiveSports/1.0)',
        },
      });
      if (!resp.ok) return [];
      const data: any = await resp.json();
      const leagueName =
        String(data?.leagues?.[0]?.abbreviation || data?.leagues?.[0]?.name || fallbackLeague).trim() ||
        fallbackLeague;
      const events: any[] = Array.isArray(data?.events) ? data.events : [];
      const out: LiveSportMatchItem[] = [];

      for (const ev of events.slice(0, 14)) {
        const comp = ev?.competitions?.[0];
        const competitors: any[] = Array.isArray(comp?.competitors) ? comp.competitors : [];
        if (competitors.length < 2) continue;
        const home = competitors.find((c) => c?.homeAway === 'home') || competitors[0];
        const away = competitors.find((c) => c?.homeAway === 'away') || competitors[1];
        const rawState = String(ev?.status?.type?.state || comp?.status?.type?.state || 'pre');
        const state: 'in' | 'pre' | 'post' =
          rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';
        const statusText = String(
          ev?.status?.type?.shortDetail ||
            comp?.status?.type?.shortDetail ||
            ev?.status?.type?.detail ||
            comp?.status?.type?.description ||
            (state === 'in' ? 'LIVE' : state === 'post' ? 'Final' : 'Scheduled')
        ).trim();

        const formatTeamScore = (c: any) => {
          if (state === 'pre') return '—';
          if (typeof c?.score === 'string' && c.score.trim()) return c.score.trim();
          if (c?.score && typeof c.score === 'object' && c.score.value !== undefined) {
            return String(c.score.displayValue ?? c.score.value);
          }
          if (Array.isArray(c?.linescores) && c.linescores.length > 0) {
            const ls = c.linescores[c.linescores.length - 1];
            if (ls?.runs !== undefined) {
              const wk = ls.wickets !== undefined ? `/${ls.wickets}` : '';
              const ov = ls.overs ? ` (${ls.overs})` : '';
              return `${ls.runs}${wk}${ov}`;
            }
          }
          return '0';
        };

        const rawLink = Array.isArray(ev?.links)
          ? ev.links.find((l: any) => typeof l?.href === 'string' && l.href.startsWith('http'))?.href
          : '';
        const cleanLiveUrl = (rawLink || defaultLiveUrl).replace(/^http:\/\//i, 'https://');

        out.push({
          id: `${sport}_${String(ev?.id || Math.random().toString(36).slice(2, 8))}`,
          sport,
          league: String(comp?.league?.abbreviation || data?.leagues?.[0]?.shortName || leagueName)
            .replace(/-/g, ' ')
            .slice(0, 28),
          state,
          statusText,
          startTimeIso: String(ev?.date || new Date().toISOString()),
          homeTeam: {
            name: String(home?.team?.displayName || home?.team?.name || 'Team A'),
            shortName: String(
              home?.team?.abbreviation || home?.team?.shortDisplayName || home?.team?.name || 'HOME'
            ).slice(0, 14),
            logo: String(home?.team?.logo || home?.team?.logos?.[0]?.href || '').replace(/^http:\/\//i, 'https://'),
            score: formatTeamScore(home),
          },
          awayTeam: {
            name: String(away?.team?.displayName || away?.team?.name || 'Team B'),
            shortName: String(
              away?.team?.abbreviation || away?.team?.shortDisplayName || away?.team?.name || 'AWAY'
            ).slice(0, 14),
            logo: String(away?.team?.logo || away?.team?.logos?.[0]?.href || '').replace(/^http:\/\//i, 'https://'),
            score: formatTeamScore(away),
          },
          note: String(comp?.notes?.[0]?.headline || ev?.status?.type?.description || '').trim() || undefined,
          liveUrl: cleanLiveUrl,
          sourceSite,
        });
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchCricinfoLiveRssFallback(): Promise<LiveSportMatchItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const resp = await fetch('https://static.cricinfo.com/rss/livescores.xml', {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; JuktoraLiveSports/1.0)',
        },
      });
      if (!resp.ok) return [];
      const xml = await resp.text();
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      const out: LiveSportMatchItem[] = [];
      let match: RegExpExecArray | null;
      while ((match = itemRegex.exec(xml)) !== null && out.length < 12) {
        const block = match[1];
        const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/i);
        const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
        const guidMatch = block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
        const rawTitle = String(titleMatch?.[1] || titleMatch?.[2] || '')
          .replace(/&amp;/g, '&')
          .trim();
        if (!rawTitle || !rawTitle.includes(' v ')) continue;
        const [sideA, sideB] = rawTitle.split(/\s+v\s+/i);
        if (!sideA || !sideB) continue;

        const parseCricketSide = (raw: string) => {
          const cleaned = raw.replace(/\*/g, '').trim();
          const m = cleaned.match(/^([A-Za-z\s.'-]+?)\s+(\d[\d/&*\s.()a-zA-Z]*)$/);
          if (m) {
            const name = m[1].trim();
            return {
              name,
              shortName: formatCricketShortName(name),
              score: m[2].trim(),
            };
          }
          return {
            name: cleaned,
            shortName: formatCricketShortName(cleaned),
            score: '—',
          };
        };

        const home = parseCricketSide(sideA);
        const away = parseCricketSide(sideB);
        const hasLiveStar = rawTitle.includes('*');
        const hasNumbers = /\d/.test(rawTitle);
        const cleanUrl = String(linkMatch?.[1] || 'https://www.espncricinfo.com/live-cricket-score')
          .trim()
          .replace(/^http:\/\//i, 'https://');

        out.push({
          id: `cric_${String(guidMatch?.[1] || out.length).replace(/\W+/g, '_')}`,
          sport: 'cricket',
          league: 'International Cricket',
          state: hasLiveStar ? 'in' : hasNumbers ? 'in' : 'pre',
          statusText: hasLiveStar ? 'LIVE · Batting' : hasNumbers ? 'In Progress' : 'Upcoming',
          startTimeIso: new Date().toISOString(),
          homeTeam: { ...home, logo: '' },
          awayTeam: { ...away, logo: '' },
          liveUrl: cleanUrl,
          sourceSite: 'ESPNcricinfo',
        });
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/live/sports', async (req: Request, res: Response) => {
    try {
      const force = req.query.force === '1';
      const now = Date.now();
      if (!force && cachedSportsPayload && cachedSportsPayload.matches.length > 0 && now - cachedSportsPayload.fetchedAt < 25_000) {
        res.json({
          ok: true,
          matches: cachedSportsPayload.matches,
          updatedAt: cachedSportsPayload.fetchedAt,
        });
        return;
      }

      const [
        cricRss,
        cricIntl,
        cricIpl,
        soccerAll,
        soccerEpl,
        soccerLaLiga,
        soccerUcl,
        nbaMatches,
      ] = await Promise.all([
        fetchCricinfoLiveRssFallback(),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/cricket/8032/scoreboard',
          'cricket',
          'Cricket Series',
          'ESPNcricinfo',
          'https://www.espncricinfo.com/live-cricket-score'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/cricket/8048/scoreboard',
          'cricket',
          'IPL / T20',
          'ESPNcricinfo',
          'https://www.espncricinfo.com/live-cricket-score'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard',
          'football',
          'Global Football',
          'ESPN',
          'https://www.espn.com/soccer/scoreboard'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
          'football',
          'Premier League',
          'ESPN',
          'https://www.espn.com/soccer/scoreboard/_/league/eng.1'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard',
          'football',
          'LaLiga',
          'ESPN',
          'https://www.espn.com/soccer/scoreboard/_/league/esp.1'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard',
          'football',
          'UEFA Champions League',
          'ESPN',
          'https://www.espn.com/soccer/scoreboard/_/league/uefa.champions'
        ),
        fetchEspnScoreboardFeed(
          'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard',
          'basketball',
          'NBA',
          'ESPN',
          'https://www.espn.com/nba/scoreboard'
        ),
      ]);

      const dedup = new Map<string, LiveSportMatchItem>();
      for (const item of [
        ...cricIntl,
        ...cricIpl,
        ...cricRss,
        ...soccerEpl,
        ...soccerLaLiga,
        ...soccerUcl,
        ...soccerAll,
        ...nbaMatches,
      ]) {
        const key = `${item.sport}:${item.homeTeam.name.toLowerCase()}_vs_${item.awayTeam.name.toLowerCase()}`;
        if (!dedup.has(key)) {
          dedup.set(key, item);
        }
      }

      const statePriority: Record<'in' | 'pre' | 'post', number> = {
        in: 0,
        pre: 1,
        post: 2,
      };
      const merged = Array.from(dedup.values())
        .sort((a, b) => statePriority[a.state] - statePriority[b.state])
        .slice(0, 32);

      const finalMatches = merged.length > 0 ? merged : lastGoodSportsMatches;
      if (merged.length > 0) {
        lastGoodSportsMatches = merged;
      }
      cachedSportsPayload = { matches: finalMatches, fetchedAt: now };
      res.json({ ok: true, matches: finalMatches, updatedAt: now });
    } catch (err) {
      console.error('Live sports fetch error:', err);
      res.json({
        ok: true,
        matches: cachedSportsPayload?.matches || lastGoodSportsMatches || [],
        updatedAt: cachedSportsPayload?.fetchedAt || Date.now(),
      });
    }
  });

  // =========================================================================
  // WEB PUSH SUBSCRIPTION ENDPOINTS (Closed-App & Home-Screen Notifications)
  // =========================================================================
  app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
    res.json({ ok: true, publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const sub = req.body?.subscription as PushSubscriptionJSON | undefined;
    if (!userId || !sub || typeof sub.endpoint !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid push subscription' });
      return;
    }
    const priorStored: PushSubscriptionJSON[] = Array.isArray(
      platformStore.users[userId]?.pushSubscriptions
    )
      ? platformStore.users[userId].pushSubscriptions
      : [];
    const combined = [...priorStored, ...(userPushSubscriptions.get(userId) || [])].filter(
      (s) => s && typeof s.endpoint === 'string' && s.endpoint !== sub.endpoint
    );
    combined.push(sub);
    const trimmed = combined.slice(-6);
    userPushSubscriptions.set(userId, trimmed);
    if (platformStore.users[userId]) {
      platformStore.users[userId].pushSubscriptions = trimmed;
      savePlatformStoreImmediate();
      void saveUserToCloudImmediate(platformStore.users[userId], platformStore).catch(() => {});
    }
    savePushSubscriptionsToDisk();
    res.json({ ok: true });
  });

  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const endpoint = String(req.body?.endpoint || '').trim();
    if (userId && endpoint) {
      const next = (userPushSubscriptions.get(userId) || []).filter(
        (s) => s.endpoint !== endpoint
      );
      if (next.length > 0) userPushSubscriptions.set(userId, next);
      else userPushSubscriptions.delete(userId);
      if (platformStore.users[userId] && Array.isArray(platformStore.users[userId].pushSubscriptions)) {
        platformStore.users[userId].pushSubscriptions = platformStore.users[
          userId
        ].pushSubscriptions.filter((s: any) => s && s.endpoint !== endpoint);
        savePlatformStoreImmediate();
      }
      savePushSubscriptionsToDisk();
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // LOW-BANDWIDTH WEBRTC AUDIO & VIDEO CALL SIGNALING RELAY
  // =========================================================================
  interface CallSignalPacket {
    id: string;
    callId: string;
    fromUserId: string;
    fromName: string;
    fromAvatar?: string;
    toUserId: string;
    callType: 'audio' | 'video';
    signalType:
      | 'offer'
      | 'answer'
      | 'renegotiate-offer'
      | 'renegotiate-answer'
      | 'ice'
      | 'hangup'
      | 'busy'
      | 'mode'
      | 'meet-event';
    sdp?: any;
    candidate?: any;
    lowDataMode?: boolean;
    cameraOn?: boolean;
    screenShareOn?: boolean;
    isMeshJoin?: boolean;
    groupTitle?: string;
    groupConvId?: string;
    meetCode?: string;
    handRaised?: boolean;
    reactionEmoji?: string;
    captionText?: string;
    forceMute?: boolean;
    meetChatMsg?: {
      id: string;
      senderId: string;
      senderName: string;
      senderAvatar?: string;
      text: string;
      createdAt: string;
    };
    roomPeers?: { id: string; name: string; avatar?: string }[];
    createdAt: number;
  }

  interface ActiveMeetRoomRecord {
    callId: string;
    meetCode: string;
    groupConvId?: string;
    callMode?: 'messenger_1on1' | 'messenger_group' | 'juktora_meet';
    hostId: string;
    hostName: string;
    title: string;
    isVideo: boolean;
    startedAt: string;
    updatedAt: number;
    participants: { id: string; name: string; avatar?: string }[];
  }

  const callSignalInbox = new Map<string, CallSignalPacket[]>();
  const activeMeetRooms = new Map<string, ActiveMeetRoomRecord>();

  function normalizeMeetCodeKey(raw: string): string {
    return String(raw || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  function formatCanonicalMeetCode(raw: string): string {
    const clean = normalizeMeetCodeKey(raw);
    if (clean.length >= 10) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 7)}-${clean.slice(7, 10)}`;
    }
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    let gen = clean;
    while (gen.length < 10) {
      gen += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return `${gen.slice(0, 3)}-${gen.slice(3, 7)}-${gen.slice(7, 10)}`;
  }

  function pruneActiveMeetRooms(now = Date.now()) {
    for (const [cid, room] of activeMeetRooms.entries()) {
      if (now - room.updatedAt > 300_000 || room.participants.length === 0) {
        activeMeetRooms.delete(cid);
        if (room.groupConvId && platformStore.conversations[room.groupConvId]) {
          const gConv = platformStore.conversations[room.groupConvId];
          if (gConv.activeMeet && gConv.activeMeet.callId === cid) {
            gConv.activeMeet = null;
            gConv.updatedAtMs = now;
            platformStore.conversations[room.groupConvId] = gConv;
            broadcastWsDelta({ conversations: [gConv] }, gConv.participantIds);
          }
        }
      }
    }
  }

  function pruneCallSignals(now = Date.now()) {
    for (const [uid, list] of callSignalInbox.entries()) {
      const fresh = list.filter((pkt) => now - pkt.createdAt <= 120_000);
      if (fresh.length === 0) {
        callSignalInbox.delete(uid);
      } else if (fresh.length !== list.length) {
        callSignalInbox.set(uid, fresh);
      }
    }
    pruneActiveMeetRooms(now);
  }

  app.post('/api/meets/upsert', (req: Request, res: Response) => {
    pruneActiveMeetRooms();
    const b = req.body || {};
    const callId = String(b.callId || '').trim();
    const userId = String(b.userId || '').trim();
    if (!callId || !userId) {
      res.status(400).json({ ok: false, error: 'Missing callId or userId' });
      return;
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const existing = activeMeetRooms.get(callId);
    const meetCode = existing?.meetCode || formatCanonicalMeetCode(b.meetCode || callId.slice(-10));
    const groupConvId =
      typeof b.groupConvId === 'string' && b.groupConvId.trim()
        ? b.groupConvId.trim()
        : existing?.groupConvId;
    const userRec = platformStore.users[userId];
    const userName = String(b.userName || userRec?.name || 'Member').slice(0, 80);
    const userAvatar =
      typeof b.userAvatar === 'string' && b.userAvatar
        ? b.userAvatar
        : typeof userRec?.avatar === 'string'
        ? userRec.avatar
        : '/pwa-192x192.png';

    const peerMap = new Map<string, { id: string; name: string; avatar?: string }>();
    if (existing) {
      for (const p of existing.participants) {
        if (p?.id) peerMap.set(p.id, p);
      }
    }
    if (Array.isArray(b.participants)) {
      for (const p of b.participants) {
        if (p?.id) {
          peerMap.set(String(p.id), {
            id: String(p.id),
            name: String(p.name || 'Member').slice(0, 80),
            avatar: typeof p.avatar === 'string' ? p.avatar : undefined,
          });
        }
      }
    }
    peerMap.set(userId, { id: userId, name: userName, avatar: userAvatar });

    const callModeRaw = String(b.callMode || existing?.callMode || '').trim();
    const resolvedCallMode =
      callModeRaw === 'messenger_1on1' ||
      callModeRaw === 'messenger_group' ||
      callModeRaw === 'juktora_meet'
        ? (callModeRaw as ActiveMeetRoomRecord['callMode'])
        : groupConvId
        ? 'messenger_group'
        : 'juktora_meet';

    const room: ActiveMeetRoomRecord = {
      callId,
      meetCode,
      groupConvId,
      callMode: resolvedCallMode,
      hostId: existing?.hostId || String(b.hostId || userId),
      hostName: existing?.hostName || String(b.hostName || userName).slice(0, 80),
      title: String(b.title || existing?.title || 'Juktora Meet').slice(0, 100),
      isVideo: b.isVideo !== undefined ? Boolean(b.isVideo) : existing?.isVideo ?? true,
      startedAt: existing?.startedAt || nowIso,
      updatedAt: now,
      participants: Array.from(peerMap.values()).slice(0, 32),
    };
    activeMeetRooms.set(callId, room);

    if (groupConvId && platformStore.conversations[groupConvId]) {
      const conv = platformStore.conversations[groupConvId];
      conv.activeMeet = {
        callId: room.callId,
        meetCode: room.meetCode,
        hostId: room.hostId,
        hostName: room.hostName,
        title: room.title,
        isVideo: room.isVideo,
        startedAt: room.startedAt,
        participantIds: room.participants.map((p) => p.id),
        callMode: room.callMode,
      };
      conv.updatedAtMs = now;
      platformStore.conversations[groupConvId] = conv;
      broadcastWsDelta({ conversations: [conv] }, conv.participantIds);
      savePlatformStoreImmediate();
    }

    res.json({ ok: true, meet: room, serverTime: now });
  });

  app.post('/api/meets/leave', (req: Request, res: Response) => {
    const b = req.body || {};
    const callId = String(b.callId || '').trim();
    const userId = String(b.userId || '').trim();
    const endForAll = Boolean(b.endForAll);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    const room = callId ? activeMeetRooms.get(callId) : undefined;
    const groupConvId =
      (typeof b.groupConvId === 'string' && b.groupConvId.trim()) || room?.groupConvId;

    if (room) {
      const remaining = endForAll
        ? []
        : room.participants.filter((p) => p.id && p.id !== userId);
      if (remaining.length === 0) {
        activeMeetRooms.delete(callId);
      } else {
        room.participants = remaining;
        room.updatedAt = now;
        activeMeetRooms.set(callId, room);
      }
    }

    const stillActiveRoom = callId ? activeMeetRooms.get(callId) : undefined;
    if (groupConvId && platformStore.conversations[groupConvId]) {
      const conv = platformStore.conversations[groupConvId];
      if (!stillActiveRoom) {
        if (!conv.activeMeet || conv.activeMeet.callId === callId) {
          conv.activeMeet = null;
        }
        const gMsgs: any[] = Array.isArray(platformStore.messages[groupConvId])
          ? platformStore.messages[groupConvId]
          : [];
        const changedMsgs: any[] = [];
        for (const m of gMsgs) {
          if (m?.meetInvite && m.meetInvite.callId === callId && !m.meetInvite.endedAt) {
            m.meetInvite = { ...m.meetInvite, endedAt: nowIso };
            m.updatedAtMs = now;
            changedMsgs.push(m);
          }
        }
        conv.updatedAtMs = now;
        platformStore.conversations[groupConvId] = conv;
        broadcastWsDelta(
          {
            conversations: [conv],
            messages: changedMsgs.length > 0 ? { [groupConvId]: changedMsgs } : undefined,
          },
          conv.participantIds
        );
        savePlatformStoreImmediate();
      } else {
        conv.activeMeet = {
          callId: stillActiveRoom.callId,
          meetCode: stillActiveRoom.meetCode,
          hostId: stillActiveRoom.hostId,
          hostName: stillActiveRoom.hostName,
          title: stillActiveRoom.title,
          isVideo: stillActiveRoom.isVideo,
          startedAt: stillActiveRoom.startedAt,
          participantIds: stillActiveRoom.participants.map((p) => p.id),
          callMode: stillActiveRoom.callMode,
        };
        conv.updatedAtMs = now;
        platformStore.conversations[groupConvId] = conv;
        broadcastWsDelta({ conversations: [conv] }, conv.participantIds);
      }
    }

    res.json({ ok: true, active: Boolean(stillActiveRoom), meet: stillActiveRoom || null });
  });

  app.get('/api/meets/active', (_req: Request, res: Response) => {
    pruneActiveMeetRooms();
    const list = Array.from(activeMeetRooms.values())
      .filter((r) => !r.groupConvId || r.callMode === 'juktora_meet')
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ ok: true, meets: list, serverTime: Date.now() });
  });

  app.get('/api/meets/lookup/:codeOrCallId', (req: Request, res: Response) => {
    pruneActiveMeetRooms();
    const raw = String(req.params.codeOrCallId || '').trim();
    if (!raw) {
      res.status(404).json({ ok: false, error: 'Invalid meeting code' });
      return;
    }
    const direct = activeMeetRooms.get(raw);
    if (direct) {
      res.json({ ok: true, meet: direct, serverTime: Date.now() });
      return;
    }
    const norm = normalizeMeetCodeKey(raw);
    for (const room of activeMeetRooms.values()) {
      if (normalizeMeetCodeKey(room.meetCode) === norm) {
        res.json({ ok: true, meet: room, serverTime: Date.now() });
        return;
      }
    }
    res.status(404).json({
      ok: false,
      error: 'No active meeting found for that code, or the meeting has ended.',
    });
  });

  app.post('/api/calls/signal', (req: Request, res: Response) => {
    pruneCallSignals();
    const b = req.body || {};
    const toUserId = String(b.toUserId || '').trim();
    const fromUserId = String(b.fromUserId || '').trim();
    const callId = String(b.callId || '').trim();
    const signalType = String(b.signalType || '').trim() as CallSignalPacket['signalType'];

    if (!toUserId || !fromUserId || !callId || !signalType) {
      res.status(400).json({ ok: false, error: 'Invalid call signal' });
      return;
    }

    const pkt: CallSignalPacket = {
      id: typeof b.id === 'string' && b.id ? b.id : `sig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      callId,
      fromUserId,
      fromName: String(b.fromName || 'Juktora Member').slice(0, 80),
      fromAvatar: typeof b.fromAvatar === 'string' ? b.fromAvatar : undefined,
      toUserId,
      callType: b.callType === 'video' ? 'video' : 'audio',
      signalType,
      sdp: b.sdp,
      candidate: b.candidate,
      lowDataMode: Boolean(b.lowDataMode),
      ...(typeof b.cameraOn === 'boolean' ? { cameraOn: b.cameraOn } : {}),
      ...(typeof b.screenShareOn === 'boolean' ? { screenShareOn: b.screenShareOn } : {}),
      ...(typeof b.isMeshJoin === 'boolean' ? { isMeshJoin: b.isMeshJoin } : {}),
      ...(typeof b.groupTitle === 'string' && b.groupTitle ? { groupTitle: b.groupTitle.slice(0, 80) } : {}),
      ...(typeof b.groupConvId === 'string' && b.groupConvId ? { groupConvId: b.groupConvId.slice(0, 100) } : {}),
      ...(typeof b.meetCode === 'string' && b.meetCode ? { meetCode: b.meetCode.slice(0, 24) } : {}),
      ...(typeof b.handRaised === 'boolean' ? { handRaised: b.handRaised } : {}),
      ...(typeof b.reactionEmoji === 'string' && b.reactionEmoji ? { reactionEmoji: b.reactionEmoji.slice(0, 16) } : {}),
      ...(typeof b.captionText === 'string' && b.captionText ? { captionText: b.captionText.slice(0, 280) } : {}),
      ...(typeof b.forceMute === 'boolean' ? { forceMute: b.forceMute } : {}),
      ...(b.meetChatMsg && typeof b.meetChatMsg === 'object'
        ? {
            meetChatMsg: {
              id: String(b.meetChatMsg.id || `mchat_${Date.now()}`),
              senderId: String(b.meetChatMsg.senderId || fromUserId),
              senderName: String(b.meetChatMsg.senderName || b.fromName || 'Member').slice(0, 80),
              senderAvatar:
                typeof b.meetChatMsg.senderAvatar === 'string'
                  ? b.meetChatMsg.senderAvatar
                  : undefined,
              text: String(b.meetChatMsg.text || '').slice(0, 600),
              createdAt: String(b.meetChatMsg.createdAt || new Date().toISOString()),
            },
          }
        : {}),
      ...(Array.isArray(b.roomPeers) ? { roomPeers: b.roomPeers.slice(0, 24) } : {}),
      createdAt: Date.now(),
    };

    // If recipient has ignored caller in Messenger, block ringing and silently record call in Spam!
    const recipientRecord = platformStore.users[toUserId];
    const isIgnoredByRecipient = Boolean(
      recipientRecord &&
        Array.isArray(recipientRecord.messengerIgnoredUserIds) &&
        recipientRecord.messengerIgnoredUserIds.includes(fromUserId)
    );

    if (isIgnoredByRecipient) {
      if (signalType === 'offer' && !pkt.isMeshJoin) {
        const nowMs = pkt.createdAt;
        const nowIso = new Date(nowMs).toISOString();
        const canonicalConvId = `conv_${[fromUserId, toUserId].sort().join('_')}`;
        const existingConv = platformStore.conversations[canonicalConvId];
        const existingMsgs: any[] = Array.isArray(platformStore.messages[canonicalConvId])
          ? platformStore.messages[canonicalConvId]
          : [];
        const spamCallMsgId = `msg_spamcall_${callId}`;
        if (!existingMsgs.some((m) => m && m.id === spamCallMsgId)) {
          const callLabel = pkt.callType === 'video' ? '📹 Video call' : '📞 Audio call';
          const spamCallMsg = {
            id: spamCallMsgId,
            conversationId: canonicalConvId,
            senderId: fromUserId,
            text: callLabel,
            callLog: {
              callType: pkt.callType,
              status: 'missed',
            },
            createdAt: nowIso,
            deliveredTo: [fromUserId],
            readBy: [fromUserId],
            reactions: {},
            updatedAtMs: nowMs,
          };
          const nextMsgs = [...existingMsgs, spamCallMsg];
          platformStore.messages[canonicalConvId] = nextMsgs;
          const unreadCount: Record<string, number> = {
            ...(existingConv?.unreadCount || {}),
            [fromUserId]: existingConv?.unreadCount?.[fromUserId] || 0,
            [toUserId]: (existingConv?.unreadCount?.[toUserId] || 0) + 1,
          };
          const nextConv: Record<string, any> = {
            ...(existingConv || {}),
            id: canonicalConvId,
            participantIds: [fromUserId, toUserId],
            isEncrypted: true,
            theme: existingConv?.theme || 'blue',
            unreadCount,
            lastMessage: {
              text: callLabel,
              senderId: fromUserId,
              createdAt: nowIso,
            },
            lastMessageAtMs: nowMs,
            updatedAt: nowIso,
            updatedAtMs: nowMs,
          };
          platformStore.conversations[canonicalConvId] = nextConv;
          broadcastWsDelta(
            {
              conversations: [nextConv],
              messages: { [canonicalConvId]: [spamCallMsg] },
            },
            [toUserId, fromUserId]
          );
          savePlatformStoreImmediate();
          void saveConversationAndMessagesToCloudImmediate({
            conversation: nextConv,
            messages: nextMsgs,
            store: platformStore,
          }).catch(() => {});
        }
      }
      res.json({ ok: true, id: pkt.id, serverTime: pkt.createdAt });
      return;
    }

    let existing = callSignalInbox.get(toUserId) || [];
    if (signalType === 'hangup' || signalType === 'busy') {
      // Remove any pending unanswered offer from this sender for this callId so receiver stops ringing immediately
      existing = existing.filter(
        (p) => !(p.callId === callId && p.fromUserId === fromUserId && p.signalType === 'offer')
      );
      void sendWebPushToUser(toUserId, {
        kind: 'close_call',
        callId,
        callerId: fromUserId,
      });
    } else if (signalType === 'offer' && !pkt.isMeshJoin) {
      void sendWebPushToUser(toUserId, {
        kind: 'call',
        callId,
        callerId: fromUserId,
        callerName: pkt.groupTitle ? `${pkt.fromName} (${pkt.groupTitle})` : pkt.fromName,
        avatar: pkt.fromAvatar || '/pwa-192x192.png',
        isVideo: pkt.callType === 'video',
        url: `/?openBubble=${encodeURIComponent(fromUserId)}&incomingCall=${encodeURIComponent(callId)}`,
      });
    }
    existing.push(pkt);
    callSignalInbox.set(toUserId, existing.slice(-250));
    sendWsDirectToUser(toUserId, { type: 'call:signal', signal: pkt });
    res.json({ ok: true, id: pkt.id, serverTime: pkt.createdAt });
  });

  app.get('/api/calls/poll/:userId', (req: Request, res: Response) => {
    pruneCallSignals();
    const userId = String(req.params.userId || '').trim();
    const since = Number(req.query.since) || 0;
    if (!userId) {
      res.json({ ok: true, signals: [], serverTime: Date.now() });
      return;
    }
    const list = (callSignalInbox.get(userId) || []).filter((p) => p.createdAt > since);
    res.json({ ok: true, signals: list, serverTime: Date.now() });
  });

  app.post('/api/calls/ack', (req: Request, res: Response) => {
    const b = req.body || {};
    const userId = String(b.userId || '').trim();
    const signalIds: string[] = Array.isArray(b.signalIds) ? b.signalIds : [];
    if (userId && signalIds.length > 0) {
      const ackSet = new Set(signalIds);
      const list = callSignalInbox.get(userId) || [];
      callSignalInbox.set(
        userId,
        list.filter((p) => !ackSet.has(p.id))
      );
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // SERVER-AUTHORITATIVE PERMANENT ACCOUNT AUTHENTICATION (Cloud Firestore Backed)
  // =========================================================================
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const cleanName = String(body.name || '').trim();
      const rawIdentifier = convertBengaliDigitsToAscii(String(body.identifier || '')).trim();
      const cleanPass = String(body.password || '').trim();
      const rawUsername = String(body.username || '').trim();
      const cleanNickname = String(body.nickname || '').trim() || undefined;

      if (!cleanName) {
        res.status(400).json({ ok: false, error: 'Please enter your full name.' });
        return;
      }
      if (!rawIdentifier) {
        res.status(400).json({ ok: false, error: 'Please enter your mobile number or email address.' });
        return;
      }
      if (cleanPass.length < 4) {
        res.status(400).json({ ok: false, error: 'Password must be at least 4 characters.' });
        return;
      }

      const isEmail = rawIdentifier.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier);
      const canonicalPhone = !isEmail ? canonicalizeUserPhone(rawIdentifier) : '';
      const isPhone = Boolean(canonicalPhone);

      if (!isEmail && !isPhone) {
        res.status(400).json({
          ok: false,
          error: 'Please enter a valid mobile number (e.g. 017xxxxxxxx) or a valid email address.',
        });
        return;
      }

      // Refresh latest accounts from Cloud Firestore so duplicate checks are globally accurate across all instances
      await refreshUsersFromCloud(platformStore, sanitizeServerUser);

      const lowerEmail = isEmail ? rawIdentifier.toLowerCase() : '';
      const duplicate = Object.values(platformStore.users).find((u: any) => {
        if (isEmail && u.email && String(u.email).trim().toLowerCase() === lowerEmail) return true;
        if (isPhone && u.phone && canonicalizeUserPhone(String(u.phone)) === canonicalPhone) return true;
        return false;
      });

      if (duplicate) {
        res.status(409).json({
          ok: false,
          error: `This ${isEmail ? 'email address' : 'mobile number'} is already registered. Please log in with your password.`,
        });
        return;
      }

      let finalUsername = '';
      if (rawUsername) {
        const normalized = normalizeUserHandle(rawUsername);
        if (normalized.length < 3) {
          res.status(400).json({
            ok: false,
            error: 'Username must be at least 3 characters (letters, numbers, . or _).',
          });
          return;
        }
        if (normalized.length > 24) {
          res.status(400).json({
            ok: false,
            error: 'Username cannot exceed 24 characters.',
          });
          return;
        }
        const handleTaken = Object.values(platformStore.users).some(
          (u: any) => String(u.username || '').toLowerCase() === normalized
        );
        if (handleTaken) {
          res.status(409).json({
            ok: false,
            error: `@${normalized} is already taken. Try another username.`,
          });
          return;
        }
        finalUsername = normalized;
      } else {
        const baseSlug = isEmail
          ? lowerEmail.split('@')[0].replace(/[^a-z0-9._]/g, '_')
          : cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') ||
            `user_${canonicalPhone.replace(/\D/g, '').slice(-4) || Math.floor(Math.random() * 9000 + 1000)}`;
        let candidate =
          baseSlug.length >= 3
            ? baseSlug.slice(0, 20)
            : `user_${canonicalPhone.replace(/\D/g, '').slice(-4) || Math.floor(Math.random() * 9000 + 1000)}`;
        let suffix = 1;
        while (
          Object.values(platformStore.users).some(
            (u: any) => String(u.username || '').toLowerCase() === candidate
          )
        ) {
          candidate = `${baseSlug.slice(0, 18)}${suffix}`;
          suffix += 1;
        }
        finalUsername = candidate;
      }

      const isPrimaryOwner = isEmail && lowerEmail === SOLE_SUPER_ADMIN_EMAIL;
      const nowMs = Date.now();
      const newId = `user_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date(nowMs).toISOString();

      const newUser: Record<string, any> = {
        id: newId,
        name: cleanName.slice(0, 80),
        nickname: cleanNickname ? cleanNickname.slice(0, 30) : undefined,
        username: finalUsername,
        email: isEmail ? lowerEmail : undefined,
        phone: isPhone ? canonicalPhone : undefined,
        password: hashPasswordScrypt(cleanPass),
        avatar:
          typeof body.avatar === 'string' && body.avatar
            ? body.avatar
            : `https://images.unsplash.com/photo-${1534528741775 + Math.floor(Math.random() * 1000)}?w=150&auto=format&fit=crop&q=80`,
        coverPhoto:
          typeof body.coverPhoto === 'string' && body.coverPhoto
            ? body.coverPhoto
            : 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&auto=format&fit=crop&q=80',
        bio: 'Member at Juktora community! 👋',
        location: typeof body.location === 'string' && body.location.trim() ? body.location.trim() : 'Bangladesh',
        country: typeof body.country === 'string' && body.country.trim() ? body.country.trim() : 'Bangladesh',
        joinedDate: new Date(nowMs).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        createdAtIso: nowIso,
        updatedAtMs: nowMs,
        isActive: true,
        lastActive: 'Active now',
        friendIds: [],
        pendingIncomingRequestIds: [],
        pendingOutgoingRequestIds: [],
        starsBalance: 0,
        starsReceived: 0,
        starsWithdrawnTotal: 0,
        juktoraCoins: 0,
        totalUsdAdded: 0,
        receivedStarGifts: [],
        isNewlyRegistered: true,
        role: isPrimaryOwner ? 'admin' : 'user',
        adminRole: isPrimaryOwner ? 'super_admin' : undefined,
        accountStatus: 'active',
      };

      platformStore.users[newId] = newUser;
      savePlatformStoreImmediate();
      // Commit account permanently to Google Cloud Firestore BEFORE returning success
      await saveUserToCloudImmediate(newUser, platformStore);
      broadcastWsDelta({ users: [newUser] });

      const isViewerAdmin = newUser.role === 'admin' || Boolean(newUser.adminRole);
      sendCompressedJson(req, res, {
        ok: true,
        user: toPublicUser(newUser, newId, isViewerAdmin),
        users: Object.values(platformStore.users).map((u) => toPublicUser(u, newId, isViewerAdmin)),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Register endpoint error:', err);
      res.status(500).json({ ok: false, error: 'Could not register account right now. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const rawIdentifier = convertBengaliDigitsToAscii(String(body.identifier || '')).trim();
      const cleanPass = String(body.password || '').trim();

      if (!rawIdentifier || !cleanPass) {
        res.status(400).json({
          ok: false,
          error: 'Please enter your email, phone number, or @username and password.',
        });
        return;
      }

      let found = findUserInMemoryByIdentifier(rawIdentifier);

      // If not found in memory or password changed on another instance, check Cloud Firestore O(1) index + manifest
      if (!found || (found.password && !verifyPasswordScrypt(cleanPass, found.password))) {
        const isEmail = rawIdentifier.includes('@');
        const canonicalPhone = !isEmail ? canonicalizeUserPhone(rawIdentifier) : '';
        const handle = normalizeUserHandle(rawIdentifier);

        let cloudCandidate: any | null = null;
        if (isEmail) {
          cloudCandidate = await findCloudUserByLookupKey('email', rawIdentifier.toLowerCase());
        } else if (canonicalPhone) {
          cloudCandidate = await findCloudUserByLookupKey('phone', canonicalPhone);
        }
        if (!cloudCandidate && handle) {
          cloudCandidate = await findCloudUserByLookupKey('username', handle);
        }

        if (cloudCandidate) {
          const cleanCloud = sanitizeServerUser(cloudCandidate);
          if (cleanCloud) {
            platformStore.users[cleanCloud.id] = {
              ...platformStore.users[cleanCloud.id],
              ...cleanCloud,
              password: cleanCloud.password || platformStore.users[cleanCloud.id]?.password,
            };
          }
        } else {
          await refreshUsersFromCloud(platformStore, sanitizeServerUser);
        }

        found = findUserInMemoryByIdentifier(rawIdentifier);
      }

      if (!found) {
        res.status(404).json({
          ok: false,
          error: 'No account found with this username, phone number, or email.',
        });
        return;
      }

      if (found.password && !verifyPasswordScrypt(cleanPass, found.password)) {
        res.status(401).json({
          ok: false,
          error: 'Incorrect password. Please try again.',
        });
        return;
      }

      if (found.accountStatus === 'banned') {
        res.status(403).json({
          ok: false,
          error: `This account has been permanently banned. Reason: ${found.statusReason || 'Community Standards violation'}.`,
        });
        return;
      }

      if (found.accountStatus === 'suspended') {
        if (found.suspendedUntil && new Date(found.suspendedUntil).getTime() <= Date.now()) {
          found.accountStatus = 'active';
          found.suspendedUntil = undefined;
        } else {
          res.status(403).json({
            ok: false,
            error: `This account is temporarily suspended${
              found.suspendedUntil
                ? ` until ${new Date(found.suspendedUntil).toLocaleDateString('en-US')}`
                : ''
            }. Reason: ${found.statusReason || 'Policy review'}.`,
          });
          return;
        }
      }

      let upgradedPasswordHash = false;
      if (found.password && !isScryptHash(found.password)) {
        found.password = hashPasswordScrypt(cleanPass);
        upgradedPasswordHash = true;
      }
      found.isActive = true;
      found.lastActive = 'Active now';
      platformStore.users[found.id] = found;
      savePlatformStoreImmediate();
      if (upgradedPasswordHash) {
        found.updatedAtMs = Date.now();
        void saveUserToCloudImmediate(found, platformStore);
      }

      const isViewerAdmin = found.role === 'admin' || Boolean(found.adminRole);
      sendCompressedJson(req, res, {
        ok: true,
        user: toPublicUser(found, found.id, isViewerAdmin),
        users: Object.values(platformStore.users).map((u) => toPublicUser(u, found.id, isViewerAdmin)),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Login endpoint error:', err);
      res.status(500).json({ ok: false, error: 'Failed to log in. Please try again.' });
    }
  });

  app.get('/api/auth/session/:userId', async (req: Request, res: Response) => {
    try {
      const userId = String(req.params.userId || '').trim();
      if (!userId || LEGACY_DEMO_USER_IDS.has(userId)) {
        res.status(404).json({ ok: false });
        return;
      }
      let user = platformStore.users[userId];
      if (!user) {
        const cloudUser = await readCloudUserById(userId);
        const clean = cloudUser ? sanitizeServerUser(cloudUser) : null;
        if (clean) {
          platformStore.users[clean.id] = clean;
          user = clean;
        }
      }
      if (!user) {
        res.status(404).json({ ok: false });
        return;
      }
      if (user.accountStatus === 'banned') {
        res.status(403).json({ ok: false, banned: true });
        return;
      }
      res.json({ ok: true, user: toPublicUser(user, userId, user.role === 'admin' || Boolean(user.adminRole)), serverTime: Date.now() });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  // =========================================================================
  // ACCOUNT CONTACT UPDATE (CHANGE EMAIL & MOBILE NUMBER ANYTIME)
  // + PASSWORD CHANGE + FACEBOOK-STYLE FORGOT PASSWORD RECOVERY
  // =========================================================================
  function maskEmailAddress(email?: string): string {
    if (!email || !email.includes('@')) return '';
    const [local, domain] = email.trim().split('@');
    if (!local || !domain) return '';
    if (local.length <= 2) return `${local[0]}***@${domain}`;
    return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(3, local.length - 3)))}${local.slice(-1)}@${domain}`;
  }

  function maskPhoneNumber(phone?: string): string {
    if (!phone) return '';
    const clean = phone.trim();
    if (clean.length <= 5) return `${clean.slice(0, 2)}***`;
    return `${clean.slice(0, 3)}${'*'.repeat(Math.max(4, clean.length - 6))}${clean.slice(-3)}`;
  }

  interface PasswordResetChallenge {
    userId: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    resetToken?: string;
    tokenExpiresAt?: number;
  }
  const passwordResetChallenges = new Map<string, PasswordResetChallenge>();

  function hashResetCode(userId: string, code: string): string {
    return crypto.createHash('sha256').update(`jk_reset:${userId}:${code}`).digest('hex');
  }

  interface ContactChangeChallenge {
    userId: string;
    channel: 'email' | 'phone';
    oldEmail: string;
    oldPhone: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    changeToken?: string;
    tokenExpiresAt?: number;
  }
  const contactChangeChallenges = new Map<string, ContactChangeChallenge>();

  function hashContactChangeCode(userId: string, code: string): string {
    return crypto.createHash('sha256').update(`jk_contact_otp:${userId}:${code}`).digest('hex');
  }

  app.post('/api/auth/contact-change/send-code', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const userId = String(body.userId || '').trim();
      const preferredChannel: 'email' | 'phone' = body.channel === 'phone' ? 'phone' : 'email';

      if (!userId || LEGACY_DEMO_USER_IDS.has(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid account session.' });
        return;
      }

      let user = platformStore.users[userId];
      if (!user) {
        const cloudUser = await readCloudUserById(userId);
        const clean = cloudUser ? sanitizeServerUser(cloudUser) : null;
        if (clean) {
          platformStore.users[clean.id] = clean;
          user = clean;
        }
      }
      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      const oldEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
      const oldPhone =
        typeof user.phone === 'string'
          ? canonicalizeUserPhone(user.phone) || user.phone.trim()
          : '';

      if (!oldEmail && !oldPhone) {
        const directToken = crypto.randomBytes(24).toString('hex');
        contactChangeChallenges.set(userId, {
          userId,
          channel: 'email',
          oldEmail: '',
          oldPhone: '',
          codeHash: '',
          expiresAt: Date.now() + 10 * 60 * 1000,
          attempts: 0,
          changeToken: directToken,
          tokenExpiresAt: Date.now() + 10 * 60 * 1000,
        });
        res.json({
          ok: true,
          noExistingContact: true,
          changeToken: directToken,
        });
        return;
      }

      const resolvedChannel: 'email' | 'phone' =
        preferredChannel === 'phone' && oldPhone
          ? 'phone'
          : preferredChannel === 'email' && oldEmail
          ? 'email'
          : oldEmail
          ? 'email'
          : 'phone';

      const now = Date.now();
      for (const [k, v] of contactChangeChallenges.entries()) {
        if (v.expiresAt < now && (!v.tokenExpiresAt || v.tokenExpiresAt < now)) {
          contactChangeChallenges.delete(k);
        }
      }

      const code = String(crypto.randomInt(100000, 1000000));
      contactChangeChallenges.set(userId, {
        userId,
        channel: resolvedChannel,
        oldEmail,
        oldPhone,
        codeHash: hashContactChangeCode(userId, code),
        expiresAt: now + 10 * 60 * 1000,
        attempts: 0,
      });

      const maskedOldDestination =
        resolvedChannel === 'phone' ? maskPhoneNumber(oldPhone) : maskEmailAddress(oldEmail);

      // Also deliver an in-app security notification to the account
      const secNotif = {
        id: `notif_sec_${userId}_${now}`,
        recipientId: userId,
        senderId: userId,
        type: 'post_like',
        targetView: 'profile',
        customText: `🔐 আপনার ইমেইল/নাম্বার পরিবর্তনের নিরাপত্তা কোড: ${code} (পুরনো ${
          resolvedChannel === 'phone' ? 'নাম্বার' : 'ইমেইল'
        } ${maskedOldDestination}-এ পাঠানো হয়েছে)।`,
        createdAt: new Date(now).toISOString(),
        updatedAtMs: now,
        read: false,
      };
      platformStore.notifications[secNotif.id] = secNotif;
      savePlatformStoreImmediate();
      broadcastWsDelta({ notifications: [secNotif] }, [userId]);

      res.json({
        ok: true,
        channel: resolvedChannel,
        maskedOldDestination,
        hasOldEmail: Boolean(oldEmail),
        hasOldPhone: Boolean(oldPhone),
        maskedOldEmail: maskEmailAddress(oldEmail),
        maskedOldPhone: maskPhoneNumber(oldPhone),
        expiresInSec: 600,
        securityCode: code,
      });
    } catch (err) {
      console.error('Contact change send-code error:', err);
      res.status(500).json({ ok: false, error: 'Failed to send verification code.' });
    }
  });

  app.post('/api/auth/contact-change/verify-code', async (req: Request, res: Response) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const code = convertBengaliDigitsToAscii(String(req.body?.code || ''))
        .replace(/\D/g, '')
        .trim();
      const challenge = contactChangeChallenges.get(userId);

      if (!challenge || challenge.expiresAt < Date.now()) {
        contactChangeChallenges.delete(userId);
        res.status(400).json({
          ok: false,
          error: 'Verification code expired. Please send a new code to your previous email or number.',
        });
        return;
      }

      if (challenge.attempts >= 5) {
        contactChangeChallenges.delete(userId);
        res.status(429).json({
          ok: false,
          error: 'Too many invalid attempts. Please request a new code.',
        });
        return;
      }

      challenge.attempts += 1;
      const incomingHash = hashContactChangeCode(userId, code);
      const isMatch =
        incomingHash.length === challenge.codeHash.length &&
        crypto.timingSafeEqual(Buffer.from(incomingHash), Buffer.from(challenge.codeHash));

      if (!isMatch) {
        res.status(401).json({
          ok: false,
          error: 'Invalid 6-digit verification code. Please check the code sent to your previous contact.',
        });
        return;
      }

      const changeToken = crypto.randomBytes(24).toString('hex');
      challenge.changeToken = changeToken;
      challenge.tokenExpiresAt = Date.now() + 10 * 60 * 1000;
      contactChangeChallenges.set(userId, challenge);

      res.json({ ok: true, changeToken });
    } catch (err) {
      console.error('Contact change verify-code error:', err);
      res.status(500).json({ ok: false, error: 'Could not verify code.' });
    }
  });

  app.post('/api/auth/update-contact', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const userId = String(body.userId || '').trim();
      const rawEmail = convertBengaliDigitsToAscii(String(body.email ?? '')).trim().toLowerCase();
      const rawPhone = convertBengaliDigitsToAscii(String(body.phone ?? '')).trim();
      const changeToken = String(body.changeToken || '').trim();

      if (!userId || LEGACY_DEMO_USER_IDS.has(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid account session.' });
        return;
      }

      await refreshUsersFromCloud(platformStore, sanitizeServerUser).catch(() => {});
      let user = platformStore.users[userId];
      if (!user) {
        const cloudUser = await readCloudUserById(userId);
        const clean = cloudUser ? sanitizeServerUser(cloudUser) : null;
        if (clean) {
          platformStore.users[clean.id] = clean;
          user = clean;
        }
      }
      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      let nextEmail = '';
      if (rawEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
          return;
        }
        nextEmail = rawEmail;
      }

      let nextPhone = '';
      if (rawPhone) {
        const canonical = canonicalizeUserPhone(rawPhone);
        if (!canonical) {
          res.status(400).json({
            ok: false,
            error: 'Please enter a valid mobile number (e.g. 017XXXXXXXX).',
          });
          return;
        }
        nextPhone = canonical;
      }

      if (!nextEmail && !nextPhone) {
        res.status(400).json({
          ok: false,
          error: 'At least one email address or mobile number is required on your account.',
        });
        return;
      }

      const prevEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
      const prevPhone =
        typeof user.phone === 'string'
          ? canonicalizeUserPhone(user.phone) || user.phone.trim()
          : '';

      const emailChanged = prevEmail !== nextEmail;
      const phoneChanged = prevPhone !== nextPhone;

      // Mandatory Old-Email / Old-Number Code Verification when account already has email or phone
      if ((prevEmail || prevPhone) && (emailChanged || phoneChanged)) {
        const challenge = contactChangeChallenges.get(userId);
        if (
          !challenge ||
          !challenge.changeToken ||
          challenge.changeToken !== changeToken ||
          !challenge.tokenExpiresAt ||
          challenge.tokenExpiresAt < Date.now()
        ) {
          res.status(403).json({
            ok: false,
            verificationRequired: true,
            error:
              'আপনার আগের ইমেইল বা মোবাইল নাম্বারে পাঠানো ৬-ডিজিটের ভেরিফিকেশন কোড ভেরিফাই না করে ইমেইল বা নাম্বার পরিবর্তন করা যাবে না।',
          });
          return;
        }
      }

      for (const other of Object.values(platformStore.users)) {
        if (!other || other.id === userId) continue;
        if (nextEmail && other.email && String(other.email).trim().toLowerCase() === nextEmail) {
          res.status(409).json({
            ok: false,
            error: 'This email address is already linked to another Juktora account.',
          });
          return;
        }
        if (nextPhone && other.phone) {
          const otherPhone = canonicalizeUserPhone(String(other.phone)) || String(other.phone).trim();
          if (otherPhone === nextPhone) {
            res.status(409).json({
              ok: false,
              error: 'This mobile number is already linked to another Juktora account.',
            });
            return;
          }
        }
      }

      contactChangeChallenges.delete(userId);

      if (prevEmail && prevEmail !== nextEmail) {
        await releaseUserLookupIndex('email', prevEmail).catch(() => {});
      }
      if (prevPhone && prevPhone !== nextPhone) {
        await releaseUserLookupIndex('phone', prevPhone).catch(() => {});
      }

      if (nextEmail) {
        user.email = nextEmail;
      } else {
        delete user.email;
      }
      if (nextPhone) {
        user.phone = nextPhone;
      } else {
        delete user.phone;
      }

      // Preserve sole super_admin status strictly for SOLE_SUPER_ADMIN_ID / SOLE_SUPER_ADMIN_EMAIL
      if (user.id === SOLE_SUPER_ADMIN_ID || nextEmail === SOLE_SUPER_ADMIN_EMAIL) {
        user.role = 'admin';
        user.adminRole = 'super_admin';
      } else if (user.adminRole === 'super_admin') {
        user.role = 'user';
        delete user.adminRole;
      }

      user.updatedAtMs = Date.now();
      platformStore.users[user.id] = user;
      savePlatformStoreImmediate();
      void saveUserToCloudImmediate(user, platformStore);
      broadcastWsDelta({ users: [user] });

      const isAdmin = user.role === 'admin' || Boolean(user.adminRole);
      res.json({
        ok: true,
        user: toPublicUser(user, user.id, isAdmin),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Update contact error:', err);
      res.status(500).json({ ok: false, error: 'Could not update contact info right now.' });
    }
  });

  app.post('/api/auth/change-password', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const userId = String(body.userId || '').trim();
      const currentPassword = String(body.currentPassword || '').trim();
      const newPassword = String(body.newPassword || '').trim();

      if (!userId || LEGACY_DEMO_USER_IDS.has(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid account session.' });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({
          ok: false,
          error: 'New password must be at least 6 characters long.',
        });
        return;
      }

      let user = platformStore.users[userId];
      if (!user || !user.password) {
        const cloudUser = await readCloudUserById(userId);
        if (cloudUser) {
          const clean = sanitizeServerUser(cloudUser);
          if (clean) {
            platformStore.users[clean.id] = {
              ...user,
              ...clean,
              password: clean.password || user?.password,
            };
            user = platformStore.users[clean.id];
          }
        }
      }

      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      if (user.password) {
        if (!currentPassword) {
          res.status(400).json({ ok: false, error: 'Please enter your current password.' });
          return;
        }
        if (!verifyPasswordScrypt(currentPassword, user.password)) {
          res.status(401).json({
            ok: false,
            error: 'Your current password is incorrect.',
          });
          return;
        }
      }

      user.password = hashPasswordScrypt(newPassword);
      user.updatedAtMs = Date.now();
      platformStore.users[user.id] = user;
      savePlatformStoreImmediate();
      await saveUserToCloudImmediate(user, platformStore);

      res.json({ ok: true, serverTime: Date.now() });
    } catch (err) {
      console.error('Change password error:', err);
      res.status(500).json({ ok: false, error: 'Could not update password right now.' });
    }
  });

  app.post('/api/auth/forgot-password/find', async (req: Request, res: Response) => {
    try {
      const rawIdentifier = convertBengaliDigitsToAscii(String(req.body?.identifier || '')).trim();
      if (!rawIdentifier) {
        res.status(400).json({
          ok: false,
          error: 'Please enter your email address, mobile number, or @username.',
        });
        return;
      }

      let found = findUserInMemoryByIdentifier(rawIdentifier);
      if (!found) {
        const isEmail = rawIdentifier.includes('@');
        const canonicalPhone = !isEmail ? canonicalizeUserPhone(rawIdentifier) : '';
        const handle = normalizeUserHandle(rawIdentifier);
        let cloudCandidate: any | null = null;
        if (isEmail) {
          cloudCandidate = await findCloudUserByLookupKey('email', rawIdentifier.toLowerCase());
        } else if (canonicalPhone) {
          cloudCandidate = await findCloudUserByLookupKey('phone', canonicalPhone);
        }
        if (!cloudCandidate && handle) {
          cloudCandidate = await findCloudUserByLookupKey('username', handle);
        }
        if (cloudCandidate) {
          const clean = sanitizeServerUser(cloudCandidate);
          if (clean) {
            platformStore.users[clean.id] = {
              ...platformStore.users[clean.id],
              ...clean,
              password: clean.password || platformStore.users[clean.id]?.password,
            };
            found = platformStore.users[clean.id];
          }
        } else {
          await refreshUsersFromCloud(platformStore, sanitizeServerUser);
          found = findUserInMemoryByIdentifier(rawIdentifier);
        }
      }

      if (!found) {
        res.status(404).json({
          ok: false,
          error: 'No Juktora account matched that email address, mobile number, or username.',
        });
        return;
      }

      res.json({
        ok: true,
        account: {
          id: found.id,
          name: found.name,
          username: found.username,
          avatar: found.avatar,
          hasEmail: Boolean(found.email),
          hasPhone: Boolean(found.phone),
          maskedEmail: maskEmailAddress(found.email),
          maskedPhone: maskPhoneNumber(found.phone),
        },
      });
    } catch (err) {
      console.error('Forgot password find error:', err);
      res.status(500).json({ ok: false, error: 'Search failed. Please try again.' });
    }
  });

  app.post('/api/auth/forgot-password/send-code', async (req: Request, res: Response) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const channel: 'email' | 'phone' = req.body?.channel === 'phone' ? 'phone' : 'email';
      const user = userId ? platformStore.users[userId] : undefined;
      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found. Please search again.' });
        return;
      }

      // Prune expired challenges
      const now = Date.now();
      for (const [k, v] of passwordResetChallenges.entries()) {
        if (v.expiresAt < now && (!v.tokenExpiresAt || v.tokenExpiresAt < now)) {
          passwordResetChallenges.delete(k);
        }
      }

      const code = String(crypto.randomInt(100000, 1000000));
      passwordResetChallenges.set(userId, {
        userId,
        codeHash: hashResetCode(userId, code),
        expiresAt: now + 10 * 60 * 1000,
        attempts: 0,
      });

      const resolvedChannel: 'email' | 'phone' =
        channel === 'phone' && user.phone
          ? 'phone'
          : user.email
          ? 'email'
          : user.phone
          ? 'phone'
          : 'email';
      const maskedDestination =
        resolvedChannel === 'phone'
          ? maskPhoneNumber(user.phone)
          : maskEmailAddress(user.email) || `@${user.username}`;

      res.json({
        ok: true,
        channel: resolvedChannel,
        maskedDestination,
        expiresInSec: 600,
        securityCode: code,
      });
    } catch (err) {
      console.error('Forgot password send-code error:', err);
      res.status(500).json({ ok: false, error: 'Failed to generate security code.' });
    }
  });

  app.post('/api/auth/forgot-password/verify-code', async (req: Request, res: Response) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const code = convertBengaliDigitsToAscii(String(req.body?.code || '')).replace(/\D/g, '').trim();
      const challenge = passwordResetChallenges.get(userId);

      if (!challenge || challenge.expiresAt < Date.now()) {
        passwordResetChallenges.delete(userId);
        res.status(400).json({
          ok: false,
          error: 'This security code has expired. Please request a new 6-digit code.',
        });
        return;
      }

      if (challenge.attempts >= 5) {
        passwordResetChallenges.delete(userId);
        res.status(429).json({
          ok: false,
          error: 'Too many invalid attempts. Please request a new security code.',
        });
        return;
      }

      challenge.attempts += 1;
      const incomingHash = hashResetCode(userId, code);
      const isMatch =
        incomingHash.length === challenge.codeHash.length &&
        crypto.timingSafeEqual(Buffer.from(incomingHash), Buffer.from(challenge.codeHash));

      if (!isMatch) {
        res.status(401).json({
          ok: false,
          error: 'The 6-digit code you entered does not match. Please check and try again.',
        });
        return;
      }

      const resetToken = crypto.randomBytes(24).toString('hex');
      challenge.resetToken = resetToken;
      challenge.tokenExpiresAt = Date.now() + 10 * 60 * 1000;
      passwordResetChallenges.set(userId, challenge);

      res.json({ ok: true, resetToken });
    } catch (err) {
      console.error('Forgot password verify-code error:', err);
      res.status(500).json({ ok: false, error: 'Failed to verify code.' });
    }
  });

  app.post('/api/auth/forgot-password/reset', async (req: Request, res: Response) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const resetToken = String(req.body?.resetToken || '').trim();
      const newPassword = String(req.body?.newPassword || '').trim();

      if (newPassword.length < 6) {
        res.status(400).json({
          ok: false,
          error: 'Please choose a new password with at least 6 characters.',
        });
        return;
      }

      const challenge = passwordResetChallenges.get(userId);
      if (
        !challenge ||
        !challenge.resetToken ||
        challenge.resetToken !== resetToken ||
        !challenge.tokenExpiresAt ||
        challenge.tokenExpiresAt < Date.now()
      ) {
        res.status(400).json({
          ok: false,
          error: 'Your password reset session has expired. Please verify your account again.',
        });
        return;
      }

      let user = platformStore.users[userId];
      if (!user) {
        const cloudUser = await readCloudUserById(userId);
        const clean = cloudUser ? sanitizeServerUser(cloudUser) : null;
        if (clean) {
          platformStore.users[clean.id] = clean;
          user = clean;
        }
      }
      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      user.password = hashPasswordScrypt(newPassword);
      user.isActive = true;
      user.lastActive = 'Active now';
      user.updatedAtMs = Date.now();
      platformStore.users[user.id] = user;
      passwordResetChallenges.delete(userId);

      savePlatformStoreImmediate();
      await saveUserToCloudImmediate(user, platformStore);
      broadcastWsDelta({ users: [user] });

      const isViewerAdmin = user.role === 'admin' || Boolean(user.adminRole);
      sendCompressedJson(req, res, {
        ok: true,
        user: toPublicUser(user, user.id, isViewerAdmin),
        users: Object.values(platformStore.users).map((u) => toPublicUser(u, user.id, isViewerAdmin)),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Forgot password reset error:', err);
      res.status(500).json({ ok: false, error: 'Could not reset password right now.' });
    }
  });

  function resolveViewerAuth(req: Request): { viewerId: string; isViewerAdmin: boolean } {
    const viewerId = String(req.headers['x-juktora-viewer'] || '').trim();
    const viewer = viewerId ? platformStore.users[viewerId] : undefined;
    const isViewerAdmin = Boolean(viewer && (viewer.role === 'admin' || viewer.adminRole));
    return { viewerId, isViewerAdmin };
  }

  // Fast lightweight user directory endpoints (independent of heavy post/video media)
  app.get('/api/users', async (req: Request, res: Response) => {
    try {
      const force = req.query.force === '1';
      const fast = req.query.fast === '1';
      if (force) {
        if (fast) {
          await Promise.race([
            refreshUsersFromCloud(platformStore, sanitizeServerUser),
            new Promise((resolve) => setTimeout(resolve, 350)),
          ]);
        } else {
          await refreshUsersFromCloud(platformStore, sanitizeServerUser);
        }
      } else {
        void refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, false).catch(() => {});
      }
    } catch {}
    const { viewerId, isViewerAdmin } = resolveViewerAuth(req);
    sendCompressedJson(req, res, {
      ok: true,
      users: Object.values(platformStore.users).map((u) => toPublicUser(u, viewerId, isViewerAdmin)),
      serverTime: Date.now(),
    });
  });

  app.post('/api/users/sync', async (req: Request, res: Response) => {
    try {
      const force = req.query.force === '1' || Boolean(req.body?.forceCloud);
      if (force) {
        await refreshUsersFromCloud(platformStore, sanitizeServerUser);
      } else {
        await refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, false);
      }
      const { viewerId, isViewerAdmin } = resolveViewerAuth(req);
      const body = req.body || {};
      if (Array.isArray(body.users) && body.users.length > 0) {
        const newlyDiscoveredIds = body.users
          .filter(
            (u: any) =>
              u &&
              typeof u.id === 'string' &&
              !LEGACY_DEMO_USER_IDS.has(u.id) &&
              !platformStore.users[u.id]
          )
          .map((u: any) => String(u.id));
        const changed = upsertServerUsers(body.users, viewerId, isViewerAdmin);
        if (changed) {
          savePlatformStoreImmediate();
          const idsToPersist = new Set<string>(newlyDiscoveredIds);
          if (viewerId && platformStore.users[viewerId]) {
            idsToPersist.add(viewerId);
          }
          const updatedUsersForWs: any[] = [];
          for (const uid of idsToPersist) {
            const savedU = platformStore.users[uid];
            if (savedU) {
              updatedUsersForWs.push(savedU);
              if (newlyDiscoveredIds.includes(uid)) {
                await saveUserToCloudImmediate(savedU, platformStore);
              } else {
                void saveUserToCloudImmediate(savedU, platformStore);
              }
            }
          }
          if (updatedUsersForWs.length > 0) {
            broadcastWsDelta({ users: updatedUsersForWs });
          }
        }
      }
      const freshAuth = resolveViewerAuth(req);
      sendCompressedJson(req, res, {
        ok: true,
        users: Object.values(platformStore.users).map((u) =>
          toPublicUser(u, freshAuth.viewerId, freshAuth.isViewerAdmin)
        ),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Users sync error:', err);
      res.status(500).json({ ok: false, error: 'Failed to sync users' });
    }
  });

  // =========================================================================
  // ATOMIC FACEBOOK-STYLE FRIEND & FOLLOW ACTIONS (Cross-Device & Instant WS)
  // =========================================================================
  function uniqueIds(list: any, excludeId?: string): string[] {
    if (!Array.isArray(list)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      if (typeof raw !== 'string' || !raw || raw === excludeId || seen.has(raw)) continue;
      seen.add(raw);
      out.push(raw);
    }
    return out;
  }

  async function ensureServerUserLoaded(uid: string): Promise<any | null> {
    if (!uid || LEGACY_DEMO_USER_IDS.has(uid)) return null;
    if (platformStore.users[uid]) return platformStore.users[uid];
    try {
      const cloudU = await readCloudUserById(uid);
      const clean = cloudU ? sanitizeServerUser(cloudU) : null;
      if (clean) {
        platformStore.users[clean.id] = clean;
        return clean;
      }
    } catch {}
    return null;
  }

  app.post('/api/friends/action', async (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const actorId = String(b.actorId || '').trim();
      const targetId = String(b.targetId || '').trim();
      const action = String(b.action || '').trim() as
        | 'send'
        | 'accept'
        | 'decline'
        | 'cancel'
        | 'unfriend'
        | 'follow'
        | 'unfollow'
        | 'ignore_profile'
        | 'unignore_profile'
        | 'messenger_ignore'
        | 'messenger_unignore';

      if (!actorId || !targetId || actorId === targetId) {
        res.status(400).json({ ok: false, error: 'Invalid actorId or targetId.' });
        return;
      }

      // Refresh latest delta so multi-instance Cloud Run state is completely up to date
      try {
        await refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, false);
      } catch {}

      const actor = await ensureServerUserLoaded(actorId);
      const target = await ensureServerUserLoaded(targetId);

      if (!actor || !target) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      actor.friendIds = uniqueIds(actor.friendIds, actorId);
      actor.pendingIncomingRequestIds = uniqueIds(actor.pendingIncomingRequestIds, actorId);
      actor.pendingOutgoingRequestIds = uniqueIds(actor.pendingOutgoingRequestIds, actorId);
      actor.followingIds = uniqueIds(actor.followingIds, actorId);
      actor.followerIds = uniqueIds(actor.followerIds, actorId);
      actor.ignoredProfileIds = uniqueIds(actor.ignoredProfileIds, actorId);
      actor.ignoredByUserIds = uniqueIds(actor.ignoredByUserIds, actorId);
      actor.hiddenSuggestionIds = uniqueIds(actor.hiddenSuggestionIds, actorId);
      actor.messengerIgnoredUserIds = uniqueIds(actor.messengerIgnoredUserIds, actorId);

      target.friendIds = uniqueIds(target.friendIds, targetId);
      target.pendingIncomingRequestIds = uniqueIds(target.pendingIncomingRequestIds, targetId);
      target.pendingOutgoingRequestIds = uniqueIds(target.pendingOutgoingRequestIds, targetId);
      target.followingIds = uniqueIds(target.followingIds, targetId);
      target.followerIds = uniqueIds(target.followerIds, targetId);
      target.ignoredProfileIds = uniqueIds(target.ignoredProfileIds, targetId);
      target.ignoredByUserIds = uniqueIds(target.ignoredByUserIds, targetId);
      target.hiddenSuggestionIds = uniqueIds(target.hiddenSuggestionIds, targetId);
      target.messengerIgnoredUserIds = uniqueIds(target.messengerIgnoredUserIds, targetId);

      let notification: any | null = null;
      const deletedNotificationIds: string[] = [];

      const removePendingRequestNotifications = (senderUid: string, recipientUid: string) => {
        for (const [nid, n] of Object.entries(platformStore.notifications)) {
          if (
            n &&
            n.type === 'friend_request' &&
            n.senderId === senderUid &&
            n.recipientId === recipientUid
          ) {
            delete platformStore.notifications[nid];
            deletedNotificationIds.push(nid);
          }
        }
      };

      if (action === 'send') {
        if (actor.friendIds.includes(targetId) || target.friendIds.includes(actorId)) {
          actor.friendIds = uniqueIds([...actor.friendIds, targetId], actorId);
          target.friendIds = uniqueIds([...target.friendIds, actorId], targetId);
          actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
          actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
          target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
          target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
        } else if (actor.pendingIncomingRequestIds.includes(targetId)) {
          // Mutual request: Target already sent a request to Actor -> auto-confirm friendship like Facebook!
          actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
          actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
          target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
          target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
          actor.friendIds = uniqueIds([...actor.friendIds, targetId], actorId);
          target.friendIds = uniqueIds([...target.friendIds, actorId], targetId);
          removePendingRequestNotifications(targetId, actorId);
          notification = {
            id: `notif_facc_${actorId}_${targetId}_${nowMs}`,
            recipientId: targetId,
            senderId: actorId,
            type: 'friend_accept',
            targetView: 'profile',
            createdAt: nowIso,
            updatedAtMs: nowMs,
            read: false,
          };
          platformStore.notifications[notification.id] = notification;
        } else {
          actor.pendingOutgoingRequestIds = uniqueIds(
            [...actor.pendingOutgoingRequestIds, targetId],
            actorId
          );
          target.pendingIncomingRequestIds = uniqueIds(
            [...target.pendingIncomingRequestIds, actorId],
            targetId
          );
          removePendingRequestNotifications(actorId, targetId);
          notification = {
            id: `notif_freq_${actorId}_${targetId}_${nowMs}`,
            recipientId: targetId,
            senderId: actorId,
            type: 'friend_request',
            targetView: 'profile',
            createdAt: nowIso,
            updatedAtMs: nowMs,
            read: false,
          };
          platformStore.notifications[notification.id] = notification;
        }
      } else if (action === 'accept') {
        actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
        actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
        target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
        target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
        actor.friendIds = uniqueIds([...actor.friendIds, targetId], actorId);
        target.friendIds = uniqueIds([...target.friendIds, actorId], targetId);
        removePendingRequestNotifications(targetId, actorId);
        removePendingRequestNotifications(actorId, targetId);
        notification = {
          id: `notif_facc_${actorId}_${targetId}_${nowMs}`,
          recipientId: targetId,
          senderId: actorId,
          type: 'friend_accept',
          targetView: 'profile',
          createdAt: nowIso,
          updatedAtMs: nowMs,
          read: false,
        };
        platformStore.notifications[notification.id] = notification;
      } else if (action === 'decline') {
        actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
        target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
        removePendingRequestNotifications(targetId, actorId);
      } else if (action === 'cancel') {
        actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
        target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
        removePendingRequestNotifications(actorId, targetId);
      } else if (action === 'unfriend') {
        actor.friendIds = actor.friendIds.filter((id: string) => id !== targetId);
        actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
        actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
        if (Array.isArray(actor.customFriendLists)) {
          actor.customFriendLists = actor.customFriendLists.map((l: any) => ({
            ...l,
            memberIds: Array.isArray(l.memberIds)
              ? l.memberIds.filter((id: string) => id !== targetId)
              : [],
          }));
        }
        target.friendIds = target.friendIds.filter((id: string) => id !== actorId);
        target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
        target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
        if (Array.isArray(target.customFriendLists)) {
          target.customFriendLists = target.customFriendLists.map((l: any) => ({
            ...l,
            memberIds: Array.isArray(l.memberIds)
              ? l.memberIds.filter((id: string) => id !== actorId)
              : [],
          }));
        }
      } else if (action === 'follow') {
        actor.followingIds = uniqueIds([...actor.followingIds, targetId], actorId);
        target.followerIds = uniqueIds([...target.followerIds, actorId], targetId);
        notification = {
          id: `notif_fol_${actorId}_${targetId}_${nowMs}`,
          recipientId: targetId,
          senderId: actorId,
          type: 'user_follow',
          targetView: 'profile',
          createdAt: nowIso,
          updatedAtMs: nowMs,
          read: false,
        };
        platformStore.notifications[notification.id] = notification;
      } else if (action === 'unfollow') {
        actor.followingIds = actor.followingIds.filter((id: string) => id !== targetId);
        target.followerIds = target.followerIds.filter((id: string) => id !== actorId);
      } else if (action === 'ignore_profile') {
        actor.ignoredProfileIds = uniqueIds([...actor.ignoredProfileIds, targetId], actorId);
        actor.hiddenSuggestionIds = uniqueIds([...actor.hiddenSuggestionIds, targetId], actorId);
        target.ignoredByUserIds = uniqueIds([...target.ignoredByUserIds, actorId], targetId);
        actor.pendingIncomingRequestIds = actor.pendingIncomingRequestIds.filter((id: string) => id !== targetId);
        actor.pendingOutgoingRequestIds = actor.pendingOutgoingRequestIds.filter((id: string) => id !== targetId);
        target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id: string) => id !== actorId);
        target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id: string) => id !== actorId);
        removePendingRequestNotifications(actorId, targetId);
        removePendingRequestNotifications(targetId, actorId);
      } else if (action === 'unignore_profile') {
        actor.ignoredProfileIds = actor.ignoredProfileIds.filter((id: string) => id !== targetId);
        actor.hiddenSuggestionIds = actor.hiddenSuggestionIds.filter((id: string) => id !== targetId);
        target.ignoredByUserIds = target.ignoredByUserIds.filter((id: string) => id !== actorId);
      } else if (action === 'messenger_ignore') {
        actor.messengerIgnoredUserIds = uniqueIds([...actor.messengerIgnoredUserIds, targetId], actorId);
      } else if (action === 'messenger_unignore') {
        actor.messengerIgnoredUserIds = actor.messengerIgnoredUserIds.filter((id: string) => id !== targetId);
      } else {
        res.status(400).json({ ok: false, error: 'Unsupported friend action.' });
        return;
      }

      actor.updatedAtMs = nowMs;
      actor.relationshipUpdatedAtMs = nowMs;
      target.updatedAtMs = nowMs;
      target.relationshipUpdatedAtMs = nowMs;

      platformStore.users[actor.id] = actor;
      platformStore.users[target.id] = target;

      savePlatformStoreImmediate();
      await saveFriendMutationToCloudImmediate({
        users: [actor, target],
        notification,
        deletedNotificationIds,
        store: platformStore,
      });

      broadcastWsDelta({
        users: [actor, target],
        notifications: notification ? [notification] : [],
        deletedNotificationIds,
      });

      const { viewerId, isViewerAdmin } = resolveViewerAuth(req);
      sendCompressedJson(req, res, {
        ok: true,
        actor: toPublicUser(actor, viewerId || actorId, isViewerAdmin),
        target: toPublicUser(target, viewerId || actorId, isViewerAdmin),
        notification,
        deletedNotificationIds,
        serverTime: nowMs,
      });
    } catch (err) {
      console.error('Friend action error:', err);
      res.status(500).json({ ok: false, error: 'Failed to process friend action.' });
    }
  });

  // =========================================================================
  // PAID EXTERNAL LINK SHARING PERMITS & ATOMIC POST ENDPOINTS
  // =========================================================================
  const SERVER_COMMON_TLDS = new Set([
    'com', 'net', 'org', 'io', 'co', 'me', 'tv', 'xyz', 'info', 'biz',
    'app', 'dev', 'gg', 'ly', 'be', 'bd', 'in', 'uk', 'us', 'online',
    'store', 'shop', 'site', 'tech', 'news', 'live', 'link', 'ai', 'edu', 'gov',
  ]);

  function isServerInternalHost(host: string): boolean {
    if (!host) return true;
    const h = host.toLowerCase().replace(/^www\./, '');
    if (h === 'localhost' || h === '127.0.0.1' || h === 'juktora.com' || h.endsWith('.juktora.com')) {
      return true;
    }
    if (h.endsWith('.run.app') && h.includes('jtujeafk7sm6x66revlbcq')) {
      return true;
    }
    return false;
  }

  function extractServerExternalUrls(text?: string | null): string[] {
    if (!text || typeof text !== 'string') return [];
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('enc1:') || trimmed.startsWith('e2ee1:')) return [];
    const found = new Set<string>();

    const explicitRegex = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
    let m: RegExpExecArray | null;
    while ((m = explicitRegex.exec(trimmed)) !== null) {
      const raw = m[0].replace(/[.,!?;:]+$/, '');
      if (m.index > 0 && trimmed[m.index - 1] === '@') continue;
      try {
        const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        if (!isServerInternalHost(u.hostname)) found.add(raw);
      } catch {}
    }

    const bareRegex =
      /(?:^|[\s(])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,12})(?:\/[^\s<>"')]*)?)/gi;
    while ((m = bareRegex.exec(trimmed)) !== null) {
      const candidate = (m[1] || '').replace(/[.,!?;:]+$/, '');
      const tld = (m[2] || '').toLowerCase();
      if (!candidate || !SERVER_COMMON_TLDS.has(tld)) continue;
      const start = m.index + m[0].indexOf(candidate);
      if (start > 0 && (trimmed[start - 1] === '@' || trimmed[start - 1] === '/')) continue;
      try {
        const u = new URL(`https://${candidate}`);
        if (!isServerInternalHost(u.hostname)) {
          const dup = Array.from(found).some((ex) => ex.toLowerCase().includes(candidate.toLowerCase()));
          if (!dup) found.add(candidate);
        }
      } catch {}
    }

    return Array.from(found);
  }

  interface ExternalLinkPermit {
    token: string;
    userId: string;
    expiresAt: number;
  }
  const externalLinkPermits = new Map<string, ExternalLinkPermit>();

  function issueExternalLinkPermit(userId: string): string {
    const now = Date.now();
    for (const [tk, p] of externalLinkPermits.entries()) {
      if (p.expiresAt < now) externalLinkPermits.delete(tk);
    }
    const token = `lkp_${now}_${crypto.randomBytes(12).toString('hex')}`;
    externalLinkPermits.set(token, {
      token,
      userId,
      expiresAt: now + 30 * 60 * 1000,
    });
    return token;
  }

  function consumeExternalLinkPermit(userId: string, token?: string): boolean {
    if (!token) return false;
    const permit = externalLinkPermits.get(token);
    if (!permit) return false;
    if (permit.expiresAt < Date.now() || permit.userId !== userId) {
      externalLinkPermits.delete(token);
      return false;
    }
    externalLinkPermits.delete(token);
    return true;
  }

  app.post('/api/links/pay-share', async (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const userId = String(b.userId || '').trim();
      const wallet = String(b.wallet || 'coins').trim() as 'coins' | 'stars' | 'approved_payment';

      const user = await ensureServerUserLoaded(userId);
      if (!user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      if (wallet === 'coins') {
        const coins = Number(user.juktoraCoins) || 0;
        if (coins < 1) {
          res.status(402).json({
            ok: false,
            error: 'আপনার ওয়ালেটে পর্যাপ্ত Juktora Coin নেই (১টি Coin প্রয়োজন)। দয়া করে Stars বা পেমেন্ট মেথড ব্যবহার করুন।',
          });
          return;
        }
        user.juktoraCoins = Math.max(0, Math.round((coins - 1) * 100) / 100);
      } else if (wallet === 'stars') {
        const giftable = Number(user.starsBalance) || 0;
        const received = Number(user.starsReceived) || 0;
        if (giftable + received < 120) {
          res.status(402).json({
            ok: false,
            error: 'আপনার ওয়ালেটে পর্যাপ্ত Stars নেই (১২০ Stars প্রয়োজন)। দয়া করে পেমেন্ট সম্পন্ন করুন।',
          });
          return;
        }
        const fromGiftable = Math.min(giftable, 120);
        const fromReceived = 120 - fromGiftable;
        user.starsBalance = giftable - fromGiftable;
        user.starsReceived = received - fromReceived;
      } else if (wallet === 'approved_payment') {
        // Verified via /api/payments/verify-screenshot on this server
      } else {
        res.status(400).json({ ok: false, error: 'Unsupported payment wallet.' });
        return;
      }

      user.updatedAtMs = Date.now();
      platformStore.users[user.id] = user;
      savePlatformStoreImmediate();
      void saveUserToCloudImmediate(user, platformStore);
      broadcastWsDelta({ users: [user] });

      const permitToken = issueExternalLinkPermit(user.id);
      const isAdmin = user.role === 'admin' || Boolean(user.adminRole);
      res.json({
        ok: true,
        permitToken,
        user: toPublicUser(user, user.id, isAdmin),
      });
    } catch (err) {
      console.error('External link pay-share error:', err);
      res.status(500).json({ ok: false, error: 'Failed to process link share payment.' });
    }
  });

  app.post('/api/posts/create', async (req: Request, res: Response) => {
    try {
      const rawPost = req.body?.post;
      if (!rawPost || typeof rawPost !== 'object' || typeof rawPost.id !== 'string' || !rawPost.authorId) {
        res.status(400).json({ ok: false, error: 'Invalid post payload.' });
        return;
      }
      if (LEGACY_DEMO_USER_IDS.has(rawPost.authorId)) {
        res.status(400).json({ ok: false, error: 'Invalid post author.' });
        return;
      }

      const detectedLinks = [
        ...extractServerExternalUrls(rawPost.content),
        ...extractServerExternalUrls(rawPost.videoDescription),
        ...extractServerExternalUrls(rawPost.productLink?.url),
      ];
      const permitToken = String(req.body?.permitToken || rawPost.externalLinkPermitToken || '').trim();
      let linkPaid = false;

      if (detectedLinks.length > 0) {
        if (!consumeExternalLinkPermit(String(rawPost.authorId), permitToken)) {
          res.status(402).json({
            ok: false,
            paymentRequired: true,
            externalUrls: detectedLinks,
            error:
              'অন্য ওয়েবসাইটের লিংক শেয়ার করতে হলে নির্ধারিত ফি পে করতে হবে। পেমেন্ট ছাড়া এক্সটার্নাল লিংক শেয়ার হবে না।',
          });
          return;
        }
        linkPaid = true;
      }

      const nowMs = Date.now();
      const savedPost: Record<string, any> = {
        ...rawPost,
        externalLinkPaid: linkPaid || Boolean(rawPost.externalLinkPaid),
        updatedAtMs: Math.max(Number(rawPost.updatedAtMs) || 0, nowMs),
      };
      delete savedPost.externalLinkPermitToken;

      convertPostInlineMediaToDiskUrl(savedPost);

      if (savedPost.mediaType === 'video' && (!savedPost.mediaUrl || !String(savedPost.mediaUrl).trim())) {
        res.status(400).json({ ok: false, error: 'Video file URL is missing.' });
        return;
      }

      platformStore.deletedPostIds = platformStore.deletedPostIds.filter((id) => id !== savedPost.id);
      platformStore.posts[savedPost.id] = savedPost;

      savePlatformStoreImmediate();
      void savePostToCloudImmediate(savedPost, platformStore);
      broadcastWsDelta({ posts: [savedPost] });

      res.json({ ok: true, post: savedPost, serverTime: nowMs });
    } catch (err) {
      console.error('Post create error:', err);
      res.status(500).json({ ok: false, error: 'Failed to save post.' });
    }
  });

  app.post('/api/posts/update', async (req: Request, res: Response) => {
    try {
      const rawPost = req.body?.post;
      if (!rawPost || typeof rawPost !== 'object' || typeof rawPost.id !== 'string') {
        res.status(400).json({ ok: false, error: 'Invalid post update payload.' });
        return;
      }
      const existing = platformStore.posts[rawPost.id];
      const actorId = String(req.body?.actorId || rawPost.authorId || existing?.authorId || '').trim();
      const permitToken = String(req.body?.permitToken || rawPost.externalLinkPermitToken || '').trim();

      const prevLinks = new Set([
        ...extractServerExternalUrls(existing?.content),
        ...extractServerExternalUrls(existing?.videoDescription),
        ...extractServerExternalUrls(existing?.productLink?.url),
        ...(Array.isArray(existing?.comments)
          ? existing.comments.flatMap((c: any) => [
              ...extractServerExternalUrls(c?.text),
              ...(Array.isArray(c?.replies)
                ? c.replies.flatMap((r: any) => extractServerExternalUrls(r?.text))
                : []),
            ])
          : []),
      ]);

      const nextLinks = [
        ...extractServerExternalUrls(rawPost.content),
        ...extractServerExternalUrls(rawPost.videoDescription),
        ...extractServerExternalUrls(rawPost.productLink?.url),
        ...(Array.isArray(rawPost.comments)
          ? rawPost.comments.flatMap((c: any) => [
              ...extractServerExternalUrls(c?.text),
              ...(Array.isArray(c?.replies)
                ? c.replies.flatMap((r: any) => extractServerExternalUrls(r?.text))
                : []),
            ])
          : []),
      ];

      const newlyAddedLinks = nextLinks.filter((u) => !prevLinks.has(u));
      let linkPaid = Boolean(existing?.externalLinkPaid || rawPost.externalLinkPaid);
      if (newlyAddedLinks.length > 0 && !existing?.externalLinkPaid) {
        if (!consumeExternalLinkPermit(actorId, permitToken)) {
          res.status(402).json({
            ok: false,
            paymentRequired: true,
            externalUrls: newlyAddedLinks,
            error:
              'অন্য ওয়েবসাইটের লিংক শেয়ার করতে হলে পেমেন্ট সম্পন্ন করতে হবে। পেমেন্ট ছাড়া লিংক শেয়ার হবে না।',
          });
          return;
        }
        linkPaid = true;
      } else if (newlyAddedLinks.length > 0 && permitToken) {
        consumeExternalLinkPermit(actorId, permitToken);
        linkPaid = true;
      }

      const nowMs = Date.now();
      const mergedPost: Record<string, any> = {
        ...(existing || {}),
        ...rawPost,
        externalLinkPaid: linkPaid,
        updatedAtMs: Math.max(Number(rawPost.updatedAtMs) || 0, nowMs),
      };
      delete mergedPost.externalLinkPermitToken;
      if (existing?.mediaUrl && (!mergedPost.mediaUrl || !String(mergedPost.mediaUrl).trim())) {
        mergedPost.mediaUrl = existing.mediaUrl;
      }
      if (existing?.zipAttachment && !mergedPost.zipAttachment) {
        mergedPost.zipAttachment = existing.zipAttachment;
      }
      convertPostInlineMediaToDiskUrl(mergedPost);

      platformStore.posts[mergedPost.id] = mergedPost;
      savePlatformStoreImmediate();
      void savePostToCloudImmediate(mergedPost, platformStore);
      broadcastWsDelta({ posts: [mergedPost] });

      res.json({ ok: true, post: mergedPost, serverTime: nowMs });
    } catch (err) {
      console.error('Post update error:', err);
      res.status(500).json({ ok: false, error: 'Failed to update post.' });
    }
  });

  // =========================================================================
  // ATOMIC MESSENGER ENDPOINTS (Cross-Device Instant Sync + Cloud Firestore)
  // =========================================================================
  app.post('/api/messages/send', async (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const senderId = String(b.senderId || '').trim();
      const recipientId = String(b.recipientId || '').trim();
      const rawConv = b.conversation && typeof b.conversation === 'object' ? b.conversation : null;
      const rawMsg = b.message && typeof b.message === 'object' ? b.message : null;
      const permitToken = String(b.permitToken || rawMsg?.externalLinkPermitToken || '').trim();

      if (!senderId || !rawMsg || typeof rawMsg.id !== 'string' || !rawMsg.id) {
        res.status(400).json({ ok: false, error: 'Invalid message payload.' });
        return;
      }

      const msgLinks = extractServerExternalUrls(rawMsg.text);
      if (msgLinks.length > 0 && !rawMsg.externalLinkPaid) {
        if (!consumeExternalLinkPermit(senderId, permitToken)) {
          res.status(402).json({
            ok: false,
            paymentRequired: true,
            externalUrls: msgLinks,
            error:
              'অন্য ওয়েবসাইটের লিংক শেয়ার করতে হলে পেমেন্ট করতে হবে। পেমেন্ট ছাড়া লিংক পাঠানো যাবে না।',
          });
          return;
        }
        rawMsg.externalLinkPaid = true;
      } else if (permitToken) {
        consumeExternalLinkPermit(senderId, permitToken);
        rawMsg.externalLinkPaid = true;
      }
      delete rawMsg.externalLinkPermitToken;

      const requestedConvId = String(b.conversationId || rawConv?.id || rawMsg.conversationId || '').trim();
      const isGroupChat = Boolean(
        requestedConvId.startsWith('group_chat_') ||
          rawConv?.groupName ||
          (Array.isArray(rawConv?.participantIds) && rawConv.participantIds.length > 2)
      );
      const canonicalConvId = isGroupChat
        ? requestedConvId
        : recipientId
        ? `conv_${[senderId, recipientId].sort().join('_')}`
        : requestedConvId;

      if (!canonicalConvId) {
        res.status(400).json({ ok: false, error: 'Missing conversation identifier.' });
        return;
      }

      // RULE: In Juktora, only mutual friends can send personal 1:1 messages
      if (!isGroupChat && !rawMsg.isSystemNotice) {
        const resolvedDirectTarget = recipientId || (
          Array.isArray(rawConv?.participantIds)
            ? rawConv.participantIds.find((pid: string) => pid && pid !== senderId)
            : ''
        );
        if (resolvedDirectTarget && resolvedDirectTarget !== senderId) {
          const senderUser = platformStore.users[senderId];
          const targetUser = platformStore.users[resolvedDirectTarget];
          const senderFriends: string[] = Array.isArray(senderUser?.friendIds) ? senderUser.friendIds : [];
          const targetFriends: string[] = Array.isArray(targetUser?.friendIds) ? targetUser.friendIds : [];
          const areFriends = senderFriends.includes(resolvedDirectTarget) || targetFriends.includes(senderId);
          if (!areFriends) {
            res.status(403).json({
              ok: false,
              notFriends: true,
              error: 'ফ্রেন্ড না হয়ে কাউকে পার্সোনাল ইনবক্সে মেসেজ পাঠানো যাবে না।',
              errorEn: 'You must be friends to send personal direct messages.',
            });
            return;
          }
        }
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const existingConv = platformStore.conversations[canonicalConvId];
      const participantIds = uniqueIds(
        rawConv?.participantIds?.length
          ? rawConv.participantIds
          : existingConv?.participantIds?.length
          ? existingConv.participantIds
          : [senderId, recipientId]
      );

      const existingMsgs: any[] = Array.isArray(platformStore.messages[canonicalConvId])
        ? platformStore.messages[canonicalConvId]
        : [];
      const alreadyExisted = existingMsgs.some((m) => m && m.id === rawMsg.id);
      const prevExistingMsg = existingMsgs.find((m) => m && m.id === rawMsg.id);

      // Stage 2 (Delivered): Automatically mark delivered if recipient currently has a live WebSocket open
      const onlineRecipientIds = participantIds.filter(
        (pid) => pid !== senderId && isUserConnectedOnWs(pid)
      );
      const initialDeliveredTo = uniqueIds([
        ...(Array.isArray(prevExistingMsg?.deliveredTo) ? prevExistingMsg.deliveredTo : []),
        ...(Array.isArray(rawMsg.deliveredTo) ? rawMsg.deliveredTo : []),
        senderId,
        ...onlineRecipientIds,
      ]);

      const autoSec = Number(existingConv?.autoDeleteSec || rawConv?.autoDeleteSec || 0);
      const computedSelfDestructSec = Number(rawMsg.selfDestructSec || autoSec || 0);
      const computedExpiresAtMs =
        typeof rawMsg.expiresAtMs === 'number' && rawMsg.expiresAtMs > nowMs
          ? rawMsg.expiresAtMs
          : computedSelfDestructSec > 0
          ? nowMs + computedSelfDestructSec * 1000
          : undefined;

      const savedMsg: Record<string, any> = {
        ...(prevExistingMsg || {}),
        ...rawMsg,
        conversationId: canonicalConvId,
        senderId,
        createdAt: typeof rawMsg.createdAt === 'string' && rawMsg.createdAt ? rawMsg.createdAt : nowIso,
        deliveredTo: initialDeliveredTo,
        readBy: uniqueIds([
          ...(Array.isArray(prevExistingMsg?.readBy) ? prevExistingMsg.readBy : []),
          ...(Array.isArray(rawMsg.readBy) ? rawMsg.readBy : []),
          senderId,
        ]),
        reactions: rawMsg.reactions && typeof rawMsg.reactions === 'object' ? rawMsg.reactions : {},
        ...(computedSelfDestructSec > 0
          ? {
              selfDestructSec: computedSelfDestructSec,
              expiresAtMs: computedExpiresAtMs,
              isDisappearing: true,
            }
          : {}),
        updatedAtMs: Math.max(Number(rawMsg.updatedAtMs) || 0, nowMs),
      };

      const msgMap = new Map<string, any>();
      for (const m of existingMsgs) {
        if (m && m.id && !(typeof m.expiresAtMs === 'number' && m.expiresAtMs <= nowMs)) {
          msgMap.set(m.id, m);
        }
      }
      const prevMsg = msgMap.get(savedMsg.id);
      if (prevMsg) {
        if (prevMsg.mediaUrl && !savedMsg.mediaUrl) savedMsg.mediaUrl = prevMsg.mediaUrl;
        if (prevMsg.zipAttachment && !savedMsg.zipAttachment) {
          savedMsg.zipAttachment = prevMsg.zipAttachment;
        }
      }
      msgMap.set(savedMsg.id, savedMsg);
      const nextMsgs = Array.from(msgMap.values()).sort(
        (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      );
      platformStore.messages[canonicalConvId] = nextMsgs;

      const unreadCount: Record<string, number> = {
        ...(existingConv?.unreadCount || {}),
      };
      for (const pid of participantIds) {
        if (typeof unreadCount[pid] !== 'number') unreadCount[pid] = 0;
        if (pid === senderId) {
          unreadCount[pid] = 0;
        } else if (!alreadyExisted) {
          unreadCount[pid] = (unreadCount[pid] || 0) + 1;
        }
      }

      const previewFallback = savedMsg.audioUrl
        ? '🎤 Voice message'
        : savedMsg.liveLocation
        ? '📍 Live Location'
        : savedMsg.zipAttachment
        ? `📌 ${savedMsg.zipAttachment.fileName}`
        : savedMsg.mediaUrl
        ? savedMsg.mediaType === 'video'
          ? '🎬 HD Video'
          : '📷 Original Photo'
        : savedMsg.text || '';

      const msgCreatedMs = new Date(savedMsg.createdAt).getTime() || nowMs;
      const nextConv: Record<string, any> = {
        ...(existingConv || {}),
        ...(rawConv || {}),
        id: canonicalConvId,
        participantIds,
        isEncrypted: true,
        theme: rawConv?.theme || existingConv?.theme || 'blue',
        unreadCount,
        lastMessage: {
          text: rawConv?.lastMessage?.text || previewFallback,
          senderId,
          createdAt: savedMsg.createdAt,
        },
        lastMessageAtMs: Math.max(Number(existingConv?.lastMessageAtMs) || 0, msgCreatedMs, nowMs),
        updatedAt: savedMsg.createdAt || nowIso,
        updatedAtMs: nowMs,
      };
      platformStore.conversations[canonicalConvId] = nextConv;

      // 0ms INSTANT WebSocket Push BEFORE disk/Cloud I/O so receiver sees message instantaneously!
      broadcastWsDelta(
        {
          conversations: [nextConv],
          messages: { [canonicalConvId]: [savedMsg] },
        },
        participantIds
      );

      // Background Web Push so closed-app / home-screen / other-app users get instant Chat Bubble notification!
      if (!alreadyExisted) {
        const senderUser = platformStore.users[senderId];
        const senderDisplayName = String(senderUser?.name || 'Juktora Messenger');
        const senderAvatar =
          typeof senderUser?.avatar === 'string' && senderUser.avatar.startsWith('http')
            ? senderUser.avatar
            : '/pwa-192x192.png';
        const transientPushPreview =
          typeof b.pushPreview === 'string' ? b.pushPreview.trim() : '';
        const rawPreview = String(
          transientPushPreview || nextConv.lastMessage?.text || previewFallback || ''
        ).trim();
        const isEncryptedPreview =
          rawPreview.startsWith('enc1:') || rawPreview.startsWith('aesgcm:');
        const cleanPushBody = isEncryptedPreview
          ? '💬 আপনাকে একটি নতুন মেসেজ পাঠিয়েছেন'
          : rawPreview || '💬 আপনাকে একটি নতুন মেসেজ পাঠিয়েছেন';

        for (const pid of participantIds) {
          if (!pid || pid === senderId) continue;
          const recUser = platformStore.users[pid];
          const isIgnored = Boolean(
            recUser &&
              Array.isArray(recUser.messengerIgnoredUserIds) &&
              recUser.messengerIgnoredUserIds.includes(senderId)
          );
          if (isIgnored) continue;
          void sendWebPushToUser(pid, {
            kind: 'chat',
            messageId: String(savedMsg.id),
            senderId,
            senderName: nextConv.groupName
              ? `${senderDisplayName} · ${nextConv.groupName}`
              : senderDisplayName,
            avatar: senderAvatar,
            body: cleanPushBody.slice(0, 140),
            unreadCount: unreadCount[pid] || 1,
            url: `/?openBubble=${encodeURIComponent(
              nextConv.groupName ? canonicalConvId : senderId
            )}`,
          });
        }
      }

      sendCompressedJson(req, res, {
        ok: true,
        conversation: nextConv,
        message: savedMsg,
        serverTime: nowMs,
      });

      // Persist asynchronously in background without delaying receiver or sender
      savePlatformStoreImmediate();
      void saveConversationAndMessagesToCloudImmediate({
        conversation: nextConv,
        messages: nextMsgs,
        store: platformStore,
      }).catch((cloudErr) => {
        console.error('Background message cloud save warning:', cloudErr);
      });
    } catch (err) {
      console.error('Send message error:', err);
      res.status(500).json({ ok: false, error: 'Failed to send message.' });
    }
  });

  app.post('/api/messages/action', async (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const action = String(b.action || '').trim();
      const actorId = String(b.actorId || '').trim();
      const conversationId = String(b.conversationId || b.conversation?.id || '').trim();

      if (action === 'set_read_visibility' && actorId) {
        const enabled = b.readReceiptsEnabled !== false;
        const userRecord = platformStore.users[actorId];
        if (userRecord) {
          userRecord.readReceiptsEnabled = enabled;
          userRecord.updatedAtMs = Date.now();
          platformStore.users[actorId] = userRecord;
          savePlatformStoreImmediate();
          void saveUserToCloudImmediate(userRecord, platformStore).catch(() => {});
          broadcastWsDelta({ users: [userRecord] }, [actorId]);
        }

        if (conversationId && platformStore.conversations[conversationId]) {
          const conv = platformStore.conversations[conversationId];
          const msgs: any[] = Array.isArray(platformStore.messages[conversationId])
            ? platformStore.messages[conversationId]
            : [];
          const nowMs = Date.now();
          const changedMsgs: any[] = [];
          for (const m of msgs) {
            if (!m || m.senderId === actorId) continue;
            if (!Array.isArray(m.deliveredTo)) m.deliveredTo = uniqueIds([m.senderId]);
            if (!m.deliveredTo.includes(actorId)) {
              m.deliveredTo.push(actorId);
            }
            const convPartnerIgnored = Boolean(
              userRecord &&
                Array.isArray(userRecord.messengerIgnoredUserIds) &&
                Array.isArray(conv.participantIds) &&
                conv.participantIds.length <= 2 &&
                conv.participantIds.some(
                  (pid: string) =>
                    pid !== actorId && userRecord.messengerIgnoredUserIds.includes(pid)
                )
            );
            if (!Array.isArray(m.readBy)) m.readBy = uniqueIds([m.senderId]);
            if (enabled && b.markActiveRead !== false && !convPartnerIgnored) {
              if (!m.readBy.includes(actorId)) {
                m.readBy.push(actorId);
                m.updatedAtMs = nowMs;
                changedMsgs.push(m);
              }
            } else if (!enabled || convPartnerIgnored) {
              if (m.readBy.includes(actorId)) {
                m.readBy = m.readBy.filter((uid: string) => uid !== actorId);
                m.updatedAtMs = nowMs;
                changedMsgs.push(m);
              }
            }
          }
          if (changedMsgs.length > 0) {
            conv.updatedAtMs = nowMs;
            platformStore.conversations[conversationId] = conv;
            broadcastWsDelta(
              {
                conversations: [conv],
                messages: { [conversationId]: changedMsgs },
              },
              conv.participantIds
            );
            savePlatformStoreImmediate();
            void saveConversationAndMessagesToCloudImmediate({
              conversation: conv,
              messages: msgs,
              store: platformStore,
            }).catch(() => {});
          }
          res.json({ ok: true, readReceiptsEnabled: enabled, conversation: conv, changedCount: changedMsgs.length });
          return;
        }

        res.json({ ok: true, readReceiptsEnabled: enabled });
        return;
      }

      if (!action || !conversationId) {
        res.status(400).json({ ok: false, error: 'Missing conversationId or action.' });
        return;
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (action === 'create_group' && b.conversation) {
        const rawC = b.conversation;
        const groupConv: Record<string, any> = {
          ...(platformStore.conversations[conversationId] || {}),
          ...rawC,
          id: conversationId,
          participantIds: uniqueIds(rawC.participantIds),
          lastMessageAtMs: nowMs,
          updatedAt: rawC.updatedAt || nowIso,
          updatedAtMs: nowMs,
        };
        platformStore.conversations[conversationId] = groupConv;
        if (!Array.isArray(platformStore.messages[conversationId])) {
          platformStore.messages[conversationId] = [];
        }
        broadcastWsDelta({ conversations: [groupConv] }, groupConv.participantIds);
        res.json({ ok: true, conversation: groupConv, serverTime: nowMs });
        savePlatformStoreImmediate();
        void saveConversationAndMessagesToCloudImmediate({
          conversation: groupConv,
          messages: platformStore.messages[conversationId],
          store: platformStore,
        }).catch(() => {});
        return;
      }

      let conv = platformStore.conversations[conversationId];
      if (!conv && (action === 'quick_emoji' || action === 'theme' || action === 'mute')) {
        const inferredIds = conversationId.startsWith('conv_')
          ? conversationId.slice(5).split('_').filter(Boolean)
          : [];
        conv = {
          id: conversationId,
          participantIds: uniqueIds([...(Array.isArray(b.participantIds) ? b.participantIds : []), ...inferredIds, actorId]),
          unreadCount: {},
          theme: 'blue',
          quickEmoji: '👍',
          isEncrypted: true,
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        };
        platformStore.conversations[conversationId] = conv;
      }
      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }
      const msgs: any[] = Array.isArray(platformStore.messages[conversationId])
        ? platformStore.messages[conversationId]
        : [];

      let updatedMsg: any | undefined;
      let deletedMessage: { conversationId: string; messageId: string } | undefined;
      const changedMsgsForWs: any[] = [];

      if (action === 'deliver' && actorId) {
        for (const m of msgs) {
          if (!m || m.senderId === actorId) continue;
          if (!Array.isArray(m.deliveredTo)) m.deliveredTo = uniqueIds([m.senderId]);
          if (!m.deliveredTo.includes(actorId)) {
            m.deliveredTo.push(actorId);
            m.updatedAtMs = nowMs;
            changedMsgsForWs.push(m);
          }
        }
      } else if (action === 'read' && actorId) {
        if (!conv.unreadCount) conv.unreadCount = {};
        conv.unreadCount[actorId] = 0;
        conv.updatedAtMs = nowMs;
        const actorUser = platformStore.users[actorId];
        const isSpamIgnoredConversation = Boolean(
          b.silentSpamRead === true ||
            (actorUser &&
              Array.isArray(actorUser.messengerIgnoredUserIds) &&
              Array.isArray(conv.participantIds) &&
              conv.participantIds.length <= 2 &&
              conv.participantIds.some(
                (pid: string) =>
                  pid !== actorId && actorUser.messengerIgnoredUserIds.includes(pid)
              ))
        );
        const allowReadReceipt =
          !isSpamIgnoredConversation &&
          b.sendReadReceipt !== false &&
          actorUser?.readReceiptsEnabled !== false;
        if (!isSpamIgnoredConversation) {
          for (const m of msgs) {
            if (!m) continue;
            if (!Array.isArray(m.deliveredTo)) m.deliveredTo = uniqueIds([m.senderId]);
            if (!Array.isArray(m.readBy)) m.readBy = uniqueIds([m.senderId]);
            let touched = false;
            if (m.senderId !== actorId && !m.deliveredTo.includes(actorId)) {
              m.deliveredTo.push(actorId);
              touched = true;
            }
            if (allowReadReceipt && !m.readBy.includes(actorId)) {
              m.readBy.push(actorId);
              touched = true;
            }
            if (touched) {
              m.updatedAtMs = nowMs;
              changedMsgsForWs.push(m);
            }
          }
        }
      } else if (action === 'react' && actorId && b.messageId) {
        const target = msgs.find((m) => m && m.id === b.messageId);
        if (target) {
          if (!target.reactions) target.reactions = {};
          const emoji = String(b.emoji || '');
          if (!emoji || target.reactions[actorId] === emoji) {
            delete target.reactions[actorId];
          } else {
            target.reactions[actorId] = emoji;
          }
          target.updatedAtMs = nowMs;
          updatedMsg = target;
          changedMsgsForWs.push(target);
        }
      } else if (action === 'media_controls' && actorId && b.messageId) {
        const target = msgs.find((m) => m && m.id === b.messageId);
        if (!target || target.senderId !== actorId) {
          res.status(403).json({ ok: false, error: 'Only sender can modify media controls.' });
          return;
        }
        if (typeof b.receiverCanView === 'boolean') {
          target.receiverCanView = b.receiverCanView;
        }
        if (typeof b.allowDownload === 'boolean') {
          target.allowDownload = b.allowDownload;
        }
        target.updatedAtMs = nowMs;
        updatedMsg = target;
        changedMsgsForWs.push(target);
        if (conv.lastMessage && conv.lastMessage.createdAt === target.createdAt) {
          conv.lastMessage = {
            ...conv.lastMessage,
            text:
              target.receiverCanView === false
                ? '🔒 প্রেরক ভিউ বন্ধ রেখেছেন'
                : target.zipAttachment
                ? `📌 ${target.zipAttachment.fileName}`
                : target.mediaType === 'video'
                ? '🎬 HD Video'
                : '📷 Original Photo',
          };
          conv.updatedAt = nowIso;
        }
        conv.updatedAtMs = nowMs;
      } else if (action === 'delete' && b.messageId) {
        const target = msgs.find((m) => m && m.id === b.messageId);
        if (target && (target.mediaUrl || target.zipAttachment)) {
          res.status(403).json({
            ok: false,
            error: 'Sent photos, videos, and ZIP attachments cannot be deleted.',
          });
          return;
        }
        platformStore.messages[conversationId] = msgs.filter((m) => m && m.id !== b.messageId);
        deletedMessage = { conversationId, messageId: String(b.messageId) };
        conv.updatedAtMs = nowMs;
      } else if (action === 'theme' && typeof b.theme === 'string') {
        conv.theme = b.theme;
        conv.updatedAtMs = nowMs;
      } else if (action === 'quick_emoji' && typeof b.emoji === 'string') {
        conv.quickEmoji = b.emoji;
        conv.updatedAtMs = nowMs;
      } else if (action === 'mute') {
        conv.isMuted = Boolean(b.isMuted);
        conv.updatedAtMs = nowMs;
      } else if (action === 'update_live_location' && actorId && b.messageId) {
        const target = msgs.find((m) => m && m.id === b.messageId);
        if (target && target.senderId === actorId && target.liveLocation) {
          target.liveLocation = {
            ...target.liveLocation,
            ...(typeof b.lat === 'number' ? { lat: b.lat } : {}),
            ...(typeof b.lng === 'number' ? { lng: b.lng } : {}),
            ...(typeof b.accuracy === 'number' ? { accuracy: b.accuracy } : {}),
            ...(typeof b.address === 'string' && b.address ? { address: b.address } : {}),
            isLive: true,
            updatedAt: nowIso,
          };
          target.updatedAtMs = nowMs;
          updatedMsg = target;
          changedMsgsForWs.push(target);
          conv.updatedAtMs = nowMs;
        }
      } else if (action === 'stop_live_location' && actorId && b.messageId) {
        const target = msgs.find((m) => m && m.id === b.messageId);
        if (target && target.senderId === actorId && target.liveLocation) {
          target.liveLocation = {
            ...target.liveLocation,
            isLive: false,
            updatedAt: nowIso,
          };
          target.updatedAtMs = nowMs;
          updatedMsg = target;
          changedMsgsForWs.push(target);
          conv.updatedAtMs = nowMs;
        }
      } else if (action === 'update_group_info') {
        if (typeof b.groupName === 'string' && b.groupName.trim()) {
          conv.groupName = b.groupName.trim().slice(0, 80);
        }
        if (typeof b.groupAvatar === 'string') {
          conv.groupAvatar = b.groupAvatar || undefined;
        }
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
      } else if (action === 'add_group_members' && Array.isArray(b.memberIds)) {
        const addedIds = uniqueIds(b.memberIds);
        conv.participantIds = uniqueIds([...(conv.participantIds || []), ...addedIds]);
        if (!conv.unreadCount) conv.unreadCount = {};
        for (const pid of addedIds) {
          if (typeof conv.unreadCount[pid] !== 'number') {
            conv.unreadCount[pid] = 1;
          }
        }
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
      } else if (action === 'remove_group_member' && typeof b.targetUserId === 'string') {
        const removedId = b.targetUserId.trim();
        const prevParticipants = uniqueIds(conv.participantIds || []);
        conv.participantIds = prevParticipants.filter((pid) => pid !== removedId);
        if (Array.isArray(conv.adminIds)) {
          conv.adminIds = conv.adminIds.filter((aid: string) => aid !== removedId);
        }
        if (conv.unreadCount) {
          delete conv.unreadCount[removedId];
        }
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
        platformStore.conversations[conversationId] = conv;
        broadcastWsDelta({ conversations: [conv] }, uniqueIds([...prevParticipants, removedId]));
      } else if (action === 'toggle_group_admin' && typeof b.targetUserId === 'string') {
        const targetId = b.targetUserId.trim();
        const currentAdmins = uniqueIds(
          Array.isArray(conv.adminIds) && conv.adminIds.length > 0
            ? conv.adminIds
            : conv.createdBy
            ? [conv.createdBy]
            : conv.participantIds?.[0]
            ? [conv.participantIds[0]]
            : []
        );
        if (currentAdmins.includes(targetId)) {
          if (currentAdmins.length > 1) {
            conv.adminIds = currentAdmins.filter((id) => id !== targetId);
          } else {
            conv.adminIds = currentAdmins;
          }
        } else {
          conv.adminIds = uniqueIds([...currentAdmins, targetId]);
        }
        conv.updatedAtMs = nowMs;
      } else if (action === 'leave_group' && actorId) {
        const prevParticipants = uniqueIds(conv.participantIds || []);
        conv.participantIds = prevParticipants.filter((pid) => pid !== actorId);
        if (Array.isArray(conv.adminIds)) {
          conv.adminIds = conv.adminIds.filter((aid: string) => aid !== actorId);
          if (conv.adminIds.length === 0 && conv.participantIds.length > 0) {
            conv.adminIds = [conv.participantIds[0]];
          }
        }
        if (conv.unreadCount) {
          delete conv.unreadCount[actorId];
        }
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
        platformStore.conversations[conversationId] = conv;
        broadcastWsDelta({ conversations: [conv] }, prevParticipants);
      } else if (action === 'set_group_meet') {
        conv.activeMeet = b.activeMeet || null;
        conv.updatedAtMs = nowMs;
      } else if (action === 'set_security') {
        if (typeof b.autoDeleteSec === 'number') {
          conv.autoDeleteSec = Math.max(0, b.autoDeleteSec);
        }
        if (typeof b.protectContent === 'boolean') {
          conv.protectContent = b.protectContent;
        }
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
      } else if (action === 'clear_chat') {
        platformStore.messages[conversationId] = msgs.filter((m) => m && (m.mediaUrl || m.zipAttachment));
        conv.updatedAt = nowIso;
        conv.updatedAtMs = nowMs;
      }

      platformStore.conversations[conversationId] = conv;

      // Broadcast 0ms over WebSocket first, then persist asynchronously
      broadcastWsDelta(
        {
          conversations: [conv],
          messages: changedMsgsForWs.length > 0 ? { [conversationId]: changedMsgsForWs } : undefined,
          deletedMessage,
        },
        conv.participantIds
      );

      res.json({
        ok: true,
        conversation: conv,
        message: updatedMsg,
        messages: changedMsgsForWs.length > 0 ? changedMsgsForWs : undefined,
        deletedMessage,
        serverTime: nowMs,
      });

      savePlatformStoreImmediate();
      void saveConversationAndMessagesToCloudImmediate({
        conversation: conv,
        messages: platformStore.messages[conversationId] || [],
        store: platformStore,
      }).catch(() => {});
    } catch (err) {
      console.error('Message action error:', err);
      res.status(500).json({ ok: false, error: 'Failed to update message.' });
    }
  });

  app.get('/api/platform/state', async (req: Request, res: Response) => {
    try {
      const force = req.query.force === '1';
      const fast = req.query.fast === '1';
      if (force) {
        if (fast) {
          await Promise.race([
            refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, true),
            new Promise((resolve) => setTimeout(resolve, 350)),
          ]);
        } else {
          await refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, true);
        }
      } else {
        void refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, false).catch(() => {});
      }
    } catch {}
    const { viewerId, isViewerAdmin } = resolveViewerAuth(req);
    const nowSweepMs = Date.now();
    const cleanedMessages: Record<string, any[]> = {};
    for (const [cid, list] of Object.entries(platformStore.messages || {})) {
      if (Array.isArray(list)) {
        const alive = list.filter((m) => m && !(typeof m.expiresAtMs === 'number' && m.expiresAtMs <= nowSweepMs));
        if (alive.length !== list.length) {
          platformStore.messages[cid] = alive;
        }
        cleanedMessages[cid] = alive;
      }
    }
    sendCompressedJson(req, res, {
      users: Object.values(platformStore.users).map((u) => toPublicUser(u, viewerId, isViewerAdmin)),
      posts: Object.values(platformStore.posts),
      deletedPostIds: platformStore.deletedPostIds,
      stories: Object.values(platformStore.stories),
      groups: Object.values(platformStore.groups),
      deletedGroupIds: platformStore.deletedGroupIds,
      pages: Object.values(platformStore.pages),
      deletedPageIds: platformStore.deletedPageIds,
      events: Object.values(platformStore.events),
      deletedEventIds: platformStore.deletedEventIds,
      marketplace: Object.values(platformStore.marketplace),
      deletedMarketplaceIds: platformStore.deletedMarketplaceIds,
      conversations: Object.values(platformStore.conversations),
      messages: cleanedMessages,
      notifications: Object.values(platformStore.notifications),
      serverTime: nowSweepMs,
      cloudWriteQuotaResetAtMs: getServerCloudWriteQuotaResetAtMs(),
    });
  });

  app.post('/api/platform/sync', async (req: Request, res: Response) => {
    try {
      try {
        await refreshPlatformDeltaFromCloud(platformStore, sanitizeServerUser, false);
      } catch {}

      const body = req.body || {};

      // 1. Deleted posts first (permanently delete author-removed posts & unreferenced media)
      const mediaCandidatesToPurge = new Set<string>();
      if (Array.isArray(body.deletedPostIds)) {
        const delSet = new Set(platformStore.deletedPostIds);
        for (const id of body.deletedPostIds) {
          if (typeof id === 'string' && id) {
            const existingPost = platformStore.posts[id];
            if (
              existingPost &&
              typeof existingPost.mediaUrl === 'string' &&
              existingPost.mediaUrl.startsWith('/api/media/')
            ) {
              mediaCandidatesToPurge.add(existingPost.mediaUrl.replace('/api/media/', '').trim());
            }
            delSet.add(id);
            delete platformStore.posts[id];
          }
        }
        platformStore.deletedPostIds = Array.from(delSet).slice(-10000);
      }
      const deletedSet = new Set([
        ...platformStore.deletedPostIds,
        ...Array.from(LEGACY_DEMO_POST_IDS),
      ]);

      // 2. Users
      const { viewerId, isViewerAdmin } = resolveViewerAuth(req);
      const wsChangedUsers: any[] = [];
      if (Array.isArray(body.users)) {
        const newIds = body.users
          .filter(
            (u: any) =>
              u &&
              typeof u.id === 'string' &&
              !LEGACY_DEMO_USER_IDS.has(u.id) &&
              !platformStore.users[u.id]
          )
          .map((u: any) => String(u.id));
        const usersMutated = upsertServerUsers(body.users, viewerId, isViewerAdmin);
        for (const nId of newIds) {
          const savedU = platformStore.users[nId];
          if (savedU) {
            wsChangedUsers.push(savedU);
            void saveUserToCloudImmediate(savedU, platformStore);
          }
        }
        if (usersMutated && viewerId && platformStore.users[viewerId]) {
          wsChangedUsers.push(platformStore.users[viewerId]);
        }
      }

      // 3. Posts, Stories, Groups, Pages, Events, Conversations, Notifications
      const newlyCreatedPosts: any[] = [];
      let wsChangedPosts: any[] = [];
      if (Array.isArray(body.posts)) {
        const validPosts = body.posts.filter((p: any) => {
          if (!p || !p.id || LEGACY_DEMO_USER_IDS.has(p.authorId)) return false;
          if (p.mediaType === 'video' && !platformStore.posts[p.id] && (!p.mediaUrl || !String(p.mediaUrl).trim())) {
            return false;
          }
          // Block unpaid external links from sneaking in via bulk sync
          if (!platformStore.posts[p.id] && !p.externalLinkPaid) {
            const extLinks = [
              ...extractServerExternalUrls(p.content),
              ...extractServerExternalUrls(p.videoDescription),
              ...extractServerExternalUrls(p.productLink?.url),
            ];
            if (extLinks.length > 0) return false;
          }
          return true;
        });
        for (const vp of validPosts) {
          convertPostInlineMediaToDiskUrl(vp);
          if (vp && vp.id && !deletedSet.has(vp.id) && !platformStore.posts[vp.id]) {
            newlyCreatedPosts.push(vp);
          }
        }
        wsChangedPosts = mergeRecordByTimestamp(platformStore.posts, validPosts, deletedSet);
      }

      // Purge any media files that belonged exclusively to user-deleted posts
      if (mediaCandidatesToPurge.size > 0) {
        const stillReferenced = new Set<string>();
        for (const p of Object.values(platformStore.posts)) {
          if (p && typeof p.mediaUrl === 'string' && p.mediaUrl.startsWith('/api/media/')) {
            stillReferenced.add(p.mediaUrl.replace('/api/media/', '').trim());
          }
        }
        for (const mid of mediaCandidatesToPurge) {
          if (!mid || stillReferenced.has(mid)) continue;
          try {
            const fPath = path.join(MEDIA_DIR, mid);
            const mPath = path.join(MEDIA_DIR, `${mid}.meta.json`);
            if (fs.existsSync(fPath)) fs.unlinkSync(fPath);
            if (fs.existsSync(mPath)) fs.unlinkSync(mPath);
          } catch {}
          void deleteMediaBinaryFromCloud(mid);
        }
      }

      for (const np of newlyCreatedPosts) {
        const savedPost = platformStore.posts[np.id];
        if (savedPost) {
          void savePostToCloudImmediate(savedPost, platformStore);
        }
      }
      let wsChangedStories: any[] = [];
      if (Array.isArray(body.stories)) {
        const validStories = body.stories.filter(
          (s: any) => s && !LEGACY_DEMO_USER_IDS.has(s.userId)
        );
        wsChangedStories = mergeRecordByTimestamp(platformStore.stories, validStories);
      }
      if (Array.isArray(body.deletedGroupIds)) {
        const delG = new Set(platformStore.deletedGroupIds);
        for (const id of body.deletedGroupIds) {
          if (typeof id === 'string' && id) {
            delG.add(id);
            delete platformStore.groups[id];
          }
        }
        platformStore.deletedGroupIds = Array.from(delG).slice(-5000);
      }
      if (Array.isArray(body.deletedPageIds)) {
        const delP = new Set(platformStore.deletedPageIds);
        for (const id of body.deletedPageIds) {
          if (typeof id === 'string' && id) {
            delP.add(id);
            delete platformStore.pages[id];
          }
        }
        platformStore.deletedPageIds = Array.from(delP).slice(-5000);
      }
      if (Array.isArray(body.deletedEventIds)) {
        const delE = new Set(platformStore.deletedEventIds);
        for (const id of body.deletedEventIds) {
          if (typeof id === 'string' && id) {
            delE.add(id);
            delete platformStore.events[id];
          }
        }
        platformStore.deletedEventIds = Array.from(delE).slice(-5000);
      }
      if (Array.isArray(body.deletedMarketplaceIds)) {
        const delM = new Set(platformStore.deletedMarketplaceIds);
        for (const id of body.deletedMarketplaceIds) {
          if (typeof id === 'string' && id) {
            delM.add(id);
            delete platformStore.marketplace[id];
          }
        }
        platformStore.deletedMarketplaceIds = Array.from(delM).slice(-5000);
      }

      let wsChangedGroups: any[] = [];
      if (Array.isArray(body.groups)) {
        wsChangedGroups = mergeRecordByTimestamp(
          platformStore.groups,
          body.groups,
          new Set([...Array.from(LEGACY_DEMO_GROUP_IDS), ...platformStore.deletedGroupIds])
        );
      }
      let wsChangedPages: any[] = [];
      if (Array.isArray(body.pages)) {
        wsChangedPages = mergeRecordByTimestamp(
          platformStore.pages,
          body.pages,
          new Set(platformStore.deletedPageIds)
        );
      }
      let wsChangedEvents: any[] = [];
      if (Array.isArray(body.events)) {
        wsChangedEvents = mergeRecordByTimestamp(
          platformStore.events,
          body.events,
          new Set(platformStore.deletedEventIds)
        );
      }
      let wsChangedMarketplace: any[] = [];
      if (Array.isArray(body.marketplace)) {
        wsChangedMarketplace = mergeRecordByTimestamp(
          platformStore.marketplace,
          body.marketplace,
          new Set(platformStore.deletedMarketplaceIds)
        );
      }
      let wsChangedConvs: any[] = [];
      if (Array.isArray(body.conversations)) {
        const validConvs = body.conversations.filter(
          (c: any) =>
            c &&
            Array.isArray(c.participantIds) &&
            !c.participantIds.some((pid: string) => LEGACY_DEMO_USER_IDS.has(pid))
        );
        wsChangedConvs = mergeRecordByTimestamp(platformStore.conversations, validConvs);
      }
      let wsChangedNotifs: any[] = [];
      if (Array.isArray(body.notifications)) {
        const validNotifs = body.notifications.filter(
          (n: any) =>
            n &&
            !LEGACY_DEMO_USER_IDS.has(n.recipientId) &&
            !LEGACY_DEMO_USER_IDS.has(n.senderId)
        );
        wsChangedNotifs = mergeRecordByTimestamp(platformStore.notifications, validNotifs);
      }

      // 4. Messages (merge per conversation by message ID with updatedAtMs priority; never delete sent photo/video/ZIP)
      const wsChangedMessages: Record<string, any[]> = {};
      if (body.messages && typeof body.messages === 'object') {
        for (const [convId, incomingMsgs] of Object.entries(body.messages as Record<string, any[]>)) {
          if (!Array.isArray(incomingMsgs)) continue;
          const existingMsgs = Array.isArray(platformStore.messages[convId])
            ? platformStore.messages[convId]
            : [];
          const msgMap = new Map<string, any>();
          for (const m of existingMsgs) {
            if (m && m.id) msgMap.set(m.id, m);
          }
          const convNewOrUpdated: any[] = [];
          for (const m of incomingMsgs) {
            if (!m || !m.id) continue;
            const prev = msgMap.get(m.id);
            if (!prev) {
              msgMap.set(m.id, m);
              convNewOrUpdated.push(m);
              // Also dispatch Web Push if a brand-new message arrived via bulk sync fallback
              const mSenderId = String(m.senderId || '').trim();
              const convObj = platformStore.conversations[convId];
              const pIds: string[] = Array.isArray(convObj?.participantIds)
                ? convObj.participantIds
                : [];
              if (mSenderId && pIds.length > 0) {
                const sUser = platformStore.users[mSenderId];
                const sName = String(sUser?.name || 'Juktora Messenger');
                const sAvatar =
                  typeof sUser?.avatar === 'string' && sUser.avatar.startsWith('http')
                    ? sUser.avatar
                    : '/pwa-192x192.png';
                const rawTxt = String(m.text || '').trim();
                const bodyTxt =
                  !rawTxt || rawTxt.startsWith('enc1:') || rawTxt.startsWith('aesgcm:')
                    ? '💬 আপনাকে একটি নতুন মেসেজ পাঠিয়েছেন'
                    : rawTxt.slice(0, 140);
                for (const pid of pIds) {
                  if (!pid || pid === mSenderId) continue;
                  const recU = platformStore.users[pid];
                  if (
                    recU &&
                    Array.isArray(recU.messengerIgnoredUserIds) &&
                    recU.messengerIgnoredUserIds.includes(mSenderId)
                  ) {
                    continue;
                  }
                  void sendWebPushToUser(pid, {
                    kind: 'chat',
                    messageId: String(m.id),
                    senderId: mSenderId,
                    senderName: convObj?.groupName ? `${sName} · ${convObj.groupName}` : sName,
                    avatar: sAvatar,
                    body: bodyTxt,
                    unreadCount: convObj?.unreadCount?.[pid] || 1,
                    url: `/?openBubble=${encodeURIComponent(
                      convObj?.groupName ? convId : mSenderId
                    )}`,
                  });
                }
              }
            } else {
              const inTs = Number(m.updatedAtMs) || 0;
              const prevTs = Number(prev.updatedAtMs) || 0;
              if (inTs > prevTs) {
                const merged = { ...prev, ...m };
                // Sent photo/video/ZIP attachments are permanent and can never be stripped
                if (prev.mediaUrl && !merged.mediaUrl) merged.mediaUrl = prev.mediaUrl;
                if (prev.zipAttachment && !merged.zipAttachment) {
                  merged.zipAttachment = prev.zipAttachment;
                }
                msgMap.set(m.id, merged);
                convNewOrUpdated.push(merged);
              }
            }
          }
          if (convNewOrUpdated.length > 0) {
            wsChangedMessages[convId] = convNewOrUpdated;
          }
          platformStore.messages[convId] = Array.from(msgMap.values()).sort(
            (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
          );
        }
      }

      scheduleSavePlatformStore();

      if (
        wsChangedUsers.length > 0 ||
        wsChangedPosts.length > 0 ||
        (Array.isArray(body.deletedPostIds) && body.deletedPostIds.length > 0) ||
        wsChangedStories.length > 0 ||
        wsChangedGroups.length > 0 ||
        (Array.isArray(body.deletedGroupIds) && body.deletedGroupIds.length > 0) ||
        wsChangedPages.length > 0 ||
        (Array.isArray(body.deletedPageIds) && body.deletedPageIds.length > 0) ||
        wsChangedEvents.length > 0 ||
        (Array.isArray(body.deletedEventIds) && body.deletedEventIds.length > 0) ||
        wsChangedMarketplace.length > 0 ||
        (Array.isArray(body.deletedMarketplaceIds) && body.deletedMarketplaceIds.length > 0) ||
        wsChangedConvs.length > 0 ||
        wsChangedNotifs.length > 0 ||
        Object.keys(wsChangedMessages).length > 0
      ) {
        broadcastWsDelta({
          users: wsChangedUsers,
          posts: wsChangedPosts,
          deletedPostIds: Array.isArray(body.deletedPostIds) ? body.deletedPostIds : undefined,
          stories: wsChangedStories,
          groups: wsChangedGroups,
          deletedGroupIds: Array.isArray(body.deletedGroupIds) ? body.deletedGroupIds : undefined,
          pages: wsChangedPages,
          deletedPageIds: Array.isArray(body.deletedPageIds) ? body.deletedPageIds : undefined,
          events: wsChangedEvents,
          deletedEventIds: Array.isArray(body.deletedEventIds) ? body.deletedEventIds : undefined,
          marketplace: wsChangedMarketplace,
          deletedMarketplaceIds: Array.isArray(body.deletedMarketplaceIds) ? body.deletedMarketplaceIds : undefined,
          conversations: wsChangedConvs,
          notifications: wsChangedNotifs,
          messages: Object.keys(wsChangedMessages).length > 0 ? wsChangedMessages : undefined,
        });
      }

      const freshViewer = resolveViewerAuth(req);
      const finalViewerId = freshViewer.viewerId;
      const finalIsAdmin = freshViewer.isViewerAdmin;
      sendCompressedJson(req, res, {
        ok: true,
        users: Object.values(platformStore.users).map((u) => toPublicUser(u, finalViewerId, finalIsAdmin)),
        posts: Object.values(platformStore.posts),
        deletedPostIds: platformStore.deletedPostIds,
        stories: Object.values(platformStore.stories),
        groups: Object.values(platformStore.groups),
        deletedGroupIds: platformStore.deletedGroupIds,
        pages: Object.values(platformStore.pages),
        deletedPageIds: platformStore.deletedPageIds,
        events: Object.values(platformStore.events),
        deletedEventIds: platformStore.deletedEventIds,
        marketplace: Object.values(platformStore.marketplace),
        deletedMarketplaceIds: platformStore.deletedMarketplaceIds,
        conversations: Object.values(platformStore.conversations),
        messages: platformStore.messages,
        notifications: Object.values(platformStore.notifications),
        serverTime: Date.now(),
      });
    } catch (err) {
      console.error('Platform sync error:', err);
      res.status(500).json({ ok: false, error: 'Failed to sync platform state' });
    }
  });

  app.post('/api/moderation/scan-media', async (req: Request, res: Response) => {
    try {
      const { frames, fileNames } = req.body || {};
      const explicitNameRx =
        /\b18\s*\+|(^|[_\-\s.])(nsfw|porn|porno|pornhub|xvideos|xnxx|xhamster|onlyfans|hentai|xxx|adult18|sexvideo|sextape|blowjob|handjob|nude|nudes|nudity|naked|topless|boobs|pussy|vagina|penis|dick|cock|choti|পর্ন|নগ্ন|অশ্লীল|১৮\+)([_\-\s.]|$)/i;

      if (Array.isArray(fileNames)) {
        for (const fn of fileNames) {
          if (typeof fn === 'string' && explicitNameRx.test(fn)) {
            res.json({
              ok: true,
              blocked: true,
              reasonBn:
                'নিরাপত্তা সতর্কতা: ১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি, ভিডিও বা ZIP ফাইল পাঠানো সম্পূর্ণ নিষিদ্ধ।',
              reasonEn:
                'Safety Policy Block: 18+ adult or explicit photos, videos, or ZIP files are strictly prohibited.',
            });
            return;
          }
        }
      }

      const apiKey = process.env.GEMINI_API_KEY;
      const validFrames = Array.isArray(frames)
        ? frames
            .filter(
              (f: any) =>
                f &&
                typeof f.dataBase64 === 'string' &&
                f.dataBase64.length > 20
            )
            .slice(0, 4)
        : [];

      if (!apiKey || validFrames.length === 0) {
        res.json({ ok: true, blocked: false });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const parts: any[] = validFrames.map((f: any) => ({
        inlineData: {
          mimeType:
            typeof f.mimeType === 'string' && f.mimeType.startsWith('image/')
              ? f.mimeType
              : 'image/jpeg',
          data: f.dataBase64.includes(',') ? f.dataBase64.split(',')[1] : f.dataBase64,
        },
      }));

      parts.push({
        text: `You are a strict child-safe and community-safe media moderation classifier.
Examine the attached image frame(s) (which may come from a photo, video, or inside a .ZIP file).
Determine if ANY frame contains 18+ adult content, pornography, explicit sexual acts, exposed genitalia, exposed female nipples/topless nudity, hentai/erotic illustrations, or sexually explicit nudity.
Note: Everyday clothed portraits, normal selfies, landscapes, family photos, food, documents, or standard social media clips are SAFE (isAdult18Plus: false).
Return strict JSON.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isAdult18Plus: {
                type: Type.BOOLEAN,
                description:
                  'True if any frame contains 18+ nudity, pornography, sexual acts, or explicit adult content.',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Confidence from 0 to 100.',
              },
              reasonBn: {
                type: Type.STRING,
                description: 'Short explanation in Bengali if blocked, or empty string if safe.',
              },
              reasonEn: {
                type: Type.STRING,
                description: 'Short explanation in English if blocked, or empty string if safe.',
              },
            },
            required: ['isAdult18Plus', 'confidence', 'reasonBn', 'reasonEn'],
          },
        },
      });

      // If Gemini safety filters blocked the candidate outright due to explicit imagery, treat as 18+ blocked
      const finishReason = String(response.candidates?.[0]?.finishReason || '');
      const promptBlockReason = String((response as any).promptFeedback?.blockReason || '');
      if (
        promptBlockReason ||
        finishReason === 'SAFETY' ||
        finishReason === 'PROHIBITED_CONTENT' ||
        finishReason === 'BLOCKLIST'
      ) {
        res.json({
          ok: true,
          blocked: true,
          reasonBn:
            'নিরাপত্তা সতর্কতা: ১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি বা ভিডিও শনাক্ত হয়েছে — এটি পাঠানো সম্পূর্ণ নিষিদ্ধ।',
          reasonEn:
            'Safety Policy Block: 18+ adult or sexually explicit content detected — sending is strictly prohibited.',
        });
        return;
      }

      const parsed = JSON.parse(response.text || '{}');
      if (parsed.isAdult18Plus) {
        res.json({
          ok: true,
          blocked: true,
          reasonBn:
            parsed.reasonBn ||
            'নিরাপত্তা সতর্কতা: ১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি বা ভিডিও পাঠানো সম্পূর্ণ নিষিদ্ধ।',
          reasonEn:
            parsed.reasonEn ||
            'Safety Policy Block: 18+ adult or explicit media cannot be sent on Juktora.',
        });
        return;
      }

      res.json({ ok: true, blocked: false });
    } catch {
      // Do not break normal uploads if moderation model experiences a transient network timeout
      res.json({ ok: true, blocked: false });
    }
  });

  app.post('/api/payments/verify-screenshot', async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType,
        expectedReceiverNumber,
        expectedAmount,
        baseAmount,
        sendMoneyFee,
        expectedMethod,
        serviceTitle,
        userProvidedTrxId,
        userProvidedSenderPhone,
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          approved: false,
          reasonBn: 'পেমেন্ট অ্যাপ্রুভ করা হয়নি: কোনো স্ক্রিনশট পাওয়া যায়নি। অনুগ্রহ করে পেমেন্ট সাকসেস স্ক্রিনশট আপলোড করুন।',
          reasonEn: 'Payment not approved: No screenshot was uploaded. Please upload a valid payment success screenshot.',
        });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          approved: false,
          reasonBn: 'সার্ভারে AI যাচাইকরণ কী কনফিগার করা নেই। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
          reasonEn: 'AI verification service is temporarily unavailable on the server.',
        });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;
      const safeMimeType =
        typeof mimeType === 'string' && mimeType.startsWith('image/')
          ? mimeType
          : 'image/jpeg';

      const targetReceiver = String(expectedReceiverNumber || '01883239867').trim();
      const targetAmount = Number(expectedAmount) || 0;
      const pkgBase = Number(baseAmount) || targetAmount;
      const feePart = Number(sendMoneyFee) || 0;
      const methodLabel = String(expectedMethod || 'bkash').toUpperCase();

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `You are a strict financial fraud-prevention and mobile payment receipt auditor in Bangladesh.
Inspect the uploaded image and verify whether it is a genuine, COMPLETED payment receipt screenshot for the following order:

- Service: ${serviceTitle || 'Platform Purchase'}
- Selected Payment Method: ${methodLabel} (Bangladesh mobile banking: bKash, Nagad, Rocket, or Bank Transfer)
- Required Receiving Account Number (Admin Account): ${targetReceiver}
- Base Package Price: BDT ${pkgBase}
- Mandatory Send Money Charge (20 Taka per 1,000 Taka): BDT ${feePart}
- MINIMUM Required Sent Amount to Receiver: BDT ${targetAmount}
${userProvidedTrxId ? `- User-entered TrxID (if any): ${userProvidedTrxId}` : ''}
${userProvidedSenderPhone ? `- User-entered Sender Number (if any): ${userProvidedSenderPhone}` : ''}

STRICT VERIFICATION RULES:
1. Genuine Success Screen Check:
   - The image MUST be a real COMPLETED/SUCCESSFUL transaction screen from bKash (বিকাশ), Nagad (নগদ), Rocket (রকেট), or a Bank app/slip.
   - Look for confirmation indicators such as "Send Money Successful" / "আপনার সেন্ড মানি সফল হয়েছে" / "লেনদেন সফল" / "Transaction Successful" / Transaction ID (TrxID / ট্রানজেকশন আইডি) + Time/Date.
   - REJECT immediately if the screenshot is:
     a) A random photo, selfie, meme, blank image, or unrelated screenshot.
     b) A pre-confirmation / PIN entry / amount input screen BEFORE the money was actually sent.
     c) A failed, cancelled, pending, or insufficient-balance error screen.
     d) Visibly edited/tampered text overlaid on top of a screenshot.

2. Receiving Account Number Check (CRITICAL):
   - Extract the RECIPIENT / RECEIVER number shown on the receipt (convert any Bengali digits ০১২৩৪৫৬৭৮৯ to English digits 0123456789).
   - Compare the recipient number on the screenshot against the required admin account number: "${targetReceiver}".
   - Note: Country code +8801883239867 equals 01883239867, and Rocket numbers may have 1 extra check digit at the end (e.g. 01883239867X).
   - If the recipient number is missing, masked beyond recognition, or belongs to ANY OTHER number, you MUST REJECT because the money did NOT enter the admin's account!

3. Sent Amount Check (CRITICAL):
   - Extract the principal Sent Amount (পরিমাণ / Amount sent to recipient, in BDT, converting Bengali digits to English). Note: Do NOT confuse the user's remaining wallet balance ("নতুন ব্যালেন্স / New Balance") with the sent amount, and do NOT count the user's own app fee (e.g. bKash ৳5 app charge) toward the principal amount unless the principal amount itself is >= ${targetAmount}.
   - The principal amount sent to ${targetReceiver} MUST be >= ${targetAmount} BDT (which includes the mandatory ৳20 per ৳1,000 Send Money fee).
   - If the sent amount is less than ${targetAmount} BDT (for example, if the user sent only ${pkgBase} BDT and forgot the ${feePart} BDT Send Money fee), you MUST REJECT and explain the exact shortfall!

4. Payment Method Check:
   - Identify whether the receipt is from 'bkash', 'nagad', 'rocket', 'bank', or 'unknown'. If the user selected ${methodLabel} (e.g. bKash) even though they paid via Nagad/Rocket to the exact right number ${targetReceiver} with the full amount >= ${targetAmount}, you may still approve if ${targetReceiver} received the full money, OR note the detected wallet method accurately. However, if it's not a valid payment receipt to ${targetReceiver}, reject it.

5. Explanation Messages (reasonBn & reasonEn):
   - Provide clear, polite, specific feedback in BOTH Bengali (reasonBn) and English (reasonEn).
   - If APPROVED: Confirm that the screenshot matched (${targetReceiver} received BDT [amount], TrxID: [trxId]) and the payment is approved.
   - If REJECTED: Clearly tell the user WHY it was not approved (e.g., wrong recipient number [detected] instead of ${targetReceiver}, insufficient amount ৳[detected] sent instead of ৳${targetAmount} including ৳20/1,000 fee, screenshot is before payment completion, or image is not a valid bKash/Nagad/Rocket receipt).`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: safeMimeType,
                  data: cleanBase64,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isGenuinePaymentSuccessScreenshot: {
                type: Type.BOOLEAN,
                description: 'True only if this is a completed, authentic payment success receipt screenshot.',
              },
              detectedWalletMethod: {
                type: Type.STRING,
                description: 'One of: bkash, nagad, rocket, bank, unknown',
              },
              detectedReceiverNumber: {
                type: Type.STRING,
                description: 'Recipient phone or bank account number shown in the screenshot, in English digits.',
              },
              receiverMatchesExpected: {
                type: Type.BOOLEAN,
                description: 'True only if the recipient number on the receipt matches the expected admin account number.',
              },
              detectedSentAmountBdt: {
                type: Type.NUMBER,
                description: 'Amount sent to the recipient in BDT (numeric). 0 if not visible.',
              },
              amountMeetsExpected: {
                type: Type.BOOLEAN,
                description: 'True only if detectedSentAmountBdt is greater than or equal to expectedAmount.',
              },
              detectedTransactionId: {
                type: Type.STRING,
                description: 'Extracted Transaction ID / TrxID from the screenshot, or empty string if not visible.',
              },
              detectedSenderNumber: {
                type: Type.STRING,
                description: 'Extracted sender phone number if visible, or empty string.',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Confidence score from 0 to 100.',
              },
              approved: {
                type: Type.BOOLEAN,
                description: 'Final AI approval decision. True ONLY if genuine receipt, right receiver account, and full amount paid.',
              },
              reasonBn: {
                type: Type.STRING,
                description: 'Clear, specific explanation in Bengali telling the user why payment was approved or exact reason why it was rejected.',
              },
              reasonEn: {
                type: Type.STRING,
                description: 'Clear, specific explanation in English telling the user why payment was approved or exact reason why it was rejected.',
              },
            },
            required: [
              'isGenuinePaymentSuccessScreenshot',
              'detectedWalletMethod',
              'detectedReceiverNumber',
              'receiverMatchesExpected',
              'detectedSentAmountBdt',
              'amountMeetsExpected',
              'detectedTransactionId',
              'detectedSenderNumber',
              'confidence',
              'approved',
              'reasonBn',
              'reasonEn',
            ],
          },
        },
      });

      const rawText = response.text || '{}';
      const parsed = JSON.parse(rawText);

      // Deterministic server-side guardrails on top of Gemini Vision output
      const expectedDigits = normalizePhoneCore(normalizeDigits(targetReceiver));
      const detectedDigitsRaw = normalizeDigits(String(parsed.detectedReceiverNumber || ''));
      const detectedDigitsCore = normalizePhoneCore(detectedDigitsRaw);

      let finalApproved = Boolean(
        parsed.approved &&
          parsed.isGenuinePaymentSuccessScreenshot &&
          parsed.receiverMatchesExpected &&
          parsed.amountMeetsExpected
      );
      let finalReasonBn = String(parsed.reasonBn || '').trim();
      let finalReasonEn = String(parsed.reasonEn || '').trim();

      // Guardrail 1: Strict Receiver Account Number Match
      if (expectedDigits.length >= 10) {
        const numberMatches =
          detectedDigitsCore === expectedDigits ||
          detectedDigitsRaw.includes(expectedDigits) ||
          (expectedDigits.length >= 11 && detectedDigitsRaw.endsWith(expectedDigits.slice(-11)));

        if (!numberMatches) {
          finalApproved = false;
          const shownReceiver = parsed.detectedReceiverNumber
            ? `(${parsed.detectedReceiverNumber})`
            : '(নম্বর স্পষ্ট নয়)';
          if (!finalReasonBn || parsed.approved) {
            finalReasonBn = `পেমেন্ট অ্যাপ্রুভ করা হয়নি: স্ক্রিনশটে আমাদের নির্ধারিত অ্যাকাউন্ট নম্বরে (${targetReceiver}) টাকা ঢোকেনি। স্ক্রিনশটে প্রাপক নম্বর পাওয়া গেছে ${shownReceiver}। অনুগ্রহ করে সঠিক নম্বরে টাকা পাঠিয়ে সাকসেস স্ক্রিনশট দিন।`;
          }
          if (!finalReasonEn || parsed.approved) {
            finalReasonEn = `Payment not approved: Money was not sent to our official account (${targetReceiver}). Detected recipient on screenshot: ${
              parsed.detectedReceiverNumber || 'unreadable/missing'
            }.`;
          }
        }
      }

      // Guardrail 2: Strict Minimum Payable Amount Match (including 20 BDT / 1,000 BDT Send Money charge)
      const detectedAmount = Number(parsed.detectedSentAmountBdt) || 0;
      if (finalApproved && targetAmount > 0 && detectedAmount < targetAmount) {
        finalApproved = false;
        finalReasonBn = `পেমেন্ট অ্যাপ্রুভ করা হয়নি: হাজারে ২০ টাকা খরচসহ মোট ৳${targetAmount.toLocaleString()} পাঠানোর কথা ছিল, কিন্তু স্ক্রিনশটে দেখা যাচ্ছে ৳${detectedAmount.toLocaleString()} পাঠানো হয়েছে (৳${(
          targetAmount - detectedAmount
        ).toLocaleString()} কম)।`;
        finalReasonEn = `Payment not approved: Total required amount (including ৳20/1,000 Send Money charge) is ৳${targetAmount.toLocaleString()}, but screenshot shows only ৳${detectedAmount.toLocaleString()} was sent.`;
      }

      // Guardrail 3: If User typed a TrxID that conflicts with the visible TrxID on the screenshot
      const cleanUserTrx = String(userProvidedTrxId || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');
      const cleanDetectedTrx = String(parsed.detectedTransactionId || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');

      if (
        finalApproved &&
        cleanUserTrx.length >= 4 &&
        cleanDetectedTrx.length >= 4 &&
        cleanUserTrx !== cleanDetectedTrx &&
        !cleanDetectedTrx.includes(cleanUserTrx) &&
        !cleanUserTrx.includes(cleanDetectedTrx)
      ) {
        finalApproved = false;
        finalReasonBn = `পেমেন্ট অ্যাপ্রুভ করা হয়নি: আপনার লেখা TrxID (${cleanUserTrx}) এবং স্ক্রিনশটে থাকা TrxID (${cleanDetectedTrx}) মিলছে না। অনুগ্রহ করে সঠিক তথ্য ও স্ক্রিনশট দিন।`;
        finalReasonEn = `Payment not approved: The TrxID you entered (${cleanUserTrx}) does not match the TrxID visible in the screenshot (${cleanDetectedTrx}).`;
      }

      if (!finalReasonBn) {
        finalReasonBn = finalApproved
          ? `এআই যাচাই সফল! স্ক্রিনশট মিলিয়ে দেখা হয়েছে — আমাদের অ্যাকাউন্টে (${targetReceiver}) সফলভাবে ৳${detectedAmount.toLocaleString()} জমা হয়েছে এবং পেমেন্ট অ্যাপ্রুভ করা হয়েছে।`
          : 'পেমেন্ট অ্যাপ্রুভ করা হয়নি: স্ক্রিনশটটি আমাদের অ্যাকাউন্টে সফল পেমেন্টের তথ্যের সাথে মেলেনি।';
      }
      if (!finalReasonEn) {
        finalReasonEn = finalApproved
          ? `AI Verification Passed! Confirmed ৳${detectedAmount.toLocaleString()} sent to ${targetReceiver}. Your payment has been approved.`
          : 'Payment not approved: The uploaded screenshot could not be verified as a valid payment to our official account.';
      }

      res.json({
        approved: finalApproved,
        isGenuinePaymentSuccessScreenshot: Boolean(parsed.isGenuinePaymentSuccessScreenshot),
        detectedMethod: String(parsed.detectedWalletMethod || 'unknown').toLowerCase(),
        detectedReceiver: String(parsed.detectedReceiverNumber || ''),
        detectedAmount,
        detectedTrxId: cleanDetectedTrx || cleanUserTrx || '',
        detectedSender: String(parsed.detectedSenderNumber || ''),
        confidence: Number(parsed.confidence) || 0,
        reasonBn: finalReasonBn,
        reasonEn: finalReasonEn,
      });
    } catch (error: any) {
      console.error('AI Screenshot Verification Error:', error);
      res.status(500).json({
        approved: false,
        reasonBn:
          'স্ক্রিনশটটি AI দিয়ে যাচাই করতে সমস্যা হয়েছে। ছবিটি স্পষ্ট কি না নিশ্চিত হয়ে আবার চেষ্টা করুন।',
        reasonEn:
          'Could not verify the screenshot right now. Please make sure the image is clear and try again.',
      });
    }
  });

  // =========================================================================
  // MESSENGER TELEGRAM-GRADE ACTIVE SESSIONS API
  // =========================================================================
  app.post('/api/messenger/sessions/heartbeat', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const sessionId = String(req.body?.sessionId || '').trim();
    if (!userId || !sessionId) {
      res.status(400).json({ ok: false, error: 'Missing userId or sessionId' });
      return;
    }
    const list: any[] = Array.isArray(platformStore.messengerSessions[userId])
      ? platformStore.messengerSessions[userId]
      : [];
    const nowIso = new Date().toISOString();
    const ua = String(req.body?.deviceName || req.headers['user-agent'] || 'Web Browser').slice(0, 140);
    const platform = String(req.body?.platform || 'Juktora Web').slice(0, 60);
    const idx = list.findIndex((s) => s.sessionId === sessionId);
    const entry = {
      sessionId,
      deviceName: ua,
      platform,
      lastActiveAt: nowIso,
      lastActiveMs: Date.now(),
      ipHint: String(req.ip || 'Encrypted Tunnel').replace(/^::ffff:/, ''),
    };
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...entry };
    } else {
      list.unshift(entry);
    }
    platformStore.messengerSessions[userId] = list.slice(0, 12);
    savePlatformStoreImmediate();
    res.json({ ok: true, sessions: platformStore.messengerSessions[userId] });
  });

  app.get('/api/messenger/sessions/:userId', (req: Request, res: Response) => {
    const userId = String(req.params.userId || '').trim();
    const list = Array.isArray(platformStore.messengerSessions[userId])
      ? platformStore.messengerSessions[userId]
      : [];
    res.json({ ok: true, sessions: list });
  });

  app.post('/api/messenger/sessions/terminate', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const keepSessionId = String(req.body?.keepSessionId || '').trim();
    const targetSessionId = String(req.body?.targetSessionId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const list: any[] = Array.isArray(platformStore.messengerSessions[userId])
      ? platformStore.messengerSessions[userId]
      : [];
    const nextList = targetSessionId
      ? list.filter((s) => s.sessionId !== targetSessionId)
      : list.filter((s) => s.sessionId === keepSessionId);
    platformStore.messengerSessions[userId] = nextList;
    savePlatformStoreImmediate();
    res.json({ ok: true, sessions: nextList });
  });

  // =========================================================================
  // GLOBAL LIVE TV, SPORTS & SERIES SUBSCRIPTION API
  // =========================================================================
  app.get('/api/tv/state', (req: Request, res: Response) => {
    const userId = String(req.query.userId || '').trim();
    const rawSub = userId ? platformStore.tvSubscriptions[userId] : null;
    const now = Date.now();
    const isActive = Boolean(
      rawSub &&
        rawSub.plan !== 'free' &&
        typeof rawSub.expiresAtMs === 'number' &&
        rawSub.expiresAtMs > now
    );
    const subscription = rawSub
      ? { ...rawSub, isActive }
      : { userId, plan: 'free', isActive: false };
    const favorites = userId && Array.isArray(platformStore.tvFavorites[userId])
      ? platformStore.tvFavorites[userId]
      : [];
    res.json({ ok: true, subscription, favorites, serverTime: now });
  });

  app.post('/api/tv/subscribe', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const plan = req.body?.plan === 'yearly' ? 'yearly' : req.body?.plan === 'monthly' ? 'monthly' : 'free';
    const paymentMethod = String(req.body?.paymentMethod || 'coins').trim();
    const paymentRef = String(req.body?.paymentRef || '').trim();

    if (!userId || plan === 'free') {
      res.status(400).json({ ok: false, error: 'Invalid user or subscription plan.' });
      return;
    }

    const user = platformStore.users[userId];
    if (!user) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }

    const coinCost = plan === 'yearly' ? 35 : 5;
    if (paymentMethod === 'coins') {
      const currentCoins = Number(user.juktoraCoins || 0);
      if (currentCoins < coinCost) {
        res.status(400).json({
          ok: false,
          error: `Insufficient Juktora Coins (${currentCoins}/${coinCost} needed).`,
        });
        return;
      }
      user.juktoraCoins = Number((currentCoins - coinCost).toFixed(2));
      user.updatedAtMs = Date.now();
      platformStore.users[userId] = user;
      broadcastWsDelta({ users: [toPublicUser(user, userId, user.role === 'admin')] }, [userId]);
      void saveUserToCloudImmediate(user, platformStore).catch(() => {});
    } else if (!paymentRef || paymentRef.length < 4) {
      res.status(400).json({ ok: false, error: 'Please provide a valid Transaction ID / Card reference.' });
      return;
    }

    const now = Date.now();
    const durationMs = plan === 'yearly' ? 365 * 24 * 3600 * 1000 : 30 * 24 * 3600 * 1000;
    const sub = {
      userId,
      plan,
      isActive: true,
      activatedAt: new Date(now).toISOString(),
      expiresAtMs: now + durationMs,
      paymentMethod,
      paymentRef: paymentRef || `COINS_${coinCost}_${now}`,
    };
    platformStore.tvSubscriptions[userId] = sub;
    savePlatformStoreImmediate();
    res.json({
      ok: true,
      subscription: sub,
      juktoraCoins: user.juktoraCoins,
    });
  });

  app.post('/api/tv/favorite', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const channelId = String(req.body?.channelId || '').trim();
    if (!userId || !channelId) {
      res.status(400).json({ ok: false, error: 'Missing userId or channelId' });
      return;
    }
    const existing = Array.isArray(platformStore.tvFavorites[userId])
      ? platformStore.tvFavorites[userId]
      : [];
    const next = existing.includes(channelId)
      ? existing.filter((id) => id !== channelId)
      : [channelId, ...existing];
    platformStore.tvFavorites[userId] = next;
    savePlatformStoreImmediate();
    res.json({ ok: true, favorites: next });
  });

  // =========================================================================
  // JUKTORA MAIL (FULL GMAIL-STYLE MAILBOX & @juktora.com SYSTEM)
  // =========================================================================
  function normalizeJuktoraAddress(raw: string): string {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/@juktora\.mail$/i, '@juktora.com');
  }

  function isValidJuktoraAddress(addr: string): boolean {
    return /^[a-z0-9._-]{3,32}@juktora\.com$/.test(addr);
  }

  function migrateAccountDomainIfNeeded(account: any): any {
    if (!account) return account;
    let changed = false;
    if (typeof account.address === 'string' && account.address.endsWith('@juktora.mail')) {
      account.address = account.address.replace(/@juktora\.mail$/i, '@juktora.com');
      changed = true;
    }
    if (Array.isArray(account.aliases)) {
      const nextAliases = account.aliases.map((a: string) =>
        typeof a === 'string' ? a.replace(/@juktora\.mail$/i, '@juktora.com') : a
      );
      if (JSON.stringify(nextAliases) !== JSON.stringify(account.aliases)) {
        account.aliases = nextAliases;
        changed = true;
      }
    }
    if (typeof account.signature === 'string' && account.signature.includes('@juktora.mail')) {
      account.signature = account.signature.replace(/@juktora\.mail/gi, '@juktora.com');
      changed = true;
    }
    if (changed) {
      savePlatformStoreImmediate();
    }
    return account;
  }

  function findMailAccountByAddress(address: string): any | null {
    const clean = normalizeJuktoraAddress(address);
    for (const acc of Object.values(platformStore.mailAccounts)) {
      if (!acc) continue;
      if (acc.address === clean) return acc;
      if (Array.isArray(acc.aliases) && acc.aliases.includes(clean)) return acc;
    }
    return null;
  }

  function classifyMailCategory(subject: string, bodyText: string, senderAddress: string): 'primary' | 'social' | 'promotions' {
    const hay = `${subject} ${bodyText} ${senderAddress}`.toLowerCase();
    if (/(promo|offer|discount|sale|deal|coupon|subscribe|newsletter|50% off)/.test(hay)) {
      return 'promotions';
    }
    if (/(friend|liked|commented|follow|social|group|invite|mention|notification)/.test(hay)) {
      return 'social';
    }
    return 'primary';
  }

  function sweepMailLifecycle(userId: string) {
    const now = Date.now();
    let changed = false;
    for (const msg of Object.values(platformStore.mailMessages)) {
      if (!msg || msg.ownerUserId !== userId) continue;
      // 1. Confidential expiry purge
      if (msg.confidentialExpiresAtMs && msg.confidentialExpiresAtMs <= now) {
        delete platformStore.mailMessages[msg.id];
        changed = true;
        continue;
      }
      // 2. Wake snoozed messages
      if (msg.snoozedUntilMs && msg.snoozedUntilMs <= now) {
        delete msg.snoozedUntilMs;
        msg.folder = 'inbox';
        msg.isRead = false;
        msg.updatedAtMs = now;
        changed = true;
      }
      // 3. Dispatch due scheduled emails
      if (msg.folder === 'scheduled' && msg.scheduledAtMs && msg.scheduledAtMs <= now) {
        delete msg.scheduledAtMs;
        msg.folder = 'sent';
        msg.createdAt = new Date(now).toISOString();
        msg.updatedAtMs = now;
        changed = true;

        const allRecipients = uniqueIds([...(msg.to || []), ...(msg.cc || []), ...(msg.bcc || [])]);
        for (const recAddr of allRecipients) {
          const recAcc = findMailAccountByAddress(recAddr);
          if (!recAcc) continue;
          const recId = `mail_${now}_${Math.random().toString(36).slice(2, 8)}`;
          platformStore.mailMessages[recId] = {
            ...msg,
            id: recId,
            ownerUserId: recAcc.userId,
            bcc: undefined,
            folder: 'inbox',
            category: classifyMailCategory(msg.subject, msg.bodyText, msg.fromAddress),
            isRead: false,
            isStarred: false,
            labels: [],
            updatedAtMs: now,
          };
        }
      }
    }
    if (changed) {
      savePlatformStoreImmediate();
    }
  }

  app.get('/api/mail/account', (req: Request, res: Response) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const account = migrateAccountDomainIfNeeded(platformStore.mailAccounts[userId] || null);
    res.json({ ok: true, account });
  });

  app.get('/api/mail/check-address', (req: Request, res: Response) => {
    const handle = String(req.query.handle || req.query.address || '')
      .trim()
      .toLowerCase()
      .replace(/@juktora\.(mail|com)$/, '');
    const full = `${handle}@juktora.com`;
    if (!isValidJuktoraAddress(full)) {
      res.json({
        ok: true,
        available: false,
        address: full,
        reason: 'Use 3–32 lowercase letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    const taken = Boolean(findMailAccountByAddress(full));
    res.json({
      ok: true,
      available: !taken,
      address: full,
      reason: taken ? 'This email address is already registered.' : 'Available!',
    });
  });

  app.post('/api/mail/account/create', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const rawHandle = String(req.body?.handle || req.body?.address || '')
      .trim()
      .toLowerCase()
      .replace(/@juktora\.(mail|com)$/, '');
    const displayName = String(req.body?.displayName || '').trim();

    if (!userId) {
      res.status(400).json({ ok: false, error: 'User ID required.' });
      return;
    }
    const fullAddress = `${rawHandle}@juktora.com`;
    if (!isValidJuktoraAddress(fullAddress)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid handle. Use 3–32 characters (a-z, 0-9, ., _, -).',
      });
      return;
    }
    const owner = findMailAccountByAddress(fullAddress);
    if (owner && owner.userId !== userId) {
      res.status(409).json({ ok: false, error: 'That @juktora.com address is already taken.' });
      return;
    }
    const user = platformStore.users[userId];
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const account = {
      userId,
      address: fullAddress,
      displayName: displayName || user?.name || rawHandle,
      avatar: user?.avatar || '',
      aliases: [],
      signature: `\n--\nSent via Juktora Mail (${fullAddress})`,
      customLabels: ['Work', 'Personal', 'Receipts'],
      conversationView: true,
      vacationResponder: {
        enabled: false,
        subject: 'Out of office auto-reply',
        message: 'Thanks for your email. I am currently away and will reply soon.',
      },
      createdAt: nowIso,
      updatedAtMs: now,
    };
    platformStore.mailAccounts[userId] = account;

    // Seed an authentic welcome message if mailbox is empty
    const hasMail = Object.values(platformStore.mailMessages).some((m: any) => m?.ownerUserId === userId);
    if (!hasMail) {
      const welcomeId = `mail_welcome_${now}`;
      platformStore.mailMessages[welcomeId] = {
        id: welcomeId,
        ownerUserId: userId,
        threadId: `thread_welcome_${userId}`,
        fromAddress: 'team@juktora.com',
        fromName: 'Juktora Mail Team',
        to: [fullAddress],
        subject: `Welcome to your new mailbox, ${account.displayName}!`,
        bodyHtml: `<p>Hi <strong>${account.displayName}</strong>,</p><p>Your new personal email address <strong>${fullAddress}</strong> is ready to send and receive messages instantly.</p><ul><li>Use <b>Compose</b> to send rich emails, attachments, confidential expiring mail, or scheduled deliveries.</li><li>Organize your inbox with <b>Primary, Social &amp; Promotions</b> tabs, stars, snooze timers, and custom labels.</li><li>Configure your signature, extra aliases, and vacation auto-responder anytime in <b>Settings</b>.</li></ul><p>Enjoy fast, encrypted mail on Juktora!</p>`,
        bodyText: `Hi ${account.displayName}, your new email address ${fullAddress} is ready to send and receive messages instantly!`,
        attachments: [],
        folder: 'inbox',
        category: 'primary',
        isRead: false,
        isStarred: true,
        isImportant: true,
        labels: ['Personal'],
        createdAt: nowIso,
        updatedAtMs: now,
      };
    }

    savePlatformStoreImmediate();
    res.json({ ok: true, account });
  });

  app.post('/api/mail/account/settings', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const account = platformStore.mailAccounts[userId];
    if (!account) {
      res.status(404).json({ ok: false, error: 'Mail account not found.' });
      return;
    }
    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
      account.displayName = req.body.displayName.trim().slice(0, 60);
    }
    if (typeof req.body?.signature === 'string') {
      account.signature = req.body.signature.slice(0, 800);
    }
    if (typeof req.body?.conversationView === 'boolean') {
      account.conversationView = req.body.conversationView;
    }
    if (Array.isArray(req.body?.customLabels)) {
      account.customLabels = req.body.customLabels
        .map((l: any) => String(l || '').trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (req.body?.vacationResponder && typeof req.body.vacationResponder === 'object') {
      account.vacationResponder = {
        enabled: Boolean(req.body.vacationResponder.enabled),
        subject: String(req.body.vacationResponder.subject || 'Out of office').slice(0, 120),
        message: String(req.body.vacationResponder.message || '').slice(0, 1000),
      };
    }
    if (typeof req.body?.addAlias === 'string') {
      const cleanAliasHandle = req.body.addAlias
        .trim()
        .toLowerCase()
        .replace(/@juktora\.(mail|com)$/, '');
      const aliasAddr = `${cleanAliasHandle}@juktora.com`;
      if (!isValidJuktoraAddress(aliasAddr)) {
        res.status(400).json({ ok: false, error: 'Invalid alias format.' });
        return;
      }
      const existingOwner = findMailAccountByAddress(aliasAddr);
      if (existingOwner && existingOwner.userId !== userId) {
        res.status(409).json({ ok: false, error: 'Alias address is already taken.' });
        return;
      }
      account.aliases = Array.from(new Set([...(account.aliases || []), aliasAddr])).slice(0, 5);
    }
    if (typeof req.body?.removeAlias === 'string') {
      account.aliases = (account.aliases || []).filter((a: string) => a !== req.body.removeAlias);
    }
    account.updatedAtMs = Date.now();
    platformStore.mailAccounts[userId] = account;
    savePlatformStoreImmediate();
    res.json({ ok: true, account });
  });

  app.get('/api/mail/messages', (req: Request, res: Response) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    sweepMailLifecycle(userId);
    const messages = Object.values(platformStore.mailMessages)
      .filter((m: any) => m && m.ownerUserId === userId)
      .sort((a: any, b: any) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));

    const directory = Object.values(platformStore.mailAccounts).map((acc: any) => ({
      userId: acc.userId,
      address: acc.address,
      displayName: acc.displayName,
      avatar: acc.avatar || platformStore.users[acc.userId]?.avatar || '',
    }));

    res.json({
      ok: true,
      account: platformStore.mailAccounts[userId] || null,
      messages,
      directory,
    });
  });

  app.post('/api/mail/send', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const account = migrateAccountDomainIfNeeded(platformStore.mailAccounts[userId]);
    if (!account) {
      res.status(400).json({ ok: false, error: 'Create your @juktora.com address first.' });
      return;
    }
    const fromAddress = normalizeJuktoraAddress(req.body?.fromAddress || account.address);
    const allowedSenders = [account.address, ...(account.aliases || [])];
    const resolvedFrom = allowedSenders.includes(fromAddress) ? fromAddress : account.address;

    const to = Array.isArray(req.body?.to)
      ? req.body.to.map(normalizeJuktoraAddress).filter(Boolean)
      : [];
    const cc = Array.isArray(req.body?.cc)
      ? req.body.cc.map(normalizeJuktoraAddress).filter(Boolean)
      : [];
    const bcc = Array.isArray(req.body?.bcc)
      ? req.body.bcc.map(normalizeJuktoraAddress).filter(Boolean)
      : [];

    if (to.length === 0 && cc.length === 0 && bcc.length === 0) {
      res.status(400).json({ ok: false, error: 'Please enter at least one recipient.' });
      return;
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const subject = String(req.body?.subject || '(no subject)').trim() || '(no subject)';
    const bodyHtml = String(req.body?.bodyHtml || '');
    const bodyText = String(req.body?.bodyText || bodyHtml.replace(/<[^>]+>/g, ' ').trim());
    const attachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    const threadId = String(req.body?.threadId || `thread_${now}_${Math.random().toString(36).slice(2, 7)}`);
    const scheduledAtMs =
      typeof req.body?.scheduledAtMs === 'number' && req.body.scheduledAtMs > now
        ? req.body.scheduledAtMs
        : undefined;
    const confidentialExpiresAtMs =
      typeof req.body?.confidentialExpiresAtMs === 'number' && req.body.confidentialExpiresAtMs > now
        ? req.body.confidentialExpiresAtMs
        : undefined;
    const confidentialPasscode = req.body?.confidentialPasscode
      ? String(req.body.confidentialPasscode).slice(0, 20)
      : undefined;

    if (req.body?.draftId && platformStore.mailMessages[req.body.draftId]) {
      delete platformStore.mailMessages[req.body.draftId];
    }

    const sentId = `mail_sent_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const sentRecord = {
      id: sentId,
      ownerUserId: userId,
      threadId,
      fromAddress: resolvedFrom,
      fromName: account.displayName,
      fromAvatar: account.avatar || platformStore.users[userId]?.avatar || '',
      to,
      cc,
      bcc,
      subject,
      bodyHtml,
      bodyText,
      attachments,
      folder: scheduledAtMs ? 'scheduled' : 'sent',
      category: 'primary',
      isRead: true,
      isStarred: false,
      isImportant: false,
      labels: [],
      scheduledAtMs,
      confidentialExpiresAtMs,
      confidentialPasscode,
      inReplyToId: req.body?.inReplyToId || undefined,
      createdAt: nowIso,
      updatedAtMs: now,
    };
    platformStore.mailMessages[sentId] = sentRecord;

    const deliveredIds: string[] = [];
    if (!scheduledAtMs) {
      const allRecipients = uniqueIds([...to, ...cc, ...bcc]);
      for (const recAddr of allRecipients) {
        const recAcc = findMailAccountByAddress(recAddr);
        if (!recAcc) continue;
        const recId = `mail_in_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const inboxMsg = {
          ...sentRecord,
          id: recId,
          ownerUserId: recAcc.userId,
          bcc: undefined,
          folder: 'inbox',
          category: classifyMailCategory(subject, bodyText, resolvedFrom),
          isRead: false,
          isStarred: false,
          labels: [],
        };
        platformStore.mailMessages[recId] = inboxMsg;
        deliveredIds.push(recId);

        // Trigger Vacation Auto-Responder if enabled on recipient mailbox (and avoid loops)
        if (
          recAcc.userId !== userId &&
          recAcc.vacationResponder?.enabled &&
          !subject.toLowerCase().startsWith('auto:')
        ) {
          const autoId = `mail_auto_${now}_${Math.random().toString(36).slice(2, 7)}`;
          platformStore.mailMessages[autoId] = {
            id: autoId,
            ownerUserId: userId,
            threadId,
            fromAddress: recAcc.address,
            fromName: recAcc.displayName,
            fromAvatar: recAcc.avatar || '',
            to: [resolvedFrom],
            subject: `Auto: ${recAcc.vacationResponder.subject || subject}`,
            bodyHtml: `<p>${recAcc.vacationResponder.message || 'Out of office'}</p>`,
            bodyText: recAcc.vacationResponder.message || 'Out of office',
            attachments: [],
            folder: 'inbox',
            category: 'primary',
            isRead: false,
            isStarred: false,
            isImportant: false,
            labels: [],
            createdAt: nowIso,
            updatedAtMs: now + 1,
          };
        }

        // Notify recipient online via WebSocket so inbox badge updates immediately
        broadcastWsDelta({ mailUpdate: { userId: recAcc.userId } }, [recAcc.userId]);
      }
    }

    savePlatformStoreImmediate();
    res.json({ ok: true, message: sentRecord, deliveredIds });
  });

  app.post('/api/mail/draft', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const account = platformStore.mailAccounts[userId];
    if (!userId || !account) {
      res.status(400).json({ ok: false, error: 'Mail account required.' });
      return;
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const draftId = String(req.body?.id || `mail_draft_${now}_${Math.random().toString(36).slice(2, 6)}`);
    if (req.body?.delete === true) {
      delete platformStore.mailMessages[draftId];
      savePlatformStoreImmediate();
      res.json({ ok: true, deletedId: draftId });
      return;
    }
    const draft = {
      id: draftId,
      ownerUserId: userId,
      threadId: String(req.body?.threadId || `thread_${now}`),
      fromAddress: account.address,
      fromName: account.displayName,
      to: Array.isArray(req.body?.to) ? req.body.to : [],
      cc: Array.isArray(req.body?.cc) ? req.body.cc : [],
      bcc: Array.isArray(req.body?.bcc) ? req.body.bcc : [],
      subject: String(req.body?.subject || ''),
      bodyHtml: String(req.body?.bodyHtml || ''),
      bodyText: String(req.body?.bodyText || ''),
      attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : [],
      folder: 'drafts',
      category: 'primary',
      isRead: true,
      isStarred: false,
      isImportant: false,
      labels: [],
      createdAt: nowIso,
      updatedAtMs: now,
    };
    platformStore.mailMessages[draftId] = draft;
    savePlatformStoreImmediate();
    res.json({ ok: true, draft });
  });

  app.post('/api/mail/action', (req: Request, res: Response) => {
    const userId = String(req.body?.userId || '').trim();
    const action = String(req.body?.action || '').trim();
    const ids: string[] = Array.isArray(req.body?.messageIds)
      ? req.body.messageIds.map(String)
      : req.body?.messageId
      ? [String(req.body.messageId)]
      : [];
    const now = Date.now();

    if (action === 'undo_send' && ids[0]) {
      const sentMsg = platformStore.mailMessages[ids[0]];
      if (sentMsg && sentMsg.ownerUserId === userId) {
        // Recall delivered inbox copies if within undo window
        for (const [mid, m] of Object.entries(platformStore.mailMessages)) {
          if (
            m &&
            m.threadId === sentMsg.threadId &&
            m.fromAddress === sentMsg.fromAddress &&
            m.createdAt === sentMsg.createdAt &&
            m.ownerUserId !== userId
          ) {
            delete platformStore.mailMessages[mid];
          }
        }
        sentMsg.folder = 'drafts';
        delete sentMsg.scheduledAtMs;
        sentMsg.updatedAtMs = now;
        platformStore.mailMessages[sentMsg.id] = sentMsg;
        savePlatformStoreImmediate();
        res.json({ ok: true, recalledDraft: sentMsg });
        return;
      }
    }

    for (const id of ids) {
      const m = platformStore.mailMessages[id];
      if (!m || m.ownerUserId !== userId) continue;
      if (action === 'read') m.isRead = true;
      else if (action === 'unread') m.isRead = false;
      else if (action === 'star') m.isStarred = true;
      else if (action === 'unstar') m.isStarred = false;
      else if (action === 'important') m.isImportant = !m.isImportant;
      else if (action === 'archive') m.folder = 'archive';
      else if (action === 'spam') m.folder = 'spam';
      else if (action === 'trash') m.folder = 'trash';
      else if (action === 'restore') m.folder = 'inbox';
      else if (action === 'delete_forever') {
        delete platformStore.mailMessages[id];
        continue;
      } else if (action === 'snooze' && typeof req.body?.snoozedUntilMs === 'number') {
        m.snoozedUntilMs = req.body.snoozedUntilMs;
      } else if (action === 'toggle_label' && typeof req.body?.label === 'string') {
        const lbl = req.body.label.trim();
        if (lbl) {
          const cur: string[] = Array.isArray(m.labels) ? m.labels : [];
          m.labels = cur.includes(lbl) ? cur.filter((x) => x !== lbl) : [...cur, lbl];
        }
      } else if (action === 'set_category' && typeof req.body?.category === 'string') {
        m.category = req.body.category;
      }
      m.updatedAtMs = now;
      platformStore.mailMessages[id] = m;
    }

    savePlatformStoreImmediate();
    res.json({ ok: true });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && fs.existsSync(path.join(distPath, 'index.html'))) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
