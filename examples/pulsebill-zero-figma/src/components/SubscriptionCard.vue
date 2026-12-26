<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  CATEGORY_META,
  formatCompactPrice,
  formatCurrency,
  monthlyEquivalent,
  type SubscriptionItem,
} from '../data/subscriptions';
import ServiceGlyph from './ServiceGlyph.vue';

const props = defineProps<{
  item: SubscriptionItem;
  expanded: boolean;
}>();

const emit = defineEmits<{
  toggle: [id: string];
  'toggle-pause': [id: string];
  delete: [id: string];
}>();

const confirmingDelete = ref(false);

watch(
  () => props.expanded,
  (isOpen) => {
    if (!isOpen) {
      confirmingDelete.value = false;
    }
  }
);

function renewalBadgeTone(item: SubscriptionItem): 'warning' | 'muted' | 'neutral' {
  if (item.status === 'paused') return 'muted';
  if (item.nextRenewalDays <= 7) return 'warning';
  return 'neutral';
}

function renewalSummaryText(item: SubscriptionItem): string {
  if (item.status === 'paused') return '已暂停';
  if (item.nextRenewalDays <= 7) return `${item.nextRenewalDays}天后续费`;
  return `${item.renewalDateLabel}续费`;
}
</script>

<template>
  <li class="sub-row" :class="{ 'is-expanded': expanded, 'is-paused': item.status === 'paused' }">
    <button
      type="button"
      class="sub-row__trigger"
      :aria-expanded="expanded"
      :aria-controls="`sub-detail-${item.id}`"
      @click="emit('toggle', item.id)"
    >
      <span class="sub-row__icon" :class="`tone-${item.tone}`" aria-hidden="true">
        <ServiceGlyph :name="item.glyph" :size="20" />
      </span>

      <span class="sub-row__info">
        <span class="sub-row__name">{{ item.name }}</span>
        <span class="sub-row__meta">
          <span class="sub-row__category">{{ CATEGORY_META[item.category].label }}</span>
          <span class="sub-row__badge" :class="`badge-${renewalBadgeTone(item)}`">
            {{ renewalSummaryText(item) }}
          </span>
        </span>
      </span>

      <span class="sub-row__trailing">
        <span class="sub-row__price tabular-nums">
          {{ formatCompactPrice(item.price) }}
          <span class="sub-row__unit">/{{ item.cycle === 'yearly' ? '年' : '月' }}</span>
        </span>
        <span class="sub-row__chevron" aria-hidden="true">
          <ServiceGlyph name="chevron" :size="16" />
        </span>
      </span>
    </button>

    <div
      :id="`sub-detail-${item.id}`"
      class="sub-row__collapse"
      :aria-hidden="!expanded"
      :inert="!expanded"
    >
      <div class="sub-row__collapse-inner">
        <div class="sub-row__detail">
          <div class="sub-row__facts">
            <div class="sub-row__fact">
              <span class="sub-row__fact-label">月均折算</span>
              <span class="sub-row__fact-value tabular-nums">
                {{ formatCurrency(monthlyEquivalent(item)) }}
              </span>
            </div>
            <div class="sub-row__fact">
              <span class="sub-row__fact-label">下次扣款</span>
              <span class="sub-row__fact-value tabular-nums">
                {{ item.status === 'paused' ? '已关闭自动续费' : item.renewalDateLabel }}
              </span>
            </div>
          </div>

          <p class="sub-row__note">{{ item.note }}</p>

          <div class="sub-row__actions">
            <button
              type="button"
              class="sub-row__action-btn"
              :tabindex="expanded ? 0 : -1"
              @click="emit('toggle-pause', item.id)"
            >
              <ServiceGlyph :name="item.status === 'paused' ? 'play' : 'pause'" :size="16" />
              <span class="sub-row__action-label">
                {{ item.status === 'paused' ? '恢复续费' : '暂停续费' }}
              </span>
            </button>

            <div class="sub-row__danger-zone">
              <template v-if="confirmingDelete">
                <button
                  type="button"
                  class="sub-row__cancel-btn"
                  :tabindex="expanded ? 0 : -1"
                  @click="confirmingDelete = false"
                >
                  <span class="sub-row__action-label">取消</span>
                </button>
                <button
                  type="button"
                  class="sub-row__confirm-delete-btn"
                  :tabindex="expanded ? 0 : -1"
                  @click="emit('delete', item.id)"
                >
                  <span class="sub-row__action-label">确认删除</span>
                </button>
              </template>
              <button
                v-else
                type="button"
                class="sub-row__delete-btn"
                :tabindex="expanded ? 0 : -1"
                @click="confirmingDelete = true"
              >
                <ServiceGlyph name="trash" :size="15" />
                <span class="sub-row__action-label">删除</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </li>
</template>

<style scoped>
.sub-row {
  position: relative;
}

.sub-row + .sub-row::before {
  content: '';
  display: block;
  height: 1px;
  margin-left: 68px;
  margin-right: var(--space-4);
  background-color: var(--color-border-subtle);
}

.sub-row__trigger {
  width: 100%;
  min-height: 68px;
  padding: var(--space-3) var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  text-align: left;
  transition:
    background-color var(--motion-micro) var(--ease-enter),
    transform var(--motion-press) var(--ease-press);
}

.sub-row__trigger:active {
  background-color: var(--color-surface-pressed);
}

@media (hover: hover) {
  .sub-row__trigger:hover {
    background-color: var(--color-surface-subtle);
  }
}

.sub-row__icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.tone-brand {
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
}

.tone-success {
  background-color: var(--color-semantic-success-soft);
  color: var(--color-semantic-success);
}

.tone-warning {
  background-color: var(--color-semantic-warning-soft);
  color: var(--color-semantic-warning);
}

.tone-neutral {
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
}

.is-paused .sub-row__icon {
  opacity: 0.65;
}

.sub-row__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.sub-row__name {
  display: block;
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-paused .sub-row__name {
  color: var(--color-text-secondary);
}

.sub-row__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.sub-row__category {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub-row__badge {
  font-size: 12px;
  line-height: 1.3;
  font-weight: 500;
  padding: 2px var(--space-2);
  border-radius: var(--radius-pill);
  flex-shrink: 0;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge-warning {
  background-color: var(--color-semantic-warning-soft);
  color: var(--color-semantic-warning);
}

.badge-neutral {
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
}

.badge-muted {
  background-color: var(--color-surface-subtle);
  color: var(--color-text-muted);
}

.sub-row__trailing {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.sub-row__price {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-paused .sub-row__price {
  color: var(--color-text-muted);
}

.sub-row__unit {
  font-size: var(--type-caption);
  font-weight: 400;
  color: var(--color-text-muted);
}

.sub-row__chevron {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-muted);
  transform: rotate(0deg);
  transition: transform var(--motion-micro) var(--ease-enter);
}

.is-expanded .sub-row__chevron {
  transform: rotate(90deg);
  color: var(--color-brand-primary);
}

/* Smooth grid-template-rows disclosure (MOTION.md §2) */
.sub-row__collapse {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--motion-exit) var(--ease-exit);
}

.is-expanded .sub-row__collapse {
  grid-template-rows: 1fr;
  transition: grid-template-rows var(--motion-panel) var(--ease-move);
}

.sub-row__collapse-inner {
  min-height: 0;
  overflow: hidden;
  opacity: 0;
  visibility: hidden;
  transition:
    opacity var(--motion-exit) var(--ease-exit),
    visibility 0s var(--ease-exit) var(--motion-exit);
}

.is-expanded .sub-row__collapse-inner {
  opacity: 1;
  visibility: visible;
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.sub-row__detail {
  padding: 0 var(--space-4) var(--space-4) var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sub-row__facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-subtle);
}

.sub-row__fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sub-row__fact-label {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
}

.sub-row__fact-value {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub-row__note {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.sub-row__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.sub-row__action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 500;
  max-width: 100%;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.sub-row__action-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .sub-row__action-btn:hover {
    background-color: var(--color-surface-subtle);
  }
}

.sub-row__danger-zone {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
}

.sub-row__delete-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  color: var(--color-semantic-danger);
  font-size: var(--type-caption);
  font-weight: 500;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.sub-row__delete-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .sub-row__delete-btn:hover {
    background-color: var(--color-semantic-danger-soft);
  }
}

.sub-row__cancel-btn {
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  color: var(--color-text-secondary);
  font-size: var(--type-caption);
  font-weight: 500;
}

.sub-row__confirm-delete-btn {
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-semantic-danger);
  color: var(--color-on-brand);
  font-size: var(--type-caption);
  font-weight: 600;
}

.sub-row__action-label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
