import React, { useMemo, useState } from 'react';
import { useFund } from '../context/FundContext';
import { WORK_UPDATE_CATEGORIES } from '../data/seedData';
import { useLanguage } from '../i18n/translations';
import { isSafeWorkImageUrl, uploadWorkProgressImage } from '../lib/supabase';
import type { WorkProgressUpdateRecord, WorkUpdateCategory } from '../types';

export function WorkProgressGallery() {
  const { workUpdates, isCommitteeOrAdmin, isAdmin, addWorkUpdate, deleteWorkUpdate, showToast } =
    useFund();
  const { language, t } = useLanguage();

  const [selectedCategory, setSelectedCategory] = useState<'all' | WorkUpdateCategory>('all');
  const [lightbox, setLightbox] = useState<{
    update: WorkProgressUpdateRecord;
    photoIndex: number;
  } | null>(null);

  // Quick upload modal state for Committee & Admin
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const [completedDate, setCompletedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<WorkUpdateCategory>('campus');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const visibleUpdates = useMemo(() => {
    if (selectedCategory === 'all') return workUpdates;
    return workUpdates.filter((u) => u.category === selectedCategory);
  }, [workUpdates, selectedCategory]);

  const getCategoryDisplay = (catId: WorkUpdateCategory, fallback: string) => {
    const found = WORK_UPDATE_CATEGORIES.find((c) => c.id === catId);
    if (!found) return fallback;
    return language === 'te' ? found.labelTe : found.label;
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = 4 - imageUrls.length;
    if (remainingSlots <= 0) {
      showToast('Maximum 4 photos allowed per work update');
      e.target.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      const picked = files.slice(0, remainingSlots);
      const uploaded: string[] = [];
      for (const file of picked) {
        const url = await uploadWorkProgressImage(file);
        uploaded.push(url);
      }
      setImageUrls((prev) => [...prev, ...uploaded].slice(0, 4));
      showToast(`Attached ${uploaded.length} work photo${uploaded.length > 1 ? 's' : ''}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload photo');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (imageUrls.length === 0) {
      showToast('Please upload at least 1 photo of the completed work');
      return;
    }
    setSubmitting(true);
    try {
      await addWorkUpdate({
        title,
        context,
        completedDate,
        category,
        imageUrls,
      });
      setTitle('');
      setContext('');
      setCompletedDate(new Date().toISOString().slice(0, 10));
      setCategory('campus');
      setImageUrls([]);
      setUploadOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to publish work update');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteWorkUpdate(id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete work update');
    }
  };

  return (
    <section aria-label={t('workGalleryTitle')} className="flex flex-col gap-gutter-md">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-title-lg text-emerald-incoming icon-filled" aria-hidden="true">
              photo_library
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {t('workGalleryTitle')}
            </h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {t('workGallerySubtitle')}
          </p>
        </div>

        {isCommitteeOrAdmin && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-body-md text-warm-gold" aria-hidden="true">
              add_a_photo
            </span>
            <span className="font-label text-label-sm">{t('postWorkUpdate')}</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div
        role="tablist"
        aria-label={t('workGalleryTitle')}
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1 no-scrollbar"
      >
        <button
          role="tab"
          type="button"
          aria-selected={selectedCategory === 'all'}
          onClick={() => setSelectedCategory('all')}
          className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors ${
            selectedCategory === 'all'
              ? 'bg-light-primary text-light-on-primary'
              : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
          }`}
        >
          <span className="font-label text-label-sm whitespace-nowrap">
            {t('allWorks')} ({workUpdates.length})
          </span>
        </button>

        {WORK_UPDATE_CATEGORIES.map((cat) => {
          const count = workUpdates.filter((w) => w.category === cat.id).length;
          if (count === 0) return null;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 inline-flex items-center px-gutter-md py-gutter-xs rounded-full transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-primary'
              }`}
            >
              <span className="font-label text-label-sm whitespace-nowrap">
                {language === 'te' ? cat.labelTe : cat.label} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Milestone Cards */}
      {visibleUpdates.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">{t('noWorkUpdates')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {visibleUpdates.map((item) => {
            const safeImages = item.imageUrls.filter((url) => isSafeWorkImageUrl(url));
            return (
              <article
                key={item.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-xs flex flex-col"
              >
                {/* Photo Grid (1 to 4 photos, tap any photo for full lightbox) */}
                {safeImages.length > 0 && (
                  <div
                    className={`grid gap-0.5 bg-light-outline-variant ${
                      safeImages.length === 1
                        ? 'grid-cols-1'
                        : safeImages.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-2'
                    }`}
                  >
                    {safeImages.map((imgUrl, idx) => (
                      <button
                        key={`${item.id}_img_${idx}`}
                        type="button"
                        onClick={() => setLightbox({ update: item, photoIndex: idx })}
                        aria-label={`View photo ${idx + 1} for ${item.title}`}
                        className={`relative group overflow-hidden bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                          safeImages.length === 1
                            ? 'aspect-[16/9]'
                            : safeImages.length === 3 && idx === 0
                              ? 'col-span-2 aspect-[16/9]'
                              : 'aspect-[4/3]'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${item.title} — photo ${idx + 1}`}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-on-surface/70 text-light-surface font-label text-label-sm">
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            zoom_in
                          </span>
                          {safeImages.length > 1 ? `${idx + 1}/${safeImages.length}` : t('viewAllPhotos')}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Context, Date & Attribution */}
                <div className="p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-xs flex-wrap">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-tint text-emerald-ink font-label text-label-sm">
                        <span className="material-symbols-outlined text-label-sm icon-filled" aria-hidden="true">
                          task_alt
                        </span>
                        {getCategoryDisplay(item.category, item.categoryLabel)}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gold-tint text-gold-ink font-label text-label-sm tabular-nums">
                        <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                          calendar_today
                        </span>
                        {t('completedOn')}: {item.dateLabel}
                      </span>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => handleDelete(item.id)}
                        className="w-7 h-7 inline-flex items-center justify-center rounded text-light-on-surface-variant hover:text-expense-rose hover:bg-expense-tint transition-colors shrink-0"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </div>

                  <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                    {item.title}
                  </h3>

                  <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                    {item.context}
                  </p>

                  <div className="flex items-center justify-between gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant text-label-sm text-light-on-surface-variant">
                    <span className="inline-flex items-center gap-1 truncate">
                      <span className="material-symbols-outlined text-body-sm text-light-primary" aria-hidden="true">
                        verified_user
                      </span>
                      <span>
                        {t('postedBy')}: <strong className="font-label text-light-on-surface">{item.postedByName}</strong>
                      </span>
                    </span>
                    <span className="font-label shrink-0">{t('tapPhotoToEnlarge')}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Screen Photo Lightbox Modal */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.update.title}
          className="fixed inset-0 z-50 bg-light-on-surface/85 flex items-center justify-center p-gutter-md overflow-y-auto"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-2xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm border-b-2 border-warm-gold flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-title text-title-sm truncate">{lightbox.update.title}</p>
                <p className="font-body text-label-sm text-light-primary-container">
                  {lightbox.update.dateLabel} • {lightbox.update.postedByName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo viewer"
                onClick={() => setLightbox(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-on-primary/30 text-light-on-primary hover:bg-light-on-primary/10 shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="relative bg-light-on-surface flex items-center justify-center">
              <img
                src={lightbox.update.imageUrls[lightbox.photoIndex]}
                alt={lightbox.update.title}
                className="w-full max-h-[60vh] object-contain"
              />
              {lightbox.update.imageUrls.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              photoIndex:
                                (prev.photoIndex - 1 + prev.update.imageUrls.length) %
                                prev.update.imageUrls.length,
                            }
                          : null
                      )
                    }
                    className="absolute left-3 w-9 h-9 rounded-full bg-light-on-surface/70 text-light-surface hover:bg-light-primary flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              photoIndex: (prev.photoIndex + 1) % prev.update.imageUrls.length,
                            }
                          : null
                      )
                    }
                    className="absolute right-3 w-9 h-9 rounded-full bg-light-on-surface/70 text-light-surface hover:bg-light-primary flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                </>
              )}
            </div>

            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
                {lightbox.update.context}
              </p>
              {lightbox.update.imageUrls.length > 1 && (
                <p className="font-label text-label-sm text-light-on-surface-variant text-right tabular-nums">
                  Photo {lightbox.photoIndex + 1} of {lightbox.update.imageUrls.length}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Committee / Admin Quick Post Completed Work Modal */}
      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-work-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md overflow-y-auto"
          onClick={() => setUploadOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-title-lg text-light-primary icon-filled" aria-hidden="true">
                  add_a_photo
                </span>
                <h3 id="post-work-title" className="font-headline text-title-md text-light-on-surface">
                  Post Completed Work Photo Update
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setUploadOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handlePublish} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="modal-work-title" className="font-label text-label-md text-light-on-surface">
                  Completed Work Title
                </label>
                <input
                  id="modal-work-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dining Hall Pandal & Water Counters Ready"
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="modal-work-date" className="font-label text-label-md text-light-on-surface">
                    Completion Date
                  </label>
                  <input
                    id="modal-work-date"
                    type="date"
                    required
                    value={completedDate}
                    onChange={(e) => setCompletedDate(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="modal-work-cat" className="font-label text-label-md text-light-on-surface">
                    Work Category
                  </label>
                  <select
                    id="modal-work-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as WorkUpdateCategory)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                  >
                    {WORK_UPDATE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="modal-work-context" className="font-label text-label-md text-light-on-surface">
                  Work Context &amp; Progress Notes
                </label>
                <textarea
                  id="modal-work-context"
                  rows={3}
                  required
                  minLength={3}
                  maxLength={1000}
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="Describe what was completed so alumni get an instant, transparent view of preparations..."
                  className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Upload Work Photos (1–4 images • JPG, PNG, WebP)
                </span>
                <label
                  htmlFor="modal-work-photos"
                  className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-dashed border-light-primary/60 bg-light-surface-container-low hover:bg-light-primary-container/20 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-gutter-xs min-w-0">
                    <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                      cloud_upload
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {uploadingPhoto
                        ? 'Optimizing & attaching photos...'
                        : `${imageUrls.length}/4 photos attached — tap to add`}
                    </span>
                  </div>
                  <span className="font-label text-label-sm text-light-primary shrink-0">Browse</span>
                  <input
                    id="modal-work-photos"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploadingPhoto || imageUrls.length >= 4}
                    onChange={handleFilesSelected}
                    className="sr-only"
                  />
                </label>

                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-4 gap-gutter-xs pt-1">
                    {imageUrls.map((url, idx) => (
                      <div key={idx} className="relative aspect-square rounded overflow-hidden border border-light-outline-variant">
                        <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-light-on-surface/80 text-light-surface flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-label-sm" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto || imageUrls.length === 0}
                  className="flex-1 py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-royal-navy/90 disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish to View Mode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
