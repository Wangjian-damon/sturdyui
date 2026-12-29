import React from 'react';
import {
  formatCurrency,
  TIMELINE_DAYS,
  TIMELINE_ITEMS,
} from '../data/treasuryData';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface CashflowTimelineCardProps {
  taxPct: number;
  replayKey: number;
}

export const CashflowTimelineCard: React.FC<CashflowTimelineCardProps> = ({
  taxPct,
  replayKey,
}) => {
  const totalCols = TIMELINE_DAYS.length;
  const todayIdx = TIMELINE_DAYS.findIndex((d) => d.isToday);
  const todayLeftPct = ((todayIdx + 0.5) / totalCols) * 100;
  const incomingTotal = 8400;
  const netAfterTax = Math.round(incomingTotal * (1 - taxPct / 100));
  const timelineCycleKey = `${replayKey}-${taxPct}`;

  const animatedIncoming = useAnimatedNumber(incomingTotal, {
    from: Math.round(incomingTotal * 0.6),
    delayMs: 880,
    durationMs: 820,
    replayKey: timelineCycleKey,
  });
  const animatedNetAfterTax = useAnimatedNumber(netAfterTax, {
    from: Math.round(netAfterTax * 0.6),
    delayMs: 960,
    durationMs: 820,
    replayKey: timelineCycleKey,
  });

  const lanes: Array<0 | 1 | 2 | 3> = [0, 1, 2, 3];

  return (
    <section
      className="bento-card timeline-card"
      aria-labelledby="timeline-heading"
      data-sturdy-id="cashflow-timeline-card"
      data-sturdy-role="card"
      data-sturdy-loc="src/components/CashflowTimelineCard.tsx:41:5"
    >
      <div className="bento-card-header">
        <h2 id="timeline-heading" className="bento-card-title clamp-line">
          Cash-flow schedule
        </h2>

        <div className="timeline-legend" aria-label="Schedule status legend">
          <span className="legend-item">
            <span className="dot dot-mint" aria-hidden="true" />
            <span className="clamp-line">Split</span>
          </span>
          <span className="legend-item">
            <span className="dot dot-mint-outline" aria-hidden="true" />
            <span className="clamp-line">In transit</span>
          </span>
          <span className="legend-item">
            <span className="dot dot-slate" aria-hidden="true" />
            <span className="clamp-line">Scheduled</span>
          </span>
          <span className="legend-item">
            <span className="dot dot-violet" aria-hidden="true" />
            <span className="clamp-line">Tax due</span>
          </span>
        </div>
      </div>

      {/* Horizontal scroll wrapper guarantees zero document bleed at 320pt narrow viewports */}
      <div
        className="timeline-scroll-viewport"
        tabIndex={0}
        aria-label="Scrollable December to January cash-flow timeline"
        data-sturdy-id="timeline-scroll-viewport"
        data-sturdy-loc="src/components/CashflowTimelineCard.tsx:74:7"
      >
        <div key={`timeline-${timelineCycleKey}`} className="timeline-canvas">
          <div className="timeline-days-row" aria-hidden="true">
            {TIMELINE_DAYS.map((day, idx) => (
              <span
                key={`${day.label}-${idx}`}
                className={`timeline-day-tick tabular-nums clamp-line ${
                  day.isToday ? 'is-today' : ''
                } ${day.isMonthMark ? 'is-month' : ''}`}
              >
                {day.label}
              </span>
            ))}
          </div>

          <div className="timeline-lanes">
            <span
              className="timeline-today-guide"
              style={{ left: `${todayLeftPct.toFixed(2)}%` }}
              aria-hidden="true"
            />
            {lanes.map((laneIdx) => (
              <div key={laneIdx} className="timeline-lane">
                {TIMELINE_ITEMS.filter((item) => item.lane === laneIdx).map(
                  (item) => {
                    const leftPct = (item.startIndex / totalCols) * 100;
                    const widthPct = (item.spanCols / totalCols) * 100;
                    const cascadeDelayMs =
                      720 + item.startIndex * 34 + laneIdx * 55;
                    return (
                      <div
                        key={item.id}
                        className={`timeline-bar timeline-bar-glide kind-${item.kind}`}
                        style={{
                          left: `${leftPct.toFixed(2)}%`,
                          width: `${widthPct.toFixed(2)}%`,
                          animationDelay: `${cascadeDelayMs}ms`,
                        }}
                        data-sturdy-id={item.id}
                      >
                        <span className="timeline-bar-client clamp-line">
                          {item.client}
                        </span>
                        <span className="timeline-bar-amt tabular-nums clamp-line">
                          {item.amountLabel}
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="timeline-footer">
        <span className="timeline-foot-pair">
          <span className="analytics-foot-muted clamp-line">Incoming by Jan 14</span>
          <strong className="analytics-foot-strong tabular-nums clamp-line">
            {animatedIncoming.toLocaleString('en-US')} USD
          </strong>
        </span>
        <span className="timeline-foot-pair">
          <span className="analytics-foot-muted clamp-line">
            Yours after {taxPct}% tax
          </span>
          <strong className="analytics-foot-strong tabular-nums clamp-line">
            {formatCurrency(animatedNetAfterTax)}
          </strong>
        </span>
      </div>
    </section>
  );
};
