<script setup lang="ts">
import {
  CLIP_TAG_FILTERS,
  type ClipNoteItem,
  type ClipTagFilter,
} from '../data/podcasts';
import EchoGlyph from '../components/EchoGlyph.vue';

defineProps<{
  activeTag: ClipTagFilter;
  clips: readonly ClipNoteItem[];
  totalClipsCount: number;
}>();

const emit = defineEmits<{
  'select-tag': [tag: ClipTagFilter];
  'open-new-clip': [];
  'toggle-star': [clipId: string];
  'copy-clip': [clipId: string];
  'jump-clip': [clip: ClipNoteItem];
}>();
</script>

<template>
  <div class="clips-view">
    <!-- Top Header + Obsidian + New Clip CTA -->
    <header class="clips-header">
      <div class="clips-header__copy">
        <h1 class="clips-title">Clip Notes</h1>
        <p class="clips-count tabular-nums">
          {{ totalClipsCount }} timestamped moments
        </p>
      </div>

      <button
        type="button"
        class="pill-cta-obsidian new-clip-trigger"
        @click="emit('open-new-clip')"
      >
        <EchoGlyph name="plus" :size="15" />
        <span>New Clip</span>
      </button>
    </header>

    <!-- Tag Filter Pills -->
    <div class="clips-filter-row" role="group" aria-label="Filter clips by tag">
      <button
        v-for="tag in CLIP_TAG_FILTERS"
        :key="tag"
        type="button"
        class="tag-chip"
        :class="{ 'is-active': activeTag === tag }"
        :aria-pressed="activeTag === tag"
        @click="emit('select-tag', tag)"
      >
        <span class="tag-chip__label">{{ tag }}</span>
      </button>
    </div>

    <!-- Empty Filter Fallback -->
    <div v-if="clips.length === 0" class="clips-empty-card">
      <p class="clips-empty-text">No clips saved under this tag yet.</p>
    </div>

    <!-- Alternating Color-Blocked Editorial Quote Cards -->
    <ul v-else class="clips-list">
      <li v-for="clip in clips" :key="clip.id">
        <article class="clip-card" :class="`tone-${clip.tone}`">
          <div class="clip-card__top">
            <div class="clip-card__badges">
              <button
                type="button"
                class="clip-ts-btn"
                :aria-label="`Jump to ${clip.timestamp} in ${clip.sourceLabel}`"
                @click="emit('jump-clip', clip)"
              >
                <span class="clip-ts-pill mono-text tabular-nums">
                  <EchoGlyph name="play" :size="11" />
                  <span>{{ clip.timestamp }}</span>
                </span>
              </button>

              <span class="clip-tag-badge">{{ clip.category }}</span>
            </div>

            <div class="clip-card__actions">
              <button
                type="button"
                class="clip-icon-btn"
                :class="{ 'is-starred': clip.starred }"
                :aria-pressed="clip.starred"
                :aria-label="clip.starred ? 'Remove star from clip' : 'Star this clip'"
                @click="emit('toggle-star', clip.id)"
              >
                <span class="clip-icon-ring">
                  <EchoGlyph
                    :name="clip.starred ? 'starFilled' : 'star'"
                    :size="16"
                  />
                </span>
              </button>

              <button
                type="button"
                class="clip-icon-btn"
                aria-label="Copy clip quote"
                @click="emit('copy-clip', clip.id)"
              >
                <span class="clip-icon-ring">
                  <EchoGlyph name="copy" :size="15" />
                </span>
              </button>
            </div>
          </div>

          <blockquote class="clip-quote">
            “{{ clip.quote }}”
          </blockquote>

          <footer class="clip-footer">
            <span class="clip-source">{{ clip.sourceLabel }}</span>
          </footer>
        </article>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.clips-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.clips-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.clips-header__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.clips-title {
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

.clips-count {
  font-size: var(--type-caption);
  font-weight: 500;
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-clip-trigger {
  flex-shrink: 0;
}

/* Tag Filter Pills */
.clips-filter-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0;
}

.clips-filter-row::-webkit-scrollbar {
  display: none;
}

.tag-chip {
  flex-shrink: 0;
  min-height: 44px;
  min-width: 44px;
  max-width: 100%;
  padding: 0 15px;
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

.tag-chip:active {
  transform: scale(var(--scale-press));
}

.tag-chip.is-active {
  background-color: var(--color-surface-obsidian);
  border-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

.tag-chip__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .tag-chip:hover:not(.is-active) {
    background-color: var(--color-surface-subtle);
  }
}

.clips-empty-card {
  padding: var(--space-6);
  border-radius: var(--radius-card);
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
  text-align: center;
}

.clips-empty-text {
  font-size: var(--type-caption);
  color: var(--color-text-secondary);
}

/* Alternating Editorial Quote Cards */
.clips-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.clip-card {
  border-radius: var(--radius-card);
  padding: 8px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: var(--shadow-card);
}

.tone-periwinkle {
  background-color: var(--color-brand-periwinkle);
}

.tone-amber {
  background-color: var(--color-accent-amber);
}

.tone-lilac {
  background-color: var(--color-accent-lilac);
}

.tone-white {
  background-color: var(--color-surface-card);
  border: 1px solid var(--color-border-subtle);
}

.clip-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.clip-card__badges {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

/* Full 44px touch target wrapping compact obsidian timestamp pill */
.clip-ts-btn {
  min-height: 44px;
  min-width: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  flex-shrink: 0;
  transition: transform var(--motion-press) var(--ease-press);
}

.clip-ts-btn:active {
  transform: scale(var(--scale-press));
}

.clip-ts-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.clip-tag-badge {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-white);
  color: var(--color-text-primary);
  font-size: 11px;
  font-weight: 700;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tone-white .clip-tag-badge {
  background-color: var(--color-surface-subtle);
}

.clip-card__actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 2px;
}

.clip-icon-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-primary);
  transition: transform var(--motion-press) var(--ease-press);
}

.clip-icon-btn:active {
  transform: scale(var(--scale-press));
}

.clip-icon-ring {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-pill);
  background-color: var(--color-glass-white);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color var(--motion-micro) var(--ease-enter);
}

.tone-white .clip-icon-ring {
  background-color: var(--color-surface-subtle);
}

.clip-icon-btn.is-starred .clip-icon-ring {
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

@media (hover: hover) {
  .clip-icon-btn:hover:not(.is-starred) .clip-icon-ring {
    background-color: var(--color-surface-card);
  }

  .tone-white .clip-icon-btn:hover:not(.is-starred) .clip-icon-ring {
    background-color: var(--color-surface-pressed);
  }
}

.clip-quote {
  font-size: var(--type-body);
  font-weight: 600;
  line-height: 1.42;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.clip-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.clip-source {
  font-size: var(--type-caption);
  font-weight: 600;
  color: var(--color-text-on-pastel);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tone-white .clip-source {
  color: var(--color-text-secondary);
}
</style>
