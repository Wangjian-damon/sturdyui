<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  playing: boolean;
  progressRatio: number;
}>();

const wrapRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

let rafId: number | null = null;
let resizeObserver: ResizeObserver | null = null;
let reducedMotionMedia: MediaQueryList | null = null;
let phase = 1.25;

const BAR_COUNT = 30;
const BASE_WEIGHTS = [
  0.26, 0.42, 0.64, 0.52, 0.78, 0.92, 0.68, 0.48, 0.84, 0.96,
  0.74, 0.56, 0.88, 0.62, 0.44, 0.82, 0.94, 0.72, 0.58, 0.86,
  0.66, 0.46, 0.76, 0.9, 0.6, 0.48, 0.7, 0.5, 0.36, 0.24,
];

function readThemeColors() {
  const styles = window.getComputedStyle(document.documentElement);
  return {
    active: styles.getPropertyValue('--color-eq-bar-primary').trim() || 'currentColor',
    accent: styles.getPropertyValue('--color-eq-bar-accent').trim() || 'currentColor',
    rest: styles.getPropertyValue('--color-eq-bar-rest').trim() || 'currentColor',
    rail: styles.getPropertyValue('--color-eq-rail').trim() || 'currentColor',
  };
}

function drawEqualizerFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  playing: boolean,
  progressRatio: number
): void {
  const palette = readThemeColors();
  ctx.clearRect(0, 0, width, height);

  const midY = height / 2;
  const maxBarH = height - 8;
  const minBarH = 6;
  const gap = Math.max(3, Math.floor(width / (BAR_COUNT * 2.9)));
  const barW = Math.max(3, (width - gap * (BAR_COUNT - 1)) / BAR_COUNT);
  const activeCount = Math.max(1, Math.round(progressRatio * BAR_COUNT));

  // Subtle center horizon hairline
  ctx.fillStyle = palette.rail;
  ctx.fillRect(0, Math.round(midY - 0.5), width, 1);

  for (let i = 0; i < BAR_COUNT; i += 1) {
    const base = BASE_WEIGHTS[i] ?? 0.5;
    const waveA = Math.sin(t * 3.1 + i * 0.58) * 0.24;
    const waveB = Math.cos(t * 1.9 - i * 0.37) * 0.14;
    const energy = playing
      ? Math.max(0.18, Math.min(1, base * 0.76 + waveA + waveB + 0.16))
      : Math.max(0.16, base * 0.42);
    const barH = Math.max(minBarH, energy * maxBarH);
    const x = i * (barW + gap);
    const y = midY - barH / 2;

    if (i < activeCount) {
      ctx.fillStyle = i % 5 === 0 ? palette.accent : palette.active;
    } else {
      ctx.fillStyle = palette.rest;
    }

    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, barW / 2);
    ctx.fill();
  }
}

function renderAndSchedule(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  const canvas = canvasRef.value;
  const wrap = wrapRef.value;
  if (!canvas || !wrap) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const logicalW = Math.max(180, Math.floor(wrap.clientWidth));
  const logicalH = 42;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(logicalW * dpr);
  canvas.height = Math.round(logicalH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !props.playing) {
    drawEqualizerFrame(
      ctx,
      logicalW,
      logicalH,
      1.65,
      props.playing && !reduced,
      props.progressRatio
    );
    return;
  }

  let lastTs = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    phase += dt * 1.15;
    drawEqualizerFrame(ctx, logicalW, logicalH, phase, true, props.progressRatio);
    rafId = requestAnimationFrame(loop);
  };

  drawEqualizerFrame(ctx, logicalW, logicalH, phase, true, props.progressRatio);
  rafId = requestAnimationFrame(loop);
}

watch(
  () => [props.playing, props.progressRatio] as const,
  () => {
    renderAndSchedule();
  }
);

onMounted(() => {
  reducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotionMedia.addEventListener('change', renderAndSchedule);
  if (typeof ResizeObserver !== 'undefined' && wrapRef.value) {
    resizeObserver = new ResizeObserver(() => renderAndSchedule());
    resizeObserver.observe(wrapRef.value);
  }
  renderAndSchedule();
});

onBeforeUnmount(() => {
  reducedMotionMedia?.removeEventListener('change', renderAndSchedule);
  resizeObserver?.disconnect();
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
});
</script>

<template>
  <div ref="wrapRef" class="eq-wrap" aria-hidden="true">
    <canvas ref="canvasRef" class="eq-canvas" />
  </div>
</template>

<style scoped>
.eq-wrap {
  width: 100%;
  height: 42px;
  min-width: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
}

.eq-canvas {
  width: 100%;
  height: 42px;
  display: block;
}
</style>
