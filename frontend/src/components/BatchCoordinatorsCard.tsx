import React, { useMemo, useState } from 'react';
import { useFund } from '../context/FundContext';
import { AVAILABLE_BATCHES, formatBatchDisplay } from '../data/seedData';
import { useLanguage } from '../i18n/translations';

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

export function BatchCoordinatorsCard() {
  const {
    batchCoordinators,
    branding,
    isCommitteeOrAdmin,
    isAdmin,
    addBatchCoordinator,
    deleteBatchCoordinator,
    showToast,
  } = useFund();
  const { t } = useLanguage();

  const [query, setQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newBatch, setNewBatch] = useState('2002-2003');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Batch Captain');
  const [newPhone, setNewPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return batchCoordinators;
    return batchCoordinators.filter((c) => {
      const hay = `${c.coordinatorName} ${c.batch} ${formatBatchDisplay(c.batch)} ${c.roleLabel} ${c.phone}`.toLowerCase();
      return hay.includes(q);
    });
  }, [batchCoordinators, query]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addBatchCoordinator({
        batch: newBatch,
        coordinatorName: newName,
        roleLabel: newRole,
        phone: newPhone,
      });
      setNewName('');
      setNewPhone('');
      setNewRole('Batch Captain');
      setAddModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save batch captain');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteBatchCoordinator(id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove coordinator');
    }
  };

  return (
    <section aria-label={t('captainsTitle')} className="flex flex-col gap-gutter-md">
      <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-title-lg text-light-primary icon-filled" aria-hidden="true">
              contact_phone
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {t('captainsTitle')}
            </h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {t('captainsSubtitle')}
          </p>
        </div>

        {isCommitteeOrAdmin && (
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-body-md text-warm-gold" aria-hidden="true">
              person_add
            </span>
            <span className="font-label text-label-sm">{t('addCaptain')}</span>
          </button>
        )}
      </div>

      {/* Search Captains */}
      <div className="relative flex items-center w-full">
        <span
          className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
          aria-hidden="true"
        >
          search
        </span>
        <input
          type="search"
          aria-label={t('captainsSearchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('captainsSearchPlaceholder')}
          className="w-full pl-10 pr-10 py-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
        />
        {query.trim() && (
          <button
            type="button"
            aria-label="Clear captain search"
            onClick={() => setQuery('')}
            className="absolute right-2 w-6 h-6 inline-flex items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
              close
            </span>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">{t('noCaptains')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          {filtered.map((cap) => {
            const waDigits = toWhatsAppDigits(cap.phone);
            const waText = `Namaste ${cap.coordinatorName}, I am reaching out regarding our ${formatBatchDisplay(cap.batch)} Batch for ${branding.appName}.`;
            const waUrl = waDigits
              ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}`
              : `https://wa.me/?text=${encodeURIComponent(waText)}`;
            const telHref = `tel:${cap.phone.replace(/[^+\d]/g, '')}`;

            return (
              <article
                key={cap.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex items-start justify-between gap-gutter-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                        {formatBatchDisplay(cap.batch)} {t('batchLabel')}
                      </span>
                      <span className="font-body text-label-sm text-gold-ink">{cap.roleLabel}</span>
                    </div>
                    <h3 className="font-title text-title-sm text-light-on-surface mt-1 truncate">
                      {cap.coordinatorName}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {cap.phone}
                    </p>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      aria-label={`Remove ${cap.coordinatorName}`}
                      onClick={() => handleDelete(cap.id)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded text-light-on-surface-variant hover:text-expense-rose hover:bg-expense-tint transition-colors shrink-0"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                  <a
                    href={telHref}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded border border-light-primary/40 bg-light-primary-container/25 text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                      call
                    </span>
                    {t('call')}
                  </a>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded border border-emerald-incoming/40 bg-emerald-tint text-emerald-ink hover:bg-emerald-incoming hover:text-light-on-primary transition-colors font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                      chat
                    </span>
                    {t('whatsApp')}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Batch Coordinator Modal (Committee & Admin) */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-captain-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 id="add-captain-title" className="font-headline text-title-md text-light-on-surface">
                Add Batch Coordinator (Captain)
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAddModalOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleAdd} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="coord-batch" className="font-label text-label-md text-light-on-surface">
                  10th Standard Batch
                </label>
                <select
                  id="coord-batch"
                  value={newBatch}
                  onChange={(e) => setNewBatch(e.target.value)}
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
                <label htmlFor="coord-name" className="font-label text-label-md text-light-on-surface">
                  Coordinator Full Name
                </label>
                <input
                  id="coord-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Suresh Reddy"
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="coord-role" className="font-label text-label-md text-light-on-surface">
                    Role / Label
                  </label>
                  <input
                    id="coord-role"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="Batch Captain"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="coord-phone" className="font-label text-label-md text-light-on-surface">
                    Phone / WhatsApp (+91)
                  </label>
                  <input
                    id="coord-phone"
                    type="tel"
                    required
                    minLength={7}
                    maxLength={24}
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="98480 12345"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-royal-navy/90 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Batch Captain'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
