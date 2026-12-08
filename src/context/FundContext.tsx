import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ARCHIVE_TOTALS_BASELINE,
  AVAILABLE_BATCHES,
  BASELINE_BATCH_ARCHIVE,
  EXPENSE_CATEGORIES,
  formatBatchDisplay,
  formatINR,
  formatTodayLabel,
  maskPhoneNumber,
  SEED_BATCH_COORDINATORS,
  SEED_CONTRIBUTIONS,
  SEED_DELETE_REQUESTS,
  SEED_EXPENSES,
  SEED_SIGNUP_REQUESTS,
  SEED_WORK_UPDATES,
  WORK_UPDATE_CATEGORIES,
} from '../data/seedData';
import type {
  AppBranding,
  AuditAction,
  AuditLogRecord,
  BatchCoordinatorRecord,
  BatchSummary,
  ContributionRecord,
  ContributionType,
  DeleteRequestRecord,
  ExpenseCategory,
  ExpenseRecord,
  PaymentMode,
  SignupRequestRecord,
  UserRole,
  VerificationMode,
  WorkProgressUpdateRecord,
  WorkUpdateCategory,
} from '../types';

import {
  apiRequest,
  isFastApiConfigured,
  isSafeLogoUrl,
  isValidUpiId,
  setApiAccessToken,
  supabase,
} from '../lib/supabase';

export const DEFAULT_APP_BRANDING: AppBranding = {
  appName: 'Diamond Jubilee Fund (1966–2026)',
  schoolLocation: 'Alumni Association • 1966–2026',
  logoUrl: '',
  targetGoalAmount: 500000,
  eventDate: '2026-12-20',
  helplineContact: '+91 98204 00001',
  upiId: 'jubileefund1966@sbi',
  upiPayeeName: 'Diamond Jubilee Alumni Fund',
  bankDetails: 'SBI Main Branch • A/C: 41209876543 • IFSC: SBIN0000454',
};

export interface NewContributionInput {
  batch: string;
  alumnusName: string;
  rawPhone: string;
  contributionType: ContributionType;
  amount: number;
  paymentMode: PaymentMode;
  txnRef: string;
  paymentProofUrl?: string;
  isAnonymous?: boolean;
}

export interface NewBatchCoordinatorInput {
  batch: string;
  coordinatorName: string;
  roleLabel: string;
  phone: string;
}

export interface NewWorkUpdateInput {
  title: string;
  context: string;
  completedDate: string; // YYYY-MM-DD
  category: WorkUpdateCategory;
  imageUrls: string[];
}

export interface NewExpenseInput {
  title: string;
  category: ExpenseCategory;
  vendor: string;
  amount: number;
  paidBy: string;
  invoiceNumber: string;
  receiptUrl?: string;
}

export interface NewSignupInput {
  fullName: string;
  batch: string;
  phone: string;
  email?: string;
  password?: string;
  otpCode?: string;
  otpChannel: VerificationMode;
}

interface FundContextValue {
  user: User | null;
  authReady: boolean;
  role: UserRole;
  isCommitteeOrAdmin: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  contributions: ContributionRecord[];
  expenses: ExpenseRecord[];
  deleteRequests: DeleteRequestRecord[];
  signupRequests: SignupRequestRecord[];
  auditLogs: AuditLogRecord[];
  batchCoordinators: BatchCoordinatorRecord[];
  workUpdates: WorkProgressUpdateRecord[];
  batches: BatchSummary[];

  totals: {
    membershipsTotal: number;
    membershipsCount: number;
    donationsTotal: number;
    donationsCount: number;
    expensesTotal: number;
    expensesCount: number;
    netBalance: number;
  };
  pendingApprovalsCount: number;

  addContribution: (input: NewContributionInput) => Promise<ContributionRecord>;
  bulkAddContributions: (items: NewContributionInput[]) => Promise<{ importedCount: number; skippedDuplicates: number }>;
  updateContribution: (id: string, updates: Partial<ContributionRecord>) => Promise<void>;
  addExpense: (input: NewExpenseInput) => Promise<ExpenseRecord>;
  updateExpense: (id: string, updates: Partial<ExpenseRecord>) => Promise<void>;
  addBatchCoordinator: (input: NewBatchCoordinatorInput) => Promise<BatchCoordinatorRecord>;
  deleteBatchCoordinator: (id: string) => Promise<void>;
  addWorkUpdate: (input: NewWorkUpdateInput) => Promise<WorkProgressUpdateRecord>;
  deleteWorkUpdate: (id: string) => Promise<void>;
  directDeleteEntry: (entryType: 'contribution' | 'expense', entryId: string) => Promise<void>;
  submitDeleteRequest: (
    entryType: 'contribution' | 'expense',
    entryId: string,
    reason: string
  ) => Promise<void>;
  resolveDeleteRequest: (requestId: string, action: 'approve' | 'reject') => Promise<void>;
  sendEmailOtpCode: (email: string, purpose: 'REGISTER' | 'RESET_PASSWORD') => Promise<void>;
  loginWithMobilePassword: (mobile: string, password: string) => Promise<boolean>;
  resetPasswordWithEmailOtp: (email: string, otpCode: string, newPassword: string) => Promise<void>;
  submitSignupRequest: (input: NewSignupInput) => Promise<void>;
  resolveSignupRequest: (requestId: string, action: 'approve' | 'decline') => Promise<void>;

  findDuplicateMembership: (rawPhone: string) => ContributionRecord | undefined;
  findDuplicateUtr: (txnRef: string) => ContributionRecord | undefined;

  branding: AppBranding;
  updateBranding: (next: AppBranding) => Promise<void>;

  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const FundContext = createContext<FundContextValue | null>(null);

const SEED_AUDIT_LOGS: AuditLogRecord[] = [
  {
    id: 'seed_audit_1',
    action: 'CREATE',
    entityType: 'contribution',
    entityId: 'seed_contrib_priya',
    summary: 'Logged ₹25,000 Event Donation — Priya Kulkarni (2002-03)',
    details: 'Mode: Bank Transfer • Ref: NEFT-88412093',
    actorUid: 'seed_admin',
    actorName: 'Suresh Deshpande (Treasurer)',
    actorRole: 'admin',
    timestampLabel: '03 Dec 2026, 04:15 PM',
    createdAtMs: 1764778500000,
    isSeed: true,
  },
  {
    id: 'seed_audit_2',
    action: 'CREATE',
    entityType: 'expense',
    entityId: 'seed_exp_sound',
    summary: 'Logged ₹45,000 Expense — Sound System & LED Wall',
    details: 'Vendor: Apex Audio Visuals • Inv: INV-2026-041',
    actorUid: 'seed_comm',
    actorName: 'Rohan Deshmukh (Committee)',
    actorRole: 'committee',
    timestampLabel: '02 Dec 2026, 11:30 AM',
    createdAtMs: 1764675000000,
    isSeed: true,
  },
];

function formatAuditTimestamp(): string {
  const now = new Date();
  const datePart = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

function normalizePhoneDigits(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function makeValidDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function FundProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('public');

  const [cloudContributions, setCloudContributions] = useState<ContributionRecord[]>([]);
  const [cloudExpenses, setCloudExpenses] = useState<ExpenseRecord[]>([]);
  const [cloudDeleteRequests, setCloudDeleteRequests] = useState<DeleteRequestRecord[]>([]);
  const [cloudSignupRequests, setCloudSignupRequests] = useState<SignupRequestRecord[]>([]);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditLogRecord[]>([]);
  const [cloudCoordinators, setCloudCoordinators] = useState<BatchCoordinatorRecord[]>([]);
  const [cloudWorkUpdates, setCloudWorkUpdates] = useState<WorkProgressUpdateRecord[]>([]);

  // Local overrides for baseline seed records when modified during an active session
  const [seedContributionOverrides, setSeedContributionOverrides] = useState<
    Record<string, Partial<ContributionRecord> | 'deleted'>
  >({});
  const [seedExpenseOverrides, setSeedExpenseOverrides] = useState<
    Record<string, Partial<ExpenseRecord> | 'deleted'>
  >({});
  const [seedCoordinatorDeleted, setSeedCoordinatorDeleted] = useState<Record<string, true>>({});
  const [seedWorkUpdateDeleted, setSeedWorkUpdateDeleted] = useState<Record<string, true>>({});
  const [seedDeleteReqStatus, setSeedDeleteReqStatus] = useState<
    Record<string, 'approved' | 'rejected'>
  >({});
  const [seedSignupReqStatus, setSeedSignupReqStatus] = useState<
    Record<string, 'approved' | 'declined'>
  >({});
  const [localExtraDeleteReqs, setLocalExtraDeleteReqs] = useState<DeleteRequestRecord[]>([]);
  const [localAuditLogs, setLocalAuditLogs] = useState<AuditLogRecord[]>([]);
  const [localReceiptUrls, setLocalReceiptUrls] = useState<Record<string, string>>({});
  const [localProofUrls, setLocalProofUrls] = useState<Record<string, string>>({});
  const [localFullPhones, setLocalFullPhones] = useState<Record<string, string>>({});
  const [branding, setBranding] = useState<AppBranding>(DEFAULT_APP_BRANDING);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // 1. Auth & RBAC resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setRole('public');
        setAuthReady(true);
        return;
      }

      try {
        if (nextUser.emailVerified && nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
          setRole('admin');
          setAuthReady(true);
          return;
        }

        // Check /admins/{uid}
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        if (adminSnap.exists()) {
          setRole('admin');
          setAuthReady(true);
          return;
        }

        // Check /committeeMembers/{uid}
        const commSnap = await getDoc(doc(db, 'committeeMembers', nextUser.uid));
        if (commSnap.exists()) {
          setRole('committee');
          setAuthReady(true);
          return;
        }

        setRole('public');
      } catch {
        setRole('public');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // 2. Public transparent collections (explicitly filtered by visibility == 'public' + limit)
  useEffect(() => {
    const contribQuery = query(
      collection(db, 'contributions'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const unsubContrib = onSnapshot(
      contribQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
            return {
              ts,
              record: {
                id: d.id,
                batch: String(data.batch || '2002-2003'),
                alumnusName: String(data.alumnusName || ''),
                maskedPhone: String(data.maskedPhone || ''),
                contributionType: data.contributionType === 'donation' ? 'donation' : 'membership',
                amount: Number(data.amount || 0),
                paymentMode: (data.paymentMode as PaymentMode) || 'UPI',
                txnRef: String(data.txnRef || ''),
                paymentProofUrl:
                  typeof data.paymentProofUrl === 'string' ? data.paymentProofUrl : undefined,
                isAnonymous: Boolean(data.isAnonymous),
                dateLabel: String(data.dateLabel || ''),
                status: data.status === 'pending_deletion' ? 'pending_deletion' : 'verified',
                visibility: 'public',
                createdByUid: String(data.createdByUid || ''),
                createdByName: String(data.createdByName || ''),
                isSeed: false,
              } as ContributionRecord,
            };
          })
          .sort((a, b) => b.ts - a.ts)
          .map((item) => item.record);
        setCloudContributions(rows);
      },
      (err) => {
        console.warn('Public contributions listener warning:', err.message);
      }
    );

    const expenseQuery = query(
      collection(db, 'expenses'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const unsubExpense = onSnapshot(
      expenseQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
            return {
              ts,
              record: {
                id: d.id,
                title: String(data.title || ''),
                category: (data.category as ExpenseCategory) || 'logistics',
                categoryLabel: String(data.categoryLabel || 'Logistics'),
                vendor: String(data.vendor || ''),
                amount: Number(data.amount || 0),
                dateLabel: String(data.dateLabel || ''),
                paidBy: String(data.paidBy || ''),
                invoiceNumber: String(data.invoiceNumber || ''),
                receiptUrl: typeof data.receiptUrl === 'string' ? data.receiptUrl : undefined,
                status: data.status === 'pending_deletion' ? 'pending_deletion' : 'active',
                visibility: 'public',
                createdByUid: String(data.createdByUid || ''),
                isSeed: false,
              } as ExpenseRecord,
            };
          })
          .sort((a, b) => b.ts - a.ts)
          .map((item) => item.record);
        setCloudExpenses(rows);
      },
      (err) => {
        console.warn('Public expenses listener warning:', err.message);
      }
    );

    const unsubBranding = onSnapshot(
      doc(db, 'appSettings', 'branding'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const rawLogo = typeof data.logoUrl === 'string' ? data.logoUrl : '';
        setBranding({
          appName:
            typeof data.appName === 'string' && data.appName.trim().length >= 2
              ? data.appName.trim()
              : DEFAULT_APP_BRANDING.appName,
          schoolLocation:
            typeof data.schoolLocation === 'string'
              ? data.schoolLocation.trim()
              : DEFAULT_APP_BRANDING.schoolLocation,
          logoUrl: isSafeLogoUrl(rawLogo) ? rawLogo : '',
          targetGoalAmount:
            typeof data.targetGoalAmount === 'number' && data.targetGoalAmount >= 1000
              ? Math.round(data.targetGoalAmount)
              : DEFAULT_APP_BRANDING.targetGoalAmount,
          eventDate:
            typeof data.eventDate === 'string'
              ? data.eventDate.trim()
              : DEFAULT_APP_BRANDING.eventDate,
          helplineContact:
            typeof data.helplineContact === 'string'
              ? data.helplineContact.trim()
              : DEFAULT_APP_BRANDING.helplineContact,
          upiId:
            typeof data.upiId === 'string' ? data.upiId.trim() : DEFAULT_APP_BRANDING.upiId,
          upiPayeeName:
            typeof data.upiPayeeName === 'string'
              ? data.upiPayeeName.trim()
              : DEFAULT_APP_BRANDING.upiPayeeName,
          bankDetails:
            typeof data.bankDetails === 'string'
              ? data.bankDetails.trim()
              : DEFAULT_APP_BRANDING.bankDetails,
        });
      },
      (err) => {
        console.warn('Public branding listener warning:', err.message);
      }
    );

    const coordQuery = query(
      collection(db, 'batchCoordinators'),
      where('visibility', '==', 'public'),
      limit(80)
    );
    const unsubCoords = onSnapshot(
      coordQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
            return {
              ts,
              record: {
                id: d.id,
                batch: String(data.batch || '2002-2003'),
                coordinatorName: String(data.coordinatorName || ''),
                roleLabel: String(data.roleLabel || 'Batch Captain'),
                phone: String(data.phone || ''),
                visibility: 'public',
                createdByUid: String(data.createdByUid || ''),
                isSeed: false,
              } as BatchCoordinatorRecord,
            };
          })
          .sort((a, b) => b.ts - a.ts)
          .map((item) => item.record);
        setCloudCoordinators(rows);
      },
      (err) => {
        console.warn('Public batch coordinators listener warning:', err.message);
      }
    );

    const workQuery = query(
      collection(db, 'workUpdates'),
      where('visibility', '==', 'public'),
      limit(40)
    );
    const unsubWork = onSnapshot(
      workQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
            const rawImgs = Array.isArray(data.imageUrls)
              ? data.imageUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
              : [];
            return {
              id: d.id,
              title: String(data.title || ''),
              context: String(data.context || ''),
              completedDate: String(data.completedDate || ''),
              dateLabel: String(data.dateLabel || ''),
              category: (data.category as WorkUpdateCategory) || 'general',
              categoryLabel: String(data.categoryLabel || 'General Milestone'),
              imageUrls: rawImgs,
              postedByUid: String(data.postedByUid || ''),
              postedByName: String(data.postedByName || 'Committee Member'),
              visibility: 'public',
              createdAtMs: ts,
              isSeed: false,
            } as WorkProgressUpdateRecord;
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCloudWorkUpdates(rows);
      },
      (err) => {
        console.warn('Public work updates listener warning:', err.message);
      }
    );

    return () => {
      unsubContrib();
      unsubExpense();
      unsubBranding();
      unsubCoords();
      unsubWork();
    };
  }, []);

  // Keep browser tab title synchronized with Admin-configured application name
  useEffect(() => {
    document.title = branding.schoolLocation
      ? `${branding.appName} — ${branding.schoolLocation}`
      : branding.appName;
  }, [branding.appName, branding.schoolLocation]);

  // 3. Authenticated RBAC listeners (deleteRequests & signupRequests)
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setCloudDeleteRequests([]);
      setCloudSignupRequests([]);
      return;
    }

    const unsubs: (() => void)[] = [];

    if (role === 'admin' || role === 'committee') {
      const delQuery =
        role === 'admin'
          ? query(collection(db, 'deleteRequests'), orderBy('createdAt', 'desc'), limit(50))
          : query(
              collection(db, 'deleteRequests'),
              where('requesterUid', '==', uid),
              limit(50)
            );
      const unsubDel = onSnapshot(
        delQuery,
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
              return {
                ts,
                record: {
                  id: d.id,
                  entryType: data.entryType === 'expense' ? 'expense' : 'contribution',
                  targetEntryId: String(data.targetEntryId || ''),
                  entrySummary: String(data.entrySummary || ''),
                  counterpartyLabel: String(data.counterpartyLabel || 'Donor'),
                  counterpartyName: String(data.counterpartyName || ''),
                  reason: String(data.reason || ''),
                  requesterUid: String(data.requesterUid || ''),
                  requesterName: String(data.requesterName || ''),
                  status: (data.status as DeleteRequestRecord['status']) || 'pending',
                  isSeed: false,
                } as DeleteRequestRecord,
              };
            })
            .sort((a, b) => b.ts - a.ts)
            .map((item) => item.record);
          setCloudDeleteRequests(rows);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'deleteRequests');
        }
      );
      unsubs.push(unsubDel);
    }

    const signupQuery =
      role === 'admin'
        ? query(collection(db, 'signupRequests'), orderBy('createdAt', 'desc'), limit(50))
        : query(
            collection(db, 'signupRequests'),
            where('requesterUid', '==', uid),
            limit(20)
          );

    const unsubSignup = onSnapshot(
      signupQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
            return {
              ts,
              record: {
                id: d.id,
                requesterUid: String(data.requesterUid || ''),
                fullName: String(data.fullName || ''),
                batch: String(data.batch || '2002-2003'),
                phone: String(data.phone || ''),
                email: typeof data.email === 'string' && data.email.trim() ? data.email.trim() : undefined,
                otpChannel: data.otpChannel === 'email_otp' ? 'email_otp' : 'admin_approval',
                otpVerified: Boolean(data.otpVerified),
                status: (data.status as SignupRequestRecord['status']) || 'pending',
                isSeed: false,
              } as SignupRequestRecord,
            };
          })
          .sort((a, b) => b.ts - a.ts)
          .map((item) => item.record);
        setCloudSignupRequests(rows);
      },
      (err) => {
        console.warn('Signup requests listener warning:', err.message);
      }
    );
    unsubs.push(unsubSignup);

    if (role === 'admin') {
      const auditQuery = query(
        collection(db, 'auditLogs'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );
      const unsubAudit = onSnapshot(
        auditQuery,
        (snap) => {
          const rows = snap.docs.map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
            return {
              id: d.id,
              action: (data.action as AuditAction) || 'UPDATE',
              entityType: (data.entityType as AuditLogRecord['entityType']) || 'contribution',
              entityId: String(data.entityId || ''),
              summary: String(data.summary || ''),
              details: String(data.details || ''),
              actorUid: String(data.actorUid || ''),
              actorName: String(data.actorName || 'Committee Member'),
              actorRole: data.actorRole === 'admin' ? 'admin' : 'committee',
              timestampLabel: String(data.timestampLabel || ''),
              createdAtMs: ts,
              isSeed: false,
            } as AuditLogRecord;
          });
          setCloudAuditLogs(rows);
        },
        (err) => {
          console.warn('Audit logs listener warning:', err.message);
        }
      );
      unsubs.push(unsubAudit);
    } else {
      setCloudAuditLogs([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, role]);

  // Merge cloud + baseline seed records cleanly
  const contributions = useMemo(() => {
    const cloudIds = new Set(cloudContributions.map((c) => c.id));
    const enrichedCloud = cloudContributions.map((c) => {
      const withPhone = localFullPhones[c.id] ? { ...c, fullPhone: localFullPhones[c.id] } : c;
      return localProofUrls[c.id] && !withPhone.paymentProofUrl
        ? { ...withPhone, paymentProofUrl: localProofUrls[c.id] }
        : withPhone;
    });
    const filteredSeeds: ContributionRecord[] = [];
    for (const s of SEED_CONTRIBUTIONS) {
      if (cloudIds.has(s.id)) continue;
      const override = seedContributionOverrides[s.id];
      if (override === 'deleted') continue;
      filteredSeeds.push(override ? { ...s, ...override } : s);
    }
    return [...enrichedCloud, ...filteredSeeds];
  }, [cloudContributions, localFullPhones, localProofUrls, seedContributionOverrides]);

  const expenses = useMemo(() => {
    const cloudIds = new Set(cloudExpenses.map((e) => e.id));
    const enrichedCloud = cloudExpenses.map((e) =>
      localReceiptUrls[e.id] && !e.receiptUrl ? { ...e, receiptUrl: localReceiptUrls[e.id] } : e
    );
    const filteredSeeds: ExpenseRecord[] = [];
    for (const s of SEED_EXPENSES) {
      if (cloudIds.has(s.id)) continue;
      const override = seedExpenseOverrides[s.id];
      if (override === 'deleted') continue;
      filteredSeeds.push(override ? { ...s, ...override } : s);
    }
    return [...enrichedCloud, ...filteredSeeds];
  }, [cloudExpenses, localReceiptUrls, seedExpenseOverrides]);

  const deleteRequests = useMemo(() => {
    const cloudIds = new Set(cloudDeleteRequests.map((r) => r.id));
    const mergedSeeds = SEED_DELETE_REQUESTS.filter((s) => !cloudIds.has(s.id)).map((s) =>
      seedDeleteReqStatus[s.id] ? { ...s, status: seedDeleteReqStatus[s.id] } : s
    );
    return [...cloudDeleteRequests, ...localExtraDeleteReqs, ...mergedSeeds];
  }, [cloudDeleteRequests, localExtraDeleteReqs, seedDeleteReqStatus]);

  const signupRequests = useMemo(() => {
    const cloudIds = new Set(cloudSignupRequests.map((r) => r.id));
    const mergedSeeds = SEED_SIGNUP_REQUESTS.filter((s) => !cloudIds.has(s.id)).map((s) =>
      seedSignupReqStatus[s.id] ? { ...s, status: seedSignupReqStatus[s.id] } : s
    );
    return [...cloudSignupRequests, ...mergedSeeds];
  }, [cloudSignupRequests, seedSignupReqStatus]);

  const auditLogs = useMemo(() => {
    const seen = new Set<string>();
    const combined: AuditLogRecord[] = [];
    for (const item of [...cloudAuditLogs, ...localAuditLogs, ...SEED_AUDIT_LOGS]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [cloudAuditLogs, localAuditLogs]);

  const batchCoordinators = useMemo(() => {
    const cloudIds = new Set(cloudCoordinators.map((c) => c.id));
    const filteredSeeds = SEED_BATCH_COORDINATORS.filter(
      (s) => !cloudIds.has(s.id) && !seedCoordinatorDeleted[s.id]
    );
    return [...cloudCoordinators, ...filteredSeeds].sort((a, b) => b.batch.localeCompare(a.batch));
  }, [cloudCoordinators, seedCoordinatorDeleted]);

  const workUpdates = useMemo(() => {
    const cloudIds = new Set(cloudWorkUpdates.map((w) => w.id));
    const filteredSeeds = SEED_WORK_UPDATES.filter(
      (s) => !cloudIds.has(s.id) && !seedWorkUpdateDeleted[s.id]
    );
    return [...cloudWorkUpdates, ...filteredSeeds].sort((a, b) => {
      const dateCmp = (b.completedDate || '').localeCompare(a.completedDate || '');
      if (dateCmp !== 0) return dateCmp;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [cloudWorkUpdates, seedWorkUpdateDeleted]);

  // Compute live KPIs combining archive baseline + net deltas from live Firestore & seed edits
  const totals = useMemo(() => {
    let membershipsDelta = 0;
    let membershipsCountDelta = 0;
    let donationsDelta = 0;
    let donationsCountDelta = 0;

    // Added live Firestore contributions
    for (const c of cloudContributions) {
      if (c.contributionType === 'membership') {
        membershipsDelta += c.amount;
        membershipsCountDelta += 1;
      } else {
        donationsDelta += c.amount;
        donationsCountDelta += 1;
      }
    }

    // Account for deleted/edited baseline seeds
    for (const s of SEED_CONTRIBUTIONS) {
      const ov = seedContributionOverrides[s.id];
      if (ov === 'deleted') {
        if (s.contributionType === 'membership') {
          membershipsDelta -= s.amount;
          membershipsCountDelta -= 1;
        } else {
          donationsDelta -= s.amount;
          donationsCountDelta -= 1;
        }
      } else if (ov && typeof ov.amount === 'number') {
        const diff = ov.amount - s.amount;
        if (s.contributionType === 'membership') membershipsDelta += diff;
        else donationsDelta += diff;
      }
    }

    let expensesDelta = 0;
    let expensesCountDelta = 0;
    for (const e of cloudExpenses) {
      expensesDelta += e.amount;
      expensesCountDelta += 1;
    }
    for (const s of SEED_EXPENSES) {
      const ov = seedExpenseOverrides[s.id];
      if (ov === 'deleted') {
        expensesDelta -= s.amount;
        expensesCountDelta -= 1;
      } else if (ov && typeof ov.amount === 'number') {
        expensesDelta += ov.amount - s.amount;
      }
    }

    const membershipsTotal = Math.max(0, ARCHIVE_TOTALS_BASELINE.membershipsTotal + membershipsDelta);
    const membershipsCount = Math.max(0, ARCHIVE_TOTALS_BASELINE.membershipsCount + membershipsCountDelta);
    const donationsTotal = Math.max(0, ARCHIVE_TOTALS_BASELINE.donationsTotal + donationsDelta);
    const donationsCount = Math.max(0, ARCHIVE_TOTALS_BASELINE.donationsCount + donationsCountDelta);
    const expensesTotal = Math.max(0, ARCHIVE_TOTALS_BASELINE.expensesTotal + expensesDelta);
    const expensesCount = Math.max(0, ARCHIVE_TOTALS_BASELINE.expensesCount + expensesCountDelta);
    const netBalance = membershipsTotal + donationsTotal - expensesTotal;

    return {
      membershipsTotal,
      membershipsCount,
      donationsTotal,
      donationsCount,
      expensesTotal,
      expensesCount,
      netBalance,
    };
  }, [cloudContributions, cloudExpenses, seedContributionOverrides, seedExpenseOverrides]);

  // Compute batch-wise leaderboard dynamically
  const batches = useMemo<BatchSummary[]>(() => {
    const map = new Map<
      string,
      { membersCount: number; membershipsTotal: number; donationsTotal: number; goalAmount: number }
    >();

    for (const [b, vals] of Object.entries(BASELINE_BATCH_ARCHIVE)) {
      map.set(b, { ...vals });
    }

    // Apply live cloud additions
    for (const c of cloudContributions) {
      const existing = map.get(c.batch) ?? {
        membersCount: 0,
        membershipsTotal: 0,
        donationsTotal: 0,
        goalAmount: 40000,
      };
      if (c.contributionType === 'membership') {
        existing.membersCount += 1;
        existing.membershipsTotal += c.amount;
      } else {
        existing.donationsTotal += c.amount;
      }
      map.set(c.batch, existing);
    }

    // Apply seed deletions/edits
    for (const s of SEED_CONTRIBUTIONS) {
      const ov = seedContributionOverrides[s.id];
      if (!ov) continue;
      const existing = map.get(s.batch);
      if (!existing) continue;
      if (ov === 'deleted') {
        if (s.contributionType === 'membership') {
          existing.membersCount = Math.max(0, existing.membersCount - 1);
          existing.membershipsTotal = Math.max(0, existing.membershipsTotal - s.amount);
        } else {
          existing.donationsTotal = Math.max(0, existing.donationsTotal - s.amount);
        }
      } else if (typeof ov.amount === 'number') {
        const diff = ov.amount - s.amount;
        if (s.contributionType === 'membership') {
          existing.membershipsTotal = Math.max(0, existing.membershipsTotal + diff);
        } else {
          existing.donationsTotal = Math.max(0, existing.donationsTotal + diff);
        }
      }
    }

    return Array.from(map.entries())
      .map(([batch, stats]) => ({
        batch,
        displayLabel: formatBatchDisplay(batch),
        membersCount: stats.membersCount,
        membershipsTotal: stats.membershipsTotal,
        donationsTotal: stats.donationsTotal,
        combinedTotal: stats.membershipsTotal + stats.donationsTotal,
        goalAmount: stats.goalAmount,
      }))
      .sort((a, b) => b.combinedTotal - a.combinedTotal);
  }, [cloudContributions, seedContributionOverrides]);

  const pendingApprovalsCount = useMemo(() => {
    const delPending = deleteRequests.filter((r) => r.status === 'pending').length;
    const signupPending = signupRequests.filter((r) => r.status === 'pending').length;
    return delPending + signupPending;
  }, [deleteRequests, signupRequests]);

  // Actions
  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      showToast(`Signed in as ${cred.user.displayName || cred.user.email}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled';
      showToast(msg.includes('popup-closed') ? 'Sign-in popup closed' : 'Google sign-in failed');
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    setApiAccessToken(null);
    await signOut(auth);
    showToast('Signed out of Diamond Jubilee Portal');
  }, [showToast]);

  const recordAuditLog = useCallback(
    async (
      action: AuditAction,
      entityType: AuditLogRecord['entityType'],
      entityId: string,
      summary: string,
      details: string
    ) => {
      if (!user || (role !== 'admin' && role !== 'committee')) return;
      const logId = makeValidDocId('audit');
      const actorName = clampString(user.displayName || user.email || 'Committee Member', 100);
      const actorRole: 'admin' | 'committee' = role === 'admin' ? 'admin' : 'committee';
      const safeEntityId = entityId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'entry';
      const safeSummary = clampString(summary, 180);
      const safeDetails = clampString(details, 320);
      const timestampLabel = formatAuditTimestamp();

      const localEntry: AuditLogRecord = {
        id: logId,
        action,
        entityType,
        entityId: safeEntityId,
        summary: safeSummary,
        details: safeDetails,
        actorUid: user.uid,
        actorName,
        actorRole,
        timestampLabel,
        createdAtMs: Date.now(),
        isSeed: false,
      };
      setLocalAuditLogs((prev) => [localEntry, ...prev]);

      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          action,
          entityType,
          entityId: safeEntityId,
          summary: safeSummary,
          details: safeDetails,
          actorUid: user.uid,
          actorName,
          actorRole,
          timestampLabel,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log write skipped:', err instanceof Error ? err.message : err);
      }
    },
    [user, role]
  );

  const findDuplicateMembership = useCallback(
    (rawPhone: string): ContributionRecord | undefined => {
      const targetDigits = normalizePhoneDigits(rawPhone);
      if (targetDigits.length < 10) return undefined;
      const targetMasked = maskPhoneNumber(rawPhone);
      return contributions.find((c) => {
        if (c.contributionType !== 'membership' || c.status === 'pending_deletion') return false;
        const fullDigits = normalizePhoneDigits(c.fullPhone);
        if (fullDigits.length >= 10 && fullDigits === targetDigits) return true;
        return c.maskedPhone === targetMasked;
      });
    },
    [contributions]
  );

  const findDuplicateUtr = useCallback(
    (txnRef: string): ContributionRecord | undefined => {
      const cleaned = txnRef.trim().replace(/\s+/g, '').toLowerCase();
      if (cleaned.length < 6) return undefined;
      return contributions.find(
        (c) =>
          c.status !== 'pending_deletion' &&
          c.txnRef.trim().replace(/\s+/g, '').toLowerCase() === cleaned
      );
    },
    [contributions]
  );

  const addContribution = useCallback(
    async (input: NewContributionInput): Promise<ContributionRecord> => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to save ledger entries.');
      }

      const safeBatch = AVAILABLE_BATCHES.includes(input.batch) ? input.batch : '2002-2003';
      const safeName = clampString(input.alumnusName, 100);
      const safeAmount =
        input.contributionType === 'membership'
          ? 1000
          : Math.min(10000000, Math.max(1, Math.round(Number(input.amount))));
      const safeMaskedPhone = clampString(maskPhoneNumber(input.rawPhone), 20);
      const safeTxnRef = clampString(
        input.txnRef || `${input.paymentMode.toUpperCase().slice(0, 4)}-${Date.now().toString().slice(-8)}`,
        64
      );
      const safeDate = formatTodayLabel();
      const docId = makeValidDocId('contrib');
      const creatorName = clampString(user.displayName || user.email || 'Committee Member', 80);

      const firestorePayload: Record<string, unknown> = {
        batch: safeBatch,
        alumnusName: safeName,
        maskedPhone: safeMaskedPhone,
        contributionType: input.contributionType,
        amount: safeAmount,
        paymentMode: input.paymentMode,
        txnRef: safeTxnRef,
        isAnonymous: Boolean(input.isAnonymous),
        dateLabel: safeDate,
        status: 'verified' as const,
        visibility: 'public' as const,
        createdByUid: user.uid,
        createdByName: creatorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (input.paymentProofUrl && input.paymentProofUrl.startsWith('http')) {
        firestorePayload.paymentProofUrl = input.paymentProofUrl.slice(0, 600);
      }

      const path = `contributions/${docId}`;
      try {
        await setDoc(doc(db, 'contributions', docId), firestorePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      if (input.rawPhone.trim()) {
        setLocalFullPhones((prev) => ({ ...prev, [docId]: input.rawPhone.trim() }));
      }
      if (input.paymentProofUrl) {
        setLocalProofUrls((prev) => ({ ...prev, [docId]: input.paymentProofUrl! }));
      }

      void recordAuditLog(
        'CREATE',
        'contribution',
        docId,
        `Logged ${formatINR(safeAmount)} ${input.contributionType === 'membership' ? 'Membership' : 'Donation'} — ${safeName} (${formatBatchDisplay(safeBatch)})`,
        `Mode: ${input.paymentMode} • UTR/Ref: ${safeTxnRef}${input.isAnonymous ? ' • Publicly Anonymous' : ''}${input.paymentProofUrl ? ' • UPI Proof Attached' : ''}`
      );

      return {
        id: docId,
        batch: safeBatch,
        alumnusName: safeName,
        maskedPhone: safeMaskedPhone,
        fullPhone: input.rawPhone.trim() || undefined,
        contributionType: input.contributionType,
        amount: safeAmount,
        paymentMode: input.paymentMode,
        txnRef: safeTxnRef,
        paymentProofUrl: input.paymentProofUrl,
        isAnonymous: Boolean(input.isAnonymous),
        dateLabel: safeDate,
        status: 'verified',
        visibility: 'public',
        createdByUid: user.uid,
        createdByName: creatorName,
        isSeed: false,
      };
    },
    [user, role, recordAuditLog]
  );

  const bulkAddContributions = useCallback(
    async (items: NewContributionInput[]): Promise<{ importedCount: number; skippedDuplicates: number }> => {
      if (!user || role !== 'admin') {
        throw new Error('Only approved Admins can run bulk Excel/CSV imports.');
      }

      const creatorName = clampString(user.displayName || user.email || 'Admin', 80);
      const safeDate = formatTodayLabel();
      const existingRefs = new Set(
        contributions
          .filter((c) => c.status !== 'pending_deletion')
          .map((c) => c.txnRef.trim().replace(/\s+/g, '').toLowerCase())
          .filter((r) => r.length >= 6)
      );
      const existingMembershipPhones = new Set(
        contributions
          .filter((c) => c.contributionType === 'membership' && c.status !== 'pending_deletion')
          .map((c) => c.maskedPhone)
      );

      let importedCount = 0;
      let skippedDuplicates = 0;
      let totalImportedAmount = 0;
      const newFullPhones: Record<string, string> = {};

      const chunkSize = 350;
      for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize);
        const wb = writeBatch(db);
        let chunkWrites = 0;

        for (const item of chunk) {
          const safeName = clampString(item.alumnusName, 100);
          if (safeName.length < 2) {
            skippedDuplicates += 1;
            continue;
          }
          const safeBatch = AVAILABLE_BATCHES.includes(item.batch) ? item.batch : '2002-2003';
          const safeMaskedPhone = clampString(maskPhoneNumber(item.rawPhone), 20);
          const safeTxnRef = clampString(
            item.txnRef || `BULK-${Date.now().toString().slice(-6)}-${importedCount + 1}`,
            64
          );
          const refKey = safeTxnRef.replace(/\s+/g, '').toLowerCase();

          if (refKey.length >= 6 && existingRefs.has(refKey)) {
            skippedDuplicates += 1;
            continue;
          }
          if (item.contributionType === 'membership' && existingMembershipPhones.has(safeMaskedPhone)) {
            skippedDuplicates += 1;
            continue;
          }

          const safeAmount =
            item.contributionType === 'membership'
              ? 1000
              : Math.min(10000000, Math.max(1, Math.round(Number(item.amount))));
          const docId = makeValidDocId('bulk');

          wb.set(doc(db, 'contributions', docId), {
            batch: safeBatch,
            alumnusName: safeName,
            maskedPhone: safeMaskedPhone,
            contributionType: item.contributionType,
            amount: safeAmount,
            paymentMode: item.paymentMode,
            txnRef: safeTxnRef,
            dateLabel: safeDate,
            status: 'verified',
            visibility: 'public',
            createdByUid: user.uid,
            createdByName: creatorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (item.rawPhone.trim()) {
            newFullPhones[docId] = item.rawPhone.trim();
          }
          if (refKey.length >= 6) existingRefs.add(refKey);
          if (item.contributionType === 'membership') existingMembershipPhones.add(safeMaskedPhone);

          chunkWrites += 1;
          importedCount += 1;
          totalImportedAmount += safeAmount;
        }

        if (chunkWrites > 0) {
          try {
            await wb.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, 'contributions/bulk');
          }
        }
      }

      if (Object.keys(newFullPhones).length > 0) {
        setLocalFullPhones((prev) => ({ ...prev, ...newFullPhones }));
      }

      if (importedCount > 0) {
        void recordAuditLog(
          'BULK_IMPORT',
          'contribution',
          makeValidDocId('batchimp'),
          `Bulk imported ${importedCount} alumni contributions (${formatINR(totalImportedAmount)})`,
          `Skipped ${skippedDuplicates} duplicate/invalid row(s) during Excel/CSV upload`
        );
      }

      showToast(
        `Imported ${importedCount} entries${skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicates skipped)` : ''}`
      );
      return { importedCount, skippedDuplicates };
    },
    [user, role, contributions, recordAuditLog, showToast]
  );

  const updateContribution = useCallback(
    async (id: string, updates: Partial<ContributionRecord>) => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to edit entries.');
      }

      const target = contributions.find((c) => c.id === id);
      if (!target) return;

      const changeParts: string[] = [];
      if (updates.amount !== undefined && updates.amount !== target.amount) {
        changeParts.push(`Amount: ${formatINR(target.amount)} -> ${formatINR(updates.amount)}`);
      }
      if (updates.batch !== undefined && updates.batch !== target.batch) {
        changeParts.push(`Batch: ${target.batch} -> ${updates.batch}`);
      }
      if (updates.paymentMode !== undefined && updates.paymentMode !== target.paymentMode) {
        changeParts.push(`Mode: ${target.paymentMode} -> ${updates.paymentMode}`);
      }
      if (updates.txnRef !== undefined && updates.txnRef !== target.txnRef) {
        changeParts.push(`UTR/Ref: ${target.txnRef} -> ${updates.txnRef}`);
      }

      if (target.isSeed) {
        setSeedContributionOverrides((prev) => ({
          ...prev,
          [id]: { ...(typeof prev[id] === 'object' ? prev[id] : {}), ...updates },
        }));
        void recordAuditLog(
          'UPDATE',
          'contribution',
          id,
          `Edited contribution — ${updates.alumnusName || target.alumnusName}`,
          changeParts.join(' • ') || 'Updated donor details'
        );
        showToast(`Updated ${updates.alumnusName || target.alumnusName}`);
        return;
      }

      const path = `contributions/${id}`;
      try {
        const sanitized: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.alumnusName !== undefined) sanitized.alumnusName = clampString(updates.alumnusName, 100);
        if (updates.batch !== undefined) sanitized.batch = updates.batch;
        if (updates.amount !== undefined) sanitized.amount = Math.min(10000000, Math.max(1, Math.round(updates.amount)));
        if (updates.paymentMode !== undefined) sanitized.paymentMode = updates.paymentMode;
        if (updates.txnRef !== undefined) sanitized.txnRef = clampString(updates.txnRef, 64);
        if (updates.isAnonymous !== undefined) sanitized.isAnonymous = Boolean(updates.isAnonymous);

        await updateDoc(doc(db, 'contributions', id), sanitized);
        void recordAuditLog(
          'UPDATE',
          'contribution',
          id,
          `Edited contribution — ${updates.alumnusName || target.alumnusName}`,
          changeParts.join(' • ') || 'Updated donor details'
        );
        showToast(`Updated ${updates.alumnusName || target.alumnusName}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, role, contributions, recordAuditLog, showToast]
  );

  const addExpense = useCallback(
    async (input: NewExpenseInput): Promise<ExpenseRecord> => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to log expense bills.');
      }

      const catObj = EXPENSE_CATEGORIES.find((c) => c.id === input.category) ?? EXPENSE_CATEGORIES[0];
      const safeTitle = clampString(input.title, 140);
      const safeVendor = clampString(input.vendor, 120);
      const safeAmount = Math.min(10000000, Math.max(1, Math.round(Number(input.amount))));
      const safePaidBy = clampString(input.paidBy || user.displayName || 'Committee Treasurer', 100);
      const safeInvoice = clampString(input.invoiceNumber || `INV-2026-${Math.floor(100 + Math.random() * 899)}`, 48);
      const safeDate = formatTodayLabel();
      const docId = makeValidDocId('exp');

      const payload: Record<string, unknown> = {
        title: safeTitle,
        category: catObj.id,
        categoryLabel: catObj.label,
        vendor: safeVendor,
        amount: safeAmount,
        dateLabel: safeDate,
        paidBy: safePaidBy,
        invoiceNumber: safeInvoice,
        status: 'active' as const,
        visibility: 'public' as const,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (input.receiptUrl && input.receiptUrl.startsWith('http')) {
        payload.receiptUrl = input.receiptUrl.slice(0, 600);
      }

      const path = `expenses/${docId}`;
      try {
        await setDoc(doc(db, 'expenses', docId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      if (input.receiptUrl) {
        setLocalReceiptUrls((prev) => ({ ...prev, [docId]: input.receiptUrl! }));
      }

      void recordAuditLog(
        'CREATE',
        'expense',
        docId,
        `Logged ${formatINR(safeAmount)} Expense — ${safeTitle}`,
        `Vendor: ${safeVendor} • Category: ${catObj.label} • Inv: ${safeInvoice}`
      );

      return {
        id: docId,
        title: safeTitle,
        category: catObj.id,
        categoryLabel: catObj.label,
        vendor: safeVendor,
        amount: safeAmount,
        dateLabel: safeDate,
        paidBy: safePaidBy,
        invoiceNumber: safeInvoice,
        receiptUrl: input.receiptUrl,
        status: 'active',
        visibility: 'public',
        createdByUid: user.uid,
        isSeed: false,
      };
    },
    [user, role, recordAuditLog]
  );

  const updateExpense = useCallback(
    async (id: string, updates: Partial<ExpenseRecord>) => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to edit expense bills.');
      }

      const target = expenses.find((e) => e.id === id);
      if (!target) return;

      const changeParts: string[] = [];
      if (updates.amount !== undefined && updates.amount !== target.amount) {
        changeParts.push(`Amount: ${formatINR(target.amount)} -> ${formatINR(updates.amount)}`);
      }
      if (updates.vendor !== undefined && updates.vendor !== target.vendor) {
        changeParts.push(`Vendor: ${target.vendor} -> ${updates.vendor}`);
      }

      if (target.isSeed) {
        setSeedExpenseOverrides((prev) => ({
          ...prev,
          [id]: { ...(typeof prev[id] === 'object' ? prev[id] : {}), ...updates },
        }));
        void recordAuditLog(
          'UPDATE',
          'expense',
          id,
          `Edited expense — ${updates.title || target.title}`,
          changeParts.join(' • ') || 'Updated expense bill details'
        );
        showToast(`Updated ${updates.title || target.title}`);
        return;
      }

      const path = `expenses/${id}`;
      try {
        const sanitized: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.title !== undefined) sanitized.title = clampString(updates.title, 140);
        if (updates.vendor !== undefined) sanitized.vendor = clampString(updates.vendor, 120);
        if (updates.amount !== undefined) sanitized.amount = Math.min(10000000, Math.max(1, Math.round(updates.amount)));
        if (updates.category !== undefined) {
          const catObj = EXPENSE_CATEGORIES.find((c) => c.id === updates.category);
          if (catObj) {
            sanitized.category = catObj.id;
            sanitized.categoryLabel = catObj.label;
          }
        }
        await updateDoc(doc(db, 'expenses', id), sanitized);
        void recordAuditLog(
          'UPDATE',
          'expense',
          id,
          `Edited expense — ${updates.title || target.title}`,
          changeParts.join(' • ') || 'Updated expense bill details'
        );
        showToast(`Updated ${updates.title || target.title}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, role, expenses, recordAuditLog, showToast]
  );

  const directDeleteEntry = useCallback(
    async (entryType: 'contribution' | 'expense', entryId: string) => {
      if (!user || role !== 'admin') {
        throw new Error('Admin privileges required for direct deletion.');
      }

      if (entryType === 'contribution') {
        const target = contributions.find((c) => c.id === entryId);
        if (!target) return;
        if (target.isSeed) {
          setSeedContributionOverrides((prev) => ({ ...prev, [entryId]: 'deleted' }));
          void recordAuditLog(
            'DELETE',
            'contribution',
            entryId,
            `Directly deleted ${formatINR(target.amount)} contribution — ${target.alumnusName}`,
            `Batch: ${formatBatchDisplay(target.batch)} • Ref: ${target.txnRef}`
          );
          showToast('Contribution deleted directly by Admin');
          return;
        }
        try {
          await deleteDoc(doc(db, 'contributions', entryId));
          void recordAuditLog(
            'DELETE',
            'contribution',
            entryId,
            `Directly deleted ${formatINR(target.amount)} contribution — ${target.alumnusName}`,
            `Batch: ${formatBatchDisplay(target.batch)} • Ref: ${target.txnRef}`
          );
          showToast('Contribution deleted directly by Admin');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `contributions/${entryId}`);
        }
      } else {
        const target = expenses.find((e) => e.id === entryId);
        if (!target) return;
        if (target.isSeed) {
          setSeedExpenseOverrides((prev) => ({ ...prev, [entryId]: 'deleted' }));
          void recordAuditLog(
            'DELETE',
            'expense',
            entryId,
            `Directly deleted ${formatINR(target.amount)} expense — ${target.title}`,
            `Vendor: ${target.vendor} • Inv: ${target.invoiceNumber}`
          );
          showToast('Expense bill deleted directly by Admin');
          return;
        }
        try {
          await deleteDoc(doc(db, 'expenses', entryId));
          void recordAuditLog(
            'DELETE',
            'expense',
            entryId,
            `Directly deleted ${formatINR(target.amount)} expense — ${target.title}`,
            `Vendor: ${target.vendor} • Inv: ${target.invoiceNumber}`
          );
          showToast('Expense bill deleted directly by Admin');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `expenses/${entryId}`);
        }
      }
    },
    [user, role, contributions, expenses, recordAuditLog, showToast]
  );

  const sendEmailOtpCode = useCallback(
    async (email: string, purpose: 'REGISTER' | 'RESET_PASSWORD') => {
      const cleaned = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleaned)) {
        throw new Error('Enter a valid email address first.');
      }

      if (isFastApiConfigured) {
        await apiRequest('/api/auth/otp/send', {
          method: 'POST',
          body: JSON.stringify({
            email: cleaned,
            purpose,
          }),
        });
        showToast('Free 6-digit verification code sent to your email');
        return;
      }

      if (supabase) {
        if (purpose === 'RESET_PASSWORD') {
          const { error } = await supabase.auth.resetPasswordForEmail(cleaned);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase.auth.signInWithOtp({ email: cleaned });
          if (error) throw new Error(error.message);
        }
        showToast('Free Supabase Email OTP sent — check your inbox');
        return;
      }

      showToast('Free Email OTP simulated in preview — enter any 6 digits or use Admin Approval Only');
    },
    [showToast]
  );

  const loginWithMobilePassword = useCallback(
    async (mobile: string, password: string): Promise<boolean> => {
      if (!isFastApiConfigured) {
        showToast('Connect FastAPI backend (VITE_API_BASE_URL) or sign in with Google');
        return false;
      }
      const res = await apiRequest<{
        access_token: string;
        user: { full_name: string; role: 'ADMIN' | 'COMMITTEE'; is_approved: boolean };
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: mobile, password }),
      });
      setApiAccessToken(res.access_token);
      setRole(res.user.role === 'ADMIN' ? 'admin' : 'committee');
      showToast(`Signed in as ${res.user.full_name}`);
      return true;
    },
    [showToast]
  );

  const resetPasswordWithEmailOtp = useCallback(
    async (email: string, otpCode: string, newPassword: string) => {
      const cleaned = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleaned)) {
        throw new Error('Enter a valid registered email address.');
      }
      if (isFastApiConfigured) {
        await apiRequest('/api/auth/forgot-password/reset', {
          method: 'POST',
          body: JSON.stringify({
            email: cleaned,
            otp_code: otpCode,
            new_password: newPassword,
          }),
        });
        showToast('Password updated via free Email OTP. Please sign in.');
        return;
      }

      if (supabase) {
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          email: cleaned,
          token: otpCode,
          type: 'recovery',
        });
        if (verifyErr) throw new Error(verifyErr.message);
        const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
        if (updateErr) throw new Error(updateErr.message);
        showToast('Password updated via Supabase Email OTP. Please sign in.');
        return;
      }

      showToast('Password reset simulated in preview. Please sign in.');
    },
    [showToast]
  );

  const submitDeleteRequest = useCallback(
    async (entryType: 'contribution' | 'expense', entryId: string, reason: string) => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to submit deletion requests.');
      }

      const safeReason = clampString(reason, 300);
      if (safeReason.length < 3) {
        throw new Error('Please provide a clear reason (at least 3 characters).');
      }

      const requesterName = clampString(`${user.displayName || 'Committee Member'} (Committee)`, 100);
      const reqId = makeValidDocId('delreq');

      if (entryType === 'contribution') {
        const entry = contributions.find((c) => c.id === entryId);
        if (!entry) return;
        const summary = clampString(
          `Contribution: ${formatINR(entry.amount)} ${entry.contributionType === 'membership' ? 'Membership' : 'Event Donation'}`,
          160
        );
        const counterparty = clampString(`${entry.alumnusName} (${formatBatchDisplay(entry.batch)} Batch)`, 140);

        if (entry.isSeed) {
          setSeedContributionOverrides((prev) => ({
            ...prev,
            [entryId]: { ...(typeof prev[entryId] === 'object' ? prev[entryId] : {}), status: 'pending_deletion', flagNote: safeReason },
          }));
          setLocalExtraDeleteReqs((prev) => [
            {
              id: reqId,
              entryType: 'contribution',
              targetEntryId: entryId,
              entrySummary: summary,
              counterpartyLabel: 'Donor',
              counterpartyName: counterparty,
              reason: safeReason,
              requesterUid: user.uid,
              requesterName,
              status: 'pending',
              isSeed: true,
            },
            ...prev,
          ]);
          void recordAuditLog('REQUEST_DELETE', 'contribution', entryId, `Requested deletion: ${summary}`, `Reason: ${safeReason}`);
          showToast('Deletion request submitted to Admin');
          return;
        }

        const batch = writeBatch(db);
        batch.update(doc(db, 'contributions', entryId), {
          status: 'pending_deletion',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'deleteRequests', reqId), {
          entryType: 'contribution',
          targetEntryId: entryId,
          entrySummary: summary,
          counterpartyLabel: 'Donor',
          counterpartyName: counterparty,
          reason: safeReason,
          requesterUid: user.uid,
          requesterName,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
          void recordAuditLog('REQUEST_DELETE', 'contribution', entryId, `Requested deletion: ${summary}`, `Reason: ${safeReason}`);
          showToast('Deletion request submitted to Admin');
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `deleteRequests/${reqId}`);
        }
      } else {
        const entry = expenses.find((e) => e.id === entryId);
        if (!entry) return;
        const summary = clampString(`Expense: ${entry.title} ${formatINR(entry.amount)}`, 160);
        const counterparty = clampString(entry.vendor, 140);

        if (entry.isSeed) {
          setSeedExpenseOverrides((prev) => ({
            ...prev,
            [entryId]: { ...(typeof prev[entryId] === 'object' ? prev[entryId] : {}), status: 'pending_deletion' },
          }));
          setLocalExtraDeleteReqs((prev) => [
            {
              id: reqId,
              entryType: 'expense',
              targetEntryId: entryId,
              entrySummary: summary,
              counterpartyLabel: 'Vendor',
              counterpartyName: counterparty,
              reason: safeReason,
              requesterUid: user.uid,
              requesterName,
              status: 'pending',
              isSeed: true,
            },
            ...prev,
          ]);
          void recordAuditLog('REQUEST_DELETE', 'expense', entryId, `Requested deletion: ${summary}`, `Reason: ${safeReason}`);
          showToast('Deletion request submitted to Admin');
          return;
        }

        const batch = writeBatch(db);
        batch.update(doc(db, 'expenses', entryId), {
          status: 'pending_deletion',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'deleteRequests', reqId), {
          entryType: 'expense',
          targetEntryId: entryId,
          entrySummary: summary,
          counterpartyLabel: 'Vendor',
          counterpartyName: counterparty,
          reason: safeReason,
          requesterUid: user.uid,
          requesterName,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
          void recordAuditLog('REQUEST_DELETE', 'expense', entryId, `Requested deletion: ${summary}`, `Reason: ${safeReason}`);
          showToast('Deletion request submitted to Admin');
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `deleteRequests/${reqId}`);
        }
      }
    },
    [user, role, contributions, expenses, recordAuditLog, showToast]
  );

  const resolveDeleteRequest = useCallback(
    async (requestId: string, action: 'approve' | 'reject') => {
      if (!user || role !== 'admin') {
        throw new Error('Admin privileges required to approve or reject deletion requests.');
      }

      const req = deleteRequests.find((r) => r.id === requestId);
      if (!req) return;

      if (req.isSeed) {
        const nextStatus = action === 'approve' ? 'approved' : 'rejected';
        setSeedDeleteReqStatus((prev) => ({ ...prev, [requestId]: nextStatus }));
        setLocalExtraDeleteReqs((prev) =>
          prev.map((item) => (item.id === requestId ? { ...item, status: nextStatus } : item))
        );
        if (action === 'approve') {
          if (req.entryType === 'contribution') {
            setSeedContributionOverrides((prev) => ({ ...prev, [req.targetEntryId]: 'deleted' }));
          } else {
            setSeedExpenseOverrides((prev) => ({ ...prev, [req.targetEntryId]: 'deleted' }));
          }
          void recordAuditLog('APPROVE_DELETE', req.entryType, req.targetEntryId, `Approved deletion: ${req.entrySummary}`, `Requested by ${req.requesterName} • ${req.reason}`);
          showToast(req.entryType === 'expense' ? 'Expense bill deleted from ledger' : 'Entry deleted from ledger');
        } else {
          if (req.entryType === 'contribution') {
            setSeedContributionOverrides((prev) => ({
              ...prev,
              [req.targetEntryId]: { status: 'verified' },
            }));
          } else {
            setSeedExpenseOverrides((prev) => ({
              ...prev,
              [req.targetEntryId]: { status: 'active' },
            }));
          }
          void recordAuditLog('REJECT_DELETE', req.entryType, req.targetEntryId, `Rejected deletion: ${req.entrySummary}`, `Entry restored to active ledger`);
          showToast('Deletion request rejected');
        }
        return;
      }

      const path = `deleteRequests/${requestId}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'deleteRequests', requestId), {
          status: action === 'approve' ? 'approved' : 'rejected',
          updatedAt: serverTimestamp(),
        });

        if (action === 'approve') {
          const targetCol = req.entryType === 'contribution' ? 'contributions' : 'expenses';
          await deleteDoc(doc(db, targetCol, req.targetEntryId));
          await batch.commit();
          void recordAuditLog('APPROVE_DELETE', req.entryType, req.targetEntryId, `Approved deletion: ${req.entrySummary}`, `Requested by ${req.requesterName} • ${req.reason}`);
          showToast(req.entryType === 'expense' ? 'Expense bill deleted from ledger' : 'Entry deleted from ledger');
        } else {
          const targetCol = req.entryType === 'contribution' ? 'contributions' : 'expenses';
          batch.update(doc(db, targetCol, req.targetEntryId), {
            status: req.entryType === 'contribution' ? 'verified' : 'active',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          void recordAuditLog('REJECT_DELETE', req.entryType, req.targetEntryId, `Rejected deletion: ${req.entrySummary}`, `Entry restored to active ledger`);
          showToast('Deletion request rejected');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, role, deleteRequests, recordAuditLog, showToast]
  );

  const submitSignupRequest = useCallback(
    async (input: NewSignupInput) => {
      const cleanedEmail = input.email?.trim().toLowerCase() || '';
      if (input.otpChannel === 'email_otp' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanedEmail)) {
        throw new Error('Please enter a valid email address for Free Email OTP verification.');
      }

      if (isFastApiConfigured && input.password) {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            full_name: input.fullName,
            batch_code: input.batch,
            mobile_number: input.phone,
            email: cleanedEmail || null,
            password: input.password,
            verification_mode: input.otpChannel === 'email_otp' ? 'EMAIL_OTP' : 'ADMIN_APPROVAL',
            otp_code: input.otpChannel === 'email_otp' ? input.otpCode : null,
          }),
        });
        showToast(
          input.otpChannel === 'email_otp'
            ? 'Email verified! Your account awaits Admin approval.'
            : 'Registration submitted! An Admin will verify you and approve access.'
        );
        return;
      }

      if (input.otpChannel === 'email_otp' && supabase && input.otpCode) {
        const { error } = await supabase.auth.verifyOtp({
          email: cleanedEmail,
          token: input.otpCode,
          type: 'email',
        });
        if (error) {
          throw new Error(error.message || 'Invalid 6-digit Email OTP code.');
        }
      }

      if (!user) {
        throw new Error('Please sign in with Google first to submit your committee request.');
      }

      const safeName = clampString(input.fullName, 100);
      const safeBatch = AVAILABLE_BATCHES.includes(input.batch) ? input.batch : '2002-2003';
      const formattedPhone = input.phone.trim().startsWith('+91')
        ? clampString(input.phone.trim(), 24)
        : clampString(`+91 ${input.phone.trim()}`, 24);
      const reqId = makeValidDocId('signup');

      const path = `signupRequests/${reqId}`;
      try {
        const payload: Record<string, unknown> = {
          requesterUid: user.uid,
          fullName: safeName,
          batch: safeBatch,
          phone: formattedPhone,
          otpChannel: input.otpChannel,
          otpVerified: input.otpChannel === 'email_otp',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanedEmail) {
          payload.email = clampString(cleanedEmail, 140);
        }
        await setDoc(doc(db, 'signupRequests', reqId), payload);
        showToast(
          input.otpChannel === 'email_otp'
            ? 'Email verified! Request sent to Admin for approval.'
            : 'Request submitted! Account stays inactive until Admin verifies and approves.'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, showToast]
  );

  const resolveSignupRequest = useCallback(
    async (requestId: string, action: 'approve' | 'decline') => {
      if (!user || role !== 'admin') {
        throw new Error('Admin privileges required to approve or decline signups.');
      }

      const req = signupRequests.find((r) => r.id === requestId);
      if (!req) return;

      if (req.isSeed) {
        setSeedSignupReqStatus((prev) => ({
          ...prev,
          [requestId]: action === 'approve' ? 'approved' : 'declined',
        }));
        void recordAuditLog(
          action === 'approve' ? 'APPROVE_SIGNUP' : 'DECLINE_SIGNUP',
          'signup',
          requestId,
          `${action === 'approve' ? 'Approved' : 'Declined'} committee signup — ${req.fullName}`,
          `10th Batch: ${formatBatchDisplay(req.batch)}`
        );
        showToast(
          action === 'approve' ? `Approved ${req.fullName} as Committee` : 'Signup declined'
        );
        return;
      }

      const path = `signupRequests/${requestId}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'signupRequests', requestId), {
          status: action === 'approve' ? 'approved' : 'declined',
          updatedAt: serverTimestamp(),
        });
        if (action === 'approve') {
          batch.set(doc(db, 'committeeMembers', req.requesterUid), {
            uid: req.requesterUid,
            fullName: clampString(req.fullName, 100),
            batch: req.batch,
            approvedByUid: user.uid,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
        void recordAuditLog(
          action === 'approve' ? 'APPROVE_SIGNUP' : 'DECLINE_SIGNUP',
          'signup',
          requestId,
          `${action === 'approve' ? 'Approved' : 'Declined'} committee signup — ${req.fullName}`,
          `10th Batch: ${formatBatchDisplay(req.batch)}`
        );
        showToast(
          action === 'approve' ? `Approved ${req.fullName} as Committee` : 'Signup declined'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, role, signupRequests, recordAuditLog, showToast]
  );

  const updateBranding = useCallback(
    async (next: AppBranding) => {
      if (role !== 'admin') {
        throw new Error('Only approved Admins can customize portal branding and fund settings.');
      }
      const safeName = clampString(next.appName, 100);
      if (safeName.length < 2) {
        throw new Error('Application name must be at least 2 characters.');
      }
      const safeLocation = clampString(next.schoolLocation, 140);
      const safeLogo = next.logoUrl.trim() ? (isSafeLogoUrl(next.logoUrl) ? next.logoUrl.trim() : '') : '';
      if (next.logoUrl.trim() && !safeLogo) {
        throw new Error('Logo must be a valid PNG, JPEG, or WebP image.');
      }
      const safeGoal = Math.min(1000000000, Math.max(1000, Math.round(Number(next.targetGoalAmount) || 500000)));
      const safeEventDate = clampString(next.eventDate || '', 20);
      const safeHelpline = clampString(next.helplineContact || '', 80);
      const safeUpiId = clampString(next.upiId || '', 100);
      if (safeUpiId && !isValidUpiId(safeUpiId)) {
        throw new Error('Please enter a valid UPI ID (e.g. jubileefund@sbi).');
      }
      const safeUpiPayeeName = clampString(next.upiPayeeName || safeName, 100);
      const safeBankDetails = clampString(next.bankDetails || '', 240);

      if (isFastApiConfigured) {
        await apiRequest('/api/admin/settings/branding', {
          method: 'PUT',
          body: JSON.stringify({
            app_name: safeName,
            school_location: safeLocation,
            logo_url: safeLogo,
            target_goal: safeGoal,
            event_date: safeEventDate,
            helpline_contact: safeHelpline,
            upi_id: safeUpiId,
            upi_payee_name: safeUpiPayeeName,
            bank_details: safeBankDetails,
          }),
        });
      }

      if (user) {
        try {
          await setDoc(doc(db, 'appSettings', 'branding'), {
            appName: safeName,
            schoolLocation: safeLocation,
            logoUrl: safeLogo,
            targetGoalAmount: safeGoal,
            eventDate: safeEventDate,
            helplineContact: safeHelpline,
            upiId: safeUpiId,
            upiPayeeName: safeUpiPayeeName,
            bankDetails: safeBankDetails,
            visibility: 'public',
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'appSettings/branding');
        }
      }

      setBranding({
        appName: safeName,
        schoolLocation: safeLocation,
        logoUrl: safeLogo,
        targetGoalAmount: safeGoal,
        eventDate: safeEventDate,
        helplineContact: safeHelpline,
        upiId: safeUpiId,
        upiPayeeName: safeUpiPayeeName,
        bankDetails: safeBankDetails,
      });

      void recordAuditLog(
        'UPDATE_BRANDING',
        'branding',
        'branding',
        `Updated school branding & fund settings — ${safeName}`,
        `Target Goal: ${formatINR(safeGoal)}${safeEventDate ? ` • Event: ${safeEventDate}` : ''}${safeUpiId ? ` • UPI: ${safeUpiId}` : ''}`
      );
      showToast('Portal branding, goal & UPI settings saved');
    },
    [role, user, recordAuditLog, showToast]
  );

  const addBatchCoordinator = useCallback(
    async (input: NewBatchCoordinatorInput): Promise<BatchCoordinatorRecord> => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to add a batch coordinator.');
      }

      const safeBatch = AVAILABLE_BATCHES.includes(input.batch) ? input.batch : '2002-2003';
      const safeName = clampString(input.coordinatorName, 100);
      if (safeName.length < 2) throw new Error('Coordinator name must be at least 2 characters.');
      const safeRole = clampString(input.roleLabel || 'Batch Captain', 60);
      const rawPhone = input.phone.trim();
      const formattedPhone = rawPhone.startsWith('+91')
        ? clampString(rawPhone, 24)
        : clampString(`+91 ${rawPhone}`, 24);
      if (formattedPhone.length < 7) throw new Error('Please enter a valid contact number.');

      const docId = makeValidDocId('coord');
      const path = `batchCoordinators/${docId}`;
      try {
        await setDoc(doc(db, 'batchCoordinators', docId), {
          batch: safeBatch,
          coordinatorName: safeName,
          roleLabel: safeRole,
          phone: formattedPhone,
          visibility: 'public',
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      void recordAuditLog(
        'CREATE',
        'coordinator',
        docId,
        `Added Batch Captain — ${safeName} (${formatBatchDisplay(safeBatch)})`,
        `Role: ${safeRole} • Phone: ${formattedPhone}`
      );
      showToast(`Added ${safeName} as ${formatBatchDisplay(safeBatch)} Captain`);

      return {
        id: docId,
        batch: safeBatch,
        coordinatorName: safeName,
        roleLabel: safeRole,
        phone: formattedPhone,
        visibility: 'public',
        createdByUid: user.uid,
        isSeed: false,
      };
    },
    [user, role, recordAuditLog, showToast]
  );

  const deleteBatchCoordinator = useCallback(
    async (id: string) => {
      if (!user || role !== 'admin') {
        throw new Error('Only approved Admins can remove batch coordinators.');
      }
      const target = batchCoordinators.find((c) => c.id === id);
      if (!target) return;

      if (target.isSeed) {
        setSeedCoordinatorDeleted((prev) => ({ ...prev, [id]: true }));
      } else {
        try {
          await deleteDoc(doc(db, 'batchCoordinators', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `batchCoordinators/${id}`);
        }
      }

      void recordAuditLog(
        'DELETE',
        'coordinator',
        id,
        `Removed Batch Captain — ${target.coordinatorName} (${formatBatchDisplay(target.batch)})`,
        `Role: ${target.roleLabel}`
      );
      showToast(`Removed ${target.coordinatorName} from directory`);
    },
    [user, role, batchCoordinators, recordAuditLog, showToast]
  );

  const addWorkUpdate = useCallback(
    async (input: NewWorkUpdateInput): Promise<WorkProgressUpdateRecord> => {
      if (!user || (role !== 'admin' && role !== 'committee')) {
        throw new Error('Committee or Admin sign-in required to post completed work updates.');
      }

      const safeTitle = clampString(input.title, 140);
      if (safeTitle.length < 2) throw new Error('Please enter a work milestone title.');
      const safeContext = clampString(input.context, 1000);
      if (safeContext.length < 3) throw new Error('Please add brief context about the completed work.');
      const safeImages = input.imageUrls.filter((u) => typeof u === 'string' && u.trim().length > 0).slice(0, 4);
      if (safeImages.length === 0) {
        throw new Error('Please upload at least 1 photo of the completed work.');
      }

      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(input.completedDate)
        ? input.completedDate
        : new Date().toISOString().slice(0, 10);
      const [yy, mm, dd] = isoDate.split('-').map(Number);
      const parsedDate = new Date(yy, mm - 1, dd);
      const dateLabel = Number.isNaN(parsedDate.getTime())
        ? formatTodayLabel()
        : parsedDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });

      const catObj =
        WORK_UPDATE_CATEGORIES.find((c) => c.id === input.category) ?? WORK_UPDATE_CATEGORIES[0];
      const postedByName = clampString(user.displayName || user.email || 'Committee Member', 100);
      const docId = makeValidDocId('work');

      const path = `workUpdates/${docId}`;
      try {
        await setDoc(doc(db, 'workUpdates', docId), {
          title: safeTitle,
          context: safeContext,
          completedDate: isoDate,
          dateLabel,
          category: catObj.id,
          categoryLabel: catObj.label,
          imageUrls: safeImages,
          postedByUid: user.uid,
          postedByName,
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      void recordAuditLog(
        'CREATE',
        'work_update',
        docId,
        `Posted Work Update — ${safeTitle}`,
        `Date: ${dateLabel} • Category: ${catObj.label} • ${safeImages.length} photo(s)`
      );
      showToast('Completed work update published to View Mode!');

      return {
        id: docId,
        title: safeTitle,
        context: safeContext,
        completedDate: isoDate,
        dateLabel,
        category: catObj.id,
        categoryLabel: catObj.label,
        imageUrls: safeImages,
        postedByUid: user.uid,
        postedByName,
        visibility: 'public',
        createdAtMs: Date.now(),
        isSeed: false,
      };
    },
    [user, role, recordAuditLog, showToast]
  );

  const deleteWorkUpdate = useCallback(
    async (id: string) => {
      if (!user || role !== 'admin') {
        throw new Error('Only approved Admins can delete published work updates.');
      }
      const target = workUpdates.find((w) => w.id === id);
      if (!target) return;

      if (target.isSeed) {
        setSeedWorkUpdateDeleted((prev) => ({ ...prev, [id]: true }));
      } else {
        try {
          await deleteDoc(doc(db, 'workUpdates', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `workUpdates/${id}`);
        }
      }

      void recordAuditLog(
        'DELETE',
        'work_update',
        id,
        `Deleted Work Update — ${target.title}`,
        `Date: ${target.dateLabel}`
      );
      showToast('Work update removed from gallery');
    },
    [user, role, workUpdates, recordAuditLog, showToast]
  );

  const value: FundContextValue = {
    user,
    authReady,
    role,
    isCommitteeOrAdmin: role === 'admin' || role === 'committee',
    isAdmin: role === 'admin',
    signInWithGoogle,
    signOutUser,
    contributions,
    expenses,
    deleteRequests,
    signupRequests,
    auditLogs,
    batchCoordinators,
    workUpdates,
    batches,
    totals,
    pendingApprovalsCount,
    addContribution,
    bulkAddContributions,
    updateContribution,
    addExpense,
    updateExpense,
    addBatchCoordinator,
    deleteBatchCoordinator,
    addWorkUpdate,
    deleteWorkUpdate,
    directDeleteEntry,
    submitDeleteRequest,
    resolveDeleteRequest,
    sendEmailOtpCode,
    loginWithMobilePassword,
    resetPasswordWithEmailOtp,
    submitSignupRequest,
    resolveSignupRequest,
    findDuplicateMembership,
    findDuplicateUtr,
    branding,
    updateBranding,
    toastMessage,
    showToast,
  };

  return <FundContext.Provider value={value}>{children}</FundContext.Provider>;
}

export function useFund() {
  const ctx = useContext(FundContext);
  if (!ctx) throw new Error('useFund must be used within FundProvider');
  return ctx;
}
