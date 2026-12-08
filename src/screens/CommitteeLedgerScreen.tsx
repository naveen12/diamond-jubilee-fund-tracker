import React, { useMemo, useState } from 'react';
import { ContributionReceiptModal } from '../components/ContributionReceiptModal';
import { useFund } from '../context/FundContext';
import { AVAILABLE_BATCHES, EXPENSE_CATEGORIES, formatBatchDisplay, formatINR } from '../data/seedData';
import type { AppView, ContributionRecord, ExpenseCategory, ExpenseRecord, PaymentMode } from '../types';
import { matchesContributionQuery, matchesExpenseQuery } from '../utils/searchMatcher';

interface Props {
  onNavigate: (view: AppView) => void;
}

type DeleteTarget =
  | { entryType: 'contribution'; id: string; label: string }
  | { entryType: 'expense'; id: string; label: string };

type EditTarget =
  | { entryType: 'contribution'; record: ContributionRecord }
  | { entryType: 'expense'; record: ExpenseRecord };

type LedgerFilter = 'all' | 'contributions' | 'expenses' | 'UPI' | 'Cash' | 'Bank Transfer';

const FILTER_OPTIONS: { id: LedgerFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'contributions', label: 'Contributions' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'UPI', label: 'UPI' },
  { id: 'Cash', label: 'Cash' },
  { id: 'Bank Transfer', label: 'Bank Transfer' },
];

export function CommitteeLedgerScreen({ onNavigate }: Props) {
  const {
    contributions,
    expenses,
    role,
    isAdmin,
    isCommitteeOrAdmin,
    signInWithGoogle,
    updateContribution,
    updateExpense,
    directDeleteEntry,
    submitDeleteRequest,
    showToast,
  } = useFund();

  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [activeReceipt, setActiveReceipt] = useState<ContributionRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [directDeleteTarget, setDirectDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [submittingDelete, setSubmittingDelete] = useState(false);

  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [editName, setEditName] = useState('');
  const [editBatch, setEditBatch] = useState('2002-2003');
  const [editAmount, setEditAmount] = useState('');
  const [editMode, setEditMode] = useState<PaymentMode>('UPI');
  const [editTxnRef, setEditTxnRef] = useState('');
  const [editIsAnonymous, setEditIsAnonymous] = useState(false);
  const [editVendor, setEditVendor] = useState('');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('stage');
  const [savingEdit, setSavingEdit] = useState(false);

  // Full searchable ledger: live entries first, followed by featured records, then all remaining entries
  const ledgerItems = useMemo(() => {
    const items: (
      | { kind: 'contribution'; data: ContributionRecord }
      | { kind: 'expense'; data: ExpenseRecord }
    )[] = [];

    const liveContribs = contributions.filter((c) => !c.isSeed);
    const liveExps = expenses.filter((e) => !e.isSeed);
    liveContribs.forEach((c) => items.push({ kind: 'contribution', data: c }));
    liveExps.forEach((e) => items.push({ kind: 'expense', data: e }));

    const priya = contributions.find((c) => c.id === 'seed_contrib_priya');
    const nikhil = contributions.find((c) => c.id === 'seed_contrib_nikhil');
    const soundExp = expenses.find((e) => e.id === 'seed_exp_sound');

    if (priya) items.push({ kind: 'contribution', data: priya });
    if (nikhil) items.push({ kind: 'contribution', data: nikhil });
    if (soundExp) items.push({ kind: 'expense', data: soundExp });

    contributions
      .filter((c) => c.isSeed && c.id !== 'seed_contrib_priya' && c.id !== 'seed_contrib_nikhil')
      .forEach((c) => items.push({ kind: 'contribution', data: c }));

    expenses
      .filter((e) => e.isSeed && e.id !== 'seed_exp_sound')
      .forEach((e) => items.push({ kind: 'expense', data: e }));

    const q = searchQuery.trim();
    return items.filter((item) => {
      if (ledgerFilter === 'contributions' && item.kind !== 'contribution') return false;
      if (ledgerFilter === 'expenses' && item.kind !== 'expense') return false;
      if (ledgerFilter === 'UPI' || ledgerFilter === 'Cash' || ledgerFilter === 'Bank Transfer') {
        if (item.kind !== 'contribution' || item.data.paymentMode !== ledgerFilter) return false;
      }

      if (!q) return true;
      if (item.kind === 'contribution') {
        return matchesContributionQuery(item.data, q, isCommitteeOrAdmin);
      }
      return matchesExpenseQuery(item.data, q);
    });
  }, [contributions, expenses, ledgerFilter, searchQuery, isCommitteeOrAdmin]);

  const openEditContribution = (rec: ContributionRecord) => {
    if (!isCommitteeOrAdmin) {
      showToast('Sign in as Committee or Admin to edit ledger entries');
      onNavigate('auth');
      return;
    }
    setEditTarget({ entryType: 'contribution', record: rec });
    setEditName(rec.alumnusName);
    setEditBatch(rec.batch);
    setEditAmount(String(rec.amount));
    setEditMode(rec.paymentMode);
    setEditTxnRef(rec.txnRef || '');
    setEditIsAnonymous(Boolean(rec.isAnonymous));
  };

  const openEditExpense = (rec: ExpenseRecord) => {
    if (!isCommitteeOrAdmin) {
      showToast('Sign in as Committee or Admin to edit ledger entries');
      onNavigate('auth');
      return;
    }
    setEditTarget({ entryType: 'expense', record: rec });
    setEditName(rec.title);
    setEditVendor(rec.vendor);
    setEditAmount(String(rec.amount));
    setEditCategory(rec.category);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const parsedAmount = Number(editAmount);
      if (editTarget.entryType === 'contribution') {
        await updateContribution(editTarget.record.id, {
          alumnusName: editName,
          batch: editBatch,
          amount: parsedAmount,
          paymentMode: editMode,
          txnRef: editTxnRef.trim() || editTarget.record.txnRef,
          isAnonymous: editIsAnonymous,
        });
      } else {
        const catObj = EXPENSE_CATEGORIES.find((c) => c.id === editCategory);
        await updateExpense(editTarget.record.id, {
          title: editName,
          vendor: editVendor,
          amount: parsedAmount,
          category: editCategory,
          categoryLabel: catObj?.label || editTarget.record.categoryLabel,
        });
      }
      setEditTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save changes');
    } finally {
      setSavingEdit(false);
    }
  };

  const openDeleteDialog = (target: DeleteTarget) => {
    if (!isCommitteeOrAdmin) {
      showToast('Sign in as Committee or Admin to request entry deletion');
      onNavigate('auth');
      return;
    }
    setDeleteTarget(target);
    setDeleteReason('');
  };

  const handleSubmitDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setSubmittingDelete(true);
    try {
      await submitDeleteRequest(deleteTarget.entryType, deleteTarget.id, deleteReason);
      setDeleteTarget(null);
      setDeleteReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit deletion request');
    } finally {
      setSubmittingDelete(false);
    }
  };

  const handleConfirmDirectDelete = async () => {
    if (!directDeleteTarget) return;
    setSubmittingDelete(true);
    try {
      await directDeleteEntry(directDeleteTarget.entryType, directDeleteTarget.id);
      setDirectDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete entry');
    } finally {
      setSubmittingDelete(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 relative">
      {/* Top Header + Role Indicator Banner */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              aria-label="Back to Expenses"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low shrink-0 lg:hidden"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <h1 className="font-headline text-title-md text-light-on-surface truncate">
              Contributions &amp; Expenses
            </h1>
          </div>
          <span className="font-label text-label-sm text-light-on-surface-variant shrink-0 tabular-nums">
            {ledgerItems.length} Entries
          </span>
        </div>

        {/* 1. Top Role Indicator Banner */}
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <span
            role="status"
            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${
              isCommitteeOrAdmin
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'bg-gold-tint text-gold-ink'
            }`}
          >
            <span
              className={`material-symbols-outlined text-body-md icon-filled ${
                isCommitteeOrAdmin ? 'text-light-primary' : 'text-warm-gold'
              }`}
              aria-hidden="true"
            >
              badge
            </span>
            <span className="font-label text-label-sm">
              {role === 'admin'
                ? 'Role: Admin (Add, Edit & Approval Enabled)'
                : role === 'committee'
                  ? 'Role: Committee Member (Add & Edit Enabled)'
                  : 'View-Only Mode — Sign in as Committee to Edit'}
            </span>
          </span>

          {!isCommitteeOrAdmin && (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-gutter-md">
        {/* Unified Multi-Field Search & Mode Filter */}
        <section aria-label="Search and filter ledger" className="flex flex-col gap-gutter-sm">
          <div className="relative flex items-center w-full">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label="Search ledger by name, phone, batch, amount, UTR, or vendor"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, batch, amount, UTR, or vendor..."
              className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                aria-label="Clear ledger search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 w-7 h-7 inline-flex items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter Ledger Entries"
            className="flex items-center gap-gutter-xs overflow-x-auto pb-1 no-scrollbar"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = ledgerFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setLedgerFilter(opt.id)}
                  className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
                  }`}
                >
                  <span className="font-label text-label-sm whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {ledgerItems.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              No ledger entries match your search or filter. Try searching by name, phone number, batch, amount, or UTR.
            </p>
          </div>
        ) : (
          ledgerItems.map((item) => {
            if (item.kind === 'contribution') {
              const c = item.data;
              const isPending = c.status === 'pending_deletion';

              return (
                <article
                  key={c.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container">
                          <span className="font-label text-label-sm">
                            {formatBatchDisplay(c.batch)} Batch
                          </span>
                        </span>
                        {isPending ? (
                          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-gold-tint text-gold-ink">
                            <span className="font-label text-label-sm">
                              Deletion Pending Admin Approval
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-emerald-tint text-emerald-ink">
                            <span className="font-label text-label-sm">
                              {c.contributionType === 'membership' ? 'Membership' : 'Event Donation'}
                            </span>
                          </span>
                        )}
                        {c.paymentProofUrl && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-primary">
                            <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                              verified
                            </span>
                            <span className="font-label text-label-sm">UPI Proof</span>
                          </span>
                        )}
                        {c.isAnonymous && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant">
                            <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                              visibility_off
                            </span>
                            <span className="font-label text-label-sm">Anonymous Publicly</span>
                          </span>
                        )}
                      </div>
                      <h2 className="font-title text-title-md text-light-on-surface">
                        {c.alumnusName}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {isCommitteeOrAdmin && c.fullPhone ? `${c.fullPhone} • ` : `${c.maskedPhone} • `}
                        {c.paymentMode} • {c.dateLabel} •{' '}
                        {isPending && c.flagNote ? c.flagNote : `Ref: ${c.txnRef || 'N/A'}`}
                      </p>
                    </div>
                    <p
                      className={`font-headline text-headline-md tabular-nums shrink-0 ${
                        isPending ? 'text-light-on-surface-variant' : 'text-emerald-ink'
                      }`}
                    >
                      +{formatINR(c.amount)}
                    </p>
                  </header>

                  <footer className="flex items-center justify-between gap-gutter-sm flex-wrap pt-gutter-sm border-t border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(c)}
                      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-primary-container/30 transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        {c.paymentProofUrl ? 'photo_camera' : 'receipt_long'}
                      </span>
                      <span className="font-label text-label-sm">
                        {c.paymentProofUrl ? 'Receipt & Proof' : 'Receipt'}
                      </span>
                    </button>

                    <div className="flex items-center gap-gutter-sm">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-not-allowed"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              edit
                            </span>
                            <span className="font-label text-label-md">Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-not-allowed"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              hourglass_top
                            </span>
                            <span className="font-label text-label-md">Pending</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditContribution(c)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-primary bg-light-surface-container-lowest text-light-primary hover:bg-light-primary-container/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              edit
                            </span>
                            <span className="font-label text-label-md">Edit</span>
                          </button>
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDirectDeleteTarget({
                                  entryType: 'contribution',
                                  id: c.id,
                                  label: `${c.alumnusName} — ${formatINR(c.amount)} ${
                                    c.contributionType === 'membership' ? 'Membership' : 'Event Donation'
                                  }`,
                                })
                              }
                              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-expense-rose/40 bg-expense-tint text-expense-rose hover:bg-expense-rose hover:text-light-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-expense-rose transition-colors duration-state-change ease-state-change"
                            >
                              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                delete
                              </span>
                              <span className="font-label text-label-md">Delete</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                openDeleteDialog({
                                  entryType: 'contribution',
                                  id: c.id,
                                  label: `${c.alumnusName} — ${formatINR(c.amount)} ${
                                    c.contributionType === 'membership' ? 'Membership' : 'Event Donation'
                                  }`,
                                })
                              }
                              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-warm-gold bg-gold-tint/50 text-gold-ink hover:bg-gold-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-gold transition-colors duration-state-change ease-state-change"
                            >
                              <span
                                className="material-symbols-outlined text-body-md text-warm-gold"
                                aria-hidden="true"
                              >
                                auto_delete
                              </span>
                              <span className="font-label text-label-md">Request Delete</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </footer>
                </article>
              );
            }

            const exp = item.data;
            const isPending = exp.status === 'pending_deletion';
            return (
              <article
                key={exp.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
              >
                <header className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-surface-container-low text-light-on-surface-variant">
                        <span className="font-label text-label-sm">{exp.categoryLabel}</span>
                      </span>
                      {isPending ? (
                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-gold-tint text-gold-ink">
                          <span className="font-label text-label-sm">
                            Deletion Pending Admin Approval
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-expense-tint text-expense-rose">
                          <span className="font-label text-label-sm">Expense</span>
                        </span>
                      )}
                    </div>
                    <h2 className="font-title text-title-md text-light-on-surface">{exp.title}</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {exp.vendor} • {exp.dateLabel} • {exp.invoiceNumber}
                    </p>
                  </div>
                  <p
                    className={`font-headline text-headline-md tabular-nums shrink-0 ${
                      isPending ? 'text-light-on-surface-variant' : 'text-expense-rose'
                    }`}
                  >
                    -{formatINR(exp.amount)}
                  </p>
                </header>

                <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  {isPending ? (
                    <>
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-not-allowed"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          edit
                        </span>
                        <span className="font-label text-label-md">Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-not-allowed"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          hourglass_top
                        </span>
                        <span className="font-label text-label-md">Pending</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditExpense(exp)}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-primary bg-light-surface-container-lowest text-light-primary hover:bg-light-primary-container/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          edit
                        </span>
                        <span className="font-label text-label-md">Edit</span>
                      </button>
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDirectDeleteTarget({
                              entryType: 'expense',
                              id: exp.id,
                              label: `${exp.title} — ${formatINR(exp.amount)}`,
                            })
                          }
                          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-expense-rose/40 bg-expense-tint text-expense-rose hover:bg-expense-rose hover:text-light-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-expense-rose transition-colors duration-state-change ease-state-change"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            delete
                          </span>
                          <span className="font-label text-label-md">Delete</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openDeleteDialog({
                              entryType: 'expense',
                              id: exp.id,
                              label: `${exp.title} — ${formatINR(exp.amount)}`,
                            })
                          }
                          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-warm-gold bg-gold-tint/50 text-gold-ink hover:bg-gold-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-gold transition-colors duration-state-change ease-state-change"
                        >
                          <span
                            className="material-symbols-outlined text-body-md text-warm-gold"
                            aria-hidden="true"
                          >
                            auto_delete
                          </span>
                          <span className="font-label text-label-md">Request Delete</span>
                        </button>
                      )}
                    </>
                  )}
                </footer>
              </article>
            );
          })
        )}
      </main>

      {/* Request Entry Deletion Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border-2 border-light-primary/30 p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span
                  className="material-symbols-outlined text-title-lg text-warm-gold icon-filled"
                  aria-hidden="true"
                >
                  warning
                </span>
                <h2 id="delete-modal-title" className="font-headline text-title-md text-light-on-surface">
                  Request Entry Deletion
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close deletion modal"
                onClick={() => setDeleteTarget(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm">
              <p className="font-label text-label-md text-light-on-surface">{deleteTarget.label}</p>
            </div>

            <form onSubmit={handleSubmitDelete} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="delete-reason" className="font-label text-label-md text-light-on-surface">
                  Reason for deletion <span className="text-expense-rose">*</span>
                </label>
                <textarea
                  id="delete-reason"
                  rows={2}
                  required
                  minLength={3}
                  maxLength={300}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Reason for deletion (e.g., Duplicate entry)"
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                >
                  <span className="font-label text-label-md">Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={submittingDelete}
                  className="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                >
                  <span className="font-label text-label-md">
                    {submittingDelete ? 'Submitting...' : 'Submit to Admin'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Entry Modal */}
      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setEditTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 id="edit-modal-title" className="font-headline text-title-md text-light-on-surface">
                Edit {editTarget.entryType === 'contribution' ? 'Contribution' : 'Expense Bill'}
              </h2>
              <button
                type="button"
                aria-label="Close edit modal"
                onClick={() => setEditTarget(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-md text-light-on-surface">
                  {editTarget.entryType === 'contribution' ? 'Alumnus Full Name' : 'Expense Title'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {editTarget.entryType === 'contribution' ? (
                <>
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-md text-light-on-surface">10th Batch</label>
                      <select
                        value={editBatch}
                        onChange={(e) => setEditBatch(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                      >
                        {AVAILABLE_BATCHES.map((b) => (
                          <option key={b} value={b}>
                            {formatBatchDisplay(b)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-md text-light-on-surface">Mode</label>
                      <select
                        value={editMode}
                        onChange={(e) => setEditMode(e.target.value as PaymentMode)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                      >
                        <option value="UPI">UPI</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <label className="font-label text-label-md text-light-on-surface">
                      UTR / Transaction Reference ID
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editTxnRef}
                      onChange={(e) => setEditTxnRef(e.target.value)}
                      placeholder="e.g. 433812345678 or NEFT-88412093"
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-gutter-sm p-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIsAnonymous}
                      onChange={(e) => setEditIsAnonymous(e.target.checked)}
                      className="w-4 h-4 rounded border-light-outline text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-label text-label-sm text-light-on-surface">
                      Keep Anonymous on Public Wall &amp; Overview
                    </span>
                  </label>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs">
                    <label className="font-label text-label-md text-light-on-surface">Vendor</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={editVendor}
                      onChange={(e) => setEditVendor(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <label className="font-label text-label-md text-light-on-surface">Category</label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-md text-light-on-surface">Amount (₹)</label>
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-headline text-title-md text-light-on-surface tabular-nums"
                />
              </div>

              <div className="flex items-center gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                >
                  <span className="font-label text-label-md">Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-royal-navy/90 disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Direct Delete Confirmation Modal */}
      {directDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="direct-delete-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setDirectDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-expense-rose/40 p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-title-lg text-expense-rose icon-filled" aria-hidden="true">
                  delete_forever
                </span>
                <h2 id="direct-delete-title" className="font-headline text-title-md text-light-on-surface">
                  Confirm Admin Deletion
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close confirmation modal"
                onClick={() => setDirectDeleteTarget(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm">
              <p className="font-label text-label-md text-light-on-surface">{directDeleteTarget.label}</p>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              This will permanently remove the ledger entry immediately and recalculate fund KPIs.
            </p>

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setDirectDeleteTarget(null)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface"
              >
                <span className="font-label text-label-md">Cancel</span>
              </button>
              <button
                type="button"
                disabled={submittingDelete}
                onClick={handleConfirmDirectDelete}
                className="flex-1 py-gutter-sm px-gutter-md rounded-md bg-expense-rose text-light-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-60"
              >
                {submittingDelete ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ContributionReceiptModal
        contribution={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
