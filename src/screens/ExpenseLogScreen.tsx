import React, { useMemo, useState } from 'react';
import { useFund } from '../context/FundContext';
import { EXPENSE_CATEGORIES, formatINR } from '../data/seedData';
import { isSafeHttpOrBlobUrl } from '../lib/supabase';
import type { AppView, ExpenseCategory, ExpenseRecord } from '../types';
import { matchesExpenseQuery } from '../utils/searchMatcher';

interface Props {
  onNavigate: (view: AppView) => void;
}

function getCategoryBadgeClasses(category: ExpenseCategory): string {
  switch (category) {
    case 'stage':
      return 'bg-light-primary-container text-light-on-primary-container';
    case 'catering':
      return 'bg-gold-tint text-gold-ink';
    case 'mementos':
      return 'bg-emerald-tint text-emerald-ink';
    default:
      return 'bg-light-surface-container-low text-light-on-surface-variant';
  }
}

export function ExpenseLogScreen({ onNavigate }: Props) {
  const { expenses, totals } = useFund();
  const [selectedCategory, setSelectedCategory] = useState<'all' | ExpenseCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<ExpenseRecord | null>(null);

  const visibleExpenses = useMemo(() => {
    const activeList = expenses.filter((e) => e.status !== 'pending_deletion');
    const byCat =
      selectedCategory === 'all'
        ? activeList
        : activeList.filter((e) => e.category === selectedCategory);
    if (!searchQuery.trim()) return byCat;
    return byCat.filter((e) => matchesExpenseQuery(e, searchQuery));
  }, [expenses, selectedCategory, searchQuery]);

  return (
    <div className="flex flex-col flex-1">
      {/* 1. Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <h1 className="font-headline text-title-md text-light-on-surface truncate">
              Transparent Expense Log
            </h1>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink border border-warm-gold/40 shrink-0"
            >
              <span className="font-label text-label-sm tabular-nums">
                Total Spent: {formatINR(totals.expensesTotal)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('committee-ledger')}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors whitespace-nowrap"
              title="Open Committee Member Ledger"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                fact_check
              </span>
              <span className="font-label text-label-sm">Ledger</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {/* 2. Search & Category Filter Chips */}
        <section aria-label="Search and Filter Expenses" className="flex flex-col gap-gutter-md">
          <div className="relative flex items-center w-full">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label="Search expenses by title, vendor, amount, paid by, or invoice number"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, vendor, amount (e.g. 45000), paid by, or invoice..."
              className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                aria-label="Clear expense search"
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
            aria-label="Expense Categories"
            className="flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs no-scrollbar"
          >
            <button
              role="tab"
              type="button"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change ease-state-change ${
                selectedCategory === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-md">All</span>
            </button>

            {EXPENSE_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change ease-state-change ${
                    isSelected
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
                  }`}
                >
                  <span className="font-label text-label-md whitespace-nowrap">{cat.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Expense Cards List */}
        <section aria-label="Logged Expense Bills" className="flex flex-col gap-gutter-md">
          {visibleExpenses.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                {searchQuery.trim()
                  ? `No expense bills matched "${searchQuery.trim()}".`
                  : 'No expense bills logged in this category yet.'}
              </p>
            </div>
          ) : (
            visibleExpenses.map((exp) => (
              <article
                key={exp.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
              >
                <header className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span
                      className={`inline-flex self-start items-center px-gutter-sm py-0.5 rounded-full ${getCategoryBadgeClasses(exp.category)}`}
                    >
                      <span className="font-label text-label-sm">{exp.categoryLabel}</span>
                    </span>
                    <h2 className="font-title text-title-md text-light-on-surface text-balance">
                      {exp.title}
                    </h2>
                  </div>
                  <p className="font-headline text-headline-md text-light-on-surface tabular-nums shrink-0">
                    {formatINR(exp.amount)}
                  </p>
                </header>

                <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Vendor</p>
                    <p className="font-label text-label-md text-light-on-surface">{exp.vendor}</p>
                  </div>
                  <div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Date</p>
                    <p className="font-label text-label-md text-light-on-surface">{exp.dateLabel}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Paid by Committee Member
                    </p>
                    <p className="font-label text-label-md text-light-on-surface">{exp.paidBy}</p>
                  </div>
                </div>

                <footer>
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(exp)}
                    className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-primary-container/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
                  >
                    <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                      receipt_long
                    </span>
                    <span className="font-label text-label-md">View Receipt Bill</span>
                  </button>
                </footer>
              </article>
            ))
          )}
        </section>
      </main>

      {/* Receipt Preview Modal */}
      {activeReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setActiveReceipt(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-title-md text-emerald-incoming icon-filled" aria-hidden="true">
                  verified
                </span>
                <h2 id="receipt-modal-title" className="font-headline text-title-md text-light-on-surface">
                  Verified Bill Receipt
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close receipt modal"
                onClick={() => setActiveReceipt(null)}
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {activeReceipt.receiptUrl && isSafeHttpOrBlobUrl(activeReceipt.receiptUrl) ? (
              <div className="rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low">
                <img
                  src={activeReceipt.receiptUrl}
                  alt={`Receipt bill for ${activeReceipt.title}`}
                  className="w-full max-h-56 object-contain bg-light-surface-container-low"
                />
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low p-gutter-md flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-lg text-light-primary shrink-0" aria-hidden="true">
                  receipt_long
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Verified digital ledger voucher ({activeReceipt.invoiceNumber}). Uploaded bill photos appear here automatically.
                </p>
              </div>
            )}

            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <p className="font-title text-title-sm text-light-on-surface">{activeReceipt.title}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Vendor: {activeReceipt.vendor}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Paid by: {activeReceipt.paidBy} • {activeReceipt.dateLabel}
              </p>
              <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
                <span className="font-mono text-label-sm text-light-on-surface-variant">
                  {activeReceipt.invoiceNumber}
                </span>
                <span className="font-headline text-title-md text-light-primary tabular-nums">
                  {formatINR(activeReceipt.amount)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-royal-navy/90 transition-colors"
            >
              <span className="font-label text-label-md">Close Receipt</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
