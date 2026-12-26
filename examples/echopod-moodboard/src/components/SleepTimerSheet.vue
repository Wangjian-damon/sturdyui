<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { SLEEP_TIMER_OPTIONS, type SleepTimerId } from '../data/podcasts';
import EchoGlyph from './EchoGlyph.vue';

const props = defineProps<{
  open: boolean;
  selectedTimer: SleepTimerId;
}>();

const emit = defineEmits<{
  close: [];
  select: [timerId: SleepTimerId];
}>();

const closeBtnRef = ref<HTMLButtonElement | null>(null);
let previousFocusEl: HTMLElement | null = null;

watch(
  () => props.open,
  async (next) => {
    if (next) {
      previousFocusEl =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      closeBtnRef.value?.focus({ preventScroll: true });
    } else if (previousFocusEl) {
      const target = previousFocusEl;
      previousFocusEl = null;
      await nextTick();
      target.focus({ preventScroll: true });
    }
  }
);

function handleKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown));
</script>

<template>
  <div
    class="sleep-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="sleep-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="sleep-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />

    <header class="sheet-header">
      <div class="sheet-header__copy">
        <span class="sheet-badge">Playback Utility</span>
        <h2 id="sleep-sheet-title" class="sheet-title">Sleep Timer</h2>
      </div>

      <button
        ref="closeBtnRef"
        type="button"
        class="circle-icon-btn"
        aria-label="Close sleep timer sheet"
        @click="emit('close')"
      >
        <EchoGlyph name="close" :size="18" />
      </button>
    </header>

    <ul class="timer-list">
      <li v-for="option in SLEEP_TIMER_OPTIONS" :key="option.id">
        <button
          type="button"
          class="timer-option"
          :class="{ 'is-selected': selectedTimer === option.id }"
          :aria-pressed="selectedTimer === option.id"
          @click="emit('select', option.id)"
        >
          <span class="timer-option__copy">
            <span class="timer-option__label tabular-nums">{{ option.label }}</span>
            <span class="timer-option__hint">{{ option.hint }}</span>
          </span>
          <span class="timer-option__check" aria-hidden="true">
            <EchoGlyph v-if="selectedTimer === option.id" name="check" :size="15" />
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.sleep-backdrop {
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

.sleep-backdrop.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.sleep-sheet {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 50;
  width: 100%;
  max-width: var(--shell-max-width);
  max-height: 82dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--space-3) var(--space-5) calc(var(--space-5) + env(safe-area-inset-bottom, 0px));
  border-radius: var(--radius-stage) var(--radius-stage) 0 0;
  background-color: var(--color-surface-card);
  box-shadow: var(--shadow-sheet);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translate3d(-50%, 100%, 0);
  transition:
    transform var(--motion-exit) var(--ease-exit),
    opacity var(--motion-exit) var(--ease-exit),
    visibility 0s var(--ease-exit) var(--motion-exit);
}

.sleep-sheet.is-open {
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
  .sleep-sheet,
  .sleep-sheet.is-open {
    transform: translate3d(-50%, 0, 0) !important;
  }
}

.sheet-handle {
  width: 36px;
  height: 4px;
  margin: 0 auto;
  border-radius: var(--radius-pill);
  background-color: var(--color-border-subtle);
}

.sheet-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.sheet-header__copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.sheet-badge {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-accent-lilac);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
}

.sheet-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  color: var(--color-text-primary);
}

.timer-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.timer-option {
  width: 100%;
  min-height: 54px;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  text-align: left;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.timer-option:active {
  transform: scale(var(--scale-press));
}

.timer-option.is-selected {
  background-color: var(--color-brand-soft);
  border-color: var(--color-brand-primary);
}

@media (hover: hover) {
  .timer-option:hover:not(.is-selected) {
    background-color: var(--color-surface-subtle);
  }
}

.timer-option__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.timer-option__label {
  font-size: var(--type-body);
  font-weight: 700;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.timer-option__hint {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.timer-option__check {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-pill);
  border: 1.5px solid var(--color-border-dark-ring);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--color-on-obsidian);
}

.timer-option.is-selected .timer-option__check {
  background-color: var(--color-surface-obsidian);
  border-color: var(--color-surface-obsidian);
}
</style>
