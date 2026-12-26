<script setup lang="ts">
import { computed } from 'vue';
import type { TargetEstimate, TargetSoc } from '../data/charging';

const props = defineProps<{
  currentSoc: number;
  targetSoc: TargetSoc;
  estimate: TargetEstimate;
  paused: boolean;
  ended: boolean;
}>();

const emit = defineEmits<{
  'update:targetSoc': [soc: TargetSoc];
}>();

const targets: readonly TargetSoc[] = [70, 80, 90, 100];
const radius = 80;
const circumference = 2 * Math.PI * radius;

const currentDashOffset = computed(() => circumference * (1 - props.currentSoc / 100));
const targetAngleDeg = computed(() => props.targetSoc * 3.6);
const statusLabel = computed(() => {
  if (props.ended) return 'Stopped';
  if (props.paused) return 'Paused';
  return `Est. ${props.estimate.finishTime}`;
});
</script>

<template>
  <section class="soc-hero-card" aria-labelledby="soc-gauge-heading">
    <div class="soc-head">
      <h1 id="soc-gauge-heading" class="soc-head__title">Battery SoC</h1>
      <span class="soc-head__meta tabular-nums">Target {{ targetSoc }}% · {{ estimate.addedKwh }}</span>
    </div>

    <div class="gauge-band">
      <div class="gauge-stage" role="img" :aria-label="`Battery ${currentSoc}% charged, target ${targetSoc}%`">
        <svg class="gauge-svg" viewBox="0 0 200 200" aria-hidden="true">
          <circle
            class="gauge-track"
            cx="100"
            cy="100"
            :r="radius"
            fill="none"
            stroke-width="14"
          />
          <circle
            class="gauge-progress"
            :class="{ 'is-paused': paused || ended }"
            cx="100"
            cy="100"
            :r="radius"
            fill="none"
            stroke-width="14"
            stroke-linecap="round"
            :stroke-dasharray="circumference"
            :stroke-dashoffset="currentDashOffset"
          />
        </svg>

        <div
          class="gauge-target-arm"
          aria-hidden="true"
          :style="{ transform: `rotate(${targetAngleDeg}deg)` }"
        >
          <span class="gauge-target-pin" />
        </div>

        <div class="gauge-center">
          <span class="gauge-percent tabular-nums">{{ currentSoc }}%</span>
          <span class="gauge-status tabular-nums" :class="{ 'is-paused': paused || ended }">
            {{ statusLabel }}
          </span>
        </div>
      </div>
    </div>

    <div class="target-strip">
      <span class="target-strip__label">Charge Limit</span>
      <div class="target-pills" role="group" aria-label="Target state of charge">
        <button
          v-for="pct in targets"
          :key="pct"
          type="button"
          class="target-pill tabular-nums"
          :class="{ 'is-active': targetSoc === pct }"
          :aria-pressed="targetSoc === pct"
          @click="emit('update:targetSoc', pct)"
        >
          {{ pct }}%
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.soc-hero-card {
  padding: 14px var(--space-4);
  border-radius: var(--radius-stage);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.soc-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.soc-head__title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.soc-head__meta {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-brand-blue-ink);
  flex-shrink: 0;
  white-space: nowrap;
}

.gauge-band {
  width: 100%;
  display: flex;
  justify-content: center;
}

.gauge-stage {
  position: relative;
  width: 146px;
  height: 146px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gauge-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
  display: block;
}

.gauge-track {
  stroke: var(--color-surface-subtle);
}

.gauge-progress {
  stroke: var(--color-brand-blue);
}

.gauge-progress.is-paused {
  stroke: var(--color-text-muted);
}

.gauge-target-arm {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-origin: 50% 50%;
  transition: transform var(--motion-panel) var(--ease-move);
}

.gauge-target-pin {
  position: absolute;
  top: 10%;
  left: 50%;
  width: 16px;
  height: 16px;
  margin-top: -8px;
  margin-left: -8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-primary);
  border: 3px solid var(--color-surface-card);
  box-shadow: var(--shadow-card);
}

.gauge-center {
  position: absolute;
  inset: 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  text-align: center;
  pointer-events: none;
}

.gauge-percent {
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.03em;
  color: var(--color-text-primary);
}

.gauge-status {
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-blue-soft);
  color: var(--color-brand-blue-ink);
  font-size: var(--type-caption);
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gauge-status.is-paused {
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
}

.target-strip {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.target-strip__label {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
  display: block;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.target-pills {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-2);
}

.target-pill {
  min-height: 44px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.target-pill:active {
  transform: scale(var(--scale-press));
}

.target-pill.is-active {
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
}

@media (hover: hover) {
  .target-pill:hover:not(.is-active) {
    background-color: var(--color-border-subtle);
    color: var(--color-text-primary);
  }
}
</style>
