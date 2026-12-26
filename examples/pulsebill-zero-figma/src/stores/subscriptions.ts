import { computed, reactive } from 'vue';
import {
  CATEGORY_LIST,
  CATEGORY_META,
  DEFAULT_SUBSCRIPTIONS,
  monthlyEquivalent,
  yearlyEquivalent,
  type BillingCycle,
  type GlyphId,
  type SubscriptionCategory,
  type SubscriptionItem,
  type TabId,
} from '../data/subscriptions';

const STORAGE_KEY = 'pulsebill.zero-figma.v1';

interface PersistedPayload {
  subscriptions: SubscriptionItem[];
  monthlyBudget: number;
}

function readInitialQuery(): { tab: TabId; forceEmpty: boolean } {
  if (typeof window === 'undefined') {
    return { tab: 'overview', forceEmpty: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab');
  const tab: TabId =
    rawTab === 'upcoming' || rawTab === 'insights' ? rawTab : 'overview';
  const forceEmpty = params.get('state') === 'empty';
  return { tab, forceEmpty };
}

function loadPersisted(forceEmpty: boolean): PersistedPayload {
  if (forceEmpty) {
    return {
      subscriptions: [],
      monthlyBudget: 260,
    };
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedPayload>;
        if (Array.isArray(parsed.subscriptions) && typeof parsed.monthlyBudget === 'number') {
          return {
            subscriptions: parsed.subscriptions,
            monthlyBudget: parsed.monthlyBudget,
          };
        }
      }
    } catch {
      // Fall back to default deterministic dataset when storage is unavailable
    }
  }
  return {
    subscriptions: DEFAULT_SUBSCRIPTIONS.map((item) => ({ ...item })),
    monthlyBudget: 260,
  };
}

const initialQuery = readInitialQuery();
const initialData = loadPersisted(initialQuery.forceEmpty);

export interface NewSubscriptionDraft {
  name: string;
  subtitle: string;
  category: SubscriptionCategory;
  price: number;
  cycle: BillingCycle;
  nextRenewalDays: number;
  note: string;
}

export interface CategoryBreakdownEntry {
  category: SubscriptionCategory;
  label: string;
  tone: SubscriptionItem['tone'];
  monthlyAmount: number;
  shareRatio: number;
  count: number;
}

const state = reactive({
  activeTab: initialQuery.tab as TabId,
  billingDisplay: 'monthly' as BillingCycle,
  filterCategory: 'all' as 'all' | SubscriptionCategory,
  filterCycle: 'all' as 'all' | BillingCycle,
  showPaused: true,
  monthlyBudget: initialData.monthlyBudget,
  subscriptions: initialData.subscriptions as SubscriptionItem[],
  expandedId: null as string | null,
  toastMessage: '',
  toastVisible: false,
  forceEmptyMode: initialQuery.forceEmpty,
});

let toastTimer: number | null = null;

function persist(): void {
  if (state.forceEmptyMode || typeof window === 'undefined') return;
  try {
    const payload: PersistedPayload = {
      subscriptions: state.subscriptions,
      monthlyBudget: state.monthlyBudget,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function showToast(message: string): void {
  state.toastMessage = message;
  state.toastVisible = true;
  if (typeof window === 'undefined') return;
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    state.toastVisible = false;
    toastTimer = null;
  }, 2400);
}

function glyphForCategory(category: SubscriptionCategory): GlyphId {
  switch (category) {
    case 'productivity':
      return 'cloud';
    case 'media':
      return 'wave';
    case 'reading':
      return 'leaf';
    case 'wellness':
      return 'pulse';
  }
}

function formatFutureDateLabel(daysFromNow: number): string {
  const base = new Date(2026, 11, 25);
  base.setDate(base.getDate() + Math.max(1, Math.round(daysFromNow)));
  const month = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${month}月${day}日`;
}

export function useSubscriptionsStore() {
  const activeSubscriptions = computed(() =>
    state.subscriptions.filter((item) => item.status === 'active')
  );

  const pausedSubscriptions = computed(() =>
    state.subscriptions.filter((item) => item.status === 'paused')
  );

  const monthlyTotal = computed(() =>
    activeSubscriptions.value.reduce((sum, item) => sum + monthlyEquivalent(item), 0)
  );

  const yearlyTotal = computed(() =>
    activeSubscriptions.value.reduce((sum, item) => sum + yearlyEquivalent(item), 0)
  );

  const pausedAnnualSavings = computed(() =>
    pausedSubscriptions.value.reduce((sum, item) => sum + yearlyEquivalent(item), 0)
  );

  const nextRenewalItem = computed<SubscriptionItem | null>(() => {
    const sorted = [...activeSubscriptions.value].sort(
      (a, b) => a.nextRenewalDays - b.nextRenewalDays
    );
    return sorted[0] ?? null;
  });

  const activeFilterCount = computed(() => {
    let count = 0;
    if (state.filterCategory !== 'all') count += 1;
    if (state.filterCycle !== 'all') count += 1;
    if (!state.showPaused) count += 1;
    return count;
  });

  const filteredSubscriptions = computed(() => {
    return state.subscriptions
      .filter((item) => {
        if (state.filterCategory !== 'all' && item.category !== state.filterCategory) {
          return false;
        }
        if (state.filterCycle !== 'all' && item.cycle !== state.filterCycle) {
          return false;
        }
        if (!state.showPaused && item.status === 'paused') {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return a.nextRenewalDays - b.nextRenewalDays;
      });
  });

  const upcoming7Days = computed(() =>
    activeSubscriptions.value
      .filter((item) => item.nextRenewalDays <= 7)
      .sort((a, b) => a.nextRenewalDays - b.nextRenewalDays)
  );

  const upcoming30Days = computed(() =>
    activeSubscriptions.value
      .filter((item) => item.nextRenewalDays > 7 && item.nextRenewalDays <= 30)
      .sort((a, b) => a.nextRenewalDays - b.nextRenewalDays)
  );

  const upcoming7Total = computed(() =>
    upcoming7Days.value.reduce((sum, item) => sum + item.price, 0)
  );

  const categoryBreakdown = computed<CategoryBreakdownEntry[]>(() => {
    const total = monthlyTotal.value;
    return CATEGORY_LIST.map((category) => {
      const items = activeSubscriptions.value.filter((item) => item.category === category);
      const monthlyAmount = items.reduce((sum, item) => sum + monthlyEquivalent(item), 0);
      return {
        category,
        label: CATEGORY_META[category].label,
        tone: CATEGORY_META[category].tone,
        monthlyAmount,
        shareRatio: total > 0 ? Math.min(1, monthlyAmount / total) : 0,
        count: items.length,
      };
    })
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.monthlyAmount - a.monthlyAmount);
  });

  const budgetUsageRatio = computed(() => {
    if (state.monthlyBudget <= 0) return 0;
    return Math.min(1, monthlyTotal.value / state.monthlyBudget);
  });

  const budgetRemaining = computed(() => state.monthlyBudget - monthlyTotal.value);

  function setTab(tab: TabId): void {
    state.activeTab = tab;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  }

  function setBillingDisplay(cycle: BillingCycle): void {
    state.billingDisplay = cycle;
  }

  function applyFilters(next: {
    category: 'all' | SubscriptionCategory;
    cycle: 'all' | BillingCycle;
    showPaused: boolean;
  }): void {
    state.filterCategory = next.category;
    state.filterCycle = next.cycle;
    state.showPaused = next.showPaused;
  }

  function resetFilters(): void {
    state.filterCategory = 'all';
    state.filterCycle = 'all';
    state.showPaused = true;
  }

  function toggleExpand(id: string): void {
    state.expandedId = state.expandedId === id ? null : id;
  }

  function addSubscription(draft: NewSubscriptionDraft): SubscriptionItem {
    state.forceEmptyMode = false;
    const created: SubscriptionItem = {
      id: `sub-${Date.now().toString(36)}`,
      name: draft.name.trim(),
      subtitle: draft.subtitle.trim() || CATEGORY_META[draft.category].label,
      category: draft.category,
      glyph: glyphForCategory(draft.category),
      tone: CATEGORY_META[draft.category].tone,
      price: Math.round(draft.price * 100) / 100,
      cycle: draft.cycle,
      nextRenewalDays: Math.max(1, Math.round(draft.nextRenewalDays)),
      renewalDateLabel: formatFutureDateLabel(draft.nextRenewalDays),
      status: 'active',
      note: draft.note.trim() || '自定义周期订阅，支持随时暂停或修改提醒',
    };
    state.subscriptions.unshift(created);
    state.expandedId = created.id;
    persist();
    showToast(`已添加「${created.name}」`);
    return created;
  }

  function togglePause(id: string): void {
    const target = state.subscriptions.find((item) => item.id === id);
    if (!target) return;
    if (target.status === 'active') {
      target.status = 'paused';
      target.renewalDateLabel = '已暂停续费';
      showToast(`已暂停「${target.name}」自动续费`);
    } else {
      target.status = 'active';
      target.renewalDateLabel = formatFutureDateLabel(target.nextRenewalDays);
      showToast(`已恢复「${target.name}」续费跟踪`);
    }
    persist();
  }

  function markPaid(id: string): void {
    const target = state.subscriptions.find((item) => item.id === id);
    if (!target) return;
    const stepDays = target.cycle === 'yearly' ? 365 : 30;
    target.nextRenewalDays += stepDays;
    target.renewalDateLabel = formatFutureDateLabel(target.nextRenewalDays);
    persist();
    showToast(`已记账，下次续费顺延至 ${target.renewalDateLabel}`);
  }

  function deleteSubscription(id: string): void {
    const idx = state.subscriptions.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const [removed] = state.subscriptions.splice(idx, 1);
    if (state.expandedId === id) {
      state.expandedId = null;
    }
    persist();
    if (removed) {
      showToast(`已移除「${removed.name}」`);
    }
  }

  function setMonthlyBudget(amount: number): void {
    state.monthlyBudget = Math.max(50, Math.min(2000, Math.round(amount)));
    persist();
  }

  function loadDemoData(): void {
    state.forceEmptyMode = false;
    state.subscriptions = DEFAULT_SUBSCRIPTIONS.map((item) => ({ ...item }));
    resetFilters();
    persist();
    showToast('已载入示例订阅账单');
  }

  return {
    state,
    activeSubscriptions,
    pausedSubscriptions,
    monthlyTotal,
    yearlyTotal,
    pausedAnnualSavings,
    nextRenewalItem,
    activeFilterCount,
    filteredSubscriptions,
    upcoming7Days,
    upcoming30Days,
    upcoming7Total,
    categoryBreakdown,
    budgetUsageRatio,
    budgetRemaining,
    setTab,
    setBillingDisplay,
    applyFilters,
    resetFilters,
    toggleExpand,
    addSubscription,
    togglePause,
    markPaid,
    deleteSubscription,
    setMonthlyBudget,
    loadDemoData,
  };
}
