# GrowWell Baby Care — Security Specification & Invariants

## 1. Data Invariants
1. **User PII Isolation**: `/users/{userId}` can only be read (`get`) or written by `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`). Collection-wide `list` on `/users` is strictly denied.
2. **Baby Ownership**: Every `/babies/{babyId}` document must bind `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on updates. Queries (`list`) must evaluate `resource.data.ownerId == request.auth.uid`.
3. **Master Gate on Subcollections**: Every subcollection (`/vaccinations`, `/growthRecords`, `/wellnessLogs`, `/milestones`) under `/babies/{babyId}` must verify both parent ownership via `get(/databases/$(database)/documents/babies/$(babyId)).data.ownerId == request.auth.uid` on single-document operations (`get`, `create`, `update`, `delete`) and `resource.data.ownerId == request.auth.uid` on `list` queries (avoiding O(n) `get()` calls in `list`).
4. **Strict Schema & Bounds**: Every write validates exact required and allowed keys (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update), valid enum values, numeric bounds, regex-checked IDs and dates, and `request.time` server timestamps for `createdAt` and `updatedAt`.
5. **Immutable Lineage**: `createdAt`, `ownerId`, and `babyId` (and `uid` on UserProfile) can never change after creation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Anonymous request to `GET /babies/baby_1` without `request.auth`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting `CREATE /babies/baby_1`.
3. **Identity Spoofing on Baby Create**: User `uid_A` creating `/babies/baby_1` with `ownerId: "uid_B"`.
4. **Shadow / Ghost Field Injection**: User `uid_A` creating `/users/uid_A` with extra field `isAdmin: true` or `role: "admin"`.
5. **Blanket User List Scraping**: User `uid_A` executing `LIST /users` to enumerate parent emails.
6. **Cross-Tenant Baby List Scraping**: User `uid_A` executing `LIST /babies` without `where('ownerId', '==', 'uid_A')`.
7. **Orphaned Subcollection Write**: User `uid_A` creating `/babies/nonexistent_baby/vaccinations/v1` (parent does not exist).
8. **Cross-Tenant Subcollection Hijack**: User `uid_B` creating `/babies/baby_of_A/growthRecords/g1` even if `ownerId` in payload is set to `uid_B`.
9. **Owner Transfer Attack**: User `uid_A` updating `/babies/baby_1` to change `ownerId` to `uid_B`.
10. **Path Variable Poisoning**: User `uid_A` writing `/babies/invalid$id!with/../../chars` or >128 char document ID.
11. **Value / Type Poisoning**: User `uid_A` updating `/babies/baby_1/growthRecords/g1` with `weightKg: -50` or `notes` of 10,000 characters.
12. **Timestamp Forgery**: User `uid_A` creating `/babies/baby_1` with a backdated client timestamp instead of `request.time`.
