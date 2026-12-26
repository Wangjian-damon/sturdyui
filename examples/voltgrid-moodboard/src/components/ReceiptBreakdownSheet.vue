<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ChargingReceipt } from '../data/charging';
import VoltGlyph from './VoltGlyph.vue';

const props = defineProps<{
  open: boolean;
  receipt: ChargingReceipt;
}>();

const emit = defineEmits<{
  close: [];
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
    class="receipt-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="receipt-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />
    <header class="sheet-header">
      <div class="sheet-head-copy">
        <h2 id="receipt-sheet-title" class="sheet-title">{{ receipt.hubName }}</h2>
        <p class="sheet-subtitle">{{ receipt.dateLabel }} · {{ receipt.stallLabel }}</p>
      </div>
      <button
        ref="closeBtnRef"
        type="button"
        class="circle-btn"
        aria-label="Close receipt breakdown sheet"
        @click="emit('close')"
      >
        <VoltGlyph name="close" :size="18" />
      </button>
    </header>

    <div class="receipt-summary tabular-nums">
      <div class="receipt-total">
        <span class="receipt-total__label">Total Billed</span>
        <span class="receipt-total__val">${{ receipt.totalUsd.toFixed(2) }}</span>
      </div>
      <span class="receipt-tier-pill">{{ receipt.tierLabel }}</span>
    </div>

    <ul class="breakdown-list tabular-nums">
      <li class="breakdown-row">
        <span class="breakdown-label">Energy Delivered</span>
        <span class="breakdown-val">{{ receipt.energyKwh.toFixed(1) }} kWh</span>
      </li>
      <li class="breakdown-row">
        <span class="breakdown-label">Peak DC Power</span>
        <span class="breakdown-val">{{ receipt.peakKw }} kW ({{ receipt.connector }})</span>
      </li>
      <li class="breakdown-row">
        <span class="breakdown-label">Tariff &amp; Duration</span>
        <span class="breakdown-val">${{ receipt.ratePerKwh.toFixed(2) }}/kWh · {{ receipt.durationMin }} min</span>
      </li>
      <li class="breakdown-row">
        <span class="breakdown-label">Idle Fee</span>
        <span class="breakdown-val">$0.00</span>
      </li>
      <li class="breakdown-row">
        <span class="breakdown-label">CO₂ Avoided</span>
        <span class="breakdown-val breakdown-val--eco">{{ receipt.co2SavedKg.toFixed(1) }} kg</span>
      </li>
    </ul>

    <button type="button" class="btn-obsidian" @click="emit('close')">
      <span>Done</span>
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

.receipt-sheet {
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

.receipt-sheet.is-open {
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
  .receipt-sheet,
  .receipt-sheet.is-open {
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
}

.receipt-summary {
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-brand-blue-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.receipt-total {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.receipt-total__label {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
}

.receipt-total__val {
  font-family: var(--font-display);
  font-size: var(--type-hero-metric);
  font-weight: 700;
  line-height: 1.1;
  color: var(--color-text-primary);
}

.receipt-tier-pill {
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  color: var(--color-brand-blue-ink);
  font-size: var(--type-caption);
  font-weight: 700;
  flex-shrink: 0;
}

.breakdown-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.breakdown-row {
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.breakdown-row:last-child {
  border-bottom: 0;
}

.breakdown-label {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-muted);
}

.breakdown-val {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  text-align: right;
}

.breakdown-val--eco {
  color: var(--color-semantic-success-ink);
}
</style>
