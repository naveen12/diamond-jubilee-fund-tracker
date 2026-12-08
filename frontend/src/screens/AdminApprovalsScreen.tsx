import React, { useMemo, useState } from 'react';
import { AdminBrandingCard } from '../components/AdminBrandingCard';
import { useFund } from '../context/FundContext';
import { formatBatchDisplay } from '../data/seedData';
import type { AppView, AuditAction } from '../types';

interface Props {
  onNavigate: (view: AppView) => void;
}

function getAuditBadgeClasses(action: AuditAction): string {
  switch (action) {
    case 'CREATE':
    case 'BULK_IMPORT':
    case 'APPROVE_SIGNUP':
      return 'bg-emerald-tint text-emerald-ink';
    case 'DELETE':
    case 'APPROVE_DELETE':
    case 'DECLINE_SIGNUP':
      return 'bg-expense-tint text-expense-rose';
    case 'REQUEST_DELETE':
    case 'UPDATE_BRANDING':
      return 'bg-gold-tint text-gold-ink';
    default:
      return 'bg-light-primary-container text-light-on-primary-container';
  }
}

function formatAuditActionLabel(action: AuditAction): string {
  switch (action) {
    case 'CREATE':
      return 'Added';
    case 'UPDATE':
      return 'Edited';
    case 'DELETE':
      return 'Admin Delete';
    case 'REQUEST_DELETE':
      return 'Delete Requested';
    case 'APPROVE_DELETE':
      return 'Delete Approved';
    case 'REJECT_DELETE':
      return 'Delete Rejected';
    case 'APPROVE_SIGNUP':
      return 'Signup Approved';
    case 'DECLINE_SIGNUP':
      return 'Signup Declined';
    case 'UPDATE_BRANDING':
      return 'Settings Updated';
    case 'BULK_IMPORT':
      return 'Bulk Import';
    default:
      return action;
  }
}

export function AdminApprovalsScreen({ onNavigate }: Props) {
  const {
    isAdmin,
    signInWithGoogle,
    deleteRequests,
    signupRequests,
    auditLogs,
    pendingApprovalsCount,
    resolveDeleteRequest,
    resolveSignupRequest,
    showToast,
  } = useFund();

  const [activeTab, setActiveTab] = useState<'deletes' | 'signups' | 'audit' | 'branding'>('deletes');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<'all' | 'contribution' | 'expense' | 'signup' | 'branding'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingDeletesCount = useMemo(
    () => deleteRequests.filter((r) => r.status === 'pending').length,
    [deleteRequests]
  );
  const pendingSignupsCount = useMemo(
    () => signupRequests.filter((r) => r.status === 'pending').length,
    [signupRequests]
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditFilter !== 'all' && entry.entityType !== auditFilter) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditFilter, auditSearch]);

  const handleDeleteAction = async (id: string, action: 'approve' | 'reject') => {
    if (!isAdmin) {
      showToast('Admin privileges required to process approvals');
      onNavigate('auth');
      return;
    }
    setBusyId(id);
    try {
      await resolveDeleteRequest(id, action);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process request');
    } finally {
      setBusyId(null);
    }
  };

  const handleSignupAction = async (id: string, action: 'approve' | 'decline') => {
    if (!isAdmin) {
      showToast('Admin privileges required to approve committee members');
      onNavigate('auth');
      return;
    }
    setBusyId(id);
    try {
      await resolveSignupRequest(id, action);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process signup');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      {/* 1. Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-9 h-9 rounded bg-light-primary flex items-center justify-center shrink-0 border border-warm-gold">
              <span
                className="material-symbols-outlined text-title-md text-warm-gold icon-filled"
                aria-hidden="true"
              >
                shield_person
              </span>
            </div>
            <h1 className="font-headline text-title-md text-light-on-surface truncate">
              Admin Hub &amp; Audit
            </h1>
          </div>

          <span
            role="status"
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink border border-warm-gold/40 shrink-0"
          >
            <span className="font-label text-label-sm tabular-nums">
              {pendingApprovalsCount} Pending
            </span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {!isAdmin && (
          <div className="rounded-lg bg-gold-tint border border-warm-gold/40 p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <span
                className="material-symbols-outlined text-title-md text-warm-gold icon-filled shrink-0 mt-0.5"
                aria-hidden="true"
              >
                admin_panel_settings
              </span>
              <p className="font-body text-body-sm text-gold-ink">
                Sign in with the Admin Google account to approve requests, inspect the tamper-proof audit trail, or customize school branding.
              </p>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="shrink-0 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}

        {/* 2. Admin Hub Tab Switcher */}
        <section aria-label="Approval Queue Tabs">
          <div
            role="tablist"
            aria-label="Approval Categories"
            className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'deletes'}
              onClick={() => setActiveTab('deletes')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                activeTab === 'deletes'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm tabular-nums">
                Deletes ({pendingDeletesCount})
              </span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'signups'}
              onClick={() => setActiveTab('signups')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                activeTab === 'signups'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm tabular-nums">
                Signups ({pendingSignupsCount})
              </span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'audit'}
              onClick={() => setActiveTab('audit')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                activeTab === 'audit'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm tabular-nums">
                Audit Trail ({auditLogs.length})
              </span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'branding'}
              onClick={() => setActiveTab('branding')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                activeTab === 'branding'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm">
                App Branding
              </span>
            </button>
          </div>
        </section>

        {/* 3. Active Admin Panel */}
        {activeTab === 'branding' ? (
          <section role="tabpanel" aria-label="Application Branding">
            <AdminBrandingCard />
          </section>
        ) : activeTab === 'audit' ? (
          <section role="tabpanel" aria-label="Admin Audit Trail" className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-sm">
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search audit trail by actor, name, amount, UTR..."
                  className="w-full pl-10 pr-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-gutter-xs overflow-x-auto pb-1 no-scrollbar">
                {(
                  [
                    ['all', 'All Events'],
                    ['contribution', 'Contributions'],
                    ['expense', 'Expenses'],
                    ['signup', 'Signups'],
                    ['branding', 'Settings'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAuditFilter(val)}
                    className={`shrink-0 px-gutter-sm py-1 rounded-full font-label text-label-sm transition-colors ${
                      auditFilter === val
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No matching audit log events recorded yet.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {filteredAuditLogs.map((log) => (
                  <article
                    key={log.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                      <span
                        className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getAuditBadgeClasses(log.action)}`}
                      >
                        {formatAuditActionLabel(log.action)}
                      </span>
                      <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                        {log.timestampLabel}
                      </span>
                    </div>
                    <p className="font-title text-title-sm text-light-on-surface">{log.summary}</p>
                    {log.details && (
                      <p className="font-body text-body-sm text-light-on-surface-variant">{log.details}</p>
                    )}
                    <p className="font-label text-label-sm text-light-primary pt-1 border-t border-light-outline-variant/60">
                      Actor: {log.actorName} ({log.actorRole === 'admin' ? 'Admin' : 'Committee'})
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'deletes' ? (
          <section role="tabpanel" className="flex flex-col gap-gutter-md">
            {deleteRequests.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No pending deletion requests in the queue.
                </p>
              </div>
            ) : (
              deleteRequests.map((req) => {
                const resolved = req.status !== 'pending';
                return (
                  <article
                    key={req.id}
                    className={`rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md transition-opacity ${
                      resolved ? 'opacity-60' : ''
                    }`}
                  >
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <span
                          className={`inline-flex self-start items-center px-gutter-sm py-0.5 rounded-full ${
                            req.status === 'approved'
                              ? 'bg-emerald-tint text-emerald-ink'
                              : req.status === 'rejected'
                                ? 'bg-light-surface-container text-light-on-surface-variant'
                                : 'bg-gold-tint text-gold-ink'
                          }`}
                        >
                          <span className="font-label text-label-sm">
                            {req.status === 'approved'
                              ? 'Approved & Deleted'
                              : req.status === 'rejected'
                                ? 'Request Rejected'
                                : 'Deletion Requested'}
                          </span>
                        </span>
                        <h2 className="font-title text-title-md text-light-on-surface text-balance">
                          {req.entrySummary}
                        </h2>
                      </div>
                    </header>

                    <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {req.counterpartyLabel}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface text-right">
                          {req.counterpartyName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Requested by
                        </span>
                        <span className="font-label text-label-md text-light-on-surface text-right">
                          {req.requesterName}
                        </span>
                      </div>
                      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Reason: {req.reason}
                        </p>
                      </div>
                    </div>

                    <footer className="grid grid-cols-2 gap-gutter-sm">
                      <button
                        type="button"
                        disabled={resolved || busyId === req.id}
                        onClick={() => handleDeleteAction(req.id, 'approve')}
                        className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md bg-light-tertiary text-light-on-tertiary hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary transition-colors duration-state-change ease-state-change"
                      >
                        <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                          check
                        </span>
                        <span className="font-label text-label-md">Approve &amp; Delete</span>
                      </button>
                      <button
                        type="button"
                        disabled={resolved || busyId === req.id}
                        onClick={() => handleDeleteAction(req.id, 'reject')}
                        className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                      >
                        <span className="font-label text-label-md">Reject Request</span>
                      </button>
                    </footer>
                  </article>
                );
              })
            )}
          </section>
        ) : (
          /* 4. New User Signups Tab */
          <section role="tabpanel" className="flex flex-col gap-gutter-md">
            {signupRequests.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No committee signup requests awaiting review.
                </p>
              </div>
            ) : (
              signupRequests.map((req) => {
                const resolved = req.status !== 'pending';
                const digits = req.phone.replace(/\D/g, '');
                const waDigits = digits.length === 10 ? `91${digits}` : digits;
                const verifyWaUrl = waDigits
                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `Hello ${req.fullName}, this is the Admin verifying your Committee Member registration for the ${formatBatchDisplay(req.batch)} batch.`
                    )}`
                  : '';

                return (
                  <article
                    key={req.id}
                    className={`rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md transition-opacity ${
                      resolved ? 'opacity-60' : ''
                    }`}
                  >
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <h2 className="font-title text-title-md text-light-on-surface">
                          {req.fullName}
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {req.phone}
                        </p>
                        {req.email && (
                          <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                            {req.email}
                          </p>
                        )}
                      </div>
                      <span
                        role="status"
                        className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full shrink-0 ${
                          req.status === 'approved'
                            ? 'bg-light-primary-container text-light-on-primary-container'
                            : req.status === 'declined'
                              ? 'bg-expense-tint text-expense-rose'
                              : req.otpChannel === 'email_otp'
                                ? 'bg-emerald-tint text-emerald-ink'
                                : 'bg-gold-tint text-gold-ink'
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-body-sm icon-filled"
                          aria-hidden="true"
                        >
                          {req.otpChannel === 'email_otp' ? 'mark_email_read' : 'call'}
                        </span>
                        <span className="font-label text-label-sm">
                          {req.status === 'approved'
                            ? 'Approved'
                            : req.status === 'declined'
                              ? 'Declined'
                              : req.otpChannel === 'email_otp'
                                ? 'Email OTP Verified'
                                : 'Verify via Call / WA'}
                        </span>
                      </span>
                    </header>

                    <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant gap-gutter-sm flex-wrap">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          10th Batch:
                        </span>
                        <span className="font-label text-label-md text-light-on-surface">
                          {formatBatchDisplay(req.batch)}
                        </span>
                      </div>

                      {!resolved && waDigits && (
                        <div className="flex items-center gap-gutter-xs">
                          <a
                            href={`tel:+${waDigits}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary font-label text-label-sm hover:bg-light-primary-container/30"
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              call
                            </span>
                            Call
                          </a>
                          <a
                            href={verifyWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-incoming/40 bg-emerald-tint text-emerald-ink font-label text-label-sm hover:bg-emerald-incoming hover:text-light-on-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              chat
                            </span>
                            WhatsApp
                          </a>
                        </div>
                      )}
                    </div>

                    <footer className="flex items-center gap-gutter-sm">
                      <button
                        type="button"
                        disabled={resolved || busyId === req.id}
                        onClick={() => handleSignupAction(req.id, 'approve')}
                        className="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                      >
                        <span className="font-label text-label-md">Approve as Committee</span>
                      </button>
                      <button
                        type="button"
                        disabled={resolved || busyId === req.id}
                        onClick={() => handleSignupAction(req.id, 'decline')}
                        className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                      >
                        <span className="font-label text-label-md">Decline</span>
                      </button>
                    </footer>
                  </article>
                );
              })
            )}
          </section>
        )}
      </main>
    </div>
  );
}
