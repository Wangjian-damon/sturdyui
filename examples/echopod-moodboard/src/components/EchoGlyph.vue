<script setup lang="ts">
import type { EchoIconName } from '../data/podcasts';

withDefaults(
  defineProps<{
    name: EchoIconName;
    size?: number;
  }>(),
  { size: 18 }
);
</script>

<template>
  <svg
    class="echo-glyph"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'discover'">
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.8 8.2 13.6 13.6 8.2 15.8 10.4 10.4 15.8 8.2" fill="currentColor" stroke="none" />
    </template>

    <template v-else-if="name === 'player'">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5" />
    </template>

    <template v-else-if="name === 'clips'">
      <path d="M6.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v14l-7-4-7 4V6a1.5 1.5 0 0 1 1.5-1.5Z" />
      <line x1="9.5" y1="9.5" x2="14.5" y2="9.5" />
    </template>

    <template v-else-if="name === 'play'">
      <polygon points="7.5 5.5 19 12 7.5 18.5 7.5 5.5" fill="currentColor" stroke="none" />
    </template>

    <template v-else-if="name === 'pause'">
      <rect x="6.5" y="5.5" width="3.8" height="13" rx="1.4" fill="currentColor" stroke="none" />
      <rect x="13.7" y="5.5" width="3.8" height="13" rx="1.4" fill="currentColor" stroke="none" />
    </template>

    <template v-else-if="name === 'rewind'">
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 8.8" />
      <polyline points="4.5 4.5 4.5 8.8 8.8 8.8" />
      <line x1="9.8" y1="10.2" x2="9.8" y2="14.6" />
      <path d="M13 10.2h2.2a1.2 1.2 0 0 1 0 2.2H13v2.2h2.5" />
    </template>

    <template v-else-if="name === 'forward'">
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3l2.2 2.1" />
      <polyline points="19.5 4.5 19.5 8.8 15.2 8.8" />
      <path d="M8.8 10.2h2.2a1.1 1.1 0 0 1 0 2.2H9.8" />
      <path d="M9.8 12.4h1.2a1.1 1.1 0 0 1 0 2.2H8.8" />
      <rect x="13.4" y="10.2" width="2.4" height="4.4" rx="1.1" />
    </template>

    <template v-else-if="name === 'bookmark'">
      <path d="M7 4.5h10a1 1 0 0 1 1 1v14.5l-6-3.6-6 3.6V5.5a1 1 0 0 1 1-1Z" />
    </template>

    <template v-else-if="name === 'bookmarkFilled'">
      <path d="M7 4.5h10a1 1 0 0 1 1 1v14.5l-6-3.6-6 3.6V5.5a1 1 0 0 1 1-1Z" fill="currentColor" />
    </template>

    <template v-else-if="name === 'moon'">
      <path d="M19.2 14.8A7.6 7.6 0 0 1 9.2 4.8a7.8 7.8 0 1 0 10 10Z" />
    </template>

    <template v-else-if="name === 'plus'">
      <line x1="12" y1="5.5" x2="12" y2="18.5" />
      <line x1="5.5" y1="12" x2="18.5" y2="12" />
    </template>

    <template v-else-if="name === 'close'">
      <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
      <line x1="17.5" y1="6.5" x2="6.5" y2="17.5" />
    </template>

    <template v-else-if="name === 'check'">
      <polyline points="5.5 12.5 10 17 18.5 7.5" />
    </template>

    <template v-else-if="name === 'star'">
      <polygon points="12 4.5 14.3 9.2 19.5 9.9 15.7 13.6 16.6 18.8 12 16.3 7.4 18.8 8.3 13.6 4.5 9.9 9.7 9.2 12 4.5" />
    </template>

    <template v-else-if="name === 'starFilled'">
      <polygon
        points="12 4.5 14.3 9.2 19.5 9.9 15.7 13.6 16.6 18.8 12 16.3 7.4 18.8 8.3 13.6 4.5 9.9 9.7 9.2 12 4.5"
        fill="currentColor"
      />
    </template>

    <template v-else-if="name === 'copy'">
      <rect x="9" y="9" width="10.5" height="10.5" rx="2.2" />
      <path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5h7.5A1.5 1.5 0 0 1 14 6v.5" />
    </template>

    <template v-else-if="name === 'chevronRight'">
      <polyline points="9.5 6.5 15 12 9.5 17.5" />
    </template>

    <template v-else-if="name === 'wave'">
      <line x1="4" y1="10" x2="4" y2="14" />
      <line x1="8" y1="7" x2="8" y2="17" />
      <line x1="12" y1="4.5" x2="12" y2="19.5" />
      <line x1="16" y1="8" x2="16" y2="16" />
      <line x1="20" y1="10.5" x2="20" y2="13.5" />
    </template>

    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="8.5" />
      <polyline points="12 7.5 12 12 15.2 13.8" />
    </template>

    <template v-else>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </template>
  </svg>
</template>

<style scoped>
.echo-glyph {
  display: block;
  flex-shrink: 0;
}
</style>
