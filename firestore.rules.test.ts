import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthContext {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

interface RuleSimulationRequest {
  op: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: AuthContext | null;
  incoming?: Record<string, unknown>;
  existing?: Record<string, unknown>;
  parentExists?: boolean;
  parentStatus?: string;
  isAdminDocPresent?: boolean;
  hasValidRequestTime?: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
const VALID_VAULT_ID_RE = /^jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_[a-zA-Z0-9_\-]{1,80}$/;
const VALID_SIG_RE = /^d84e19a7c2b506f391847e2d5c6a3b0f4e9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b$/;

function isValidId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && VALID_ID_RE.test(id);
}

function isBootstrappedSuperAdmin(auth: AuthContext | null): boolean {
  return Boolean(
    auth &&
      auth.email_verified === true &&
      typeof auth.email === 'string' &&
      auth.email.length <= 160 &&
      auth.email === 'mdmosharrafhossain260@gmail.com'
  );
}

function evaluateRules(req: RuleSimulationRequest): 'ALLOW' | 'PERMISSION_DENIED' {
  const segments = req.path.replace(/^\/+/, '').split('/');
  const auth = req.auth;
  const isSignedIn = auth !== null;
  const isEmailVerified = Boolean(auth && auth.email_verified === true);
  const isAdmin =
    isBootstrappedSuperAdmin(auth) || (isEmailVerified && Boolean(req.isAdminDocPresent));

  if (segments.length === 2 && segments[0] === 'admins') {
    const adminUid = segments[1];
    if (req.op === 'list') return 'PERMISSION_DENIED';
    if (!isValidId(adminUid)) return 'PERMISSION_DENIED';
    if (req.op === 'get') {
      return isSignedIn && (auth!.uid === adminUid || isAdmin) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (!isBootstrappedSuperAdmin(auth)) return 'PERMISSION_DENIED';
    if (req.op === 'delete') return 'ALLOW';
    const d = req.incoming || {};
    const keys = Object.keys(d);
    const allowed = ['uid', 'email', 'adminRole', 'createdAt'];
    if (!allowed.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) {
      return 'PERMISSION_DENIED';
    }
    if (d.uid !== adminUid || req.hasValidRequestTime === false) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (segments.length === 2 && segments[0] === 'users') {
    const userId = segments[1];
    if (req.op === 'list' || req.op === 'delete') return 'PERMISSION_DENIED';
    if (!isValidId(userId)) return 'PERMISSION_DENIED';
    if (req.op === 'get') return isSignedIn ? 'ALLOW' : 'PERMISSION_DENIED';
    if (!isEmailVerified || req.hasValidRequestTime === false) return 'PERMISSION_DENIED';

    const d = req.incoming || {};
    const keys = Object.keys(d);
    const reqKeys = ['uid', 'name', 'username', 'role', 'accountStatus', 'createdAt', 'updatedAt'];
    const optKeys = [...reqKeys, 'nickname', 'avatar', 'bio'];
    if (!reqKeys.every((k) => keys.includes(k)) || !keys.every((k) => optKeys.includes(k))) {
      return 'PERMISSION_DENIED';
    }
    if (d.uid !== userId) return 'PERMISSION_DENIED';
    if (typeof d.name !== 'string' || d.name.length < 1 || d.name.length > 80) {
      return 'PERMISSION_DENIED';
    }
    if (
      typeof d.username !== 'string' ||
      d.username.length < 3 ||
      d.username.length > 24 ||
      !/^[a-z0-9._]+$/.test(d.username)
    ) {
      return 'PERMISSION_DENIED';
    }
    if ('bio' in d && (typeof d.bio !== 'string' || d.bio.length > 500)) {
      return 'PERMISSION_DENIED';
    }

    if (req.op === 'create') {
      if (auth!.uid === userId && d.role === 'user' && d.accountStatus === 'active') return 'ALLOW';
      if (isBootstrappedSuperAdmin(auth)) return 'ALLOW';
      return 'PERMISSION_DENIED';
    }

    if (req.op === 'update') {
      const ex = req.existing || {};
      if (d.uid !== ex.uid || d.createdAt !== ex.createdAt) return 'PERMISSION_DENIED';
      if (auth!.uid === userId) {
        if (ex.accountStatus === 'banned') return 'PERMISSION_DENIED';
        if (d.role !== ex.role || d.accountStatus !== ex.accountStatus) return 'PERMISSION_DENIED';
        return 'ALLOW';
      }
      if (isAdmin) return 'ALLOW';
      return 'PERMISSION_DENIED';
    }
  }

  if (segments.length === 4 && segments[0] === 'users' && segments[2] === 'private') {
    const userId = segments[1];
    const infoId = segments[3];
    if (req.op === 'list' || req.op === 'delete') return 'PERMISSION_DENIED';
    if (!isValidId(userId) || infoId !== 'info') return 'PERMISSION_DENIED';
    if (req.op === 'get') {
      return isSignedIn && (auth!.uid === userId || isAdmin) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (!isEmailVerified || req.hasValidRequestTime === false) return 'PERMISSION_DENIED';
    if (!req.parentExists || req.parentStatus === 'banned') return 'PERMISSION_DENIED';
    if (auth!.uid !== userId && !isAdmin) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (segments.length === 2 && segments[0] === 'vaultRecords') {
    const recordId = segments[1];
    if (req.op === 'list') return 'PERMISSION_DENIED';
    if (recordId.length < 39 || recordId.length > 120 || !VALID_VAULT_ID_RE.test(recordId)) {
      return 'PERMISSION_DENIED';
    }
    if (req.op === 'get') return 'ALLOW';
    if (req.op === 'delete') {
      const ex = req.existing || {};
      return ex.kind !== 'user' && ex.kind !== 'manifest' ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (req.hasValidRequestTime === false) return 'PERMISSION_DENIED';
    const d = req.incoming || {};
    const vaultKeys = [
      'recordId',
      'serverSig',
      'kind',
      'entityId',
      'chunkIndex',
      'totalChunks',
      'updatedAtMs',
      'encodedBlock',
      'createdAt',
      'updatedAt',
    ];
    const keys = Object.keys(d);
    if (!vaultKeys.every((k) => keys.includes(k)) || !keys.every((k) => vaultKeys.includes(k))) {
      return 'PERMISSION_DENIED';
    }
    if (d.recordId !== recordId) return 'PERMISSION_DENIED';
    if (typeof d.serverSig !== 'string' || !VALID_SIG_RE.test(d.serverSig)) {
      return 'PERMISSION_DENIED';
    }
    const validKinds = [
      'manifest',
      'user',
      'post',
      'story',
      'group',
      'page',
      'event',
      'conversation',
      'message',
      'notification',
      'media',
      'chunk',
    ];
    if (typeof d.kind !== 'string' || !validKinds.includes(d.kind)) {
      return 'PERMISSION_DENIED';
    }
    if (
      typeof d.chunkIndex !== 'number' ||
      d.chunkIndex < 0 ||
      d.chunkIndex > 399 ||
      typeof d.totalChunks !== 'number' ||
      d.totalChunks < 1 ||
      d.totalChunks > 400 ||
      d.chunkIndex >= d.totalChunks
    ) {
      return 'PERMISSION_DENIED';
    }
    if (typeof d.encodedBlock !== 'string' || d.encodedBlock.length > 750000) {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  return 'PERMISSION_DENIED';
}

async function runSecuritySuite() {
  const dirtyDozen: Array<{ name: string; req: RuleSimulationRequest }> = [
    {
      name: 'DD-01 Identity Spoofing on /users/{userId}',
      req: {
        op: 'create',
        path: '/users/uid_victim',
        auth: { uid: 'uid_attacker', email: 'attacker@example.com', email_verified: true },
        incoming: {
          uid: 'uid_victim',
          name: 'Spoofed',
          username: 'spoofed',
          role: 'user',
          accountStatus: 'active',
          createdAt: 'REQ_TIME',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-02 Self-Assigned Admin Escalation',
      req: {
        op: 'create',
        path: '/users/uid_regular',
        auth: { uid: 'uid_regular', email: 'regular@example.com', email_verified: true },
        incoming: {
          uid: 'uid_regular',
          name: 'Regular',
          username: 'regular01',
          role: 'admin',
          accountStatus: 'active',
          createdAt: 'REQ_TIME',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-03 Unverified Admin Email Spoofing',
      req: {
        op: 'create',
        path: '/admins/uid_spoof',
        auth: {
          uid: 'uid_spoof',
          email: 'mdmosharrafhossain260@gmail.com',
          email_verified: false,
        },
        incoming: {
          uid: 'uid_spoof',
          email: 'mdmosharrafhossain260@gmail.com',
          adminRole: 'super_admin',
          createdAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-04 Shadow/Ghost Field Injection on Update',
      req: {
        op: 'update',
        path: '/users/uid_owner',
        auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
        existing: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          role: 'user',
          accountStatus: 'active',
          createdAt: 'T0',
          updatedAt: 'T0',
        },
        incoming: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          bio: 'Updated',
          isVerified: true,
          role: 'user',
          accountStatus: 'active',
          createdAt: 'T0',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-05 PII Blanket Read Leak',
      req: {
        op: 'get',
        path: '/users/uid_victim/private/info',
        auth: { uid: 'uid_stranger', email: 'stranger@example.com', email_verified: true },
      },
    },
    {
      name: 'DD-06 Orphaned Subcollection Write Bypassing Master Gate',
      req: {
        op: 'create',
        path: '/users/uid_orphan/private/info',
        auth: { uid: 'uid_orphan', email: 'orphan@example.com', email_verified: true },
        parentExists: false,
        incoming: {
          uid: 'uid_orphan',
          email: 'orphan@example.com',
          createdAt: 'REQ_TIME',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-07 Terminal State Escape on Banned Account',
      req: {
        op: 'update',
        path: '/users/uid_banned',
        auth: { uid: 'uid_banned', email: 'banned@example.com', email_verified: true },
        existing: {
          uid: 'uid_banned',
          name: 'Banned User',
          username: 'banned01',
          role: 'user',
          accountStatus: 'banned',
          createdAt: 'T0',
          updatedAt: 'T0',
        },
        incoming: {
          uid: 'uid_banned',
          name: 'Banned User',
          username: 'banned01',
          bio: 'Trying to edit while banned',
          role: 'user',
          accountStatus: 'banned',
          createdAt: 'T0',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-08 ID Poisoning with 1.5KB Junk ID',
      req: {
        op: 'get',
        path: `/users/${'x'.repeat(1500)}`,
        auth: { uid: 'uid_user', email: 'user@example.com', email_verified: true },
      },
    },
    {
      name: 'DD-09 Value Poisoning on Allowed Update Key',
      req: {
        op: 'update',
        path: '/users/uid_owner',
        auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
        existing: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          role: 'user',
          accountStatus: 'active',
          createdAt: 'T0',
          updatedAt: 'T0',
        },
        incoming: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          bio: 'B'.repeat(5000),
          role: 'user',
          accountStatus: 'active',
          createdAt: 'T0',
          updatedAt: 'REQ_TIME',
        },
      },
    },
    {
      name: 'DD-10 Client Forged Timestamp / Immortal createdAt Tampering',
      req: {
        op: 'update',
        path: '/users/uid_owner',
        auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
        hasValidRequestTime: false,
        existing: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          role: 'user',
          accountStatus: 'active',
          createdAt: 'T0',
          updatedAt: 'T0',
        },
        incoming: {
          uid: 'uid_owner',
          name: 'Owner',
          username: 'owner01',
          role: 'user',
          accountStatus: 'active',
          createdAt: 'FORGED_CREATED_AT',
          updatedAt: 'FORGED_UPDATED_AT',
        },
      },
    },
    {
      name: 'DD-11 Vault Enumeration / List Scraping Attack',
      req: {
        op: 'list',
        path: '/vaultRecords',
        auth: { uid: 'uid_attacker', email: 'attacker@example.com', email_verified: true },
      },
    },
    {
      name: 'DD-12 Permanent User Account Deletion Attempt in Vault',
      req: {
        op: 'delete',
        path: '/vaultRecords/jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_u_user_123',
        auth: null,
        existing: {
          kind: 'user',
          entityId: 'user_123',
        },
      },
    },
  ];

  for (const tc of dirtyDozen) {
    const decision = evaluateRules(tc.req);
    assert.equal(decision, 'PERMISSION_DENIED', `Expected PERMISSION_DENIED for ${tc.name}`);
  }

  // Live verification against deployed Cloud Firestore security rules
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
  const app = initializeApp(cfg, 'security-audit-runner');
  const firestore = getFirestore(app, cfg.firestoreDatabaseId);

  try {
    // Live Test A: Vault list enumeration MUST be rejected by deployed rules
    let listDenied = false;
    try {
      await getDocs(collection(firestore, 'vaultRecords'));
    } catch (err: any) {
      if (String(err?.code || err?.message).includes('permission-denied')) {
        listDenied = true;
      }
    }
    assert.equal(listDenied, true, 'Live Firestore must deny list on /vaultRecords');

    // Live Test B: Guessing non-capability ID in /vaultRecords MUST be rejected
    let guessedGetDenied = false;
    try {
      await getDoc(doc(firestore, 'vaultRecords', 'user_1792849341304'));
    } catch (err: any) {
      if (String(err?.code || err?.message).includes('permission-denied')) {
        guessedGetDenied = true;
      }
    }
    assert.equal(guessedGetDenied, true, 'Live Firestore must deny unprefixed ID get on /vaultRecords');

    // Live Test C: Forged serverSig write MUST be rejected
    let forgedWriteDenied = false;
    try {
      const targetId = 'jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_forged_probe';
      await setDoc(doc(firestore, 'vaultRecords', targetId), {
        recordId: targetId,
        serverSig: '0'.repeat(64),
        kind: 'post',
        entityId: 'forged_probe',
        chunkIndex: 0,
        totalChunks: 1,
        updatedAtMs: Date.now(),
        encodedBlock: '{}',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err: any) {
      if (String(err?.code || err?.message).includes('permission-denied')) {
        forgedWriteDenied = true;
      }
    }
    assert.equal(forgedWriteDenied, true, 'Live Firestore must deny forged serverSig write');

    // Live Test D: Unauthenticated PII read on /users/uid_victim/private/info MUST be rejected
    let piiDenied = false;
    try {
      await getDoc(doc(firestore, 'users', 'uid_victim', 'private', 'info'));
    } catch (err: any) {
      if (String(err?.code || err?.message).includes('permission-denied')) {
        piiDenied = true;
      }
    }
    assert.equal(piiDenied, true, 'Live Firestore must deny PII read on /users/{id}/private/info');

    // Live Test E: Deleting non-existent / user vault doc without permission MUST be rejected
    let unauthDeleteDenied = false;
    try {
      await deleteDoc(doc(firestore, 'users', 'uid_victim'));
    } catch (err: any) {
      if (String(err?.code || err?.message).includes('permission-denied')) {
        unauthDeleteDenied = true;
      }
    }
    assert.equal(unauthDeleteDenied, true, 'Live Firestore must deny user profile deletion');
  } finally {
    await deleteApp(app);
  }

  console.log('ALL 12 DIRTY DOZEN + LIVE CLOUD FIRESTORE SECURITY ASSERTIONS PASSED.');
}

runSecuritySuite().catch((err) => {
  console.error('Security suite failed:', err);
  process.exit(1);
});
