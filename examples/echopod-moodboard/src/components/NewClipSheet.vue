<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ClipCategory } from '../data/podcasts';
import EchoGlyph from './EchoGlyph.vue';

const props = defineProps<{
  open: boolean;
  defaultTimestamp: string;
  episodeLabel: string;
}>();

const emit = defineEmits<{
  close: [];
  save: [payload: { timestamp: string; category: ClipCategory; quote: string }];
}>();

const categories: readonly ClipCategory[] = ['Quotes', 'Takeaways', 'Actions'];

const closeBtnRef = ref<HTMLButtonElement | null>(null);
const timestampInput = ref(props.defaultTimestamp);
const selectedCategory = ref<ClipCategory>('Quotes');
const quoteText = ref('');
const errorMsg = ref('');

let previousFocusEl: HTMLElement | null = null;

watch(
  () => props.open,
  async (next) => {
    if (next) {
      timestampInput.value = props.defaultTimestamp;
      errorMsg.value = '';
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

function handleSubmit(): void {
  if (!quoteText.value.trim()) {
    errorMsg.value = 'Enter a quote or takeaway before saving.';
    return;
  }
  emit('save', {
    timestamp: timestampInput.value,
    category: selectedCategory.value,
    quote: quoteText.value,
  });
  quoteText.value = '';
  errorMsg.value = '';
}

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
    class="clip-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="clip-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="clip-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />

    <header class="sheet-header">
      <div class="sheet-header__copy">
        <span class="sheet-badge">{{ episodeLabel }}</span>
        <h2 id="clip-sheet-title" class="sheet-title">Save Clip Note</h2>
      </div>

      <button
        ref="closeBtnRef"
        type="button"
        class="circle-icon-btn"
        aria-label="Close save clip sheet"
        @click="emit('close')"
      >
        <EchoGlyph name="close" :size="18" />
      </button>
    </header>

    <form class="clip-form" @submit.prevent="handleSubmit">
      <div class="form-field">
        <label for="clip-timestamp-input" class="field-label">Timestamp</label>
        <input
          id="clip-timestamp-input"
          v-model="timestampInput"
          type="text"
          class="field-input mono-text tabular-nums"
          placeholder="14:22"
          autocomplete="off"
        />
      </div>

      <div class="form-field">
        <span class="field-label">Tag</span>
        <div class="tag-picker" role="group" aria-label="Clip note tag">
          <button
            v-for="cat in categories"
            :key="cat"
            type="button"
            class="tag-picker__btn"
            :class="{ 'is-active': selectedCategory === cat }"
            :aria-pressed="selectedCategory === cat"
            @click="selectedCategory = cat"
          >
            {{ cat }}
          </button>
        </div>
      </div>

      <div class="form-field">
        <label for="clip-quote-textarea" class="field-label">Quote or takeaway</label>
        <textarea
          id="clip-quote-textarea"
          v-model="quoteText"
          class="field-textarea"
          rows="3"
          placeholder="Capture a memorable line or next action from this timestamp..."
          @input="errorMsg = ''"
        />
        <p class="field-error" role="alert">{{ errorMsg }}</p>
      </div>

      <button type="submit" class="pill-cta-obsidian sheet-submit-btn">
        <EchoGlyph name="check" :size="16" />
        <span>Save Clip Note</span>
      </button>
    </form>
  </section>
</template>

<style scoped>
.clip-backdrop {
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

.clip-backdrop.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.clip-sheet {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 50;
  width: 100%;
  max-width: var(--shell-max-width);
  max-height: 85dvh;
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

.clip-sheet.is-open {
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
  .clip-sheet,
  .clip-sheet.is-open {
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
  background-color: var(--color-accent-amber);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  color: var(--color-text-primary);
}

.clip-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: var(--type-caption);
  font-weight: 700;
  color: var(--color-text-primary);
}

.field-input,
.field-textarea {
  width: 100%;
  font-size: 16px;
  line-height: 1.45;
  padding: 12px var(--space-4);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-primary);
}

.field-input {
  min-height: 48px;
}

.field-textarea {
  min-height: 96px;
  resize: vertical;
}

.tag-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tag-picker__btn {
  min-height: 44px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.tag-picker__btn:active {
  transform: scale(var(--scale-press));
}

.tag-picker__btn.is-active {
  background-color: var(--color-surface-obsidian);
  border-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

@media (hover: hover) {
  .tag-picker__btn:hover:not(.is-active) {
    background-color: var(--color-surface-subtle);
  }
}

.field-error {
  min-height: 18px;
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-semantic-danger);
}

.sheet-submit-btn {
  width: 100%;
  min-height: 48px;
}
</style>
