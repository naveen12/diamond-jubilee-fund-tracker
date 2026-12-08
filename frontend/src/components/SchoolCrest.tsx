import React from 'react';
import { useFund } from '../context/FundContext';
import { useLanguage } from '../i18n/translations';
import { isSafeLogoUrl } from '../lib/supabase';
import type { AppView, UserRole } from '../types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PWAInstallButton } from './PWAControls';

export function SchoolCrest({
  size = 'sm',
  logoUrlOverride,
}: {
  size?: 'sm' | 'lg';
  logoUrlOverride?: string;
}) {
  const { branding } = useFund();
  const resolvedLogo = logoUrlOverride !== undefined ? logoUrlOverride : branding.logoUrl;
  const hasCustomLogo = isSafeLogoUrl(resolvedLogo);

  const boxClass =
    size === 'lg'
      ? 'w-14 h-14 rounded-lg bg-light-primary flex items-center justify-center border-2 border-warm-gold shadow-sm shrink-0 overflow-hidden'
      : 'w-9 h-9 rounded bg-light-primary flex items-center justify-center shrink-0 border border-warm-gold overflow-hidden';
  const svgClass = size === 'lg' ? 'w-8 h-8' : 'w-5 h-5';

  return (
    <div className={boxClass}>
      {hasCustomLogo ? (
        <img
          src={resolvedLogo}
          alt={`${branding.appName} logo`}
          className="w-full h-full object-cover bg-light-surface-container-lowest"
        />
      ) : (
        <svg viewBox="0 0 24 24" className={svgClass} fill="none" aria-hidden="true">
          <path
            d="M12 2L4 5.5V11.5C4 16.5 7.4 20.9 12 22C16.6 20.9 20 16.5 20 11.5V5.5L12 2Z"
            fill="#1E3A8A"
            stroke="#D97706"
            strokeWidth="1.5"
          />
          <path
            d="M12 6.5L13.6 9.8L17.2 10.3L14.6 12.8L15.2 16.4L12 14.7L8.8 16.4L9.4 12.8L6.8 10.3L10.4 9.8L12 6.5Z"
            fill="#D97706"
          />
        </svg>
      )}
    </div>
  );
}

interface NavProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  pendingApprovalsCount: number;
  role: UserRole;
  userEmail?: string | null;
  userName?: string | null;
}

export function BottomNav({ currentView, onNavigate }: Pick<NavProps, 'currentView' | 'onNavigate'>) {
  const { role } = useFund();
  const { t } = useLanguage();
  const isAdmin = role === 'admin';
  const isStaff = role === 'committee' || isAdmin;

  const items: { id: AppView; label: string; icon: string; matchViews: AppView[] }[] = isAdmin
    ? [
        { id: 'overview', label: t('navOverview'), icon: 'dashboard', matchViews: ['overview'] },
        { id: 'batch-detail', label: t('navBatches'), icon: 'groups', matchViews: ['batch-detail'] },
        {
          id: 'expenses',
          label: t('navExpenses'),
          icon: 'receipt_long',
          matchViews: ['expenses', 'committee-ledger'],
        },
        {
          id: 'admin-entry',
          label: t('navEntry'),
          icon: 'add_circle',
          matchViews: ['admin-entry', 'admin-approvals', 'auth'],
        },
        {
          id: 'admin-reports',
          label: t('navReports'),
          icon: 'assessment',
          matchViews: ['admin-reports'],
        },
      ]
    : isStaff
      ? [
          { id: 'overview', label: t('navOverview'), icon: 'dashboard', matchViews: ['overview'] },
          { id: 'batch-detail', label: t('navBatches'), icon: 'groups', matchViews: ['batch-detail'] },
          {
            id: 'expenses',
            label: t('navExpenses'),
            icon: 'receipt_long',
            matchViews: ['expenses', 'committee-ledger'],
          },
          {
            id: 'admin-entry',
            label: t('navAdminEntry'),
            icon: 'add_circle',
            matchViews: ['admin-entry', 'auth'],
          },
        ]
      : [
          {
            id: 'overview',
            label: t('navOverview'),
            icon: 'dashboard',
            matchViews: ['overview', 'batch-detail'],
          },
          {
            id: 'auth',
            label: t('navCommitteeLogin'),
            icon: 'login',
            matchViews: ['auth'],
          },
        ];

  const gridColsClass = isAdmin ? 'grid-cols-5' : isStaff ? 'grid-cols-4' : 'grid-cols-2';

  return (
    <nav
      aria-label="Primary Navigation"
      className="sticky bottom-0 w-full z-30 bg-light-surface-container-lowest border-t border-light-outline-variant lg:hidden"
    >
      <div className={`max-w-2xl mx-auto grid ${gridColsClass} h-16`}>
        {items.map((item) => {
          const isActive = item.matchViews.includes(currentView);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-gutter-xs transition-colors duration-state-change ease-state-change ${
                isActive
                  ? 'text-light-primary'
                  : 'text-light-on-surface-variant hover:text-light-primary'
              }`}
            >
              <span
                className={`material-symbols-outlined text-title-lg ${isActive ? 'icon-filled' : ''}`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-label text-label-sm whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function DesktopSideRail({
  currentView,
  onNavigate,
  pendingApprovalsCount,
  role,
  userEmail,
  userName,
}: NavProps) {
  const { branding } = useFund();
  const { t } = useLanguage();
  const isStaff = role === 'committee' || role === 'admin';
  const isAdmin = role === 'admin';

  const publicLinks: { id: AppView; label: string; icon: string }[] = isStaff
    ? [
        { id: 'overview', label: t('navFundOverview'), icon: 'dashboard' },
        { id: 'batch-detail', label: t('navBatchDetails'), icon: 'groups' },
        { id: 'expenses', label: t('navExpenseLog'), icon: 'receipt_long' },
      ]
    : [{ id: 'overview', label: t('navFundOverview'), icon: 'dashboard' }];

  const committeeLinks: { id: AppView; label: string; icon: string; badge?: number }[] = isStaff
    ? [
        { id: 'committee-ledger', label: t('navLedger'), icon: 'fact_check' },
        { id: 'admin-entry', label: t('navAdminEntry'), icon: 'add_circle' },
        ...(isAdmin
          ? [
              {
                id: 'admin-reports' as AppView,
                label: t('navReports'),
                icon: 'assessment',
              },
              {
                id: 'admin-approvals' as AppView,
                label: t('navApprovals'),
                icon: 'shield_person',
                badge: pendingApprovalsCount,
              },
            ]
          : []),
        { id: 'auth', label: t('navPortalAccess'), icon: 'passkey' },
      ]
    : [];

  return (
    <aside
      aria-label="Portal Navigation"
      className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-light-surface-container-lowest border-r border-light-outline-variant min-h-screen sticky top-0 h-screen justify-between p-gutter-lg"
    >
      <div className="flex flex-col gap-gutter-xl">
        {/* Brand Lockup */}
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-gutter-md text-left group"
        >
          <SchoolCrest size="sm" />
          <div className="min-w-0">
            <p className="font-headline text-title-sm text-light-on-surface leading-tight truncate group-hover:text-light-primary transition-colors">
              {branding.appName}
            </p>
            {branding.schoolLocation && (
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {branding.schoolLocation}
              </p>
            )}
          </div>
        </button>

        {/* Public Transparency Group */}
        <div className="flex flex-col gap-gutter-xs">
          <p className="px-gutter-md pb-gutter-xs font-label text-label-sm text-light-outline">
            {isStaff ? t('navFundTransparency') : t('navPublicOverview')}
          </p>
          {publicLinks.map((link) => {
            const active =
              currentView === link.id || (!isStaff && link.id === 'overview' && currentView === 'batch-detail');
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className={`flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-left transition-colors duration-state-change ease-state-change ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-title-md ${active ? 'icon-filled' : ''}`}
                  aria-hidden="true"
                >
                  {link.icon}
                </span>
                <span className="font-label text-label-lg whitespace-nowrap">{link.label}</span>
              </button>
            );
          })}
        </div>

        {/* Committee & Admin Group — visible ONLY to approved Committee Members and Admins */}
        {committeeLinks.length > 0 && (
          <div className="flex flex-col gap-gutter-xs">
            <p className="px-gutter-md pb-gutter-xs font-label text-label-sm text-light-outline">
              {t('navCommitteeAdmin')}
            </p>
            {committeeLinks.map((link) => {
              const active = currentView === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-2.5 rounded-md text-left transition-colors duration-state-change ease-state-change ${
                    active
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-gutter-md min-w-0">
                    <span
                      className={`material-symbols-outlined text-title-md shrink-0 ${active ? 'icon-filled' : ''}`}
                      aria-hidden="true"
                    >
                      {link.icon}
                    </span>
                    <span className="font-label text-label-lg whitespace-nowrap truncate">
                      {link.label}
                    </span>
                  </div>
                  {typeof link.badge === 'number' && link.badge > 0 && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm tabular-nums shrink-0 ${
                        active
                          ? 'bg-warm-gold text-light-on-primary'
                          : 'bg-gold-tint text-gold-ink'
                      }`}
                    >
                      {link.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Language, Install & Account Card */}
      <div className="flex flex-col gap-gutter-sm">
        <LanguageSwitcher fullWidth />
        <PWAInstallButton />
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md text-left hover:border-light-primary transition-colors flex flex-col gap-gutter-xs"
        >
          <div className="flex items-center justify-between gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface truncate">
              {userName || (role === 'public' ? t('publicAlumnusView') : 'Signed In')}
            </span>
            <span className="material-symbols-outlined text-title-sm text-light-primary shrink-0" aria-hidden="true">
              chevron_right
            </span>
          </div>
          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
            {role === 'admin'
              ? t('adminRoleShort')
              : role === 'committee'
                ? t('committeeRoleShort')
                : userEmail || t('signInForCommittee')}
          </span>
        </button>
      </div>
    </aside>
  );
}
