<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ChargingStation } from '../data/charging';
import VoltGlyph from './VoltGlyph.vue';

const props = defineProps<{
  open: boolean;
  station: ChargingStation;
  selectedStallId: string;
}>();

const emit = defineEmits<{
  close: [];
  'select-stall': [stallId: string];
  confirm: [];
}>();

const closeBtnRef = ref<HTMLButtonElement | null>(null);
let prevFocus: HTMLElement | null = null;

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      prevFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      closeBtnRef.value?.focus({ preventScroll: true });
    } else if (prevFocus) {
      const el = prevFocus;
      prevFocus = null;
      await nextTick();
      el.focus({ preventScroll: true });
    }
  }
);

function handleKeydown(e: KeyboardEvent): void {
  if (props.open && e.key === 'Escape') {
    e.preventDefault();
    emit('close');
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown));
</script>

<template>
  <div
    class="sheet-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="reserve-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="reserve-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />
    <header class="sheet-header">
      <div class="sheet-head-copy">
        <h2 id="reserve-sheet-title" class="sheet-title">{{ station.name }}</h2>
        <p class="sheet-subtitle">{{ station.district }} · {{ station.distanceMi }} mi away</p>
      </div>
      <button
        ref="closeBtnRef"
        type="button"
        class="circle-btn"
        aria-label="Close station reservation sheet"
        @click="emit('close')"
      >
        <VoltGlyph name="close" :size="18" />
      </button>
    </header>

    <div class="sheet-metrics tabular-nums">
      <div class="sheet-metric-box">
        <span class="sheet-metric-label">Peak Output</span>
        <span class="sheet-metric-val">{{ station.maxKw }} kW</span>
      </div>
      <div class="sheet-metric-box">
        <span class="sheet-metric-label">Off-Peak Rate</span>
        <span class="sheet-metric-val">${{ station.tariffPerKwh.toFixed(2) }}/kWh</span>
      </div>
      <div class="sheet-metric-box">
        <span class="sheet-metric-label">Availability</span>
        <span class="sheet-metric-val">{{ station.openStalls }}/{{ station.totalStalls }} open</span>
      </div>
    </div>

    <div class="stall-picker">
      <span class="stall-picker__label">Select Available Dispenser</span>
      <div class="stall-grid" role="group" aria-label="Available charging dispensers">
        <button
          v-for="stall in station.stalls"
          :key="stall.id"
          type="button"
          class="stall-chip tabular-nums"
          :class="{ 'is-selected': selectedStallId === stall.id }"
          :aria-pressed="selectedStallId === stall.id"
          @click="emit('select-stall', stall.id)"
        >
          <span class="stall-chip__name">{{ stall.label }}</span>
          <span class="stall-chip__spec">{{ stall.powerKw }} kW · {{ stall.connector }}</span>
        </button>
      </div>
    </div>

    <button type="button" class="btn-obsidian" @click="emit('confirm')">
      <VoltGlyph name="bolt" :size="16" />
      <span>Reserve Stall (10 min hold)</span>
    </button>
  </section>
</template>

<style scoped>
.sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background-color: var(--color-scrim);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--motion-exit) var(--ease-exit),
    visibility 0s var(--ease-exit) var(--motion-exit);
}

.sheet-backdrop.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.reserve-sheet {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 50;
  width: 100%;
  max-width: var(--shell-max-width);
  padding: var(--space-3) var(--space-5) calc(var(--space-5) + env(safe-area-inset-bottom, 0px));
  border-radius: var(--radius-stage) var(--radius-stage) 0 0;
  background-color: var(--color-surface-card);
  box-shadow: var(--shadow-sheet);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translate3d(-50%, 100%, 0);
  transition:
    transform var(--motion-exit) var(--ease-exit),
    opacity var(--motion-exit) var(--ease-exit),
    visibility 0s var(--ease-exit) var(--motion-exit);
}

.reserve-sheet.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate3d(-50%, 0, 0);
  transition:
    transform var(--motion-panel) var(--ease-move),
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

@media (prefers-reduced-motion: reduce) {
  .reserve-sheet,
  .reserve-sheet.is-open {
    transform: translate3d(-50%, 0, 0) !important;
  }
}

.sheet-handle {
  width: 36px;
  height: 4px;
  margin: 0 auto var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-border-subtle);
}

.sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.sheet-head-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sheet-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.sheet-subtitle {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.sheet-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.sheet-metric-box {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sheet-metric-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet-metric-val {
  font-family: var(--font-display);
  font-size: var(--type-body);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stall-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.stall-picker__label {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
}

.stall-grid {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.stall-chip {
  min-height: 46px;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  transition:
    transform var(--motion-press) var(--ease-press),
    border-color var(--motion-micro) var(--ease-enter),
    background-color var(--motion-micro) var(--ease-enter);
}

.stall-chip:active {
  transform: scale(var(--scale-press));
}

.stall-chip.is-selected {
  border-color: var(--color-brand-blue);
  background-color: var(--color-brand-blue-soft);
}

.stall-chip__name {
  font-size: var(--type-body);
  font-weight: 700;
  color: var(--color-text-primary);
}

.stall-chip__spec {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-brand-blue-ink);
}
</style>
