import {
  initializeApp,
  getApps,
  getApp,
  deleteApp,
  onLog,
  setLogLevel as setAppLogLevel,
  type FirebaseApp,
} from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  terminate,
  setLogLevel as setFirestoreLogLevel,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const BROWSER_QUOTA_STORAGE_KEY = 'juktora_fs_write_quota_until';

// Silence noisy gRPC/WebChannel console logs on both @firebase/logger and @firebase/firestore
setAppLogLevel('silent');
setFirestoreLogLevel('silent');

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export let firestoreDb: Firestore = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
export const firebaseAuth = getAuth(firebaseApp);
export const googleAuthProvider = new GoogleAuthProvider();

let browserVaultEpoch = 0;
let secondaryVaultApp: FirebaseApp | null = null;
const pendingBrowserWriteAborters = new Set<() => void>();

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
    const secondsUntilReset = Math.max(3600, 86_400 - secondsElapsedToday + 300);
    return nowMs + secondsUntilReset * 1000;
  } catch {
    return nowMs + 12 * 60 * 60 * 1000;
  }
}

function loadInitialBrowserQuotaUntilMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = Number(localStorage.getItem(BROWSER_QUOTA_STORAGE_KEY) || '0');
    return Number.isFinite(raw) && raw > Date.now() ? raw : 0;
  } catch {
    return 0;
  }
}

let browserWriteQuotaUntilMs = loadInitialBrowserQuotaUntilMs();

export function isQuotaErrorText(text: string): boolean {
  if (!text) return false;
  return (
    text.includes('resource-exhausted') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('Quota limit exceeded') ||
    text.includes('Quota exceeded') ||
    text.includes('Free daily write units')
  );
}

export function isFirestoreQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const code = (err as any)?.code ? String((err as any).code) : '';
  return isQuotaErrorText(code) || isQuotaErrorText(msg);
}

export function isFirestoreWriteQuotaExhausted(): boolean {
  return Date.now() < browserWriteQuotaUntilMs;
}

export function registerPendingBrowserWriteAborter(abortFn: () => void): () => void {
  pendingBrowserWriteAborters.add(abortFn);
  return () => {
    pendingBrowserWriteAborters.delete(abortFn);
  };
}

function attachBrowserSilentQuotaInterceptor() {
  setAppLogLevel('silent');
  setFirestoreLogLevel('silent');
  try {
    onLog(
      (entry) => {
        const combined = `${entry?.message || ''} ${(entry?.args || [])
          .map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : ''))
          .join(' ')}`;
        if (isQuotaErrorText(combined)) {
          tripBrowserFirestoreWriteQuota();
        }
      },
      { level: 'error' }
    );
  } catch {}
}

export function purgeBrowserStuckWriteQueue() {
  const staleDb = firestoreDb;
  const staleSecondaryApp = secondaryVaultApp;
  browserVaultEpoch += 1;
  const nextAppName = `juktora-browser-vault-${browserVaultEpoch}`;
  secondaryVaultApp =
    getApps().find((a) => a.name === nextAppName) || initializeApp(firebaseConfig, nextAppName);
  firestoreDb = getFirestore(secondaryVaultApp, firebaseConfig.firestoreDatabaseId);
  attachBrowserSilentQuotaInterceptor();

  void terminate(staleDb)
    .catch(() => {})
    .finally(() => {
      if (staleSecondaryApp) {
        void deleteApp(staleSecondaryApp).catch(() => {});
      }
    });
}

export function tripBrowserFirestoreWriteQuota(explicitResetAtMs?: number) {
  const resetAt =
    explicitResetAtMs && explicitResetAtMs > Date.now()
      ? explicitResetAtMs
      : computeNextPacificMidnightResetMs();
  if (resetAt > browserWriteQuotaUntilMs) {
    browserWriteQuotaUntilMs = resetAt;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(BROWSER_QUOTA_STORAGE_KEY, String(browserWriteQuotaUntilMs));
      } catch {}
    }
  }
  if (pendingBrowserWriteAborters.size > 0) {
    for (const abort of Array.from(pendingBrowserWriteAborters)) {
      try {
        abort();
      } catch {}
    }
    pendingBrowserWriteAborters.clear();
    purgeBrowserStuckWriteQueue();
  }
}

export function syncBrowserWriteQuotaCooldown(serverResetAtMs: number) {
  if (typeof serverResetAtMs === 'number' && serverResetAtMs > Date.now()) {
    tripBrowserFirestoreWriteQuota(serverResetAtMs);
  }
}

export function getActiveFirestoreDb(): Firestore {
  return firestoreDb;
}

attachBrowserSilentQuotaInterceptor();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreQuotaError(error)) {
    tripBrowserFirestoreWriteQuota();
    throw new Error('FIRESTORE_WRITE_QUOTA_PAUSED');
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid ?? null,
      email: firebaseAuth.currentUser?.email ?? null,
      emailVerified: firebaseAuth.currentUser?.emailVerified ?? null,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous ?? null,
      tenantId: firebaseAuth.currentUser?.tenantId ?? null,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(getActiveFirestoreDb(), 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
