<script setup lang="ts">
import {
  CATEGORY_META,
  formatCompactPrice,
  formatCurrency,
  type SubscriptionItem,
} from '../data/subscriptions';
import ServiceGlyph from '../components/ServiceGlyph.vue';

defineProps<{
  upcoming7: readonly SubscriptionItem[];
  upcoming30: readonly SubscriptionItem[];
  upcoming7Total: number;
}>();

const emit = defineEmits<{
  'mark-paid': [id: string];
  'open-add': [];
}>();
</script>

<template>
  <div class="upcoming-view">
    <header class="page-header">
      <h1 class="page-title">即将续费</h1>
      <p class="page-subtitle">提前掌握扣款节奏，避免忘记取消不需要的订阅</p>
    </header>

    <section class="summary-card" aria-label="未来 7 天续费汇总">
      <div class="summary-card__top">
        <span class="summary-card__label">未来 7 天预计扣款</span>
        <span
          class="summary-card__pill tabular-nums"
          :class="upcoming7.length > 0 ? 'pill-warning' : 'pill-success'"
        >
          {{ upcoming7.length > 0 ? `${upcoming7.length} 项待扣款` : '近期无扣款' }}
        </span>
      </div>
      <p class="summary-card__metric tabular-nums">{{ formatCurrency(upcoming7Total) }}</p>
      <p class="summary-card__hint">
        点击任意条目的「标记已付」，即可将下次续费日自动顺延一个账单周期。
      </p>
    </section>

    <section v-if="upcoming7.length > 0" class="group-section" aria-labelledby="u7-heading">
      <div class="section-header">
        <h2 id="u7-heading" class="section-title">7 天内即将扣款</h2>
        <span class="section-count tabular-nums">{{ upcoming7.length }} 项</span>
      </div>

      <ul class="grouped-card">
        <li v-for="item in upcoming7" :key="item.id" class="timeline-row">
          <div class="timeline-row__main">
            <span class="timeline-row__icon" :class="`tone-${item.tone}`" aria-hidden="true">
              <ServiceGlyph :name="item.glyph" :size="20" />
            </span>

            <div class="timeline-row__info">
              <p class="timeline-row__name">{{ item.name }}</p>
              <div class="timeline-row__meta">
                <span class="timeline-row__countdown">{{ item.nextRenewalDays }}天后</span>
                <span class="timeline-row__date tabular-nums">{{ item.renewalDateLabel }}</span>
              </div>
            </div>

            <div class="timeline-row__right">
              <span class="timeline-row__price tabular-nums">
                {{ formatCompactPrice(item.price) }}
              </span>
              <button
                type="button"
                class="mark-paid-btn"
                @click="emit('mark-paid', item.id)"
              >
                <ServiceGlyph name="check" :size="14" />
                <span class="mark-paid-btn__label">标记已付</span>
              </button>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section v-if="upcoming30.length > 0" class="group-section" aria-labelledby="u30-heading">
      <div class="section-header">
        <h2 id="u30-heading" class="section-title">30 天内续费计划</h2>
        <span class="section-count tabular-nums">{{ upcoming30.length }} 项</span>
      </div>

      <ul class="grouped-card">
        <li v-for="item in upcoming30" :key="item.id" class="timeline-row">
          <div class="timeline-row__main">
            <span class="timeline-row__icon" :class="`tone-${item.tone}`" aria-hidden="true">
              <ServiceGlyph :name="item.glyph" :size="20" />
            </span>

            <div class="timeline-row__info">
              <p class="timeline-row__name">{{ item.name }}</p>
              <div class="timeline-row__meta">
                <span class="timeline-row__cat">{{ CATEGORY_META[item.category].label }}</span>
                <span class="timeline-row__date tabular-nums">{{ item.renewalDateLabel }}</span>
              </div>
            </div>

            <div class="timeline-row__right">
              <span class="timeline-row__price tabular-nums">
                {{ formatCompactPrice(item.price) }}
              </span>
              <span class="timeline-row__cycle">
                {{ item.cycle === 'yearly' ? '按年续费' : '按月续费' }}
              </span>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section
      v-if="upcoming7.length === 0 && upcoming30.length === 0"
      class="empty-card"
      aria-label="暂无即将续费项目"
    >
      <h2 class="empty-card__title">未来 30 天暂无扣款计划</h2>
      <p class="empty-card__desc">你的所有生效订阅均在更远周期内，或尚未添加新订阅。</p>
      <button type="button" class="btn-primary" @click="emit('open-add')">
        <ServiceGlyph name="plus" :size="18" />
        <span>添加订阅</span>
      </button>
    </section>
  </div>
</template>

<style scoped>
.upcoming-view {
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

.summary-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.summary-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.summary-card__label {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-secondary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-card__pill {
  padding: 3px var(--space-3);
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pill-warning {
  background-color: var(--color-semantic-warning-soft);
  color: var(--color-semantic-warning);
}

.pill-success {
  background-color: var(--color-semantic-success-soft);
  color: var(--color-semantic-success);
}

.summary-card__metric {
  font-family: var(--font-display);
  font-size: var(--type-hero-metric);
  font-weight: 700;
  line-height: 1.15;
  min-height: 39px;
  letter-spacing: -0.025em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.summary-card__hint {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.5;
  min-height: 20px;
  overflow-wrap: anywhere;
}

.group-section {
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
  overflow-wrap: anywhere;
}

.section-count {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
}

.grouped-card {
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-hairline);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.timeline-row + .timeline-row::before {
  content: '';
  display: block;
  height: 1px;
  margin-left: 68px;
  margin-right: var(--space-4);
  background-color: var(--color-border-subtle);
}

.timeline-row__main {
  padding: var(--space-3) var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.timeline-row__icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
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

.timeline-row__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.timeline-row__name {
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-row__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.timeline-row__countdown {
  font-size: 12px;
  font-weight: 600;
  padding: 2px var(--space-2);
  border-radius: var(--radius-pill);
  background-color: var(--color-semantic-warning-soft);
  color: var(--color-semantic-warning);
  flex-shrink: 0;
}

.timeline-row__cat,
.timeline-row__date {
  font-size: var(--type-caption);
  color: var(--color-text-muted);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-row__right {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.timeline-row__price {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-row__cycle {
  font-size: 12px;
  color: var(--color-text-muted);
  white-space: nowrap;
}

.mark-paid-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-subtle);
  color: var(--color-brand-ink);
  font-size: 12px;
  font-weight: 600;
  max-width: 120px;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.mark-paid-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .mark-paid-btn:hover {
    background-color: var(--color-brand-soft);
  }
}

.mark-paid-btn__label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

.empty-card__title {
  font-size: var(--type-section);
  font-weight: 600;
  color: var(--color-text-primary);
}

.empty-card__desc {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
</style>
