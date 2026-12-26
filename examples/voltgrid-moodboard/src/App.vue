<script setup lang="ts">
import EndSessionSheet from './components/EndSessionSheet.vue';
import ReceiptBreakdownSheet from './components/ReceiptBreakdownSheet.vue';
import StationReserveSheet from './components/StationReserveSheet.vue';
import VoltBottomNav from './components/VoltBottomNav.vue';
import { useChargingStore } from './stores/charging';
import ChargeView from './views/ChargeView.vue';
import HistoryView from './views/HistoryView.vue';
import StationsView from './views/StationsView.vue';

const store = useChargingStore();
</script>

<template>
  <div class="app-shell">
    <main class="app-main" :inert="store.anySheetOpen.value">
      <StationsView
        v-if="store.state.activeTab === 'stations'"
        :total-open-stalls="store.totalOpenStalls.value"
        :active-filter="store.state.stationFilter"
        :stations="store.filteredStations.value"
        @update:active-filter="(f) => (store.state.stationFilter = f)"
        @select-station="store.openStationSheet"
      />

      <ChargeView
        v-else-if="store.state.activeTab === 'charge'"
        :active-hub="store.activeHub.value"
        :active-stall-label="store.state.activeStallLabel"
        :current-soc="store.state.currentSoc"
        :target-soc="store.state.targetSoc"
        :estimate="store.targetEstimate.value"
        :peak-kw="store.state.peakKw"
        :delivered-kwh="store.state.deliveredKwh"
        :power-window="store.state.powerWindow"
        :power-curve="store.activePowerCurve.value"
        :paused="store.state.sessionPaused"
        :ended="store.state.sessionEnded"
        :auto-stop-at-target="store.state.autoStopAtTarget"
        @update:target-soc="store.setTargetSoc"
        @update:power-window="store.setPowerWindow"
        @toggle-pause="store.togglePauseSession"
        @toggle-auto-stop="store.toggleAutoStop"
        @request-end="store.state.endSheetOpen = true"
      />

      <HistoryView
        v-else
        :active-filter="store.state.receiptFilter"
        :receipts="store.filteredReceipts.value"
        @update:active-filter="(f) => (store.state.receiptFilter = f)"
        @select-receipt="store.openReceiptSheet"
      />
    </main>

    <VoltBottomNav
      :active-tab="store.state.activeTab"
      :inert="store.anySheetOpen.value"
      @select="store.setTab"
    />

    <StationReserveSheet
      :open="store.state.reserveSheetOpen"
      :station="store.selectedStation.value"
      :selected-stall-id="store.state.selectedStallId"
      @close="store.state.reserveSheetOpen = false"
      @select-stall="store.selectStall"
      @confirm="store.confirmStationReservation"
    />

    <EndSessionSheet
      :open="store.state.endSheetOpen"
      :hub-name="store.activeHub.value.name"
      :delivered-kwh="store.state.deliveredKwh"
      :current-soc="store.state.currentSoc"
      @close="store.state.endSheetOpen = false"
      @confirm="store.confirmEndSession"
    />

    <ReceiptBreakdownSheet
      :open="store.state.receiptSheetOpen"
      :receipt="store.selectedReceipt.value"
      @close="store.state.receiptSheetOpen = false"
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
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom, 0px) + 14px);
  z-index: 60;
  max-width: calc(var(--shell-max-width) - 32px);
  padding: 10px var(--space-4);
  border-radius: var(--radius-pill);
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
  font-size: var(--type-caption);
  font-weight: 600;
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
