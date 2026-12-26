import { computed, reactive } from 'vue';
import {
  POWER_WINDOWS,
  RECEIPTS,
  STATIONS,
  TARGET_ESTIMATES,
  type ChargingReceipt,
  type ChargingStation,
  type PowerWindowId,
  type ReceiptFilterId,
  type StationFilterId,
  type TargetSoc,
  type VoltTabId,
} from '../data/charging';

function readInitialTab(): VoltTabId {
  if (typeof window === 'undefined') return 'stations';
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'stations' || raw === 'charge' || raw === 'history') return raw;
  return 'stations';
}

const state = reactive({
  activeTab: readInitialTab() as VoltTabId,
  stationFilter: 'all' as StationFilterId,
  selectedStationId: STATIONS[0]!.id,
  selectedStallId: STATIONS[0]!.stalls[0]!.id,
  reserveSheetOpen: false,

  activeHubId: STATIONS[0]!.id,
  activeStallLabel: 'Stall A2',
  currentSoc: 68,
  targetSoc: 80 as TargetSoc,
  deliveredKwh: 31.4,
  peakKw: 142,
  powerWindow: '15m' as PowerWindowId,
  sessionPaused: false,
  sessionEnded: false,
  autoStopAtTarget: true,
  endSheetOpen: false,

  receiptFilter: 'all' as ReceiptFilterId,
  selectedReceiptId: RECEIPTS[0]!.id,
  receiptSheetOpen: false,

  toastMessage: '',
  toastVisible: false,
});

let toastTimer: number | null = null;

function showToast(msg: string): void {
  state.toastMessage = msg;
  state.toastVisible = true;
  if (typeof window === 'undefined') return;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toastVisible = false;
    toastTimer = null;
  }, 2400);
}

export function useChargingStore() {
  const totalOpenStalls = computed(() =>
    STATIONS.reduce((sum, station) => sum + station.openStalls, 0)
  );

  const filteredStations = computed<ChargingStation[]>(() => {
    return STATIONS.filter((station) => {
      if (state.stationFilter === 'all') return true;
      if (state.stationFilter === 'ccs2') return station.connectors.includes('CCS2');
      if (state.stationFilter === 'nacs') return station.connectors.includes('NACS');
      return station.maxKw >= 250;
    });
  });

  const selectedStation = computed<ChargingStation>(
    () => STATIONS.find((s) => s.id === state.selectedStationId) ?? STATIONS[0]!
  );

  const activeHub = computed<ChargingStation>(
    () => STATIONS.find((s) => s.id === state.activeHubId) ?? STATIONS[0]!
  );

  const targetEstimate = computed(() => TARGET_ESTIMATES[state.targetSoc]);

  const activePowerCurve = computed(() => POWER_WINDOWS[state.powerWindow]);

  const filteredReceipts = computed<ChargingReceipt[]>(() => {
    return RECEIPTS.filter((receipt) => {
      if (state.receiptFilter === 'all') return true;
      return receipt.tags.includes(state.receiptFilter);
    });
  });

  const selectedReceipt = computed<ChargingReceipt>(
    () => RECEIPTS.find((r) => r.id === state.selectedReceiptId) ?? RECEIPTS[0]!
  );

  const anySheetOpen = computed(
    () => state.reserveSheetOpen || state.endSheetOpen || state.receiptSheetOpen
  );

  function setTab(tab: VoltTabId): void {
    state.activeTab = tab;
    state.reserveSheetOpen = false;
    state.endSheetOpen = false;
    state.receiptSheetOpen = false;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  }

  function openStationSheet(stationId: string): void {
    const station = STATIONS.find((s) => s.id === stationId) ?? STATIONS[0]!;
    state.selectedStationId = station.id;
    state.selectedStallId = station.stalls[0]!.id;
    state.reserveSheetOpen = true;
  }

  function selectStall(stallId: string): void {
    state.selectedStallId = stallId;
  }

  function confirmStationReservation(): void {
    const station = selectedStation.value;
    const stall =
      station.stalls.find((s) => s.id === state.selectedStallId) ?? station.stalls[0]!;
    state.activeHubId = station.id;
    state.activeStallLabel = stall.label;
    state.sessionEnded = false;
    state.sessionPaused = false;
    state.reserveSheetOpen = false;
    showToast(`Reserved ${station.name} · ${stall.label}`);
  }

  function setTargetSoc(soc: TargetSoc): void {
    state.targetSoc = soc;
    showToast(`Target SoC set to ${soc}% · Est. ${TARGET_ESTIMATES[soc].finishTime}`);
  }

  function setPowerWindow(windowId: PowerWindowId): void {
    state.powerWindow = windowId;
  }

  function togglePauseSession(): void {
    if (state.sessionEnded) {
      state.sessionEnded = false;
      state.sessionPaused = false;
      showToast(`Reconnected at ${activeHub.value.name}`);
      return;
    }
    state.sessionPaused = !state.sessionPaused;
    showToast(state.sessionPaused ? 'Charging session paused' : 'Charging resumed at 142 kW peak');
  }

  function toggleAutoStop(): void {
    state.autoStopAtTarget = !state.autoStopAtTarget;
    showToast(
      state.autoStopAtTarget
        ? `Auto-stop enabled at ${state.targetSoc}%`
        : 'Auto-stop disabled'
    );
  }

  function confirmEndSession(): void {
    state.sessionEnded = true;
    state.sessionPaused = true;
    state.endSheetOpen = false;
    showToast(`Session stopped · ${state.deliveredKwh.toFixed(1)} kWh billed`);
  }

  function openReceiptSheet(receiptId: string): void {
    state.selectedReceiptId = receiptId;
    state.receiptSheetOpen = true;
  }

  return {
    state,
    totalOpenStalls,
    filteredStations,
    selectedStation,
    activeHub,
    targetEstimate,
    activePowerCurve,
    filteredReceipts,
    selectedReceipt,
    anySheetOpen,
    setTab,
    openStationSheet,
    selectStall,
    confirmStationReservation,
    setTargetSoc,
    setPowerWindow,
    togglePauseSession,
    toggleAutoStop,
    confirmEndSession,
    openReceiptSheet,
  };
}
