import React, { useState } from 'react';
import {
  formatCurrency,
  RULE_PRESETS,
  type RuleAutomation,
  type SplitAllocation,
} from '../data/treasuryData';
import { MintGlyph } from './MintGlyph';

interface SplitRulesViewProps {
  allocation: SplitAllocation;
  onApplyAllocation: (next: SplitAllocation) => void;
  automations: RuleAutomation[];
  onToggleAutomation: (id: string) => void;
  onOpenRuleDrawer: () => void;
}

export const SplitRulesView: React.FC<SplitRulesViewProps> = ({
  allocation,
  onApplyAllocation,
  automations,
  onToggleAutomation,
  onOpenRuleDrawer,
}) => {
  const [simAmount, setSimAmount] = useState<number>(4800);

  const taxOut = Math.round((simAmount * allocation.taxPct) / 100);
  const runwayOut = Math.round((simAmount * allocation.runwayPct) / 100);
  const operatingOut = Math.max(0, simAmount - taxOut - runwayOut);

  return (
    <div
      className="view-stack"
      data-sturdy-id="rules-view-stack"
      data-sturdy-loc="src/components/SplitRulesView.tsx:32:5"
    >
      {/* Active Rule & Preset Selector */}
      <section
        className="bento-card rules-hero-card"
        aria-labelledby="rules-hero-heading"
        data-sturdy-id="rules-hero-card"
        data-sturdy-role="card"
        data-sturdy-loc="src/components/SplitRulesView.tsx:38:7"
      >
        <div className="bento-card-header">
          <div className="bento-head-copy">
            <h2 id="rules-hero-heading" className="bento-card-title clamp-line">
              Automated split policy
            </h2>
            <p className="bento-card-sub clamp-line">
              Every incoming USD or USDC invoice splits atomically on settlement.
            </p>
          </div>
          <button
            type="button"
            className="secondary-action-btn"
            onClick={onOpenRuleDrawer}
            data-sturdy-id="rules-fine-tune-btn"
          >
            <MintGlyph name="sliders" size={15} />
            <span className="clamp-line">Fine-tune splits</span>
          </button>
        </div>

        <div className="presets-grid" role="group" aria-label="Split allocation presets">
          {RULE_PRESETS.map((preset) => {
            const isSelected =
              preset.allocation.taxPct === allocation.taxPct &&
              preset.allocation.runwayPct === allocation.runwayPct &&
              preset.allocation.operatingPct === allocation.operatingPct;
            return (
              <button
                key={preset.id}
                type="button"
                className={`preset-card-btn ${isSelected ? 'is-active' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onApplyAllocation(preset.allocation)}
                data-sturdy-id={`preset-${preset.id}-btn`}
                data-sturdy-loc="src/components/SplitRulesView.tsx:72:15"
              >
                <div className="preset-card-top">
                  <span className="preset-card-name clamp-line">{preset.name}</span>
                  <span className="preset-card-ratio tabular-nums clamp-line">
                    {preset.allocation.taxPct}/{preset.allocation.runwayPct}/
                    {preset.allocation.operatingPct}
                  </span>
                </div>
                <span className="preset-card-sub clamp-line">{preset.subtitle}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Split Simulator */}
      <section
        className="bento-card simulator-card"
        aria-labelledby="sim-heading"
        data-sturdy-id="rules-simulator-card"
        data-sturdy-role="card"
        data-sturdy-loc="src/components/SplitRulesView.tsx:96:7"
      >
        <div className="bento-card-header">
          <div className="bento-head-copy">
            <h2 id="sim-heading" className="bento-card-title clamp-line">
              Incoming payout simulator
            </h2>
            <p className="bento-card-sub clamp-line">
              Preview exact vault routing before sending your next client invoice.
            </p>
          </div>
          <div className="segmented-group" role="group" aria-label="Sample invoice amount">
            {[2400, 4800, 9600].map((amt) => (
              <button
                key={amt}
                type="button"
                className={`segment-btn ${simAmount === amt ? 'is-active' : ''}`}
                aria-pressed={simAmount === amt}
                onClick={() => setSimAmount(amt)}
              >
                <span className="tabular-nums clamp-line">{formatCurrency(amt)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sim-bars-stack">
          <div className="sim-bar-row">
            <div className="sim-bar-meta">
              <span className="sim-bar-label clamp-line">
                Tax reserve ({allocation.taxPct}%)
              </span>
              <strong className="sim-bar-amount tabular-nums clamp-line">
                {formatCurrency(taxOut)}
              </strong>
            </div>
            <div className="sim-track" aria-hidden="true">
              <div
                className="sim-fill fill-violet"
                data-sturdy-id="rule-sim-bar-tax"
                style={{ transform: `scaleX(${Math.max(0.06, allocation.taxPct / 100)})` }}
              />
            </div>
          </div>

          <div className="sim-bar-row">
            <div className="sim-bar-meta">
              <span className="sim-bar-label clamp-line">
                Runway vault ({allocation.runwayPct}%)
              </span>
              <strong className="sim-bar-amount tabular-nums clamp-line">
                {formatCurrency(runwayOut)}
              </strong>
            </div>
            <div className="sim-track" aria-hidden="true">
              <div
                className="sim-fill fill-mint"
                data-sturdy-id="rule-sim-bar-runway"
                style={{
                  transform: `scaleX(${Math.max(0.06, allocation.runwayPct / 100)})`,
                }}
              />
            </div>
          </div>

          <div className="sim-bar-row">
            <div className="sim-bar-meta">
              <span className="sim-bar-label clamp-line">
                Operating card ({allocation.operatingPct}%)
              </span>
              <strong className="sim-bar-amount tabular-nums clamp-line">
                {formatCurrency(operatingOut)}
              </strong>
            </div>
            <div className="sim-track" aria-hidden="true">
              <div
                className="sim-fill fill-slate"
                data-sturdy-id="rule-sim-bar-operating"
                style={{
                  transform: `scaleX(${Math.max(0.06, allocation.operatingPct / 100)})`,
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Routing Automations */}
      <section
        className="bento-card automations-card"
        aria-labelledby="automations-heading"
        data-sturdy-id="rules-automations-card"
        data-sturdy-role="card"
        data-sturdy-loc="src/components/SplitRulesView.tsx:189:7"
      >
        <div className="bento-card-header">
          <h2 id="automations-heading" className="bento-card-title clamp-line">
            Settlement guardrails
          </h2>
        </div>

        <ul className="automation-list">
          {automations.map((rule) => (
            <li
              key={rule.id}
              className="automation-row"
              data-sturdy-id={rule.id}
            >
              <div className="automation-copy">
                <span className="automation-title clamp-line">{rule.title}</span>
                <span className="automation-desc wrap-safe">{rule.description}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled}
                aria-label={rule.title}
                className={`toggle-switch ${rule.enabled ? 'is-on' : ''}`}
                onClick={() => onToggleAutomation(rule.id)}
              >
                <span className="toggle-thumb" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
