<script setup lang="ts">
import PowerCurveChart from '../components/PowerCurveChart.vue';
import SocRadialGauge from '../components/SocRadialGauge.vue';
import VoltGlyph from '../components/VoltGlyph.vue';
import type {
  ChargingStation,
  PowerWindowCurve,
  PowerWindowId,
  TargetEstimate,
  TargetSoc,
} from '../data/charging';

defineProps<{
  activeHub: ChargingStation;
  activeStallLabel: string;
  currentSoc: number;
  targetSoc: TargetSoc;
  estimate: TargetEstimate;
  peakKw: number;
  deliveredKwh: number;
  powerWindow: PowerWindowId;
  powerCurve: PowerWindowCurve;
  paused: boolean;
  ended: boolean;
  autoStopAtTarget: boolean;
}>();

const emit = defineEmits<{
  'update:targetSoc': [soc: TargetSoc];
  'update:powerWindow': [windowId: PowerWindowId];
  'toggle-pause': [];
  'toggle-auto-stop': [];
  'request-end': [];
}>();
</script>

<template>
  <div class="charge-view">
    <header class="active-hub-pill">
      <span class="active-hub-pill__left">
        <span
          class="live-dot"
          :class="{ 'is-paused': paused || ended }"
          aria-hidden="true"
        />
        <span class="active-hub-pill__name">
          {{ activeHub.name }} · {{ activeStallLabel }}
        </span>
      </span>
      <span class="active-hub-pill__spec tabular-nums">
        {{ activeHub.connectors[0] }} · {{ activeHub.maxKw }} kW
      </span>
    </header>

    <SocRadialGauge
      :current-soc="currentSoc"
      :target-soc="targetSoc"
      :estimate="estimate"
      :paused="paused"
      :ended="ended"
      @update:target-soc="emit('update:targetSoc', $event)"
    />

    <section class="telemetry-grid" aria-label="Live session telemetry">
      <div class="telemetry-tile tone-blue">
        <span class="telemetry-tile__icon" aria-hidden="true">
          <VoltGlyph name="bolt" :size="18" />
        </span>
        <span class="telemetry-tile__val tabular-nums">
          {{ paused || ended ? '0 kW' : `${peakKw} kW` }}
        </span>
        <span class="telemetry-tile__label">Peak Power</span>
      </div>

      <div class="telemetry-tile tone-violet">
        <span class="telemetry-tile__icon" aria-hidden="true">
          <VoltGlyph name="battery" :size="18" />
        </span>
        <span class="telemetry-tile__val tabular-nums">{{ deliveredKwh.toFixed(1) }} kWh</span>
        <span class="telemetry-tile__label">Delivered</span>
      </div>

      <div class="telemetry-tile tone-rose">
        <span class="telemetry-tile__icon" aria-hidden="true">
          <VoltGlyph name="clock" :size="18" />
        </span>
        <span class="telemetry-tile__val tabular-nums">
          {{ ended ? '0 min' : `${estimate.remainingMin} min` }}
        </span>
        <span class="telemetry-tile__label">Remaining</span>
      </div>
    </section>

    <PowerCurveChart
      :window-id="powerWindow"
      :curve="powerCurve"
      :paused="paused || ended"
      @update:window-id="emit('update:powerWindow', $event)"
    />

    <section class="session-control-card" aria-label="Charging session controls">
      <div class="auto-stop-row">
        <div class="auto-stop-row__copy">
          <span class="auto-stop-row__title">Auto-Stop at Target</span>
          <span class="auto-stop-row__sub tabular-nums">
            Release latch cleanly at {{ targetSoc }}% SoC
          </span>
        </div>

        <button
          type="button"
          role="switch"
          class="switch-btn"
          :aria-checked="autoStopAtTarget"
          aria-label="Toggle auto-stop at target state of charge"
          @click="emit('toggle-auto-stop')"
        >
          <span class="switch-track" :class="{ 'is-on': autoStopAtTarget }">
            <span class="switch-thumb" />
          </span>
        </button>
      </div>

      <div class="control-actions">
        <button type="button" class="btn-obsidian" @click="emit('toggle-pause')">
          <VoltGlyph :name="paused || ended ? 'play' : 'pause'" :size="16" />
          <span>
            {{ ended ? 'Reconnect Session' : paused ? 'Resume Session' : 'Pause Session' }}
          </span>
        </button>

        <button
          type="button"
          class="btn-soft-danger"
          @click="emit('request-end')"
        >
          <VoltGlyph name="power" :size="16" />
          <span>End Session</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.charge-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.active-hub-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: 44px;
  padding: 6px 12px 6px 14px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
}

.active-hub-pill__left {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  flex: 1;
}

.live-dot {
  width: 9px;
  height: 9px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-blue);
  flex-shrink: 0;
}

.live-dot.is-paused {
  background-color: var(--color-text-muted);
}

.active-hub-pill__name {
  font-size: var(--type-caption);
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.active-hub-pill__spec {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-blue-soft);
  color: var(--color-brand-blue-ink);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  white-space: nowrap;
}

.telemetry-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
}

.telemetry-tile {
  padding: 10px var(--space-3);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
}

.tone-blue {
  background-color: var(--color-brand-blue-soft);
}

.tone-violet {
  background-color: var(--color-accent-violet-soft);
}

.tone-rose {
  background-color: var(--color-accent-rose-soft);
}

.telemetry-tile__icon {
  color: var(--color-text-primary);
  margin-bottom: 2px;
}

.telemetry-tile__val {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.telemetry-tile__label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-control-card {
  padding: 12px var(--space-4);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.auto-stop-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.auto-stop-row__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.auto-stop-row__title {
  font-size: var(--type-body);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auto-stop-row__sub {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.switch-btn {
  min-width: 52px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  flex-shrink: 0;
}

.switch-track {
  width: 48px;
  height: 28px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  display: flex;
  align-items: center;
  transition: background-color var(--motion-micro) var(--ease-enter);
}

.switch-track.is-on {
  background-color: var(--color-brand-blue);
}

.switch-thumb {
  width: 22px;
  height: 22px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  box-shadow: var(--shadow-card);
  transform: translate3d(0, 0, 0);
  transition: transform var(--motion-micro) var(--ease-enter);
}

.switch-track.is-on .switch-thumb {
  transform: translate3d(20px, 0, 0);
}

.control-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
</style>
