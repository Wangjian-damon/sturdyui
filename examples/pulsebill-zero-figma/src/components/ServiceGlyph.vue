<script setup lang="ts">
import type { GlyphId } from '../data/subscriptions';

export type UiIconName =
  | GlyphId
  | 'plus'
  | 'filter'
  | 'chevron'
  | 'close'
  | 'check'
  | 'overview'
  | 'calendar'
  | 'chart'
  | 'pause'
  | 'play'
  | 'trash'
  | 'refresh';

withDefaults(
  defineProps<{
    name: UiIconName;
    size?: number;
  }>(),
  {
    size: 20,
  }
);
</script>

<template>
  <svg
    class="ui-glyph"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'cloud'">
      <path d="M7 18h10a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.2 8.7 3.8 3.8 0 0 0 7 18Z" />
    </template>
    <template v-else-if="name === 'wave'">
      <path d="M4 12v2" />
      <path d="M8 8v8" />
      <path d="M12 5v14" />
      <path d="M16 9v6" />
      <path d="M20 11v2" />
    </template>
    <template v-else-if="name === 'code'">
      <path d="m8 9-3 3 3 3" />
      <path d="m16 9 3 3-3 3" />
      <path d="m13.5 6.5-3 11" />
    </template>
    <template v-else-if="name === 'leaf'">
      <path d="M5 19c2-7 6-11 14-14-1 9-5 13-12 14" />
      <path d="M5 19c2-2 5-5 8-7" />
    </template>
    <template v-else-if="name === 'pulse'">
      <path d="M3 12h4l2.2-5.5 4.6 11L16.5 12H21" />
    </template>
    <template v-else-if="name === 'grid'">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </template>
    <template v-else-if="name === 'plus'">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </template>
    <template v-else-if="name === 'filter'">
      <path d="M4 7h16" />
      <path d="M7 12h10" />
      <path d="M10 17h4" />
    </template>
    <template v-else-if="name === 'chevron'">
      <path d="m9 6 6 6-6 6" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="m5 12.5 4.2 4.2L19 7" />
    </template>
    <template v-else-if="name === 'overview'">
      <rect x="4" y="4" width="16" height="6" rx="2" />
      <rect x="4" y="13" width="16" height="7" rx="2" />
    </template>
    <template v-else-if="name === 'calendar'">
      <rect x="4" y="5" width="16" height="15" rx="2.5" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M4 10h16" />
    </template>
    <template v-else-if="name === 'chart'">
      <path d="M5 19V11" />
      <path d="M12 19V6" />
      <path d="M19 19v-8" />
    </template>
    <template v-else-if="name === 'pause'">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </template>
    <template v-else-if="name === 'play'">
      <path d="m7 5 12 7-12 7V5Z" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M4 7h16" />
      <path d="M9 7V4.8c0-.44.36-.8.8-.8h4.4c.44 0 .8.36.8.8V7" />
      <path d="M7 7l.8 12.2a1.4 1.4 0 0 0 1.4 1.3h5.6a1.4 1.4 0 0 0 1.4-1.3L17 7" />
    </template>
    <template v-else-if="name === 'refresh'">
      <path d="M20 11a8 8 0 1 0 1.5 4.7" />
      <path d="M20 5v6h-6" />
    </template>
  </svg>
</template>

<style scoped>
.ui-glyph {
  display: block;
  flex-shrink: 0;
}
</style>
