import React, { useEffect, useRef, useState } from 'react';
import {
  formatCurrency,
  RULE_PRESETS,
  type SplitAllocation,
} from '../data/treasuryData';
import { MintGlyph } from './MintGlyph';

interface SplitRuleDrawerProps {
  open: boolean;
  allocation: SplitAllocation;
  onClose: () => void;
  onSave: (next: SplitAllocation) => void;
}

export const SplitRuleDrawer: React.FC<SplitRuleDrawerProps> = ({
  open,
  allocation,
  onClose,
  onSave,
}) => {
  const [taxPct, setTaxPct] = useState(allocation.taxPct);
  const [runwayPct, setRunwayPct] = useState(allocation.runwayPct);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setTaxPct(allocation.taxPct);
    setRunwayPct(allocation.runwayPct);
  }, [allocation, open]);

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

  const operatingPct = Math.max(10, 100 - taxPct - runwayPct);

  const handleTaxChange = (nextTax: number) => {
    const clamped = Math.min(55, Math.max(15, nextTax));
    const maxRunway = 90 - clamped;
    setTaxPct(clamped);
    if (runwayPct > maxRunway) setRunwayPct(maxRunway);
  };

  const handleRunwayChange = (nextRunway: number) => {
    const maxRunway = 90 - taxPct;
    setRunwayPct(Math.min(maxRunway, Math.max(5, nextRunway)));
  };

  const handleApply = () => {
    onSave({ taxPct, runwayPct, operatingPct });
    onClose();
  };

  const samplePayout = 5400;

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
        aria-labelledby="split-rule-drawer-title"
        data-sturdy-id="split-rule-drawer"
        data-sturdy-loc="src/components/SplitRuleDrawer.tsx:78:7"
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <h2 id="split-rule-drawer-title" className="drawer-title clamp-line">
              Edit split rule
            </h2>
            <span className="drawer-subtitle clamp-line">
              Auto-routes every settled client payout across 3 vaults.
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="icon-circle-btn"
            aria-label="Close split rule editor"
            onClick={onClose}
            data-sturdy-id="split-rule-close-btn"
            data-sturdy-loc="src/components/SplitRuleDrawer.tsx:95:11"
          >
            <MintGlyph name="close" size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-preset-strip">
            {RULE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`drawer-chip-btn ${
                  taxPct === p.allocation.taxPct &&
                  runwayPct === p.allocation.runwayPct
                    ? 'is-active'
                    : ''
                }`}
                onClick={() => {
                  setTaxPct(p.allocation.taxPct);
                  setRunwayPct(p.allocation.runwayPct);
                }}
              >
                <span className="clamp-line">{p.name}</span>
              </button>
            ))}
          </div>

          <div className="slider-field">
            <div className="slider-field-head">
              <label htmlFor="tax-slider" className="field-label clamp-line">
                Tax reserve vault
              </label>
              <strong className="slider-readout tone-violet-text tabular-nums clamp-line">
                {taxPct}% · {formatCurrency((samplePayout * taxPct) / 100)}
              </strong>
            </div>
            <input
              id="tax-slider"
              type="range"
              min={15}
              max={55}
              step={5}
              value={taxPct}
              onChange={(e) => handleTaxChange(Number(e.target.value))}
              className="drawer-range-input"
            />
          </div>

          <div className="slider-field">
            <div className="slider-field-head">
              <label htmlFor="runway-slider" className="field-label clamp-line">
                Runway savings vault
              </label>
              <strong className="slider-readout tone-mint-text tabular-nums clamp-line">
                {runwayPct}% · {formatCurrency((samplePayout * runwayPct) / 100)}
              </strong>
            </div>
            <input
              id="runway-slider"
              type="range"
              min={5}
              max={45}
              step={5}
              value={runwayPct}
              onChange={(e) => handleRunwayChange(Number(e.target.value))}
              className="drawer-range-input"
            />
          </div>

          <div className="drawer-summary-box">
            <div className="drawer-summary-row">
              <span className="drawer-summary-label clamp-line">
                Operating card remainder
              </span>
              <strong className="drawer-summary-val tabular-nums clamp-line">
                {operatingPct}% · {formatCurrency((samplePayout * operatingPct) / 100)}
              </strong>
            </div>
            <div className="drawer-summary-row">
              <span className="drawer-summary-label clamp-line">Total allocation</span>
              <strong className="drawer-summary-val tone-mint-text tabular-nums clamp-line">
                100% balanced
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
            type="button"
            className="primary-cta-btn drawer-btn"
            onClick={handleApply}
            data-sturdy-id="split-rule-save-btn"
          >
            <MintGlyph name="check" size={16} />
            <span className="clamp-line">Apply rule</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
