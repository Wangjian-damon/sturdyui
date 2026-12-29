import React from 'react';
import { CADENCE_DAYS, CADENCE_MATRIX } from '../data/treasuryData';

interface CadenceHeatmapCardProps {
  replayKey: number;
}

export const CadenceHeatmapCard: React.FC<CadenceHeatmapCardProps> = ({
  replayKey,
}) => {
  return (
    <section
      className="bento-card analytics-card"
      aria-labelledby="cadence-heading"
      data-sturdy-id="cadence-card"
      data-sturdy-role="card"
      data-sturdy-loc="src/components/CadenceHeatmapCard.tsx:12:5"
    >
      <div className="analytics-card-head">
        <div className="analytics-head-left">
          <h2 id="cadence-heading" className="analytics-kicker clamp-line">
            When clients settle
          </h2>
          <strong className="analytics-hero-val clamp-line">Mostly Fridays</strong>
        </div>
      </div>

      <div
        key={`heatmap-${replayKey}`}
        className="heatmap-shell"
        role="img"
        aria-label="Settlement cadence heatmap across Monday through Sunday from October to December showing peak payout frequency on Fridays"
      >
        <div className="heatmap-rows">
          {CADENCE_DAYS.map((day, rowIdx) => (
            <div key={day} className="heatmap-row">
              <span
                className={`heatmap-day-label clamp-line ${day === 'Fri' ? 'is-peak' : ''}`}
              >
                {day}
              </span>
              <div className="heatmap-cells">
                {(CADENCE_MATRIX[rowIdx] ?? []).map((level, colIdx) => (
                  <span
                    key={`${day}-${colIdx}`}
                    className={`heat-cell heat-l${level} ${level >= 2 ? 'heat-cell-wave' : ''}`}
                    style={
                      level >= 2
                        ? ({
                            animationDelay: `${140 + colIdx * 48 + rowIdx * 18}ms`,
                          } as React.CSSProperties)
                        : undefined
                    }
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="heatmap-months">
          <span className="clamp-line">Oct</span>
          <span className="clamp-line">Nov</span>
          <span className="clamp-line">Dec</span>
        </div>
      </div>

      <div className="analytics-card-foot">
        <span className="analytics-foot-item">
          <span className="analytics-foot-muted clamp-line">On-time</span>
          <strong className="analytics-foot-strong tabular-nums clamp-line">94%</strong>
        </span>
        <span className="analytics-foot-item">
          <span className="analytics-foot-muted clamp-line">Avg wait</span>
          <strong className="analytics-foot-strong tabular-nums clamp-line">5 days</strong>
        </span>
      </div>
    </section>
  );
};
