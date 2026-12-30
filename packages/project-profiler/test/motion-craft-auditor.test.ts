import { describe, expect, it } from 'vitest';
import { auditMotionCraft } from '../src/motion-craft-auditor';

describe('@sturdyui/project-profiler MOTION.md craft static auditor', () => {
  it('passes cleanly (craftScore=100, 0 issues) on compliant MOTION.md CSS/TSX/Vue files', () => {
    const res = auditMotionCraft([
      {
        relativePath: 'src/styles/button.css',
        content: `
.btn-primary {
  transition: transform 75ms cubic-bezier(0.2, 0, 0, 1), opacity 140ms cubic-bezier(0.22, 1, 0.36, 1);
  transform-origin: center;
}
.btn-primary:active {
  transform: scale(0.975);
}
.btn-primary:focus-visible {
  outline: 2px solid #1677ff;
  outline-offset: 2px;
}
@media (hover: hover) {
  .btn-primary:hover {
    opacity: 0.92;
  }
}
.progress-fill {
  transform: scaleX(0);
  transition: transform 240ms linear(0, 0.4, 0.85, 1);
}
.modal-exit {
  transition: opacity 140ms ease-in;
}
@media (prefers-reduced-motion: reduce) {
  .btn-primary,
  .progress-fill,
  .modal-exit {
    transition-duration: 0.01ms !important;
  }
}
`,
      },
      {
        relativePath: 'src/components/Row.tsx',
        content: `
export function Row() {
  return (
    <div className="flex items-center">
      <span className="flex-1 min-w-0 truncate">Long title</span>
      <button className="transition-transform duration-150 ease-out motion-reduce:transition-none focus-visible:ring-2 outline-none">
        Save
      </button>
    </div>
  );
}
`,
      },
    ]);

    expect(res.summary.passed).toBe(true);
    expect(res.summary.craftScore).toBe(100);
    expect(res.summary.issueCount).toBe(0);
    expect(res.violations).toHaveLength(0);
  });

  it('catches all MOTION.md static violations across CSS, Tailwind, Framer Motion, and MiniProgram touchmove', () => {
    const res = auditMotionCraft([
      {
        relativePath: 'src/styles/bad.scss',
        content: `
.card {
  transition: all 600ms linear;
  will-change: width, height, top, left;
}
.card:hover {
  transform: translateY(-2px);
}
.drawer {
  transition: height 250ms ease-in;
}
.popover {
  transform: scale(0);
  outline: none;
}
`,
      },
      {
        relativePath: 'src/pages/OrderPage.tsx',
        content: `
export function OrderPage() {
  const onTouchMove = (e: any) => {
    this.setData({ offsetY: e.touches[0].clientY });
  };
  return (
    <div onTouchMove={onTouchMove}>
      <span className="flex-1 truncate">Missing min-w-0</span>
      <div className="transition-all duration-700 scale-0 ease-linear outline-none" />
      <motion.div animate={{ height: 240 }} />
    </div>
  );
}
`,
      },
    ]);

    expect(res.summary.passed).toBe(false);
    expect(res.summary.blockerCount).toBeGreaterThanOrEqual(4);
    expect(res.summary.craftScore).toBeLessThan(50);

    const triggered = new Set(res.summary.rulesTriggered);
    expect(triggered.has('no-transition-all')).toBe(true);
    expect(triggered.has('no-layout-transition')).toBe(true);
    expect(triggered.has('no-scale-zero')).toBe(true);
    expect(triggered.has('no-ease-in-enter')).toBe(true);
    expect(triggered.has('no-linear-ui-motion')).toBe(true);
    expect(triggered.has('no-unscoped-hover')).toBe(true);
    expect(triggered.has('no-outline-none')).toBe(true);
    expect(triggered.has('require-reduced-motion')).toBe(true);
    expect(triggered.has('max-ui-duration')).toBe(true);
    expect(triggered.has('truncate-needs-min-w-0')).toBe(true);
    expect(triggered.has('no-touchmove-setdata')).toBe(true);
    expect(triggered.has('no-will-change-abuse')).toBe(true);
  });

  it('respects motionContract.tempoMs.max and batch-level global reduced-motion stylesheet', () => {
    const res = auditMotionCraft(
      [
        {
          relativePath: 'src/styles/global.css',
          content: `
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
`,
        },
        {
          relativePath: 'src/components/Panel.css',
          content: `
.panel {
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}
`,
        },
      ],
      { maxTransitionDurationMs: 260 }
    );

    // Global reduced-motion satisfies require-reduced-motion; custom maxTransitionDurationMs=260 flags 320ms
    expect(res.summary.blockerCount).toBe(0);
    expect(res.summary.passed).toBe(true);
    expect(res.summary.rulesTriggered).toEqual(['max-ui-duration']);
  });

  it('handles edge cases without false positives or false negatives (single-line CSS, multi-line transition, custom props, no-preference, animate-none, JSX apostrophes, AST touchmove)', () => {
    // 1. False-positive resistance
    const clean = auditMotionCraft([
      {
        relativePath: 'src/styles/edge-clean.css',
        content: `
:root {
  --btn-transition: all 600ms linear;
  --focus-outline: none;
}
.modal-exit { transition: opacity 140ms ease-in; }
.instant-tab { transition: opacity 0ms; }
@media (prefers-reduced-motion: no-preference) {
  .smooth-btn { transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1); }
}
@media (prefers-reduced-motion: reduce) { .modal-exit { transition: all 0.01ms !important; } }
`,
      },
      {
        relativePath: 'src/components/EdgeClean.tsx',
        content: `
export function EdgeClean() {
  const onTouchMove = (e: any) => trackDrag(e);
  const onTouchEnd = () => {
    this.setData({ done: true });
  };
  return (
    <div onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <p>Don't miss out</p>
      {/* transition-all scale-0 duration-900 */}
      <span className="animate-none">Static badge</span>
    </div>
  );
}
`,
      },
    ]);
    expect(clean.summary.passed).toBe(true);
    expect(clean.summary.issueCount).toBe(0);

    // 2. False-negative resistance (multi-line transition, destructured touchmove setData, fake global reduced-motion)
    const dirty = auditMotionCraft([
      {
        relativePath: 'src/styles/reset.css',
        content: `
* { box-sizing: border-box; }
@media (prefers-reduced-motion: reduce) {
  .card * { transition-duration: 0.01ms !important; }
}
`,
      },
      {
        relativePath: 'src/styles/multiline.css',
        content: `
.card {
  transition:
    transform 150ms ease-out,
    600ms height linear;
}
.reordered {
  transition: 0.2s all ease-out;
}
`,
      },
      {
        relativePath: 'src/pages/DragPage.tsx',
        content: `
export class DragPage {
  onTouchMove = ({ touches }: any) => {
    this.setData({ y: touches[0].clientY });
  };
  render() {
    return (
      <div onTouchMove={this.onTouchMove} className="duration-150 sm:duration-700">
        <motion.div
          animate={{
            opacity: 1,
            marginTop: 24,
          }}
        />
      </div>
    );
  }
}
`,
      },
    ]);

    expect(dirty.summary.passed).toBe(false);
    const rules = new Set(dirty.summary.rulesTriggered);
    expect(rules.has('no-transition-all')).toBe(true);
    expect(rules.has('no-layout-transition')).toBe(true);
    expect(rules.has('no-linear-ui-motion')).toBe(true);
    expect(rules.has('max-ui-duration')).toBe(true);
    expect(rules.has('require-reduced-motion')).toBe(true);
    expect(rules.has('no-touchmove-setdata')).toBe(true);
  });

  it('flags bare v-if hard-cut overlays without <Transition> while sparing child/utility classes and <TransitionGroup>', () => {
    const hardCut = auditMotionCraft([
      {
        relativePath: 'src/pages/FilterPage.vue',
        content: `<template>
  <view class="page">
    <view v-if="open" class="filter-scrim" />
    <view v-if="step > 1" :class="dyn" class="confirm-modal" @tap="() => close()" role="dialog" aria-modal="true">
      <text>Picker</text>
    </view>
    <view v-if="err" class="modal-footer">Child block — not an overlay</view>
    <view v-if="blurOn" class="backdrop-blur-sm">Utility class — not an overlay</view>
    <view v-if="items.length === 0" class="empty-block" role="status">No data</view>
  </view>
</template>`,
      },
    ]);
    expect(hardCut.summary.rulesTriggered).toEqual(['no-hard-cut-overlay']);
    expect(hardCut.violations).toHaveLength(2);
    expect(hardCut.violations.every((v) => v.severity === 'warning')).toBe(true);
    expect(hardCut.violations.some((v) => v.selector === '.confirm-modal')).toBe(true);

    const smooth = auditMotionCraft([
      {
        relativePath: 'src/pages/SmoothFilterPage.vue',
        content: `<template>
  <view class="page">
    <view class="filter-scrim" :class="{ 'filter-scrim--open': open }" />
    <TransitionGroup name="toast">
      <view v-if="open" class="confirm-toast">Saved</view>
    </TransitionGroup>
    <Transition name="sheet">
      <view v-if="open" class="wheel-sheet" role="dialog" aria-modal="true">
        <text>Picker</text>
      </view>
    </Transition>
  </view>
</template>`,
      },
    ]);
    expect(smooth.summary.issueCount).toBe(0);
    expect(smooth.summary.craftScore).toBe(100);
  });

  it('catches per-frame layout reflow reads and style.width/height writes inside requestAnimationFrame while passing compositor-only rAF loops', () => {
    const janky = auditMotionCraft([
      {
        relativePath: 'src/scene.js',
        content: `
function tick(now) {
  const rect = el.getBoundingClientRect();
  const h = section.offsetHeight;
  shell.style.width = (320 + rect.top * 0.1) + 'px';
  shell.style.height = (500 + h * 0.01) + 'px';
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
`,
      },
    ]);
    expect(janky.summary.rulesTriggered).toEqual(
      expect.arrayContaining(['no-raf-layout-thrash', 'no-raf-layout-write'])
    );
    expect(janky.summary.blockerCount).toBeGreaterThanOrEqual(2);
    expect(janky.summary.passed).toBe(false);

    const iterJank = auditMotionCraft([
      {
        relativePath: 'src/deck-loop.js',
        content: `
function frame() {
  cards.forEach((card) => {
    const r = card.getBoundingClientRect();
    card.style.width = r.width + 'px';
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
`,
      },
    ]);
    expect(iterJank.summary.rulesTriggered).toEqual(
      expect.arrayContaining(['no-raf-layout-thrash', 'no-raf-layout-write'])
    );
    expect(iterJank.summary.passed).toBe(false);

    const smooth60 = auditMotionCraft([
      {
        relativePath: 'src/scene-smooth.js',
        content: `
let cachedTop = 0;
function measure() {
  cachedTop = el.getBoundingClientRect().top;
}
function tick() {
  const y = window.scrollY;
  shell.style.transform = 'translate3d(0, ' + (y - cachedTop) + 'px, 0) scale(1.02)';
  shell.style.opacity = '0.95';
  requestAnimationFrame(tick);
}
measure();
requestAnimationFrame(tick);
`,
      },
    ]);
    expect(smooth60.summary.issueCount).toBe(0);
    expect(smooth60.summary.passed).toBe(true);
  });
});
