import React, { useMemo, useState } from 'react';
import { useFund } from '../context/FundContext';
import { formatBatchDisplay, formatINR } from '../data/seedData';
import { getDisplayDonorName, useLanguage } from '../i18n/translations';
import type { ContributionRecord } from '../types';

type SponsorTier = 'all' | 'diamond' | 'gold' | 'silver';

interface Props {
  onSelectBatch: (batch: string) => void;
  onOpenReceipt?: (record: ContributionRecord) => void;
}

interface TierDonorItem {
  id: string;
  record: ContributionRecord;
  tier: 'diamond' | 'gold' | 'silver';
  totalAmount: number;
  displayName: string;
  isAnonymous: boolean;
}

function resolveTier(amount: number): 'diamond' | 'gold' | 'silver' | null {
  if (amount >= 50000) return 'diamond';
  if (amount >= 25000) return 'gold';
  if (amount >= 10000) return 'silver';
  return null;
}

export function DonorRecognitionWall({ onSelectBatch, onOpenReceipt }: Props) {
  const { contributions, isCommitteeOrAdmin } = useFund();
  const { language, t } = useLanguage();
  const [selectedTier, setSelectedTier] = useState<SponsorTier>('all');

  const recognitionDonors = useMemo<TierDonorItem[]>(() => {
    // Group verified contributions by alumnus + batch + phone mask so repeat donations sum cleanly
    const grouped = new Map<string, { record: ContributionRecord; totalAmount: number; isAnonymous: boolean }>();

    for (const c of contributions) {
      if (c.status === 'pending_deletion') continue;
      const key = `${c.batch}::${c.alumnusName.trim().toLowerCase()}::${c.maskedPhone}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.totalAmount += c.amount;
        if (c.isAnonymous) existing.isAnonymous = true;
      } else {
        grouped.set(key, {
          record: c,
          totalAmount: c.amount,
          isAnonymous: Boolean(c.isAnonymous),
        });
      }
    }

    const items: TierDonorItem[] = [];
    for (const [key, entry] of grouped.entries()) {
      const tier = resolveTier(entry.totalAmount);
      if (!tier) continue;
      items.push({
        id: key,
        record: { ...entry.record, isAnonymous: entry.isAnonymous },
        tier,
        totalAmount: entry.totalAmount,
        displayName: getDisplayDonorName(
          { alumnusName: entry.record.alumnusName, isAnonymous: entry.isAnonymous },
          isCommitteeOrAdmin,
          language
        ),
        isAnonymous: entry.isAnonymous,
      });
    }

    return items.sort((a, b) => b.totalAmount - a.totalAmount);
  }, [contributions, isCommitteeOrAdmin, language]);

  const counts = useMemo(() => {
    return {
      all: recognitionDonors.length,
      diamond: recognitionDonors.filter((d) => d.tier === 'diamond').length,
      gold: recognitionDonors.filter((d) => d.tier === 'gold').length,
      silver: recognitionDonors.filter((d) => d.tier === 'silver').length,
    };
  }, [recognitionDonors]);

  const visibleDonors = useMemo(() => {
    if (selectedTier === 'all') return recognitionDonors;
    return recognitionDonors.filter((d) => d.tier === selectedTier);
  }, [recognitionDonors, selectedTier]);

  const tierMeta = {
    diamond: {
      label: t('tierDiamond'),
      range: t('tierDiamondRange'),
      icon: 'diamond',
      cardBg: 'bg-light-primary text-light-on-primary border-warm-gold',
      badgeBg: 'bg-warm-gold text-light-on-primary',
      amountColor: 'text-warm-gold',
      subColor: 'text-light-primary-container',
    },
    gold: {
      label: t('tierGold'),
      range: t('tierGoldRange'),
      icon: 'workspace_premium',
      cardBg: 'bg-gold-tint/55 text-light-on-surface border-warm-gold/50',
      badgeBg: 'bg-gold-tint text-gold-ink border border-warm-gold/40',
      amountColor: 'text-gold-ink',
      subColor: 'text-light-on-surface-variant',
    },
    silver: {
      label: t('tierSilver'),
      range: t('tierSilverRange'),
      icon: 'military_tech',
      cardBg: 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant',
      badgeBg: 'bg-light-primary-container text-light-on-primary-container',
      amountColor: 'text-light-primary',
      subColor: 'text-light-on-surface-variant',
    },
  };

  return (
    <section aria-label={t('donorWallTitle')} className="flex flex-col gap-gutter-md">
      <div className="flex items-start justify-between gap-gutter-sm">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-title-lg text-warm-gold icon-filled" aria-hidden="true">
              workspace_premium
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface truncate">
              {t('donorWallTitle')}
            </h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {t('donorWallSubtitle')}
          </p>
        </div>
      </div>

      {/* Tier Filter Chips */}
      <div
        role="tablist"
        aria-label={t('donorWallTitle')}
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1 no-scrollbar"
      >
        {(
          [
            { id: 'all', label: `${t('tierAll')} (${counts.all})` },
            { id: 'diamond', label: `${t('tierDiamond')} ${t('tierDiamondRange')} (${counts.diamond})` },
            { id: 'gold', label: `${t('tierGold')} ${t('tierGoldRange')} (${counts.gold})` },
            { id: 'silver', label: `${t('tierSilver')} ${t('tierSilverRange')} (${counts.silver})` },
          ] as { id: SponsorTier; label: string }[]
        ).map((tab) => {
          const active = selectedTier === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSelectedTier(tab.id)}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-sm whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Donor Cards */}
      {visibleDonors.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">{t('noTierDonors')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          {visibleDonors.map((donor) => {
            const meta = tierMeta[donor.tier];
            return (
              <article
                key={donor.id}
                className={`rounded-lg border p-gutter-md flex flex-col justify-between gap-gutter-sm shadow-xs ${meta.cardBg}`}
              >
                <div className="flex items-start justify-between gap-gutter-xs">
                  <div className="flex items-center gap-gutter-xs flex-wrap min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm ${meta.badgeBg}`}
                    >
                      <span className="material-symbols-outlined text-label-sm icon-filled" aria-hidden="true">
                        {meta.icon}
                      </span>
                      {meta.label}
                    </span>
                    {donor.isAnonymous && isCommitteeOrAdmin && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-surface-container-lowest/90 text-light-on-surface border border-light-outline-variant font-label text-label-sm">
                        <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                          visibility_off
                        </span>
                        {t('anonymousPublicBadge')}
                      </span>
                    )}
                  </div>
                  <span className={`font-headline text-title-md tabular-nums shrink-0 ${meta.amountColor}`}>
                    {formatINR(donor.totalAmount)}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <h3 className="font-title text-title-sm truncate">{donor.displayName}</h3>
                    <button
                      type="button"
                      onClick={() => onSelectBatch(donor.record.batch)}
                      className={`font-body text-body-sm hover:underline ${meta.subColor}`}
                    >
                      {formatBatchDisplay(donor.record.batch)} {t('batchLabel')}
                    </button>
                  </div>

                  {onOpenReceipt && (
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(donor.record)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-label-sm font-label shrink-0 transition-opacity hover:opacity-90 ${
                        donor.tier === 'diamond'
                          ? 'border-warm-gold/60 bg-light-on-primary/10 text-light-on-primary'
                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-primary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        receipt_long
                      </span>
                      {t('receipt')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
