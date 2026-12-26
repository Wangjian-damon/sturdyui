export type VoltTabId = 'stations' | 'charge' | 'history';

export type StationFilterId = 'all' | 'ccs2' | 'nacs' | 'ultra250';

export type TargetSoc = 70 | 80 | 90 | 100;

export type PowerWindowId = '15m' | '30m' | 'full';

export type ReceiptFilterId = 'all' | 'ultra-fast' | 'off-peak';

export type VoltIconName =
  | 'bolt'
  | 'stations'
  | 'battery'
  | 'history'
  | 'plug'
  | 'clock'
  | 'leaf'
  | 'chevron'
  | 'close'
  | 'pause'
  | 'play'
  | 'power'
  | 'shield'
  | 'receipt';

export interface ChargingStation {
  id: string;
  name: string;
  district: string;
  connectors: ReadonlyArray<'CCS2' | 'NACS'>;
  maxKw: number;
  openStalls: number;
  totalStalls: number;
  distanceMi: number;
  tariffPerKwh: number;
  stalls: ReadonlyArray<{ id: string; label: string; powerKw: number; connector: 'CCS2' | 'NACS' }>;
}

export interface TargetEstimate {
  soc: TargetSoc;
  remainingMin: number;
  finishTime: string;
  addedKwh: string;
}

export interface PowerWindowCurve {
  id: PowerWindowId;
  label: string;
  peakKw: number;
  avgKw: number;
  ticks: readonly [string, string, string, string];
  bars: ReadonlyArray<{ id: string; kw: number; ratio: number }>;
}

export interface ChargingReceipt {
  id: string;
  hubName: string;
  dateLabel: string;
  tierLabel: 'Off-Peak' | 'Ultra-Fast';
  tags: ReadonlyArray<'ultra-fast' | 'off-peak'>;
  energyKwh: number;
  totalUsd: number;
  peakKw: number;
  durationMin: number;
  ratePerKwh: number;
  co2SavedKg: number;
  stallLabel: string;
  connector: 'CCS2' | 'NACS';
}

export const STATIONS: readonly ChargingStation[] = [
  {
    id: 'harbor-fast-hub',
    name: 'Harbor Fast Hub',
    district: 'Embarcadero Pier',
    connectors: ['CCS2', 'NACS'],
    maxKw: 250,
    openStalls: 6,
    totalStalls: 8,
    distanceMi: 0.8,
    tariffPerKwh: 0.34,
    stalls: [
      { id: 'A2', label: 'Stall A2', powerKw: 250, connector: 'CCS2' },
      { id: 'A4', label: 'Stall A4', powerKw: 250, connector: 'NACS' },
      { id: 'B1', label: 'Stall B1', powerKw: 180, connector: 'CCS2' },
    ],
  },
  {
    id: 'civic-plaza-dc',
    name: 'Civic Plaza DC',
    district: 'Grove Civic Way',
    connectors: ['CCS2', 'NACS'],
    maxKw: 350,
    openStalls: 5,
    totalStalls: 6,
    distanceMi: 1.4,
    tariffPerKwh: 0.38,
    stalls: [
      { id: 'C1', label: 'Stall C1', powerKw: 350, connector: 'CCS2' },
      { id: 'C3', label: 'Stall C3', powerKw: 350, connector: 'NACS' },
      { id: 'C5', label: 'Stall C5', powerKw: 250, connector: 'CCS2' },
    ],
  },
  {
    id: 'redwood-depot',
    name: 'Redwood Depot',
    district: 'Bayshore Transit Ct',
    connectors: ['CCS2'],
    maxKw: 180,
    openStalls: 4,
    totalStalls: 6,
    distanceMi: 2.1,
    tariffPerKwh: 0.31,
    stalls: [
      { id: 'D2', label: 'Stall D2', powerKw: 180, connector: 'CCS2' },
      { id: 'D4', label: 'Stall D4', powerKw: 180, connector: 'CCS2' },
    ],
  },
  {
    id: 'marina-supernode',
    name: 'Marina Supernode',
    district: 'Lombard Waterfront',
    connectors: ['NACS'],
    maxKw: 250,
    openStalls: 3,
    totalStalls: 4,
    distanceMi: 2.7,
    tariffPerKwh: 0.36,
    stalls: [
      { id: 'M1', label: 'Stall M1', powerKw: 250, connector: 'NACS' },
      { id: 'M3', label: 'Stall M3', powerKw: 250, connector: 'NACS' },
    ],
  },
];

export const TARGET_ESTIMATES: Record<TargetSoc, TargetEstimate> = {
  70: { soc: 70, remainingMin: 3, finishTime: '19:27', addedKwh: '+1.6 kWh' },
  80: { soc: 80, remainingMin: 18, finishTime: '19:42', addedKwh: '+9.8 kWh' },
  90: { soc: 90, remainingMin: 31, finishTime: '19:55', addedKwh: '+18.0 kWh' },
  100: { soc: 100, remainingMin: 46, finishTime: '20:10', addedKwh: '+26.2 kWh' },
};

export const POWER_WINDOWS: Record<PowerWindowId, PowerWindowCurve> = {
  '15m': {
    id: '15m',
    label: '15m',
    peakKw: 142,
    avgKw: 126,
    ticks: ['-15m', '-10m', '-5m', 'Now'],
    bars: [
      { id: 'b1', kw: 118, ratio: 0.68 },
      { id: 'b2', kw: 124, ratio: 0.74 },
      { id: 'b3', kw: 132, ratio: 0.82 },
      { id: 'b4', kw: 138, ratio: 0.9 },
      { id: 'b5', kw: 142, ratio: 0.98 },
      { id: 'b6', kw: 140, ratio: 0.95 },
      { id: 'b7', kw: 135, ratio: 0.88 },
      { id: 'b8', kw: 129, ratio: 0.8 },
      { id: 'b9', kw: 124, ratio: 0.74 },
      { id: 'b10', kw: 120, ratio: 0.7 },
      { id: 'b11', kw: 116, ratio: 0.65 },
      { id: 'b12', kw: 114, ratio: 0.62 },
    ],
  },
  '30m': {
    id: '30m',
    label: '30m',
    peakKw: 142,
    avgKw: 118,
    ticks: ['-30m', '-20m', '-10m', 'Now'],
    bars: [
      { id: 'b1', kw: 76, ratio: 0.36 },
      { id: 'b2', kw: 98, ratio: 0.52 },
      { id: 'b3', kw: 121, ratio: 0.72 },
      { id: 'b4', kw: 138, ratio: 0.9 },
      { id: 'b5', kw: 142, ratio: 0.98 },
      { id: 'b6', kw: 141, ratio: 0.96 },
      { id: 'b7', kw: 134, ratio: 0.86 },
      { id: 'b8', kw: 128, ratio: 0.78 },
      { id: 'b9', kw: 122, ratio: 0.72 },
      { id: 'b10', kw: 118, ratio: 0.67 },
      { id: 'b11', kw: 115, ratio: 0.64 },
      { id: 'b12', kw: 114, ratio: 0.62 },
    ],
  },
  full: {
    id: 'full',
    label: 'Full',
    peakKw: 142,
    avgKw: 104,
    ticks: ['10%', '35%', '68%', '80%'],
    bars: [
      { id: 'b1', kw: 68, ratio: 0.3 },
      { id: 'b2', kw: 112, ratio: 0.62 },
      { id: 'b3', kw: 138, ratio: 0.9 },
      { id: 'b4', kw: 142, ratio: 0.98 },
      { id: 'b5', kw: 140, ratio: 0.94 },
      { id: 'b6', kw: 132, ratio: 0.84 },
      { id: 'b7', kw: 122, ratio: 0.72 },
      { id: 'b8', kw: 114, ratio: 0.62 },
      { id: 'b9', kw: 98, ratio: 0.5 },
      { id: 'b10', kw: 82, ratio: 0.4 },
      { id: 'b11', kw: 68, ratio: 0.32 },
      { id: 'b12', kw: 54, ratio: 0.24 },
    ],
  },
};

export const RECEIPTS: readonly ChargingReceipt[] = [
  {
    id: 'rcpt-1024',
    hubName: 'Harbor Fast Hub',
    dateLabel: 'Oct 24 · 21:14',
    tierLabel: 'Off-Peak',
    tags: ['off-peak', 'ultra-fast'],
    energyKwh: 38.6,
    totalUsd: 13.12,
    peakKw: 242,
    durationMin: 24,
    ratePerKwh: 0.34,
    co2SavedKg: 9.7,
    stallLabel: 'Stall A2',
    connector: 'CCS2',
  },
  {
    id: 'rcpt-1021',
    hubName: 'Civic Plaza DC',
    dateLabel: 'Oct 21 · 14:40',
    tierLabel: 'Ultra-Fast',
    tags: ['ultra-fast'],
    energyKwh: 44.2,
    totalUsd: 16.8,
    peakKw: 312,
    durationMin: 19,
    ratePerKwh: 0.38,
    co2SavedKg: 11.1,
    stallLabel: 'Stall C1',
    connector: 'CCS2',
  },
  {
    id: 'rcpt-1018',
    hubName: 'Redwood Depot',
    dateLabel: 'Oct 18 · 22:05',
    tierLabel: 'Off-Peak',
    tags: ['off-peak'],
    energyKwh: 31.8,
    totalUsd: 9.86,
    peakKw: 174,
    durationMin: 27,
    ratePerKwh: 0.31,
    co2SavedKg: 8.0,
    stallLabel: 'Stall D2',
    connector: 'CCS2',
  },
  {
    id: 'rcpt-1014',
    hubName: 'Marina Supernode',
    dateLabel: 'Oct 14 · 18:22',
    tierLabel: 'Ultra-Fast',
    tags: ['ultra-fast'],
    energyKwh: 41.5,
    totalUsd: 14.94,
    peakKw: 238,
    durationMin: 23,
    ratePerKwh: 0.36,
    co2SavedKg: 10.4,
    stallLabel: 'Stall M1',
    connector: 'NACS',
  },
];

export const MONTHLY_LEDGER = {
  monthLabel: 'October Energy Ledger',
  totalKwh: 248,
  totalUsd: 84.3,
  co2SavedKg: 62,
  sessionCount: 9,
  avgRateUsd: 0.34,
} as const;

export const VEHICLE_PROFILE = {
  model: 'Rivian R2',
  batteryKwh: 82,
  connector: 'CCS2',
  plugChargeLabel: 'Plug & Charge Ready',
} as const;
