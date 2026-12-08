/**
 * Diamond Jubilee Fund — Security Rules Test Specification (Dirty Dozen)
 * Verifies all 12 adversarial payloads are rejected by firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  actor: 'anonymous' | 'alumnus' | 'unverified_admin_spoof' | 'committee' | 'admin';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  ruleGateThatBlocks: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Contribution Create',
    collection: 'contributions/contrib_spoof_1',
    operation: 'create',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      batch: '2002-2003',
      alumnusName: 'Fake Entry',
      maskedPhone: '98XXXX1111',
      contributionType: 'membership',
      amount: 1000,
      paymentMode: 'UPI',
      txnRef: 'UPI-001',
      dateLabel: '07 Dec 2026',
      status: 'verified',
      visibility: 'public',
      createdByUid: 'someone_else_uid',
      createdByName: 'Other Member',
    },
    ruleGateThatBlocks: 'isValidContribution enforces data.createdByUid == request.auth.uid on create',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    collection: 'committeeMembers/attacker_uid',
    operation: 'create',
    actor: 'unverified_admin_spoof',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'attacker_uid',
      fullName: 'Spoofer',
      batch: '2002-2003',
      approvedByUid: 'attacker_uid',
    },
    ruleGateThatBlocks: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Self-Role Escalation into committeeMembers',
    collection: 'committeeMembers/alumnus_uid',
    operation: 'create',
    actor: 'alumnus',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'alumnus_uid',
      fullName: 'Self Promoter',
      batch: '2002-2003',
      approvedByUid: 'alumnus_uid',
    },
    ruleGateThatBlocks: 'match /committeeMembers/{memberId} restricts create/update/delete strictly to isAdmin()',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Contribution Create',
    collection: 'contributions/contrib_shadow_1',
    operation: 'create',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      batch: '2002-2003',
      alumnusName: 'Priya Deshmukh',
      maskedPhone: '97XXXX4512',
      contributionType: 'membership',
      amount: 1000,
      paymentMode: 'UPI',
      txnRef: 'UPI-999',
      dateLabel: '07 Dec 2026',
      status: 'verified',
      visibility: 'public',
      isApprovedByBank: true,
    },
    ruleGateThatBlocks: 'isValidContributionCreate checks data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Value Poisoning on Contribution Update',
    collection: 'contributions/contrib_1',
    operation: 'update',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      amount: -5000,
    },
    ruleGateThatBlocks: 'isValidContribution checks data.amount is number && data.amount >= 1 && data.amount <= 10000000',
  },
  {
    id: 6,
    name: 'Unauthorized Ledger Deletion by Committee Member',
    collection: 'contributions/contrib_1',
    operation: 'delete',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    ruleGateThatBlocks: 'allow delete on contributions and expenses requires isAdmin()',
  },
  {
    id: 7,
    name: 'PII Leak Attempt on Signup Requests',
    collection: 'signupRequests/signup_other',
    operation: 'get',
    actor: 'alumnus',
    expected: 'PERMISSION_DENIED',
    ruleGateThatBlocks: 'signupRequests get requires isAdmin() || isOwner(existing().requesterUid)',
  },
  {
    id: 8,
    name: 'State Shortcutting on Signup Request Create',
    collection: 'signupRequests/signup_shortcut',
    operation: 'create',
    actor: 'alumnus',
    expected: 'PERMISSION_DENIED',
    payload: {
      requesterUid: 'alumnus_uid',
      fullName: 'Shortcut User',
      batch: '2002-2003',
      phone: '+91 98765 43210',
      otpChannel: 'whatsapp',
      otpVerified: true,
      status: 'approved',
    },
    ruleGateThatBlocks: 'signupRequests create enforces incoming().status == "pending"',
  },
  {
    id: 9,
    name: 'Terminal State Tampering on Delete Request',
    collection: 'deleteRequests/del_rejected',
    operation: 'update',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'pending',
    },
    ruleGateThatBlocks: 'deleteRequests update requires isAdmin() and locks terminal states',
  },
  {
    id: 10,
    name: 'Immutable Field Mutation on Contribution Update',
    collection: 'contributions/contrib_1',
    operation: 'update',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      createdByUid: 'spoofed_uid',
    },
    ruleGateThatBlocks: 'contribution update checks incoming().createdByUid == existing().createdByUid && incoming().createdAt == existing().createdAt',
  },
  {
    id: 11,
    name: 'ID Poisoning & Oversized String Payload',
    collection: `deleteRequests/${'a'.repeat(300)}`,
    operation: 'create',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      reason: 'x'.repeat(2000),
    },
    ruleGateThatBlocks: 'isValidId(requestId) checks size <= 128 and regex; isValidDeleteRequest enforces reason.size() <= 300',
  },
  {
    id: 12,
    name: 'Orphaned Delete Request for Non-Existent Ledger Entry',
    collection: 'deleteRequests/del_orphan',
    operation: 'create',
    actor: 'committee',
    expected: 'PERMISSION_DENIED',
    payload: {
      entryType: 'contribution',
      targetEntryId: 'ghost_entry_999',
      reason: 'Duplicate entry',
    },
    ruleGateThatBlocks: 'deleteRequests create verifies existsAfter on target contribution or expense document',
  },
];
