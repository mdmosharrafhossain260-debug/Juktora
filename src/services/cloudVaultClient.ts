import {
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  getActiveFirestoreDb,
  handleFirestoreError,
  isFirestoreQuotaError,
  isFirestoreWriteQuotaExhausted,
  OperationType,
  purgeBrowserStuckWriteQueue,
  registerPendingBrowserWriteAborter,
  syncBrowserWriteQuotaCooldown,
  tripBrowserFirestoreWriteQuota,
} from '../firebase';

export { syncBrowserWriteQuotaCooldown };
import type {
  Conversation,
  EventItem,
  Group,
  Message,
  NotificationItem,
  Page,
  Post,
  Story,
  User,
} from '../types';

const VAULT_COLLECTION = 'vaultRecords';
// Synchronized with firebase-blueprint.json, firestore.rules & server/firestoreStore.ts
const VAULT_CAPABILITY_PREFIX = 'jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_';
const SERVER_WRITE_SIG = 'd84e19a7c2b506f391847e2d5c6a3b0f4e9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b';
const MAX_CHUNK_CHARS = 650_000;
const VAULT_ENC_PREFIX = 'enc1:';
const VAULT_SECRET_TEXT = 'juktora-aes256gcm-zero-leak-vault-secret-fd0d2b23-v1';
const MANIFEST_RAW_ID = 'v1';
const PBKDF2_PREFIX = 'pbkdf2v1$';
const PBKDF2_ITERATIONS = 100_000;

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

export interface VaultManifest {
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

const LEGACY_DEMO_USER_IDS = new Set([
  'user_admin_1',
  'user_1',
  'user_2',
  'user_3',
  'user_4',
  'user_5',
  'user_6',
]);

const knownRemoteDocIds = new Set<string>();
const knownChunkCounts = new Map<string, number>();
const lastSyncedDigests = new Map<string, string>();
let cachedAesKeyPromise: Promise<CryptoKey> | null = null;

export function isBrowserCloudWriteQuotaExhausted(): boolean {
  return isFirestoreWriteQuotaExhausted();
}

function checkAndTripBrowserWriteQuota(err: unknown): boolean {
  if (isFirestoreQuotaError(err)) {
    tripBrowserFirestoreWriteQuota();
    return true;
  }
  return false;
}

async function runBoundedBrowserWrite(op: () => Promise<void>, timeoutMs = 3500): Promise<boolean> {
  if (isBrowserCloudWriteQuotaExhausted()) {
    return false;
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unregisterAborter: (() => void) | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (unregisterAborter) unregisterAborter();
      resolve(ok);
    };

    unregisterAborter = registerPendingBrowserWriteAborter(() => finish(false));

    timer = setTimeout(() => {
      purgeBrowserStuckWriteQueue();
      finish(false);
    }, timeoutMs);

    op()
      .then(() => finish(true))
      .catch((err) => {
        checkAndTripBrowserWriteQuota(err);
        finish(false);
      });
  });
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(hashBuf));
}

async function getVaultAesKey(): Promise<CryptoKey> {
  if (!cachedAesKeyPromise) {
    cachedAesKeyPromise = (async () => {
      const secretBytes = new TextEncoder().encode(VAULT_SECRET_TEXT);
      const keyMaterial = await crypto.subtle.digest('SHA-256', secretBytes);
      return crypto.subtle.importKey(
        'raw',
        keyMaterial,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );
    })();
  }
  return cachedAesKeyPromise;
}

export async function encryptVaultStringBrowser(plainText: string): Promise<string> {
  const key = await getVaultAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = new TextEncoder().encode(plainText);
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  const encryptedBytes = new Uint8Array(encryptedBuf);
  // WebCrypto appends 16-byte GCM auth tag at the end of ciphertext
  const cipherBytes = encryptedBytes.subarray(0, encryptedBytes.length - 16);
  const tagBytes = encryptedBytes.subarray(encryptedBytes.length - 16);
  return `${VAULT_ENC_PREFIX}${bytesToHex(iv)}:${bytesToHex(tagBytes)}:${bytesToBase64(cipherBytes)}`;
}

export async function decryptVaultStringBrowser(payload: string): Promise<string> {
  if (!payload || !payload.startsWith(VAULT_ENC_PREFIX)) {
    return payload;
  }
  const rest = payload.slice(VAULT_ENC_PREFIX.length);
  const firstColon = rest.indexOf(':');
  const secondColon = firstColon !== -1 ? rest.indexOf(':', firstColon + 1) : -1;
  if (firstColon === -1 || secondColon === -1) {
    throw new Error('Malformed encrypted vault record');
  }
  const iv = hexToBytes(rest.slice(0, firstColon));
  const authTag = hexToBytes(rest.slice(firstColon + 1, secondColon));
  const cipherBytes = base64ToBytes(rest.slice(secondColon + 1));

  const combined = new Uint8Array(cipherBytes.length + authTag.length);
  combined.set(cipherBytes, 0);
  combined.set(authTag, cipherBytes.length);

  const key = await getVaultAesKey();
  const decryptedBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    combined as BufferSource
  );
  return new TextDecoder().decode(decryptedBuf);
}

export function isPasswordHashed(val?: string): boolean {
  return (
    typeof val === 'string' &&
    (val.startsWith('scrypt1$') || val.startsWith(PBKDF2_PREFIX))
  );
}

export async function hashPasswordPbkdf2Browser(rawPass: string): Promise<string> {
  const clean = String(rawPass || '').trim();
  if (!clean) return '';
  if (isPasswordHashed(clean)) return clean;
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(clean),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return `${PBKDF2_PREFIX}${saltHex}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

export async function verifyPasswordBrowser(
  inputPass: string,
  storedPass?: string
): Promise<boolean> {
  if (!storedPass) return true;
  const cleanInput = String(inputPass || '').trim();
  if (!cleanInput) return false;

  if (storedPass.startsWith(PBKDF2_PREFIX)) {
    const body = storedPass.slice(PBKDF2_PREFIX.length);
    const sep = body.indexOf('$');
    if (sep === -1) return false;
    const saltHex = body.slice(0, sep);
    const expectedHex = body.slice(sep + 1);
    try {
      const baseKey = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(cleanInput),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const derivedBits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: new TextEncoder().encode(saltHex),
          iterations: PBKDF2_ITERATIONS,
          hash: 'SHA-256',
        },
        baseKey,
        256
      );
      const actualHex = bytesToHex(new Uint8Array(derivedBits));
      return actualHex === expectedHex;
    } catch {
      return false;
    }
  }

  if (storedPass.startsWith('scrypt1$')) {
    // scrypt1$ requires Node crypto on server; cannot match raw string directly
    return false;
  }

  return cleanInput === storedPass;
}

async function makeSafeEntityKey(prefix: string, rawId: string): Promise<string> {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const exactSafe = cleaned === rawId && cleaned.length >= 1 && cleaned.length <= 54;
  if (exactSafe) {
    return `${prefix}_${cleaned}`;
  }
  const digest = (await sha256Hex(rawId)).slice(0, 12);
  const head = cleaned.slice(0, 38) || 'id';
  return `${prefix}_${head}_${digest}`;
}

function makeVaultRecordId(entityKey: string, chunkIndex = 0): string {
  const suffix = chunkIndex === 0 ? entityKey : `${entityKey}_c${chunkIndex}`;
  return `${VAULT_CAPABILITY_PREFIX}${suffix}`;
}

async function getFreshDocSnap(recordId: string) {
  const docRef = doc(getActiveFirestoreDb(), VAULT_COLLECTION, recordId);
  try {
    return await getDocFromServer(docRef);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      handleFirestoreError(err, OperationType.GET, `${VAULT_COLLECTION}/${recordId}`);
    }
    return await getDoc(docRef);
  }
}

async function upsertSingleVaultChunkBrowser(params: {
  recordId: string;
  kind: VaultKind;
  entityId: string;
  chunkIndex: number;
  totalChunks: number;
  updatedAtMs: number;
  encodedBlock: string;
}): Promise<boolean> {
  if (isBrowserCloudWriteQuotaExhausted()) {
    return false;
  }
  const { recordId, kind, entityId, chunkIndex, totalChunks, updatedAtMs, encodedBlock } = params;
  const path = `${VAULT_COLLECTION}/${recordId}`;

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
      const snap = await getFreshDocSnap(recordId);
      existsRemotely = snap.exists();
      if (existsRemotely) {
        knownRemoteDocIds.add(recordId);
      }
    }

    if (isBrowserCloudWriteQuotaExhausted()) {
      return false;
    }

    if (existsRemotely) {
      return await runBoundedBrowserWrite(() =>
        updateDoc(doc(getActiveFirestoreDb(), VAULT_COLLECTION, recordId), updatePayload)
      );
    } else {
      const created = await runBoundedBrowserWrite(() =>
        setDoc(doc(getActiveFirestoreDb(), VAULT_COLLECTION, recordId), createPayload)
      );
      if (created) {
        knownRemoteDocIds.add(recordId);
        return true;
      }
      if (isBrowserCloudWriteQuotaExhausted()) {
        return false;
      }
      const updated = await runBoundedBrowserWrite(() =>
        updateDoc(doc(getActiveFirestoreDb(), VAULT_COLLECTION, recordId), updatePayload)
      );
      if (updated) {
        knownRemoteDocIds.add(recordId);
      }
      return updated;
    }
  } catch (err) {
    if (checkAndTripBrowserWriteQuota(err)) {
      return false;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch {
        return false;
      }
    }
    return false;
  }
}

async function writeVaultEntityBrowser(
  kind: Exclude<VaultKind, 'chunk'>,
  prefix: string,
  rawId: string,
  value: unknown,
  updatedAtMs: number,
  force = false
): Promise<boolean> {
  if (typeof window === 'undefined' || !window.crypto?.subtle || isBrowserCloudWriteQuotaExhausted()) {
    return false;
  }
  const plainSerialized = JSON.stringify(value);
  const entityKey = await makeSafeEntityKey(prefix, rawId);
  const digest = await sha256Hex(plainSerialized);
  if (!force && lastSyncedDigests.get(entityKey) === digest) {
    return true;
  }

  const encryptedSerialized = await encryptVaultStringBrowser(plainSerialized);
  const chunks: string[] = [];
  for (let offset = 0; offset < encryptedSerialized.length; offset += MAX_CHUNK_CHARS) {
    chunks.push(encryptedSerialized.slice(offset, offset + MAX_CHUNK_CHARS));
  }
  if (chunks.length === 0) {
    chunks.push(await encryptVaultStringBrowser('{}'));
  }
  if (chunks.length > 400) {
    return false;
  }

  const totalChunks = chunks.length;
  const safeMs =
    Number.isFinite(updatedAtMs) && updatedAtMs > 0 ? Math.floor(updatedAtMs) : Date.now();

  if (totalChunks > 1) {
    for (let b = 1; b < totalChunks; b += 8) {
      const batch: Promise<boolean>[] = [];
      for (let idx = b; idx < Math.min(totalChunks, b + 8); idx++) {
        batch.push(
          upsertSingleVaultChunkBrowser({
            recordId: makeVaultRecordId(entityKey, idx),
            kind: 'chunk',
            entityId: entityKey,
            chunkIndex: idx,
            totalChunks,
            updatedAtMs: safeMs,
            encodedBlock: chunks[idx],
          })
        );
      }
      const res = await Promise.all(batch);
      if (res.some((ok) => !ok)) return false;
    }
  }

  const rootOk = await upsertSingleVaultChunkBrowser({
    recordId: makeVaultRecordId(entityKey, 0),
    kind,
    entityId: entityKey,
    chunkIndex: 0,
    totalChunks,
    updatedAtMs: safeMs,
    encodedBlock: chunks[0],
  });
  if (!rootOk) return false;

  const prevTotal = knownChunkCounts.get(entityKey) || 1;
  if (prevTotal > totalChunks && !isBrowserCloudWriteQuotaExhausted()) {
    for (let i = totalChunks; i < prevTotal; i++) {
      const oldChunkId = makeVaultRecordId(entityKey, i);
      const ok = await runBoundedBrowserWrite(() =>
        deleteDoc(doc(getActiveFirestoreDb(), VAULT_COLLECTION, oldChunkId))
      );
      if (ok) {
        knownRemoteDocIds.delete(oldChunkId);
      }
    }
  }

  knownChunkCounts.set(entityKey, totalChunks);
  lastSyncedDigests.set(entityKey, digest);
  return true;
}

async function readVaultEntityBrowser<T = any>(
  prefix: string,
  rawId: string
): Promise<T | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  const entityKey = await makeSafeEntityKey(prefix, rawId);
  const rootRecordId = makeVaultRecordId(entityKey, 0);
  try {
    const rootSnap = await getFreshDocSnap(rootRecordId);
    if (!rootSnap.exists()) return null;
    knownRemoteDocIds.add(rootRecordId);
    const rootData = rootSnap.data();
    const totalChunks = Number(rootData.totalChunks) || 1;
    const parts: string[] = [String(rootData.encodedBlock || '')];

    if (totalChunks > 1) {
      const promises: Promise<string | null>[] = [];
      for (let i = 1; i < totalChunks; i++) {
        const cid = makeVaultRecordId(entityKey, i);
        promises.push(
          getFreshDocSnap(cid).then((s) => {
            if (!s.exists()) return null;
            knownRemoteDocIds.add(cid);
            return String(s.data().encodedBlock || '');
          })
        );
      }
      const rest = await Promise.all(promises);
      for (const part of rest) {
        if (part === null) return null;
        parts.push(part);
      }
    }

    const plainJson = await decryptVaultStringBrowser(parts.join(''));
    knownChunkCounts.set(entityKey, totalChunks);
    lastSyncedDigests.set(entityKey, await sha256Hex(plainJson));
    return JSON.parse(plainJson) as T;
  } catch {
    return null;
  }
}

async function runBatched<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.all(slice.map(fn));
  }
}

export async function normalizeLookupKeyBrowser(
  type: 'email' | 'phone' | 'username',
  value: string
): Promise<string> {
  const clean = value.trim().toLowerCase();
  if (!clean) return '';
  const hash = (await sha256Hex(`${type}:${clean}`)).slice(0, 28);
  return `${type}_${hash}`;
}

async function writeUserLookupIndexesBrowser(user: any): Promise<void> {
  if (!user || !user.id || isBrowserCloudWriteQuotaExhausted()) return;
  const ptr: UserLookupPointer = {
    userId: user.id,
    updatedAtMs: 1,
  };
  const safeTs = Number(user.updatedAtMs) || Date.now();
  const ops: Promise<boolean>[] = [];
  if (typeof user.email === 'string' && user.email.trim()) {
    const key = await normalizeLookupKeyBrowser('email', user.email);
    if (key) ops.push(writeVaultEntityBrowser('user', 'idx', key, ptr, safeTs));
  }
  if (typeof user.phone === 'string' && user.phone.trim()) {
    const key = await normalizeLookupKeyBrowser('phone', user.phone);
    if (key) ops.push(writeVaultEntityBrowser('user', 'idx', key, ptr, safeTs));
  }
  if (typeof user.username === 'string' && user.username.trim()) {
    const key = await normalizeLookupKeyBrowser(
      'username',
      user.username.replace(/^@+/, '')
    );
    if (key) ops.push(writeVaultEntityBrowser('user', 'idx', key, ptr, safeTs));
  }
  await Promise.all(ops);
}

export async function releaseUserLookupIndexBrowser(
  type: 'email' | 'phone' | 'username',
  oldValue: string
): Promise<void> {
  if (!oldValue || !oldValue.trim()) return;
  const normalized = type === 'username' ? oldValue.replace(/^@+/, '') : oldValue;
  const key = await normalizeLookupKeyBrowser(type, normalized);
  if (!key) return;
  const now = Date.now();
  await writeVaultEntityBrowser('user', 'idx', key, { userId: '', updatedAtMs: now }, now, true);
}

export async function readCloudManifestDirect(): Promise<VaultManifest | null> {
  return readVaultEntityBrowser<VaultManifest>('manifest', MANIFEST_RAW_ID);
}

function mergeManifestAdditive(
  remote: VaultManifest | null,
  additions: Partial<Omit<VaultManifest, 'updatedAtMs'>>
): VaultManifest {
  const deletedPostIds = Array.from(
    new Set([...(remote?.deletedPostIds || []), ...(additions.deletedPostIds || [])])
  ).slice(-10000);
  const deletedSet = new Set(deletedPostIds);

  const unionClean = (a?: string[], b?: string[], exclude?: Set<string>) => {
    const set = new Set<string>();
    for (const id of a || []) {
      if (id && (!exclude || !exclude.has(id))) set.add(id);
    }
    for (const id of b || []) {
      if (id && (!exclude || !exclude.has(id))) set.add(id);
    }
    return Array.from(set);
  };

  return {
    userIds: unionClean(remote?.userIds, additions.userIds, LEGACY_DEMO_USER_IDS),
    postIds: unionClean(remote?.postIds, additions.postIds, deletedSet),
    deletedPostIds,
    storyIds: unionClean(remote?.storyIds, additions.storyIds),
    groupIds: unionClean(remote?.groupIds, additions.groupIds),
    pageIds: unionClean(remote?.pageIds, additions.pageIds),
    eventIds: unionClean(remote?.eventIds, additions.eventIds),
    conversationIds: unionClean(remote?.conversationIds, additions.conversationIds),
    messageConvIds: unionClean(remote?.messageConvIds, additions.messageConvIds),
    notificationIds: unionClean(remote?.notificationIds, additions.notificationIds),
    updatedAtMs: Date.now(),
  };
}

/**
 * Safely persists a single user record + O(1) lookup indexes + manifest_v1 directly to Google Cloud Firestore.
 * Preserves any existing server-side password hash, email, or phone if omitted on the client object.
 */
export async function saveUserToCloudDirect(
  user: User,
  plainOrHashedPassword?: string,
  options?: { allowClearEmail?: boolean; allowClearPhone?: boolean }
): Promise<boolean> {
  if (!user || !user.id || LEGACY_DEMO_USER_IDS.has(user.id)) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  try {
    const existingCloud = await readVaultEntityBrowser<any>('u', user.id);
    const rawPass = plainOrHashedPassword ?? user.password;
    let passwordToStore: string | undefined = existingCloud?.password;
    if (typeof rawPass === 'string' && rawPass.trim()) {
      passwordToStore = isPasswordHashed(rawPass.trim())
        ? rawPass.trim()
        : await hashPasswordPbkdf2Browser(rawPass.trim());
    }

    const updatedAtMs = Math.max(
      Number(user.updatedAtMs) || 0,
      Number(existingCloud?.updatedAtMs) || 0,
      Date.now()
    );

    const resolvedEmail = options?.allowClearEmail
      ? user.email || undefined
      : user.email || existingCloud?.email;
    const resolvedPhone = options?.allowClearPhone
      ? user.phone || undefined
      : user.phone || existingCloud?.phone;

    const recordToSave: Record<string, any> = {
      ...(existingCloud || {}),
      ...user,
      email: resolvedEmail,
      phone: resolvedPhone,
      updatedAtMs,
    };
    if (user.role === 'user' && !user.adminRole) {
      delete recordToSave.adminRole;
    }
    delete recordToSave.password;
    if (passwordToStore) {
      recordToSave.password = passwordToStore;
    }
    // Remove undefined keys for clean serialization
    for (const k of Object.keys(recordToSave)) {
      if (recordToSave[k] === undefined) {
        delete recordToSave[k];
      }
    }

    const ok = await writeVaultEntityBrowser('user', 'u', user.id, recordToSave, updatedAtMs, true);
    if (!ok) return false;

    await writeUserLookupIndexesBrowser(recordToSave);
    const remoteManifest = await readCloudManifestDirect();
    const nextManifest = mergeManifestAdditive(remoteManifest, {
      userIds: [user.id],
    });
    await writeVaultEntityBrowser(
      'manifest',
      'manifest',
      MANIFEST_RAW_ID,
      nextManifest,
      nextManifest.updatedAtMs,
      true
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks Cloud Firestore directly for duplicate email, phone, or username before direct client registration.
 */
export async function checkCloudUserDuplicateDirect(params: {
  email?: string;
  phone?: string;
  username?: string;
}): Promise<{ duplicateContact?: 'email' | 'phone'; handleTaken?: boolean }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return {};
  try {
    if (params.email) {
      const k = await normalizeLookupKeyBrowser('email', params.email);
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) return { duplicateContact: 'email' };
    }
    if (params.phone) {
      const k = await normalizeLookupKeyBrowser('phone', params.phone);
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) return { duplicateContact: 'phone' };
    }
    if (params.username) {
      const k = await normalizeLookupKeyBrowser('username', params.username);
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) return { handleTaken: true };
    }
  } catch {}
  return {};
}

/**
 * Authenticates a user directly against Cloud Firestore when `/api/auth/login` is unreachable (e.g. static hosting).
 */
export async function authenticateCloudUserDirect(
  rawIdentifier: string,
  plainPassword: string,
  canonicalPhone: string,
  normalizedHandle: string
): Promise<{ found: boolean; ok: boolean; error?: string; user?: User }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { found: false, ok: false };
  }
  const trimmed = rawIdentifier.trim();
  const isEmail = trimmed.includes('@');
  let cloudUser: any | null = null;

  try {
    if (isEmail) {
      const k = await normalizeLookupKeyBrowser('email', trimmed.toLowerCase());
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) cloudUser = await readVaultEntityBrowser<any>('u', ptr.userId);
    } else if (canonicalPhone) {
      const k = await normalizeLookupKeyBrowser('phone', canonicalPhone);
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) cloudUser = await readVaultEntityBrowser<any>('u', ptr.userId);
    }
    if (!cloudUser && normalizedHandle) {
      const k = await normalizeLookupKeyBrowser('username', normalizedHandle);
      const ptr = k ? await readVaultEntityBrowser<UserLookupPointer>('idx', k) : null;
      if (ptr?.userId) cloudUser = await readVaultEntityBrowser<any>('u', ptr.userId);
    }

    // Fallback scan via manifest if index pointer wasn't created yet
    if (!cloudUser) {
      const manifest = await readCloudManifestDirect();
      if (manifest?.userIds?.length) {
        for (const uid of manifest.userIds) {
          const u = await readVaultEntityBrowser<any>('u', uid);
          if (!u) continue;
          if (isEmail && u.email && String(u.email).toLowerCase() === trimmed.toLowerCase()) {
            cloudUser = u;
            break;
          }
          if (canonicalPhone && u.phone && String(u.phone).includes(canonicalPhone.slice(-10))) {
            cloudUser = u;
            break;
          }
          if (
            normalizedHandle &&
            u.username &&
            String(u.username).toLowerCase() === normalizedHandle
          ) {
            cloudUser = u;
            break;
          }
        }
      }
    }

    if (!cloudUser) {
      return { found: false, ok: false };
    }

    if (cloudUser.password) {
      const valid = await verifyPasswordBrowser(plainPassword, cloudUser.password);
      if (!valid) {
        return {
          found: true,
          ok: false,
          error: 'Incorrect password. Please try again.',
        };
      }
    }

    if (cloudUser.accountStatus === 'banned') {
      return {
        found: true,
        ok: false,
        error: `This account has been permanently banned. Reason: ${
          cloudUser.statusReason || 'Community Standards violation'
        }.`,
      };
    }

    const { password: _hidden, ...safeUser } = cloudUser;
    return {
      found: true,
      ok: true,
      user: safeUser as User,
    };
  } catch {
    return { found: false, ok: false };
  }
}

/**
 * Immediately saves a post directly to Cloud Firestore and appends its ID to `manifest_v1`.
 */
export async function savePostToCloudDirect(post: Post): Promise<boolean> {
  if (!post || !post.id || LEGACY_DEMO_USER_IDS.has(post.authorId)) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  // Avoid pushing oversized inline base64 videos directly from client if > 20MB
  if (post.mediaUrl && post.mediaUrl.startsWith('data:') && post.mediaUrl.length > 20_000_000) {
    return false;
  }
  try {
    const updatedAtMs = Number(post.updatedAtMs) || Date.now();
    const ok = await writeVaultEntityBrowser('post', 'p', post.id, post, updatedAtMs, true);
    if (!ok) return false;
    const remoteManifest = await readCloudManifestDirect();
    const nextManifest = mergeManifestAdditive(remoteManifest, {
      postIds: [post.id],
    });
    await writeVaultEntityBrowser(
      'manifest',
      'manifest',
      MANIFEST_RAW_ID,
      nextManifest,
      nextManifest.updatedAtMs,
      true
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Direct Browser -> Cloud Firestore fallback for friend/follow actions when backend is unreachable.
 */
export async function performFriendActionCloudDirect(params: {
  actor: User;
  target: User;
  notification?: NotificationItem | null;
}): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const { actor, target, notification } = params;
    await Promise.all([saveUserToCloudDirect(actor), saveUserToCloudDirect(target)]);
    if (notification && notification.id) {
      const ts = Number(notification.updatedAtMs) || Date.now();
      await writeVaultEntityBrowser('notification', 'nt', notification.id, notification, ts, true);
      const remoteManifest = await readCloudManifestDirect();
      const nextManifest = mergeManifestAdditive(remoteManifest, {
        userIds: [actor.id, target.id],
        notificationIds: [notification.id],
      });
      await writeVaultEntityBrowser(
        'manifest',
        'manifest',
        MANIFEST_RAW_ID,
        nextManifest,
        nextManifest.updatedAtMs,
        true
      );
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Direct Browser -> Cloud Firestore fallback for saving a conversation and its messages.
 */
export async function saveConversationAndMessagesCloudDirect(
  conversation: Conversation,
  messages: Message[]
): Promise<boolean> {
  if (!conversation || !conversation.id) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const now = Date.now();
    await Promise.all([
      writeVaultEntityBrowser(
        'conversation',
        'cv',
        conversation.id,
        conversation,
        Number(conversation.updatedAtMs) || now,
        true
      ),
      writeVaultEntityBrowser(
        'message',
        'ms',
        conversation.id,
        Array.isArray(messages) ? messages : [],
        now,
        true
      ),
    ]);
    const remoteManifest = await readCloudManifestDirect();
    const nextManifest = mergeManifestAdditive(remoteManifest, {
      conversationIds: [conversation.id],
      messageConvIds: [conversation.id],
    });
    await writeVaultEntityBrowser(
      'manifest',
      'manifest',
      MANIFEST_RAW_ID,
      nextManifest,
      nextManifest.updatedAtMs,
      true
    );
    return true;
  } catch {
    return false;
  }
}

function toSafeViewerUser(raw: any, viewerId: string | null, viewerIsAdmin: boolean): User | null {
  if (!raw || typeof raw !== 'object' || !raw.id || LEGACY_DEMO_USER_IDS.has(raw.id)) {
    return null;
  }
  const { password: _hidden, ...copy } = raw;
  if (!viewerIsAdmin && (!viewerId || viewerId !== raw.id)) {
    delete copy.email;
    delete copy.phone;
  }
  return copy as User;
}

let lastDirectPullAt = 0;
let inFlightDirectPull: Promise<any> | null = null;

/**
 * Directly pulls all registered users (and optional platform delta) from Google Cloud Firestore,
 * AND pushes any locally created current-user account or posts that aren't in `manifest_v1` yet!
 */
export async function syncDirectWithCloudFirestore(params: {
  viewerId: string | null;
  viewerIsAdmin: boolean;
  localUsers: User[];
  localPosts: Post[];
  deletedPostIds: string[];
  localStories?: Story[];
  localGroups?: Group[];
  localPages?: Page[];
  localEvents?: EventItem[];
  localConversations?: Conversation[];
  localNotifications?: NotificationItem[];
  localMessages?: Record<string, Message[]>;
  force?: boolean;
  usersOnly?: boolean;
}): Promise<{
  users: User[];
  posts?: Post[];
  deletedPostIds?: string[];
  stories?: Story[];
  groups?: Group[];
  pages?: Page[];
  events?: EventItem[];
  conversations?: Conversation[];
  notifications?: NotificationItem[];
  messages?: Record<string, Message[]>;
} | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const now = Date.now();
  if (!params.force && now - lastDirectPullAt < 2500) {
    return null;
  }
  if (inFlightDirectPull && !params.force) {
    return inFlightDirectPull;
  }

  const run = (async () => {
    lastDirectPullAt = Date.now();
    try {
      let manifest = await readCloudManifestDirect();
      const remoteUserIdSet = new Set<string>(manifest?.userIds || []);
      const remoteDeletedSet = new Set<string>([
        ...(manifest?.deletedPostIds || []),
        ...params.deletedPostIds,
      ]);
      const remotePostIdSet = new Set<string>(manifest?.postIds || []);

      // 1. Push any locally created accounts that are not yet in Cloud Firestore!
      // (Fixes accounts created on another device / static deployment / offline before Cloud sync ran)
      const missingLocalUsers = params.localUsers.filter(
        (u) =>
          u &&
          u.id &&
          !LEGACY_DEMO_USER_IDS.has(u.id) &&
          (!remoteUserIdSet.has(u.id) || u.id === params.viewerId)
      );

      let manifestNeedsUpdate = false;
      const addedUserIds: string[] = [];
      const addedPostIds: string[] = [];

      for (const localU of missingLocalUsers) {
        if (!remoteUserIdSet.has(localU.id)) {
          let passHash: string | undefined;
          if (localU.password) {
            passHash = isPasswordHashed(localU.password)
              ? localU.password
              : await hashPasswordPbkdf2Browser(localU.password);
          }
          const payload: Record<string, any> = {
            ...localU,
            updatedAtMs: Number(localU.updatedAtMs) || Date.now(),
          };
          delete payload.password;
          if (passHash) payload.password = passHash;
          for (const k of Object.keys(payload)) {
            if (payload[k] === undefined) delete payload[k];
          }
          const wrote = await writeVaultEntityBrowser(
            'user',
            'u',
            localU.id,
            payload,
            payload.updatedAtMs,
            true
          );
          if (wrote) {
            await writeUserLookupIndexesBrowser(payload);
            remoteUserIdSet.add(localU.id);
            addedUserIds.push(localU.id);
            manifestNeedsUpdate = true;
          }
        }
      }

      // 2. Push any locally created posts not yet in Cloud Firestore
      const missingLocalPosts = params.localPosts.filter(
        (p) =>
          p &&
          p.id &&
          !LEGACY_DEMO_USER_IDS.has(p.authorId) &&
          !remoteDeletedSet.has(p.id) &&
          !remotePostIdSet.has(p.id) &&
          !(p.mediaUrl && p.mediaUrl.startsWith('data:') && p.mediaUrl.length > 20_000_000)
      );

      for (const localP of missingLocalPosts) {
        const ts = Number(localP.updatedAtMs) || Date.now();
        const wrote = await writeVaultEntityBrowser('post', 'p', localP.id, localP, ts, true);
        if (wrote) {
          remotePostIdSet.add(localP.id);
          addedPostIds.push(localP.id);
          manifestNeedsUpdate = true;
        }
      }

      const remoteConvIdSet = new Set<string>(manifest?.conversationIds || []);
      const remoteMsgConvIdSet = new Set<string>(manifest?.messageConvIds || []);
      const remoteNotifIdSet = new Set<string>(manifest?.notificationIds || []);
      const addedConvIds: string[] = [];
      const addedMsgConvIds: string[] = [];
      const addedNotifIds: string[] = [];

      if (!params.usersOnly) {
        for (const cv of params.localConversations || []) {
          if (cv && cv.id && !remoteConvIdSet.has(cv.id)) {
            const wrote = await writeVaultEntityBrowser(
              'conversation',
              'cv',
              cv.id,
              cv,
              Number(cv.updatedAtMs) || Date.now(),
              true
            );
            if (wrote) {
              remoteConvIdSet.add(cv.id);
              addedConvIds.push(cv.id);
              manifestNeedsUpdate = true;
            }
          }
        }
        if (params.localMessages) {
          for (const [cid, msgs] of Object.entries(params.localMessages)) {
            if (cid && Array.isArray(msgs) && msgs.length > 0 && !remoteMsgConvIdSet.has(cid)) {
              const wrote = await writeVaultEntityBrowser('message', 'ms', cid, msgs, Date.now(), true);
              if (wrote) {
                remoteMsgConvIdSet.add(cid);
                addedMsgConvIds.push(cid);
                manifestNeedsUpdate = true;
              }
            }
          }
        }
        for (const nt of params.localNotifications || []) {
          if (nt && nt.id && !remoteNotifIdSet.has(nt.id)) {
            const wrote = await writeVaultEntityBrowser(
              'notification',
              'nt',
              nt.id,
              nt,
              Number(nt.updatedAtMs) || Date.now(),
              true
            );
            if (wrote) {
              remoteNotifIdSet.add(nt.id);
              addedNotifIds.push(nt.id);
              manifestNeedsUpdate = true;
            }
          }
        }
      }

      if (manifestNeedsUpdate) {
        manifest = mergeManifestAdditive(manifest, {
          userIds: addedUserIds,
          postIds: addedPostIds,
          deletedPostIds: params.deletedPostIds,
          conversationIds: addedConvIds,
          messageConvIds: addedMsgConvIds,
          notificationIds: addedNotifIds,
        });
        await writeVaultEntityBrowser(
          'manifest',
          'manifest',
          MANIFEST_RAW_ID,
          manifest,
          manifest.updatedAtMs,
          true
        );
      }

      if (!manifest) return null;

      // 3. Read all registered users from Cloud Firestore
      const cloudUsers: User[] = [];
      await runBatched(manifest.userIds || [], 10, async (uid) => {
        if (!uid || LEGACY_DEMO_USER_IDS.has(uid)) return;
        const raw = await readVaultEntityBrowser<any>('u', uid);
        const safe = toSafeViewerUser(raw, params.viewerId, params.viewerIsAdmin);
        if (safe) {
          cloudUsers.push(safe);
        }
      });

      if (params.usersOnly) {
        return { users: cloudUsers };
      }

      // 4. Read posts and social collections that may have been created on other devices
      const cloudPosts: Post[] = [];
      const postIdsToFetch = (manifest.postIds || []).filter((id) => !remoteDeletedSet.has(id));
      await runBatched(postIdsToFetch, 8, async (pid) => {
        const rawP = await readVaultEntityBrowser<Post>('p', pid);
        if (rawP && rawP.id && !LEGACY_DEMO_USER_IDS.has(rawP.authorId)) {
          cloudPosts.push(rawP);
        }
      });

      const cloudStories: Story[] = [];
      await runBatched(manifest.storyIds || [], 10, async (sid) => {
        const rawS = await readVaultEntityBrowser<Story>('st', sid);
        if (rawS && rawS.id) cloudStories.push(rawS);
      });

      const cloudGroups: Group[] = [];
      await runBatched(manifest.groupIds || [], 10, async (gid) => {
        const rawG = await readVaultEntityBrowser<Group>('g', gid);
        if (rawG && rawG.id) cloudGroups.push(rawG);
      });

      const cloudPages: Page[] = [];
      await runBatched(manifest.pageIds || [], 10, async (pgid) => {
        const rawPg = await readVaultEntityBrowser<Page>('pg', pgid);
        if (rawPg && rawPg.id) cloudPages.push(rawPg);
      });

      const cloudEvents: EventItem[] = [];
      await runBatched(manifest.eventIds || [], 10, async (evid) => {
        const rawEv = await readVaultEntityBrowser<EventItem>('ev', evid);
        if (rawEv && rawEv.id) cloudEvents.push(rawEv);
      });

      const cloudConversations: Conversation[] = [];
      await runBatched(manifest.conversationIds || [], 10, async (cid) => {
        const rawCv = await readVaultEntityBrowser<Conversation>('cv', cid);
        if (rawCv && rawCv.id) cloudConversations.push(rawCv);
      });

      const cloudNotifications: NotificationItem[] = [];
      await runBatched(manifest.notificationIds || [], 10, async (nid) => {
        const rawNt = await readVaultEntityBrowser<NotificationItem>('nt', nid);
        if (rawNt && rawNt.id) cloudNotifications.push(rawNt);
      });

      const cloudMessages: Record<string, Message[]> = {};
      await runBatched(manifest.messageConvIds || [], 10, async (convId) => {
        const rawMs = await readVaultEntityBrowser<Message[]>('ms', convId);
        if (Array.isArray(rawMs)) {
          cloudMessages[convId] = rawMs;
        }
      });

      return {
        users: cloudUsers,
        posts: cloudPosts,
        deletedPostIds: Array.from(remoteDeletedSet),
        stories: cloudStories,
        groups: cloudGroups,
        pages: cloudPages,
        events: cloudEvents,
        conversations: cloudConversations,
        notifications: cloudNotifications,
        messages: cloudMessages,
      };
    } catch {
      return null;
    } finally {
      inFlightDirectPull = null;
    }
  })();

  inFlightDirectPull = run;
  return run;
}

// =========================================================================
// REAL-TIME CROSS-INSTANCE FIRESTORE PULSE (onSnapshot <120ms Live Push)
// =========================================================================
export interface RealtimeUserPulse {
  pulseId: string;
  ts: number;
  kind: 'message' | 'message_status' | 'call';
  conversation?: Conversation;
  message?: Message;
  messages?: Message[];
  callSignal?: any;
}

function makeRealtimePulseRecordId(userId: string): string {
  const safeUid = String(userId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 56);
  return `${VAULT_CAPABILITY_PREFIX}rt_pulse_${safeUid}`;
}

export async function publishRealtimeUserPulse(
  targetUserId: string,
  pulse: Omit<RealtimeUserPulse, 'pulseId' | 'ts'>
): Promise<boolean> {
  if (
    !targetUserId ||
    LEGACY_DEMO_USER_IDS.has(targetUserId) ||
    isBrowserCloudWriteQuotaExhausted()
  ) {
    return false;
  }
  try {
    const safeUid = String(targetUserId)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 72);
    if (!safeUid) return false;
    const recordId = makeRealtimePulseRecordId(targetUserId);
    const nowMs = Date.now();
    const fullPulse: RealtimeUserPulse = {
      ...pulse,
      pulseId: `rtp_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      ts: nowMs,
    };
    const encodedBlock = await encryptVaultStringBrowser(JSON.stringify(fullPulse));
    return await upsertSingleVaultChunkBrowser({
      recordId,
      kind: 'notification',
      entityId: safeUid,
      chunkIndex: 0,
      totalChunks: 1,
      updatedAtMs: nowMs,
      encodedBlock,
    });
  } catch {
    return false;
  }
}

export function subscribeToRealtimeUserPulse(
  userId: string,
  onPulse: (pulse: RealtimeUserPulse) => void
): () => void {
  if (!userId || LEGACY_DEMO_USER_IDS.has(userId)) {
    return () => {};
  }
  const recordId = makeRealtimePulseRecordId(userId);
  const docRef = doc(getActiveFirestoreDb(), VAULT_COLLECTION, recordId);
  const subscribedAt = Date.now();
  let lastSeenPulseId = '';

  const unsubscribe = onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      knownRemoteDocIds.add(recordId);
      const data = snap.data() as Record<string, any> | undefined;
      if (!data || typeof data.encodedBlock !== 'string') return;
      const updatedAtMs = Number(data.updatedAtMs) || 0;
      // Ignore stale pulses written long before this subscription started
      if (updatedAtMs < subscribedAt - 8_000) return;

      void (async () => {
        try {
          const decrypted = await decryptVaultStringBrowser(data.encodedBlock);
          const parsed = JSON.parse(decrypted) as RealtimeUserPulse;
          if (!parsed || !parsed.pulseId || parsed.pulseId === lastSeenPulseId) return;
          lastSeenPulseId = parsed.pulseId;
          onPulse(parsed);
        } catch {}
      })();
    },
    () => {
      // Ignore transient offline snapshot disconnects; Firestore SDK auto-reconnects
    }
  );

  return unsubscribe;
}

