import React, { useMemo, useState } from 'react';
import { AdminBrandingCard } from '../components/AdminBrandingCard';
import { AdminBulkImportCard } from '../components/AdminBulkImportCard';
import { ContributionReceiptModal } from '../components/ContributionReceiptModal';
import { useFund } from '../context/FundContext';
import {
  AVAILABLE_BATCHES,
  EXPENSE_CATEGORIES,
  WORK_UPDATE_CATEGORIES,
  formatBatchDisplay,
  formatINR,
} from '../data/seedData';
import type {
  AppView,
  ContributionRecord,
  ContributionType,
  ExpenseCategory,
  PaymentMode,
  UpiExtractionResult,
  WorkUpdateCategory,
} from '../types';
import {
  downloadBackendReport,
  extractUpiFromScreenshot,
  uploadReceiptPhoto,
  uploadUpiPaymentProof,
  uploadWorkProgressImage,
} from '../lib/supabase';
import { exportFundExcel, exportFundPdf } from '../utils/exportReports';

interface Props {
  onNavigate: (view: AppView) => void;
}

export function AdminEntryScreen({ onNavigate }: Props) {
  const {
    user,
    isAdmin,
    isCommitteeOrAdmin,
    branding,
    signInWithGoogle,
    pendingApprovalsCount,
    totals,
    batches,
    contributions,
    expenses,
    addContribution,
    addExpense,
    addWorkUpdate,
    findDuplicateMembership,
    findDuplicateUtr,
    showToast,
  } = useFund();

  const [entryMode, setEntryMode] = useState<'inflow' | 'outflow' | 'work-update'>('inflow');

  // Inflow form state
  const [contributionType, setContributionType] = useState<ContributionType>('membership');
  const [batch, setBatch] = useState('2002-2003');
  const [alumnusName, setAlumnusName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('1000');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [txnRef, setTxnRef] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [paymentProofName, setPaymentProofName] = useState('');
  const [scanningUpi, setScanningUpi] = useState(false);
  const [upiScanResult, setUpiScanResult] = useState<UpiExtractionResult | null>(null);
  const [upiScanError, setUpiScanError] = useState('');
  const [savingInflow, setSavingInflow] = useState(false);
  const [generatedReceipt, setGeneratedReceipt] = useState<ContributionRecord | null>(null);

  // Outflow form state
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('stage');
  const [expenseVendor, setExpenseVendor] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expensePaidBy, setExpensePaidBy] = useState(user?.displayName || 'Suresh Deshpande (Treasurer)');
  const [expenseInvoice, setExpenseInvoice] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string>('');
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [savingOutflow, setSavingOutflow] = useState(false);

  // Completed Work Update form state
  const [workTitle, setWorkTitle] = useState('');
  const [workContext, setWorkContext] = useState('');
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [workCategory, setWorkCategory] = useState<WorkUpdateCategory>('campus');
  const [workPhotos, setWorkPhotos] = useState<string[]>([]);
  const [uploadingWorkPhoto, setUploadingWorkPhoto] = useState(false);
  const [savingWorkUpdate, setSavingWorkUpdate] = useState(false);

  // Live duplicate checks
  const duplicateMembership = useMemo(() => {
    if (contributionType !== 'membership') return undefined;
    return findDuplicateMembership(phone);
  }, [contributionType, phone, findDuplicateMembership]);

  const duplicateUtr = useMemo(() => {
    return findDuplicateUtr(txnRef);
  }, [txnRef, findDuplicateUtr]);

  const handleUpiScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanningUpi(true);
    setUpiScanError('');
    setUpiScanResult(null);

    try {
      const [proofRes, scanRes] = await Promise.allSettled([
        uploadUpiPaymentProof(file),
        extractUpiFromScreenshot(file),
      ]);

      if (proofRes.status === 'fulfilled') {
        setPaymentProofUrl(proofRes.value.proofUrl);
        setPaymentProofName(file.name);
      } else {
        throw proofRes.reason;
      }

      if (scanRes.status === 'fulfilled') {
        const extracted = scanRes.value;
        setUpiScanResult(extracted);
        if (extracted.utrNumber) {
          setTxnRef(extracted.utrNumber);
        }
        if (extracted.amount && extracted.amount > 0) {
          if (extracted.amount === 1000) {
            setContributionType('membership');
            setAmount('1000');
          } else {
            setContributionType('donation');
            setAmount(String(extracted.amount));
          }
        }
        if (extracted.payerName && !alumnusName.trim()) {
          setAlumnusName(extracted.payerName);
        }
        showToast(
          extracted.utrNumber
            ? `Auto-collected UTR ${extracted.utrNumber} from screenshot`
            : 'Screenshot attached — please verify or enter UTR manually'
        );
      } else {
        const errMsg =
          scanRes.reason instanceof Error
            ? scanRes.reason.message
            : 'Screenshot attached. Please enter UTR manually.';
        setUpiScanError(errMsg);
        showToast('Screenshot attached — enter UTR manually if needed');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload UPI screenshot');
    } finally {
      setScanningUpi(false);
      e.target.value = '';
    }
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const uploaded = await uploadReceiptPhoto(file);
      setReceiptUrl(uploaded.receiptUrl);
      setReceiptFileName(file.name);
      showToast('Bill receipt photo attached');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload receipt photo');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSelectContributionType = (nextType: ContributionType) => {
    setContributionType(nextType);
    setAmount(nextType === 'membership' ? '1000' : '5000');
  };

  const handleSaveInflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommitteeOrAdmin) {
      showToast('Please sign in as Committee or Admin to save entries');
      onNavigate('auth');
      return;
    }
    setSavingInflow(true);
    try {
      const created = await addContribution({
        batch,
        alumnusName,
        rawPhone: phone,
        contributionType,
        amount: Number(amount),
        paymentMode,
        txnRef,
        isAnonymous,
        paymentProofUrl: paymentProofUrl || undefined,
      });
      setGeneratedReceipt(created);
      showToast(`Receipt generated for ${created.alumnusName} (${formatINR(created.amount)})`);
      setAlumnusName('');
      setPhone('');
      setTxnRef('');
      setIsAnonymous(false);
      setPaymentProofUrl('');
      setPaymentProofName('');
      setUpiScanResult(null);
      setUpiScanError('');
      setAmount(contributionType === 'membership' ? '1000' : '5000');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save contribution');
    } finally {
      setSavingInflow(false);
    }
  };

  const handleSaveOutflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommitteeOrAdmin) {
      showToast('Please sign in as Committee or Admin to log expenses');
      onNavigate('auth');
      return;
    }
    setSavingOutflow(true);
    try {
      await addExpense({
        title: expenseTitle,
        category: expenseCategory,
        vendor: expenseVendor || 'Authorized Event Vendor',
        amount: Number(expenseAmount),
        paidBy: expensePaidBy || user?.displayName || 'Committee Member',
        invoiceNumber: expenseInvoice,
        receiptUrl: receiptUrl || undefined,
      });
      showToast('Expense bill logged to ledger');
      setExpenseTitle('');
      setExpenseVendor('');
      setExpenseAmount('');
      setExpenseInvoice('');
      setReceiptUrl('');
      setReceiptFileName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log expense bill');
    } finally {
      setSavingOutflow(false);
    }
  };

  const handleWorkPhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remaining = 4 - workPhotos.length;
    if (remaining <= 0) {
      showToast('Maximum 4 photos per work update');
      e.target.value = '';
      return;
    }
    setUploadingWorkPhoto(true);
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const url = await uploadWorkProgressImage(file);
        uploaded.push(url);
      }
      setWorkPhotos((prev) => [...prev, ...uploaded].slice(0, 4));
      showToast(`Attached ${uploaded.length} work photo${uploaded.length > 1 ? 's' : ''}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload work photo');
    } finally {
      setUploadingWorkPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveWorkUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommitteeOrAdmin) {
      showToast('Please sign in as Committee or Admin to post work photos');
      onNavigate('auth');
      return;
    }
    if (workPhotos.length === 0) {
      showToast('Please attach at least 1 photo of the completed work');
      return;
    }
    setSavingWorkUpdate(true);
    try {
      await addWorkUpdate({
        title: workTitle,
        context: workContext,
        completedDate: workDate,
        category: workCategory,
        imageUrls: workPhotos,
      });
      setWorkTitle('');
      setWorkContext('');
      setWorkPhotos([]);
      setWorkDate(new Date().toISOString().slice(0, 10));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to publish work update');
    } finally {
      setSavingWorkUpdate(false);
    }
  };

  const handleDownloadExcel = async () => {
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
    showToast('Full Excel (.xlsx) backup downloaded');
  };

  const handleGeneratePdf = async () => {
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
    showToast('PDF Chart Report generated');
  };

  return (
    <div className="flex flex-col flex-1">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-8 h-8 rounded bg-light-primary flex items-center justify-center shrink-0 border border-warm-gold">
              <span
                className="material-symbols-outlined text-title-md text-warm-gold icon-filled"
                aria-hidden="true"
              >
                admin_panel_settings
              </span>
            </div>
            <h1 className="font-headline text-title-md text-light-on-surface truncate">
              Committee Admin Entry
            </h1>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('admin-approvals')}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink border border-warm-gold/40 hover:bg-warm-gold/20 transition-colors shrink-0"
            >
              <span className="font-label text-label-sm tabular-nums">
                {pendingApprovalsCount > 0 ? `Approvals (${pendingApprovalsCount})` : 'Treasurer Mode'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              aria-label="Portal Account & Sign In"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low lg:hidden"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                passkey
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col gap-section">
        {/* Auth Banner if not signed in as Committee/Admin */}
        {!isCommitteeOrAdmin && (
          <div className="rounded-lg bg-gold-tint border border-warm-gold/40 p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <span
                className="material-symbols-outlined text-title-md text-warm-gold icon-filled shrink-0 mt-0.5"
                aria-hidden="true"
              >
                lock
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="font-label text-label-md text-gold-ink">
                  Committee / Treasurer Sign-In Required
                </p>
                <p className="font-body text-body-sm text-gold-ink/90">
                  Sign in with your authorized Google account to persist new receipts and bills to the live ledger.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="shrink-0 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-royal-navy/90 transition-colors whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}

        {/* 1. Top Segmented Toggle Switch */}
        <section aria-label="Entry Mode Switch">
          <div
            role="tablist"
            aria-label="Transaction Type"
            className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant"
          >
            <button
              role="tab"
              type="button"
              aria-selected={entryMode === 'inflow'}
              onClick={() => setEntryMode('inflow')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                entryMode === 'inflow'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm sm:text-label-md">Log Inflow</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={entryMode === 'outflow'}
              onClick={() => setEntryMode('outflow')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                entryMode === 'outflow'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm sm:text-label-md">Log Outflow</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={entryMode === 'work-update'}
              onClick={() => setEntryMode('work-update')}
              className={`py-gutter-sm px-gutter-xs rounded transition-colors duration-state-change ease-state-change ${
                entryMode === 'work-update'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="font-label text-label-sm sm:text-label-md">Work Photo</span>
            </button>
          </div>
        </section>

        {/* 2. Active Form Card */}
        {entryMode === 'inflow' ? (
          <section role="tabpanel" aria-label="Log Inflow Form">
            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
              <form onSubmit={handleSaveInflow} className="flex flex-col gap-gutter-lg">
                {/* Payment Mode Pills + Automatic UPI Screenshot UTR Scanner */}
                <div className="flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface">Payment Mode</span>
                  <div className="grid grid-cols-3 gap-gutter-sm" role="radiogroup" aria-label="Payment Mode">
                    {(['UPI', 'Cash', 'Bank Transfer'] as PaymentMode[]).map((mode) => {
                      const active = paymentMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPaymentMode(mode)}
                          className={`py-gutter-xs px-gutter-sm rounded-full transition-colors duration-state-change ease-state-change whitespace-nowrap ${
                            active
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary'
                          }`}
                        >
                          <span className="font-label text-label-md">{mode}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Smart UPI Screenshot Upload -> Auto-Collect UTR */}
                  {paymentMode === 'UPI' && (
                    <div className="rounded-md border border-dashed border-light-primary/60 bg-light-primary-container/15 p-gutter-md flex flex-col gap-gutter-sm">
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="flex items-start gap-gutter-sm min-w-0">
                          <span
                            className="material-symbols-outlined text-title-md text-light-primary icon-filled shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            document_scanner
                          </span>
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-light-on-surface">
                              Upload UPI Screenshot (Auto-Extract UTR &amp; Amount)
                            </p>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              Upload GPay, PhonePe, Paytm, or BHIM screenshot shared by the alumnus to auto-fill UTR &amp; attach proof.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <label
                          htmlFor="upi-screenshot-input"
                          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-title-sm text-warm-gold" aria-hidden="true">
                            add_a_photo
                          </span>
                          <span className="font-label text-label-sm">
                            {scanningUpi
                              ? 'Scanning UTR...'
                              : paymentProofUrl
                                ? 'Upload Another Screenshot'
                                : 'Upload & Scan UPI Screenshot'}
                          </span>
                          <input
                            id="upi-screenshot-input"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={scanningUpi}
                            onChange={handleUpiScreenshotChange}
                            className="sr-only"
                          />
                        </label>

                        {paymentProofUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentProofUrl('');
                              setPaymentProofName('');
                              setUpiScanResult(null);
                              setUpiScanError('');
                            }}
                            className="font-label text-label-sm text-expense-rose hover:underline"
                          >
                            Remove screenshot
                          </button>
                        )}
                      </div>

                      {upiScanResult && (
                        <div className="rounded bg-emerald-tint border border-emerald-incoming/30 px-gutter-sm py-gutter-xs flex items-center gap-gutter-xs flex-wrap">
                          <span className="material-symbols-outlined text-body-md text-emerald-ink icon-filled" aria-hidden="true">
                            verified
                          </span>
                          <span className="font-label text-label-sm text-emerald-ink">
                            {upiScanResult.paymentApp || 'UPI'} detected
                            {upiScanResult.utrNumber ? ` • UTR: ${upiScanResult.utrNumber}` : ' • No UTR visible'}
                            {upiScanResult.amount ? ` • ${formatINR(upiScanResult.amount)}` : ''}
                          </span>
                        </div>
                      )}

                      {upiScanError && (
                        <p className="font-body text-body-sm text-gold-ink bg-gold-tint rounded px-gutter-sm py-gutter-xs">
                          {upiScanError}
                        </p>
                      )}

                      {paymentProofUrl && (
                        <div className="flex items-center gap-gutter-sm pt-1">
                          <img
                            src={paymentProofUrl}
                            alt="Uploaded UPI screenshot proof"
                            className="w-14 h-14 rounded object-cover border border-light-outline-variant"
                          />
                          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {paymentProofName || 'UPI payment screenshot attached'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Contribution Type Radio Cards */}
                <fieldset className="flex flex-col gap-gutter-sm">
                  <legend className="font-label text-label-md text-light-on-surface mb-gutter-xs">
                    Contribution Type
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <label
                      className={`relative flex items-start gap-gutter-sm p-gutter-md rounded-md cursor-pointer transition-colors duration-state-change ease-state-change ${
                        contributionType === 'membership'
                          ? 'border-2 border-light-primary bg-light-primary-container/25'
                          : 'border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                      }`}
                    >
                      <input
                        type="radio"
                        name="contributionType"
                        value="membership"
                        checked={contributionType === 'membership'}
                        onChange={() => handleSelectContributionType('membership')}
                        className="mt-0.5 text-light-primary focus:ring-light-primary"
                      />
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          Batch Membership (Fixed ₹1,000)
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Official alumni directory entry
                        </span>
                      </div>
                    </label>

                    <label
                      className={`relative flex items-start gap-gutter-sm p-gutter-md rounded-md cursor-pointer transition-colors duration-state-change ease-state-change ${
                        contributionType === 'donation'
                          ? 'border-2 border-light-primary bg-light-primary-container/25'
                          : 'border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                      }`}
                    >
                      <input
                        type="radio"
                        name="contributionType"
                        value="donation"
                        checked={contributionType === 'donation'}
                        onChange={() => handleSelectContributionType('donation')}
                        className="mt-0.5 text-light-primary focus:ring-light-primary"
                      />
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          Event Donation (Custom Amount)
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Voluntary Diamond Jubilee support
                        </span>
                      </div>
                    </label>
                  </div>
                </fieldset>

                {/* Dropdown Selector: 10th Standard Batch */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="batch-select" className="font-label text-label-md text-light-on-surface">
                    10th Standard Batch
                  </label>
                  <select
                    id="batch-select"
                    value={batch}
                    onChange={(e) => setBatch(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  >
                    {AVAILABLE_BATCHES.map((b) => (
                      <option key={b} value={b}>
                        {formatBatchDisplay(b)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Alumnus Full Name */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="alumnus-name" className="font-label text-label-md text-light-on-surface">
                    Alumnus Full Name
                  </label>
                  <input
                    id="alumnus-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={alumnusName}
                    onChange={(e) => setAlumnusName(e.target.value)}
                    placeholder="e.g. Rohan Deshmukh"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </div>

                {/* WhatsApp / Phone Number + Duplicate Membership Warning */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="alumnus-phone" className="font-label text-label-md text-light-on-surface">
                    WhatsApp / Phone Number
                  </label>
                  <input
                    id="alumnus-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 98204 11234"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                  {duplicateMembership && (
                    <div
                      role="alert"
                      className="rounded-md bg-gold-tint border border-warm-gold/50 px-gutter-sm py-gutter-xs flex items-start gap-gutter-xs"
                    >
                      <span className="material-symbols-outlined text-body-md text-warm-gold icon-filled shrink-0 mt-0.5" aria-hidden="true">
                        warning
                      </span>
                      <p className="font-body text-body-sm text-gold-ink">
                        Duplicate Membership Warning: This phone is already recorded for{' '}
                        <strong>{duplicateMembership.alumnusName}</strong> ({formatBatchDisplay(duplicateMembership.batch)} Batch, Ref: {duplicateMembership.txnRef}). Switch to Event Donation if this is an additional contribution.
                      </p>
                    </div>
                  )}
                </div>

                {/* Currency Input: Amount (₹) */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="inflow-amount" className="font-label text-label-md text-light-on-surface">
                    Amount (₹)
                  </label>
                  <div className="relative flex items-center">
                    <span className="font-headline text-title-md text-emerald-ink absolute left-gutter-md pointer-events-none">
                      ₹
                    </span>
                    <input
                      id="inflow-amount"
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      readOnly={contributionType === 'membership'}
                      value={contributionType === 'membership' ? '1000' : amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className={`w-full pl-8 pr-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-headline text-title-md text-light-on-surface tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none ${
                        contributionType === 'membership'
                          ? 'bg-light-surface-container-low cursor-not-allowed'
                          : 'bg-light-surface-container-lowest'
                      }`}
                    />
                  </div>
                </div>

                {/* Transaction Reference / UTR Number + Duplicate UTR Warning */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="txn-ref" className="font-label text-label-md text-light-on-surface">
                    UTR / Transaction Reference ID
                  </label>
                  <input
                    id="txn-ref"
                    type="text"
                    maxLength={64}
                    value={txnRef}
                    onChange={(e) => setTxnRef(e.target.value)}
                    placeholder="Auto-filled from UPI screenshot or enter e.g. 432981762341"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                  {duplicateUtr && (
                    <div
                      role="alert"
                      className="rounded-md bg-expense-tint border border-expense-rose/40 px-gutter-sm py-gutter-xs flex items-start gap-gutter-xs"
                    >
                      <span className="material-symbols-outlined text-body-md text-expense-rose icon-filled shrink-0 mt-0.5" aria-hidden="true">
                        error
                      </span>
                      <p className="font-body text-body-sm text-expense-rose">
                        Duplicate UTR Detected: <strong>{duplicateUtr.txnRef}</strong> was already recorded for{' '}
                        <strong>{duplicateUtr.alumnusName}</strong> ({formatINR(duplicateUtr.amount)} on {duplicateUtr.dateLabel}). Please verify before saving again.
                      </p>
                    </div>
                  )}
                </div>

                {/* Keep Anonymous on Public Wall Toggle */}
                <label className="flex items-start gap-gutter-sm p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-light-outline text-light-primary focus:ring-light-primary"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Keep Anonymous on Public Wall &amp; Overview
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Public visitors will see &ldquo;Anonymous Well-Wisher&rdquo; while Committee &amp; Admin still retain the real name for verified accounting.
                    </span>
                  </div>
                </label>

                {/* Full-Width Primary Navy CTA Button */}
                <button
                  type="submit"
                  disabled={savingInflow || scanningUpi}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.99] transition-colors duration-state-change ease-state-change shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-title-md text-warm-gold icon-filled"
                    aria-hidden="true"
                  >
                    receipt
                  </span>
                  <span className="font-label text-label-lg">
                    {savingInflow ? 'Saving Receipt...' : 'Save & Generate Shareable Receipt'}
                  </span>
                </button>
              </form>
            </article>
          </section>
        ) : entryMode === 'outflow' ? (
          <section role="tabpanel" aria-label="Log Outflow Form">
            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Log Outflow (Expense Bill)
              </h2>
              <form onSubmit={handleSaveOutflow} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="expense-title" className="font-label text-label-md text-light-on-surface">
                    Expense Title
                  </label>
                  <input
                    id="expense-title"
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={expenseTitle}
                    onChange={(e) => setExpenseTitle(e.target.value)}
                    placeholder="e.g. Stage Lighting Rental"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="expense-cat" className="font-label text-label-md text-light-on-surface">
                      Category
                    </label>
                    <select
                      id="expense-cat"
                      value={expenseCategory}
                      onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="expense-amount" className="font-label text-label-md text-light-on-surface">
                      Bill Amount (₹)
                    </label>
                    <input
                      id="expense-amount"
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(e.target.value)}
                      placeholder="15000"
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="expense-vendor" className="font-label text-label-md text-light-on-surface">
                    Vendor Name
                  </label>
                  <input
                    id="expense-vendor"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={expenseVendor}
                    onChange={(e) => setExpenseVendor(e.target.value)}
                    placeholder="e.g. Surya Pro Audio Systems"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="expense-paidby" className="font-label text-label-md text-light-on-surface">
                      Paid by Committee Member
                    </label>
                    <input
                      id="expense-paidby"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={expensePaidBy}
                      onChange={(e) => setExpensePaidBy(e.target.value)}
                      placeholder="Suresh Deshpande (Treasurer)"
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="expense-inv" className="font-label text-label-md text-light-on-surface">
                      Invoice Reference
                    </label>
                    <input
                      id="expense-inv"
                      type="text"
                      maxLength={48}
                      value={expenseInvoice}
                      onChange={(e) => setExpenseInvoice(e.target.value)}
                      placeholder="e.g. INV-2026-045"
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                </div>

                {/* Bill Receipt Photo Upload (Supabase `receipts` bucket) */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="expense-receipt-file" className="font-label text-label-md text-light-on-surface">
                    Upload Bill Receipt Photo (JPG, PNG, WebP • Max 5 MB)
                  </label>
                  <label
                    htmlFor="expense-receipt-file"
                    className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-dashed border-light-primary/50 bg-light-surface-container-low hover:bg-light-primary-container/20 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
                        add_a_photo
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {uploadingReceipt
                          ? 'Uploading receipt photo...'
                          : receiptFileName || 'Tap to attach bill photo for public audit'}
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-light-primary shrink-0">
                      {receiptUrl ? 'Change' : 'Browse'}
                    </span>
                    <input
                      id="expense-receipt-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReceiptFileChange}
                      className="sr-only"
                    />
                  </label>
                  {receiptUrl && (
                    <div className="flex items-center gap-gutter-sm pt-1">
                      <img
                        src={receiptUrl}
                        alt="Attached bill receipt preview"
                        className="w-14 h-14 rounded object-cover border border-light-outline-variant"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptUrl('');
                          setReceiptFileName('');
                        }}
                        className="font-label text-label-sm text-expense-rose hover:underline"
                      >
                        Remove photo
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingOutflow || uploadingReceipt}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 transition-colors"
                >
                  <span className="font-label text-label-lg">
                    {savingOutflow ? 'Logging Bill...' : 'Save Expense Bill'}
                  </span>
                </button>
              </form>
            </article>
          </section>
        ) : (
          <section role="tabpanel" aria-label="Post Completed Work Update Form">
            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Publish Completed Work Photos (Public View Mode)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Upload 1–4 photos with completion date and context so alumni see verified progress immediately on Overview.
                </p>
              </div>

              <form onSubmit={handleSaveWorkUpdate} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="admin-work-title" className="font-label text-label-md text-light-on-surface">
                    Work Title
                  </label>
                  <input
                    id="admin-work-title"
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={workTitle}
                    onChange={(e) => setWorkTitle(e.target.value)}
                    placeholder="e.g. School Main Gate Arch & Repainting Completed"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="admin-work-cat" className="font-label text-label-md text-light-on-surface">
                      Work Category
                    </label>
                    <select
                      id="admin-work-cat"
                      value={workCategory}
                      onChange={(e) => setWorkCategory(e.target.value as WorkUpdateCategory)}
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface"
                    >
                      {WORK_UPDATE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="admin-work-date" className="font-label text-label-md text-light-on-surface">
                      Completion Date
                    </label>
                    <input
                      id="admin-work-date"
                      type="date"
                      required
                      value={workDate}
                      onChange={(e) => setWorkDate(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="admin-work-context" className="font-label text-label-md text-light-on-surface">
                    Work Context &amp; Details
                  </label>
                  <textarea
                    id="admin-work-context"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={500}
                    value={workContext}
                    onChange={(e) => setWorkContext(e.target.value)}
                    placeholder="Explain what work was finished, who inspected it, and how Jubilee funds were used..."
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="admin-work-photos" className="font-label text-label-md text-light-on-surface">
                    Completed Work Photos (1–4 images • JPG, PNG, WebP)
                  </label>
                  <label
                    htmlFor="admin-work-photos"
                    className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-dashed border-light-primary/60 bg-light-surface-container-low hover:bg-light-primary-container/20 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
                        add_photo_alternate
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {uploadingWorkPhoto
                          ? 'Optimizing & attaching photos...'
                          : workPhotos.length > 0
                            ? `${workPhotos.length} of 4 photos attached (tap to add more)`
                            : 'Tap to select 1–4 photos of the completed work'}
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-light-primary shrink-0">
                      Browse
                    </span>
                    <input
                      id="admin-work-photos"
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingWorkPhoto || workPhotos.length >= 4}
                      onChange={handleWorkPhotoFiles}
                      className="sr-only"
                    />
                  </label>

                  {workPhotos.length > 0 && (
                    <div className="grid grid-cols-4 gap-gutter-xs pt-1">
                      {workPhotos.map((url, idx) => (
                        <div key={`${url.slice(0, 24)}-${idx}`} className="relative rounded overflow-hidden border border-light-outline-variant aspect-square">
                          <img src={url} alt={`Work photo preview ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            aria-label="Remove photo"
                            onClick={() => setWorkPhotos((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-light-on-surface/80 text-light-surface inline-flex items-center justify-center hover:bg-expense-rose"
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              close
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingWorkUpdate || uploadingWorkPhoto}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md text-warm-gold icon-filled" aria-hidden="true">
                    photo_library
                  </span>
                  <span className="font-label text-label-lg">
                    {savingWorkUpdate ? 'Publishing Update...' : 'Publish Completed Work to View Mode'}
                  </span>
                </button>
              </form>
            </article>
          </section>
        )}

        {/* 3. Secondary Outline Card: Backup & Reports */}
        <section aria-label="Backup and Reports">
          <article className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                  cloud_download
                </span>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Backup &amp; Reports
                </h2>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">Audit Ready</span>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-primary-container/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
              >
                <span className="material-symbols-outlined text-title-md text-emerald-incoming" aria-hidden="true">
                  table_view
                </span>
                <span className="font-label text-label-md">Download Full Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={handleGeneratePdf}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-primary-container/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
              >
                <span className="material-symbols-outlined text-title-md text-expense-rose" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span className="font-label text-label-md">Generate PDF Chart Report</span>
              </button>
            </div>
          </article>
        </section>

        {/* 4. Admin-Only Bulk Excel/CSV Import */}
        {isAdmin && (
          <section aria-label="Bulk Excel Import">
            <AdminBulkImportCard />
          </section>
        )}

        {/* 5. Admin-Only School Branding, Goal & Official UPI Customization */}
        {isAdmin && (
          <section aria-label="School Branding Customization">
            <AdminBrandingCard />
          </section>
        )}
      </main>

      {/* Branded Shareable Payment Receipt Modal (PNG Download + WhatsApp Share) */}
      <ContributionReceiptModal
        contribution={generatedReceipt}
        onClose={() => setGeneratedReceipt(null)}
      />
    </div>
  );
}
