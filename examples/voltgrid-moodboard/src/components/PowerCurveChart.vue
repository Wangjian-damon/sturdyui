<script setup lang="ts">
import { computed } from 'vue';
import type { PowerWindowCurve, PowerWindowId } from '../data/charging';

const props = defineProps<{
  windowId: PowerWindowId;
  curve: PowerWindowCurve;
  paused: boolean;
}>();

const emit = defineEmits<{
  'update:windowId': [windowId: PowerWindowId];
}>();

const ranges: ReadonlyArray<{ id: PowerWindowId; label: string }> = [
  { id: '15m', label: '15m' },
  { id: '30m', label: '30m' },
  { id: 'full', label: 'Full' },
];

const peakBarIndex = computed(() => {
  let maxIdx = 0;
  let maxRatio = -1;
  props.curve.bars.forEach((b, idx) => {
    if (b.ratio > maxRatio) {
      maxRatio = b.ratio;
      maxIdx = idx;
    }
  });
  return maxIdx;
});
</script>

<template>
  <section class="curve-card" aria-labelledby="power-curve-heading">
    <div class="curve-head">
      <div class="curve-head__copy">
        <h2 id="power-curve-heading" class="curve-title">Power Delivery</h2>
        <p class="curve-sub tabular-nums">
          Peak {{ paused ? 0 : curve.peakKw }} · Avg {{ paused ? 0 : curve.avgKw }} kW
        </p>
      </div>

      <div class="curve-ranges" role="group" aria-label="Power curve time window">
        <button
          v-for="range in ranges"
          :key="range.id"
          type="button"
          class="curve-range-btn"
          :data-range="range.id"
          :class="{ 'is-active': windowId === range.id }"
          :aria-pressed="windowId === range.id"
          @click="emit('update:windowId', range.id)"
        >
          {{ range.label }}
        </button>
      </div>
    </div>

    <div class="curve-bars" role="img" :aria-label="`Power delivery bars for ${curve.label} window`">
      <div
        v-for="(bar, idx) in curve.bars"
        :key="bar.id"
        class="curve-bar-track"
      >
        <span
          class="curve-bar-fill"
          :class="{ 'is-peak': idx === peakBarIndex && !paused }"
          :style="{ transform: `scaleY(${paused ? 0.16 : Math.max(0.18, bar.ratio)})` }"
        />
      </div>
    </div>

    <div class="curve-ticks tabular-nums" aria-hidden="true">
      <span v-for="tick in curve.ticks" :key="tick">{{ tick }}</span>
    </div>
  </section>
</template>

<style scoped>
.curve-card {
  padding: 12px var(--space-4);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.curve-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.curve-head__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 116px;
}

.curve-title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.curve-sub {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.curve-ranges {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 2px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  flex-shrink: 0;
}

.curve-range-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.curve-range-btn:active {
  transform: scale(var(--scale-press));
}

.curve-range-btn.is-active {
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
}

@media (hover: hover) {
  .curve-range-btn:hover:not(.is-active) {
    color: var(--color-text-primary);
  }
}

.curve-bars {
  height: 52px;
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 6px;
  align-items: end;
  padding-top: 2px;
}

.curve-bar-track {
  height: 48px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.curve-bar-fill {
  width: 100%;
  max-width: 14px;
  height: 100%;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-bar);
  transform-origin: bottom center;
  transition:
    transform var(--motion-panel) var(--ease-move),
    background-color var(--motion-micro) var(--ease-enter);
}

.curve-bar-fill.is-peak {
  background-color: var(--color-surface-bar-active);
}

.curve-ticks {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  font-size: 11px;
  font-weight: 500;
  color: var(--color-text-muted);
}

.curve-ticks span:nth-child(2),
.curve-ticks span:nth-child(3) {
  text-align: center;
}

.curve-ticks span:last-child {
  text-align: right;
}

.curve-ticks span {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
