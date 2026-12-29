import React from 'react';
import { formatCurrency, TAX_QUARTERS } from '../data/treasuryData';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface TaxReserveCardProps {
  taxPct: number;
  replayKey: number;
}

export const TaxReserveCard: React.FC<TaxReserveCardProps> = ({
  taxPct,
  replayKey,
}) => {
  const scaleFactor = taxPct / 30;
  const annualTotal = Math.round(
    TAX_QUARTERS.reduce((sum, q) => sum + q.amount * scaleFactor, 0)
  );
  const taxCycleKey = `${replayKey}-${taxPct}`;

  const animatedAnnual = useAnimatedNumber(annualTotal, {
    from: Math.round(annualTotal * 0.68),
    delayMs: 560,
    durationMs: 960,
    replayKey: taxCycleKey,
  });

  const q1Amt = useAnimatedNumber(Math.round(TAX_QUARTERS[0]!.amount * scaleFactor), {
    from: 0,
    delayMs: 540,
    durationMs: 620,
    replayKey: taxCycleKey,
  });
  const q2Amt = useAnimatedNumber(Math.round(TAX_QUARTERS[1]!.amount * scaleFactor), {
    from: 0,
    delayMs: 670,
    durationMs: 620,
    replayKey: taxCycleKey,
  });
  const q3Amt = useAnimatedNumber(Math.round(TAX_QUARTERS[2]!.amount * scaleFactor), {
    from: 0,
    delayMs: 800,
    durationMs: 620,
    replayKey: taxCycleKey,
  });
  const q4Amt = useAnimatedNumber(Math.round(TAX_QUARTERS[3]!.amount * scaleFactor), {
    from: 0,
    delayMs: 930,
    durationMs: 680,
    replayKey: taxCycleKey,
  });
  const animatedQuarterAmounts = [q1Amt, q2Amt, q3Amt, q4Amt];

  return (
    <section
      className="bento-card analytics-card"
      aria-labelledby="tax-reserve-heading"
      data-sturdy-id="tax-reserve-card"
      data-sturdy-role="card"
      data-sturdy-loc="src/components/TaxReserveCard.tsx:54:5"
    >
      <div className="analytics-card-head">
        <div className="analytics-head-left">
          <h2 id="tax-reserve-heading" className="analytics-kicker clamp-line">
            Tax reserve 2026
          </h2>
          <strong className="analytics-hero-val tabular-nums clamp-line">
            {formatCurrency(animatedAnnual)}
          </strong>
        </div>
        <div className="analytics-head-right">
          <span className="delta-pill-violet tabular-nums clamp-line">
            19 days left
          </span>
          <span className="analytics-sub-meta clamp-line">
            set aside ({taxPct}% rule)
          </span>
        </div>
      </div>

      <ul key={`tax-list-${taxCycleKey}`} className="tax-quarters-list">
        {TAX_QUARTERS.map((q, idx) => {
          const ratio = Math.min(1, Math.max(0.12, q.progress * scaleFactor));
          return (
            <li
              key={q.quarter}
              className="tax-quarter-item"
              data-sturdy-id={`tax-${q.quarter.toLowerCase()}`}
              data-sturdy-loc="src/components/TaxReserveCard.tsx:84:13"
            >
              <div className="tax-quarter-top">
                <span className="tax-quarter-label-group">
                  <strong className="tax-quarter-code clamp-line">{q.quarter}</strong>
                  <span className="tax-quarter-due clamp-line">{q.dueLabel}</span>
                </span>
                <span className="tax-quarter-amt tabular-nums clamp-line">
                  {formatCurrency(animatedQuarterAmounts[idx] ?? q.amount)}
                </span>
              </div>
              <div className="tax-bar-track" aria-hidden="true">
                <div
                  className={`tax-bar-fill tax-bar-sweep ${q.status === 'due' ? 'is-active-due' : ''}`}
                  style={
                    {
                      '--tax-ratio': String(ratio),
                      animationDelay: `${520 + idx * 130}ms`,
                    } as React.CSSProperties
                  }
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
