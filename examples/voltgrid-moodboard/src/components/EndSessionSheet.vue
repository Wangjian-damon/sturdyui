<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import VoltGlyph from './VoltGlyph.vue';

const props = defineProps<{
  open: boolean;
  hubName: string;
  deliveredKwh: number;
  currentSoc: number;
}>();

const emit = defineEmits<{
  close: [];
  confirm: [];
}>();

const cancelBtnRef = ref<HTMLButtonElement | null>(null);
let prevFocus: HTMLElement | null = null;

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      prevFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      cancelBtnRef.value?.focus({ preventScroll: true });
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
    class="end-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="end-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />
    <header class="sheet-header">
      <h2 id="end-sheet-title" class="sheet-title">Stop Charging Session?</h2>
      <button
        ref="cancelBtnRef"
        type="button"
        class="circle-btn"
        aria-label="Cancel stop charging dialog"
        @click="emit('close')"
      >
        <VoltGlyph name="close" :size="18" />
      </button>
    </header>

    <p class="sheet-desc tabular-nums">
      Disconnecting from {{ hubName }} at {{ currentSoc }}% SoC will finalize
      {{ deliveredKwh.toFixed(1) }} kWh ($10.68) and unlock the CCS2 latch.
    </p>

    <div class="sheet-actions">
      <button type="button" class="btn-soft-danger" @click="emit('confirm')">
        <VoltGlyph name="power" :size="16" />
        <span>Confirm Stop &amp; Unlock</span>
      </button>
      <button type="button" class="btn-obsidian" @click="emit('close')">
        <span>Keep Charging</span>
      </button>
    </div>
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

.end-sheet {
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

.end-sheet.is-open {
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
  .end-sheet,
  .end-sheet.is-open {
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
  margin-bottom: var(--space-3);
}

.sheet-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  color: var(--color-text-primary);
}

.sheet-desc {
  font-size: var(--type-body);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-4);
}

.sheet-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
</style>
