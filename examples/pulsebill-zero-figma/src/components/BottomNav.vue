<script setup lang="ts">
import type { TabId } from '../data/subscriptions';
import ServiceGlyph, { type UiIconName } from './ServiceGlyph.vue';

defineProps<{
  activeTab: TabId;
  upcomingBadge: number;
}>();

const emit = defineEmits<{
  select: [tab: TabId];
}>();

const items: ReadonlyArray<{ id: TabId; label: string; icon: UiIconName }> = [
  { id: 'overview', label: '总览', icon: 'overview' },
  { id: 'upcoming', label: '即将续费', icon: 'calendar' },
  { id: 'insights', label: '预算统计', icon: 'chart' },
];
</script>

<template>
  <nav class="bottom-nav" aria-label="主导航">
    <button
      v-for="tab in items"
      :key="tab.id"
      type="button"
      class="bottom-nav__item"
      :class="{ 'is-active': activeTab === tab.id }"
      :aria-current="activeTab === tab.id ? 'page' : undefined"
      @click="emit('select', tab.id)"
    >
      <span class="bottom-nav__icon-wrap">
        <ServiceGlyph :name="tab.icon" :size="20" />
        <span
          v-if="tab.id === 'upcoming' && upcomingBadge > 0"
          class="bottom-nav__badge tabular-nums"
          :aria-label="`${upcomingBadge} 项近期续费`"
        >
          {{ upcomingBadge }}
        </span>
      </span>
      <span class="bottom-nav__label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 30;
  transform: translateX(-50%);
  width: 100%;
  max-width: var(--shell-max-width);
  min-height: calc(var(--nav-height) + env(safe-area-inset-bottom, 0px));
  padding: var(--space-1) var(--space-2) calc(var(--space-1) + env(safe-area-inset-bottom, 0px));
  background-color: var(--color-surface-card);
  border-top: 1px solid var(--color-border-hairline);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
}

.bottom-nav__item {
  min-height: 52px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  transition:
    color var(--motion-micro) var(--ease-enter),
    transform var(--motion-press) var(--ease-press);
}

.bottom-nav__item:active {
  transform: scale(var(--scale-press));
}

.bottom-nav__item.is-active {
  color: var(--color-brand-primary);
}

.bottom-nav__icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
}

.bottom-nav__badge {
  position: absolute;
  top: -4px;
  left: 24px;
  min-width: 17px;
  max-width: 34px;
  height: 17px;
  padding: 0 4px;
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
  font-size: 11px;
  font-weight: 600;
  line-height: 17px;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bottom-nav__label {
  display: block;
  max-width: 100%;
  padding: 0 var(--space-1);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bottom-nav__item.is-active .bottom-nav__label {
  font-weight: 600;
}

@media (hover: hover) {
  .bottom-nav__item:hover:not(.is-active) {
    color: var(--color-text-secondary);
  }
}
</style>
