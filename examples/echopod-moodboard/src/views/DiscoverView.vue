<script setup lang="ts">
import {
  TOPIC_FILTERS,
  type PodcastEpisode,
  type TopicFilter,
} from '../data/podcasts';
import EchoGlyph from '../components/EchoGlyph.vue';

defineProps<{
  weeklyMinutes: number;
  activeTopic: TopicFilter;
  editorsPick: PodcastEpisode;
  featuredSeries: {
    id: string;
    title: string;
    eyebrow: string;
    episodeCount: number;
    host: string;
    summary: string;
    cover: string;
  };
  queueEpisodes: readonly PodcastEpisode[];
  currentEpisodeId: string;
  isPlaying: boolean;
}>();

const emit = defineEmits<{
  'select-topic': [topic: TopicFilter];
  'play-episode': [episodeId: string];
  'toggle-bookmark': [episodeId: string];
  'open-series': [];
}>();
</script>

<template>
  <div class="discover-view">
    <!-- Editorial Masthead: wordmark + weekly listening counter (no avatar greeting or search bar) -->
    <header class="discover-masthead">
      <div class="masthead-brand">
        <h1 class="masthead-title">EchoPod</h1>
      </div>

      <div class="listening-pill" aria-label="Weekly listening time">
        <EchoGlyph name="wave" :size="15" />
        <span class="listening-pill__text tabular-nums">
          {{ weeklyMinutes }}m this week
        </span>
      </div>
    </header>

    <!-- Horizontal Topic Filter Chips -->
    <div class="topic-strip" role="group" aria-label="Filter podcasts by topic">
      <button
        v-for="topic in TOPIC_FILTERS"
        :key="topic"
        type="button"
        class="topic-chip"
        :class="{ 'is-active': activeTopic === topic }"
        :aria-pressed="activeTopic === topic"
        @click="emit('select-topic', topic)"
      >
        <span class="topic-chip__label">{{ topic }}</span>
      </button>
    </div>

    <!-- Warm Amber Editor's Pick Compact Episode Card -->
    <article class="editors-pick-card" aria-labelledby="editors-pick-title">
      <div class="card-meta-bar">
        <span class="card-eyebrow-pill">Editor's Pick</span>
        <span class="card-duration-pill mono-text tabular-nums">
          {{ editorsPick.durationMin }} min
        </span>
      </div>

      <div class="editors-pick-body">
        <div class="editors-pick-cover">
          <img
            :src="editorsPick.cover"
            :alt="editorsPick.title"
            class="cover-img"
            width="88"
            height="88"
          />
        </div>

        <div class="editors-pick-copy">
          <h2 id="editors-pick-title" class="editors-pick-title">
            {{ editorsPick.title }}
          </h2>
          <p class="editors-pick-sub">{{ editorsPick.show }}</p>

          <div class="editors-pick-actions">
            <button
              type="button"
              class="pill-cta-obsidian editors-play-btn"
              @click="emit('play-episode', editorsPick.id)"
            >
              <EchoGlyph
                :name="currentEpisodeId === editorsPick.id && isPlaying ? 'pause' : 'play'"
                :size="14"
              />
              <span>
                {{ currentEpisodeId === editorsPick.id && isPlaying ? 'Playing' : 'Play' }}
              </span>
            </button>
          </div>
        </div>
      </div>
    </article>

    <!-- Soft Periwinkle Featured Series Card -->
    <section class="featured-series-card" aria-labelledby="featured-series-title">
      <div class="series-top">
        <div class="series-copy">
          <div class="series-badges">
            <span class="card-eyebrow-pill">{{ featuredSeries.eyebrow }}</span>
            <span class="series-count-badge tabular-nums">
              {{ featuredSeries.episodeCount }} episodes
            </span>
          </div>
          <h2 id="featured-series-title" class="series-title">
            {{ featuredSeries.title }}
          </h2>
          <p class="series-summary">{{ featuredSeries.summary }}</p>
        </div>

        <div class="series-cover-frame">
          <img
            :src="featuredSeries.cover"
            :alt="featuredSeries.title"
            class="cover-img"
            width="68"
            height="68"
          />
        </div>
      </div>

      <button
        type="button"
        class="series-card-trigger"
        @click="emit('open-series')"
      >
        <span class="series-card-trigger__label">
          Browse {{ featuredSeries.episodeCount }} episodes
        </span>
        <EchoGlyph name="chevronRight" :size="16" />
      </button>
    </section>

    <!-- Clean White Up Next Queue List -->
    <section class="queue-section" aria-labelledby="queue-heading">
      <div class="section-header">
        <h2 id="queue-heading" class="section-title">Up Next Queue</h2>
        <span class="section-count tabular-nums">
          {{ queueEpisodes.length }} queued
        </span>
      </div>

      <div v-if="queueEpisodes.length === 0" class="queue-empty-card">
        <p class="queue-empty-text">No queued episodes match this topic yet.</p>
      </div>

      <ul v-else class="queue-card">
        <li v-for="ep in queueEpisodes" :key="ep.id" class="queue-row">
          <div class="queue-row__left">
            <div class="queue-cover-frame">
              <img
                :src="ep.cover"
                :alt="ep.title"
                class="cover-img"
                width="48"
                height="48"
              />
            </div>

            <div class="queue-row__text">
              <p class="queue-row__title">{{ ep.queueTitle ?? ep.title }}</p>
              <div class="queue-row__meta">
                <span class="queue-row__show">{{ ep.show }}</span>
                <span class="queue-duration-badge mono-text tabular-nums">
                  {{ ep.durationMin }}m
                </span>
              </div>
            </div>
          </div>

          <div class="queue-row__actions">
            <button
              type="button"
              class="queue-icon-hit"
              :class="{ 'is-bookmarked': ep.bookmarked }"
              :aria-pressed="ep.bookmarked"
              :aria-label="ep.bookmarked ? `Remove bookmark for ${ep.title}` : `Bookmark ${ep.title}`"
              @click="emit('toggle-bookmark', ep.id)"
            >
              <span class="queue-icon-ring">
                <EchoGlyph
                  :name="ep.bookmarked ? 'bookmarkFilled' : 'bookmark'"
                  :size="15"
                />
              </span>
            </button>

            <button
              type="button"
              class="queue-icon-hit"
              :class="{ 'is-playing': currentEpisodeId === ep.id }"
              :aria-label="`Play ${ep.title}`"
              @click="emit('play-episode', ep.id)"
            >
              <span class="queue-icon-ring queue-icon-ring--play">
                <EchoGlyph
                  :name="currentEpisodeId === ep.id && isPlaying ? 'pause' : 'play'"
                  :size="14"
                />
              </span>
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.discover-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.discover-masthead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.masthead-brand {
  min-width: 0;
  flex: 1;
}

.masthead-title {
  font-family: var(--font-display);
  font-size: var(--type-hero-metric);
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: -0.03em;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.listening-pill {
  flex-shrink: 0;
  max-width: 60%;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  color: var(--color-text-primary);
}

.listening-pill__text {
  font-size: var(--type-caption);
  font-weight: 700;
  line-height: 1.2;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Topic Filter Chips */
.topic-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0;
}

.topic-strip::-webkit-scrollbar {
  display: none;
}

.topic-chip {
  flex-shrink: 0;
  min-height: 44px;
  min-width: 44px;
  max-width: 100%;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter),
    border-color var(--motion-micro) var(--ease-enter);
}

.topic-chip:active {
  transform: scale(var(--scale-press));
}

.topic-chip.is-active {
  background-color: var(--color-surface-obsidian);
  border-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

.topic-chip__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .topic-chip:hover:not(.is-active) {
    background-color: var(--color-surface-subtle);
  }
}

/* Warm Amber Editor's Pick Card */
.editors-pick-card {
  background-color: var(--color-accent-amber);
  border-radius: var(--radius-card);
  padding: 14px var(--space-4);
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: var(--shadow-card);
}

.card-meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.card-eyebrow-pill {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-ink);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-duration-pill {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-white);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.editors-pick-body {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.editors-pick-cover {
  width: 80px;
  height: 80px;
  border-radius: var(--radius-md);
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: var(--shadow-cover);
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.editors-pick-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.editors-pick-title {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.editors-pick-sub {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-on-pastel);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.editors-pick-actions {
  margin-top: 2px;
  display: flex;
  align-items: center;
}

.editors-play-btn {
  padding: 0 18px;
}

/* Soft Periwinkle Featured Series Card */
.featured-series-card {
  background-color: var(--color-brand-periwinkle);
  border-radius: var(--radius-card);
  padding: 14px var(--space-4);
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: var(--shadow-card);
}

.series-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.series-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.series-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.series-count-badge {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-white);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.series-title {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.series-summary {
  font-size: var(--type-caption);
  font-weight: 500;
  line-height: 1.4;
  color: var(--color-text-on-pastel);
  overflow-wrap: anywhere;
}

.series-cover-frame {
  width: 64px;
  height: 64px;
  border-radius: var(--radius-md);
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: var(--shadow-cover);
}

.series-card-trigger {
  width: 100%;
  min-height: 44px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-white-strong);
  color: var(--color-text-primary);
  font-size: var(--type-caption);
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  transition:
    transform var(--motion-press) var(--ease-press),
    background-color var(--motion-micro) var(--ease-enter);
}

.series-card-trigger:active {
  transform: scale(var(--scale-press));
}

.series-card-trigger__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .series-card-trigger:hover {
    background-color: var(--color-surface-card);
  }
}

/* Clean White Up Next Queue List */
.queue-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.section-title {
  font-family: var(--font-display);
  font-size: var(--type-section);
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.section-count {
  flex-shrink: 0;
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-muted);
  white-space: nowrap;
}

.queue-empty-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  text-align: center;
}

.queue-empty-text {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
}

.queue-card {
  background-color: var(--color-surface-card);
  border-radius: var(--radius-card);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-card);
  padding: 4px var(--space-3);
  display: flex;
  flex-direction: column;
}

.queue-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 0;
}

.queue-row + .queue-row {
  border-top: 1px solid var(--color-border-subtle);
}

.queue-row__left {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

.queue-cover-frame {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-sm);
  overflow: hidden;
  flex-shrink: 0;
}

.queue-row__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.queue-row__title {
  font-size: var(--type-body);
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-row__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.queue-row__show {
  flex: 1;
  min-width: 0;
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-duration-badge {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-subtle);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.queue-row__actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 0;
}

.queue-icon-hit {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-primary);
  transition: transform var(--motion-press) var(--ease-press);
}

.queue-icon-hit:active {
  transform: scale(var(--scale-press));
}

.queue-icon-ring {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-card);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color var(--motion-micro) var(--ease-enter),
    border-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.queue-icon-hit.is-playing .queue-icon-ring--play {
  border-color: var(--color-surface-obsidian);
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

@media (hover: hover) {
  .queue-icon-hit:hover:not(.is-playing) .queue-icon-ring {
    background-color: var(--color-surface-subtle);
  }
}
</style>
