<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { SeriesEpisodeItem } from '../data/podcasts';
import EchoGlyph from './EchoGlyph.vue';

const props = defineProps<{
  open: boolean;
  seriesTitle: string;
  host: string;
  cover: string;
  episodes: readonly SeriesEpisodeItem[];
}>();

const emit = defineEmits<{
  close: [];
  'toggle-queue': [episodeId: string];
}>();

const closeBtnRef = ref<HTMLButtonElement | null>(null);
let previousFocusEl: HTMLElement | null = null;

const queuedCount = computed(
  () => props.episodes.filter((ep) => ep.queued).length
);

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
    class="series-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="series-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="series-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />

    <header class="sheet-header">
      <div class="sheet-header__lead">
        <div class="sheet-cover-frame">
          <img
            :src="cover"
            :alt="seriesTitle"
            class="sheet-cover-img"
            width="52"
            height="52"
          />
        </div>
        <div class="sheet-header__copy">
          <span class="sheet-badge">Featured Series</span>
          <h2 id="series-sheet-title" class="sheet-title">{{ seriesTitle }}</h2>
          <p class="sheet-sub">{{ host }}</p>
        </div>
      </div>

      <button
        ref="closeBtnRef"
        type="button"
        class="circle-icon-btn"
        aria-label="Close series episodes sheet"
        @click="emit('close')"
      >
        <EchoGlyph name="close" :size="18" />
      </button>
    </header>

    <div class="series-summary-bar">
      <span class="series-summary-bar__label">Season archive</span>
      <span class="series-summary-bar__count tabular-nums">
        {{ queuedCount }}/{{ episodes.length }} in queue
      </span>
    </div>

    <ul class="series-list">
      <li v-for="ep in episodes" :key="ep.id" class="series-row">
        <div class="series-row__copy">
          <span class="series-row__meta tabular-nums">
            <strong class="mono-text">{{ ep.numberLabel }}</strong>
            <span>{{ ep.publishedLabel }} · {{ ep.durationMin }} min</span>
          </span>
          <span class="series-row__title">{{ ep.title }}</span>
        </div>

        <button
          type="button"
          class="series-queue-btn"
          :class="{ 'is-queued': ep.queued }"
          :aria-pressed="ep.queued"
          :aria-label="ep.queued ? `Remove ${ep.title} from queue` : `Add ${ep.title} to queue`"
          @click="emit('toggle-queue', ep.id)"
        >
          <EchoGlyph :name="ep.queued ? 'check' : 'plus'" :size="15" />
          <span>{{ ep.queued ? 'Queued' : 'Queue' }}</span>
        </button>
      </li>
    </ul>

    <div class="sheet-footer">
      <button type="button" class="pill-cta-obsidian sheet-done-btn" @click="emit('close')">
        <span>Done</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.series-backdrop {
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

.series-backdrop.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.series-sheet {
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

.series-sheet.is-open {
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
  .series-sheet,
  .series-sheet.is-open {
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

.sheet-header__lead {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  flex: 1;
}

.sheet-cover-frame {
  width: 52px;
  height: 52px;
  border-radius: var(--radius-sm);
  overflow: hidden;
  flex-shrink: 0;
}

.sheet-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sheet-header__copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sheet-badge {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-periwinkle);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
}

.sheet-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.sheet-sub {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.series-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-subtle);
  font-size: var(--type-caption);
}

.series-summary-bar__label {
  color: var(--color-text-secondary);
  font-weight: 500;
}

.series-summary-bar__count {
  color: var(--color-text-primary);
  font-weight: 700;
  white-space: nowrap;
}

.series-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.series-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
}

.series-row__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.series-row__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: 11px;
  color: var(--color-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.series-row__title {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.series-queue-btn {
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.series-queue-btn:active {
  transform: scale(var(--scale-press));
}

.series-queue-btn.is-queued {
  border-color: var(--color-surface-obsidian);
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

@media (hover: hover) {
  .series-queue-btn:hover:not(.is-queued) {
    background-color: var(--color-surface-pressed);
  }
}

.sheet-footer {
  padding-top: var(--space-1);
}

.sheet-done-btn {
  width: 100%;
  min-height: 48px;
}
</style>
