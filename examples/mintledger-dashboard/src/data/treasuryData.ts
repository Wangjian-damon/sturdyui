export type ViewId = 'overview' | 'rules' | 'ledger';
export type TimeframeId = 'month' | 'quarter' | 'year';
export type PayoutStatus = 'split' | 'in-transit' | 'scheduled' | 'expense';

export interface SplitAllocation {
  taxPct: number;
  runwayPct: number;
  operatingPct: number;
}

export interface IncomingStream {
  id: string;
  client: string;
  invoiceCode: string;
  city: string;
  amount: number;
  currency: 'USD' | 'USDC';
  showBreakdown?: boolean;
}

export interface FlowPeriodData {
  label: string;
  subtitleCount: string;
  totalAmount: number;
  settlementTime: string;
  feeLabel: string;
  nextUpcomingClient: string;
  nextUpcomingAmount: string;
  streams: IncomingStream[];
  vaultTotals: {
    tax: number;
    runway: number;
    operating: number;
    settlement: number;
  };
}

export interface RevenuePoint {
  month: string;
  current: number;
  prior: number;
}

export interface QuarterTaxRow {
  quarter: string;
  dueLabel: string;
  amount: number;
  progress: number; // 0..1
  status: 'paid' | 'due';
}

export interface TimelineItem {
  id: string;
  lane: 0 | 1 | 2 | 3;
  client: string;
  amountLabel: string;
  startIndex: number; // 0..27 across Dec 18..Jan 17
  spanCols: number;
  kind: PayoutStatus | 'tax';
}

export interface LedgerEntry {
  id: string;
  client: string;
  invoiceCode: string;
  region: string;
  dateLabel: string;
  amount: number;
  currency: 'USD' | 'USDC';
  status: PayoutStatus;
  rail: string;
  note: string;
}

export interface RuleAutomation {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
}

export interface RulePreset {
  id: 'balanced' | 'conservative' | 'growth';
  name: string;
  subtitle: string;
  allocation: SplitAllocation;
}

export const INITIAL_ALLOCATION: SplitAllocation = {
  taxPct: 30,
  runwayPct: 20,
  operatingPct: 50,
};

export const RULE_PRESETS: RulePreset[] = [
  {
    id: 'balanced',
    name: 'Balanced studio',
    subtitle: '30% tax · 20% runway · 50% operating',
    allocation: { taxPct: 30, runwayPct: 20, operatingPct: 50 },
  },
  {
    id: 'conservative',
    name: 'Q4 tax shield',
    subtitle: '35% tax · 25% runway · 40% operating',
    allocation: { taxPct: 35, runwayPct: 25, operatingPct: 40 },
  },
  {
    id: 'growth',
    name: 'Operating sprint',
    subtitle: '25% tax · 15% runway · 60% operating',
    allocation: { taxPct: 25, runwayPct: 15, operatingPct: 60 },
  },
];

export const FLOW_BY_TIMEFRAME: Record<TimeframeId, FlowPeriodData> = {
  month: {
    label: 'December 2026',
    subtitleCount: '3 payouts split',
    totalAmount: 5400,
    settlementTime: '2.4 sec',
    feeLabel: 'fee $1.80',
    nextUpcomingClient: 'Solstice AI',
    nextUpcomingAmount: '1,900 USDC',
    streams: [
      {
        id: 'st-helios',
        client: 'Helios Cloud',
        invoiceCode: 'INV-312',
        city: 'Zurich',
        amount: 3200,
        currency: 'USD',
        showBreakdown: true,
      },
      {
        id: 'st-kestrel',
        client: 'Kestrel Labs',
        invoiceCode: 'INV-308',
        city: 'Toronto',
        amount: 1450,
        currency: 'USDC',
      },
      {
        id: 'st-vesper',
        client: 'Vesper Audio',
        invoiceCode: 'INV-305',
        city: 'Stockholm',
        amount: 750,
        currency: 'USD',
      },
    ],
    vaultTotals: {
      tax: 6840,
      runway: 4560,
      operating: 11400,
      settlement: 1420,
    },
  },
  quarter: {
    label: 'Q4 2026',
    subtitleCount: '11 payouts split',
    totalAmount: 16200,
    settlementTime: '2.1 sec',
    feeLabel: 'fee $5.40',
    nextUpcomingClient: 'Boreal Robotics',
    nextUpcomingAmount: '2,800 USD',
    streams: [
      {
        id: 'st-q-helios',
        client: 'Helios Cloud',
        invoiceCode: 'Q4 Retainer',
        city: 'Zurich',
        amount: 9600,
        currency: 'USD',
        showBreakdown: true,
      },
      {
        id: 'st-q-kestrel',
        client: 'Kestrel Labs',
        invoiceCode: '3 milestones',
        city: 'Toronto',
        amount: 4350,
        currency: 'USDC',
      },
      {
        id: 'st-q-vesper',
        client: 'Vesper Audio',
        invoiceCode: 'Design sys',
        city: 'Stockholm',
        amount: 2250,
        currency: 'USD',
      },
    ],
    vaultTotals: {
      tax: 6840,
      runway: 4560,
      operating: 11400,
      settlement: 1420,
    },
  },
  year: {
    label: 'FY 2026',
    subtitleCount: '42 payouts split',
    totalAmount: 71140,
    settlementTime: '2.3 sec',
    feeLabel: 'fee $21.90',
    nextUpcomingClient: 'Q1 Retainers',
    nextUpcomingAmount: '9,400 USD',
    streams: [
      {
        id: 'st-y-helios',
        client: 'Helios Cloud',
        invoiceCode: 'Annual SOW',
        city: 'Zurich',
        amount: 38400,
        currency: 'USD',
        showBreakdown: true,
      },
      {
        id: 'st-y-kestrel',
        client: 'Kestrel Labs',
        invoiceCode: '12 payouts',
        city: 'Toronto',
        amount: 19640,
        currency: 'USDC',
      },
      {
        id: 'st-y-vesper',
        client: 'Vesper Audio',
        invoiceCode: 'Advisory',
        city: 'Stockholm',
        amount: 13100,
        currency: 'USD',
      },
    ],
    vaultTotals: {
      tax: 21340,
      runway: 14228,
      operating: 35572,
      settlement: 1420,
    },
  },
};

export const REVENUE_SERIES: RevenuePoint[] = [
  { month: 'Jul', current: 3450, prior: 3680 },
  { month: 'Aug', current: 4320, prior: 3920 },
  { month: 'Sep', current: 3940, prior: 3810 },
  { month: 'Oct', current: 5410, prior: 4240 },
  { month: 'Nov', current: 6480, prior: 4480 },
  { month: 'Dec', current: 5820, prior: 4180 },
];

export const CADENCE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

// 7 rows (Mon..Sun) x 13 weeks (Oct..Dec), intensity 0..4, strongest concentration on Fri
export const CADENCE_MATRIX: number[][] = [
  [0, 1, 2, 1, 0, 1, 1, 2, 3, 2, 1, 2, 2], // Mon
  [1, 1, 0, 1, 1, 2, 1, 1, 2, 3, 2, 1, 2], // Tue
  [0, 2, 2, 1, 2, 1, 0, 2, 2, 2, 3, 2, 1], // Wed
  [1, 1, 2, 2, 1, 2, 1, 2, 1, 2, 2, 3, 2], // Thu
  [3, 4, 3, 4, 3, 4, 4, 3, 4, 4, 4, 3, 4], // Fri (peak)
  [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], // Sat
  [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0], // Sun
];

export const TAX_QUARTERS: QuarterTaxRow[] = [
  { quarter: 'Q1', dueLabel: 'Paid Apr 15', amount: 4820, progress: 0.72, status: 'paid' },
  { quarter: 'Q2', dueLabel: 'Paid Jun 15', amount: 5140, progress: 0.78, status: 'paid' },
  { quarter: 'Q3', dueLabel: 'Paid Sep 15', amount: 4540, progress: 0.68, status: 'paid' },
  { quarter: 'Q4', dueLabel: 'Due Jan 15', amount: 6840, progress: 0.91, status: 'due' },
];

export const TIMELINE_DAYS: Array<{ label: string; isToday?: boolean; isMonthMark?: boolean }> = [
  { label: '18' },
  { label: '19' },
  { label: '20' },
  { label: '21' },
  { label: '22' },
  { label: '23' },
  { label: '24' },
  { label: '25', isToday: true },
  { label: '26' },
  { label: '27' },
  { label: '28' },
  { label: '29' },
  { label: '30' },
  { label: '31' },
  { label: 'Jan', isMonthMark: true },
  { label: '2' },
  { label: '3' },
  { label: '4' },
  { label: '5' },
  { label: '6' },
  { label: '7' },
  { label: '8' },
  { label: '9' },
  { label: '10' },
  { label: '11' },
  { label: '12' },
  { label: '13' },
  { label: '14' },
];

export const TIMELINE_ITEMS: TimelineItem[] = [
  { id: 'tl-1', lane: 0, client: 'Solstice AI', amountLabel: '1,900', startIndex: 2, spanCols: 5, kind: 'in-transit' },
  { id: 'tl-2', lane: 0, client: 'Helios Cloud', amountLabel: '3,200', startIndex: 7, spanCols: 6, kind: 'split' },
  { id: 'tl-3', lane: 0, client: 'Boreal AI', amountLabel: '1,100', startIndex: 17, spanCols: 6, kind: 'scheduled' },
  { id: 'tl-4', lane: 1, client: 'Nori Studio', amountLabel: '1,180', startIndex: 4, spanCols: 5, kind: 'in-transit' },
  { id: 'tl-5', lane: 1, client: 'Helios retainer', amountLabel: '3,200', startIndex: 14, spanCols: 6, kind: 'scheduled' },
  { id: 'tl-6', lane: 1, client: 'Q4 tax', amountLabel: '$620 left', startIndex: 22, spanCols: 6, kind: 'tax' },
  { id: 'tl-7', lane: 2, client: 'Kestrel Labs', amountLabel: '1,450', startIndex: 5, spanCols: 6, kind: 'split' },
  { id: 'tl-8', lane: 2, client: 'Cloud infra', amountLabel: '-$145', startIndex: 19, spanCols: 5, kind: 'expense' },
  { id: 'tl-9', lane: 3, client: 'Vesper Audio', amountLabel: '750', startIndex: 7, spanCols: 5, kind: 'split' },
  { id: 'tl-10', lane: 3, client: 'Studio rent', amountLabel: '-$680', startIndex: 14, spanCols: 5, kind: 'expense' },
  { id: 'tl-11', lane: 3, client: 'Kestrel Labs', amountLabel: '1,450', startIndex: 22, spanCols: 6, kind: 'scheduled' },
];

export const INITIAL_LEDGER_ENTRIES: LedgerEntry[] = [
  {
    id: 'ldg-312',
    client: 'Helios Cloud',
    invoiceCode: 'INV-312',
    region: 'Zurich · SEPA/USD',
    dateLabel: 'Dec 25, 2026',
    amount: 3200,
    currency: 'USD',
    status: 'split',
    rail: 'Instant ACH',
    note: 'Monthly architecture & design systems retainer split across 3 vaults.',
  },
  {
    id: 'ldg-308',
    client: 'Kestrel Labs',
    invoiceCode: 'INV-308',
    region: 'Toronto · USDC',
    dateLabel: 'Dec 22, 2026',
    amount: 1450,
    currency: 'USDC',
    status: 'split',
    rail: 'Base Settlement',
    note: 'Robotics telemetry UI sprint milestone 2.',
  },
  {
    id: 'ldg-305',
    client: 'Vesper Audio',
    invoiceCode: 'INV-305',
    region: 'Stockholm · Wire',
    dateLabel: 'Dec 19, 2026',
    amount: 750,
    currency: 'USD',
    status: 'split',
    rail: 'SWIFT Wire',
    note: 'Audio DSP knob micro-interaction audit.',
  },
  {
    id: 'ldg-315',
    client: 'Solstice AI',
    invoiceCode: 'INV-315',
    region: 'San Francisco · USDC',
    dateLabel: 'Dec 27, 2026',
    amount: 1900,
    currency: 'USDC',
    status: 'in-transit',
    rail: 'Base Settlement',
    note: 'Awaiting final confirmation before automated 30/20/50 split.',
  },
  {
    id: 'ldg-318',
    client: 'Boreal AI',
    invoiceCode: 'INV-318',
    region: 'Helsinki · USD',
    dateLabel: 'Jan 06, 2027',
    amount: 1100,
    currency: 'USD',
    status: 'scheduled',
    rail: 'Scheduled Invoice',
    note: 'Quarterly evaluation workspace review.',
  },
  {
    id: 'ldg-exp-1',
    client: 'Studio Workspace Rent',
    invoiceCode: 'EXP-091',
    region: 'Operating Card',
    dateLabel: 'Jan 02, 2027',
    amount: -680,
    currency: 'USD',
    status: 'expense',
    rail: 'Virtual Card ••7394',
    note: 'Dedicated desk and studio hardware lab allocation.',
  },
];

export const INITIAL_AUTOMATIONS: RuleAutomation[] = [
  {
    id: 'auto-1',
    title: 'Auto-split USD & USDC client wires',
    description: 'Route settled payouts into Tax, Runway, and Operating vaults in under 3 seconds.',
    enabled: true,
  },
  {
    id: 'auto-2',
    title: 'Ring-fence Q4 federal & state tax reserve',
    description: 'Lock Tax vault withdrawals until quarterly filing confirmation is signed.',
    enabled: true,
  },
  {
    id: 'auto-3',
    title: 'Weekend settlement batching',
    description: 'Hold Saturday/Sunday small transfers until Monday 08:00 UTC to minimize fees.',
    enabled: false,
  },
];

export function formatCurrency(value: number, showSign = false): string {
  const abs = Math.abs(Math.round(value));
  const formatted = abs.toLocaleString('en-US');
  if (value < 0) return `-$${formatted}`;
  if (showSign && value > 0) return `+$${formatted}`;
  return `$${formatted}`;
}
