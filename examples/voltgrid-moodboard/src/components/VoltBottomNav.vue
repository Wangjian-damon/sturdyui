<script setup lang="ts">
import type { VoltIconName, VoltTabId } from '../data/charging';
import VoltGlyph from './VoltGlyph.vue';

defineProps<{
  activeTab: VoltTabId;
}>();

const emit = defineEmits<{
  select: [tab: VoltTabId];
}>();

const items: ReadonlyArray<{ id: VoltTabId; label: string; icon: VoltIconName }> = [
  { id: 'stations', label: 'Stations', icon: 'stations' },
  { id: 'charge', label: 'Charge', icon: 'bolt' },
  { id: 'history', label: 'History', icon: 'history' },
];
</script>

<template>
  <nav class="volt-nav" aria-label="Primary navigation">
    <button
      v-for="tab in items"
      :key="tab.id"
      type="button"
      class="volt-nav__btn"
      :class="{ 'is-active': activeTab === tab.id }"
      :aria-current="activeTab === tab.id ? 'page' : undefined"
      @click="emit('select', tab.id)"
    >
      <span class="volt-nav__pill">
        <VoltGlyph :name="tab.icon" :size="18" />
      </span>
      <span class="volt-nav__label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.volt-nav {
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

.volt-nav__btn {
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

.volt-nav__btn:active {
  transform: scale(var(--scale-press));
}

.volt-nav__pill {
  width: 46px;
  height: 28px;
  border-radius: var(--radius-pill);
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color var(--motion-micro) var(--ease-enter),
    color var(--motion-micro) var(--ease-enter);
}

.volt-nav__btn.is-active {
  color: var(--color-text-primary);
}

.volt-nav__btn.is-active .volt-nav__pill {
  background-color: var(--color-brand-primary);
  color: var(--color-on-brand);
}

.volt-nav__label {
  display: block;
  max-width: 100%;
  padding: 0 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) {
  .volt-nav__btn:hover:not(.is-active) {
    color: var(--color-text-primary);
  }
}
</style>
