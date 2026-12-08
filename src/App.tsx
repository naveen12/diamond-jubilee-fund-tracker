/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAControls';
import { BottomNav, DesktopSideRail } from './components/SchoolCrest';
import { FundProvider, useFund } from './context/FundContext';
import { LanguageProvider } from './i18n/translations';
import { AdminApprovalsScreen } from './screens/AdminApprovalsScreen';
import { AdminEntryScreen } from './screens/AdminEntryScreen';
import { AdminReportsScreen } from './screens/AdminReportsScreen';
import { BatchDetailScreen } from './screens/BatchDetailScreen';
import { CommitteeLedgerScreen } from './screens/CommitteeLedgerScreen';
import { ExpenseLogScreen } from './screens/ExpenseLogScreen';
import { FundOverviewScreen } from './screens/FundOverviewScreen';
import { PortalAuthScreen } from './screens/PortalAuthScreen';
import type { AppView } from './types';

function PortalShell() {
  const { toastMessage, pendingApprovalsCount, role, user } = useFund();
  const [currentView, setCurrentView] = useState<AppView>('overview');
  const [selectedBatch, setSelectedBatch] = useState<string>('2002-2003');

  const isStaff = role === 'committee' || role === 'admin';

  useEffect(() => {
    if (
      !isStaff &&
      (currentView === 'expenses' ||
        currentView === 'committee-ledger' ||
        currentView === 'admin-entry' ||
        currentView === 'admin-approvals' ||
        currentView === 'admin-reports')
    ) {
      setCurrentView('overview');
    } else if (
      role !== 'admin' &&
      (currentView === 'admin-approvals' || currentView === 'admin-reports')
    ) {
      setCurrentView('overview');
    }
  }, [isStaff, role, currentView]);

  const handleOpenBatch = (batch: string) => {
    setSelectedBatch(batch);
    setCurrentView('batch-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (view: AppView) => {
    if (
      !isStaff &&
      (view === 'expenses' ||
        view === 'committee-ledger' ||
        view === 'admin-entry' ||
        view === 'admin-approvals' ||
        view === 'admin-reports')
    ) {
      setCurrentView('overview');
      return;
    }
    if (role !== 'admin' && (view === 'admin-approvals' || view === 'admin-reports')) {
      setCurrentView('overview');
      return;
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-light-surface-container-low/60 lg:flex">
      {/* Desktop Navigation Rail */}
      <DesktopSideRail
        currentView={currentView}
        onNavigate={handleNavigate}
        pendingApprovalsCount={pendingApprovalsCount}
        role={role}
        userEmail={user?.email}
        userName={user?.displayName}
      />

      {/* Main Viewport Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="min-h-screen flex flex-col w-full max-w-2xl mx-auto bg-light-surface lg:border-x lg:border-light-outline-variant lg:shadow-xs">
          <OfflineIndicator />
          {currentView === 'overview' && (
            <FundOverviewScreen onSelectBatch={handleOpenBatch} onNavigate={handleNavigate} />
          )}
          {currentView === 'batch-detail' && (
            <BatchDetailScreen
              selectedBatch={selectedBatch}
              onSelectBatch={setSelectedBatch}
              onBack={() => handleNavigate('overview')}
            />
          )}
          {currentView === 'expenses' && <ExpenseLogScreen onNavigate={handleNavigate} />}
          {currentView === 'committee-ledger' && (
            <CommitteeLedgerScreen onNavigate={handleNavigate} />
          )}
          {currentView === 'admin-entry' && <AdminEntryScreen onNavigate={handleNavigate} />}
          {currentView === 'admin-approvals' && (
            <AdminApprovalsScreen onNavigate={handleNavigate} />
          )}
          {currentView === 'admin-reports' && (
            <AdminReportsScreen onNavigate={handleNavigate} />
          )}
          {currentView === 'auth' && <PortalAuthScreen onNavigate={handleNavigate} />}

          {currentView !== 'auth' && (
            <BottomNav currentView={currentView} onNavigate={handleNavigate} />
          )}
        </div>
      </div>

      {/* Global Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-gutter-lg py-gutter-sm rounded-full bg-light-on-surface text-light-surface shadow-md pointer-events-none"
        >
          <span className="font-label text-label-md whitespace-nowrap">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <FundProvider>
          <PortalShell />
        </FundProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
