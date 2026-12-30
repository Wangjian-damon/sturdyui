// ==========================================================================
// Chapter 3: 4-Tier Gate Lens
// Phase 1 (0.00..0.38): Zero-Reflow Canvas 2D Mobile <-> Desktop Morph
// Phase 2 (0.34..0.72): Isometric 3D Exploded 4-Tier Gate Stack (preserve-3d)
// Phase 3 (0.68..1.00): Interactive Before/After data-sturdy-loc Self-Healing
// ==========================================================================

import {
  clamp,
  lerp,
  damp,
  smoothstep,
  prefersReducedMotion,
} from './shared.js';
import { createShapeSvg } from './shapes.js';
import { createWorkbenchCanvas } from './workbench.js';

export function createCraftLens() {
  const workbench = createWorkbenchCanvas();

  const phaseBtns = [...document.querySelectorAll('[data-craft-phase]')];
  const copyPanes = [
    document.getElementById('craft-copy-0'),
    document.getElementById('craft-copy-1'),
    document.getElementById('craft-copy-2'),
  ];
  const stagePanes = [
    document.getElementById('craft-stage-0'),
    document.getElementById('craft-stage-1'),
    document.getElementById('craft-stage-2'),
  ];

  const stack3d = document.getElementById('stack-3d');
  const stackScene = document.getElementById('stack-scene');
  const stackBlob = document.getElementById('stack-backdrop-blob');
  const lvBadge = document.getElementById('lv-5-badge');
  const explodeToggle = document.getElementById('explode-toggle-btn');

  if (stackBlob) stackBlob.innerHTML = createShapeSvg('ambientBlob');
  if (lvBadge) lvBadge.insertAdjacentHTML('afterbegin', createShapeSvg('cookie12'));

  const healCard = document.getElementById('heal-card');
  const healStatusPill = document.getElementById('heal-status-pill');
  const btnBefore = document.getElementById('heal-btn-before');
  const btnAfter = document.getElementById('heal-btn-after');

  let lang = 'zh';
  let activePhase = 0;
  let manualPhase = null;
  let manualPhaseUntil = 0;
  let curPhaseProgress = 0;

  let explodePinned = null;
  let curExplode = 0.72;
  let lastExplodeWritten = -1;

  let isHealed = true;
  let manualHealUntil = 0;

  function syncExplodeLabel() {
    if (!explodeToggle) return;
    const flat = explodePinned !== null && explodePinned < 0.5;
    explodeToggle.textContent =
      lang === 'en'
        ? flat ? 'Expand 3D Gate Stack' : 'Flatten Stack'
        : flat ? '展开 3D 门禁栈' : '还原平面视图';
  }

  function applyHealState(healed) {
    isHealed = healed;
    if (healCard) {
      healCard.classList.toggle('is-healed', healed);
      healCard.classList.toggle('is-broken', !healed);
    }
    if (healStatusPill) {
      healStatusPill.textContent = healed ? 'G: 100 · PASS' : 'G: 62 · 2 BLOCKERS';
    }
    btnBefore?.classList.toggle('is-active', !healed);
    btnAfter?.classList.toggle('is-active', healed);
  }

  function applyPane(el, alpha, scale, shiftY) {
    if (!el) return;
    const vis = alpha > 0.03;
    el.style.opacity = alpha.toFixed(3);
    el.style.visibility = vis ? 'visible' : 'hidden';
    el.style.pointerEvents = alpha > 0.45 ? 'auto' : 'none';
    el.inert = alpha <= 0.45;
    if (vis) {
      el.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    }
  }

  const PHASE_ANCHORS = [0.16, 0.54, 0.88];
  phaseBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.craftPhase);
      if (window.innerWidth <= 1060 || prefersReducedMotion()) {
        manualPhase = PHASE_ANCHORS[idx];
        manualPhaseUntil = performance.now() + 999999;
        if (prefersReducedMotion()) {
          curPhaseProgress = manualPhase;
          update(manualPhase, 0.016, performance.now() / 1000, false);
        }
      } else {
        const sec = document.getElementById('craft');
        if (!sec) return;
        const span = Math.max(1, sec.offsetHeight - window.innerHeight);
        window.scrollTo({
          top: sec.offsetTop + span * PHASE_ANCHORS[idx],
          behavior: 'smooth',
        });
      }
    });
  });

  explodeToggle?.addEventListener('click', () => {
    explodePinned = explodePinned === 0.08 ? 0.92 : 0.08;
    syncExplodeLabel();
  });

  btnBefore?.addEventListener('click', () => {
    manualHealUntil = performance.now() + 4500;
    applyHealState(false);
  });

  btnAfter?.addEventListener('click', () => {
    manualHealUntil = performance.now() + 4500;
    applyHealState(true);
  });

  if (stackScene && window.matchMedia('(hover: hover)').matches) {
    stackScene.addEventListener('pointermove', (e) => {
      if (prefersReducedMotion() || !stack3d) return;
      const rect = stackScene.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      stack3d.style.setProperty('--tilt-x', `${(-ny * 6).toFixed(2)}deg`);
      stack3d.style.setProperty('--tilt-y', `${(nx * 6).toFixed(2)}deg`);
    });
    stackScene.addEventListener('pointerleave', () => {
      stack3d?.style.setProperty('--tilt-x', '0deg');
      stack3d?.style.setProperty('--tilt-y', '0deg');
    });
  }

  function update(scrollProgress, dt, time, isScrolling) {
    const now = performance.now();
    const reduced = prefersReducedMotion();
    const isDiscrete = window.innerWidth <= 1060 || reduced;

    if (!isDiscrete && isScrolling && now > manualPhaseUntil) {
      manualPhase = null;
    }

    const desiredP =
      manualPhase !== null
        ? manualPhase
        : isDiscrete
          ? PHASE_ANCHORS[activePhase]
          : clamp(scrollProgress, 0, 1);
    curPhaseProgress = reduced ? desiredP : damp(curPhaseProgress, desiredP, 11, dt);
    const p = curPhaseProgress;

    const a0 = 1 - smoothstep(0.32, 0.42, p);
    const a1 = smoothstep(0.32, 0.43, p) * (1 - smoothstep(0.65, 0.75, p));
    const a2 = smoothstep(0.66, 0.76, p);

    applyPane(copyPanes[0], a0, 1, reduced ? 0 : -smoothstep(0.32, 0.42, p) * 18);
    applyPane(
      copyPanes[1],
      a1,
      1,
      reduced ? 0 : lerp(18, 0, smoothstep(0.32, 0.43, p)) - smoothstep(0.65, 0.75, p) * 18
    );
    applyPane(copyPanes[2], a2, 1, reduced ? 0 : lerp(18, 0, smoothstep(0.66, 0.76, p)));

    applyPane(stagePanes[0], a0, reduced ? 1 : lerp(1, 0.92, smoothstep(0.32, 0.42, p)), 0);
    applyPane(
      stagePanes[1],
      a1,
      reduced ? 1 : lerp(0.92, 1, smoothstep(0.32, 0.43, p)) * lerp(1, 1.06, smoothstep(0.65, 0.75, p)),
      0
    );
    applyPane(stagePanes[2], a2, reduced ? 1 : lerp(0.92, 1, smoothstep(0.66, 0.76, p)), 0);

    const nextIdx = p < 0.37 ? 0 : p < 0.70 ? 1 : 2;
    if (nextIdx !== activePhase) {
      activePhase = nextIdx;
      phaseBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.craftPhase) === activePhase));
    }

    if (a0 > 0.02) {
      const morphT = clamp((p - 0.04) / 0.28, 0, 1);
      workbench.draw(morphT, dt, time, isScrolling);
    }

    if (a1 > 0.02) {
      const openUp = smoothstep(0.34, 0.52, p);
      const flattenForNext = 1 - smoothstep(0.62, 0.74, p) * 0.75;
      const scrollExp = isDiscrete ? 0.75 : clamp(openUp * flattenForNext, 0.12, 0.96);
      const desiredExp = explodePinned !== null ? explodePinned : scrollExp;
      curExplode = reduced ? desiredExp : damp(curExplode, desiredExp, 10, dt);
      if (Math.abs(curExplode - lastExplodeWritten) > 0.0005) {
        lastExplodeWritten = curExplode;
        stack3d?.style.setProperty('--explode', curExplode.toFixed(3));
      }
    }

    // Phase 3: Scroll smoothly switches from Before (broken layout) -> After (self-healed G=100)
    if (a2 > 0.02 && !isDiscrete && isScrolling && now > manualHealUntil) {
      const shouldBeHealed = p >= 0.84;
      if (shouldBeHealed !== isHealed) {
        applyHealState(shouldBeHealed);
      }
    }
  }

  function resize() {
    workbench.resize();
    if (window.innerWidth > 1060 && !prefersReducedMotion()) {
      manualPhase = null;
    } else {
      const snapAnchor = PHASE_ANCHORS[activePhase] ?? 0.16;
      curPhaseProgress = snapAnchor;
      manualPhase = snapAnchor;
      update(snapAnchor, 0.016, performance.now() / 1000, false);
    }
  }

  function setLocale(nextLang) {
    lang = nextLang === 'en' ? 'en' : 'zh';
    syncExplodeLabel();
    workbench.setLocale(lang);
  }

  syncExplodeLabel();
  applyHealState(true);
  update(0, 0.016, 0, false);

  return {
    update,
    resize,
    setLocale,
    refreshTheme: () => workbench.refreshTheme(),
  };
}
