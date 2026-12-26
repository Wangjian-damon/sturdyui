<script setup lang="ts">
import canopyGridImg from '../assets/canopy-grid.png';
import VoltGlyph from '../components/VoltGlyph.vue';
import type { ChargingStation, StationFilterId } from '../data/charging';

defineProps<{
  totalOpenStalls: number;
  activeFilter: StationFilterId;
  stations: readonly ChargingStation[];
}>();

const emit = defineEmits<{
  'update:activeFilter': [filter: StationFilterId];
  'select-station': [stationId: string];
}>();

const filters: ReadonlyArray<{ id: StationFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ccs2', label: 'CCS2' },
  { id: 'nacs', label: 'NACS' },
  { id: 'ultra250', label: '250kW+' },
];
</script>

<template>
  <div class="stations-view">
    <header class="top-status-bar">
      <div class="brand-lockup">
        <span class="brand-mark" aria-hidden="true">
          <VoltGlyph name="bolt" :size="16" />
        </span>
        <h1 class="brand-name">VoltGrid</h1>
      </div>

      <div class="region-badge tabular-nums">
        <span class="region-badge__dot" aria-hidden="true" />
        <span class="region-badge__text">Bay Area · {{ totalOpenStalls }} Open</span>
      </div>
    </header>

    <div class="filter-row" role="group" aria-label="Filter charging stations">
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

    <section class="grid-banner-card" aria-label="Live grid tariff status">
      <img
        :src="canopyGridImg"
        alt="VoltGrid solar fast-charging canopy with DC ultra-fast dispensers"
        width="380"
        height="140"
        class="grid-banner__art"
      />
      <div class="grid-banner__body">
        <div class="grid-banner__copy">
          <span class="tariff-badge">Off-Peak Tariff Active</span>
          <p class="grid-banner__caption">82% Clean Grid · Low Load</p>
        </div>
        <div class="grid-banner__rate tabular-nums">
          <span class="grid-banner__price">$0.34</span>
          <span class="grid-banner__unit">/kWh</span>
        </div>
      </div>
    </section>

    <section class="feed-section" aria-labelledby="hubs-feed-heading">
      <div class="feed-head">
        <h2 id="hubs-feed-heading" class="feed-head__title">Nearby Fast Hubs</h2>
        <span class="feed-head__count tabular-nums">{{ stations.length }} hubs</span>
      </div>

      <div v-if="stations.length === 0" class="empty-feed-card">
        <p class="empty-feed-card__text">No stations match this connector filter.</p>
        <button
          type="button"
          class="filter-pill is-active"
          @click="emit('update:activeFilter', 'all')"
        >
          <span class="filter-pill__label">Show All Hubs</span>
        </button>
      </div>

      <ul v-else class="station-list">
        <li v-for="station in stations" :key="station.id">
          <button
            type="button"
            class="station-card"
            @click="emit('select-station', station.id)"
          >
            <span class="station-card__left">
              <span class="station-card__name">{{ station.name }}</span>
              <span class="station-card__meta">
                <span class="open-pill tabular-nums">
                  {{ station.openStalls }}/{{ station.totalStalls }} open
                </span>
                <span class="station-card__sub tabular-nums">
                  {{ station.distanceMi }} mi · {{ station.connectors.join(' · ') }}
                </span>
              </span>
            </span>

            <span class="station-card__right tabular-nums">
              <span class="kw-pill">{{ station.maxKw }} kW</span>
              <span class="station-card__tariff">${{ station.tariffPerKwh.toFixed(2) }}/kWh</span>
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.stations-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.top-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.brand-name {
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

.region-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 58%;
  min-height: 32px;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  min-width: 0;
}

.region-badge__dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-semantic-success);
  flex-shrink: 0;
}

.region-badge__text {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

.grid-banner-card {
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
}

.grid-banner__art {
  width: 100%;
  height: auto;
  aspect-ratio: 380 / 140;
  display: block;
  border-radius: calc(var(--radius-card) - 1px) calc(var(--radius-card) - 1px) 0 0;
}

.grid-banner__body {
  padding: var(--space-3) var(--space-4);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.grid-banner__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.tariff-badge {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-blue-soft);
  color: var(--color-brand-blue-ink);
  font-size: 11px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-banner__caption {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-banner__rate {
  display: flex;
  align-items: baseline;
  gap: 2px;
  flex-shrink: 0;
}

.grid-banner__price {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--color-text-primary);
}

.grid-banner__unit {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
}

.feed-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.feed-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.feed-head__title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feed-head__count {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.station-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.station-card {
  width: 100%;
  min-height: 76px;
  padding: 14px var(--space-4);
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

.station-card:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .station-card:hover {
    border-color: var(--color-brand-primary);
  }
}

.station-card__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.station-card__name {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.station-card__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.open-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-semantic-success-soft);
  color: var(--color-semantic-success-ink);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  white-space: nowrap;
}

.station-card__sub {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.station-card__right {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

.kw-pill {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-blue-soft);
  color: var(--color-brand-blue-ink);
  font-size: var(--type-caption);
  font-weight: 700;
  white-space: nowrap;
}

.station-card__tariff {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.empty-feed-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.empty-feed-card__text {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
}
</style>
