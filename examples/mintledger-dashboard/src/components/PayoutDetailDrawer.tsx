import React, { useEffect, useRef, useState } from 'react';
import {
  formatCurrency,
  type LedgerEntry,
  type SplitAllocation,
} from '../data/treasuryData';
import { MintGlyph } from './MintGlyph';

interface PayoutDetailDrawerProps {
  entry: LedgerEntry | null;
  allocation: SplitAllocation;
  onClose: () => void;
}

export const PayoutDetailDrawer: React.FC<PayoutDetailDrawerProps> = ({
  entry,
  allocation,
  onClose,
}) => {
  const open = entry !== null;
  const [renderedEntry, setRenderedEntry] = useState<LedgerEntry | null>(entry);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (entry) {
      setRenderedEntry(entry);
    }
  }, [entry]);

  useEffect(() => {
    if (open) {
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      closeBtnRef.current?.focus({ preventScroll: true });
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    } else if (prevFocusRef.current) {
      prevFocusRef.current.focus({ preventScroll: true });
      prevFocusRef.current = null;
    }
  }, [open, onClose]);

  const activeEntry = entry ?? renderedEntry;
  const gross = Math.max(0, activeEntry?.amount ?? 0);
  const taxPart = Math.round((gross * allocation.taxPct) / 100);
  const runwayPart = Math.round((gross * allocation.runwayPct) / 100);
  const operatingPart = Math.max(0, gross - taxPart - runwayPart);

  return (
    <div
      className={`drawer-layer ${open ? 'is-open' : ''}`}
      aria-hidden={!open}
      inert={open ? undefined : true}
    >
      <div className="drawer-scrim" onClick={onClose} />
      <aside
        className={`drawer-panel ${open ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payout-detail-title"
        data-sturdy-id="payout-detail-drawer"
        data-sturdy-loc="src/components/PayoutDetailDrawer.tsx:62:7"
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <h2 id="payout-detail-title" className="drawer-title clamp-line">
              {activeEntry ? activeEntry.client : 'Settlement receipt'}
            </h2>
            <span className="drawer-subtitle clamp-line">
              {activeEntry
                ? `${activeEntry.invoiceCode} · ${activeEntry.dateLabel}`
                : 'Select a ledger row'}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="icon-circle-btn"
            aria-label="Close receipt details"
            onClick={onClose}
            data-sturdy-id="payout-detail-close-btn"
            data-sturdy-loc="src/components/PayoutDetailDrawer.tsx:81:11"
          >
            <MintGlyph name="close" size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="receipt-hero-box">
            <span className="drawer-summary-label clamp-line">Settlement amount</span>
            <strong className="receipt-hero-amount tabular-nums clamp-line">
              {activeEntry
                ? formatCurrency(activeEntry.amount, activeEntry.amount > 0)
                : '$0'}
            </strong>
            <span className="drawer-subtitle clamp-line">
              {activeEntry ? `${activeEntry.rail} · ${activeEntry.region}` : '—'}
            </span>
          </div>

          {activeEntry && activeEntry.amount > 0 ? (
            <div className="drawer-summary-box">
              <span className="drawer-summary-heading clamp-line">
                Vault split breakdown
              </span>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Tax reserve ({allocation.taxPct}%)
                </span>
                <strong className="drawer-summary-val tone-violet-text tabular-nums clamp-line">
                  {formatCurrency(taxPart)}
                </strong>
              </div>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Runway vault ({allocation.runwayPct}%)
                </span>
                <strong className="drawer-summary-val tone-mint-text tabular-nums clamp-line">
                  {formatCurrency(runwayPart)}
                </strong>
              </div>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Operating card ({allocation.operatingPct}%)
                </span>
                <strong className="drawer-summary-val tabular-nums clamp-line">
                  {formatCurrency(operatingPart)}
                </strong>
              </div>
            </div>
          ) : null}

          <div className="drawer-summary-box">
            <span className="drawer-summary-heading clamp-line">Settlement note</span>
            <p className="bento-card-sub wrap-safe">
              {activeEntry?.note ?? 'No memo recorded for this entry.'}
            </p>
          </div>
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="primary-cta-btn drawer-btn"
            onClick={onClose}
          >
            <span className="clamp-line">Done</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
