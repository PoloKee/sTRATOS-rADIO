/**
 * Polo Energy AI Radio Platform — Firestore Security Rules Adversarial Test Suite
 * Verifies the "Dirty Dozen" payloads against firestore.rules invariants.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Role on User Create',
    operation: 'create',
    path: '/users/user_abc',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', displayName: 'Attacker', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Privilege Escalation Role Update',
    operation: 'update',
    path: '/users/user_abc',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/victim_123/private/info',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Artist Application Identity Spoofing',
    operation: 'create',
    path: '/artistApplications/app_001',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'victim_123', stageName: 'Fake', status: 'pending_review' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Artist Application Status Shortcutting',
    operation: 'create',
    path: '/artistApplications/app_002',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', stageName: 'Instant Approved', status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Artist Application',
    operation: 'create',
    path: '/artistApplications/app_003',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', stageName: 'Ghost', status: 'pending_review', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Document ID Poisoning (>128 chars)',
    operation: 'create',
    path: `/artistApplications/${'a'.repeat(160)}`,
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', stageName: 'Overflow', status: 'pending_review' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/artistApplications/app_004',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', stageName: 'Backdated', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Tampering on Approved Application',
    operation: 'update',
    path: '/artistApplications/app_approved',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { stageName: 'Tampered After Approval' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Music Submission Without Rights Clearance',
    operation: 'create',
    path: '/musicSubmissions/sub_001',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', title: 'Uncleared Track', rightsOwnership: false, contractAccepted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Music Submission Direct Broadcast Bypass',
    operation: 'create',
    path: '/musicSubmissions/sub_002',
    auth: { uid: 'user_abc', email: 'artist@example.com', email_verified: true },
    payload: { uid: 'user_abc', title: 'Self Airplay', status: 'broadcasting' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Admin Email Spoof Attack',
    operation: 'list',
    path: '/artistApplications',
    auth: { uid: 'spoof_uid', email: 'nts4atl@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
];
