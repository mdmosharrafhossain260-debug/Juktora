# Juktora Firestore Zero-Trust Security Specification (Phase 0 TDD)

## 1. Data Invariants & Master Source of Truth

1. **Global Default-Deny Safety Net**: Any path not explicitly matched in `firestore.rules` is unconditionally rejected (`allow read, write: if false;`).
2. **PII Split-Collection Isolation**: `/users/{userId}` stores strictly non-PII public profile fields (`uid`, `name`, `username`, `nickname`, `avatar`, `bio`, `role`, `accountStatus`, `createdAt`, `updatedAt`). Sensitive PII (`email`, `phone`, `location`) is isolated in `/users/{userId}/private/{infoId}` (`infoId == 'info'`) and readable ONLY by the verified owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`).
3. **Master Gate Relational Sync**: `/users/{userId}/private/{infoId}` cannot be created or updated unless the parent `/users/{userId}` document exists and its `accountStatus` is not `'banned'`.
4. **Privilege Escalation & Spoofing Prevention**:
   - Client auth custom claims are never trusted; `isAdmin()` verifies `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or the verified bootstrapped super-admin email (`mdmosharrafhossain260@gmail.com` with `request.auth.token.email_verified == true`).
   - Users creating `/users/{userId}` MUST set `role == 'user'` and `accountStatus == 'active'` (unless `isBootstrappedSuperAdmin()`).
   - Non-admins cannot mutate `role` or `accountStatus`, and once `accountStatus == 'banned'`, terminal state locking blocks all owner mutations.
5. **Temporal & Immutable Integrity**:
   - Every `create` enforces `incoming().createdAt == request.time && incoming().updatedAt == request.time`.
   - Every `update` enforces `incoming().createdAt == existing().createdAt && incoming().updatedAt == request.time` plus action-scoped `affectedKeys().hasOnly(...)` wrapped inside `isValid[Entity](incoming())`.
6. **Server Persistence Vault Hardening (`/vaultRecords/{recordId}`)**:
   - Enumeration is completely disabled (`allow list: if false;`).
   - Single-document `get`, `create`, and `update` require a 128-bit capability-prefixed `recordId` (`^jkv1_9f4b2c8e7a1d60354b8e2f91c7d40a6e_[a-zA-Z0-9_\-]{1,80}$`) and a 256-bit `serverSig` write capability, strict 10-key schema (`hasAll` + `hasOnly`), `encodedBlock.size() <= 750000`, and `request.time` timestamps.
   - **Permanent User Account Guarantee**: `allow delete` explicitly forbids deleting `kind == 'user'` or `kind == 'manifest'` (`existing().kind != 'user' && existing().kind != 'manifest'`), ensuring user accounts can never be wiped from Firestore.

---

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:

1. **DD-01 (Identity Spoofing on `/users/{userId}`)**: Authenticated user `uid_attacker` attempts to create `/users/uid_victim` with `{ uid: "uid_victim", name: "Spoof", username: "spoofed", role: "user", accountStatus: "active" }`.
2. **DD-02 (Self-Assigned Admin Escalation)**: Authenticated verified user `uid_regular` creates `/users/uid_regular` with `{ uid: "uid_regular", name: "Hacker", username: "hacker01", role: "admin", accountStatus: "active" }`.
3. **DD-03 (Unverified Admin Email Spoofing)**: Attacker with `email: "mdmosharrafhossain260@gmail.com"` and `email_verified: false` attempts to create `/admins/uid_spoof`.
4. **DD-04 (Shadow/Ghost Field Injection on Update)**: Verified owner updates `/users/uid_owner` with `{ bio: "Updated bio", isVerified: true, updatedAt: SERVER_TIMESTAMP }`.
5. **DD-05 (PII Blanket Read Leak)**: Authenticated user `uid_stranger` executes `getDoc` on `/users/uid_victim/private/info` to steal `email` and `phone`.
6. **DD-06 (Orphaned Subcollection Write Bypassing Master Gate)**: Verified user `uid_orphan` attempts to create `/users/uid_orphan/private/info` when parent `/users/uid_orphan` does not exist.
7. **DD-07 (Terminal State Escape)**: Banned user (`existing.accountStatus == 'banned'`) attempts to update their `bio` or reset `accountStatus: 'active'` on `/users/uid_banned`.
8. **DD-08 (ID Poisoning / 1.5KB Path Variable)**: Client attempts `getDoc` or `setDoc` on `/users/<1500-char-junk-id>` exceeding `maxLength: 128` or containing invalid characters.
9. **DD-09 (Value Poisoning on Allowed Update Key)**: Verified owner updates whitelisted field `bio` on `/users/uid_owner` with a 5,000-character string (exceeding `maxLength: 500`) or boolean `true`.
10. **DD-10 (Client Forged Timestamp / Immortal `createdAt` Tampering)**: Verified owner sends a past `updatedAt` timestamp instead of `request.time`, or mutates `createdAt` during an update.
11. **DD-11 (Vault Enumeration / Scraping Attack)**: Attacker runs `getDocs(collection(db, 'vaultRecords'))` (`list` query) or guesses `/vaultRecords/user_123` without capability prefix.
12. **DD-12 (Permanent Account Deletion / Unauthorized Vault Mutation)**: Attacker attempts to `deleteDoc` a `kind == 'user'` record or `setDoc` to `/vaultRecords/...` with an invalid `serverSig` or shadow field.

---

## 3. Test Runner Reference

Implemented in `/firestore.rules.test.ts`, verifying both deterministic rule invariants and live Firestore `PERMISSION_DENIED` enforcement across unauthenticated/adversarial operations.
