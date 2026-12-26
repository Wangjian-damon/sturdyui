<script setup lang="ts">
import { computed } from 'vue';
import { formatCurrency } from '../data/subscriptions';
import type { CategoryBreakdownEntry } from '../stores/subscriptions';

const props = defineProps<{
  monthlyTotal: number;
  monthlyBudget: number;
  budgetUsageRatio: number;
  budgetRemaining: number;
  pausedAnnualSavings: number;
  pausedCount: number;
  breakdown: readonly CategoryBreakdownEntry[];
}>();

const emit = defineEmits<{
  'set-budget': [amount: number];
}>();

const budgetPresets = [150, 260, 400, 600] as const;

const usagePercent = computed(() =>
  props.monthlyBudget > 0 ? Math.round((props.monthlyTotal / props.monthlyBudget) * 100) : 0
);

const budgetTone = computed<'success' | 'warning' | 'danger'>(() => {
  if (usagePercent.value > 100) return 'danger';
  if (usagePercent.value >= 80) return 'warning';
  return 'success';
});
</script>

<template>
  <div class="insights-view">
    <header class="page-header">
      <h1 class="page-title">预算统计</h1>
      <p class="page-subtitle">按分类拆解周期支出，稳住每月固定开销边界</p>
    </header>

    <section class="budget-card" aria-label="月度订阅预算水位">
      <div class="budget-card__top">
        <span class="budget-card__label">本月预算占用</span>
        <span class="budget-card__pill tabular-nums" :class="`tone-${budgetTone}`">
          已用 {{ usagePercent }}%
        </span>
      </div>

      <div class="budget-card__numbers">
        <span class="budget-card__actual tabular-nums">{{ formatCurrency(monthlyTotal) }}</span>
        <span class="budget-card__cap tabular-nums">/ 上限 ¥{{ monthlyBudget }}</span>
      </div>

      <div class="meter-track" role="progressbar" :aria-valuenow="usagePercent" aria-valuemin="0" aria-valuemax="100" aria-label="月度预算使用比例">
        <div
          class="meter-fill"
          :class="`fill-${budgetTone}`"
          :style="{ transform: `scaleX(${Math.max(0.02, budgetUsageRatio)})` }"
        />
      </div>

      <p class="budget-card__hint tabular-nums">
        {{
          budgetRemaining >= 0
            ? `距离月度上限还可支配 ${formatCurrency(budgetRemaining)}`
            : `已超出月度预算 ${formatCurrency(Math.abs(budgetRemaining))}，建议排查低频订阅`
        }}
      </p>

      <div class="budget-presets">
        <span class="budget-presets__label">快速调整月度上限</span>
        <div class="budget-presets__grid" role="radiogroup" aria-label="月度预算档位">
          <button
            v-for="preset in budgetPresets"
            :key="preset"
            type="button"
            role="radio"
            class="preset-chip tabular-nums"
            :class="{ 'is-selected': monthlyBudget === preset }"
            :aria-checked="monthlyBudget === preset"
            @click="emit('set-budget', preset)"
          >
            <span class="preset-chip__label">¥{{ preset }}</span>
          </button>
        </div>
      </div>
    </section>

    <section class="breakdown-section" aria-labelledby="cat-breakdown-heading">
      <div class="section-header">
        <h2 id="cat-breakdown-heading" class="section-title">分类月均占比</h2>
        <span class="section-count tabular-nums">{{ breakdown.length }} 个分类</span>
      </div>

      <div v-if="breakdown.length === 0" class="card-block">
        <p class="empty-text">暂无生效订阅数据，添加后将自动汇总各分类占比。</p>
      </div>

      <ul v-else class="card-block breakdown-list">
        <li v-for="entry in breakdown" :key="entry.category" class="breakdown-item">
          <div class="breakdown-item__row">
            <span class="breakdown-item__name">
              {{ entry.label }}
              <span class="breakdown-item__count tabular-nums">({{ entry.count }})</span>
            </span>
            <span class="breakdown-item__amount tabular-nums">
              {{ formatCurrency(entry.monthlyAmount) }}
              <span class="breakdown-item__pct">
                {{ Math.round(entry.shareRatio * 100) }}%
              </span>
            </span>
          </div>
          <div class="meter-track">
            <div
              class="meter-fill"
              :class="`bar-${entry.tone}`"
              :style="{ transform: `scaleX(${Math.max(0.03, entry.shareRatio)})` }"
            />
          </div>
        </li>
      </ul>
    </section>

    <section class="savings-card" aria-label="暂停续费节省统计">
      <div class="savings-card__row">
        <div class="savings-card__info">
          <h2 class="savings-card__title">暂停续费已帮你节省</h2>
          <p class="savings-card__desc">
            当前已暂停 {{ pausedCount }} 项非必要订阅，避免静默自动扣款
          </p>
        </div>
        <div class="savings-card__value tabular-nums">
          {{ formatCurrency(pausedAnnualSavings) }}
          <span class="savings-card__unit">/年</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.insights-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.page-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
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
  overflow-wrap: anywhere;
}

.budget-card,
.card-block,
.savings-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  box-shadow: var(--shadow-card);
}

.budget-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.budget-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.budget-card__label {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-secondary);
}

.budget-card__pill {
  padding: 3px var(--space-3);
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  white-space: nowrap;
}

.tone-success {
  background-color: var(--color-semantic-success-soft);
  color: var(--color-semantic-success);
}

.tone-warning {
  background-color: var(--color-semantic-warning-soft);
  color: var(--color-semantic-warning);
}

.tone-danger {
  background-color: var(--color-semantic-danger-soft);
  color: var(--color-semantic-danger);
}

.budget-card__numbers {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: var(--space-2);
  min-height: 39px;
}

.budget-card__actual {
  font-family: var(--font-display);
  font-size: var(--type-hero-metric);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.budget-card__cap {
  font-size: var(--type-body);
  color: var(--color-text-muted);
}

.meter-track {
  width: 100%;
  height: 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  overflow: hidden;
}

.meter-fill {
  width: 100%;
  height: 100%;
  border-radius: var(--radius-pill);
  transform-origin: left center;
  transition: transform var(--motion-panel) var(--ease-move);
}

.fill-success,
.bar-brand {
  background-color: var(--color-brand-primary);
}

.fill-warning,
.bar-warning {
  background-color: var(--color-semantic-warning);
}

.fill-danger {
  background-color: var(--color-semantic-danger);
}

.bar-success {
  background-color: var(--color-semantic-success);
}

.bar-neutral {
  background-color: var(--color-text-secondary);
}

.budget-card__hint {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  min-height: 19px;
  overflow-wrap: anywhere;
}

.budget-presets {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border-subtle);
}

.budget-presets__label {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  min-width: 0;
  overflow-wrap: anywhere;
}

.budget-presets__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-2);
}

.preset-chip {
  min-height: 44px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: var(--type-caption);
  font-weight: 600;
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

.preset-chip:active {
  transform: scale(var(--scale-press));
}

.preset-chip.is-selected {
  border-color: var(--color-brand-primary);
  background-color: var(--color-brand-soft);
  color: var(--color-brand-ink);
}

.preset-chip__label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.breakdown-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-1);
}

.section-title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.section-count {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
}

.breakdown-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.breakdown-item {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.breakdown-item__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.breakdown-item__name {
  font-size: var(--type-body);
  font-weight: 500;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.breakdown-item__count {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
}

.breakdown-item__amount {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  flex-shrink: 0;
  white-space: nowrap;
}

.breakdown-item__pct {
  margin-left: var(--space-2);
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-muted);
}

.empty-text {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
}

.savings-card__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.savings-card__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.savings-card__title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.savings-card__desc {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.savings-card__value {
  flex-shrink: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  color: var(--color-semantic-success);
  white-space: nowrap;
}

.savings-card__unit {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-muted);
}
</style>
