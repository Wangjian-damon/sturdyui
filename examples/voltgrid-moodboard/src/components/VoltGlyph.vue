<script setup lang="ts">
import type { VoltIconName } from '../data/charging';

withDefaults(
  defineProps<{
    name: VoltIconName;
    size?: number;
  }>(),
  { size: 18 }
);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'bolt'">
      <polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'stations'">
      <rect x="4" y="4" width="11" height="16" rx="2" />
      <path d="M8 9h3" />
      <path d="M15 8h2a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2" />
      <path d="M3 20h13" />
    </template>
    <template v-else-if="name === 'battery'">
      <rect x="2" y="7" width="17" height="10" rx="2.5" />
      <path d="M22 10v4" />
      <path d="M11 9.5L8.8 12.5h2.4L10 14.5" />
    </template>
    <template v-else-if="name === 'history'">
      <circle cx="12" cy="12" r="8.5" />
      <polyline points="12 7.5 12 12 15.5 14" />
    </template>
    <template v-else-if="name === 'plug'">
      <path d="M9 3v5" />
      <path d="M15 3v5" />
      <path d="M6 8h12v3a6 6 0 0 1-12 0V8Z" />
      <path d="M12 17v4" />
    </template>
    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </template>
    <template v-else-if="name === 'leaf'">
      <path d="M19 5c-6 0-12 4-12 12 0 1 .2 1.7.5 2.5C15 19.5 19 14 19 5Z" />
      <path d="M7 19c2-3 5-6 9-9" />
    </template>
    <template v-else-if="name === 'chevron'">
      <polyline points="9 6 15 12 9 18" />
    </template>
    <template v-else-if="name === 'close'">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </template>
    <template v-else-if="name === 'pause'">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'play'">
      <polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'power'">
      <path d="M12 3v8" />
      <path d="M6.8 6.8a7.5 7.5 0 1 0 10.4 0" />
    </template>
    <template v-else-if="name === 'shield'">
      <path d="M12 3l7 3v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6l7-3Z" />
      <polyline points="9 12 11 14 15 10" />
    </template>
    <template v-else-if="name === 'receipt'">
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
    </template>
  </svg>
</template>
