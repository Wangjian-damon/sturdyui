import React, { useEffect, useRef, useState } from 'react';
import {
  formatCurrency,
  type LedgerEntry,
  type SplitAllocation,
} from '../data/treasuryData';
import { MintGlyph } from './MintGlyph';

interface PayoutRequestDrawerProps {
  open: boolean;
  allocation: SplitAllocation;
  onClose: () => void;
  onCreateRequest: (entry: LedgerEntry) => void;
}

export const PayoutRequestDrawer: React.FC<PayoutRequestDrawerProps> = ({
  open,
  allocation,
  onClose,
  onCreateRequest,
}) => {
  const [clientName, setClientName] = useState('Orbit Meridian');
  const [amountRaw, setAmountRaw] = useState('2400');
  const [currency, setCurrency] = useState<'USD' | 'USDC'>('USD');
  const [errorText, setErrorText] = useState('');
  const clientInputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      setErrorText('');
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      clientInputRef.current?.focus({ preventScroll: true });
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

  const parsedAmount = Number(amountRaw);
  const numericAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const taxShare = Math.round((numericAmount * allocation.taxPct) / 100);
  const runwayShare = Math.round((numericAmount * allocation.runwayPct) / 100);
  const operatingShare = Math.max(0, numericAmount - taxShare - runwayShare);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !Number.isFinite(parsedAmount) || numericAmount < 50) {
      setErrorText('Enter a client name and a valid finite amount of at least $50.');
      return;
    }
    setErrorText('');
    onCreateRequest({
      id: `ldg-${Date.now()}`,
      client: clientName.trim(),
      invoiceCode: `INV-${Math.floor(320 + Math.random() * 60)}`,
      region: currency === 'USDC' ? 'Base · USDC' : 'Instant ACH · USD',
      dateLabel: 'Dec 28, 2026',
      amount: numericAmount,
      currency,
      status: 'in-transit',
      rail: currency === 'USDC' ? 'Base Settlement' : 'Instant ACH',
      note: 'Created from MintLedger payout request drawer with active auto-split.',
    });
    onClose();
  };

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
        aria-labelledby="payout-request-title"
        data-sturdy-id="payout-request-drawer"
        data-sturdy-loc="src/components/PayoutRequestDrawer.tsx:84:7"
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <h2 id="payout-request-title" className="drawer-title clamp-line">
              Request payout
            </h2>
            <span className="drawer-subtitle clamp-line">
              Generates a client payment link with live auto-split routing.
            </span>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            aria-label="Close payout request drawer"
            onClick={onClose}
            data-sturdy-id="payout-request-close-btn"
            data-sturdy-loc="src/components/PayoutRequestDrawer.tsx:101:11"
          >
            <MintGlyph name="close" size={18} />
          </button>
        </div>

        <form className="drawer-form" onSubmit={handleSubmit} noValidate>
          <div className="drawer-body">
            <div className="form-field">
              <label htmlFor="req-client-input" className="field-label clamp-line">
                Client name
              </label>
              <input
                ref={clientInputRef}
                id="req-client-input"
                type="text"
                className="text-field-input"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Helios Cloud"
              />
            </div>

            <div className="form-field">
              <label htmlFor="req-amount-input" className="field-label clamp-line">
                Invoice amount
              </label>
              <input
                id="req-amount-input"
                type="number"
                min={50}
                step={50}
                className="text-field-input tabular-nums"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
              />
            </div>

            <div className="form-field">
              <span className="field-label clamp-line">Settlement rail</span>
              <div className="segmented-group full-width" role="group" aria-label="Settlement rail">
                {(['USD', 'USDC'] as const).map((rail) => (
                  <button
                    key={rail}
                    type="button"
                    className={`segment-btn ${currency === rail ? 'is-active' : ''}`}
                    aria-pressed={currency === rail}
                    onClick={() => setCurrency(rail)}
                  >
                    <span className="clamp-line">
                      {rail === 'USD' ? 'USD Instant ACH' : 'USDC Base'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {errorText ? (
              <p className="form-error-msg wrap-safe" role="alert">
                {errorText}
              </p>
            ) : null}

            <div className="drawer-summary-box">
              <span className="drawer-summary-heading clamp-line">
                Auto-split preview on settlement
              </span>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Tax reserve ({allocation.taxPct}%)
                </span>
                <strong className="drawer-summary-val tone-violet-text tabular-nums clamp-line">
                  {formatCurrency(taxShare)}
                </strong>
              </div>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Runway vault ({allocation.runwayPct}%)
                </span>
                <strong className="drawer-summary-val tone-mint-text tabular-nums clamp-line">
                  {formatCurrency(runwayShare)}
                </strong>
              </div>
              <div className="drawer-summary-row">
                <span className="drawer-summary-label clamp-line">
                  Operating card ({allocation.operatingPct}%)
                </span>
                <strong className="drawer-summary-val tabular-nums clamp-line">
                  {formatCurrency(operatingShare)}
                </strong>
              </div>
            </div>
          </div>

          <div className="drawer-footer">
            <button
              type="button"
              className="secondary-action-btn drawer-btn"
              onClick={onClose}
            >
              <span className="clamp-line">Cancel</span>
            </button>
            <button
              type="submit"
              className="primary-cta-btn drawer-btn"
              data-sturdy-id="payout-request-submit-btn"
            >
              <MintGlyph name="send" size={15} />
              <span className="clamp-line">Send request</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
