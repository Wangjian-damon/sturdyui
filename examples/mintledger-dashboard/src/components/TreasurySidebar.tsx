import React from 'react';
import cardMeshImg from '../assets/treasury-card-mesh.png';
import operatorAvatarImg from '../assets/operator-avatar.png';
import {
  formatCurrency,
  type SplitAllocation,
  type ViewId,
} from '../data/treasuryData';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { MintGlyph } from './MintGlyph';

interface TreasurySidebarProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  allocation: SplitAllocation;
  vaultTotals: {
    tax: number;
    runway: number;
    operating: number;
    settlement: number;
  };
  replayKey: number;
  cardFrozen: boolean;
  showCardDigits: boolean;
  onToggleFreeze: () => void;
  onToggleDetails: () => void;
  onOpenRuleDrawer: () => void;
  onOpenPayoutDrawer: () => void;
  onFocusSearch: () => void;
  pendingCount: number;
}

export const TreasurySidebar: React.FC<TreasurySidebarProps> = ({
  activeView,
  onSelectView,
  allocation,
  vaultTotals,
  replayKey,
  cardFrozen,
  showCardDigits,
  onToggleFreeze,
  onToggleDetails,
  onOpenRuleDrawer,
  onOpenPayoutDrawer,
  onFocusSearch,
  pendingCount,
}) => {
  const animateSidebarBalances = activeView === 'overview' || replayKey > 0;
  const animatedOperating = useAnimatedNumber(vaultTotals.operating, {
    from: animateSidebarBalances
      ? Math.round(vaultTotals.operating * 0.76)
      : vaultTotals.operating,
    delayMs: animateSidebarBalances ? 900 : 0,
    durationMs: animateSidebarBalances ? 850 : 0,
    replayKey,
  });
  const animatedTax = useAnimatedNumber(vaultTotals.tax, {
    from: animateSidebarBalances
      ? Math.round(vaultTotals.tax * 0.76)
      : vaultTotals.tax,
    delayMs: animateSidebarBalances ? 700 : 0,
    durationMs: animateSidebarBalances ? 800 : 0,
    replayKey,
  });
  const animatedRunway = useAnimatedNumber(vaultTotals.runway, {
    from: animateSidebarBalances
      ? Math.round(vaultTotals.runway * 0.76)
      : vaultTotals.runway,
    delayMs: animateSidebarBalances ? 800 : 0,
    durationMs: animateSidebarBalances ? 800 : 0,
    replayKey,
  });
  const navItems: Array<{
    id: ViewId;
    label: string;
    icon: 'overview' | 'rules' | 'ledger';
    badge?: string;
  }> = [
    { id: 'overview', label: 'Overview', icon: 'overview' },
    { id: 'rules', label: 'Split rules', icon: 'rules', badge: '3' },
    {
      id: 'ledger',
      label: 'Payout ledger',
      icon: 'ledger',
      badge: String(pendingCount),
    },
  ];

  const vaults = [
    {
      id: 'vault-tax',
      pctLabel: `${allocation.taxPct}%`,
      tone: 'violet' as const,
      name: 'Tax reserve',
      subtitle: `Auto · ${allocation.taxPct}% of income`,
      amount: animatedTax,
    },
    {
      id: 'vault-runway',
      pctLabel: `${allocation.runwayPct}%`,
      tone: 'mint' as const,
      name: 'Runway vault',
      subtitle: `Auto · ${allocation.runwayPct}% of income`,
      amount: animatedRunway,
    },
    {
      id: 'vault-operating',
      pctLabel: `${allocation.operatingPct}%`,
      tone: 'slate' as const,
      name: 'Operating card',
      subtitle: `Auto · ${allocation.operatingPct}% of income`,
      amount: animatedOperating,
    },
    {
      id: 'vault-settlement',
      pctLabel: '—',
      tone: 'muted' as const,
      name: 'Settlement USD',
      subtitle: 'Awaiting split',
      amount: vaultTotals.settlement,
    },
  ];

  return (
    <div
      className="sidebar-cluster"
      data-sturdy-id="sidebar-cluster"
      data-sturdy-loc="src/components/TreasurySidebar.tsx:125:5"
    >
      {/* Far-left Icon Rail (desktop) */}
      <nav
        className="icon-rail"
        aria-label="Quick workspace rail"
        data-sturdy-id="icon-rail"
        data-sturdy-loc="src/components/TreasurySidebar.tsx:131:7"
      >
        <button
          type="button"
          className="rail-brand-btn"
          aria-label="MintLedger home"
          onClick={() => onSelectView('overview')}
          data-sturdy-id="rail-brand-btn"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:137:9"
        >
          <MintGlyph name="logo" size={22} />
        </button>

        <div className="rail-icons">
          <button
            type="button"
            className={`rail-icon-btn ${activeView === 'overview' ? 'is-active' : ''}`}
            aria-label="Overview"
            aria-current={activeView === 'overview' ? 'page' : undefined}
            onClick={() => onSelectView('overview')}
          >
            <MintGlyph name="overview" size={18} />
          </button>
          <button
            type="button"
            className="rail-icon-btn"
            aria-label="Request payout"
            onClick={onOpenPayoutDrawer}
          >
            <MintGlyph name="send" size={18} />
          </button>
          <button
            type="button"
            className={`rail-icon-btn ${activeView === 'rules' ? 'is-active' : ''}`}
            aria-label="Split rules"
            aria-current={activeView === 'rules' ? 'page' : undefined}
            onClick={() => onSelectView('rules')}
          >
            <MintGlyph name="rules" size={18} />
          </button>
          <button
            type="button"
            className={`rail-icon-btn ${activeView === 'ledger' ? 'is-active' : ''}`}
            aria-label="Payout ledger"
            aria-current={activeView === 'ledger' ? 'page' : undefined}
            onClick={() => onSelectView('ledger')}
          >
            <MintGlyph name="calendar" size={18} />
          </button>
          <button
            type="button"
            className="rail-icon-btn"
            aria-label="Search payouts"
            onClick={onFocusSearch}
          >
            <MintGlyph name="search" size={18} />
          </button>
        </div>
      </nav>

      {/* Primary Workspace & Treasury Sidebar */}
      <aside
        className="workspace-sidebar"
        aria-label="Treasury navigation and vaults"
        data-sturdy-id="workspace-sidebar"
        data-sturdy-loc="src/components/TreasurySidebar.tsx:196:7"
      >
        <div
          className="workspace-brand-row"
          data-sturdy-id="workspace-brand"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:202:9"
        >
          <span className="workspace-badge" aria-hidden="true">
            M
          </span>
          <div className="workspace-brand-copy">
            <span className="workspace-brand-title clamp-line">MintLedger</span>
            <span className="workspace-brand-sub clamp-line">Studio treasury</span>
          </div>
          <MintGlyph name="chevron" size={16} className="workspace-chevron" />
        </div>

        <nav
          className="sidebar-nav"
          aria-label="Primary dashboard views"
          data-sturdy-id="sidebar-nav"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:217:9"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-item ${activeView === item.id ? 'is-active' : ''}`}
              aria-current={activeView === item.id ? 'page' : undefined}
              onClick={() => onSelectView(item.id)}
              data-sturdy-id={`nav-${item.id}`}
              data-sturdy-loc="src/components/TreasurySidebar.tsx:224:13"
            >
              <span className="sidebar-nav-left">
                <MintGlyph name={item.icon} size={17} />
                <span className="clamp-line">{item.label}</span>
              </span>
              {item.badge ? (
                <span className="sidebar-nav-badge tabular-nums clamp-line">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        {/* Virtual Treasury Card with supersampled procedural aurora mesh */}
        <div
          className={`treasury-card ${cardFrozen ? 'is-frozen' : ''}`}
          data-sturdy-id="treasury-virtual-card"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:247:9"
        >
          <img
            src={cardMeshImg}
            alt=""
            aria-hidden="true"
            className="treasury-card-bg"
          />
          <span
            key={`sheen-${replayKey}`}
            className="treasury-card-sheen"
            aria-hidden="true"
          />
          <div className="treasury-card-content">
            <div className="treasury-card-top">
              <span className="treasury-card-brand clamp-line">MintLedger</span>
              <span className="treasury-card-tag clamp-line">
                {cardFrozen ? 'Frozen' : 'Virtual'}
              </span>
            </div>

            <div className="treasury-card-balance-block">
              <span className="treasury-card-label clamp-line">
                Available to spend
              </span>
              <strong className="treasury-card-balance tabular-nums clamp-line">
                {formatCurrency(animatedOperating)}
              </strong>
            </div>

            <div className="treasury-card-bottom">
              <span className="treasury-card-digits mono tabular-nums clamp-line">
                {showCardDigits ? '4532 8810 7394' : '•••• 7394'}
              </span>
              <span className="treasury-card-exp mono tabular-nums clamp-line">
                11/29
              </span>
            </div>
          </div>
        </div>

        {/* 4 Quick Action Buttons (>= 44x44pt touch target) */}
        <div
          className="quick-actions-grid"
          data-sturdy-id="card-quick-actions"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:292:9"
        >
          <button
            type="button"
            className={`quick-action-btn ${cardFrozen ? 'is-active-danger' : ''}`}
            aria-pressed={cardFrozen}
            onClick={onToggleFreeze}
            data-sturdy-id="quick-freeze-btn"
            data-sturdy-loc="src/components/TreasurySidebar.tsx:297:11"
          >
            <MintGlyph name="freeze" size={16} />
            <span className="clamp-line">{cardFrozen ? 'Unfreeze' : 'Freeze'}</span>
          </button>
          <button
            type="button"
            className={`quick-action-btn ${showCardDigits ? 'is-active' : ''}`}
            aria-pressed={showCardDigits}
            onClick={onToggleDetails}
            data-sturdy-id="quick-details-btn"
            data-sturdy-loc="src/components/TreasurySidebar.tsx:308:11"
          >
            <MintGlyph name="eye" size={16} />
            <span className="clamp-line">Details</span>
          </button>
          <button
            type="button"
            className="quick-action-btn"
            onClick={onOpenRuleDrawer}
            data-sturdy-id="quick-limits-btn"
            data-sturdy-loc="src/components/TreasurySidebar.tsx:319:11"
          >
            <MintGlyph name="gauge" size={16} />
            <span className="clamp-line">Limits</span>
          </button>
          <button
            type="button"
            className="quick-action-btn"
            onClick={onOpenPayoutDrawer}
            data-sturdy-id="quick-topup-btn"
            data-sturdy-loc="src/components/TreasurySidebar.tsx:329:11"
          >
            <MintGlyph name="plus" size={16} />
            <span className="clamp-line">Top up</span>
          </button>
        </div>

        {/* Allocation Vaults */}
        <div
          className="vaults-section"
          data-sturdy-id="vaults-section"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:342:9"
        >
          <div className="vaults-header">
            <span className="vaults-title clamp-line">Vaults</span>
            <span className="vaults-count tabular-nums clamp-line">4</span>
          </div>

          <ul className="vaults-list">
            {vaults.map((v) => (
              <li
                key={v.id}
                className="vault-row"
                data-sturdy-id={v.id}
                data-sturdy-loc="src/components/TreasurySidebar.tsx:354:15"
              >
                <span className={`vault-pct-badge tone-${v.tone} tabular-nums clamp-line`}>
                  {v.pctLabel}
                </span>
                <div className="vault-info">
                  <span className="vault-name clamp-line">{v.name}</span>
                  <span className="vault-sub clamp-line">{v.subtitle}</span>
                </div>
                <span className="vault-amount tabular-nums clamp-line">
                  {formatCurrency(v.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Studio Operator Profile */}
        <div
          className="operator-card"
          data-sturdy-id="operator-card"
          data-sturdy-loc="src/components/TreasurySidebar.tsx:376:9"
        >
          <img
            src={operatorAvatarImg}
            alt="Linnea Park studio avatar"
            className="operator-avatar"
          />
          <div className="operator-copy">
            <span className="operator-name clamp-line">Linnea Park</span>
            <span className="operator-role clamp-line">Principal · Studio Pro</span>
          </div>
          <MintGlyph name="chevron" size={15} className="workspace-chevron" />
        </div>
      </aside>
    </div>
  );
};
