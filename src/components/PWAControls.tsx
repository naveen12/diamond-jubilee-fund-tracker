import React, { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-gold-tint border-b border-warm-gold/40 px-page-margin py-gutter-xs flex items-center justify-center gap-gutter-xs text-gold-ink"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        wifi_off
      </span>
      <span className="font-label text-label-sm">
        Offline mode — viewing cached Diamond Jubilee ledger data
      </span>
    </div>
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  if (isInstalled) return null;
  if (!canPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-gutter-xs rounded border border-warm-gold/60 bg-gold-tint text-gold-ink hover:bg-warm-gold/20 transition-colors duration-state-change ease-state-change whitespace-nowrap ${
          compact ? 'px-gutter-sm py-gutter-xs' : 'w-full px-gutter-md py-gutter-xs'
        }`}
      >
        <span className="material-symbols-outlined text-body-md text-warm-gold" aria-hidden="true">
          install_mobile
        </span>
        <span className="font-label text-label-sm">Install App</span>
      </button>

      {showIOSModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setShowIOSModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 id="ios-install-title" className="font-headline text-title-md text-light-on-surface">
                Install on iPhone / iPad
              </h2>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIOSModal(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <ol className="flex flex-col gap-gutter-sm font-body text-body-sm text-light-on-surface-variant list-decimal pl-5">
              <li>
                Tap the <strong className="text-light-on-surface">Share</strong> icon in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and select <strong className="text-light-on-surface">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-light-on-surface">Add</strong> to launch JubileeFund like a native app.
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
