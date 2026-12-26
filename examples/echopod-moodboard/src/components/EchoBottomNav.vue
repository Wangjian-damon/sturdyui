<script setup lang="ts">
import type { EchoIconName, TabId } from '../data/podcasts';
import EchoGlyph from './EchoGlyph.vue';

defineProps<{
  activeTab: TabId;
}>();

const emit = defineEmits<{
  select: [tab: TabId];
}>();

const tabs: ReadonlyArray<{ id: TabId; label: string; icon: EchoIconName }> = [
  { id: 'discover', label: 'Discover', icon: 'discover' },
  { id: 'player', label: 'Player', icon: 'player' },
  { id: 'clips', label: 'Clips', icon: 'clips' },
];
</script>

<template>
  <nav class="echo-nav" aria-label="Primary navigation">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      class="echo-nav__btn"
      :class="{ 'is-active': activeTab === tab.id }"
      :aria-current="activeTab === tab.id ? 'page' : undefined"
      @click="emit('select', tab.id)"
    >
      <span class="echo-nav__pill">
        <EchoGlyph :name="tab.icon" :size="18" />
      </span>
      <span class="echo-nav__label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.echo-nav {
  position: fixed;
  left: 50%;
  bottom: 0;
  z-index: 30;
  transform: translateX(-50%);
  width: 100%;
  max-width: var(--shell-max-width);
  min-height: calc(var(--nav-height) + env(safe-area-inset-bottom, 0px));
  padding: 6px var(--space-3) calc(6px + env(safe-area-inset-bottom, 0px));
  background-color: var(--color-surface-card);
  border-top: 1px solid var(--color-border-subtle);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
}

.echo-nav__btn {
  min-height: 52px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--color-text-muted);
  border-radius: var(--radius-md);
  transition:
    color var(--motion-micro) var(--ease-enter),
    transform var(--motion-press) var(--ease-press);
}

.echo-nav__btn:active {
  transform: scale(var(--scale-press));
}

.echo-nav__pill {
  width: 44px;
  height: 28px;
  border-radius: var(--radius-pill);
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.echo-nav__btn.is-active {
  color: var(--color-text-primary);
}

.echo-nav__btn.is-active .echo-nav__pill {
  background-color: var(--color-surface-obsidian);
  color: var(--color-on-obsidian);
}

.echo-nav__label {
  display: block;
  max-width: 100%;
  padding: 0 4px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .echo-nav__btn:hover:not(.is-active) {
    color: var(--color-text-primary);
  }
}
</style>
