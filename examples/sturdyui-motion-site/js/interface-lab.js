// ==========================================================================
// Chapter 4: Unified 3-Phase Continuous Craft & Responsive Morph Lens
// Phase 1 (0.00..0.38): Zero-Reflow Canvas 2D Mobile <-> Desktop Morph
// Phase 2 (0.34..0.72): Isometric 3D Exploded Luminance Stack (preserve-3d)
// Phase 3 (0.68..1.00): Macro G2 Superellipse vs Arc Mathematical Curvature Comb
// ==========================================================================

import {
  clamp,
  lerp,
  damp,
  smoothstep,
  easeInOutCubic,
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

  const combGuidePath = document.getElementById('comb-guide-path');
  const combCurvePath = document.getElementById('comb-curve-path');
  const combEnvelopePath = document.getElementById('comb-envelope-path');
  const combWhiskersPath = document.getElementById('comb-whiskers-path');
  const btnArc = document.getElementById('comb-btn-arc');
  const btnSuper = document.getElementById('comb-btn-super');
  const combExpReadout = document.getElementById('comb-exp-readout');
  const combContReadout = document.getElementById('comb-cont-readout');

  let activePhase = 0;
  let manualPhase = null;
  let manualPhaseUntil = 0;
  let curPhaseProgress = 0;

  let explodePinned = null;
  let curExplode = 0.72;
  let lastExplodeWritten = -1;

  let targetN = 4.4;
  let currentN = 4.4;
  let manualCombUntil = 0;

  // Exact equal-arc-length resampled superellipse curvature comb (|x|^n + |y|^n = 1)
  // Stretches corner reach smoothly from 1.0x (n=2 circular arc) toward 1.53x Apple continuous corner
  const CX = 278;
  const CY = 268;
  const BASE_R = 148;
  const LEAD = 78;
  const WHISKER_SCALE = 5400;

  function evalSuperellipse(t, n, reach) {
    const p = 2 / n;
    const ce = Math.max(Math.cos(t), 1e-5);
    const se = Math.max(Math.sin(t), 1e-5);
    const x = CX - reach * Math.pow(ce, p);
    const y = CY - reach * Math.pow(se, p);

    const tx = reach * p * Math.pow(ce, p - 1) * se;
    const ty = -reach * p * Math.pow(se, p - 1) * ce;
    const speedSq = tx * tx + ty * ty;
    const speed = Math.sqrt(speedSq) || 1;
    const nx = ty / speed;
    const ny = -tx / speed;
    const num = reach * reach * p * p * Math.abs(2 - p) * Math.pow(se * ce, p - 1);
    const kappa = num / (speedSq * speed);
    return { x, y, nx, ny, kappa };
  }

  function renderCurvatureComb(n) {
    if (!combCurvePath || !combEnvelopePath || !combWhiskersPath) return;
    const morph = clamp((n - 2.0) / 2.4, 0, 1);
    const reach = BASE_R * lerp(1.0, 1.24, morph);
    const leadLen = Math.max(24, LEAD - (reach - BASE_R));

    // Dense raw evaluation -> equal arc-length resampling so every comb tooth stands at identical spacing
    const raw = [];
    for (let i = 0; i < 6; i++) {
      raw.push({ x: CX - reach, y: CY + leadLen * (1 - i / 6), nx: -1, ny: 0, kappa: 0 });
    }
    const eps = 0.012;
    const denseN = 120;
    for (let i = 0; i <= denseN; i++) {
      const t = eps + (i / denseN) * (Math.PI / 2 - eps * 2);
      raw.push(evalSuperellipse(t, n, reach));
    }
    for (let i = 1; i <= 6; i++) {
      raw.push({ x: CX + leadLen * (i / 6), y: CY - reach, nx: 0, ny: -1, kappa: 0 });
    }

    const cumLen = new Float64Array(raw.length);
    for (let i = 1; i < raw.length; i++) {
      cumLen[i] = cumLen[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    const totalLen = cumLen[raw.length - 1] || 1;
    const toothCount = 54;
    const samples = [];
    for (let i = 0, j = 0; i <= toothCount; i++) {
      const targetS = (i / toothCount) * totalLen;
      while (j < raw.length - 2 && cumLen[j + 1] < targetS) j++;
      const span = Math.max(1e-6, cumLen[j + 1] - cumLen[j]);
      const f = clamp((targetS - cumLen[j]) / span, 0, 1);
      const a = raw[j];
      const b = raw[j + 1];
      samples.push({
        x: lerp(a.x, b.x, f),
        y: lerp(a.y, b.y, f),
        nx: lerp(a.nx, b.nx, f),
        ny: lerp(a.ny, b.ny, f),
        kappa: lerp(a.kappa, b.kappa, f),
      });
    }

    let curveD = '';
    let envD = '';
    let whiskersD = '';
    samples.forEach((pt, idx) => {
      const len = Math.min(pt.kappa * WHISKER_SCALE, 108);
      const ex = pt.x + pt.nx * len;
      const ey = pt.y + pt.ny * len;
      const cmd = idx === 0 ? 'M' : 'L';
      curveD += `${cmd} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
      envD += `${cmd} ${ex.toFixed(1)} ${ey.toFixed(1)} `;
      if (len > 0.8) {
        whiskersD += `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)} `;
      }
    });

    combGuidePath?.setAttribute(
      'd',
      `M ${(CX - reach).toFixed(1)} ${(CY + leadLen).toFixed(1)} L ${(CX - reach).toFixed(1)} ${(CY - reach).toFixed(1)} L ${(CX + leadLen).toFixed(1)} ${(CY - reach).toFixed(1)}`
    );
    combCurvePath.setAttribute('d', curveD);
    combEnvelopePath.setAttribute('d', envD);
    combWhiskersPath.setAttribute('d', whiskersD);

    if (combExpReadout) combExpReadout.textContent = `n = ${n.toFixed(2)}`;
    if (combContReadout) {
      combContReadout.textContent = n < 2.35 ? 'G1 · 曲率断崖突变' : 'G2 · 曲率连续归零';
    }
    if (btnArc) btnArc.classList.toggle('is-active', n < 3.1);
    if (btnSuper) btnSuper.classList.toggle('is-active', n >= 3.1);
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

  // Interactive phase pill jump (discrete in-place switch on mobile OR prefers-reduced-motion)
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
    explodeToggle.textContent = explodePinned < 0.5 ? '展开 3D 层级' : '还原平面视图';
  });

  btnArc?.addEventListener('click', () => {
    targetN = 2.0;
    manualCombUntil = performance.now() + 3800;
    if (prefersReducedMotion()) {
      currentN = targetN;
      renderCurvatureComb(currentN);
    }
  });

  btnSuper?.addEventListener('click', () => {
    targetN = 4.4;
    manualCombUntil = performance.now() + 3800;
    if (prefersReducedMotion()) {
      currentN = targetN;
      renderCurvatureComb(currentN);
    }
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

    // Continuous overlapping envelopes across all 3 phases (ZERO hard cuts!)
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

    // Right stage camera continuity: morph zooms slightly out into 3D stack -> zooms into corner comb
    applyPane(stagePanes[0], a0, reduced ? 1 : lerp(1, 0.92, smoothstep(0.32, 0.42, p)), 0);
    applyPane(
      stagePanes[1],
      a1,
      reduced ? 1 : lerp(0.92, 1, smoothstep(0.32, 0.43, p)) * lerp(1, 1.08, smoothstep(0.65, 0.75, p)),
      0
    );
    applyPane(stagePanes[2], a2, reduced ? 1 : lerp(0.9, 1, smoothstep(0.66, 0.76, p)), 0);

    const nextIdx = p < 0.37 ? 0 : p < 0.70 ? 1 : 2;
    if (nextIdx !== activePhase) {
      activePhase = nextIdx;
      phaseBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.craftPhase) === activePhase));
    }

    // Phase 1: Zero-reflow Canvas 2D Mobile <-> Desktop Morph
    if (a0 > 0.02) {
      const morphT = clamp((p - 0.04) / 0.28, 0, 1);
      workbench.draw(morphT, dt, time, isScrolling);
    }

    // Phase 2: 3D Exploded Layer Stack (opens cleanly 0.35 -> 0.55, collapses smoothly 0.62 -> 0.74 into corner!)
    if (a1 > 0.02) {
      const openUp = smoothstep(0.34, 0.52, p);
      const flattenForCorner = 1 - smoothstep(0.62, 0.74, p) * 0.75;
      const scrollExp = isDiscrete ? 0.75 : clamp(openUp * flattenForCorner, 0.12, 0.96);
      const desiredExp = explodePinned !== null ? explodePinned : scrollExp;
      curExplode = reduced ? desiredExp : damp(curExplode, desiredExp, 10, dt);
      if (Math.abs(curExplode - lastExplodeWritten) > 0.0005) {
        lastExplodeWritten = curExplode;
        stack3d?.style.setProperty('--explode', curExplode.toFixed(3));
      }
    }

    // Phase 3: Mathematical Curvature Comb (scrubs Arc n=2.0 -> Superellipse n=4.4 smoothly!)
    if (a2 > 0.02) {
      if (!isDiscrete && isScrolling && now > manualCombUntil) {
        const combT = clamp((p - 0.74) / 0.20, 0, 1);
        targetN = lerp(2.0, 4.4, easeInOutCubic(combT));
      }
      if (Math.abs(targetN - currentN) > 0.004) {
        currentN = reduced ? targetN : damp(currentN, targetN, 10, dt);
        renderCurvatureComb(currentN);
      }
    }
  }

  function resize() {
    workbench.resize();
    if (window.innerWidth > 1060 && !prefersReducedMotion()) {
      manualPhase = null;
    } else {
      // Snap to nearest discrete phase anchor so desktop->mobile mid-crossfade never ghosts
      const snapAnchor = PHASE_ANCHORS[activePhase] ?? 0.16;
      curPhaseProgress = snapAnchor;
      manualPhase = snapAnchor;
      update(snapAnchor, 0.016, performance.now() / 1000, false);
    }
  }

  renderCurvatureComb(currentN);
  update(0, 0.016, 0, false);

  return {
    update,
    resize,
    refreshTheme: () => workbench.refreshTheme(),
  };
}
