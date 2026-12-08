import React, { useRef, useState } from 'react';
import { SchoolCrest } from '../components/SchoolCrest';
import { useFund } from '../context/FundContext';
import { AVAILABLE_BATCHES, formatBatchDisplay } from '../data/seedData';
import type { AppView, VerificationMode } from '../types';

interface Props {
  onNavigate: (view: AppView) => void;
}

function buildHelplineWhatsAppUrl(helpline: string, appName: string, mobile: string): string {
  const digits = helpline.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const msg = `Hello Admin, I need a password reset for my ${appName} Committee account (${mobile || 'my registered mobile'}). Please verify and assist.`;
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function PortalAuthScreen({ onNavigate }: Props) {
  const {
    user,
    role,
    branding,
    signInWithGoogle,
    signOutUser,
    sendEmailOtpCode,
    loginWithMobilePassword,
    resetPasswordWithEmailOtp,
    submitSignupRequest,
    showToast,
  } = useFund();
  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');

  // Sign-In Form fields
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Zero-Cost Registration Form fields
  const [regName, setRegName] = useState('');
  const [regBatch, setRegBatch] = useState('2002-2003');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [verificationMode, setVerificationMode] = useState<VerificationMode>('admin_approval');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [submittingReg, setSubmittingReg] = useState(false);

  // Zero-Cost Forgot Password modal state (Free Email OTP or Admin Help)
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotTab, setForgotTab] = useState<'email_otp' | 'admin_help'>('email_otp');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const registerSectionRef = useRef<HTMLElement | null>(null);
  const signInInputRef = useRef<HTMLInputElement | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const handleFocusTab = (mode: 'signin' | 'register') => {
    setAuthTab(mode);
    if (mode === 'signin') {
      signInInputRef.current?.focus();
    } else {
      registerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSendRegistrationEmailOtp = async () => {
    if (!regEmail.trim()) {
      showToast('Enter your email address first to receive a free Email OTP');
      return;
    }
    setSendingEmailOtp(true);
    try {
      await sendEmailOtpCode(regEmail, 'REGISTER');
      setEmailOtpSent(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send Email OTP');
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    try {
      const ok = await loginWithMobilePassword(mobile, password);
      if (ok) {
        onNavigate('admin-entry');
      } else {
        await signInWithGoogle();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');

    if (verificationMode === 'email_otp') {
      if (!regEmail.trim()) {
        showToast('Email address is required for Free Email OTP verification');
        return;
      }
      if (code.length < 6) {
        showToast('Please enter all 6 Email OTP digits');
        return;
      }
    }

    setSubmittingReg(true);
    try {
      await submitSignupRequest({
        fullName: regName,
        batch: regBatch,
        phone: regMobile,
        email: regEmail.trim() || undefined,
        password: regPassword,
        otpCode: verificationMode === 'email_otp' ? code : undefined,
        otpChannel: verificationMode,
      });
      setRegName('');
      setRegMobile('');
      setRegEmail('');
      setRegPassword('');
      setEmailOtpSent(false);
      setOtpDigits(['', '', '', '', '', '']);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit registration');
    } finally {
      setSubmittingReg(false);
    }
  };

  const handleSendResetEmailOtp = async () => {
    if (!resetEmail.trim()) {
      showToast('Enter your registered email address');
      return;
    }
    try {
      await sendEmailOtpCode(resetEmail, 'RESET_PASSWORD');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reset email OTP');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetOtp.replace(/\D/g, '').length !== 6) {
      showToast('Enter the 6-digit Email OTP code');
      return;
    }
    setResetBusy(true);
    try {
      await resetPasswordWithEmailOtp(resetEmail, resetOtp.replace(/\D/g, ''), resetNewPassword);
      setShowForgotModal(false);
      setResetOtp('');
      setResetNewPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 px-page-margin py-gutter-xl gap-section">
      {/* Top Return Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Fund Overview</span>
        </button>
      </div>

      {/* 1. Top Branding Header */}
      <header className="flex flex-col items-center text-center gap-gutter-sm pt-gutter-xs">
        <SchoolCrest size="lg" />
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            {branding.appName}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {branding.schoolLocation
              ? `${branding.schoolLocation} • Committee & Admin Access`
              : 'Committee & Admin Access'}
          </p>
        </div>
      </header>

      {/* Active Session Card if signed in */}
      {user && (
        <section aria-label="Active Account">
          <article className="rounded-lg bg-light-primary text-light-on-primary border border-warm-gold p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-label text-label-sm text-light-primary-container">
                  Signed in via Google
                </p>
                <p className="font-headline text-title-md text-light-on-primary truncate">
                  {user.displayName || user.email}
                </p>
                <p className="font-body text-body-sm text-light-primary-container truncate">
                  {user.email}
                </p>
              </div>
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-gold-tint text-gold-ink shrink-0">
                <span className="font-label text-label-sm">
                  {role === 'admin'
                    ? 'Admin'
                    : role === 'committee'
                      ? 'Committee'
                      : 'Pending Role'}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-light-on-primary/20">
              <button
                type="button"
                onClick={() => onNavigate(role === 'admin' ? 'admin-approvals' : 'admin-entry')}
                className="flex-1 py-gutter-xs px-gutter-md rounded bg-warm-gold text-light-on-primary font-label text-label-md hover:opacity-95 transition-opacity"
              >
                {role === 'admin' ? 'Open Admin Approvals' : 'Open Admin Entry'}
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className="py-gutter-xs px-gutter-md rounded border border-light-on-primary/40 text-light-on-primary font-label text-label-md hover:bg-light-on-primary/10 transition-colors"
              >
                Sign Out
              </button>
            </div>
          </article>
        </section>
      )}

      {/* 2. Segmented Tab Switcher */}
      <section aria-label="Authentication Mode">
        <div
          role="tablist"
          aria-label="Sign In or Register"
          className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant"
        >
          <button
            role="tab"
            type="button"
            aria-selected={authTab === 'signin'}
            onClick={() => handleFocusTab('signin')}
            className={`py-gutter-sm px-gutter-sm rounded transition-colors duration-state-change ease-state-change ${
              authTab === 'signin'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="font-label text-label-md">Sign In</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={authTab === 'register'}
            onClick={() => handleFocusTab('register')}
            className={`py-gutter-sm px-gutter-sm rounded transition-colors duration-state-change ease-state-change ${
              authTab === 'register'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="font-label text-label-md">Register (Committee)</span>
          </button>
        </div>
      </section>

      {/* 3. Active "Sign In" Card */}
      <section aria-label="Committee Sign In">
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg shadow-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-md text-light-on-surface">Sign In</h2>
            <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container">
              <span className="font-label text-label-sm">1966–2026</span>
            </span>
          </header>

          {/* Direct Google OAuth Sign-In */}
          <button
            type="button"
            onClick={signInWithGoogle}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md border border-light-primary bg-light-primary-container/25 text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change ease-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              verified_user
            </span>
            <span className="font-label text-label-lg">
              {user ? 'Switch Google Account' : 'Continue with Google (Committee / Admin)'}
            </span>
          </button>

          <div className="flex items-center gap-gutter-sm">
            <div className="flex-1 h-px bg-light-outline-variant" />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              or mobile &amp; password
            </span>
            <div className="flex-1 h-px bg-light-outline-variant" />
          </div>

          <form onSubmit={handleSignInSubmit} className="flex flex-col gap-gutter-md">
            {/* Mobile Number with +91 prefix */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="signin-mobile" className="font-label text-label-md text-light-on-surface">
                Mobile Number
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
                  aria-hidden="true"
                >
                  call
                </span>
                <span className="font-label text-label-md text-light-on-surface-variant absolute left-10 pr-gutter-sm border-r border-light-outline-variant select-none">
                  +91
                </span>
                <input
                  ref={signInInputRef}
                  id="signin-mobile"
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="98204 11234"
                  className="w-full pl-20 pr-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>
            </div>

            {/* Password input with show/hide eye toggle */}
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label htmlFor="signin-password" className="font-label text-label-md text-light-on-surface">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-gutter-md pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Show or hide password"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-gutter-sm p-gutter-xs text-light-on-surface-variant hover:text-light-primary"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-light-primary text-light-on-primary hover:bg-royal-navy/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.99] transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-lg">
                {signingIn ? 'Signing In...' : 'Sign In'}
              </span>
            </button>
          </form>
        </article>
      </section>

      {/* 4. Zero-Cost Committee Member Registration Card */}
      <section ref={registerSectionRef} aria-label="New Committee Member Registration">
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs pb-gutter-sm border-b border-light-outline-variant">
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <h2 className="font-headline text-title-md text-light-on-surface text-balance">
                New Committee Member Registration
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-tint text-emerald-ink">
                <span className="material-symbols-outlined text-label-sm icon-filled" aria-hidden="true">
                  savings
                </span>
                <span className="font-label text-label-sm">₹0 Zero-Cost Auth</span>
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Register without paid SMS/WhatsApp OTP — choose direct Admin Approval or Free Email OTP.
            </p>
          </header>

          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-gutter-md">
            {/* Zero-Cost Verification Mode Toggle */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Verification Method
              </span>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm"
                role="radiogroup"
                aria-label="Zero-Cost Verification Method"
              >
                <button
                  type="button"
                  onClick={() => {
                    setVerificationMode('admin_approval');
                    setEmailOtpSent(false);
                  }}
                  className={`flex flex-col items-start gap-0.5 py-gutter-sm px-gutter-md rounded-md border text-left transition-colors ${
                    verificationMode === 'admin_approval'
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-light-primary'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      how_to_reg
                    </span>
                    <span className="font-label text-label-md">Admin Approval Only</span>
                  </div>
                  <span
                    className={`font-body text-label-sm ${
                      verificationMode === 'admin_approval'
                        ? 'text-light-primary-container'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    No OTP needed • Admin verifies via call/WhatsApp
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setVerificationMode('email_otp')}
                  className={`flex flex-col items-start gap-0.5 py-gutter-sm px-gutter-md rounded-md border text-left transition-colors ${
                    verificationMode === 'email_otp'
                      ? 'bg-emerald-tint border-emerald-incoming text-emerald-ink shadow-sm'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-emerald-incoming'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      mark_email_read
                    </span>
                    <span className="font-label text-label-md">Free Email OTP</span>
                  </div>
                  <span
                    className={`font-body text-label-sm ${
                      verificationMode === 'email_otp'
                        ? 'text-emerald-ink/80'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Free via Supabase Email + Admin approval
                  </span>
                </button>
              </div>
            </div>

            {/* Full Name */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reg-name" className="font-label text-label-md text-light-on-surface">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g. Priya Deshmukh"
                className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>

            {/* 10th Standard Batch Dropdown */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reg-batch" className="font-label text-label-md text-light-on-surface">
                10th Standard Batch
              </label>
              <select
                id="reg-batch"
                value={regBatch}
                onChange={(e) => setRegBatch(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {AVAILABLE_BATCHES.map((b) => (
                  <option key={b} value={b}>
                    {formatBatchDisplay(b)}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Number (+91) */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reg-mobile" className="font-label text-label-md text-light-on-surface">
                Mobile Number
              </label>
              <div className="relative flex items-center">
                <span className="font-label text-label-md text-light-on-surface-variant absolute left-gutter-md pr-gutter-sm border-r border-light-outline-variant select-none">
                  +91
                </span>
                <input
                  id="reg-mobile"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={20}
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value)}
                  placeholder="97654 32109"
                  className="w-full pl-14 pr-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>
            </div>

            {/* Email Address (Optional for Admin Approval, Required for Free Email OTP) */}
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <label htmlFor="reg-email" className="font-label text-label-md text-light-on-surface">
                  Email Address{' '}
                  {verificationMode === 'email_otp' ? (
                    <span className="text-expense-rose">*</span>
                  ) : (
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      (optional, enables free self-service password reset)
                    </span>
                  )}
                </label>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <input
                  id="reg-email"
                  type="email"
                  required={verificationMode === 'email_otp'}
                  maxLength={140}
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="priya.2002@gmail.com"
                  className="flex-1 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
                {verificationMode === 'email_otp' && (
                  <button
                    type="button"
                    disabled={sendingEmailOtp}
                    onClick={handleSendRegistrationEmailOtp}
                    className="shrink-0 inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-md bg-emerald-incoming text-light-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      mail
                    </span>
                    {sendingEmailOtp ? 'Sending...' : emailOtpSent ? 'Resend OTP' : 'Send Email OTP'}
                  </button>
                )}
              </div>
            </div>

            {/* 6-Digit Email OTP Boxes — ONLY shown when Free Email OTP mode is chosen */}
            {verificationMode === 'email_otp' && (
              <div className="flex flex-col gap-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
                <label htmlFor="otp-0" className="font-label text-label-md text-light-on-surface">
                  Enter 6-Digit Email OTP
                </label>
                <div className="grid grid-cols-6 gap-gutter-sm">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-${idx}`}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      placeholder="•"
                      aria-label={`Email OTP digit ${idx + 1}`}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="w-full h-11 text-center rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-headline text-title-md text-light-on-surface tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                  ))}
                </div>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Sent free via Supabase Email — check Spam/Promotions if it doesn&apos;t arrive within 30 seconds.
                </p>
              </div>
            )}

            {/* Account Password */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="reg-password" className="font-label text-label-md text-light-on-surface">
                Create Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submittingReg}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md border border-light-primary bg-light-primary-container/30 text-light-primary hover:bg-light-primary hover:text-light-on-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {verificationMode === 'email_otp' ? 'mark_email_read' : 'how_to_reg'}
              </span>
              <span className="font-label text-label-lg">
                {submittingReg
                  ? 'Submitting...'
                  : verificationMode === 'email_otp'
                    ? 'Verify Email & Request Approval'
                    : 'Register & Request Admin Approval'}
              </span>
            </button>

            {/* Info Banner */}
            <div
              role="note"
              className="rounded-md bg-gold-tint border border-warm-gold/40 p-gutter-md flex items-start gap-gutter-sm"
            >
              <span
                className="material-symbols-outlined text-title-md text-warm-gold icon-filled shrink-0 mt-0.5"
                aria-hidden="true"
              >
                info
              </span>
              <p className="font-body text-body-sm text-gold-ink">
                New accounts stay inactive until an Admin verifies your identity (via a quick phone call or WhatsApp message) and clicks <strong>Approve</strong> in the Admin panel.
              </p>
            </div>
          </form>
        </article>
      </section>

      {/* Zero-Cost Forgot Password Modal (Free Email OTP or Admin Help) */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 id="forgot-modal-title" className="font-headline text-title-md text-light-on-surface">
                Reset Password (₹0 Free)
              </h2>
              <button
                type="button"
                aria-label="Close password reset modal"
                onClick={() => setShowForgotModal(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="grid grid-cols-2 gap-gutter-xs p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant">
              <button
                type="button"
                onClick={() => setForgotTab('email_otp')}
                className={`py-1.5 px-2 rounded font-label text-label-sm transition-colors ${
                  forgotTab === 'email_otp'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant'
                }`}
              >
                Free Email OTP
              </button>
              <button
                type="button"
                onClick={() => setForgotTab('admin_help')}
                className={`py-1.5 px-2 rounded font-label text-label-sm transition-colors ${
                  forgotTab === 'admin_help'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant'
                }`}
              >
                Ask Admin to Reset
              </button>
            </div>

            {forgotTab === 'email_otp' ? (
              <form onSubmit={handleResetPasswordSubmit} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reset-email" className="font-label text-label-md text-light-on-surface">
                    Registered Email Address
                  </label>
                  <div className="flex items-center gap-gutter-xs">
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="priya.2002@gmail.com"
                      className="flex-1 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSendResetEmailOtp}
                      className="shrink-0 px-gutter-md py-gutter-sm rounded-md bg-emerald-incoming text-light-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap"
                    >
                      Send Code
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reset-otp" className="font-label text-label-md text-light-on-surface">
                    6-Digit Email OTP
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit email code"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reset-new-pw" className="font-label text-label-md text-light-on-surface">
                    New Password (min 8 characters)
                  </label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-royal-navy/90 disabled:opacity-60"
                >
                  {resetBusy ? 'Resetting...' : 'Verify Email OTP & Reset Password'}
                </button>
              </form>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Didn&apos;t link an email address? Contact your Jubilee Admin directly—they can confirm your identity over a quick call and reset your password immediately at zero messaging cost.
                </p>
                {branding.helplineContact && (
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
                    <div>
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Committee Admin Helpline
                      </p>
                      <p className="font-title text-title-sm text-light-primary tabular-nums">
                        {branding.helplineContact}
                      </p>
                    </div>
                    <a
                      href={buildHelplineWhatsAppUrl(branding.helplineContact, branding.appName, mobile)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-md bg-emerald-incoming text-light-on-primary font-label text-label-sm hover:opacity-95"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        chat
                      </span>
                      WhatsApp Admin
                    </a>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="w-full py-gutter-sm rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
