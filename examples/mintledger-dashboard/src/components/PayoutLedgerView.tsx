import React, { useState } from 'react';
import {
  formatCurrency,
  type LedgerEntry,
  type PayoutStatus,
  type SplitAllocation,
} from '../data/treasuryData';

interface PayoutLedgerViewProps {
  entries: LedgerEntry[];
  searchQuery: string;
  allocation: SplitAllocation;
  onSelectEntry: (entry: LedgerEntry) => void;
}

const STATUS_FILTERS: Array<{ id: 'all' | PayoutStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'split', label: 'Split' },
  { id: 'in-transit', label: 'In transit' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'expense', label: 'Expense' },
];

export const PayoutLedgerView: React.FC<PayoutLedgerViewProps> = ({
  entries,
  searchQuery,
  allocation,
  onSelectEntry,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | PayoutStatus>('all');

  const filtered = entries.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.client.toLowerCase().includes(q) ||
      item.invoiceCode.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q)
    );
  });

  const settledTotal = entries
    .filter((e) => e.status === 'split')
    .reduce((sum, e) => sum + e.amount, 0);
  const inTransitTotal = entries
    .filter((e) => e.status === 'in-transit' || e.status === 'scheduled')
    .reduce((sum, e) => sum + e.amount, 0);

  return (
    <div
      className="view-stack"
      data-sturdy-id="ledger-view-stack"
      data-sturdy-loc="src/components/PayoutLedgerView.tsx:51:5"
    >
      {/* Summary Strip */}
      <section
        className="bento-card ledger-summary-card"
        aria-labelledby="ledger-summary-heading"
        data-sturdy-id="ledger-summary-card"
        data-sturdy-role="card"
        data-sturdy-loc="src/components/PayoutLedgerView.tsx:57:7"
      >
        <div className="bento-card-header">
          <h2 id="ledger-summary-heading" className="bento-card-title clamp-line">
            Settlement ledger
          </h2>
          <div
            className="filter-pills-row"
            role="group"
            aria-label="Filter payouts by status"
          >
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill-btn ${statusFilter === f.id ? 'is-active' : ''}`}
                aria-pressed={statusFilter === f.id}
                onClick={() => setStatusFilter(f.id)}
                data-sturdy-id={`ledger-filter-${f.id}`}
              >
                <span className="clamp-line">{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="ledger-kpi-row">
          <div className="ledger-kpi-tile">
            <span className="ledger-kpi-label clamp-line">Settled &amp; split</span>
            <strong className="ledger-kpi-val tabular-nums clamp-line">
              {formatCurrency(settledTotal)}
            </strong>
          </div>
          <div className="ledger-kpi-tile">
            <span className="ledger-kpi-label clamp-line">Pending pipeline</span>
            <strong className="ledger-kpi-val tabular-nums clamp-line">
              {formatCurrency(inTransitTotal)}
            </strong>
          </div>
          <div className="ledger-kpi-tile">
            <span className="ledger-kpi-label clamp-line">Active split rule</span>
            <strong className="ledger-kpi-val tabular-nums clamp-line">
              {allocation.taxPct}% / {allocation.runwayPct}% / {allocation.operatingPct}%
            </strong>
          </div>
        </div>
      </section>

      {/* Payout Rows */}
      <section
        className="bento-card ledger-list-card"
        aria-labelledby="ledger-list-heading"
        data-sturdy-id="ledger-list-card"
        data-sturdy-role="card"
        data-sturdy-loc="src/components/PayoutLedgerView.tsx:111:7"
      >
        <div className="bento-card-header">
          <h2 id="ledger-list-heading" className="bento-card-title clamp-line">
            Recent client settlements
          </h2>
          <span className="analytics-sub-meta tabular-nums clamp-line">
            {filtered.length} records
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-ledger-state" data-sturdy-id="ledger-empty-state">
            <p className="bento-card-sub wrap-safe">
              No payouts match the current filter or search term.
            </p>
          </div>
        ) : (
          <ul className="ledger-rows">
            {filtered.map((entry, idx) => (
              <li key={entry.id} className="ledger-row-wrap">
                <button
                  type="button"
                  className="ledger-row-btn"
                  onClick={() => onSelectEntry(entry)}
                  data-sturdy-id={`ledger-row-${idx}`}
                  data-sturdy-loc="src/components/PayoutLedgerView.tsx:137:17"
                >
                  <div className="ledger-row-main">
                    <span className="ledger-client-name clamp-line">
                      {entry.client}
                    </span>
                    <span className="ledger-client-meta clamp-line">
                      {entry.invoiceCode} · {entry.region} · {entry.dateLabel}
                    </span>
                  </div>

                  <div className="ledger-row-right">
                    <span className={`status-pill status-${entry.status} clamp-line`}>
                      {entry.status === 'split'
                        ? 'Split'
                        : entry.status === 'in-transit'
                          ? 'In transit'
                          : entry.status === 'scheduled'
                            ? 'Scheduled'
                            : 'Expense'}
                    </span>
                    <strong
                      className={`ledger-row-amount tabular-nums clamp-line ${
                        entry.amount < 0 ? 'is-debit' : ''
                      }`}
                    >
                      {formatCurrency(entry.amount, entry.amount > 0)}
                    </strong>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
