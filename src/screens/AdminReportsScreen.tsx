import React, { useMemo, useState } from 'react';
import { useFund } from '../context/FundContext';
import {
  AVAILABLE_BATCHES,
  EXPENSE_CATEGORIES,
  formatBatchDisplay,
  formatINR,
} from '../data/seedData';
import type { AppView, ContributionType, ExpenseCategory, PaymentMode } from '../types';
import {
  exportCustomFlowExcel,
  exportCustomFlowPdf,
  type CustomFlowEntry,
} from '../utils/exportReports';
import { matchesContributionQuery, matchesExpenseQuery } from '../utils/searchMatcher';

interface Props {
  onNavigate: (view: AppView) => void;
}

type FlowDirection = 'both' | 'inward' | 'outward';

export function AdminReportsScreen({ onNavigate }: Props) {
  const { contributions, expenses, branding, isAdmin, showToast } = useFund();

  const [flowDirection, setFlowDirection] = useState<FlowDirection>('both');
  const [searchQuery, setSearchQuery] = useState('');
  const [inwardType, setInwardType] = useState<'all' | ContributionType>('all');
  const [paymentModeFilter, setPaymentModeFilter] = useState<'all' | PaymentMode>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [includePending, setIncludePending] = useState(false);

  // Track explicitly excluded row IDs so all newly filtered entries start selected by default
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(new Set());

  const activeBatchesWithData = useMemo(() => {
    const present = new Set(contributions.map((c) => c.batch));
    return AVAILABLE_BATCHES.filter((b) => present.has(b));
  }, [contributions]);

  const filteredEntries = useMemo<CustomFlowEntry[]>(() => {
    const list: CustomFlowEntry[] = [];
    const q = searchQuery.trim();

    if (flowDirection === 'both' || flowDirection === 'inward') {
      for (const c of contributions) {
        if (!includePending && c.status === 'pending_deletion') continue;
        if (inwardType !== 'all' && c.contributionType !== inwardType) continue;
        if (paymentModeFilter !== 'all' && c.paymentMode !== paymentModeFilter) continue;
        if (batchFilter !== 'all' && c.batch !== batchFilter) continue;
        if (q && !matchesContributionQuery(c, q, true)) continue;

        list.push({
          id: `in_${c.id}`,
          direction: 'inward',
          dateLabel: c.dateLabel,
          title: c.alumnusName,
          subLabel: `${formatBatchDisplay(c.batch)} Batch • ${
            c.contributionType === 'membership' ? 'Membership' : 'Event Donation'
          }`,
          modeOrVendor: c.paymentMode,
          reference: c.txnRef || 'Verified',
          phoneOrPaidBy: c.fullPhone || c.maskedPhone,
          amount: c.amount,
          statusLabel: c.status === 'verified' ? 'Verified' : 'Pending Deletion',
        });
      }
    }

    if (flowDirection === 'both' || flowDirection === 'outward') {
      for (const e of expenses) {
        if (!includePending && e.status === 'pending_deletion') continue;
        if (expenseCategoryFilter !== 'all' && e.category !== expenseCategoryFilter) continue;
        if (q && !matchesExpenseQuery(e, q)) continue;

        list.push({
          id: `out_${e.id}`,
          direction: 'outward',
          dateLabel: e.dateLabel,
          title: e.title,
          subLabel: e.categoryLabel,
          modeOrVendor: e.vendor,
          reference: e.invoiceNumber,
          phoneOrPaidBy: e.paidBy,
          amount: e.amount,
          statusLabel: e.status === 'active' ? 'Logged' : 'Pending Deletion',
        });
      }
    }

    return list;
  }, [
    contributions,
    expenses,
    flowDirection,
    searchQuery,
    inwardType,
    paymentModeFilter,
    batchFilter,
    expenseCategoryFilter,
    includePending,
  ]);

  const selectedEntries = useMemo(
    () => filteredEntries.filter((entry) => !deselectedIds.has(entry.id)),
    [filteredEntries, deselectedIds]
  );

  const summary = useMemo(() => {
    let inwardTotal = 0;
    let inwardCount = 0;
    let outwardTotal = 0;
    let outwardCount = 0;

    for (const item of selectedEntries) {
      if (item.direction === 'inward') {
        inwardTotal += item.amount;
        inwardCount += 1;
      } else {
        outwardTotal += item.amount;
        outwardCount += 1;
      }
    }

    return {
      inwardTotal,
      inwardCount,
      outwardTotal,
      outwardCount,
      netFlow: inwardTotal - outwardTotal,
    };
  }, [selectedEntries]);

  const flowLabel =
    flowDirection === 'inward'
      ? 'Inward Money Flow Only'
      : flowDirection === 'outward'
        ? 'Outward Money Flow Only'
        : 'Combined Inward & Outward Money Flow';

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (flowDirection !== 'outward') {
      if (inwardType !== 'all') {
        parts.push(`Type: ${inwardType === 'membership' ? 'Membership' : 'Donation'}`);
      }
      if (paymentModeFilter !== 'all') {
        parts.push(`Mode: ${paymentModeFilter}`);
      }
      if (batchFilter !== 'all') {
        parts.push(`Batch: ${formatBatchDisplay(batchFilter)}`);
      }
    }
    if (flowDirection !== 'inward' && expenseCategoryFilter !== 'all') {
      const cat = EXPENSE_CATEGORIES.find((c) => c.id === expenseCategoryFilter);
      parts.push(`Category: ${cat?.label || expenseCategoryFilter}`);
    }
    if (searchQuery.trim()) {
      parts.push(`Search: "${searchQuery.trim()}"`);
    }
    if (selectedEntries.length !== filteredEntries.length) {
      parts.push(`Manual Selection: ${selectedEntries.length} of ${filteredEntries.length}`);
    }
    return parts.length > 0 ? parts.join(' • ') : 'All Active Records';
  }, [
    flowDirection,
    inwardType,
    paymentModeFilter,
    batchFilter,
    expenseCategoryFilter,
    searchQuery,
    selectedEntries.length,
    filteredEntries.length,
  ]);

  const toggleRow = (id: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      filteredEntries.forEach((e) => next.delete(e.id));
      return next;
    });
  };

  const handleClearSelection = () => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      filteredEntries.forEach((e) => next.add(e.id));
      return next;
    });
  };

  const handleResetFilters = () => {
    setFlowDirection('both');
    setSearchQuery('');
    setInwardType('all');
    setPaymentModeFilter('all');
    setBatchFilter('all');
    setExpenseCategoryFilter('all');
    setIncludePending(false);
    setDeselectedIds(new Set());
  };

  const handleExportExcel = () => {
    if (selectedEntries.length === 0) {
      showToast('Select at least one entry to export');
      return;
    }
    exportCustomFlowExcel({
      appName: branding.appName,
      schoolLocation: branding.schoolLocation,
      flowLabel,
      filterSummary,
      entries: selectedEntries,
    });
    showToast(`Exported ${selectedEntries.length} flow records to Excel`);
  };

  const handleExportPdf = () => {
    if (selectedEntries.length === 0) {
      showToast('Select at least one entry to export');
      return;
    }
    exportCustomFlowPdf({
      appName: branding.appName,
      schoolLocation: branding.schoolLocation,
      flowLabel,
      filterSummary,
      entries: selectedEntries,
    });
    showToast(`Exported ${selectedEntries.length} flow records to PDF`);
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center p-gutter-xl text-center gap-gutter-md">
        <span className="material-symbols-outlined text-4xl text-warm-gold" aria-hidden="true">
          lock
        </span>
        <h1 className="font-headline text-title-lg text-light-on-surface">Admin Reports Only</h1>
        <p className="font-body text-body-md text-light-on-surface-variant max-w-sm">
          Sign in with an approved Admin account to view and export inward &amp; outward cash flow reports.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md"
        >
          Back to Overview
        </button>
      </div>
    );
  }

  const allFilteredSelected =
    filteredEntries.length > 0 && selectedEntries.length === filteredEntries.length;

  return (
    <div className="flex flex-col flex-1">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-title-lg text-light-primary icon-filled" aria-hidden="true">
              assessment
            </span>
            <div className="min-w-0">
              <h1 className="font-headline text-title-md text-light-on-surface truncate">
                Money Flow Reports
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                Inward &amp; Outward Cash Flow Utility
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              disabled={selectedEntries.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-emerald-incoming/40 bg-emerald-tint text-emerald-ink hover:bg-emerald-incoming hover:text-light-on-primary disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                table_view
              </span>
              <span className="font-label text-label-sm">Export Excel</span>
            </button>

            <button
              type="button"
              disabled={selectedEntries.length === 0}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-md text-warm-gold" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="font-label text-label-sm">Export PDF</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {/* 1. Flow Direction Selector & Dynamic Filters */}
        <section
          aria-label="Cash Flow Report Filters"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-sm text-light-on-surface">
              1. Select Money Flow &amp; Criteria
            </h2>
            <button
              type="button"
              onClick={handleResetFilters}
              className="font-label text-label-sm text-light-primary hover:underline"
            >
              Reset All
            </button>
          </div>

          {/* 3-Way Flow Segmented Selector */}
          <div
            role="tablist"
            aria-label="Money Flow Direction"
            className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant"
          >
            {(
              [
                { id: 'both', label: 'Inward + Outward', icon: 'swap_vert' },
                { id: 'inward', label: 'Inward Only', icon: 'south_west' },
                { id: 'outward', label: 'Outward Only', icon: 'north_east' },
              ] as const
            ).map((opt) => {
              const active = flowDirection === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setFlowDirection(opt.id)}
                  className={`inline-flex items-center justify-center gap-1 py-2 px-2 rounded transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {opt.icon}
                  </span>
                  <span className="font-label text-label-sm whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative flex items-center w-full">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label="Filter report entries by name, phone, batch, amount, UTR, vendor, or invoice"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name, phone, batch, amount, UTR, vendor, or invoice..."
              className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 w-7 h-7 inline-flex items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          {/* Granular Dropdown Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {flowDirection !== 'outward' && (
              <>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Inward Type
                  </label>
                  <select
                    value={inwardType}
                    onChange={(e) => setInwardType(e.target.value as 'all' | ContributionType)}
                    className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="all">All Inward (Membership + Donation)</option>
                    <option value="membership">Membership Only (₹1,000)</option>
                    <option value="donation">Event Donations Only</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Payment Mode
                  </label>
                  <select
                    value={paymentModeFilter}
                    onChange={(e) => setPaymentModeFilter(e.target.value as 'all' | PaymentMode)}
                    className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="all">All Payment Modes</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    10th Standard Batch
                  </label>
                  <select
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="all">All Batches</option>
                    {activeBatchesWithData.map((b) => (
                      <option key={b} value={b}>
                        {formatBatchDisplay(b)} Batch
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {flowDirection !== 'inward' && (
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  Outward Expense Category
                </label>
                <select
                  value={expenseCategoryFilter}
                  onChange={(e) =>
                    setExpenseCategoryFilter(e.target.value as 'all' | ExpenseCategory)
                  }
                  className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="all">All Expense Categories</option>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-gutter-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="w-4 h-4 rounded accent-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Include entries flagged as Pending Deletion
            </span>
          </label>
        </section>

        {/* 2. Live Selected Cash Flow Summary (3 Cards) */}
        <section aria-label="Selected Cash Flow Summary" className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <article className="rounded-lg bg-emerald-tint border border-emerald-incoming/30 p-gutter-md flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-emerald-ink">Selected Inward</span>
              <span className="material-symbols-outlined text-title-sm text-emerald-incoming" aria-hidden="true">
                south_west
              </span>
            </div>
            <p className="font-headline text-title-lg text-emerald-ink tabular-nums">
              +{formatINR(summary.inwardTotal)}
            </p>
            <p className="font-body text-label-sm text-emerald-ink/80 tabular-nums">
              {summary.inwardCount} Contributions
            </p>
          </article>

          <article className="rounded-lg bg-expense-tint border border-expense-rose/30 p-gutter-md flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-expense-rose">Selected Outward</span>
              <span className="material-symbols-outlined text-title-sm text-expense-rose" aria-hidden="true">
                north_east
              </span>
            </div>
            <p className="font-headline text-title-lg text-expense-rose tabular-nums">
              -{formatINR(summary.outwardTotal)}
            </p>
            <p className="font-body text-label-sm text-expense-rose/80 tabular-nums">
              {summary.outwardCount} Expense Bills
            </p>
          </article>

          <article className="rounded-lg bg-light-primary text-light-on-primary border border-warm-gold p-gutter-md flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-light-primary-container">Net Flow</span>
              <span className="material-symbols-outlined text-title-sm text-warm-gold icon-filled" aria-hidden="true">
                account_balance
              </span>
            </div>
            <p className="font-headline text-title-lg text-light-on-primary tabular-nums">
              {summary.netFlow < 0 ? '-' : ''}
              {formatINR(Math.abs(summary.netFlow))}
            </p>
            <p className="font-body text-label-sm text-light-primary-container tabular-nums">
              {selectedEntries.length} of {filteredEntries.length} Selected
            </p>
          </article>
        </section>

        {/* 3. Selectable Cash Flow Ledger Preview */}
        <section aria-label="Selectable Transactions for Export" className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div className="flex items-center gap-gutter-xs">
              <h2 className="font-headline text-title-sm text-light-on-surface">
                2. Review &amp; Select Entries ({selectedEntries.length}/{filteredEntries.length})
              </h2>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={allFilteredSelected ? handleClearSelection : handleSelectAllFiltered}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                {allFilteredSelected ? 'Deselect All' : 'Select All Filtered'}
              </button>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No inward or outward transactions match your selected criteria.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-xs">
              {filteredEntries.map((entry) => {
                const isSelected = !deselectedIds.has(entry.id);
                const isInward = entry.direction === 'inward';
                return (
                  <label
                    key={entry.id}
                    className={`rounded-md border p-gutter-md flex items-start gap-gutter-sm cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-light-surface-container-lowest border-light-primary/50'
                        : 'bg-light-surface-container-low/60 border-light-outline-variant opacity-65'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRow(entry.id)}
                      className="mt-1 w-4 h-4 rounded accent-light-primary shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-label text-label-sm ${
                              isInward
                                ? 'bg-emerald-tint text-emerald-ink'
                                : 'bg-expense-tint text-expense-rose'
                            }`}
                          >
                            <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                              {isInward ? 'south_west' : 'north_east'}
                            </span>
                            {isInward ? 'Inward' : 'Outward'}
                          </span>
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {entry.subLabel}
                          </span>
                        </div>
                        <p className="font-title text-title-sm text-light-on-surface truncate">
                          {entry.title}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                          {entry.dateLabel} • {entry.modeOrVendor} • {entry.reference}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-headline text-title-sm tabular-nums ${
                            isInward ? 'text-emerald-ink' : 'text-expense-rose'
                          }`}
                        >
                          {isInward ? '+' : '-'}
                          {formatINR(entry.amount)}
                        </p>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          {entry.statusLabel}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {/* Bottom Export Action Bar */}
          {filteredEntries.length > 0 && (
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm mt-gutter-sm">
              <button
                type="button"
                disabled={selectedEntries.length === 0}
                onClick={handleExportExcel}
                className="inline-flex items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-md rounded-md border border-emerald-incoming bg-emerald-tint text-emerald-ink hover:bg-emerald-incoming hover:text-light-on-primary disabled:opacity-50 transition-colors"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  table_view
                </span>
                <span className="font-label text-label-md">
                  Download Selected Excel ({selectedEntries.length})
                </span>
              </button>

              <button
                type="button"
                disabled={selectedEntries.length === 0}
                onClick={handleExportPdf}
                className="inline-flex items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-50 transition-colors"
              >
                <span className="material-symbols-outlined text-title-sm text-warm-gold" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span className="font-label text-label-md">
                  Download Selected PDF ({selectedEntries.length})
                </span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
