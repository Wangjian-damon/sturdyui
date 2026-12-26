<script setup lang="ts">
import { computed } from 'vue';
import EchoBottomNav from './components/EchoBottomNav.vue';
import NewClipSheet from './components/NewClipSheet.vue';
import SeriesEpisodesSheet from './components/SeriesEpisodesSheet.vue';
import SleepTimerSheet from './components/SleepTimerSheet.vue';
import { useEchoPodStore } from './stores/echopod';
import ClipsView from './views/ClipsView.vue';
import DiscoverView from './views/DiscoverView.vue';
import PlayerView from './views/PlayerView.vue';

const store = useEchoPodStore();

const anySheetOpen = computed(
  () =>
    store.state.seriesSheetOpen ||
    store.state.sleepSheetOpen ||
    store.state.newClipSheetOpen
);

const activeEpisodeBadge = computed(
  () => `${store.currentEpisode.value.show} · ${store.currentEpisode.value.code}`
);
</script>

<template>
  <div class="app-shell">
    <main class="app-main" :inert="anySheetOpen">
      <DiscoverView
        v-if="store.state.activeTab === 'discover'"
        :weekly-minutes="store.state.weeklyMinutes"
        :active-topic="store.state.activeTopic"
        :editors-pick="store.state.editorsPick"
        :featured-series="store.featuredSeries"
        :queue-episodes="store.filteredQueue.value"
        :current-episode-id="store.state.currentEpisodeId"
        :is-playing="store.state.isPlaying"
        @select-topic="store.setTopic"
        @play-episode="(id) => store.playEpisode(id, true)"
        @toggle-bookmark="store.toggleEpisodeBookmark"
        @open-series="store.openSeriesSheet"
      />

      <PlayerView
        v-else-if="store.state.activeTab === 'player'"
        :episode="store.currentEpisode.value"
        :active-chapter="store.activeChapter.value"
        :active-chapter-index="store.activeChapterIndex.value"
        :is-playing="store.state.isPlaying"
        :elapsed-clock="store.elapsedClock.value"
        :total-clock="store.totalClock.value"
        :remaining-clock="store.remainingClock.value"
        :playback-speed-label="store.playbackSpeedLabel.value"
        :sleep-timer="store.state.sleepTimer"
        :sleep-timer-short-label="store.sleepTimerShortLabel.value"
        @toggle-play="store.togglePlayPause"
        @seek="store.seekBy"
        @cycle-speed="store.cycleSpeed"
        @select-chapter="store.selectChapter"
        @open-sleep-timer="store.openSleepSheet"
      />

      <ClipsView
        v-else
        :active-tag="store.state.activeClipTag"
        :clips="store.filteredClips.value"
        :total-clips-count="store.state.clips.length"
        @select-tag="store.setClipTag"
        @open-new-clip="store.openNewClipSheet"
        @toggle-star="store.toggleClipStar"
        @copy-clip="store.copyClipQuote"
        @jump-clip="store.jumpToClipTimestamp"
      />
    </main>

    <EchoBottomNav
      :active-tab="store.state.activeTab"
      :inert="anySheetOpen"
      @select="store.setTab"
    />

    <!-- Persistent Always-Mounted Safe-Area Sheets -->
    <SeriesEpisodesSheet
      :open="store.state.seriesSheetOpen"
      :series-title="store.featuredSeries.title"
      :host="store.featuredSeries.host"
      :cover="store.featuredSeries.cover"
      :episodes="store.state.seriesEpisodes"
      @close="store.closeSeriesSheet"
      @toggle-queue="store.toggleSeriesEpisodeQueued"
    />

    <SleepTimerSheet
      :open="store.state.sleepSheetOpen"
      :selected-timer="store.state.sleepTimer"
      @close="store.closeSleepSheet"
      @select="store.setSleepTimer"
    />

    <NewClipSheet
      :open="store.state.newClipSheetOpen"
      :default-timestamp="store.elapsedClock.value"
      :episode-label="activeEpisodeBadge"
      @close="store.closeNewClipSheet"
      @save="store.addClipNote"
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
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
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
