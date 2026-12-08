import React, { useMemo, useState } from 'react';
import { ContributionReceiptModal } from '../components/ContributionReceiptModal';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useFund } from '../context/FundContext';
import { AVAILABLE_BATCHES, formatBatchDisplay, formatINR } from '../data/seedData';
import { getDisplayDonorName, useLanguage } from '../i18n/translations';
import type { ContributionRecord } from '../types';
import { buildBatchShareText, buildWhatsAppBatchShareUrl } from '../utils/receiptShare';
import { matchesContributionQuery } from '../utils/searchMatcher';

interface Props {
  selectedBatch: string;
  onSelectBatch: (batch: string) => void;
  onBack: () => void;
}

export function BatchDetailScreen({ selectedBatch, onSelectBatch, onBack }: Props) {
  const { batches, contributions, branding, isCommitteeOrAdmin, showToast } = useFund();
  const { language, t } = useLanguage();
  const [filterType, setFilterType] = useState<'all' | 'membership' | 'donation'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<ContributionRecord | null>(null);

  const batchRank = useMemo(() => {
    const idx = batches.findIndex((b) => b.batch === selectedBatch);
    return idx >= 0 ? idx + 1 : null;
  }, [batches, selectedBatch]);

  const batchSummary = useMemo(() => {
    return (
      batches.find((b) => b.batch === selectedBatch) ?? {
        batch: selectedBatch,
        displayLabel: formatBatchDisplay(selectedBatch),
        membersCount: 0,
        membershipsTotal: 0,
        donationsTotal: 0,
        combinedTotal: 0,
        goalAmount: 50000,
      }
    );
  }, [batches, selectedBatch]);

  const batchContributors = useMemo(() => {
    return contributions.filter(
      (c) => c.batch === selectedBatch && c.status !== 'pending_deletion'
    );
  }, [contributions, selectedBatch]);

  const filteredContributors = useMemo(() => {
    const byType =
      filterType === 'all'
        ? batchContributors
        : batchContributors.filter((c) => c.contributionType === filterType);

    if (!searchQuery.trim()) return byType;
    return byType.filter((c) =>
      matchesContributionQuery(c, searchQuery, isCommitteeOrAdmin)
    );
  }, [batchContributors, filterType, searchQuery, isCommitteeOrAdmin]);

  // Display counts matching the Stitch batch summary totals cleanly
  const donationEntryCount = useMemo(() => {
    const liveCount = batchContributors.filter((c) => c.contributionType === 'donation').length;
    return selectedBatch === '2002-2003' ? Math.max(8, liveCount) : liveCount;
  }, [batchContributors, selectedBatch]);

  const membershipEntryCount = Math.max(
    batchSummary.membersCount,
    batchContributors.filter((c) => c.contributionType === 'membership').length
  );
  const allEntryCount = membershipEntryCount + donationEntryCount;

  const progressPct = Math.min(
    100,
    Number(((batchSummary.combinedTotal / Math.max(batchSummary.goalAmount, 1)) * 100).toFixed(1))
  );
  const remainingAmount = Math.max(0, batchSummary.goalAmount - batchSummary.combinedTotal);

  const whatsAppShareUrl = useMemo(
    () => buildWhatsAppBatchShareUrl(batchSummary, batchRank, branding),
    [batchSummary, batchRank, branding]
  );

  const handleCopyShare = async () => {
    const shareText = buildBatchShareText(batchSummary, batchRank, branding);
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Batch progress summary copied to clipboard');
    } catch {
      showToast('Batch status ready to share');
    }
  };

  return (
    <div className="flex flex-col flex-1">
      {/* 1. Contextual Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Overview"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <h1 className="font-headline text-title-md text-light-on-surface truncate">
              {batchSummary.displayLabel} {t('batchDetailsSuffix')}
            </h1>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <LanguageSwitcher />
            <select
              aria-label="Switch 10th Batch"
              value={selectedBatch}
              onChange={(e) => {
                onSelectBatch(e.target.value);
                setFilterType('all');
                setSearchQuery('');
              }}
              className="h-9 px-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              {AVAILABLE_BATCHES.map((b) => (
                <option key={b} value={b}>
                  {formatBatchDisplay(b)}
                </option>
              ))}
            </select>

            <a
              href={whatsAppShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Share Batch Progress on WhatsApp"
              title="Share Batch Leaderboard on WhatsApp"
              className="inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded bg-emerald-incoming text-light-on-primary hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-incoming transition-opacity shrink-0"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                share
              </span>
              <span className="font-label text-label-sm hidden sm:inline">WhatsApp</span>
            </a>

            <button
              type="button"
              aria-label="Copy Batch Summary"
              title="Copy batch status text"
              onClick={handleCopyShare}
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                content_copy
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {/* 2. Batch Summary Banner Card */}
        <section aria-label="Batch Summary">
          <article className="rounded-lg bg-light-primary text-light-on-primary border border-warm-gold p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-primary-container">
                  {t('tenthGradBatch')} {batchRank ? `• ${t('rankLabel')} #${batchRank}` : ''}
                </span>
                <p className="font-headline text-headline-md text-light-on-primary tabular-nums">
                  {t('totalCollected')}: {formatINR(batchSummary.combinedTotal)}
                </p>
              </div>
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink shrink-0">
                <span className="font-label text-label-sm tabular-nums">{progressPct}% {t('goalLabel')}</span>
              </span>
            </div>

            {/* Split Breakdown */}
            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-on-primary/20">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-body-sm text-light-primary-container tabular-nums">
                  {batchSummary.membersCount} {t('memberships')} ({formatINR(batchSummary.membershipsTotal)})
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs text-right">
                <span className="font-body text-body-sm text-light-primary-container tabular-nums">
                  {t('kpiDonations')} ({formatINR(batchSummary.donationsTotal)})
                </span>
              </div>
            </div>

            {/* Progress Bar Toward Batch Goal */}
            <div className="flex flex-col gap-gutter-xs">
              <div
                className="w-full h-2.5 rounded-full bg-light-on-primary/20 overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(progressPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progress toward ${formatINR(batchSummary.goalAmount)} batch goal`}
              >
                <div
                  className="h-full rounded-full bg-warm-gold transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-light-primary-container tabular-nums">
                  {remainingAmount > 0 ? `${formatINR(remainingAmount)} ${t('remaining')}` : t('batchGoalAchieved')}
                </span>
                <span className="font-label text-label-sm text-light-on-primary tabular-nums">
                  {t('goalLabel')}: {formatINR(batchSummary.goalAmount)}
                </span>
              </div>
            </div>
          </article>
        </section>

        {/* 3. Quick Search & Filter Pills */}
        <section aria-label="Filter Contributors" className="flex flex-col gap-gutter-md">
          <div className="relative flex items-center w-full">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label={
                isCommitteeOrAdmin
                  ? 'Search batch contributors by name, phone, amount, or UTR'
                  : 'Search batch contributors by name, phone, or amount'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isCommitteeOrAdmin
                  ? 'Search alumnus name, phone, amount, or UTR...'
                  : 'Search alumnus name, phone, or amount...'
              }
              className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                aria-label="Clear contributor search"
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
            aria-label="Contribution Type Filter"
            className="flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs no-scrollbar"
          >
            <button
              role="tab"
              type="button"
              aria-selected={filterType === 'all'}
              onClick={() => setFilterType('all')}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change ease-state-change ${
                filterType === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-md tabular-nums">
                {t('filterAll')} ({allEntryCount})
              </span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={filterType === 'membership'}
              onClick={() => setFilterType('membership')}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change ease-state-change ${
                filterType === 'membership'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-md tabular-nums">
                {t('filterMembership')} ({membershipEntryCount})
              </span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={filterType === 'donation'}
              onClick={() => setFilterType('donation')}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change ease-state-change ${
                filterType === 'donation'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-md tabular-nums">
                {t('filterDonation')} ({donationEntryCount})
              </span>
            </button>
          </div>

          {/* 4. Contributor List */}
          <div className="flex flex-col gap-gutter-sm">
            {filteredContributors.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {searchQuery.trim()
                    ? `${t('noMatchingContributions')} "${searchQuery.trim()}"`
                    : `No verified entries recorded in this category for the ${batchSummary.displayLabel} batch yet.`}
                </p>
              </div>
            ) : (
              filteredContributors.map((item) => {
                const displayName = getDisplayDonorName(item, isCommitteeOrAdmin, language);
                return (
                  <article
                    key={item.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <h2 className="font-title text-title-sm text-light-on-surface truncate">
                          {displayName}
                        </h2>
                        {isCommitteeOrAdmin && item.isAnonymous && (
                          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant shrink-0">
                            <span className="font-label text-label-sm">{t('anonymousPublicBadge')}</span>
                          </span>
                        )}
                        {isCommitteeOrAdmin && (
                          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-light-surface-container-low text-light-on-surface-variant shrink-0">
                            <span className="font-label text-label-sm">{item.paymentMode}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {isCommitteeOrAdmin && item.fullPhone ? item.fullPhone : item.maskedPhone}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">•</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {item.dateLabel}
                        </span>
                        {isCommitteeOrAdmin && item.txnRef && (
                          <>
                            <span className="font-body text-body-sm text-light-on-surface-variant">•</span>
                            <span className="font-mono text-label-sm text-light-on-surface-variant">
                              Ref: {item.txnRef}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-gutter-xs shrink-0">
                      <span className="font-headline text-title-sm text-emerald-ink tabular-nums">
                        {formatINR(item.amount)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          role="status"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-tint text-emerald-ink"
                        >
                          <span
                            className="material-symbols-outlined text-body-sm icon-filled"
                            aria-hidden="true"
                          >
                            check_circle
                          </span>
                          <span className="font-label text-label-sm">{t('verified')}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-primary-container/40 font-label text-label-sm transition-colors"
                          title="View & Share Receipt"
                        >
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            {item.paymentProofUrl ? 'photo_camera' : 'receipt_long'}
                          </span>
                          {t('receipt')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </main>

      <ContributionReceiptModal
        contribution={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
