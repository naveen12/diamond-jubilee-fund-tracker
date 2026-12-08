import React, { useEffect, useState } from 'react';
import { useFund } from '../context/FundContext';
import { uploadBrandingLogo } from '../lib/supabase';
import { SchoolCrest } from './SchoolCrest';

export function AdminBrandingCard() {
  const { isAdmin, branding, updateBranding, showToast } = useFund();

  const [appName, setAppName] = useState(branding.appName);
  const [schoolLocation, setSchoolLocation] = useState(branding.schoolLocation);
  const [logoUrl, setLogoUrl] = useState(branding.logoUrl);
  const [targetGoalAmount, setTargetGoalAmount] = useState(String(branding.targetGoalAmount || 500000));
  const [eventDate, setEventDate] = useState(branding.eventDate || '');
  const [helplineContact, setHelplineContact] = useState(branding.helplineContact || '');
  const [upiId, setUpiId] = useState(branding.upiId || '');
  const [upiPayeeName, setUpiPayeeName] = useState(branding.upiPayeeName || '');
  const [bankDetails, setBankDetails] = useState(branding.bankDetails || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAppName(branding.appName);
    setSchoolLocation(branding.schoolLocation);
    setLogoUrl(branding.logoUrl);
    setTargetGoalAmount(String(branding.targetGoalAmount || 500000));
    setEventDate(branding.eventDate || '');
    setHelplineContact(branding.helplineContact || '');
    setUpiId(branding.upiId || '');
    setUpiPayeeName(branding.upiPayeeName || '');
    setBankDetails(branding.bankDetails || '');
  }, [branding]);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const processedUrl = await uploadBrandingLogo(file);
      setLogoUrl(processedUrl);
      showToast('Logo preview ready — click Save Settings to apply');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process logo image');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Only approved Admins can update portal settings');
      return;
    }
    setSaving(true);
    try {
      await updateBranding({
        appName: appName.trim(),
        schoolLocation: schoolLocation.trim(),
        logoUrl,
        targetGoalAmount: Number(targetGoalAmount) || 500000,
        eventDate: eventDate.trim(),
        helplineContact: helplineContact.trim(),
        upiId: upiId.trim(),
        upiPayeeName: upiPayeeName.trim(),
        bankDetails: bankDetails.trim(),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save portal settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span
            className="material-symbols-outlined text-title-lg text-warm-gold icon-filled shrink-0"
            aria-hidden="true"
          >
            palette
          </span>
          <div className="min-w-0">
            <h2 className="font-headline text-title-md text-light-on-surface truncate">
              School Branding, Goal &amp; Official UPI
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Configure school name, logo, fundraising target, celebration date, and official UPI QR.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container shrink-0">
          <span className="font-label text-label-sm">Admin Only</span>
        </span>
      </header>

      {/* Live Preview Strip */}
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center gap-gutter-md">
        <SchoolCrest size="lg" logoUrlOverride={logoUrl} />
        <div className="min-w-0 flex-1">
          <p className="font-label text-label-sm text-light-on-surface-variant">Live Header Preview</p>
          <p className="font-headline text-title-md text-light-on-surface truncate">
            {appName.trim() || 'Diamond Jubilee Fund (1966–2026)'}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant truncate">
            {schoolLocation.trim() || 'Add your school name, city, or venue'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="branding-app-name" className="font-label text-label-md text-light-on-surface">
            Application / Fund Name
          </label>
          <input
            id="branding-app-name"
            type="text"
            required
            minLength={2}
            maxLength={100}
            disabled={!isAdmin}
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="e.g. Govt. High School Pune — Diamond Jubilee Fund"
            className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant disabled:bg-light-surface-container-low disabled:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="branding-location" className="font-label text-label-md text-light-on-surface">
            School Name / Venue / City
          </label>
          <input
            id="branding-location"
            type="text"
            maxLength={140}
            disabled={!isAdmin}
            value={schoolLocation}
            onChange={(e) => setSchoolLocation(e.target.value)}
            placeholder="e.g. Main Campus, Shivajinagar, Pune • 1966–2026"
            className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant disabled:bg-light-surface-container-low disabled:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Custom School Logo (PNG, JPG, WebP)
          </span>
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <label
              htmlFor="branding-logo-upload"
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-primary bg-light-primary-container/25 text-light-primary transition-colors ${
                isAdmin ? 'hover:bg-light-primary hover:text-light-on-primary cursor-pointer' : 'opacity-50 cursor-not-allowed'
              }`}
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                upload
              </span>
              <span className="font-label text-label-md">
                {uploadingLogo ? 'Processing...' : logoUrl ? 'Change Logo' : 'Upload School Logo'}
              </span>
              <input
                id="branding-logo-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!isAdmin || uploadingLogo}
                onChange={handleLogoFileChange}
                className="sr-only"
              />
            </label>

            {logoUrl && isAdmin && (
              <button
                type="button"
                onClick={() => setLogoUrl('')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-expense-rose hover:border-expense-rose/40 transition-colors"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  restart_alt
                </span>
                <span className="font-label text-label-md">Use Default Crest</span>
              </button>
            )}
          </div>
        </div>

        {/* Target Goal, Celebration Date & Helpline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="branding-goal" className="font-label text-label-md text-light-on-surface">
              Fundraising Target Goal (₹)
            </label>
            <input
              id="branding-goal"
              type="number"
              min={1000}
              max={1000000000}
              required
              disabled={!isAdmin}
              value={targetGoalAmount}
              onChange={(e) => setTargetGoalAmount(e.target.value)}
              placeholder="500000"
              className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="branding-event-date" className="font-label text-label-md text-light-on-surface">
              Celebration Event Date
            </label>
            <input
              id="branding-event-date"
              type="date"
              disabled={!isAdmin}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="branding-helpline" className="font-label text-label-md text-light-on-surface">
            Committee Helpline Phone / Email
          </label>
          <input
            id="branding-helpline"
            type="text"
            maxLength={80}
            disabled={!isAdmin}
            value={helplineContact}
            onChange={(e) => setHelplineContact(e.target.value)}
            placeholder="e.g. +91 98204 00001 (Treasurer Desk)"
            className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
          />
        </div>

        {/* Official UPI QR & Bank Account Configuration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="branding-upi-id" className="font-label text-label-md text-light-on-surface">
              Official Fund UPI ID (for QR)
            </label>
            <input
              id="branding-upi-id"
              type="text"
              maxLength={100}
              disabled={!isAdmin}
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. jubileefund1966@sbi"
              className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="branding-upi-payee" className="font-label text-label-md text-light-on-surface">
              UPI Account / Payee Name
            </label>
            <input
              id="branding-upi-payee"
              type="text"
              maxLength={100}
              disabled={!isAdmin}
              value={upiPayeeName}
              onChange={(e) => setUpiPayeeName(e.target.value)}
              placeholder="e.g. Diamond Jubilee Alumni Fund"
              className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="branding-bank" className="font-label text-label-md text-light-on-surface">
            Bank Account / IFSC Details (Optional)
          </label>
          <input
            id="branding-bank"
            type="text"
            maxLength={240}
            disabled={!isAdmin}
            value={bankDetails}
            onChange={(e) => setBankDetails(e.target.value)}
            placeholder="e.g. SBI Main Branch • A/C: 41209876543 • IFSC: SBIN0000454"
            className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={!isAdmin || saving || uploadingLogo}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <span className="material-symbols-outlined text-title-md text-warm-gold icon-filled" aria-hidden="true">
            save
          </span>
          <span className="font-label text-label-lg">
            {saving ? 'Saving Portal Settings...' : 'Save Branding, Goal & UPI Settings'}
          </span>
        </button>
      </form>
    </article>
  );
}
