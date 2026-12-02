/**
 * GrowWell Baby Care — Firestore Security Rules Adversarial Specification
 * Documents and verifies the Dirty Dozen payloads against our Eight-Pillar rules.
 */

export interface DirtyDozenScenario {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const dirtyDozenPayloads: DirtyDozenScenario[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    operation: 'get',
    path: 'babies/baby_1',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    operation: 'create',
    path: 'babies/baby_1',
    auth: { uid: 'parent_a', email_verified: false },
    payload: { ownerId: 'parent_a', name: 'Aarav' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Baby Create',
    operation: 'create',
    path: 'babies/baby_1',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { ownerId: 'parent_b', name: 'Aarav' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection on User Profile',
    operation: 'create',
    path: 'users/parent_a',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { uid: 'parent_a', displayName: 'Parent A', email: 'a@example.com', role: 'admin', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Blanket User List Scraping',
    operation: 'list',
    path: 'users',
    auth: { uid: 'parent_a', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-Tenant Baby List Without Owner Filter',
    operation: 'list',
    path: 'babies',
    auth: { uid: 'parent_a', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Subcollection Write',
    operation: 'create',
    path: 'babies/nonexistent_baby/vaccinations/vax_1',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { ownerId: 'parent_a', babyId: 'nonexistent_baby', vaccineName: 'BCG' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-Tenant Subcollection Hijack',
    operation: 'create',
    path: 'babies/baby_of_parent_a/growthRecords/g_1',
    auth: { uid: 'parent_b', email_verified: true },
    payload: { ownerId: 'parent_b', babyId: 'baby_of_parent_a', weightKg: 4.5 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Owner Transfer Attack',
    operation: 'update',
    path: 'babies/baby_of_parent_a',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { ownerId: 'parent_b' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path Variable Poisoning',
    operation: 'create',
    path: 'babies/invalid$id!bad',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { ownerId: 'parent_a', name: 'Test' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value and Bounds Poisoning',
    operation: 'update',
    path: 'babies/baby_of_parent_a/growthRecords/g_1',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { weightKg: -50, notes: 'x'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Timestamp Forgery',
    operation: 'create',
    path: 'babies/baby_1',
    auth: { uid: 'parent_a', email_verified: true },
    payload: { ownerId: 'parent_a', name: 'Aarav', createdAt: '1999-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
