<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  CATEGORY_LIST,
  CATEGORY_META,
  type BillingCycle,
  type SubscriptionCategory,
} from '../data/subscriptions';
import type { NewSubscriptionDraft } from '../stores/subscriptions';
import SegmentedControl from './SegmentedControl.vue';
import ServiceGlyph from './ServiceGlyph.vue';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  submit: [draft: NewSubscriptionDraft];
}>();

const nameInputRef = ref<HTMLInputElement | null>(null);
const name = ref('');
const price = ref('');
const cycle = ref<BillingCycle>('monthly');
const category = ref<SubscriptionCategory>('productivity');
const nextRenewalDays = ref('15');
const note = ref('');

const touched = ref({
  name: false,
  price: false,
  days: false,
});

const cycleOptions = [
  { value: 'monthly', label: '按月计费' },
  { value: 'yearly', label: '按年计费' },
] as const;

const nameError = () => {
  if (!touched.value.name) return '';
  if (!name.value.trim()) return '请输入订阅服务名称，例如 CloudVault。';
  return '';
};

const priceError = () => {
  if (!touched.value.price) return '';
  const parsed = Number(price.value);
  if (!price.value.trim() || !Number.isFinite(parsed) || parsed <= 0) {
    return '请输入大于 0 的扣款金额。';
  }
  return '';
};

const daysError = () => {
  if (!touched.value.days) return '';
  const parsed = Number(nextRenewalDays.value);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 365) {
    return '请输入 1 到 365 之间的续费天数。';
  }
  return '';
};

function resetForm(): void {
  name.value = '';
  price.value = '';
  cycle.value = 'monthly';
  category.value = 'productivity';
  nextRenewalDays.value = '15';
  note.value = '';
  touched.value = { name: false, price: false, days: false };
}

function handleSubmit(): void {
  touched.value = { name: true, price: true, days: true };
  if (nameError() || priceError() || daysError()) {
    if (nameError()) {
      nameInputRef.value?.focus();
    }
    return;
  }
  emit('submit', {
    name: name.value.trim(),
    subtitle: CATEGORY_META[category.value].label,
    category: category.value,
    price: Number(price.value),
    cycle: cycle.value,
    nextRenewalDays: Number(nextRenewalDays.value),
    note: note.value.trim(),
  });
  resetForm();
  emit('close');
}

function handleKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      await nextTick();
      nameInputRef.value?.focus({ preventScroll: true });
    }
  }
);

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div
    class="sheet-backdrop"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    @click="emit('close')"
  />

  <section
    class="add-sheet"
    :class="{ 'is-open': open }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="add-sheet-title"
    :aria-hidden="!open"
    :inert="!open"
  >
    <div class="sheet-handle" aria-hidden="true" />

    <header class="sheet-header">
      <h2 id="add-sheet-title" class="sheet-title">添加周期订阅</h2>
      <button
        type="button"
        class="sheet-close-btn"
        aria-label="关闭添加订阅抽屉"
        :tabindex="open ? 0 : -1"
        @click="emit('close')"
      >
        <ServiceGlyph name="close" :size="20" />
      </button>
    </header>

    <form class="sheet-form" novalidate @submit.prevent="handleSubmit">
      <div class="form-field">
        <label class="form-label" for="pb-sub-name">订阅名称</label>
        <input
          id="pb-sub-name"
          ref="nameInputRef"
          v-model="name"
          type="text"
          class="form-input"
          :class="{ 'is-invalid': Boolean(nameError()) }"
          placeholder="例如：CloudVault 2TB"
          required
          autocomplete="off"
          :aria-invalid="Boolean(nameError())"
          :aria-describedby="nameError() ? 'pb-sub-name-err' : undefined"
          :tabindex="open ? 0 : -1"
          @blur="touched.name = true"
        />
        <p id="pb-sub-name-err" class="form-error" :class="{ 'is-visible': Boolean(nameError()) }" role="status">
          {{ nameError() || ' ' }}
        </p>
      </div>

      <div class="form-row-two">
        <div class="form-field">
          <label class="form-label" for="pb-sub-price">扣款金额（元）</label>
          <input
            id="pb-sub-price"
            v-model="price"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            class="form-input tabular-nums"
            :class="{ 'is-invalid': Boolean(priceError()) }"
            placeholder="28.00"
            required
            :aria-invalid="Boolean(priceError())"
            :aria-describedby="priceError() ? 'pb-sub-price-err' : undefined"
            :tabindex="open ? 0 : -1"
            @blur="touched.price = true"
          />
          <p id="pb-sub-price-err" class="form-error" :class="{ 'is-visible': Boolean(priceError()) }" role="status">
            {{ priceError() || ' ' }}
          </p>
        </div>

        <div class="form-field">
          <label class="form-label" for="pb-sub-days">距离续费（天）</label>
          <input
            id="pb-sub-days"
            v-model="nextRenewalDays"
            type="number"
            inputmode="numeric"
            min="1"
            max="365"
            class="form-input tabular-nums"
            :class="{ 'is-invalid': Boolean(daysError()) }"
            required
            :aria-invalid="Boolean(daysError())"
            :aria-describedby="daysError() ? 'pb-sub-days-err' : undefined"
            :tabindex="open ? 0 : -1"
            @blur="touched.days = true"
          />
          <p id="pb-sub-days-err" class="form-error" :class="{ 'is-visible': Boolean(daysError()) }" role="status">
            {{ daysError() || ' ' }}
          </p>
        </div>
      </div>

      <div class="form-field">
        <span class="form-label">计费周期</span>
        <SegmentedControl
          :model-value="cycle"
          :options="cycleOptions"
          group-label="选择计费周期"
          @update:model-value="(val) => (cycle = val as BillingCycle)"
        />
      </div>

      <div class="form-field">
        <span class="form-label">所属分类</span>
        <div class="category-chips" role="radiogroup" aria-label="选择订阅分类">
          <button
            v-for="cat in CATEGORY_LIST"
            :key="cat"
            type="button"
            role="radio"
            class="category-chip"
            :class="{ 'is-selected': category === cat }"
            :aria-checked="category === cat"
            :tabindex="open ? 0 : -1"
            @click="category = cat"
          >
            <span class="category-chip__label">{{ CATEGORY_META[cat].label }}</span>
          </button>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="pb-sub-note">备注说明（选填）</label>
        <input
          id="pb-sub-note"
          v-model="note"
          type="text"
          class="form-input"
          placeholder="例如：个人共享账号、到期前提醒"
          autocomplete="off"
          :tabindex="open ? 0 : -1"
        />
      </div>

      <div class="sheet-footer">
        <button
          type="button"
          class="btn-secondary sheet-footer__cancel"
          :tabindex="open ? 0 : -1"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          type="submit"
          class="btn-primary sheet-footer__submit"
          :tabindex="open ? 0 : -1"
        >
          保存订阅
        </button>
      </div>
    </form>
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

.add-sheet {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 50;
  width: 100%;
  max-width: var(--shell-max-width);
  max-height: 88dvh;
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

.add-sheet.is-open {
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
  .add-sheet,
  .add-sheet.is-open {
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
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.sheet-close-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .sheet-close-btn:hover {
    background-color: var(--color-surface-pressed);
  }
}

.sheet-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.form-row-two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.form-label {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-secondary);
}

.form-input {
  width: 100%;
  min-height: 44px;
  padding: 10px var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-primary);
  font-size: 16px;
  line-height: 1.4;
  transition:
    border-color var(--motion-micro) var(--ease-enter),
    background-color var(--motion-micro) var(--ease-enter);
}

.form-input:focus {
  background-color: var(--color-surface-card);
  border-color: var(--color-brand-primary);
}

.form-input:focus-visible {
  outline: 2px solid transparent;
  box-shadow: 0 0 0 3px var(--color-focus-ring);
}

.form-input:user-invalid,
.form-input.is-invalid {
  border-color: var(--color-semantic-danger);
  background-color: var(--color-semantic-danger-soft);
}

.form-error {
  min-height: 18px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-semantic-danger);
  visibility: hidden;
}

.form-error.is-visible {
  visibility: visible;
}

.category-chips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
}

.category-chip {
  min-height: 44px;
  padding: 0 var(--space-3);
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

.category-chip:active {
  transform: scale(var(--scale-press));
}

.category-chip.is-selected {
  border-color: var(--color-brand-primary);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
  font-weight: 600;
}

.category-chip__label {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet-footer {
  display: grid;
  grid-template-columns: 1fr 1.6fr;
  gap: var(--space-3);
  margin-top: var(--space-2);
}
</style>
