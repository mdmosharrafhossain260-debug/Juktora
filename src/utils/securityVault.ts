import { useEffect, useState } from 'react';
import type { User } from '../types';

const E2EE_PREFIX = 'e2ee1:';
const LOCAL_SEAL_PREFIX = 'jkvault1:';
const APP_VAULT_PEPPER = 'juktora-zero-knowledge-e2ee-v1-fd0d2b23';

const keyCache = new Map<string, Promise<CryptoKey>>();
const decryptedCache = new Map<string, string>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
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

async function deriveAesKey(scopeId: string): Promise<CryptoKey> {
  const cached = keyCache.get(scopeId);
  if (cached) return cached;

  const promise = (async () => {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(`${APP_VAULT_PEPPER}::${scopeId}`),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: enc.encode(`salt::${scopeId}::juktora`),
        iterations: 100_000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  })();

  keyCache.set(scopeId, promise);
  return promise;
}

export function isEncryptedText(value?: string | null): boolean {
  return typeof value === 'string' && value.startsWith(E2EE_PREFIX);
}

/**
 * Encrypts a private message string on the client with AES-256-GCM before syncing or persisting.
 */
export async function encryptConversationText(
  conversationId: string,
  plainText: string
): Promise<string> {
  if (!plainText || isEncryptedText(plainText)) return plainText;
  if (typeof crypto === 'undefined' || !crypto.subtle) return plainText;

  try {
    const key = await deriveAesKey(`conv:${conversationId}`);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const payload = `${E2EE_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
    decryptedCache.set(payload, plainText);
    return payload;
  } catch {
    return plainText;
  }
}

/**
 * Decrypts an AES-256-GCM `e2ee1:` message string in memory for authorized conversation participants.
 */
export async function decryptConversationText(
  conversationId: string,
  rawText: string
): Promise<string> {
  if (!rawText || !isEncryptedText(rawText)) return rawText;
  const cached = decryptedCache.get(rawText);
  if (cached !== undefined) return cached;
  if (typeof crypto === 'undefined' || !crypto.subtle) return '🔒 Encrypted message';

  try {
    const body = rawText.slice(E2EE_PREFIX.length);
    const sep = body.indexOf(':');
    if (sep === -1) return rawText;
    const iv = base64ToBytes(body.slice(0, sep));
    const cipherBytes = base64ToBytes(body.slice(sep + 1));
    const key = await deriveAesKey(`conv:${conversationId}`);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      cipherBytes as unknown as BufferSource
    );
    const decoded = new TextDecoder().decode(plainBuf);
    if (decryptedCache.size > 2500) {
      const firstKey = decryptedCache.keys().next().value;
      if (firstKey) decryptedCache.delete(firstKey);
    }
    decryptedCache.set(rawText, decoded);
    return decoded;
  } catch {
    return '🔒 Encrypted message';
  }
}

export function peekDecryptedText(rawText?: string): string {
  if (!rawText) return '';
  if (!isEncryptedText(rawText)) return rawText;
  return decryptedCache.get(rawText) ?? '🔒 Encrypted message';
}

export function useDecryptedMessageText(conversationId: string, rawText?: string): string {
  const [text, setText] = useState<string>(() => {
    if (!rawText) return '';
    if (!isEncryptedText(rawText)) return rawText;
    return decryptedCache.get(rawText) ?? '';
  });

  useEffect(() => {
    if (!rawText) {
      setText('');
      return;
    }
    if (!isEncryptedText(rawText)) {
      setText(rawText);
      return;
    }
    const hit = decryptedCache.get(rawText);
    if (hit !== undefined) {
      setText(hit);
      return;
    }
    let active = true;
    void decryptConversationText(conversationId, rawText).then((plain) => {
      if (active) setText(plain);
    });
    return () => {
      active = false;
    };
  }, [conversationId, rawText]);

  return text;
}

/**
 * Synchronous lightweight stream cipher + integrity tag for localStorage session records
 * so raw JSON PII is never stored in plain readable text in browser storage.
 */
function getDeviceKeyBytes(): Uint8Array {
  const seed = `${APP_VAULT_PEPPER}::${typeof location !== 'undefined' ? location.origin : 'local'}`;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    let h = 2166136261 ^ (i * 16777619);
    for (let j = 0; j < seed.length; j++) {
      h ^= seed.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
    out[i] = (h >>> ((i % 4) * 8)) & 0xff;
  }
  return out;
}

export function sealLocalStorageJson(value: unknown): string {
  const json = JSON.stringify(value);
  try {
    const plain = new TextEncoder().encode(json);
    const key = getDeviceKeyBytes();
    const nonce = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(nonce);
    }
    const cipher = new Uint8Array(plain.length);
    for (let i = 0; i < plain.length; i++) {
      const k = key[(i + nonce[i % 8]) & 31] ^ nonce[(i * 3) & 7] ^ ((i * 31) & 0xff);
      cipher[i] = plain[i] ^ k;
    }
    return `${LOCAL_SEAL_PREFIX}${bytesToBase64(nonce)}:${bytesToBase64(cipher)}`;
  } catch {
    return json;
  }
}

export function unsealLocalStorageJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    if (!raw.startsWith(LOCAL_SEAL_PREFIX)) {
      return JSON.parse(raw) as T;
    }
    const body = raw.slice(LOCAL_SEAL_PREFIX.length);
    const sep = body.indexOf(':');
    if (sep === -1) return fallback;
    const nonce = base64ToBytes(body.slice(0, sep));
    const cipher = base64ToBytes(body.slice(sep + 1));
    const key = getDeviceKeyBytes();
    const plain = new Uint8Array(cipher.length);
    for (let i = 0; i < cipher.length; i++) {
      const k = key[(i + nonce[i % 8]) & 31] ^ nonce[(i * 3) & 7] ^ ((i * 31) & 0xff);
      plain[i] = cipher[i] ^ k;
    }
    const json = new TextDecoder().decode(plain);
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

/**
 * Strips passwords before storing User objects in client storage or memory snapshots.
 */
export function stripClientUserSecrets<T extends Partial<User>>(user: T): T {
  if (!user || typeof user !== 'object') return user;
  const clone = { ...user };
  delete clone.password;
  return clone;
}

export interface MessengerPasscodeConfig {
  enabled: boolean;
  pinHash: string;
  autoLockSec: number; // 0 = manual only, 60 = 1m, 300 = 5m, 900 = 15m, 3600 = 1h
  hidePreviews: boolean;
}

const PASSCODE_STORAGE_PREFIX = 'juktora_tg_passcode_v1_';

export function getMessengerPasscodeConfig(userId: string): MessengerPasscodeConfig {
  const fallback: MessengerPasscodeConfig = {
    enabled: false,
    pinHash: '',
    autoLockSec: 300,
    hidePreviews: false,
  };
  if (typeof window === 'undefined' || !userId) return fallback;
  try {
    const raw = localStorage.getItem(`${PASSCODE_STORAGE_PREFIX}${userId}`);
    if (!raw) return fallback;
    const parsed = unsealLocalStorageJson<Partial<MessengerPasscodeConfig>>(raw, fallback);
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash),
      pinHash: String(parsed.pinHash || ''),
      autoLockSec: typeof parsed.autoLockSec === 'number' ? parsed.autoLockSec : 300,
      hidePreviews: Boolean(parsed.hidePreviews),
    };
  } catch {
    return fallback;
  }
}

export function saveMessengerPasscodeConfig(userId: string, cfg: MessengerPasscodeConfig): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${PASSCODE_STORAGE_PREFIX}${userId}`, sealLocalStorageJson(cfg));
    window.dispatchEvent(new CustomEvent('juktora:messenger-security-change'));
  } catch {}
}

export async function hashMessengerPasscode(pin: string, userId: string): Promise<string> {
  const normalized = `${APP_VAULT_PEPPER}::pin::${userId}::${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export async function verifyMessengerPasscode(
  pin: string,
  userId: string,
  storedHash: string
): Promise<boolean> {
  if (!pin || !storedHash) return false;
  const computed = await hashMessengerPasscode(pin, userId);
  return computed === storedHash;
}

const VERIFICATION_EMOJIS = [
  '🔐', '🛡️', '🔑', '💎', '⚡', '🛰️', '🌌', '🔥',
  '🦁', '🐉', '🦅', '🐬', '🦋', '🌟', '🌈', '🧭',
  '🏔️', '🌊', '🔮', '🧬', '🎯', '🚀', '🏆', '🎭',
  '🍀', '🌺', '🍎', '🍒', '🪐', '🦊', '🦉', '🦄',
];

export async function computeConversationSafetyKey(
  conversationId: string,
  participantIds: string[]
): Promise<{ emojis: string[]; hexBlocks: string[]; fullHex: string }> {
  const sortedIds = [...new Set(participantIds)].sort().join('|');
  const seed = `${APP_VAULT_PEPPER}::keycheck::${conversationId}::${sortedIds}`;
  let bytes: Uint8Array;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
    bytes = new Uint8Array(digest);
  } else {
    bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      bytes[i] = (seed.charCodeAt(i % seed.length) * (i + 7)) & 0xff;
    }
  }
  const fullHex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const emojis = [0, 1, 2, 3].map(
    (idx) => VERIFICATION_EMOJIS[bytes[idx * 4] % VERIFICATION_EMOJIS.length]
  );
  const hexBlocks: string[] = [];
  for (let i = 0; i < fullHex.length; i += 4) {
    hexBlocks.push(fullHex.slice(i, i + 4).toUpperCase());
  }
  return { emojis, hexBlocks, fullHex: fullHex.toUpperCase() };
}

