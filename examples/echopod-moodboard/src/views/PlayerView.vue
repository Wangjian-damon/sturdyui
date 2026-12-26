<script setup lang="ts">
import type { EpisodeChapter, PodcastEpisode, SleepTimerId } from '../data/podcasts';
import EchoGlyph from '../components/EchoGlyph.vue';
import EqualizerCanvas from '../components/EqualizerCanvas.vue';

defineProps<{
  episode: PodcastEpisode;
  activeChapter: EpisodeChapter;
  activeChapterIndex: number;
  isPlaying: boolean;
  elapsedClock: string;
  totalClock: string;
  remainingClock: string;
  playbackSpeedLabel: string;
  sleepTimer: SleepTimerId;
  sleepTimerShortLabel: string;
}>();

const emit = defineEmits<{
  'toggle-play': [];
  seek: [deltaSec: number];
  'cycle-speed': [];
  'select-chapter': [chapterId: string];
  'open-sleep-timer': [];
}>();
</script>

<template>
  <div class="player-view">
    <!-- Compact Top Header -->
    <header class="player-header">
      <div class="player-header__copy">
        <h1 class="player-header__title">Now Playing</h1>
        <p class="player-header__sub">
          <span class="mono-text">{{ episode.code }}</span>
          <span>· {{ episode.show }}</span>
        </p>
      </div>

      <button
        type="button"
        class="sleep-timer-trigger"
        :class="{ 'is-active': sleepTimer !== 'off' }"
        aria-label="Open sleep timer options"
        @click="emit('open-sleep-timer')"
      >
        <EchoGlyph name="moon" :size="15" />
        <span class="sleep-timer-trigger__label tabular-nums">
          {{ sleepTimerShortLabel }}
        </span>
      </button>
    </header>

    <!-- Editorial Pastel Lilac/Periwinkle Artwork + Live Equalizer Stage -->
    <section class="player-stage" aria-label="Podcast artwork and equalizer visualizer">
      <div class="stage-top">
        <div class="stage-cover-frame">
          <img
            :src="episode.cover"
            :alt="episode.title"
            class="stage-cover-img"
            width="104"
            height="104"
          />
        </div>

        <div class="stage-readout">
          <span class="stage-status-pill">
            <EchoGlyph :name="isPlaying ? 'wave' : 'pause'" :size="13" />
            <span>{{ isPlaying ? 'Playing' : 'Paused' }}</span>
          </span>

          <div class="stage-clock mono-text tabular-nums">
            <span class="stage-clock__elapsed">{{ elapsedClock }}</span>
            <span class="stage-clock__total">/ {{ totalClock }}</span>
          </div>

          <p class="stage-chapter-cue">
            Ch. {{ activeChapterIndex + 1 }} · {{ activeChapter.title }}
          </p>
        </div>
      </div>

      <div class="stage-eq-tray">
        <EqualizerCanvas
          :playing="isPlaying"
          :progress-ratio="activeChapter.progressRatio"
        />
      </div>
    </section>

    <!-- Episode Title + Playback Controls -->
    <section class="player-controls-block" aria-labelledby="active-episode-title">
      <div class="episode-heading-group">
        <h2 id="active-episode-title" class="episode-title">
          {{ episode.title }}
        </h2>
        <p class="episode-hosts">
          {{ episode.show }} · {{ episode.hosts }}
        </p>
      </div>

      <div class="scrubber-wrap" aria-hidden="true">
        <div class="scrubber-track">
          <div
            class="scrubber-fill"
            :style="{ transform: `scaleX(${activeChapter.progressRatio})` }"
          />
        </div>
        <div class="scrubber-clocks mono-text tabular-nums">
          <span>{{ elapsedClock }}</span>
          <span>{{ remainingClock }}</span>
        </div>
      </div>

      <div class="transport-row">
        <button
          type="button"
          class="speed-pill-btn mono-text tabular-nums"
          aria-label="Cycle playback speed"
          @click="emit('cycle-speed')"
        >
          {{ playbackSpeedLabel }}
        </button>

        <button
          type="button"
          class="skip-pill-btn mono-text tabular-nums"
          aria-label="Rewind 15 seconds"
          @click="emit('seek', -15)"
        >
          -15s
        </button>

        <button
          type="button"
          class="play-pause-cta"
          :aria-pressed="isPlaying"
          :aria-label="isPlaying ? 'Pause episode' : 'Play episode'"
          @click="emit('toggle-play')"
        >
          <EchoGlyph :name="isPlaying ? 'pause' : 'play'" :size="18" />
          <span>{{ isPlaying ? 'Pause' : 'Play' }}</span>
        </button>

        <button
          type="button"
          class="skip-pill-btn mono-text tabular-nums"
          aria-label="Forward 30 seconds"
          @click="emit('seek', 30)"
        >
          +30s
        </button>
      </div>
    </section>

    <!-- Interactive Chapter List Card -->
    <section class="chapters-card" aria-labelledby="chapters-heading">
      <div class="chapters-header">
        <h3 id="chapters-heading" class="chapters-title">Chapters</h3>
        <span class="chapters-index mono-text tabular-nums">
          {{ activeChapterIndex + 1 }} / {{ episode.chapters.length }}
        </span>
      </div>

      <!-- Compositor-only Active Chapter Progress Indicator (probe #2) -->
      <div class="chapter-progress-rail" aria-hidden="true">
        <div
          class="chapter-active-indicator"
          :style="{ transform: `scaleX(${activeChapter.progressRatio})` }"
        />
      </div>

      <ul class="chapter-list">
        <li v-for="chapter in episode.chapters" :key="chapter.id">
          <button
            type="button"
            class="chapter-row"
            :class="{ 'is-active': chapter.id === activeChapter.id }"
            :data-chapter-id="chapter.id"
            :aria-pressed="chapter.id === activeChapter.id"
            @click="emit('select-chapter', chapter.id)"
          >
            <span class="chapter-ts mono-text tabular-nums">
              {{ chapter.timestamp }}
            </span>
            <span class="chapter-name">{{ chapter.title }}</span>
            <span class="chapter-len mono-text tabular-nums">
              {{ chapter.durationLabel }}
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.player-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.player-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.player-header__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.player-header__title {
  font-family: var(--font-display);
  font-size: var(--type-page-title);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-header__sub {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sleep-timer-trigger {
  flex-shrink: 0;
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-shadow: var(--shadow-card);
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.sleep-timer-trigger:active {
  transform: scale(var(--scale-press));
}

.sleep-timer-trigger.is-active {
  background-color: var(--color-surface-obsidian);
  border-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

.sleep-timer-trigger__label {
  white-space: nowrap;
}

@media (hover: hover) {
  .sleep-timer-trigger:hover:not(.is-active) {
    background-color: var(--color-surface-subtle);
  }
}

/* Pastel Lilac / Periwinkle Stage */
.player-stage {
  border-radius: var(--radius-stage);
  padding: 14px var(--space-4);
  background: linear-gradient(
    145deg,
    var(--color-accent-lilac) 0%,
    var(--color-brand-periwinkle) 100%
  );
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: var(--shadow-card);
}

.stage-top {
  display: flex;
  align-items: center;
  gap: 14px;
}

.stage-cover-frame {
  width: 84px;
  height: 84px;
  border-radius: var(--radius-md);
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: var(--shadow-cover);
}

.stage-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.stage-readout {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stage-status-pill {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.stage-clock {
  display: flex;
  align-items: baseline;
  gap: 4px;
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stage-clock__elapsed {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.stage-clock__total {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-on-pastel);
}

.stage-chapter-cue {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-on-pastel);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stage-eq-tray {
  padding: 6px var(--space-3);
  border-radius: var(--radius-md);
  background-color: var(--color-glass-white);
}

/* Episode Meta & Transport */
.player-controls-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.episode-heading-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.episode-title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.24;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.episode-hosts {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.scrubber-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.scrubber-track {
  width: 100%;
  height: 6px;
  border-radius: var(--radius-pill);
  background-color: var(--color-border-subtle);
  overflow: hidden;
}

.scrubber-fill {
  width: 100%;
  height: 100%;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-obsidian);
  transform-origin: left center;
  transition: transform var(--motion-panel) var(--ease-move);
}

.scrubber-clocks {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.transport-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.speed-pill-btn {
  min-height: 44px;
  min-width: 58px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.speed-pill-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .speed-pill-btn:hover {
    background-color: var(--color-surface-subtle);
  }
}

.skip-pill-btn {
  min-height: 44px;
  min-width: 52px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.skip-pill-btn:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .skip-pill-btn:hover {
    background-color: var(--color-surface-subtle);
  }
}

.play-pause-cta {
  flex: 1;
  min-width: 92px;
  max-width: 140px;
  min-height: 46px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
  font-size: var(--type-body);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.play-pause-cta:active {
  transform: scale(var(--scale-press));
}

@media (hover: hover) {
  .play-pause-cta:hover {
    background-color: var(--color-brand-primary-hover);
  }
}

/* Interactive Chapter List Card */
.chapters-card {
  background-color: var(--color-surface-card);
  border-radius: var(--radius-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  padding: 14px var(--space-4);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chapters-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.chapters-title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
}

.chapters-index {
  font-size: var(--type-caption);
  font-weight: 700;
  color: var(--color-text-muted);
  white-space: nowrap;
}

.chapter-progress-rail {
  position: relative;
  width: 100%;
  height: 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  overflow: hidden;
}

.chapter-active-indicator {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-obsidian);
  transform-origin: left center;
  transition: transform var(--motion-panel) var(--ease-move);
}

.chapter-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.chapter-row {
  width: 100%;
  min-height: 44px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background-color: transparent;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.chapter-row:active {
  transform: scale(var(--scale-press));
}

.chapter-row.is-active {
  background-color: var(--color-brand-soft);
}

@media (hover: hover) {
  .chapter-row:hover:not(.is-active) {
    background-color: var(--color-surface-subtle);
  }
}

.chapter-ts {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.chapter-row.is-active .chapter-ts {
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

.chapter-name {
  flex: 1;
  min-width: 0;
  font-size: var(--type-body);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chapter-len {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-muted);
  white-space: nowrap;
}
</style>
