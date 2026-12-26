<script setup lang="ts">
import { ref } from 'vue';
import AddSubscriptionSheet from './components/AddSubscriptionSheet.vue';
import BottomNav from './components/BottomNav.vue';
import FilterSheet from './components/FilterSheet.vue';
import { useSubscriptionsStore } from './stores/subscriptions';
import InsightsView from './views/InsightsView.vue';
import OverviewView from './views/OverviewView.vue';
import UpcomingView from './views/UpcomingView.vue';

const store = useSubscriptionsStore();
const addSheetOpen = ref(false);
const filterSheetOpen = ref(false);
</script>

<template>
  <div class="app-shell">
    <main class="app-main">
      <OverviewView
        v-if="store.state.activeTab === 'overview'"
        :billing-display="store.state.billingDisplay"
        :monthly-total="store.monthlyTotal.value"
        :yearly-total="store.yearlyTotal.value"
        :active-count="store.activeSubscriptions.value.length"
        :total-count="store.state.subscriptions.length"
        :next-renewal="store.nextRenewalItem.value"
        :active-filter-count="store.activeFilterCount.value"
        :subscriptions="store.filteredSubscriptions.value"
        :expanded-id="store.state.expandedId"
        @update:billing-display="store.setBillingDisplay"
        @open-add="addSheetOpen = true"
        @open-filter="filterSheetOpen = true"
        @reset-filters="store.resetFilters"
        @load-demo="store.loadDemoData"
        @toggle-expand="store.toggleExpand"
        @toggle-pause="store.togglePause"
        @delete="store.deleteSubscription"
      />

      <UpcomingView
        v-else-if="store.state.activeTab === 'upcoming'"
        :upcoming7="store.upcoming7Days.value"
        :upcoming30="store.upcoming30Days.value"
        :upcoming7-total="store.upcoming7Total.value"
        @mark-paid="store.markPaid"
        @open-add="addSheetOpen = true"
      />

      <InsightsView
        v-else
        :monthly-total="store.monthlyTotal.value"
        :monthly-budget="store.state.monthlyBudget"
        :budget-usage-ratio="store.budgetUsageRatio.value"
        :budget-remaining="store.budgetRemaining.value"
        :paused-annual-savings="store.pausedAnnualSavings.value"
        :paused-count="store.pausedSubscriptions.value.length"
        :breakdown="store.categoryBreakdown.value"
        @set-budget="store.setMonthlyBudget"
      />
    </main>

    <BottomNav
      :active-tab="store.state.activeTab"
      :upcoming-badge="store.upcoming7Days.value.length"
      @select="store.setTab"
    />

    <AddSubscriptionSheet
      :open="addSheetOpen"
      @close="addSheetOpen = false"
      @submit="store.addSubscription"
    />

    <FilterSheet
      :open="filterSheetOpen"
      :category="store.state.filterCategory"
      :cycle="store.state.filterCycle"
      :show-paused="store.state.showPaused"
      @close="filterSheetOpen = false"
      @apply="store.applyFilters"
    />

    <div
      class="toast-pill"
      :class="{ 'is-visible': store.state.toastVisible }"
      role="status"
      aria-live="polite"
      :aria-hidden="!store.state.toastVisible"
    >
      <span class="toast-pill__text">{{ store.state.toastMessage }}</span>
    </div>
  </div>
</template>

<style scoped>
.toast-pill {
  position: fixed;
  left: 50%;
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom, 0px) + 16px);
  z-index: 60;
  max-width: calc(var(--shell-max-width) - 32px);
  padding: 10px var(--space-4);
  border-radius: var(--radius-pill);
  background-color: var(--color-text-primary);
  color: var(--color-on-brand);
  font-size: var(--type-caption);
  font-weight: 500;
  box-shadow: var(--shadow-sheet);
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transform: translate3d(-50%, 10px, 0) scale(var(--scale-popover-enter));
  transition:
    opacity var(--motion-exit) var(--ease-exit),
    transform var(--motion-exit) var(--ease-exit),
    visibility 0s var(--ease-exit) var(--motion-exit);
}

.toast-pill.is-visible {
  opacity: 1;
  visibility: visible;
  transform: translate3d(-50%, 0, 0) scale(1);
  transition:
    opacity var(--motion-enter) var(--ease-enter),
    transform var(--motion-enter) var(--ease-enter),
    visibility 0s var(--ease-enter) 0s;
}

.toast-pill__text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .toast-pill,
  .toast-pill.is-visible {
    transform: translate3d(-50%, 0, 0) !important;
  }
}
</style>
