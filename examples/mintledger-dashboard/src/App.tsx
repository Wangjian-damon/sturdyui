import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CadenceHeatmapCard } from './components/CadenceHeatmapCard';
import { CashflowTimelineCard } from './components/CashflowTimelineCard';
import { MintGlyph } from './components/MintGlyph';
import { MoneyFlowCard } from './components/MoneyFlowCard';
import { PayoutDetailDrawer } from './components/PayoutDetailDrawer';
import { PayoutLedgerView } from './components/PayoutLedgerView';
import { PayoutRequestDrawer } from './components/PayoutRequestDrawer';
import { RevenueSplineCard } from './components/RevenueSplineCard';
import { SplitRuleDrawer } from './components/SplitRuleDrawer';
import { SplitRulesView } from './components/SplitRulesView';
import { TaxReserveCard } from './components/TaxReserveCard';
import { TreasurySidebar } from './components/TreasurySidebar';
import {
  FLOW_BY_TIMEFRAME,
  INITIAL_ALLOCATION,
  INITIAL_AUTOMATIONS,
  INITIAL_LEDGER_ENTRIES,
  type LedgerEntry,
  type RuleAutomation,
  type SplitAllocation,
  type TimeframeId,
  type ViewId,
} from './data/treasuryData';

function readInitialView(): ViewId {
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  if (v === 'rules' || v === 'ledger') return v;
  return 'overview';
}

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<ViewId>(readInitialView);
  const [timeframe, setTimeframe] = useState<TimeframeId>('month');
  const [allocation, setAllocation] = useState<SplitAllocation>(INITIAL_ALLOCATION);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [automations, setAutomations] = useState<RuleAutomation[]>(INITIAL_AUTOMATIONS);
  const [searchQuery, setSearchQuery] = useState('');
  const [cardFrozen, setCardFrozen] = useState(false);
  const [showCardDigits, setShowCardDigits] = useState(false);
  const [ruleDrawerOpen, setRuleDrawerOpen] = useState(false);
  const [payoutDrawerOpen, setPayoutDrawerOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);
  const [alertsAcknowledged, setAlertsAcknowledged] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleReplayFlow = useCallback(() => {
    setReplayKey((k) => k + 1);
  }, []);

  const handleChangeTimeframe = useCallback((tf: TimeframeId) => {
    setTimeframe(tf);
    setReplayKey((k) => k + 1);
  }, []);

  const handleSaveAllocation = useCallback((next: SplitAllocation) => {
    setAllocation(next);
    setReplayKey((k) => k + 1);
  }, []);

  const period = FLOW_BY_TIMEFRAME[timeframe];

  const vaultTotals = useMemo(() => {
    const base = period.vaultTotals;
    const totalSplitPool = base.tax + base.runway + base.operating;
    const tax = Math.round((totalSplitPool * allocation.taxPct) / 100);
    const runway = Math.round((totalSplitPool * allocation.runwayPct) / 100);
    const operating = Math.max(0, totalSplitPool - tax - runway);
    return { tax, runway, operating, settlement: base.settlement };
  }, [period, allocation]);

  const pendingCount = useMemo(
    () =>
      ledgerEntries.filter(
        (e) => e.status === 'in-transit' || e.status === 'scheduled'
      ).length,
    [ledgerEntries]
  );

  const anyDrawerOpen =
    ruleDrawerOpen || payoutDrawerOpen || selectedEntry !== null;

  const handleSelectView = useCallback((view: ViewId) => {
    setActiveView(view);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', view);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore History API restrictions in sandboxed/file:// environments
    }
  }, []);

  const handleFocusSearch = useCallback(() => {
    handleSelectView('ledger');
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
  }, [handleSelectView]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!anyDrawerOpen) {
          handleFocusSearch();
        }
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [anyDrawerOpen, handleFocusSearch]);

  const handleToggleAutomation = (id: string) => {
    setAutomations((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
  };

  const handleCreateRequest = (entry: LedgerEntry) => {
    setLedgerEntries((prev) => [entry, ...prev]);
  };

  const headerTitle =
    activeView === 'overview'
      ? 'Overview'
      : activeView === 'rules'
        ? 'Split rules'
        : 'Payout ledger';

  const headerSubtitle =
    activeView === 'overview'
      ? `${period.label} · ${period.subtitleCount}`
      : activeView === 'rules'
        ? `Active ratio ${allocation.taxPct}% tax · ${allocation.runwayPct}% runway · ${allocation.operatingPct}% operating`
        : `${ledgerEntries.length} studio treasury settlements`;

  return (
    <div
      className="app-frame"
      data-sturdy-id="mintledger-app-frame"
      data-sturdy-loc="src/App.tsx:144:5"
    >
      <div
        className="dashboard-shell"
        inert={anyDrawerOpen ? true : undefined}
      >
        <TreasurySidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          allocation={allocation}
          vaultTotals={vaultTotals}
          replayKey={replayKey}
          cardFrozen={cardFrozen}
          showCardDigits={showCardDigits}
          onToggleFreeze={() => setCardFrozen((v) => !v)}
          onToggleDetails={() => setShowCardDigits((v) => !v)}
          onOpenRuleDrawer={() => setRuleDrawerOpen(true)}
          onOpenPayoutDrawer={() => setPayoutDrawerOpen(true)}
          onFocusSearch={handleFocusSearch}
          pendingCount={pendingCount}
        />

        <main
          className="main-stage"
          data-sturdy-id="dashboard-main-stage"
          data-sturdy-loc="src/App.tsx:169:9"
        >
          {/* Top Workspace Header */}
          <header
            className="stage-topbar"
            data-sturdy-id="stage-topbar"
            data-sturdy-loc="src/App.tsx:175:11"
          >
            <div className="topbar-heading-group">
              <h1 className="stage-title clamp-line">{headerTitle}</h1>
              <p className="stage-subtitle clamp-line">{headerSubtitle}</p>
            </div>

            <div className="topbar-actions">
              <div className="search-field-wrap">
                <MintGlyph name="search" size={16} className="search-field-icon" />
                <input
                  ref={searchInputRef}
                  id="global-payout-search"
                  type="search"
                  aria-label="Search payouts"
                  className="search-input"
                  placeholder="Search payouts"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (activeView !== 'ledger' && e.target.value.trim().length > 0) {
                      handleSelectView('ledger');
                    }
                  }}
                  data-sturdy-id="global-search-input"
                />
                <span className="kbd-hint mono clamp-line" aria-hidden="true">
                  ⌘K
                </span>
              </div>

              <div className="topbar-btn-row">
                <button
                  type="button"
                  className={`icon-circle-btn ${alertsAcknowledged ? '' : 'has-dot'}`}
                  aria-label="Treasury notifications"
                  aria-pressed={alertsAcknowledged}
                  onClick={() => setAlertsAcknowledged((v) => !v)}
                  data-sturdy-id="notifications-btn"
                >
                  <MintGlyph name="bell" size={17} />
                </button>

                <button
                  type="button"
                  className="primary-cta-btn"
                  onClick={() => setPayoutDrawerOpen(true)}
                  data-sturdy-id="request-payout-cta"
                  data-sturdy-loc="src/App.tsx:221:17"
                >
                  <MintGlyph name="plus" size={16} />
                  <span className="clamp-line">Request payout</span>
                </button>
              </div>
            </div>
          </header>

          {/* Compact Mobile View Switcher (visible on narrow screens) */}
          <nav
            className="mobile-view-tabs"
            aria-label="Mobile dashboard views"
            data-sturdy-id="mobile-view-tabs"
          >
            {(['overview', 'rules', 'ledger'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`mobile-tab-btn ${activeView === tab ? 'is-active' : ''}`}
                aria-current={activeView === tab ? 'page' : undefined}
                onClick={() => handleSelectView(tab)}
              >
                <span className="clamp-line">
                  {tab === 'overview'
                    ? 'Overview'
                    : tab === 'rules'
                      ? 'Split rules'
                      : 'Ledger'}
                </span>
              </button>
            ))}
          </nav>

          {/* View Content */}
          {activeView === 'overview' ? (
            <div
              className="overview-bento-stack"
              data-sturdy-id="overview-bento-stack"
              data-sturdy-loc="src/App.tsx:262:13"
            >
              <MoneyFlowCard
                timeframe={timeframe}
                onChangeTimeframe={handleChangeTimeframe}
                period={period}
                allocation={allocation}
                vaultTotals={vaultTotals}
                replayKey={replayKey}
                onReplayFlow={handleReplayFlow}
                onOpenEditRule={() => setRuleDrawerOpen(true)}
              />

              <div
                className="analytics-bento-grid"
                data-sturdy-id="analytics-bento-grid"
                data-sturdy-loc="src/App.tsx:278:15"
              >
                <RevenueSplineCard replayKey={replayKey} />
                <CadenceHeatmapCard replayKey={replayKey} />
                <TaxReserveCard taxPct={allocation.taxPct} replayKey={replayKey} />
              </div>

              <CashflowTimelineCard
                taxPct={allocation.taxPct}
                replayKey={replayKey}
              />
            </div>
          ) : activeView === 'rules' ? (
            <SplitRulesView
              allocation={allocation}
              onApplyAllocation={setAllocation}
              automations={automations}
              onToggleAutomation={handleToggleAutomation}
              onOpenRuleDrawer={() => setRuleDrawerOpen(true)}
            />
          ) : (
            <PayoutLedgerView
              entries={ledgerEntries}
              searchQuery={searchQuery}
              allocation={allocation}
              onSelectEntry={(entry) => setSelectedEntry(entry)}
            />
          )}
        </main>
      </div>

      {/* Always-mounted compositor slide-over drawers (zero mount/unmount hard cuts) */}
      <SplitRuleDrawer
        open={ruleDrawerOpen}
        allocation={allocation}
        onClose={() => setRuleDrawerOpen(false)}
        onSave={handleSaveAllocation}
      />
      <PayoutRequestDrawer
        open={payoutDrawerOpen}
        allocation={allocation}
        onClose={() => setPayoutDrawerOpen(false)}
        onCreateRequest={handleCreateRequest}
      />
      <PayoutDetailDrawer
        entry={selectedEntry}
        allocation={allocation}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
};
