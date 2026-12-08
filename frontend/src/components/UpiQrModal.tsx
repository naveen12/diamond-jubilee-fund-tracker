import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useFund } from '../context/FundContext';
import { formatINR } from '../data/seedData';
import { useLanguage } from '../i18n/translations';
import { isValidUpiId } from '../lib/supabase';

interface Props {
  open: boolean;
  onClose: () => void;
}

const PRESET_AMOUNTS = [0, 1000, 5000, 10000];

export function UpiQrModal({ open, onClose }: Props) {
  const { branding, showToast } = useFund();
  const { t } = useLanguage();
  const [selectedAmount, setSelectedAmount] = useState<number>(1000);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const hasValidUpi = isValidUpiId(branding.upiId);
  const payeeName = branding.upiPayeeName || branding.appName;

  useEffect(() => {
    if (!open || !hasValidUpi) {
      setQrDataUrl('');
      return;
    }

    const params = new URLSearchParams({
      pa: branding.upiId.trim(),
      pn: payeeName.slice(0, 60),
      cu: 'INR',
      tn: `${branding.appName.slice(0, 40)} Contribution`,
    });
    if (selectedAmount > 0) {
      params.set('am', String(selectedAmount));
    }
    const upiUri = `upi://pay?${params.toString()}`;

    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#1E3A8A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [open, hasValidUpi, branding.upiId, payeeName, branding.appName, selectedAmount]);

  if (!open) return null;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(branding.upiId);
      showToast('Official UPI ID copied to clipboard');
    } catch {
      showToast('Copy failed — please copy manually');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-qr-modal-title"
      className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md border-b-4 border-warm-gold flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs min-w-0">
            <span className="material-symbols-outlined text-title-md text-warm-gold icon-filled" aria-hidden="true">
              qr_code_2
            </span>
            <h2 id="upi-qr-modal-title" className="font-headline text-title-md text-light-on-primary truncate">
              {t('upiModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close UPI QR modal"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-on-primary/30 text-light-on-primary hover:bg-light-on-primary/10 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {hasValidUpi ? (
            <>
              {/* Quick Amount Presets */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t('selectQrAmount')}
                </span>
                <div className="grid grid-cols-4 gap-gutter-xs">
                  {PRESET_AMOUNTS.map((amt) => {
                    const active = selectedAmount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSelectedAmount(amt)}
                        className={`py-gutter-xs px-1 rounded border font-label text-label-sm tabular-nums transition-colors ${
                          active
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary'
                        }`}
                      >
                        {amt === 0 ? t('anyAmount') : formatINR(amt)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scannable QR Image */}
              <div className="flex flex-col items-center gap-gutter-sm p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Official UPI QR Code for ${payeeName}`}
                    className="w-52 h-52 rounded-md border border-light-outline-variant bg-white p-2"
                  />
                ) : (
                  <div className="w-52 h-52 rounded-md bg-light-surface-container flex items-center justify-center">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {t('preparing')}
                    </span>
                  </div>
                )}

                <div className="text-center">
                  <p className="font-title text-title-sm text-light-on-surface">{payeeName}</p>
                  <div className="flex items-center justify-center gap-gutter-xs mt-1">
                    <span className="font-mono text-body-sm text-light-primary">{branding.upiId}</span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        content_copy
                      </span>
                      {t('copy')}
                    </button>
                  </div>
                </div>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant text-center">
                {t('upiInstructions')}
              </p>
            </>
          ) : (
            <div className="rounded-md bg-gold-tint border border-warm-gold/40 p-gutter-md text-center">
              <p className="font-body text-body-sm text-gold-ink">
                Official UPI ID has not been configured yet. Admins can set it under Admin Approvals → App Branding.
              </p>
            </div>
          )}

          {branding.bankDetails && (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {t('directBankTransfer')}
              </p>
              <p className="font-body text-body-sm text-light-on-surface mt-0.5">
                {branding.bankDetails}
              </p>
            </div>
          )}

          {branding.helplineContact && (
            <p className="font-body text-body-sm text-light-on-surface-variant text-center">
              {t('committeeHelpline')}: <span className="font-label text-light-primary">{branding.helplineContact}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
