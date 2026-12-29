import React, { useState } from 'react';
import {
  formatCurrency,
  type FlowPeriodData,
  type SplitAllocation,
  type TimeframeId,
} from '../data/treasuryData';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { MintGlyph } from './MintGlyph';

interface MoneyFlowCardProps {
  timeframe: TimeframeId;
  onChangeTimeframe: (tf: TimeframeId) => void;
  period: FlowPeriodData;
  allocation: SplitAllocation;
  vaultTotals: {
    tax: number;
    runway: number;
    operating: number;
    settlement: number;
  };
  replayKey: number;
  onReplayFlow: () => void;
  onOpenEditRule: () => void;
}

type FocusRoute =
  | { kind: 'stream'; idx: number }
  | { kind: 'dest'; tone: 'violet' | 'mint' | 'slate' }
  | null;

interface FlowRibbonSpec {
  id: string;
  d: string;
  tone: 'violet' | 'mint' | 'slate';
  side: 'in' | 'out';
  streamIdx?: number;
  isPulseCarrier?: boolean;
  delayClass: string;
}

// 18-strand optical-fiber cubic Bezier bundle (12 inbound + 6 outbound)
const FLOW_RIBBONS: readonly FlowRibbonSpec[] = [
  // Stream 0 (Helios Cloud -> Tax / Runway / Operating)
  { id: 'in-0-v1', d: 'M 0 28 C 76 28, 92 86, 134 98', tone: 'violet', side: 'in', streamIdx: 0, isPulseCarrier: true, delayClass: 'pulse-delay-0' },
  { id: 'in-0-v2', d: 'M 0 38 C 74 38, 94 90, 134 101', tone: 'violet', side: 'in', streamIdx: 0, delayClass: 'pulse-delay-0' },
  { id: 'in-0-m1', d: 'M 0 49 C 72 49, 95 96, 134 105', tone: 'mint', side: 'in', streamIdx: 0, isPulseCarrier: true, delayClass: 'pulse-delay-1' },
  { id: 'in-0-m2', d: 'M 0 59 C 70 59, 96 101, 134 108', tone: 'mint', side: 'in', streamIdx: 0, delayClass: 'pulse-delay-1' },
  { id: 'in-0-s1', d: 'M 0 70 C 68 70, 96 106, 134 111', tone: 'slate', side: 'in', streamIdx: 0, isPulseCarrier: true, delayClass: 'pulse-delay-2' },
  { id: 'in-0-s2', d: 'M 0 80 C 68 80, 96 110, 134 114', tone: 'slate', side: 'in', streamIdx: 0, delayClass: 'pulse-delay-2' },
  // Stream 1 (Kestrel Labs)
  { id: 'in-1-v1', d: 'M 0 120 C 66 120, 92 114, 134 116', tone: 'violet', side: 'in', streamIdx: 1, delayClass: 'pulse-delay-1' },
  { id: 'in-1-m1', d: 'M 0 130 C 64 130, 92 117, 134 119', tone: 'mint', side: 'in', streamIdx: 1, isPulseCarrier: true, delayClass: 'pulse-delay-1' },
  { id: 'in-1-s1', d: 'M 0 140 C 64 140, 94 120, 134 122', tone: 'slate', side: 'in', streamIdx: 1, delayClass: 'pulse-delay-2' },
  // Stream 2 (Vesper Audio)
  { id: 'in-2-v1', d: 'M 0 174 C 70 174, 96 125, 134 124', tone: 'violet', side: 'in', streamIdx: 2, delayClass: 'pulse-delay-2' },
  { id: 'in-2-m1', d: 'M 0 184 C 72 184, 98 128, 134 127', tone: 'mint', side: 'in', streamIdx: 2, isPulseCarrier: true, delayClass: 'pulse-delay-2' },
  { id: 'in-2-s1', d: 'M 0 194 C 74 194, 100 132, 134 130', tone: 'slate', side: 'in', streamIdx: 2, isPulseCarrier: true, delayClass: 'pulse-delay-0' },
  // Outbound bundles -> Tax / Runway / Operating vaults
  { id: 'out-v1', d: 'M 226 98 C 268 88, 290 32, 360 32', tone: 'violet', side: 'out', isPulseCarrier: true, delayClass: 'pulse-delay-out-0' },
  { id: 'out-v2', d: 'M 226 103 C 270 94, 292 44, 360 44', tone: 'violet', side: 'out', delayClass: 'pulse-delay-out-0' },
  { id: 'out-m1', d: 'M 226 108 C 272 106, 292 104, 360 104', tone: 'mint', side: 'out', isPulseCarrier: true, delayClass: 'pulse-delay-out-1' },
  { id: 'out-m2', d: 'M 226 113 C 272 114, 292 116, 360 116', tone: 'mint', side: 'out', delayClass: 'pulse-delay-out-1' },
  { id: 'out-s1', d: 'M 226 118 C 270 128, 290 174, 360 174', tone: 'slate', side: 'out', isPulseCarrier: true, delayClass: 'pulse-delay-out-2' },
  { id: 'out-s2', d: 'M 226 123 C 268 134, 290 186, 360 186', tone: 'slate', side: 'out', delayClass: 'pulse-delay-out-2' },
];

export const MoneyFlowCard: React.FC<MoneyFlowCardProps> = ({
  timeframe,
  onChangeTimeframe,
  period,
  allocation,
  vaultTotals,
  replayKey,
  onReplayFlow,
  onOpenEditRule,
}) => {
  const [focusRoute, setFocusRoute] = useState<FocusRoute>(null);

  const taxShare = Math.round((period.totalAmount * allocation.taxPct) / 100);
  const runwayShare = Math.round((period.totalAmount * allocation.runwayPct) / 100);
  const operatingShare = Math.max(0, period.totalAmount - taxShare - runwayShare);

  const primaryStream = period.streams[0];
  const primaryTax = primaryStream
    ? Math.round((primaryStream.amount * allocation.taxPct) / 100)
    : 0;
  const primaryRunway = primaryStream
    ? Math.round((primaryStream.amount * allocation.runwayPct) / 100)
    : 0;
  const primaryOperating = primaryStream
    ? Math.max(0, primaryStream.amount - primaryTax - primaryRunway)
    : 0;

  const flowCycleKey = `${replayKey}-${timeframe}-${allocation.taxPct}-${allocation.runwayPct}`;

  // Choreographed count-ups: Stage 1 donut (120ms..920ms) -> Stage 2 destination vaults (700ms..1650ms)
  const animatedTotal = useAnimatedNumber(period.totalAmount, {
    from: 0,
    delayMs: 120,
    durationMs: 820,
    replayKey: flowCycleKey,
  });
  const animatedTaxShare = useAnimatedNumber(taxShare, {
    from: 0,
    delayMs: 680,
    durationMs: 720,
    replayKey: flowCycleKey,
  });
  const animatedRunwayShare = useAnimatedNumber(runwayShare, {
    from: 0,
    delayMs: 820,
    durationMs: 720,
    replayKey: flowCycleKey,
  });
  const animatedOperatingShare = useAnimatedNumber(operatingShare, {
    from: 0,
    delayMs: 960,
    durationMs: 740,
    replayKey: flowCycleKey,
  });

  const animatedTaxVault = useAnimatedNumber(vaultTotals.tax, {
    from: Math.max(0, vaultTotals.tax - taxShare),
    delayMs: 680,
    durationMs: 780,
    replayKey: flowCycleKey,
  });
  const animatedRunwayVault = useAnimatedNumber(vaultTotals.runway, {
    from: Math.max(0, vaultTotals.runway - runwayShare),
    delayMs: 820,
    durationMs: 780,
    replayKey: flowCycleKey,
  });
  const animatedOperatingVault = useAnimatedNumber(vaultTotals.operating, {
    from: Math.max(0, vaultTotals.operating - operatingShare),
    delayMs: 960,
    durationMs: 780,
    replayKey: flowCycleKey,
  });

  // Donut normalized pathLength=100 for exact progressive arc draw
  const radius = 64;
  const gapPct = 1.4;
  const taxArcLen = Math.max(0, allocation.taxPct - gapPct);
  const runwayArcLen = Math.max(0, allocation.runwayPct - gapPct);
  const operatingArcLen = Math.max(0, allocation.operatingPct - gapPct);

  const destinations = [
    {
      id: 'dest-tax',
      label: 'Tax reserve',
      pct: allocation.taxPct,
      amount: animatedTaxShare,
      vaultTotal: animatedTaxVault,
      tone: 'violet' as const,
      ratio: Math.min(0.96, Math.max(0.12, allocation.taxPct / 100 + 0.36)),
      staggerClass: 'dest-stagger-0',
    },
    {
      id: 'dest-runway',
      label: 'Runway',
      pct: allocation.runwayPct,
      amount: animatedRunwayShare,
      vaultTotal: animatedRunwayVault,
      tone: 'mint' as const,
      ratio: Math.min(0.96, Math.max(0.12, allocation.runwayPct / 100 + 0.34)),
      staggerClass: 'dest-stagger-1',
    },
    {
      id: 'dest-operating',
      label: 'Operating',
      pct: allocation.operatingPct,
      amount: animatedOperatingShare,
      vaultTotal: animatedOperatingVault,
      tone: 'slate' as const,
      ratio: Math.min(0.96, Math.max(0.12, allocation.operatingPct / 100 + 0.14)),
      staggerClass: 'dest-stagger-2',
    },
  ];

  const isRibbonHighlighted = (ribbon: FlowRibbonSpec): boolean => {
    if (!focusRoute) return false;
    if (focusRoute.kind === 'stream') {
      return ribbon.side === 'out' || ribbon.streamIdx === focusRoute.idx;
    }
    return ribbon.tone === focusRoute.tone;
  };

  const isRibbonDimmed = (ribbon: FlowRibbonSpec): boolean =>
    focusRoute !== null && !isRibbonHighlighted(ribbon);

  const toggleStreamFocus = (idx: number) => {
    setFocusRoute((prev) =>
      prev?.kind === 'stream' && prev.idx === idx ? null : { kind: 'stream', idx }
    );
  };

  const toggleDestFocus = (tone: 'violet' | 'mint' | 'slate') => {
    setFocusRoute((prev) =>
      prev?.kind === 'dest' && prev.tone === tone ? null : { kind: 'dest', tone }
    );
  };

  return (
    <section
      className="bento-card money-flow-card"
      aria-labelledby="money-flow-heading"
      data-sturdy-id="money-flow-card"
      data-sturdy-role="card"
      data-sturdy-loc="src/components/MoneyFlowCard.tsx:206:5"
    >
      <div className="bento-card-header">
        <h2 id="money-flow-heading" className="bento-card-title clamp-line">
          Money flow
        </h2>

        <div className="money-flow-controls">
          <div
            className="segmented-group"
            role="group"
            aria-label="Money flow timeframe"
            data-sturdy-id="timeframe-switcher"
            data-sturdy-loc="src/components/MoneyFlowCard.tsx:219:11"
          >
            {(['month', 'quarter', 'year'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                className={`segment-btn ${timeframe === tf ? 'is-active' : ''}`}
                aria-pressed={timeframe === tf}
                onClick={() => onChangeTimeframe(tf)}
                data-sturdy-id={`tf-${tf}`}
                data-sturdy-loc="src/components/MoneyFlowCard.tsx:227:15"
              >
                <span className="clamp-line">
                  {tf === 'month' ? 'Month' : tf === 'quarter' ? 'Quarter' : 'Year'}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="secondary-action-btn"
            onClick={onReplayFlow}
            aria-label="Replay split flow animation"
            data-sturdy-id="replay-flow-btn"
            data-sturdy-loc="src/components/MoneyFlowCard.tsx:243:11"
          >
            <MintGlyph name="replay" size={15} />
            <span className="clamp-line">Replay</span>
          </button>

          <button
            type="button"
            className="secondary-action-btn"
            onClick={onOpenEditRule}
            data-sturdy-id="edit-rule-btn"
            data-sturdy-loc="src/components/MoneyFlowCard.tsx:255:11"
          >
            <MintGlyph name="rules" size={15} />
            <span className="clamp-line">Edit rule</span>
          </button>
        </div>
      </div>

      <div className="flow-stage">
        {/* Left: Incoming client payout streams (click to focus route) */}
        <div
          className="flow-sources-col"
          data-sturdy-id="flow-sources-col"
          data-sturdy-loc="src/components/MoneyFlowCard.tsx:270:9"
        >
          {period.streams.map((stream, index) => {
            const isSelected =
              focusRoute?.kind === 'stream' && focusRoute.idx === index;
            return (
              <button
                key={stream.id}
                type="button"
                className={`flow-source-tile ${index === 0 ? 'is-expanded' : ''} ${isSelected ? 'is-focused-route' : ''}`}
                aria-pressed={isSelected}
                onClick={() => toggleStreamFocus(index)}
                data-sturdy-id={stream.id}
                data-sturdy-loc="src/components/MoneyFlowCard.tsx:279:15"
              >
                <div className="flow-source-head">
                  <div className="flow-source-title-wrap">
                    <span className="flow-source-name clamp-line">{stream.client}</span>
                    <span className="flow-source-meta clamp-line">
                      {stream.invoiceCode} · {stream.city}
                    </span>
                  </div>
                  {!stream.showBreakdown ? (
                    <span className="flow-source-figure tabular-nums clamp-line">
                      {stream.currency === 'USDC'
                        ? `${stream.amount.toLocaleString('en-US')} USDC`
                        : formatCurrency(stream.amount)}
                    </span>
                  ) : null}
                </div>

                {stream.showBreakdown ? (
                  <div className="flow-breakdown-list">
                    <div className="flow-breakdown-row">
                      <span className="flow-breakdown-label">
                        <span className="dot dot-violet" aria-hidden="true" />
                        <span className="clamp-line">Tax reserve</span>
                      </span>
                      <span className="flow-breakdown-val tabular-nums clamp-line">
                        {formatCurrency(primaryTax)}
                      </span>
                    </div>
                    <div className="flow-breakdown-row">
                      <span className="flow-breakdown-label">
                        <span className="dot dot-mint" aria-hidden="true" />
                        <span className="clamp-line">Runway</span>
                      </span>
                      <span className="flow-breakdown-val tabular-nums clamp-line">
                        {formatCurrency(primaryRunway)}
                      </span>
                    </div>
                    <div className="flow-breakdown-row">
                      <span className="flow-breakdown-label">
                        <span className="dot dot-slate" aria-hidden="true" />
                        <span className="clamp-line">Operating</span>
                      </span>
                      <span className="flow-breakdown-val tabular-nums clamp-line">
                        {formatCurrency(primaryOperating)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Center: Silky 18-Strand Optical-Fiber SVG Ribbons + Progressive Split Donut */}
        <div
          className="flow-hub-col"
          data-sturdy-id="flow-hub-col"
          data-sturdy-loc="src/components/MoneyFlowCard.tsx:341:9"
        >
          <svg
            key={flowCycleKey}
            className="flow-ribbons-svg"
            viewBox="0 0 360 220"
            preserveAspectRatio="none"
            aria-hidden="true"
            data-sturdy-id="flow-ribbons-svg"
          >
            {/* Base optical-fiber strands with progressive Stage-1 / Stage-2 draw-in */}
            {FLOW_RIBBONS.map((ribbon) => {
              const highlighted = isRibbonHighlighted(ribbon);
              const dimmed = isRibbonDimmed(ribbon);
              const baseToneClass =
                ribbon.side === 'out'
                  ? `ribbon-${ribbon.tone}-bright ribbon-draw-out`
                  : `ribbon-${ribbon.tone} ribbon-draw-in`;
              return (
                <path
                  key={`${ribbon.id}-base`}
                  d={ribbon.d}
                  pathLength={100}
                  className={`ribbon-line ${baseToneClass} ${highlighted ? 'is-highlighted' : ''} ${dimmed ? 'is-dimmed' : ''}`}
                />
              );
            })}

            {/* Continuous luminous comet pulses flowing left -> donut -> vaults */}
            {FLOW_RIBBONS.filter((r) => r.isPulseCarrier).map((ribbon) => {
              const highlighted = isRibbonHighlighted(ribbon);
              const dimmed = isRibbonDimmed(ribbon);
              return (
                <path
                  key={`${ribbon.id}-pulse`}
                  d={ribbon.d}
                  pathLength={100}
                  className={`ribbon-pulse ribbon-pulse-${ribbon.tone} ${ribbon.delayClass} ${highlighted ? 'is-highlighted' : ''} ${dimmed ? 'is-dimmed' : ''}`}
                />
              );
            })}
          </svg>

          <div className="flow-center-slot">
            <div
              className="flow-donut-wrap"
              data-sturdy-id="flow-donut-hub"
              data-sturdy-loc="src/components/MoneyFlowCard.tsx:388:13"
            >
              <svg
                key={`donut-${flowCycleKey}`}
                className="flow-donut-svg"
                viewBox="0 0 160 160"
                role="img"
                aria-label={`Total split ${formatCurrency(period.totalAmount)} across Tax ${allocation.taxPct}%, Runway ${allocation.runwayPct}%, Operating ${allocation.operatingPct}%`}
              >
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  className="donut-track"
                  strokeWidth="7"
                  fill="none"
                />
                {/* Tax violet arc */}
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  pathLength={100}
                  className={`donut-arc donut-arc-violet donut-draw-0 ${focusRoute?.kind === 'dest' && focusRoute.tone !== 'violet' ? 'is-dimmed' : ''}`}
                  strokeWidth="7"
                  fill="none"
                  strokeDasharray={`${taxArcLen} 100`}
                  strokeDashoffset={0}
                  transform="rotate(-90 80 80)"
                />
                {/* Runway mint arc */}
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  pathLength={100}
                  className={`donut-arc donut-arc-mint donut-draw-1 ${focusRoute?.kind === 'dest' && focusRoute.tone !== 'mint' ? 'is-dimmed' : ''}`}
                  strokeWidth="7"
                  fill="none"
                  strokeDasharray={`${runwayArcLen} 100`}
                  strokeDashoffset={-allocation.taxPct}
                  transform="rotate(-90 80 80)"
                />
                {/* Operating crisp white arc */}
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  pathLength={100}
                  className={`donut-arc donut-arc-slate donut-draw-2 ${focusRoute?.kind === 'dest' && focusRoute.tone !== 'slate' ? 'is-dimmed' : ''}`}
                  strokeWidth="7"
                  fill="none"
                  strokeDasharray={`${operatingArcLen} 100`}
                  strokeDashoffset={-(allocation.taxPct + allocation.runwayPct)}
                  transform="rotate(-90 80 80)"
                />
              </svg>

              <div className="flow-donut-center">
                <strong className="flow-donut-amount tabular-nums clamp-line">
                  {formatCurrency(animatedTotal)}
                </strong>
                <span className="flow-donut-meta clamp-line">
                  {period.settlementTime} · {period.feeLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flow-center-slot">
            <div
              className="flow-next-pill"
              data-sturdy-id="flow-next-pill"
              data-sturdy-loc="src/components/MoneyFlowCard.tsx:461:13"
            >
              <span className="flow-next-muted clamp-line">Next:</span>
              <span className="flow-next-client clamp-line">
                {period.nextUpcomingClient}
              </span>
              <span className="flow-next-amt tabular-nums clamp-line">
                {period.nextUpcomingAmount}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Destination Vault Cards with animated scaleX fills & glowing slider thumbs */}
        <div
          key={`dests-${flowCycleKey}`}
          className="flow-dest-col"
          data-sturdy-id="flow-dest-col"
          data-sturdy-loc="src/components/MoneyFlowCard.tsx:478:9"
        >
          {destinations.map((dest) => {
            const isSelected =
              focusRoute?.kind === 'dest' && focusRoute.tone === dest.tone;
            return (
              <button
                key={dest.id}
                type="button"
                className={`flow-dest-card dest-tone-${dest.tone} ${dest.staggerClass} ${isSelected ? 'is-focused-route' : ''}`}
                aria-pressed={isSelected}
                onClick={() => toggleDestFocus(dest.tone)}
                data-sturdy-id={dest.id}
                data-sturdy-loc="src/components/MoneyFlowCard.tsx:488:15"
              >
                <div className="flow-dest-top">
                  <span className="flow-dest-label clamp-line">{dest.label}</span>
                  <span className="flow-dest-pct tabular-nums clamp-line">
                    {dest.pct}%
                  </span>
                </div>
                <div className="flow-dest-values">
                  <strong className="flow-dest-amount tabular-nums clamp-line">
                    {formatCurrency(dest.amount)}
                  </strong>
                  <span className="flow-dest-total tabular-nums clamp-line">
                    {formatCurrency(dest.vaultTotal)}
                  </span>
                </div>
                <div
                  className="dest-bar-track"
                  style={
                    {
                      '--bar-ratio': String(dest.ratio),
                    } as React.CSSProperties
                  }
                  aria-hidden="true"
                >
                  <div
                    className={`dest-bar-fill dest-fill-${dest.tone} ${dest.staggerClass}`}
                  />
                  <div className={`dest-thumb-carrier ${dest.staggerClass}`}>
                    <span className="dest-thumb-dot" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
