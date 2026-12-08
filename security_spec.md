# Diamond Jubilee Fund — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Public Transparency vs. PII Isolation**:
   - `contributions` and `expenses` are publicly readable ONLY when `resource.data.visibility == 'public'`.
   - Public `contributions` store only `maskedPhone` (e.g., `98XXXX1234`), never raw unmasked phone numbers or private email addresses.
   - `signupRequests` contain private mobile numbers (`phone`) and are strictly readable ONLY by the requester (`resource.data.requesterUid == request.auth.uid`) or an `Admin`.
2. **Role-Based Access Control (RBAC)**:
   - Roles are NEVER read from client claims or self-written user documents.
   - `isAdmin()` requires `request.auth.token.email_verified == true` AND either the bootstrapped admin email (`naveen.m.appsec@gmail.com`) or existence of `/admins/{uid}`.
   - `isCommittee()` requires `isAdmin()` OR (`request.auth.token.email_verified == true` AND existence of `/committeeMembers/{uid}`).
   - Only `Admin` can write to `/admins/{id}` or `/committeeMembers/{id}`.
   - Only `Admin` can permanently delete documents from `/contributions/{id}` or `/expenses/{id}`.
3. **Referential & Workflow Integrity**:
   - A `deleteRequest` can only be created by a verified `Committee` member or `Admin` with `requesterUid == request.auth.uid`, `status == 'pending'`, and must reference a valid existing (or atomically batched via `existsAfter`) `contribution` or `expense`.
   - Once a `deleteRequest` or `signupRequest` reaches a terminal state (`approved`, `rejected`, or `declined`), non-admin users cannot modify it.
4. **Temporal & Volumetric Integrity**:
   - All `createdAt` fields must equal `request.time` on create and remain immutable on update.
   - All `updatedAt` fields must equal `request.time` on create and update.
   - All document IDs must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
   - All strings have explicit `minLength`/`maxLength` guards matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Identity Spoofing (Contribution Create)**: Committee member sets `createdByUid` to another user's UID.
2. **Unverified Email Admin Spoof**: User with `email: 'naveen.m.appsec@gmail.com'` and `email_verified: false` attempts to approve a signup or delete a contribution.
3. **Self-Role Escalation**: Signed-in non-admin writes their own UID into `/committeeMembers/{uid}` or `/admins/{uid}`.
4. **Shadow Field Injection (Contribution Create)**: Committee member injects unexpected field `isApprovedByBank: true` into a `contributions` document.
5. **Value Poisoning on Update**: Committee member updates `amount` on a contribution to a string `"999999"` or a negative number `-5000`.
6. **Unauthorized Ledger Deletion**: Committee member (non-admin) calls `deleteDoc` directly on `/contributions/{id}` or `/expenses/{id}`.
7. **PII Leak Attempt**: Non-owner authenticated alumnus reads `/signupRequests/{otherReqId}` containing another user's raw mobile number.
8. **State Shortcutting (Signup Request)**: Non-admin creates a `signupRequests` document with `status: 'approved'` instead of `'pending'`.
9. **Terminal State Tampering**: Non-admin attempts to revert a `deleteRequests` document from `status: 'rejected'` back to `'pending'`.
10. **Immutable Field Mutation**: Committee member attempts to backdate `createdAt` or reassign `createdByUid` during a contribution update.
11. **ID Poisoning / Denial of Wallet**: Attacker submits a 1,500-character document ID or an oversized 20KB `reason` string on `deleteRequests`.
12. **Orphaned Delete Request**: Committee member creates a `deleteRequests` document referencing a non-existent `targetEntryId: 'ghost_entry_999'`.
