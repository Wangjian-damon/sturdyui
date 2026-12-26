<script setup lang="ts">
export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
}

defineProps<{
  modelValue: string;
  options: readonly SegmentedOption[];
  groupLabel: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();
</script>

<template>
  <div class="segmented-control" role="radiogroup" :aria-label="groupLabel">
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      role="radio"
      class="segmented-control__item"
      :class="{ 'is-active': modelValue === opt.value }"
      :aria-checked="modelValue === opt.value"
      @click="emit('update:modelValue', opt.value)"
    >
      <span class="segmented-control__label">{{ opt.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.segmented-control {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-subtle);
  border: 1px solid var(--color-border-hairline);
}

.segmented-control__item {
  min-width: 0;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: calc(var(--radius-md) - 2px);
  color: var(--color-text-secondary);
  font-size: var(--type-body);
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    transform var(--motion-press) var(--ease-press),
    color var(--motion-micro) var(--ease-enter),
    background-color var(--motion-micro) var(--ease-enter);
}

.segmented-control__item:active {
  transform: scale(var(--scale-press));
}

.segmented-control__item.is-active {
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-weight: 600;
  box-shadow: var(--shadow-seg-active);
}

.segmented-control__label {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .segmented-control__item:hover:not(.is-active) {
    color: var(--color-text-primary);
  }
}
</style>
