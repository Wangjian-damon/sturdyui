import React, { useState } from 'react';
import { formatCurrency, REVENUE_SERIES } from '../data/treasuryData';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface RevenueSplineCardProps {
  replayKey: number;
}

export const RevenueSplineCard: React.FC<RevenueSplineCardProps> = ({
  replayKey,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(4); // Nov Peak $6,480

  const totalRevenue = REVENUE_SERIES.reduce((s, p) => s + p.current, 0);
  const priorRevenue = REVENUE_SERIES.reduce((s, p) => s + p.prior, 0);
  const growthPct = Math.round(((totalRevenue - priorRevenue) / priorRevenue) * 100);

  const animatedRevenue = useAnimatedNumber(totalRevenue, {
    from: Math.round(totalRevenue * 0.8),
    delayMs: 120,
    durationMs: 960,
    replayKey,
  });

  const width = 290;
  const height = 104;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 12;
  const padBottom = 10;
  const minVal = 2000;
  const maxVal = 7000;

  const getX = (idx: number) =>
    padLeft + (idx / (REVENUE_SERIES.length - 1)) * (width - padLeft - padRight);
  const getY = (val: number) =>
    height - padBottom - ((val - minVal) / (maxVal - minVal)) * (height - padTop - padBottom);

  const currentLine = REVENUE_SERIES.map(
    (p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.current).toFixed(1)}`
  ).join(' ');
  const priorLine = REVENUE_SERIES.map(
    (p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.prior).toFixed(1)}`
  ).join(' ');
  const areaPath = `${currentLine} L ${getX(REVENUE_SERIES.length - 1).toFixed(1)} ${(height - padBottom).toFixed(1)} L ${getX(0).toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

  const activePoint = REVENUE_SERIES[selectedIdx] ?? REVENUE_SERIES[4]!;

  return (
    <section
      className="bento-card analytics-card"
      aria-labelledby="revenue-heading"
      data-sturdy-id="revenue-card"
      data-sturdy-role="card"
      data-sturdy-loc="src/components/RevenueSplineCard.tsx:50:5"
    >
      <div className="analytics-card-head">
        <div className="analytics-head-left">
          <h2 id="revenue-heading" className="analytics-kicker clamp-line">
            Revenue
          </h2>
          <strong className="analytics-hero-val tabular-nums clamp-line">
            {formatCurrency(animatedRevenue)}
          </strong>
        </div>
        <div className="analytics-head-right">
          <span className="delta-pill-mint tabular-nums clamp-line">
            +{growthPct}%
          </span>
          <span className="analytics-sub-meta clamp-line">
            vs {formatCurrency(priorRevenue)} Jan–Jun
          </span>
        </div>
      </div>

      <div className="revenue-chart-wrap">
        <div className="revenue-callout-row">
          <span
            key={`rev-badge-${replayKey}`}
            className="revenue-callout-badge revenue-badge-reveal tabular-nums clamp-line"
          >
            {activePoint.month} · {formatCurrency(activePoint.current)}
          </span>
          <span className="revenue-prior-note tabular-nums clamp-line">
            Prior {formatCurrency(activePoint.prior)}
          </span>
        </div>

        {/* HTML Y-axis column + pure-vector SVG plot with progressive stroke draw */}
        <div className="revenue-plot-grid">
          <div className="revenue-y-axis" aria-hidden="true">
            <span className="chart-tick-label mono clamp-line">6k</span>
            <span className="chart-tick-label mono clamp-line">4k</span>
            <span className="chart-tick-label mono clamp-line">2k</span>
          </div>

          <svg
            key={`rev-svg-${replayKey}`}
            className="revenue-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Six-month studio revenue totaling ${formatCurrency(totalRevenue)} with peak ${formatCurrency(6480)} in November`}
          >
            <defs>
              <linearGradient id="mintAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-brand-primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--color-brand-primary)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[2000, 4000, 6000].map((tick) => {
              const y = getY(tick);
              return (
                <line
                  key={tick}
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="chart-grid-line"
                />
              );
            })}

            <path d={areaPath} fill="url(#mintAreaGrad)" className="chart-area-reveal" />
            <path d={priorLine} fill="none" className="chart-prior-line" />
            <path
              d={currentLine}
              fill="none"
              pathLength={100}
              className="chart-current-line chart-line-draw"
            />

            {REVENUE_SERIES.map((pt, idx) => {
              const cx = getX(idx);
              const cy = getY(pt.current);
              const isSelected = idx === selectedIdx;
              return (
                <g
                  key={pt.month}
                  className="chart-dot-group"
                  style={
                    {
                      animationDelay: `${160 + idx * 110}ms`,
                    } as React.CSSProperties
                  }
                >
                  {isSelected ? (
                    <circle cx={cx} cy={cy} r="7" className="chart-point-halo" />
                  ) : null}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 4 : 2.8}
                    className={isSelected ? 'chart-point-active' : 'chart-point'}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div
          className="revenue-month-bar"
          role="group"
          aria-label="Inspect monthly revenue point"
        >
          {REVENUE_SERIES.map((pt, idx) => (
            <button
              key={pt.month}
              type="button"
              className={`month-chip-btn ${idx === selectedIdx ? 'is-active' : ''}`}
              aria-pressed={idx === selectedIdx}
              onClick={() => setSelectedIdx(idx)}
              data-sturdy-id={`rev-month-${pt.month.toLowerCase()}`}
            >
              <span className="clamp-line">{pt.month}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
