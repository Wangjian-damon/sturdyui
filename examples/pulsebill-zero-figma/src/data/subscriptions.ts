export type BillingCycle = 'monthly' | 'yearly';

export type SubscriptionCategory =
  | 'productivity'
  | 'media'
  | 'reading'
  | 'wellness';

export type GlyphId = 'cloud' | 'wave' | 'code' | 'leaf' | 'pulse' | 'grid';

export type SubscriptionStatus = 'active' | 'paused';

export type TabId = 'overview' | 'upcoming' | 'insights';

export interface SubscriptionItem {
  id: string;
  name: string;
  subtitle: string;
  category: SubscriptionCategory;
  glyph: GlyphId;
  tone: 'brand' | 'success' | 'warning' | 'neutral';
  price: number;
  cycle: BillingCycle;
  nextRenewalDays: number;
  renewalDateLabel: string;
  status: SubscriptionStatus;
  note: string;
}

export const CATEGORY_META: Record<
  SubscriptionCategory,
  { label: string; tone: SubscriptionItem['tone'] }
> = {
  productivity: { label: '效率与云', tone: 'brand' },
  media: { label: '影音娱乐', tone: 'warning' },
  reading: { label: '阅读学习', tone: 'success' },
  wellness: { label: '健康生活', tone: 'neutral' },
};

export const CATEGORY_LIST: readonly SubscriptionCategory[] = [
  'productivity',
  'media',
  'reading',
  'wellness',
];

export const DEFAULT_SUBSCRIPTIONS: readonly SubscriptionItem[] = [
  {
    id: 'sub-cloudvault',
    name: 'CloudVault 2TB',
    subtitle: '云盘存储',
    category: 'productivity',
    glyph: 'cloud',
    tone: 'brand',
    price: 28,
    cycle: 'monthly',
    nextRenewalDays: 3,
    renewalDateLabel: '12月28日',
    status: 'active',
    note: '个人照片与项目归档自动备份，已开启到期前 2 天提醒',
  },
  {
    id: 'sub-tonewave',
    name: 'ToneWave HiFi',
    subtitle: '无损音乐',
    category: 'media',
    glyph: 'wave',
    tone: 'warning',
    price: 18,
    cycle: 'monthly',
    nextRenewalDays: 5,
    renewalDateLabel: '12月30日',
    status: 'active',
    note: '无损播客与专注白噪音歌单，个人独立账户',
  },
  {
    id: 'sub-codepilot',
    name: 'CodePilot Pro',
    subtitle: '编程助手',
    category: 'productivity',
    glyph: 'code',
    tone: 'brand',
    price: 72,
    cycle: 'monthly',
    nextRenewalDays: 12,
    renewalDateLabel: '01月06日',
    status: 'active',
    note: '个人独立开发代码辅助与补全订阅',
  },
  {
    id: 'sub-readleaf',
    name: 'ReadLeaf Plus',
    subtitle: '深度阅读',
    category: 'reading',
    glyph: 'leaf',
    tone: 'success',
    price: 168,
    cycle: 'yearly',
    nextRenewalDays: 18,
    renewalDateLabel: '01月12日',
    status: 'active',
    note: '年付方案较月付节省 ¥48，支持多端批注同步',
  },
  {
    id: 'sub-fitpulse',
    name: 'FitPulse Studio',
    subtitle: '居家训练',
    category: 'wellness',
    glyph: 'pulse',
    tone: 'neutral',
    price: 36,
    cycle: 'monthly',
    nextRenewalDays: 26,
    renewalDateLabel: '01月20日',
    status: 'active',
    note: '居家力量与拉伸课程会员，每周三次计划',
  },
  {
    id: 'sub-draftkit',
    name: 'DraftKit Cloud',
    subtitle: '云端笔记',
    category: 'productivity',
    glyph: 'grid',
    tone: 'neutral',
    price: 120,
    cycle: 'yearly',
    nextRenewalDays: 44,
    renewalDateLabel: '已暂停续费',
    status: 'paused',
    note: '已关闭自动扣款，本周期结束后转为免费基础档',
  },
];

export function monthlyEquivalent(item: Pick<SubscriptionItem, 'price' | 'cycle'>): number {
  return item.cycle === 'yearly' ? item.price / 12 : item.price;
}

export function yearlyEquivalent(item: Pick<SubscriptionItem, 'price' | 'cycle'>): number {
  return item.cycle === 'yearly' ? item.price : item.price * 12;
}

export function formatCurrency(amount: number): string {
  return `¥${amount.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactPrice(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  return isWhole ? `¥${Math.round(amount)}` : `¥${amount.toFixed(2)}`;
}
