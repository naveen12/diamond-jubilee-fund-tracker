export type AppView =
  | 'overview'
  | 'batch-detail'
  | 'expenses'
  | 'committee-ledger'
  | 'admin-entry'
  | 'admin-approvals'
  | 'admin-reports'
  | 'auth';

export type UserRole = 'public' | 'committee' | 'admin';

export type ContributionType = 'membership' | 'donation';
export type PaymentMode = 'UPI' | 'Cash' | 'Bank Transfer';
export type ExpenseCategory = 'stage' | 'catering' | 'mementos' | 'hospitality' | 'logistics' | 'misc';

export type AppLanguage = 'en' | 'te';

export interface ContributionRecord {
  id: string;
  batch: string; // e.g. '2002-2003'
  alumnusName: string;
  maskedPhone: string;
  fullPhone?: string; // Visible ONLY to approved Committee & Admin
  contributionType: ContributionType;
  amount: number;
  paymentMode: PaymentMode;
  txnRef: string;
  paymentProofUrl?: string; // Uploaded UPI payment screenshot proof
  isAnonymous?: boolean; // Hides donor name on public views while keeping real name for Committee/Admin
  dateLabel: string;
  status: 'verified' | 'pending_deletion';
  visibility: 'public';
  createdByUid: string;
  createdByName: string;
  isSeed?: boolean;
  flagNote?: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  categoryLabel: string;
  vendor: string;
  amount: number;
  dateLabel: string;
  paidBy: string;
  invoiceNumber: string;
  receiptUrl?: string;
  status: 'active' | 'pending_deletion';
  visibility: 'public';
  createdByUid: string;
  isSeed?: boolean;
}

export interface BatchCoordinatorRecord {
  id: string;
  batch: string; // e.g. '2002-2003'
  coordinatorName: string;
  roleLabel: string; // e.g. 'Batch Captain', 'Co-Captain'
  phone: string;
  visibility: 'public';
  createdByUid: string;
  isSeed?: boolean;
}

export type WorkUpdateCategory =
  | 'campus'
  | 'stage'
  | 'printing'
  | 'catering'
  | 'logistics'
  | 'general';

export interface WorkProgressUpdateRecord {
  id: string;
  title: string;
  context: string;
  completedDate: string; // YYYY-MM-DD
  dateLabel: string; // e.g. '04 Dec 2026'
  category: WorkUpdateCategory;
  categoryLabel: string;
  imageUrls: string[];
  postedByUid: string;
  postedByName: string;
  visibility: 'public';
  createdAtMs: number;
  isSeed?: boolean;
}

export interface DeleteRequestRecord {
  id: string;
  entryType: 'contribution' | 'expense';
  targetEntryId: string;
  entrySummary: string;
  counterpartyLabel: string;
  counterpartyName: string;
  reason: string;
  requesterUid: string;
  requesterName: string;
  status: 'pending' | 'approved' | 'rejected';
  isSeed?: boolean;
}

export type VerificationMode = 'admin_approval' | 'email_otp';

export interface SignupRequestRecord {
  id: string;
  requesterUid: string;
  fullName: string;
  batch: string;
  phone: string;
  email?: string;
  otpChannel: VerificationMode;
  otpVerified: boolean;
  status: 'pending' | 'approved' | 'declined';
  isSeed?: boolean;
}

export interface BatchSummary {
  batch: string;
  displayLabel: string;
  membersCount: number;
  membershipsTotal: number;
  donationsTotal: number;
  combinedTotal: number;
  goalAmount: number;
}

export interface AppBranding {
  appName: string;
  schoolLocation: string;
  logoUrl: string;
  targetGoalAmount: number;
  eventDate: string; // YYYY-MM-DD or empty
  helplineContact: string;
  upiId: string;
  upiPayeeName: string;
  bankDetails: string;
}

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'REQUEST_DELETE'
  | 'APPROVE_DELETE'
  | 'REJECT_DELETE'
  | 'APPROVE_SIGNUP'
  | 'DECLINE_SIGNUP'
  | 'UPDATE_BRANDING'
  | 'BULK_IMPORT';

export interface AuditLogRecord {
  id: string;
  action: AuditAction;
  entityType: 'contribution' | 'expense' | 'signup' | 'branding' | 'coordinator' | 'work_update';
  entityId: string;
  summary: string;
  details: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'committee';
  timestampLabel: string;
  createdAtMs: number;
  isSeed?: boolean;
}

export interface UpiExtractionResult {
  utrNumber: string;
  amount: number | null;
  payerName: string;
  paymentApp: string;
  paymentDate: string;
  statusText: string;
  confidence: 'high' | 'medium' | 'low';
}
