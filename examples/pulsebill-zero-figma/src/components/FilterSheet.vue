<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  CATEGORY_LIST,
  CATEGORY_META,
  type BillingCycle,
  type SubscriptionCategory,
} from '../data/subscriptions';
import ServiceGlyph from './ServiceGlyph.vue';

const props = defineProps<{
  open: boolean;
  category: 'all' | SubscriptionCategory;
  cycle: 'all' | BillingCycle;
  showPaused: boolean;
}>();

const emit = defineEmits<{
  close: [];
  apply: [
    payload: {
      category: 'all' | SubscriptionCategory;
      cycle: 'all' | BillingCycle;
      showPaused: boolean;
    },
  ];
}>();

const draftCategory = ref<'all' | SubscriptionCategory>(props.category);
const draftCycle = ref<'all' | BillingCycle>(props.cycle);
const draftShowPaused = ref<boolean>(props.showPaused);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      draftCategory.value = props.category;
      draftCycle.value = props.cycle;
      draftShowPaused.value = props.showPaused;
    }
  }
);

function handleReset(): void {
  draftCategory.value = 'all';
  draftCycle.value = 'all';
  draftShowPaused.value = true;
}

function handleApply(): void {
  emit('apply', {
    category: draftCategory.value,
    cycle: draftCycle.value,
    showPaused: draftShowPaused.value,
  });
  emit('close');
}

function handleKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div
    class="filter-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="filter-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="filter-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />

    <header class="sheet-header">
      <h2 id="filter-sheet-title" class="sheet-title">筛选订阅账单</h2>
      <button
        type="button"
        class="sheet-close-btn"
        aria-label="关闭筛选抽屉"
        :tabindex="open ? 0 : -1"
        @click="emit('close')"
      >
        <ServiceGlyph name="close" :size="20" />
      </button>
    </header>

    <div class="filter-body">
      <div class="filter-group">
        <span class="filter-label">分类范围</span>
        <div class="chip-grid" role="radiogroup" aria-label="按分类筛选">
          <button
            type="button"
            role="radio"
            class="filter-chip"
            :class="{ 'is-selected': draftCategory === 'all' }"
            :aria-checked="draftCategory === 'all'"
            :tabindex="open ? 0 : -1"
            @click="draftCategory = 'all'"
          >
            <span class="filter-chip__label">全部分类</span>
          </button>
          <button
            v-for="cat in CATEGORY_LIST"
            :key="cat"
            type="button"
            role="radio"
            class="filter-chip"
            :class="{ 'is-selected': draftCategory === cat }"
            :aria-checked="draftCategory === cat"
            :tabindex="open ? 0 : -1"
            @click="draftCategory = cat"
          >
            <span class="filter-chip__label">{{ CATEGORY_META[cat].label }}</span>
          </button>
        </div>
      </div>

      <div class="filter-group">
        <span class="filter-label">计费周期</span>
        <div class="chip-row" role="radiogroup" aria-label="按周期筛选">
          <button
            type="button"
            role="radio"
            class="filter-chip"
            :class="{ 'is-selected': draftCycle === 'all' }"
            :aria-checked="draftCycle === 'all'"
            :tabindex="open ? 0 : -1"
            @click="draftCycle = 'all'"
          >
            <span class="filter-chip__label">全部周期</span>
          </button>
          <button
            type="button"
            role="radio"
            class="filter-chip"
            :class="{ 'is-selected': draftCycle === 'monthly' }"
            :aria-checked="draftCycle === 'monthly'"
            :tabindex="open ? 0 : -1"
            @click="draftCycle = 'monthly'"
          >
            <span class="filter-chip__label">仅月付</span>
          </button>
          <button
            type="button"
            role="radio"
            class="filter-chip"
            :class="{ 'is-selected': draftCycle === 'yearly' }"
            :aria-checked="draftCycle === 'yearly'"
            :tabindex="open ? 0 : -1"
            @click="draftCycle = 'yearly'"
          >
            <span class="filter-chip__label">仅年付</span>
          </button>
        </div>
      </div>

      <div class="filter-toggle-row">
        <div class="filter-toggle-text">
          <span class="filter-toggle-title">显示已暂停订阅</span>
          <span class="filter-toggle-hint">便于随时恢复或核对停用记录</span>
        </div>
        <button
          type="button"
          role="switch"
          class="tactile-switch"
          :class="{ 'is-on': draftShowPaused }"
          :aria-checked="draftShowPaused"
          aria-label="显示已暂停订阅"
          :tabindex="open ? 0 : -1"
          @click="draftShowPaused = !draftShowPaused"
        >
          <span class="tactile-switch__track" aria-hidden="true">
            <span class="tactile-switch__thumb" />
          </span>
        </button>
      </div>

      <div class="sheet-footer">
        <button
          type="button"
          class="btn-secondary"
          :tabindex="open ? 0 : -1"
          @click="handleReset"
        >
          重置
        </button>
        <button
          type="button"
          class="btn-primary"
          :tabindex="open ? 0 : -1"
          @click="handleApply"
        >
          应用筛选
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.filter-backdrop {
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

.filter-backdrop.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.filter-sheet {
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
  border-radius: var(--radius-sheet) var(--radius-sheet) 0 0;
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

.filter-sheet.is-open {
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
  .filter-sheet,
  .filter-sheet.is-open {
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

.sheet-title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
}

.sheet-close-btn {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-pill);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary);
  background-color: var(--color-surface-subtle);
  flex-shrink: 0;
  transition: transform var(--motion-press) var(--ease-press);
}

.sheet-close-btn:active {
  transform: scale(var(--scale-press));
}

.filter-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.filter-label {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
}

.chip-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
}

.chip-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
}

.filter-chip {
  min-height: 44px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-secondary);
  font-size: var(--type-caption);
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  transition:
    transform var(--motion-press) var(--ease-press),
    border-color var(--motion-micro) var(--ease-enter),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.filter-chip:active {
  transform: scale(var(--scale-press));
}

.filter-chip.is-selected {
  border-color: var(--color-brand-primary);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
  font-weight: 600;
}

.filter-chip__label {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.filter-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-subtle);
}

.filter-toggle-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.filter-toggle-title {
  font-size: var(--type-body);
  font-weight: 500;
  color: var(--color-text-primary);
}

.filter-toggle-hint {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
}

.tactile-switch {
  min-width: 52px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tactile-switch__track {
  width: 52px;
  height: 32px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background-color: var(--color-border-subtle);
  display: flex;
  align-items: center;
  transition: background-color var(--motion-micro) var(--ease-enter);
}

.tactile-switch.is-on .tactile-switch__track {
  background-color: var(--color-brand-primary);
}

.tactile-switch__thumb {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  box-shadow: var(--shadow-seg-active);
  transform: translateX(0);
  transition: transform var(--motion-micro) var(--ease-enter);
}

.tactile-switch.is-on .tactile-switch__thumb {
  transform: translateX(20px);
}

.sheet-footer {
  display: grid;
  grid-template-columns: 1fr 1.6fr;
  gap: var(--space-3);
}
</style>
