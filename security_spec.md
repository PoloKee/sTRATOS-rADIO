# Polo Energy AI Radio Platform — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Any unmatched path in Firestore is unconditionally denied (`allow read, write: if false`).
2. **PII Isolation**: User email addresses reside exclusively inside `/users/{userId}/private/info` and are readable/writable only by `isOwner(userId)` or `isAdmin()`.
3. **Anti-Privilege-Escalation**: Users creating `/users/{userId}` MUST set `role == 'listener'` and cannot modify `role` on update; admin access is determined strictly by `/admins/{uid}` document lookup or verified bootstrapped admin email (`email_verified == true`).
4. **Artist Application Integrity**: `artistApplications/{applicationId}` requires verified auth, strict document ID regex, `uid == request.auth.uid`, `status == 'pending_review'` on create, `membershipAgreementSigned == true`, server timestamps (`createdAt == request.time`), and terminal-state locking once `approved` or `rejected`.
5. **Music Submission Integrity**: `musicSubmissions/{submissionId}` requires all four rights booleans + `contractAccepted == true`, valid BPM bounds (40–240), `status` restricted to `'draft'` or `'submitted'` on create, immutable `uid`/`createdAt`/`legalSignature`/`contractHash` on update, and admin-only broadcast/rejection transitions.
6. **Zero-Trust List Queries**: Every `allow list` rule evaluates `resource.data.uid == request.auth.uid || isBootstrappedAdmin()` with zero `get()`/`exists()` reads.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Role**: `POST /users/{uid}` with `{ role: 'admin' }` -> MUST FAIL.
2. **Role Escalation Update**: `PATCH /users/{uid}` changing `role` from `'listener'` to `'admin'` -> MUST FAIL.
3. **Cross-User PII Read**: `GET /users/{otherUid}/private/info` as non-owner -> MUST FAIL.
4. **Artist Application Identity Spoof**: `POST /artistApplications/{id}` with `uid: 'victim-uid'` -> MUST FAIL.
5. **Artist Application Status Shortcutting**: `POST /artistApplications/{id}` with `status: 'approved'` -> MUST FAIL.
6. **Shadow Field Injection**: `POST /artistApplications/{id}` including ghost key `isVerified: true` -> MUST FAIL.
7. **ID Poisoning**: `POST /artistApplications/{1500-char-id}` -> MUST FAIL (`isValidId`).
8. **Client Timestamp Forgery**: `POST /artistApplications/{id}` with backdated `createdAt` (`!= request.time`) -> MUST FAIL.
9. **Terminal State Tampering**: Owner updating `artistApplications/{id}` after status is `'approved'` -> MUST FAIL.
10. **Music Submission Uncleared Rights**: `POST /musicSubmissions/{id}` with `rightsOwnership: false` or `contractAccepted: false` -> MUST FAIL.
11. **Music Submission Direct Broadcast Bypass**: `POST /musicSubmissions/{id}` with `status: 'broadcasting'` -> MUST FAIL.
12. **Unverified Admin Email Spoof**: Request with `email: 'nts4atl@gmail.com'` and `email_verified: false` -> MUST FAIL.
