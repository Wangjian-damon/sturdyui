<script setup lang="ts">
import vehicleR2Img from '../assets/vehicle-r2.png';
import VoltGlyph from '../components/VoltGlyph.vue';
import {
  MONTHLY_LEDGER,
  VEHICLE_PROFILE,
  type ChargingReceipt,
  type ReceiptFilterId,
} from '../data/charging';

defineProps<{
  activeFilter: ReceiptFilterId;
  receipts: readonly ChargingReceipt[];
}>();

const emit = defineEmits<{
  'update:activeFilter': [filter: ReceiptFilterId];
  'select-receipt': [receiptId: string];
}>();

const filters: ReadonlyArray<{ id: ReceiptFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ultra-fast', label: 'Ultra-Fast' },
  { id: 'off-peak', label: 'Off-Peak' },
];
</script>

<template>
  <div class="history-view">
    <header class="history-header">
      <h1 class="history-title">Charging History</h1>
      <span class="history-month-pill">October</span>
    </header>

    <section class="ledger-hero-card" aria-labelledby="ledger-heading">
      <div class="ledger-top">
        <span id="ledger-heading" class="ledger-eyebrow">{{ MONTHLY_LEDGER.monthLabel }}</span>
        <span class="eco-pill tabular-nums">
          <VoltGlyph name="leaf" :size="13" />
          <span>{{ MONTHLY_LEDGER.co2SavedKg }} kg CO₂ saved</span>
        </span>
      </div>

      <p class="ledger-hero-val tabular-nums">
        {{ MONTHLY_LEDGER.totalKwh }}
        <span class="ledger-hero-unit">kWh</span>
      </p>

      <div class="ledger-tiles">
        <div class="ledger-tile tone-blue tabular-nums">
          <span class="ledger-tile__val">${{ MONTHLY_LEDGER.totalUsd.toFixed(2) }}</span>
          <span class="ledger-tile__label">Total Spent</span>
        </div>
        <div class="ledger-tile tone-violet tabular-nums">
          <span class="ledger-tile__val">{{ MONTHLY_LEDGER.sessionCount }} Sessions</span>
          <span class="ledger-tile__label">Avg ${{ MONTHLY_LEDGER.avgRateUsd.toFixed(2) }}/kWh</span>
        </div>
      </div>
    </section>

    <section class="vehicle-card" aria-label="Registered electric vehicle profile">
      <img
        :src="vehicleR2Img"
        alt="Rivian R2 electric SUV side profile"
        width="104"
        height="64"
        class="vehicle-card__art"
      />
      <div class="vehicle-card__copy">
        <h2 class="vehicle-card__name">{{ VEHICLE_PROFILE.model }}</h2>
        <p class="vehicle-card__spec tabular-nums">
          {{ VEHICLE_PROFILE.batteryKwh }} kWh · {{ VEHICLE_PROFILE.connector }}
        </p>
        <p class="vehicle-card__badge">
          <VoltGlyph name="shield" :size="13" />
          <span>{{ VEHICLE_PROFILE.plugChargeLabel }}</span>
        </p>
      </div>
    </section>

    <section class="receipts-section" aria-labelledby="receipts-heading">
      <div class="receipts-head">
        <h2 id="receipts-heading" class="receipts-head__title">Session Receipts</h2>
        <span class="receipts-head__count tabular-nums">{{ receipts.length }} records</span>
      </div>

      <div class="filter-row" role="group" aria-label="Filter charging receipts">
        <button
          v-for="filter in filters"
          :key="filter.id"
          type="button"
          class="filter-pill"
          :class="{ 'is-active': activeFilter === filter.id }"
          :aria-pressed="activeFilter === filter.id"
          @click="emit('update:activeFilter', filter.id)"
        >
          <span class="filter-pill__label">{{ filter.label }}</span>
        </button>
      </div>

      <ul class="receipt-list">
        <li v-for="receipt in receipts" :key="receipt.id">
          <button
            type="button"
            class="receipt-card"
            @click="emit('select-receipt', receipt.id)"
          >
            <span class="receipt-card__left">
              <span class="receipt-card__hub">{{ receipt.hubName }}</span>
              <span class="receipt-card__meta">
                <span class="receipt-card__date">{{ receipt.dateLabel }}</span>
                <span class="tier-tag">{{ receipt.tierLabel }}</span>
              </span>
            </span>

            <span class="receipt-card__right tabular-nums">
              <span class="receipt-card__usd">${{ receipt.totalUsd.toFixed(2) }}</span>
              <span class="receipt-card__kwh">{{ receipt.energyKwh.toFixed(1) }} kWh</span>
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.history-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.history-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-month-pill {
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.ledger-hero-card {
  padding: var(--space-4);
  border-radius: var(--radius-stage);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.ledger-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.ledger-eyebrow {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.eco-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-semantic-success-soft);
  color: var(--color-semantic-success-ink);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  max-width: 100%;
}

.ledger-hero-val {
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: var(--color-text-primary);
  min-height: 34px;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.ledger-hero-unit {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-muted);
}

.ledger-tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
}

.ledger-tile {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tone-blue {
  background-color: var(--color-brand-blue-soft);
}

.tone-violet {
  background-color: var(--color-accent-violet-soft);
}

.ledger-tile__val {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ledger-tile__label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vehicle-card {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.vehicle-card__art {
  width: 104px;
  height: 64px;
  border-radius: var(--radius-md);
  display: block;
  flex-shrink: 0;
}

.vehicle-card__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.vehicle-card__name {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vehicle-card__spec {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vehicle-card__badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--color-brand-blue-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.receipts-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.receipts-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.receipts-head__title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
}

.receipts-head__count {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
}

.filter-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.filter-row::-webkit-scrollbar {
  display: none;
}

.filter-pill {
  min-height: 44px;
  min-width: 44px;
  flex-shrink: 0;
  max-width: 132px;
  padding: 0 16px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: var(--type-caption);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.filter-pill:active {
  transform: scale(var(--scale-press));
}

.filter-pill.is-active {
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
}

.filter-pill__label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .filter-pill:hover:not(.is-active) {
    background-color: var(--color-border-subtle);
    color: var(--color-text-primary);
  }
}

.receipt-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.receipt-card {
  width: 100%;
  min-height: 62px;
  padding: 10px var(--space-4);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  text-align: left;
  transition:
    transform var(--motion-press) var(--ease-press),
    border-color var(--motion-micro) var(--ease-enter);
}

.receipt-card:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .receipt-card:hover {
    border-color: var(--color-brand-primary);
  }
}

.receipt-card__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.receipt-card__hub {
  font-family: var(--font-display);
  font-size: var(--type-body);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.receipt-card__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.receipt-card__date {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tier-tag {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
  white-space: nowrap;
}

.receipt-card__right {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.receipt-card__usd {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  white-space: nowrap;
}

.receipt-card__kwh {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
  white-space: nowrap;
}
</style>
