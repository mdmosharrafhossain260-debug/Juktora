import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initializeApp,
  getApps,
  deleteApp,
  onLog,
  setLogLevel as setAppLogLevel,
  type FirebaseApp,
} from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  terminate,
  setLogLevel as setFirestoreLogLevel,
  type Firestore,
} from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Silence @firebase/logger default console.error output so transient/quota WebChannel retries never spam stderr
setAppLogLevel('silent');
setFirestoreLogLevel('silent');

const CONFIG_PATH = path.resolve(__dirname, '..', 'firebase-applet-config.json');
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const QUOTA_STATE_FILE = path.join(DATA_DIR, 'firestore-quota-state.json');
const firebaseConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));

function computeNextPacificMidnightResetMs(nowMs = Date.now()): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = formatter.formatToParts(new Date(nowMs));
    const hour = Number(parts.find((p) => p.type === 'hour')?.value || '0') % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value || '0');
    const second = Number(parts.find((p) => p.type === 'second')?.value || '0');
    const secondsElapsedToday = hour * 3600 + minute * 60 + second;
    // Add 5-minute buffer past midnight Pacific Time when Google Cloud daily free quotas reset
    const secondsUntilReset = Math.max(3600, 86_400 - secondsElapsedToday + 300);
    return nowMs + secondsUntilReset * 1000;
  } catch {
    return nowMs + 12 * 60 * 60 * 1000;
  }
}

function loadPersistedQuotaCooldownMs(): number {
  try {
    if (fs.existsSync(QUOTA_STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, 'utf-8'));
      const until = Number(raw?.exhaustedUntilMs) || 0;
      if (until > Date.now()) {
        return until;
      }
    }
  } catch {}
  return 0;
}

function savePersistedQuotaCooldownMs(exhaustedUntilMs: number) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(
      QUOTA_STATE_FILE,
      JSON.stringify({
        exhaustedUntilMs,
        trippedAtIso: new Date().toISOString(),
      }),
      'utf-8'
    );
  } catch {}
}

let writeQuotaExhaustedUntilMs = loadPersistedQuotaCooldownMs();
const pendingWriteAborters = new Set<() => void>();

export function isServerCloudWriteQuotaExhausted(): boolean {
  return Date.now() < writeQuotaExhaustedUntilMs;
}

export function getServerCloudWriteQuotaResetAtMs(): number {
  return Date.now() < writeQuotaExhaustedUntilMs ? writeQuotaExhaustedUntilMs : 0;
}

function isQuotaExhaustedText(text: string): boolean {
  if (!text) return false;
  return (
    text.includes('resource-exhausted') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('Quota limit exceeded') ||
    text.includes('Quota exceeded') ||
    text.includes('Free daily write units')
  );
}

function isQuotaExhaustedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  const code = (error as any)?.code ? String((error as any).code) : '';
  return isQuotaExhaustedText(code) || isQuotaExhaustedText(msg);
}

let vaultInstanceEpoch = 1;
let activeServerApp: FirebaseApp | null = null;
let activeVaultDb: Firestore | null = null;

function attachSilentQuotaLogInterceptor() {
  setAppLogLevel('silent');
  setFirestoreLogLevel('silent');
  try {
    onLog(
      (entry) => {
        const combined = `${entry?.message || ''} ${(entry?.args || [])
          .map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : ''))
          .join(' ')}`;
        if (isQuotaExhaustedText(combined)) {
          tripServerWriteQuotaCooldown();
        }
      },
      { level: 'error' }
    );
  } catch {}
}

function getVaultDb(): Firestore {
  if (!activeVaultDb) {
    const appName = `juktora-server-vault-${vaultInstanceEpoch}`;
    activeServerApp =
      getApps().find((a) => a.name === appName) || initializeApp(firebaseConfig, appName);
    activeVaultDb = getFirestore(activeServerApp, firebaseConfig.firestoreDatabaseId);
    attachSilentQuotaLogInterceptor();
  }
  return activeVaultDb;
}

function purgeStuckWriteQueue() {
  const staleDb = activeVaultDb;
  const staleApp = activeServerApp;
  activeVaultDb = null;
  activeServerApp = null;
  vaultInstanceEpoch += 1;

  if (staleDb) {
    void terminate(staleDb)
      .catch(() => {})
      .finally(() => {
        if (staleApp) {
          void deleteApp(staleApp).catch(() => {});
        }
      });
  }
}

function tripServerWriteQuotaCooldown() {
  const nextReset = computeNextPacificMidnightResetMs();
  if (nextReset > writeQuotaExhaustedUntilMs) {
    writeQuotaExhaustedUntilMs = nextReset;
    savePersistedQuotaCooldownMs(writeQuotaExhaustedUntilMs);
  }
  if (pendingWriteAborters.size > 0) {
    for (const abort of Array.from(pendingWriteAborters)) {
      try {
        abort();
      } catch {}
    }
    pendingWriteAborters.clear();
  }
  // Terminate the active Firestore write stream & discard queued mutations so SDK never retries in background
  purgeStuckWriteQueue();
}

// Initialize primary instance & silent log interceptor
void getVaultDb();

async function runBoundedServerWrite(op: () => Promise<void>, timeoutMs = 3500): Promise<boolean> {
  if (isServerCloudWriteQuotaExhausted()) {
    return false;
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      pendingWriteAborters.delete(abortOnQuota);
      resolve(ok);
    };

    const abortOnQuota = () => finish(false);
    pendingWriteAborters.add(abortOnQuota);

    timer = setTimeout(() => {
      // If a Firestore write stalls >3.5s, its PersistentWriteStream is in backoff (e.g. quota/network)
      purgeStuckWriteQueue();
      finish(false);
    }, timeoutMs);

    op()
      .then(() => finish(true))
      .catch((err) => {
        if (isQuotaExhaustedError(err)) {
          tripServerWriteQuotaCooldown();
        }
        finish(false);
      });
  });
}

const VAULT_COLLECTION = 'vaultRecords';
// Synchronized with firebase-blueprint.json & firestore.rules
const VAULT_CAPABILITY_PREFIX = 'jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_';
const SERVER_WRITE_SIG = 'd84e19a7c2b506f391847e2d5c6a3b0f4e9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b';
const MAX_CHUNK_CHARS = 650_000; // Strictly under 750,000 char rule cap & 1MB Firestore doc limit
const VAULT_ENC_PREFIX = 'enc1:';
const VAULT_AES_KEY = crypto
  .createHash('sha256')
  .update(
    process.env.JUKTORA_VAULT_SECRET ||
      'juktora-aes256gcm-zero-leak-vault-secret-fd0d2b23-v1'
  )
  .digest();

function encryptVaultString(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${VAULT_ENC_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('base64')}`;
}

function decryptVaultString(payload: string): string {
  if (!payload || !payload.startsWith(VAULT_ENC_PREFIX)) {
    return payload;
  }
  const rest = payload.slice(VAULT_ENC_PREFIX.length);
  const firstColon = rest.indexOf(':');
  const secondColon = firstColon !== -1 ? rest.indexOf(':', firstColon + 1) : -1;
  if (firstColon === -1 || secondColon === -1) {
    throw new Error('Malformed encrypted vault record');
  }
  const iv = Buffer.from(rest.slice(0, firstColon), 'hex');
  const authTag = Buffer.from(rest.slice(firstColon + 1, secondColon), 'hex');
  const cipherBuf = Buffer.from(rest.slice(secondColon + 1), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', VAULT_AES_KEY, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(cipherBuf), decipher.final()]);
  return decrypted.toString('utf8');
}

type VaultKind =
  | 'manifest'
  | 'user'
  | 'post'
  | 'story'
  | 'group'
  | 'page'
  | 'event'
  | 'conversation'
  | 'message'
  | 'notification'
  | 'media'
  | 'chunk';

export interface CloudPlatformStoreShape {
  users: Record<string, any>;
  posts: Record<string, any>;
  deletedPostIds: string[];
  stories: Record<string, any>;
  groups: Record<string, any>;
  pages: Record<string, any>;
  events: Record<string, any>;
  conversations: Record<string, any>;
  messages: Record<string, any[]>;
  notifications: Record<string, any>;
}

interface VaultManifest {
  userIds: string[];
  postIds: string[];
  deletedPostIds: string[];
  storyIds: string[];
  groupIds: string[];
  pageIds: string[];
  eventIds: string[];
  conversationIds: string[];
  messageConvIds: string[];
  notificationIds: string[];
  updatedAtMs: number;
}

interface UserLookupPointer {
  userId: string;
  updatedAtMs: number;
}

const knownRemoteDocIds = new Set<string>();
const lastSyncedHashes = new Map<string, string>();
const knownChunkCounts = new Map<string, number>();
const alreadyDeletedEntityKeys = new Set<string>();
let lastSyncedManifestStructureHash = '';

function makeSafeEntityKey(prefix: string, rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const exactSafe = cleaned === rawId && cleaned.length >= 1 && cleaned.length <= 54;
  if (exactSafe) {
    return `${prefix}_${cleaned}`;
  }
  const digest = crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 12);
  const head = cleaned.slice(0, 38) || 'id';
  return `${prefix}_${head}_${digest}`;
}

function makeVaultRecordId(entityKey: string, chunkIndex = 0): string {
  const suffix = chunkIndex === 0 ? entityKey : `${entityKey}_c${chunkIndex}`;
  return `${VAULT_CAPABILITY_PREFIX}${suffix}`;
}

function sha1Hex(text: string): string {
  return crypto.createHash('sha1').update(text).digest('hex');
}

function computeManifestStructureHash(m: VaultManifest | null | undefined): string {
  if (!m) return '';
  const norm = (arr?: string[]) => Array.from(new Set(arr || [])).sort();
  return sha1Hex(
    JSON.stringify({
      u: norm(m.userIds),
      p: norm(m.postIds),
      d: norm(m.deletedPostIds),
      st: norm(m.storyIds),
      g: norm(m.groupIds),
      pg: norm(m.pageIds),
      ev: norm(m.eventIds),
      cv: norm(m.conversationIds),
      ms: norm(m.messageConvIds),
      nt: norm(m.notificationIds),
    })
  );
}

function logServerFirestoreError(op: string, recordId: string, error: unknown) {
  if (isQuotaExhaustedError(error)) {
    tripServerWriteQuotaCooldown();
    return;
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
    console.error(
      JSON.stringify({
        error: msg,
        operationType: op,
        path: `${VAULT_COLLECTION}/${recordId}`,
        authInfo: { providerInfo: [] },
      })
    );
  }
}

async function getFreshServerSnap(recordId: string) {
  const dbInst = getVaultDb();
  const docRef = doc(dbInst, VAULT_COLLECTION, recordId);
  try {
    return await getDocFromServer(docRef);
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      return await getDoc(docRef);
    }
    return await getDoc(docRef);
  }
}

async function upsertSingleVaultChunk(params: {
  recordId: string;
  kind: VaultKind;
  entityId: string;
  chunkIndex: number;
  totalChunks: number;
  updatedAtMs: number;
  encodedBlock: string;
}): Promise<boolean> {
  if (isServerCloudWriteQuotaExhausted()) {
    return false;
  }
  const { recordId, kind, entityId, chunkIndex, totalChunks, updatedAtMs, encodedBlock } = params;

  const createPayload = {
    recordId,
    serverSig: SERVER_WRITE_SIG,
    kind,
    entityId,
    chunkIndex,
    totalChunks,
    updatedAtMs,
    encodedBlock,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const updatePayload = {
    chunkIndex,
    totalChunks,
    updatedAtMs,
    encodedBlock,
    updatedAt: serverTimestamp(),
  };

  try {
    let existsRemotely = knownRemoteDocIds.has(recordId);
    if (!existsRemotely) {
      const snap = await getFreshServerSnap(recordId);
      existsRemotely = snap.exists();
      if (existsRemotely) {
        knownRemoteDocIds.add(recordId);
      }
    }

    if (isServerCloudWriteQuotaExhausted()) {
      return false;
    }

    if (existsRemotely) {
      const ok = await runBoundedServerWrite(() =>
        updateDoc(doc(getVaultDb(), VAULT_COLLECTION, recordId), updatePayload)
      );
      return ok;
    } else {
      const created = await runBoundedServerWrite(() =>
        setDoc(doc(getVaultDb(), VAULT_COLLECTION, recordId), createPayload)
      );
      if (created) {
        knownRemoteDocIds.add(recordId);
        return true;
      }
      if (isServerCloudWriteQuotaExhausted()) {
        return false;
      }
      const updated = await runBoundedServerWrite(() =>
        updateDoc(doc(getVaultDb(), VAULT_COLLECTION, recordId), updatePayload)
      );
      if (updated) {
        knownRemoteDocIds.add(recordId);
      }
      return updated;
    }
  } catch (err) {
    logServerFirestoreError('write', recordId, err);
    return false;
  }
}

async function writeVaultEntityDetailed(
  kind: Exclude<VaultKind, 'chunk'>,
  prefix: string,
  rawId: string,
  value: unknown,
  updatedAtMs: number,
  force = false
): Promise<{ ok: boolean; wroteRemote: boolean }> {
  if (isServerCloudWriteQuotaExhausted()) {
    return { ok: false, wroteRemote: false };
  }
  const plainSerialized = JSON.stringify(value);
  const entityKey = makeSafeEntityKey(prefix, rawId);
  const digest = sha1Hex(plainSerialized);
  if (!force && lastSyncedHashes.get(entityKey) === digest) {
    return { ok: true, wroteRemote: false };
  }

  const encryptedSerialized = encryptVaultString(plainSerialized);
  const chunks: string[] = [];
  for (let offset = 0; offset < encryptedSerialized.length; offset += MAX_CHUNK_CHARS) {
    chunks.push(encryptedSerialized.slice(offset, offset + MAX_CHUNK_CHARS));
  }
  if (chunks.length === 0) chunks.push(encryptVaultString('{}'));
  if (chunks.length > 400) {
    return { ok: false, wroteRemote: false };
  }

  const totalChunks = chunks.length;
  const safeMs = Number.isFinite(updatedAtMs) && updatedAtMs > 0 ? Math.floor(updatedAtMs) : Date.now();

  if (totalChunks > 1) {
    const indices: number[] = [];
    for (let i = 1; i < totalChunks; i++) indices.push(i);
    for (let b = 0; b < indices.length; b += 6) {
      if (isServerCloudWriteQuotaExhausted()) return { ok: false, wroteRemote: false };
      const slice = indices.slice(b, b + 6);
      const results = await Promise.all(
        slice.map((idx) =>
          upsertSingleVaultChunk({
            recordId: makeVaultRecordId(entityKey, idx),
            kind: 'chunk',
            entityId: entityKey,
            chunkIndex: idx,
            totalChunks,
            updatedAtMs: safeMs,
            encodedBlock: chunks[idx],
          })
        )
      );
      if (results.some((r) => !r)) {
        return { ok: false, wroteRemote: false };
      }
    }
  }

  const rootRecordId = makeVaultRecordId(entityKey, 0);
  const rootOk = await upsertSingleVaultChunk({
    recordId: rootRecordId,
    kind,
    entityId: entityKey,
    chunkIndex: 0,
    totalChunks,
    updatedAtMs: safeMs,
    encodedBlock: chunks[0],
  });
  if (!rootOk) return { ok: false, wroteRemote: false };

  const prevTotal = knownChunkCounts.get(entityKey) || 1;
  if (prevTotal > totalChunks && !isServerCloudWriteQuotaExhausted()) {
    for (let i = totalChunks; i < prevTotal; i++) {
      const oldChunkId = makeVaultRecordId(entityKey, i);
      const delOk = await runBoundedServerWrite(() =>
        deleteDoc(doc(getVaultDb(), VAULT_COLLECTION, oldChunkId))
      );
      if (delOk) {
        knownRemoteDocIds.delete(oldChunkId);
      }
    }
  }

  alreadyDeletedEntityKeys.delete(entityKey);
  knownChunkCounts.set(entityKey, totalChunks);
  lastSyncedHashes.set(entityKey, digest);
  return { ok: true, wroteRemote: true };
}

async function writeVaultEntity(
  kind: Exclude<VaultKind, 'chunk'>,
  prefix: string,
  rawId: string,
  value: unknown,
  updatedAtMs: number,
  force = false
): Promise<boolean> {
  const res = await writeVaultEntityDetailed(kind, prefix, rawId, value, updatedAtMs, force);
  return res.ok;
}

async function readVaultEntity<T = any>(prefix: string, rawId: string): Promise<T | null> {
  const entityKey = makeSafeEntityKey(prefix, rawId);
  const rootRecordId = makeVaultRecordId(entityKey, 0);
  try {
    const rootSnap = await getFreshServerSnap(rootRecordId);
    if (!rootSnap.exists()) {
      if (prefix === 'p') {
        alreadyDeletedEntityKeys.add(entityKey);
      }
      return null;
    }
    knownRemoteDocIds.add(rootRecordId);
    const rootData = rootSnap.data();
    const totalChunks = Number(rootData.totalChunks) || 1;
    const parts: string[] = [String(rootData.encodedBlock || '')];

    if (totalChunks > 1) {
      const chunkPromises: Promise<string | null>[] = [];
      for (let i = 1; i < totalChunks; i++) {
        const cid = makeVaultRecordId(entityKey, i);
        chunkPromises.push(
          getFreshServerSnap(cid).then((s) => {
            if (!s.exists()) return null;
            knownRemoteDocIds.add(cid);
            return String(s.data().encodedBlock || '');
          })
        );
      }
      const rest = await Promise.all(chunkPromises);
      for (const part of rest) {
        if (part === null) return null;
        parts.push(part);
      }
    }

    const joined = parts.join('');
    const plainJson = decryptVaultString(joined);
    knownChunkCounts.set(entityKey, totalChunks);
    lastSyncedHashes.set(entityKey, sha1Hex(plainJson));
    return JSON.parse(plainJson) as T;
  } catch (err) {
    logServerFirestoreError('get', rootRecordId, err);
    return null;
  }
}

async function deleteVaultEntity(prefix: string, rawId: string): Promise<boolean> {
  if (isServerCloudWriteQuotaExhausted()) return false;
  const entityKey = makeSafeEntityKey(prefix, rawId);
  if (alreadyDeletedEntityKeys.has(entityKey)) {
    return false;
  }

  let total = knownChunkCounts.get(entityKey) || 0;
  if (total <= 0) {
    try {
      const rootSnap = await getDoc(
        doc(getVaultDb(), VAULT_COLLECTION, makeVaultRecordId(entityKey, 0))
      );
      if (!rootSnap.exists()) {
        // Document is already absent in Cloud Firestore — do NOT waste a deleteDoc write unit!
        alreadyDeletedEntityKeys.add(entityKey);
        return false;
      }
      total = Number(rootSnap.data().totalChunks) || 1;
    } catch {
      return false;
    }
  }

  let deletedAny = false;
  for (let i = total - 1; i >= 0; i--) {
    if (isServerCloudWriteQuotaExhausted()) break;
    const rid = makeVaultRecordId(entityKey, i);
    const ok = await runBoundedServerWrite(() =>
      deleteDoc(doc(getVaultDb(), VAULT_COLLECTION, rid))
    );
    if (ok) {
      knownRemoteDocIds.delete(rid);
      deletedAny = true;
    }
  }
  if (deletedAny) {
    alreadyDeletedEntityKeys.add(entityKey);
  }
  knownChunkCounts.delete(entityKey);
  lastSyncedHashes.delete(entityKey);
  return deletedAny;
}

const MANIFEST_RAW_ID = 'v1';

async function readCloudManifest(): Promise<VaultManifest | null> {
  const m = await readVaultEntity<VaultManifest>('manifest', MANIFEST_RAW_ID);
  if (m) {
    lastSyncedManifestStructureHash = computeManifestStructureHash(m);
  }
  return m;
}

function buildManifestFromStore(
  store: CloudPlatformStoreShape,
  remoteManifest?: VaultManifest | null,
  excludeNotificationIds?: Set<string>
): VaultManifest {
  const mergedUserIds = new Set<string>([
    ...(remoteManifest?.userIds || []),
    ...Object.keys(store.users),
  ]);
  const mergedDeletedPosts = new Set<string>([
    ...(remoteManifest?.deletedPostIds || []),
    ...store.deletedPostIds,
  ]);
  const mergedPostIds = new Set<string>(
    [...(remoteManifest?.postIds || []), ...Object.keys(store.posts)].filter(
      (id) => id && !mergedDeletedPosts.has(id)
    )
  );
  const unionIds = (remoteList: string[] | undefined, localMap: Record<string, any>) =>
    Array.from(new Set<string>([...(remoteList || []), ...Object.keys(localMap)]));

  const notificationIds = unionIds(remoteManifest?.notificationIds, store.notifications).filter(
    (id) => !excludeNotificationIds || !excludeNotificationIds.has(id)
  );

  return {
    userIds: Array.from(mergedUserIds),
    postIds: Array.from(mergedPostIds),
    deletedPostIds: Array.from(mergedDeletedPosts).slice(-10000),
    storyIds: unionIds(remoteManifest?.storyIds, store.stories),
    groupIds: unionIds(remoteManifest?.groupIds, store.groups),
    pageIds: unionIds(remoteManifest?.pageIds, store.pages),
    eventIds: unionIds(remoteManifest?.eventIds, store.events),
    conversationIds: unionIds(remoteManifest?.conversationIds, store.conversations),
    messageConvIds: unionIds(remoteManifest?.messageConvIds, store.messages),
    notificationIds,
    updatedAtMs: Date.now(),
  };
}

async function writeCloudManifestIfNeeded(
  nextManifest: VaultManifest,
  entityWritesOccurred: boolean
): Promise<void> {
  if (isServerCloudWriteQuotaExhausted()) return;
  const nextStructHash = computeManifestStructureHash(nextManifest);
  if (!entityWritesOccurred && nextStructHash === lastSyncedManifestStructureHash) {
    return;
  }
  const res = await writeVaultEntityDetailed(
    'manifest',
    'manifest',
    MANIFEST_RAW_ID,
    nextManifest,
    nextManifest.updatedAtMs,
    true
  );
  if (res.ok) {
    lastSyncedManifestStructureHash = nextStructHash;
  }
}

async function runBatched<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.all(slice.map(fn));
  }
}

export function normalizeLookupKey(type: 'email' | 'phone' | 'username', value: string): string {
  const clean = value.trim().toLowerCase();
  if (!clean) return '';
  const hash = crypto.createHash('sha256').update(`${type}:${clean}`).digest('hex').slice(0, 28);
  return `${type}_${hash}`;
}

async function writeUserLookupIndexes(user: any): Promise<boolean> {
  if (!user || !user.id || isServerCloudWriteQuotaExhausted()) return false;
  // Use deterministic pointer payload without volatile timestamp so unchanged lookup keys cost 0 writes
  const ptr: UserLookupPointer = {
    userId: user.id,
    updatedAtMs: 1,
  };
  const ops: Promise<{ ok: boolean; wroteRemote: boolean }>[] = [];
  if (typeof user.email === 'string' && user.email.trim()) {
    const key = normalizeLookupKey('email', user.email);
    if (key) ops.push(writeVaultEntityDetailed('user', 'idx', key, ptr, Number(user.updatedAtMs) || Date.now()));
  }
  if (typeof user.phone === 'string' && user.phone.trim()) {
    const key = normalizeLookupKey('phone', user.phone);
    if (key) ops.push(writeVaultEntityDetailed('user', 'idx', key, ptr, Number(user.updatedAtMs) || Date.now()));
  }
  if (typeof user.username === 'string' && user.username.trim()) {
    const key = normalizeLookupKey('username', user.username.replace(/^@+/, ''));
    if (key) ops.push(writeVaultEntityDetailed('user', 'idx', key, ptr, Number(user.updatedAtMs) || Date.now()));
  }
  const results = await Promise.all(ops);
  return results.some((r) => r.wroteRemote);
}

export async function releaseUserLookupIndex(
  type: 'email' | 'phone' | 'username',
  oldValue: string
): Promise<void> {
  if (!oldValue || !oldValue.trim() || isServerCloudWriteQuotaExhausted()) return;
  const normalized = type === 'username' ? oldValue.replace(/^@+/, '') : oldValue;
  const key = normalizeLookupKey(type, normalized);
  if (!key) return;
  const now = Date.now();
  await writeVaultEntity('user', 'idx', key, { userId: '', updatedAtMs: now }, now);
}

export async function findCloudUserByLookupKey(
  type: 'email' | 'phone' | 'username',
  normalizedValue: string
): Promise<any | null> {
  const key = normalizeLookupKey(type, normalizedValue);
  if (!key) return null;
  const ptr = await readVaultEntity<UserLookupPointer>('idx', key);
  if (!ptr || !ptr.userId) return null;
  return readVaultEntity<any>('u', ptr.userId);
}

export async function readCloudUserById(userId: string): Promise<any | null> {
  if (!userId) return null;
  return readVaultEntity<any>('u', userId);
}

export async function saveUserToCloudImmediate(
  user: any,
  store: CloudPlatformStoreShape
): Promise<boolean> {
  if (!user || !user.id || isServerCloudWriteQuotaExhausted()) return false;
  const updatedAtMs = Number(user.updatedAtMs) || Date.now();
  const userRes = await writeVaultEntityDetailed('user', 'u', user.id, user, updatedAtMs);
  const idxWrote = await writeUserLookupIndexes(user);
  if (userRes.wroteRemote || idxWrote) {
    const remoteManifest = await readCloudManifest();
    const nextManifest = buildManifestFromStore(store, remoteManifest);
    await writeCloudManifestIfNeeded(nextManifest, userRes.wroteRemote);
  }
  return userRes.ok;
}

interface CloudMediaBlobPayload {
  mediaId: string;
  mimeType: string;
  size: number;
  base64: string;
  createdAtMs: number;
}

export async function saveMediaBinaryToCloud(
  mediaId: string,
  mimeType: string,
  buffer: Buffer
): Promise<boolean> {
  if (!mediaId || !buffer || buffer.length === 0 || isServerCloudWriteQuotaExhausted()) {
    return false;
  }
  const entityKey = makeSafeEntityKey('med', mediaId);
  if (lastSyncedHashes.has(entityKey)) {
    return true;
  }
  const payload: CloudMediaBlobPayload = {
    mediaId,
    mimeType: mimeType || 'video/mp4',
    size: buffer.length,
    base64: buffer.toString('base64'),
    createdAtMs: Date.now(),
  };
  return writeVaultEntity('media', 'med', mediaId, payload, payload.createdAtMs);
}

export async function readMediaBinaryFromCloud(
  mediaId: string
): Promise<{ mimeType: string; buffer: Buffer } | null> {
  if (!mediaId) return null;
  const payload = await readVaultEntity<CloudMediaBlobPayload>('med', mediaId);
  if (!payload || typeof payload.base64 !== 'string' || !payload.base64) return null;
  try {
    const buffer = Buffer.from(payload.base64, 'base64');
    return {
      mimeType: payload.mimeType || 'video/mp4',
      buffer,
    };
  } catch {
    return null;
  }
}

export async function deleteMediaBinaryFromCloud(mediaId: string): Promise<void> {
  if (!mediaId || isServerCloudWriteQuotaExhausted()) return;
  await deleteVaultEntity('med', mediaId);
}

export async function savePostToCloudImmediate(
  post: any,
  store: CloudPlatformStoreShape
): Promise<boolean> {
  if (!post || !post.id || isServerCloudWriteQuotaExhausted()) return false;
  const updatedAtMs = Number(post.updatedAtMs) || Date.now();
  const postRes = await writeVaultEntityDetailed('post', 'p', post.id, post, updatedAtMs);
  if (postRes.wroteRemote) {
    const remoteManifest = await readCloudManifest();
    const nextManifest = buildManifestFromStore(store, remoteManifest);
    await writeCloudManifestIfNeeded(nextManifest, true);
  }
  return postRes.ok;
}

export async function saveFriendMutationToCloudImmediate(params: {
  users: any[];
  notification?: any | null;
  deletedNotificationIds?: string[];
  store: CloudPlatformStoreShape;
}): Promise<void> {
  if (isServerCloudWriteQuotaExhausted()) return;
  const { users, notification, deletedNotificationIds = [], store } = params;
  const now = Date.now();
  let anyWrote = false;

  await Promise.all(
    users
      .filter((u) => u && u.id)
      .map(async (u) => {
        const ts = Number(u.updatedAtMs) || now;
        const r = await writeVaultEntityDetailed('user', 'u', u.id, u, ts);
        if (r.wroteRemote) anyWrote = true;
        const idxW = await writeUserLookupIndexes(u);
        if (idxW) anyWrote = true;
      })
  );
  if (deletedNotificationIds.length > 0) {
    const delResults = await Promise.all(
      deletedNotificationIds.map((nid) => deleteVaultEntity('nt', nid))
    );
    if (delResults.some(Boolean)) anyWrote = true;
  }
  if (notification && notification.id) {
    const ntRes = await writeVaultEntityDetailed(
      'notification',
      'nt',
      notification.id,
      notification,
      Number(notification.updatedAtMs) || now
    );
    if (ntRes.wroteRemote) anyWrote = true;
  }
  if (anyWrote) {
    const remoteManifest = await readCloudManifest();
    const nextManifest = buildManifestFromStore(
      store,
      remoteManifest,
      deletedNotificationIds.length > 0 ? new Set(deletedNotificationIds) : undefined
    );
    await writeCloudManifestIfNeeded(nextManifest, true);
  }
}

export async function saveConversationAndMessagesToCloudImmediate(params: {
  conversation: any;
  messages: any[];
  notification?: any | null;
  store: CloudPlatformStoreShape;
}): Promise<void> {
  if (isServerCloudWriteQuotaExhausted()) return;
  const { conversation, messages, notification, store } = params;
  if (!conversation || !conversation.id) return;
  const now = Date.now();
  const [cvRes, msRes, ntRes] = await Promise.all([
    writeVaultEntityDetailed(
      'conversation',
      'cv',
      conversation.id,
      conversation,
      Number(conversation.updatedAtMs) || now
    ),
    writeVaultEntityDetailed(
      'message',
      'ms',
      conversation.id,
      Array.isArray(messages) ? messages : [],
      now
    ),
    notification && notification.id
      ? writeVaultEntityDetailed(
          'notification',
          'nt',
          notification.id,
          notification,
          Number(notification.updatedAtMs) || now
        )
      : Promise.resolve({ ok: true, wroteRemote: false }),
  ]);

  if (cvRes.wroteRemote || msRes.wroteRemote || ntRes.wroteRemote) {
    const remoteManifest = await readCloudManifest();
    const nextManifest = buildManifestFromStore(store, remoteManifest);
    await writeCloudManifestIfNeeded(nextManifest, true);
  }
}

let lastCloudCheckMs = 0;
let lastSeenManifestUpdatedAt = 0;
let inFlightDeltaRefresh: Promise<boolean> | null = null;

export async function refreshUsersFromCloud(
  store: CloudPlatformStoreShape,
  sanitizeUser: (raw: any) => any | null
): Promise<boolean> {
  const remoteManifest = await readCloudManifest();
  if (!remoteManifest || !Array.isArray(remoteManifest.userIds)) return false;

  let mutated = false;
  await runBatched(remoteManifest.userIds, 12, async (uid) => {
    const cloudUser = await readVaultEntity<any>('u', uid);
    if (!cloudUser) return;
    const clean = sanitizeUser(cloudUser);
    if (!clean) return;
    const existing = store.users[clean.id];
    const cloudTs = Number(clean.updatedAtMs) || 0;
    const localTs = Number(existing?.updatedAtMs) || 0;
    if (
      !existing ||
      cloudTs > localTs ||
      (!existing.password && clean.password) ||
      (!existing.email && clean.email) ||
      (!existing.phone && clean.phone)
    ) {
      store.users[clean.id] = {
        ...existing,
        ...clean,
        email: clean.email || existing?.email,
        phone: clean.phone || existing?.phone,
        password: clean.password || existing?.password,
      };
      mutated = true;
    }
  });
  return mutated;
}

export async function refreshPlatformDeltaFromCloud(
  store: CloudPlatformStoreShape,
  sanitizeUser: (raw: any) => any | null,
  force = false
): Promise<boolean> {
  const now = Date.now();
  if (!force && now - lastCloudCheckMs < 1500) {
    return false;
  }
  if (inFlightDeltaRefresh) {
    return inFlightDeltaRefresh;
  }

  inFlightDeltaRefresh = (async () => {
    lastCloudCheckMs = Date.now();
    try {
      const remoteManifest = await readCloudManifest();
      if (!remoteManifest) return false;

      const manifestChanged =
        force ||
        !lastSeenManifestUpdatedAt ||
        Number(remoteManifest.updatedAtMs || 0) !== lastSeenManifestUpdatedAt;

      const missingUserIds = (remoteManifest.userIds || []).filter((uid) => !store.users[uid]);
      const deletedSet = new Set([
        ...(store.deletedPostIds || []),
        ...(remoteManifest.deletedPostIds || []),
      ]);
      const missingPostIds = (remoteManifest.postIds || []).filter(
        (pid) => !deletedSet.has(pid) && !store.posts[pid]
      );

      if (!manifestChanged && missingUserIds.length === 0 && missingPostIds.length === 0) {
        return false;
      }

      lastSeenManifestUpdatedAt = Number(remoteManifest.updatedAtMs || Date.now());
      let mutated = false;

      if (Array.isArray(remoteManifest.deletedPostIds) && remoteManifest.deletedPostIds.length > 0) {
        for (const pid of remoteManifest.deletedPostIds) {
          alreadyDeletedEntityKeys.add(makeSafeEntityKey('p', pid));
          if (store.posts[pid]) {
            delete store.posts[pid];
            mutated = true;
          }
        }
        store.deletedPostIds = Array.from(deletedSet);
      }

      const userIdsToRead = manifestChanged ? remoteManifest.userIds || [] : missingUserIds;
      await runBatched(userIdsToRead, 12, async (uid) => {
        const cloudUser = await readVaultEntity<any>('u', uid);
        if (!cloudUser) return;
        const clean = sanitizeUser(cloudUser);
        if (!clean) return;
        const existing = store.users[clean.id];
        const cloudTs = Number(clean.updatedAtMs) || 0;
        const localTs = Number(existing?.updatedAtMs) || 0;
        if (
          !existing ||
          cloudTs > localTs ||
          (!existing.password && clean.password) ||
          (!existing.email && clean.email) ||
          (!existing.phone && clean.phone)
        ) {
          store.users[clean.id] = {
            ...existing,
            ...clean,
            email: clean.email || existing?.email,
            phone: clean.phone || existing?.phone,
            password: clean.password || existing?.password,
          };
          mutated = true;
        }
      });

      const postIdsToRead = manifestChanged
        ? (remoteManifest.postIds || []).filter((id) => !deletedSet.has(id))
        : missingPostIds;
      await runBatched(postIdsToRead, 10, async (pid) => {
        const cloudPost = await readVaultEntity<any>('p', pid);
        if (!cloudPost || !cloudPost.id) return;
        const local = store.posts[pid];
        if (!local || (Number(cloudPost.updatedAtMs) || 0) > (Number(local.updatedAtMs) || 0)) {
          store.posts[pid] = cloudPost;
          mutated = true;
        }
      });

      if (manifestChanged) {
        const collectionSpecs: Array<{
          ids: string[];
          prefix: string;
          target: Record<string, any>;
        }> = [
          { ids: remoteManifest.storyIds || [], prefix: 'st', target: store.stories },
          { ids: remoteManifest.groupIds || [], prefix: 'g', target: store.groups },
          { ids: remoteManifest.pageIds || [], prefix: 'pg', target: store.pages },
          { ids: remoteManifest.eventIds || [], prefix: 'ev', target: store.events },
          { ids: remoteManifest.conversationIds || [], prefix: 'cv', target: store.conversations },
          { ids: remoteManifest.notificationIds || [], prefix: 'nt', target: store.notifications },
        ];

        for (const spec of collectionSpecs) {
          await runBatched(spec.ids, 12, async (id) => {
            const local = spec.target[id];
            const item = await readVaultEntity<any>(spec.prefix, id);
            if (!item || !item.id) return;
            if (!local || (Number(item.updatedAtMs) || 0) > (Number(local.updatedAtMs) || 0)) {
              spec.target[id] = item;
              mutated = true;
            }
          });
        }

        await runBatched(remoteManifest.messageConvIds || [], 12, async (convId) => {
          const cloudMsgs = await readVaultEntity<any[]>('ms', convId);
          if (!Array.isArray(cloudMsgs)) return;
          const localMsgs = Array.isArray(store.messages[convId]) ? store.messages[convId] : [];
          const merged = new Map<string, any>();
          for (const m of localMsgs) {
            if (m && m.id) merged.set(m.id, m);
          }
          let convChanged = cloudMsgs.length !== localMsgs.length;
          for (const m of cloudMsgs) {
            if (!m || !m.id) continue;
            const prev = merged.get(m.id);
            if (!prev) {
              merged.set(m.id, m);
              convChanged = true;
            } else {
              const cloudTs = Number(m.updatedAtMs) || 0;
              const localTs = Number(prev.updatedAtMs) || 0;
              if (cloudTs > localTs) {
                const nextMsg = { ...prev, ...m };
                if (prev.mediaUrl && !nextMsg.mediaUrl) nextMsg.mediaUrl = prev.mediaUrl;
                if (prev.zipAttachment && !nextMsg.zipAttachment) nextMsg.zipAttachment = prev.zipAttachment;
                merged.set(m.id, nextMsg);
                convChanged = true;
              }
            }
          }
          if (convChanged) {
            store.messages[convId] = Array.from(merged.values()).sort(
              (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
            );
            mutated = true;
          }
        });
      }

      return mutated;
    } catch {
      return false;
    } finally {
      inFlightDeltaRefresh = null;
    }
  })();

  return inFlightDeltaRefresh;
}

export async function hydratePlatformStoreFromCloud(
  store: CloudPlatformStoreShape,
  sanitizeUser: (raw: any) => any | null
): Promise<{ hydratedUsers: number; totalUsers: number }> {
  const remoteManifest = await readCloudManifest();
  let hydratedUsers = 0;

  if (remoteManifest) {
    if (Array.isArray(remoteManifest.deletedPostIds)) {
      for (const pid of remoteManifest.deletedPostIds) {
        alreadyDeletedEntityKeys.add(makeSafeEntityKey('p', pid));
      }
      const delSet = new Set([...store.deletedPostIds, ...remoteManifest.deletedPostIds]);
      store.deletedPostIds = Array.from(delSet);
      for (const pid of store.deletedPostIds) {
        delete store.posts[pid];
      }
    }
    const deletedSet = new Set(store.deletedPostIds);

    await runBatched(remoteManifest.userIds || [], 12, async (uid) => {
      const cloudUser = await readVaultEntity<any>('u', uid);
      if (!cloudUser) return;
      const clean = sanitizeUser(cloudUser);
      if (!clean) return;
      hydratedUsers += 1;
      const local = store.users[clean.id];
      const cloudTs = Number(clean.updatedAtMs) || 0;
      const localTs = Number(local?.updatedAtMs) || 0;
      if (!local || cloudTs >= localTs) {
        store.users[clean.id] = {
          ...local,
          ...clean,
          password: clean.password || local?.password,
        };
      } else if (!local.password && clean.password) {
        local.password = clean.password;
      }
    });

    await runBatched(
      (remoteManifest.postIds || []).filter((id) => !deletedSet.has(id)),
      10,
      async (pid) => {
        const cloudPost = await readVaultEntity<any>('p', pid);
        if (!cloudPost || !cloudPost.id) return;
        const local = store.posts[pid];
        if (!local || (Number(cloudPost.updatedAtMs) || 0) >= (Number(local.updatedAtMs) || 0)) {
          if (local?.mediaUrl && (!cloudPost.mediaUrl || !String(cloudPost.mediaUrl).trim())) {
            cloudPost.mediaUrl = local.mediaUrl;
          }
          if (local?.zipAttachment && !cloudPost.zipAttachment) {
            cloudPost.zipAttachment = local.zipAttachment;
          }
          if (cloudPost.mediaType === 'video' && (!cloudPost.mediaUrl || !String(cloudPost.mediaUrl).trim())) {
            return;
          }
          store.posts[pid] = cloudPost;
        }
      }
    );

    const collectionSpecs: Array<{
      ids: string[];
      prefix: string;
      target: Record<string, any>;
    }> = [
      { ids: remoteManifest.storyIds || [], prefix: 'st', target: store.stories },
      { ids: remoteManifest.groupIds || [], prefix: 'g', target: store.groups },
      { ids: remoteManifest.pageIds || [], prefix: 'pg', target: store.pages },
      { ids: remoteManifest.eventIds || [], prefix: 'ev', target: store.events },
      { ids: remoteManifest.conversationIds || [], prefix: 'cv', target: store.conversations },
      { ids: remoteManifest.notificationIds || [], prefix: 'nt', target: store.notifications },
    ];

    for (const spec of collectionSpecs) {
      await runBatched(spec.ids, 12, async (id) => {
        const item = await readVaultEntity<any>(spec.prefix, id);
        if (!item || !item.id) return;
        const local = spec.target[id];
        if (!local || (Number(item.updatedAtMs) || 0) >= (Number(local.updatedAtMs) || 0)) {
          spec.target[id] = item;
        }
      });
    }

    await runBatched(remoteManifest.messageConvIds || [], 12, async (convId) => {
      const cloudMsgs = await readVaultEntity<any[]>('ms', convId);
      if (!Array.isArray(cloudMsgs)) return;
      const localMsgs = Array.isArray(store.messages[convId]) ? store.messages[convId] : [];
      const merged = new Map<string, any>();
      for (const m of localMsgs) if (m && m.id) merged.set(m.id, m);
      for (const m of cloudMsgs) {
        if (!m || !m.id) continue;
        const prev = merged.get(m.id);
        if (!prev) {
          merged.set(m.id, m);
        } else {
          const cloudTs = Number(m.updatedAtMs) || 0;
          const localTs = Number(prev.updatedAtMs) || 0;
          const nextMsg = cloudTs >= localTs ? { ...prev, ...m } : { ...m, ...prev };
          if (prev.mediaUrl && !nextMsg.mediaUrl) nextMsg.mediaUrl = prev.mediaUrl;
          if (prev.zipAttachment && !nextMsg.zipAttachment) nextMsg.zipAttachment = prev.zipAttachment;
          merged.set(m.id, nextMsg);
        }
      }
      store.messages[convId] = Array.from(merged.values()).sort(
        (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      );
    });
  }

  if (!isServerCloudWriteQuotaExhausted()) {
    await syncFullPlatformStoreToCloud(store, remoteManifest);
  }

  return {
    hydratedUsers,
    totalUsers: Object.keys(store.users).length,
  };
}

let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;
let cloudSyncInFlight = false;
let cloudSyncQueuedStore: CloudPlatformStoreShape | null = null;

export async function syncFullPlatformStoreToCloud(
  store: CloudPlatformStoreShape,
  preloadedManifest?: VaultManifest | null
): Promise<void> {
  if (isServerCloudWriteQuotaExhausted()) {
    return;
  }
  if (cloudSyncInFlight) {
    cloudSyncQueuedStore = store;
    return;
  }
  cloudSyncInFlight = true;
  try {
    const remoteManifest =
      preloadedManifest !== undefined ? preloadedManifest : await readCloudManifest();
    if (isServerCloudWriteQuotaExhausted()) return;

    let remoteWritesCount = 0;

    // 1. Persist changed users + lookup indexes
    await runBatched(Object.values(store.users), 6, async (u: any) => {
      if (!u || !u.id || isServerCloudWriteQuotaExhausted()) return;
      const res = await writeVaultEntityDetailed('user', 'u', u.id, u, Number(u.updatedAtMs) || Date.now());
      if (res.wroteRemote) remoteWritesCount += 1;
      const idxWrote = await writeUserLookupIndexes(u);
      if (idxWrote) remoteWritesCount += 1;
    });

    // 2. Delete ONLY posts that have not yet been deleted in Cloud Firestore
    const remoteManifestPostSet = new Set(remoteManifest?.postIds || []);
    for (const delId of store.deletedPostIds) {
      if (isServerCloudWriteQuotaExhausted()) break;
      const entityKey = makeSafeEntityKey('p', delId);
      if (alreadyDeletedEntityKeys.has(entityKey)) continue;
      if (!remoteManifestPostSet.has(delId) && !knownRemoteDocIds.has(makeVaultRecordId(entityKey, 0))) {
        alreadyDeletedEntityKeys.add(entityKey);
        continue;
      }
      const deleted = await deleteVaultEntity('p', delId);
      if (deleted) remoteWritesCount += 1;
    }

    // 3. Persist changed posts, stories, groups, pages, events, conversations, notifications, messages
    const syncCollection = async (
      kind: Exclude<VaultKind, 'chunk'>,
      prefix: string,
      items: any[]
    ) => {
      await runBatched(items, 6, async (item: any) => {
        if (!item || !item.id || isServerCloudWriteQuotaExhausted()) return;
        const r = await writeVaultEntityDetailed(
          kind,
          prefix,
          item.id,
          item,
          Number(item.updatedAtMs) || Date.now()
        );
        if (r.wroteRemote) remoteWritesCount += 1;
      });
    };

    await syncCollection('post', 'p', Object.values(store.posts));
    await syncCollection('story', 'st', Object.values(store.stories));
    await syncCollection('group', 'g', Object.values(store.groups));
    await syncCollection('page', 'pg', Object.values(store.pages));
    await syncCollection('event', 'ev', Object.values(store.events));
    await syncCollection('conversation', 'cv', Object.values(store.conversations));
    await syncCollection('notification', 'nt', Object.values(store.notifications));

    await runBatched(Object.entries(store.messages), 6, async ([convId, msgs]) => {
      if (!convId || !Array.isArray(msgs) || isServerCloudWriteQuotaExhausted()) return;
      const r = await writeVaultEntityDetailed('message', 'ms', convId, msgs, Date.now());
      if (r.wroteRemote) remoteWritesCount += 1;
    });

    // 4. Only update Cloud Manifest if at least one entity changed or manifest ID sets changed
    if (!isServerCloudWriteQuotaExhausted()) {
      const nextManifest = buildManifestFromStore(store, remoteManifest);
      await writeCloudManifestIfNeeded(nextManifest, remoteWritesCount > 0);
    }
  } catch {
    // Protected by bounded write + disk store
  } finally {
    cloudSyncInFlight = false;
    if (cloudSyncQueuedStore && !isServerCloudWriteQuotaExhausted()) {
      const pending = cloudSyncQueuedStore;
      cloudSyncQueuedStore = null;
      void syncFullPlatformStoreToCloud(pending);
    } else {
      cloudSyncQueuedStore = null;
    }
  }
}

export function scheduleCloudPlatformSync(store: CloudPlatformStoreShape, delayMs = 4000) {
  if (isServerCloudWriteQuotaExhausted()) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    void syncFullPlatformStoreToCloud(store);
  }, delayMs);
}
