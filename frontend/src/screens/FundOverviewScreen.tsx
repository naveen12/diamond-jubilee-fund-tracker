import React, { useMemo, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { BatchCoordinatorsCard } from '../components/BatchCoordinatorsCard';
import { ContributionReceiptModal } from '../components/ContributionReceiptModal';
import { DonorRecognitionWall } from '../components/DonorRecognitionWall';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PWAInstallButton } from '../components/PWAControls';
import { SchoolCrest } from '../components/SchoolCrest';
import { UpiQrModal } from '../components/UpiQrModal';
import { WorkProgressGallery } from '../components/WorkProgressGallery';
import { useFund } from '../context/FundContext';
import { formatBatchDisplay, formatCompactINR, formatINR } from '../data/seedData';
import { getDisplayDonorName, useLanguage, type TranslationKey } from '../i18n/translations';
import { downloadBackendReport } from '../lib/supabase';
import type { AppLanguage, AppView, ContributionRecord } from '../types';
import { exportFundExcel, exportFundPdf } from '../utils/exportReports';
import { buildWhatsAppBatchShareUrl } from '../utils/receiptShare';
import { matchesBatchQuery, matchesContributionQuery } from '../utils/searchMatcher';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

interface Props {
  onSelectBatch: (batch: string) => void;
  onNavigate: (view: AppView) => void;
}

function getEventCountdownLabel(
  eventDate: string,
  language: AppLanguage,
  t: (key: TranslationKey) => string
): { badge: string; formattedDate: string } | null {
  if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return null;
  const [y, m, d] = eventDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.ceil((target.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
  const formattedDate = target.toLocaleDateString(language === 'te' ? 'te-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  if (diffDays > 1) return { badge: `${diffDays} ${t('daysToGo')}`, formattedDate };
  if (diffDays === 1) return { badge: t('tomorrow'), formattedDate };
  if (diffDays === 0) return { badge: t('eventToday'), formattedDate };
  return { badge: t('celebrationCompleted'), formattedDate };
}

export function FundOverviewScreen({ onSelectBatch, onNavigate }: Props) {
  const { totals, batches, contributions, expenses, branding, isCommitteeOrAdmin, showToast } = useFund();
  const { language, t } = useLanguage();
  const [chartTab, setChartTab] = useState<'batches' | 'expenses'>('batches');
  const [searchQuery, setSearchQuery] = useState('');
  const [upiQrOpen, setUpiQrOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ContributionRecord | null>(null);

  const topBatches = useMemo(() => batches.slice(0, 5), [batches]);

  const totalCollected = totals.membershipsTotal + totals.donationsTotal;
  const targetGoal = Math.max(branding.targetGoalAmount || 500000, 1);
  const goalPct = Math.min(100, Number(((totalCollected / targetGoal) * 100).toFixed(1)));
  const goalRemaining = Math.max(0, targetGoal - totalCollected);
  const countdown = useMemo(
    () => getEventCountdownLabel(branding.eventDate, language, t),
    [branding.eventDate, language, t]
  );

  const batchRankMap = useMemo(() => {
    const map = new Map<string, number>();
    batches.forEach((b, idx) => map.set(b.batch, idx + 1));
    return map;
  }, [batches]);

  const trimmedQuery = searchQuery.trim();

  const matchingContributions = useMemo(() => {
    if (!trimmedQuery) return [];
    return contributions
      .filter((c) => c.status !== 'pending_deletion')
      .filter((c) => matchesContributionQuery(c, trimmedQuery, isCommitteeOrAdmin));
  }, [contributions, trimmedQuery, isCommitteeOrAdmin]);

  const filteredBatches = useMemo(() => {
    if (!trimmedQuery) return batches;
    const matchedBatchKeys = new Set(matchingContributions.map((c) => c.batch));
    return batches.filter(
      (b) => matchesBatchQuery(b, trimmedQuery) || matchedBatchKeys.has(b.batch)
    );
  }, [batches, trimmedQuery, matchingContributions]);

  // Chart.js Horizontal Bar Data — Top Contributing 10th Batches
  const batchBarData = useMemo(
    () => ({
      labels: topBatches.map((b) => `${b.displayLabel}`),
      datasets: [
        {
          label: 'Combined ₹',
          data: topBatches.map((b) => b.combinedTotal),
          backgroundColor: ['#1E3A8A', '#1E3A8A', '#059669', '#059669', '#D97706'],
          borderRadius: 6,
          barThickness: 18,
        },
      ],
    }),
    [topBatches]
  );

  const batchBarOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_event, elements) => {
        if (elements.length > 0) {
          const picked = topBatches[elements[0].index];
          if (picked) onSelectBatch(picked.batch);
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${formatINR(Number(ctx.raw || 0))}`,
          },
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: {
            color: '#475569',
            font: { family: 'Instrument Sans, sans-serif', size: 11 },
            callback: (val) => formatCompactINR(Number(val)),
          },
        },
        y: {
          grid: { display: false },
          ticks: {
            color: '#0F172A',
            font: { family: 'Red Hat Text, sans-serif', size: 12, weight: 600 },
          },
        },
      },
    }),
    [topBatches, onSelectBatch]
  );

  // Compute dynamic expense breakdown segments for Chart.js Doughnut chart
  const expenseSegments = useMemo(() => {
    const sums = {
      venueStage: 0,
      catering: 0,
      mementos: 0,
      other: 0,
    };
    for (const exp of expenses) {
      if (exp.category === 'stage' || exp.category === 'logistics') {
        sums.venueStage += exp.amount;
      } else if (exp.category === 'catering') {
        sums.catering += exp.amount;
      } else if (exp.category === 'mementos') {
        sums.mementos += exp.amount;
      } else {
        sums.other += exp.amount;
      }
    }
    const total = Math.max(sums.venueStage + sums.catering + sums.mementos + sums.other, 1);
    const raw = [
      { label: 'Venue & Pandal', value: sums.venueStage, color: '#1E3A8A', dotClass: 'bg-light-primary' },
      { label: 'Catering & Gala', value: sums.catering, color: '#D97706', dotClass: 'bg-warm-gold' },
      { label: 'Souvenirs', value: sums.mementos, color: '#059669', dotClass: 'bg-emerald-incoming' },
      { label: 'Hospitality & Misc', value: sums.other, color: '#68788F', dotClass: 'bg-light-outline' },
    ];

    return raw.map((seg) => ({
      ...seg,
      pct: Math.round((seg.value / total) * 100),
    }));
  }, [expenses]);

  const expenseDoughnutData = useMemo(
    () => ({
      labels: expenseSegments.map((s) => s.label),
      datasets: [
        {
          data: expenseSegments.map((s) => s.value),
          backgroundColor: expenseSegments.map((s) => s.color),
          borderWidth: 2,
          borderColor: '#FFFFFF',
          hoverOffset: 4,
        },
      ],
    }),
    [expenseSegments]
  );

  const expenseDoughnutOptions = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: true,
      cutout: '70%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${formatINR(Number(ctx.raw || 0))}`,
          },
        },
      },
    }),
    []
  );

  const handleExportExcel = async () => {
    const usedBackend = await downloadBackendReport('excel');
    if (!usedBackend) {
      exportFundExcel({
        ...totals,
        batches,
        contributions,
        expenses,
        appName: branding.appName,
        schoolLocation: branding.schoolLocation,
        includePaymentDetails: isCommitteeOrAdmin,
      });
    }
    showToast('Excel ledger downloaded');
  };

  const handleExportPdf = async () => {
    const usedBackend = await downloadBackendReport('pdf');
    if (!usedBackend) {
      exportFundPdf({
        ...totals,
        batches,
        contributions,
        expenses,
        appName: branding.appName,
        schoolLocation: branding.schoolLocation,
      });
    }
    showToast('PDF audit report ready');
  };

  return (
    <div className="flex flex-col flex-1">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0 flex-1">
            <SchoolCrest size="sm" />
            <div className="min-w-0">
              <h1 className="font-headline text-title-sm text-light-on-surface leading-tight text-balance truncate">
                {branding.appName}
              </h1>
              {branding.schoolLocation && (
                <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                  {branding.schoolLocation}
                </p>
              )}
            </div>
          </div>

          {/* Compact Outline Action Buttons + Language Toggle */}
          <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap justify-end">
            <LanguageSwitcher />
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-md text-emerald-incoming" aria-hidden="true">
                table_view
              </span>
              <span className="font-label text-label-sm hidden sm:inline">{t('exportExcel')}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-md text-expense-rose" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="font-label text-label-sm hidden sm:inline">{t('pdfReport')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Dashboard Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {/* 2. Hero KPI Summary (2x2 Card Grid) */}
        <section aria-label="Fund Summary Metrics" className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-2 gap-gutter-md items-stretch">
            {/* Card 1: Memberships */}
            <article className="h-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-start justify-between gap-gutter-xs">
                <h2 className="font-label text-label-sm text-light-on-surface-variant">
                  {t('kpiMemberships')}
                </h2>
                <span className="material-symbols-outlined text-title-md text-emerald-incoming shrink-0" aria-hidden="true">
                  verified_user
                </span>
              </header>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                  {formatINR(totals.membershipsTotal)}
                </p>
                <p className="font-body text-body-sm text-emerald-ink tabular-nums">
                  {totals.membershipsCount} {t('kpiAlumniPaid')}
                </p>
              </div>
            </article>

            {/* Card 2: Event Donations */}
            <article className="h-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-start justify-between gap-gutter-xs">
                <h2 className="font-label text-label-sm text-light-on-surface-variant">
                  {t('kpiDonations')}
                </h2>
                <span className="material-symbols-outlined text-title-md text-emerald-incoming shrink-0" aria-hidden="true">
                  volunteer_activism
                </span>
              </header>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                  {formatINR(totals.donationsTotal)}
                </p>
                <p className="font-body text-body-sm text-emerald-ink tabular-nums">
                  {totals.donationsCount} {t('kpiContributions')}
                </p>
              </div>
            </article>

            {/* Card 3: Total Expenses */}
            <article
              onClick={isCommitteeOrAdmin ? () => onNavigate('expenses') : undefined}
              role={isCommitteeOrAdmin ? 'button' : undefined}
              tabIndex={isCommitteeOrAdmin ? 0 : undefined}
              onKeyDown={
                isCommitteeOrAdmin
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') onNavigate('expenses');
                    }
                  : undefined
              }
              className={`h-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm ${
                isCommitteeOrAdmin ? 'hover:border-light-primary transition-colors cursor-pointer' : ''
              }`}
            >
              <header className="flex items-start justify-between gap-gutter-xs">
                <h2 className="font-label text-label-sm text-light-on-surface-variant">
                  {t('kpiExpenses')}
                </h2>
                <span className="material-symbols-outlined text-title-md text-expense-rose shrink-0" aria-hidden="true">
                  receipt_long
                </span>
              </header>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                  {formatINR(totals.expensesTotal)}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {totals.expensesCount} {t('kpiBillsLogged')}
                </p>
              </div>
            </article>

            {/* Card 4: Highlighted Net Balance in Hand */}
            <article className="h-full rounded-lg bg-light-primary text-light-on-primary border border-warm-gold p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm">
              <header className="flex items-start justify-between gap-gutter-xs">
                <h2 className="font-label text-label-sm text-light-primary-container">
                  {t('kpiNetBalance')}
                </h2>
                <span
                  className="material-symbols-outlined text-title-md text-warm-gold icon-filled shrink-0"
                  aria-hidden="true"
                >
                  account_balance_wallet
                </span>
              </header>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-headline text-headline-md text-light-on-primary tabular-nums">
                  {formatINR(totals.netBalance)}
                </p>
                <p className="font-body text-body-sm text-light-primary-container">
                  {t('kpiVerifiedReserve')}
                </p>
              </div>
            </article>
          </div>

          {/* Fundraising Target Goal, Event Countdown & Official UPI QR Banner */}
          <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="flex items-center gap-gutter-xs flex-wrap">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    {t('fundraisingGoal')}
                  </span>
                  {countdown && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold-tint text-gold-ink">
                      <span className="material-symbols-outlined text-label-sm icon-filled" aria-hidden="true">
                        event
                      </span>
                      <span className="font-label text-label-sm tabular-nums">
                        {countdown.badge} • {countdown.formattedDate}
                      </span>
                    </span>
                  )}
                </div>
                <p className="font-headline text-title-md text-light-on-surface tabular-nums">
                  {formatINR(totalCollected)}{' '}
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {t('ofTarget')} {formatINR(targetGoal)} ({goalPct}%)
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setUpiQrOpen(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-title-sm text-warm-gold" aria-hidden="true">
                  qr_code_2
                </span>
                <span className="font-label text-label-md">{t('contributeUpiQr')}</span>
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <div
                className="w-full h-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(goalPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Overall Diamond Jubilee fundraising progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-light-primary via-emerald-incoming to-warm-gold transition-all duration-300"
                  style={{ width: `${goalPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {goalRemaining > 0
                    ? `${formatINR(goalRemaining)} ${t('remainingToGoal')}`
                    : t('goalAchieved')}
                </span>
                {branding.helplineContact && (
                  <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant">
                    <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                      support_agent
                    </span>
                    <span>{t('helpline')}: </span>
                    <strong className="font-label text-light-primary">{branding.helplineContact}</strong>
                  </span>
                )}
              </div>
            </div>
          </article>
        </section>

        {/* 2B. Completed Works & Event Progress Visual Photo Gallery (View Mode) */}
        <WorkProgressGallery />

        {/* 3. Visual Analytics Section (Chart.js) */}
        <section aria-label="Visual Analytics">
          <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  {t('fundAnalytics')}
                </h2>
                <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink">
                  <span className="font-label text-label-sm">1966–2026</span>
                </span>
              </div>

              {/* Tab Switcher */}
              <div
                role="tablist"
                aria-label="Analytics Charts"
                className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={chartTab === 'batches'}
                  onClick={() => setChartTab('batches')}
                  className={`py-gutter-xs px-gutter-sm rounded transition-colors duration-state-change ease-state-change ${
                    chartTab === 'batches'
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="font-label text-label-md">{t('top10thBatches')}</span>
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={chartTab === 'expenses'}
                  onClick={() => setChartTab('expenses')}
                  className={`py-gutter-xs px-gutter-sm rounded transition-colors duration-state-change ease-state-change ${
                    chartTab === 'expenses'
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="font-label text-label-md">{t('expenseBreakdown')}</span>
                </button>
              </div>
            </header>

            {chartTab === 'batches' ? (
              <div role="tabpanel" className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h3 className="font-title text-title-sm text-light-on-surface">
                    {t('topContributingBatches')}
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {t('tapBarForDetails')}
                  </span>
                </div>

                <div className="h-52 w-full">
                  <Bar data={batchBarData} options={batchBarOptions} />
                </div>
              </div>
            ) : (
              <div role="tabpanel" className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h3 className="font-title text-title-sm text-light-on-surface">
                    {t('expenseByCategory')}
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {totals.expensesCount} {t('bills')}
                  </span>
                </div>

                <div className="flex items-center gap-gutter-lg">
                  <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                    <Doughnut data={expenseDoughnutData} options={expenseDoughnutOptions} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        {t('spent')}
                      </span>
                      <span className="font-headline text-title-sm text-light-on-surface tabular-nums">
                        {formatCompactINR(totals.expensesTotal)}
                      </span>
                    </div>
                  </div>

                  <ul className="flex-1 flex flex-col gap-gutter-sm">
                    {expenseSegments.map((seg) => (
                      <li key={seg.label} className="flex items-center justify-between gap-gutter-xs">
                        <div className="flex items-center gap-gutter-xs min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full ${seg.dotClass} shrink-0`} />
                          <span className="font-body text-body-sm text-light-on-surface truncate">
                            {seg.label}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-light-on-surface tabular-nums">
                          {seg.pct}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </article>
        </section>

        {/* 3B. Donor Recognition Wall (Diamond / Gold / Silver Tiers) */}
        <DonorRecognitionWall
          onSelectBatch={onSelectBatch}
          onOpenReceipt={(rec) => setActiveReceipt(rec)}
        />

        {/* 4. Universal Easy Search + Batch-Wise Leaderboard Section */}
        <section aria-label="Batch-Wise Leaderboard" className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {t('leaderboardTitle')}
            </h2>
            <span className="font-label text-label-md text-light-on-surface-variant">
              {trimmedQuery ? `${filteredBatches.length} ${t('batchesCount')}` : t('topBatches')}
            </span>
          </div>

          {/* Easy Multi-Field Search Bar */}
          <form role="search" onSubmit={(e) => e.preventDefault()} className="relative flex items-center w-full">
            <span
              className="material-symbols-outlined text-title-lg text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label={
                isCommitteeOrAdmin
                  ? t('searchPlaceholderStaff')
                  : t('searchPlaceholderPublic')
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isCommitteeOrAdmin
                  ? t('searchPlaceholderStaff')
                  : t('searchPlaceholderPublic')
              }
              className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change ease-state-change"
            />
            {trimmedQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 w-7 h-7 inline-flex items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </form>

          {/* Instant Matching Contributions Results when Searching */}
          {trimmedQuery && (
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-sm text-light-primary">
                  {t('matchingContributions')} ({matchingContributions.length})
                </h3>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {isCommitteeOrAdmin ? t('matchedStaff') : t('matchedPublic')}
                </span>
              </div>

              {matchingContributions.length === 0 ? (
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md text-center">
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {t('noMatchingContributions')} &ldquo;{trimmedQuery}&rdquo;.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-xs">
                  {matchingContributions.slice(0, 12).map((item) => {
                    const displayName = getDisplayDonorName(item, isCommitteeOrAdmin, language);
                    return (
                      <article
                        key={item.id}
                        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            <span className="font-title text-title-sm text-light-on-surface truncate">
                              {displayName}
                            </span>
                            {isCommitteeOrAdmin && item.isAnonymous && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm">
                                {t('anonymousPublicBadge')}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectBatch(item.batch)}
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:opacity-90"
                            >
                              {formatBatchDisplay(item.batch)}
                            </button>
                            {isCommitteeOrAdmin && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
                                {item.paymentMode}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                            {isCommitteeOrAdmin && item.fullPhone ? item.fullPhone : item.maskedPhone} •{' '}
                            {item.dateLabel}
                            {isCommitteeOrAdmin && item.txnRef ? ` • Ref: ${item.txnRef}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-headline text-title-sm text-emerald-ink tabular-nums">
                            {formatINR(item.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(item)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-primary-container/40 font-label text-label-sm transition-colors"
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              receipt_long
                            </span>
                            {t('receipt')}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {matchingContributions.length > 12 && (
                    <p className="font-body text-label-sm text-light-on-surface-variant text-center">
                      Showing first 12 of {matchingContributions.length} matches.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Batch Cards List */}
          <div className="flex flex-col gap-gutter-md">
            {filteredBatches.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {t('noMatchingBatch')}
                </p>
              </div>
            ) : (
              filteredBatches.map((batch) => {
                const rank = batchRankMap.get(batch.batch) ?? null;
                const waBatchUrl = buildWhatsAppBatchShareUrl(batch, rank, branding);
                return (
                  <div
                    key={batch.batch}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectBatch(batch.batch)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectBatch(batch.batch);
                      }
                    }}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg hover:border-light-primary hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change cursor-pointer flex items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm flex-1 min-w-0">
                      <header className="flex items-center justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-xs min-w-0">
                          {rank && rank <= 3 && (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gold-tint text-gold-ink font-label text-label-sm shrink-0">
                              #{rank}
                            </span>
                          )}
                          <h3 className="font-title text-title-md text-light-on-surface truncate">
                            {batch.displayLabel} {t('batchLabel')}
                          </h3>
                        </div>

                        <div className="flex items-center gap-gutter-xs shrink-0">
                          <span
                            role="status"
                            className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary-container"
                          >
                            <span className="font-label text-label-sm tabular-nums">
                              {batch.membersCount} {t('members')}
                            </span>
                          </span>
                          <a
                            href={waBatchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Share ${batch.displayLabel} batch progress on WhatsApp`}
                            title="Share batch leaderboard on WhatsApp"
                            className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-emerald-incoming/40 bg-emerald-tint text-emerald-ink hover:bg-emerald-incoming hover:text-light-on-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              share
                            </span>
                          </a>
                        </div>
                      </header>
                      <div className="grid grid-cols-3 gap-gutter-sm">
                        <div>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {t('memberships')}
                          </p>
                          <p className="font-label text-label-md text-light-on-surface tabular-nums">
                            {formatINR(batch.membershipsTotal)}
                          </p>
                        </div>
                        <div>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {t('donations')}
                          </p>
                          <p className="font-label text-label-md text-emerald-ink tabular-nums">
                            {formatINR(batch.donationsTotal)}
                          </p>
                        </div>
                        <div>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {t('combined')}
                          </p>
                          <p className="font-title text-title-sm text-light-primary tabular-nums">
                            {formatINR(batch.combinedTotal)}
                          </p>
                        </div>
                      </div>
                    </div>
                    <span
                      className="material-symbols-outlined text-title-lg text-light-on-surface-variant shrink-0"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 5. Batch Coordinators (10th Batch Captains) Directory */}
        <BatchCoordinatorsCard />
      </main>

      <UpiQrModal open={upiQrOpen} onClose={() => setUpiQrOpen(false)} />
      <ContributionReceiptModal
        contribution={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
