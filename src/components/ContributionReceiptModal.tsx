import React, { useState } from 'react';
import { SchoolCrest } from './SchoolCrest';
import { useFund } from '../context/FundContext';
import { formatBatchDisplay, formatINR } from '../data/seedData';
import { getDisplayDonorName, useLanguage } from '../i18n/translations';
import { isSafeHttpOrBlobUrl } from '../lib/supabase';
import type { ContributionRecord } from '../types';
import {
  buildReceiptShareText,
  buildWhatsAppReceiptUrl,
  downloadReceiptPng,
} from '../utils/receiptShare';

interface Props {
  contribution: ContributionRecord | null;
  onClose: () => void;
}

export function ContributionReceiptModal({ contribution, onClose }: Props) {
  const { branding, isCommitteeOrAdmin, showToast } = useFund();
  const { language, t } = useLanguage();
  const [downloading, setDownloading] = useState(false);

  if (!contribution) return null;

  const displayName = getDisplayDonorName(contribution, isCommitteeOrAdmin, language);
  const receiptNo = `DJF-${contribution.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6).padStart(6, '0')}`;
  const whatsAppUrl = buildWhatsAppReceiptUrl(contribution, branding, isCommitteeOrAdmin);

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await downloadReceiptPng(contribution, branding, isCommitteeOrAdmin);
      showToast('Official receipt image downloaded');
    } catch {
      showToast('Unable to generate receipt image');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(
        buildReceiptShareText(contribution, branding, isCommitteeOrAdmin)
      );
      showToast('Receipt details copied to clipboard');
    } catch {
      showToast('Unable to copy receipt text');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="official-receipt-title"
      className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Royal Navy Branded Header */}
        <div className="bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md border-b-4 border-warm-gold flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <SchoolCrest size="sm" />
            <div className="min-w-0">
              <h2 id="official-receipt-title" className="font-headline text-title-sm text-light-on-primary truncate">
                {branding.appName}
              </h2>
              <p className="font-body text-label-sm text-light-primary-container truncate">
                {branding.schoolLocation || t('officialReceiptTitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close receipt modal"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-on-primary/30 text-light-on-primary hover:bg-light-on-primary/10 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {/* Amount & Receipt No Strip */}
          <div className="rounded-md bg-emerald-tint border border-emerald-incoming/30 p-gutter-md flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="inline-flex items-center gap-1 text-emerald-ink">
                <span className="material-symbols-outlined text-body-md icon-filled" aria-hidden="true">
                  verified
                </span>
                <span className="font-label text-label-sm">
                  {contribution.contributionType === 'membership' ? t('filterMembership') : t('filterDonation')}
                </span>
              </span>
              <span className="font-mono text-label-sm text-emerald-ink/80">
                {t('receiptNumber')}{receiptNo}
              </span>
            </div>
            <span className="font-headline text-headline-md text-emerald-ink tabular-nums shrink-0">
              {formatINR(contribution.amount)}
            </span>
          </div>

          {/* Core Details */}
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">{t('alumnus')}</span>
              <span className="font-title text-title-sm text-light-on-surface text-right">
                {displayName}
                {isCommitteeOrAdmin && contribution.isAnonymous ? ` (${t('anonymousPublicBadge')})` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">{t('tenthBatch')}</span>
              <span className="font-label text-label-md text-light-on-surface">
                {formatBatchDisplay(contribution.batch)} {t('batchLabel')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">{t('phone')}</span>
              <span className="font-body text-body-sm text-light-on-surface tabular-nums">
                {isCommitteeOrAdmin && contribution.fullPhone
                  ? contribution.fullPhone
                  : contribution.maskedPhone}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {isCommitteeOrAdmin ? t('modeAndDate') : t('date')}
              </span>
              <span className="font-body text-body-sm text-light-on-surface tabular-nums">
                {isCommitteeOrAdmin
                  ? `${contribution.paymentMode} • ${contribution.dateLabel}`
                  : contribution.dateLabel}
              </span>
            </div>
            {isCommitteeOrAdmin && (
              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs mt-gutter-xs border-t border-light-outline-variant">
                <span className="font-body text-body-sm text-light-on-surface-variant">{t('utrRefId')}</span>
                <span className="font-mono text-label-md text-light-primary break-all text-right">
                  {contribution.txnRef || t('verified')}
                </span>
              </div>
            )}
          </div>

          {/* Attached UPI Screenshot Proof (Committee & Admin only) */}
          {isCommitteeOrAdmin &&
            contribution.paymentProofUrl &&
            isSafeHttpOrBlobUrl(contribution.paymentProofUrl) && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Attached UPI Payment Screenshot
                </span>
                <div className="rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low">
                  <img
                    src={contribution.paymentProofUrl}
                    alt={`UPI payment proof for ${displayName}`}
                    className="w-full max-h-48 object-contain"
                  />
                </div>
              </div>
            )}

          {/* Share & Download Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 transition-colors"
            >
              <span className="material-symbols-outlined text-title-sm text-warm-gold" aria-hidden="true">
                download
              </span>
              <span className="font-label text-label-md">
                {downloading ? t('preparing') : t('downloadPng')}
              </span>
            </button>

            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-emerald-incoming text-light-on-primary hover:opacity-95 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                share
              </span>
              <span className="font-label text-label-md">{t('shareWhatsApp')}</span>
            </a>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex-1 inline-flex items-center justify-center gap-gutter-xs py-gutter-xs px-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                content_copy
              </span>
              <span className="font-label text-label-sm">{t('copyText')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-gutter-xs px-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container transition-colors"
            >
              {t('done')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
