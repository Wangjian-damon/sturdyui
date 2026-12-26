<script setup lang="ts">
import { computed } from 'vue';
import {
  formatCompactPrice,
  formatCurrency,
  type BillingCycle,
  type SubscriptionItem,
} from '../data/subscriptions';
import SegmentedControl from '../components/SegmentedControl.vue';
import ServiceGlyph from '../components/ServiceGlyph.vue';
import SubscriptionCard from '../components/SubscriptionCard.vue';

const props = defineProps<{
  billingDisplay: BillingCycle;
  monthlyTotal: number;
  yearlyTotal: number;
  activeCount: number;
  totalCount: number;
  nextRenewal: SubscriptionItem | null;
  activeFilterCount: number;
  subscriptions: readonly SubscriptionItem[];
  expandedId: string | null;
}>();

const emit = defineEmits<{
  'update:billingDisplay': [cycle: BillingCycle];
  'open-add': [];
  'open-filter': [];
  'reset-filters': [];
  'load-demo': [];
  'toggle-expand': [id: string];
  'toggle-pause': [id: string];
  delete: [id: string];
}>();

const displayOptions = [
  { value: 'monthly', label: '月度折算' },
  { value: 'yearly', label: '年度总计' },
] as const;

const heroTotalText = computed(() =>
  formatCurrency(props.billingDisplay === 'yearly' ? props.yearlyTotal : props.monthlyTotal)
);

const heroLabelText = computed(() =>
  props.billingDisplay === 'yearly' ? '预计全年周期订阅支出' : '预计每月周期订阅支出'
);
</script>

<template>
  <div class="overview-view">
    <header class="page-header">
      <div class="page-header__title-group">
        <h1 class="page-title">轻订账单</h1>
        <p class="page-subtitle">PulseBill 个人周期订阅管家</p>
      </div>
      <button
        type="button"
        class="filter-trigger-btn"
        :class="{ 'has-filter': activeFilterCount > 0 }"
        aria-label="打开筛选条件"
        @click="emit('open-filter')"
      >
        <ServiceGlyph name="filter" :size="18" />
        <span class="filter-trigger-btn__label">
          {{ activeFilterCount > 0 ? `筛选 (${activeFilterCount})` : '筛选' }}
        </span>
      </button>
    </header>

    <section class="hero-card" aria-label="订阅支出总览">
      <div class="hero-card__summary">
        <div class="hero-card__top">
          <span class="hero-card__label">{{ heroLabelText }}</span>
          <span class="hero-card__pill tabular-nums">{{ activeCount }} 项生效中</span>
        </div>

        <p class="hero-card__metric tabular-nums">{{ heroTotalText }}</p>

        <p v-if="nextRenewal" class="hero-card__renewal">
          最近扣款：{{ nextRenewal.name }}（{{ nextRenewal.nextRenewalDays }}天后扣款
          <span class="tabular-nums">{{ formatCompactPrice(nextRenewal.price) }}</span>）
        </p>
        <p v-else class="hero-card__renewal">
          暂无即将到期的周期扣款，点击下方即可开始记录
        </p>
      </div>

      <SegmentedControl
        :model-value="billingDisplay"
        :options="displayOptions"
        group-label="切换月度或年度账单视图"
        @update:model-value="(val) => emit('update:billingDisplay', val as BillingCycle)"
      />

      <button
        type="button"
        class="btn-primary add-sub-trigger-btn"
        @click="emit('open-add')"
      >
        <ServiceGlyph name="plus" :size="18" />
        <span>添加订阅</span>
      </button>
    </section>

    <section class="list-section" aria-labelledby="sub-list-heading">
      <div class="section-header">
        <h2 id="sub-list-heading" class="section-title">订阅清单</h2>
        <div class="section-header__right">
          <button
            v-if="activeFilterCount > 0"
            type="button"
            class="clear-filter-btn"
            @click="emit('reset-filters')"
          >
            清除筛选
          </button>
          <span class="section-count tabular-nums">共 {{ subscriptions.length }} 项</span>
        </div>
      </div>

      <div v-if="totalCount === 0" class="empty-card">
        <span class="empty-card__icon" aria-hidden="true">
          <ServiceGlyph name="overview" :size="24" />
        </span>
        <h3 class="empty-card__title">还没有记录任何周期订阅</h3>
        <p class="empty-card__desc">
          把云存储、音乐会员与工具订阅统一收进这里，到期前清晰掌握每一笔固定开销。
        </p>
        <div class="empty-card__actions">
          <button type="button" class="btn-secondary" @click="emit('load-demo')">
            <ServiceGlyph name="refresh" :size="16" />
            <span>载入示例账单</span>
          </button>
        </div>
      </div>

      <div v-else-if="subscriptions.length === 0" class="empty-card">
        <h3 class="empty-card__title">没有符合当前条件的订阅</h3>
        <p class="empty-card__desc">调整分类或计费周期筛选即可查看全部记录。</p>
        <div class="empty-card__actions">
          <button type="button" class="btn-secondary" @click="emit('reset-filters')">
            重置筛选条件
          </button>
        </div>
      </div>

      <ul v-else class="grouped-card">
        <SubscriptionCard
          v-for="item in subscriptions"
          :key="item.id"
          :item="item"
          :expanded="expandedId === item.id"
          @toggle="emit('toggle-expand', $event)"
          @toggle-pause="emit('toggle-pause', $event)"
          @delete="emit('delete', $event)"
        />
      </ul>
    </section>
  </div>
</template>

<style scoped>
.overview-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.page-header__title-group {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.page-title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
  min-width: 0;
}

.page-subtitle {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.filter-trigger-btn {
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
  font-weight: 600;
  flex-shrink: 0;
  max-width: 140px;
  transition:
    transform var(--motion-press) var(--ease-press),
    border-color var(--motion-micro) var(--ease-enter),
    background-color var(--motion-micro) var(--ease-enter);
}

.filter-trigger-btn:active {
  transform: scale(var(--scale-press));
}

.filter-trigger-btn.has-filter {
  border-color: var(--color-brand-primary);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
}

.filter-trigger-btn__label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .filter-trigger-btn:hover {
    background-color: var(--color-surface-subtle);
  }
}

.hero-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.hero-card__summary {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.hero-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.hero-card__label {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-secondary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-card__pill {
  padding: 3px var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-card__metric {
  font-family: var(--font-display);
  font-size: var(--type-hero-metric);
  font-weight: 700;
  line-height: 1.15;
  min-height: 39px;
  letter-spacing: -0.025em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.hero-card__renewal {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.45;
  min-height: 19px;
  overflow-wrap: anywhere;
}

.add-sub-trigger-btn {
  width: 100%;
  min-height: 48px;
}

.list-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 0 var(--space-1);
}

.section-title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.section-header__right {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-shrink: 0;
}

.clear-filter-btn {
  min-height: 44px;
  padding: 0 var(--space-2);
  color: var(--color-brand-primary);
  font-size: var(--type-caption);
  font-weight: 600;
}

.section-count {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  white-space: nowrap;
}

.grouped-card {
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.empty-card {
  padding: var(--space-6) var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.empty-card__icon {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-card__title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.empty-card__desc {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.empty-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
}
</style>
