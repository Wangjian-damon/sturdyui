// ==========================================================================
// Chapter 2: Ratchet Core — One-Take Continuous Canvas 2D Engine
// - Zero getBoundingClientRect() inside rAF (all coordinates cached in resize)
// - Shared white scalloped core seamlessly travels & morphs across A -> B -> C
// - Uses 100% factual Sturdy UI engineering specs (GATE_SPEC_DATA)
// ==========================================================================

import {
  clamp,
  lerp,
  damp,
  smoothstep,
  easeOutCubic,
  easeInOutCubic,
  prefersReducedMotion,
  FLOW_ROUTES,
  GATE_SPEC_DATA,
} from './shared.js';
import { getShapePoints, morphShapePoints, tracePointsCanvas } from './shapes.js';

function splitCubicBezier(p0, p1, p2, p3, t) {
  const u = clamp(t, 0, 1);
  const lp = (a, b) => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) });
  const q0 = lp(p0, p1);
  const q1 = lp(p1, p2);
  const q2 = lp(p2, p3);
  const r0 = lp(q0, q1);
  const r1 = lp(q1, q2);
  const s = lp(r0, r1);
  return [p0, q0, r0, s];
}

function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  return {
    x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
    y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
  };
}

// Sample crisp straight-edged 6-axis hexagonal radar contour (no lumpy potato curves!)
function sampleRadarPoints(values, samples = 96) {
  const n = values.length;
  const vertices = new Array(n);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
    vertices[i] = { x: Math.cos(ang) * values[i], y: Math.sin(ang) * values[i] };
  }
  const out = new Array(samples);
  for (let i = 0; i < samples; i++) {
    const frac = (i / samples) * n;
    const i0 = Math.floor(frac) % n;
    const i1 = (i0 + 1) % n;
    const f = frac - Math.floor(frac);
    out[i] = {
      x: lerp(vertices[i0].x, vertices[i1].x, f),
      y: lerp(vertices[i0].y, vertices[i1].y, f),
    };
  }
  return out;
}

function traceHexRing(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createCoreEngine() {
  const canvas = document.getElementById('core-canvas');
  const stickyEl = document.getElementById('core-sticky');
  if (!canvas || !stickyEl) return { update() {}, resize() {}, setLocale() {} };

  const ctx = canvas.getContext('2d');
  const layerA = document.getElementById('core-layer-a');
  const layerB = document.getElementById('core-layer-b');
  const layerC = document.getElementById('core-layer-c');
  const stageNav = stickyEl.querySelector('.core-stage-nav');
  const stageBtns = [...document.querySelectorAll('.core-stage-btn')];
  const srcNodes = [...document.querySelectorAll('[data-flow-src]')];
  const dstNodes = [...document.querySelectorAll('[data-flow-dst]')];
  const flowCenterSlot = document.getElementById('flow-center-slot');
  const coreTagEl = document.getElementById('flow-core-tag');
  const ruleTextEl = document.getElementById('flow-rule-text');
  const polarAnchor = document.getElementById('perf-polar-anchor');

  let width = 1280;
  let height = 800;
  let dpr = 1;
  let isStackedMobile = false;
  let isCompactViewport = false;
  let cachedSrcAnchors = [];
  let cachedDstAnchors = [];
  let cachedHub = { x: 640, y: 400, r: 62 };
  let cachedPolar = { x: 960, y: 420, r: 155 };

  let activeRoute = 0;
  let routeTimer = 0;
  let userLockedRoute = false;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;

  if (window.matchMedia('(hover: hover)').matches) {
    stickyEl.addEventListener(
      'pointermove',
      (e) => {
        if (prefersReducedMotion()) return;
        pointerTargetX = clamp((e.clientX / Math.max(1, width) - 0.5) * 2, -1, 1);
        pointerTargetY = clamp((e.clientY / Math.max(1, height) - 0.5) * 2, -1, 1);
      },
      { passive: true }
    );
    stickyEl.addEventListener(
      'pointerleave',
      () => {
        pointerTargetX = 0;
        pointerTargetY = 0;
      },
      { passive: true }
    );
  }

  let activeMetric = 'coverage';
  let activeMode = 'all';
  let curSturdy = [...GATE_SPEC_DATA.coverage.modes.all.sturdy];
  let curBase = [...GATE_SPEC_DATA.coverage.modes.all.baseline];
  let lang = 'zh';
  let lastStageIdx = -1;
  let reducedStageP = 0.04;

  function renderActiveRoute() {
    const route = FLOW_ROUTES[activeRoute];
    srcNodes.forEach((n, i) => n.classList.toggle('is-active', i === route.srcIndex));
    dstNodes.forEach((n, i) => n.classList.toggle('is-active', i === route.dstIndex));
    if (coreTagEl) coreTagEl.textContent = route.coreTag;
    if (ruleTextEl) ruleTextEl.textContent = lang === 'en' ? route.ruleEn : route.ruleZh;
  }

  function setActiveRoute(idx, fromUser = false) {
    activeRoute = idx % FLOW_ROUTES.length;
    if (fromUser) {
      userLockedRoute = true;
      routeTimer = 0;
    }
    renderActiveRoute();
  }

  srcNodes.forEach((btn, i) => btn.addEventListener('click', () => setActiveRoute(i, true)));
  dstNodes.forEach((btn, i) => btn.addEventListener('click', () => setActiveRoute(i, true)));
  setActiveRoute(0, false);

  const metricBtns = [...document.querySelectorAll('[data-perf-metric]')];
  const modeBtns = [...document.querySelectorAll('[data-perf-dialect]')];
  const perfBigNum = document.getElementById('perf-big-num');
  const perfDeltaNote = document.getElementById('perf-delta-note');

  function syncPerfText() {
    const metricObj = GATE_SPEC_DATA[activeMetric] || GATE_SPEC_DATA.coverage;
    const modeObj = metricObj.modes[activeMode] || metricObj.modes.all;
    if (perfBigNum) perfBigNum.textContent = modeObj.value;
    if (perfDeltaNote) perfDeltaNote.textContent = lang === 'en' ? modeObj.noteEn : modeObj.noteZh;
    metricBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.perfMetric === activeMetric));
    modeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.perfDialect === activeMode));
  }

  metricBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      activeMetric = btn.dataset.perfMetric;
      syncPerfText();
    })
  );
  modeBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.perfDialect;
      syncPerfText();
    })
  );
  syncPerfText();

  stageBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetProgress = parseFloat(btn.dataset.coreJump || '0');
      if (prefersReducedMotion()) {
        reducedStageP = targetProgress;
        update(reducedStageP, 0.016, performance.now() / 1000);
        return;
      }
      const sec = document.getElementById('core');
      const hero = document.getElementById('top');
      if (!sec) return;
      const vh = window.innerHeight;
      const portalEnd = hero ? Math.max(0, hero.offsetHeight - vh) : vh;
      const coreSpan = Math.max(1, sec.offsetHeight - vh - portalEnd);
      window.scrollTo({
        top: sec.offsetTop + portalEnd + coreSpan * targetProgress,
        behavior: 'smooth',
      });
    });
  });

  function resize() {
    const hostRect = stickyEl.getBoundingClientRect();
    width = Math.max(320, hostRect.width);
    height = Math.max(520, hostRect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    isStackedMobile = window.matchMedia('(max-width: 679px)').matches;
    isCompactViewport = window.matchMedia('(max-width: 899px)').matches;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const saved = [layerB, layerC].map((el) => (el ? el.style.transform : ''));
    if (layerB) layerB.style.transform = 'none';
    if (layerC) layerC.style.transform = 'none';

    cachedSrcAnchors = srcNodes.map((n) => {
      const r = n.getBoundingClientRect();
      return {
        x: r.right - hostRect.left + 4,
        y: r.top - hostRect.top + r.height * 0.5,
      };
    });

    cachedDstAnchors = dstNodes.map((n) => {
      const r = n.getBoundingClientRect();
      return {
        x: r.left - hostRect.left - 4,
        y: r.top - hostRect.top + r.height * 0.5,
      };
    });

    if (flowCenterSlot) {
      const cr = flowCenterSlot.getBoundingClientRect();
      cachedHub = {
        x: cr.left - hostRect.left + cr.width * 0.5,
        y: cr.top - hostRect.top + cr.height * 0.5,
        r: isStackedMobile ? 38 : isCompactViewport ? 46 : 62,
      };
    }

    if (polarAnchor) {
      const pr = polarAnchor.getBoundingClientRect();
      cachedPolar = {
        x: pr.left - hostRect.left + pr.width * 0.5,
        y: pr.top - hostRect.top + pr.height * 0.5,
        r: Math.min(pr.width * (isCompactViewport ? 0.28 : 0.31), pr.height * (isCompactViewport ? 0.35 : 0.37)),
      };
    }

    if (layerB) layerB.style.transform = saved[0];
    if (layerC) layerC.style.transform = saved[1];
  }

  function applyScrubbedLayer(el, alpha, shiftY, portalOpen = true) {
    if (!el) return;
    const vis = alpha > 0.03;
    const interactive = portalOpen && alpha > 0.45;
    el.style.opacity = alpha.toFixed(3);
    el.style.visibility = vis ? 'visible' : 'hidden';
    el.style.pointerEvents = interactive ? 'auto' : 'none';
    el.inert = !interactive;
    if (vis) {
      el.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
    }
  }

  function update(rawProgress, dt, time, portalOpen = true) {
    ctx.clearRect(0, 0, width, height);
    const reduced = prefersReducedMotion();
    const progress = reduced ? reducedStageP : rawProgress;
    pointerX = reduced ? 0 : damp(pointerX, pointerTargetX, 8, dt);
    pointerY = reduced ? 0 : damp(pointerY, pointerTargetY, 8, dt);

    if (progress >= 0.28 && progress <= 0.72 && !reduced) {
      routeTimer += dt;
      const interval = userLockedRoute ? 6.0 : 2.6;
      if (routeTimer > interval) {
        routeTimer = 0;
        userLockedRoute = false;
        setActiveRoute(activeRoute + 1, false);
      }
    }

    const alphaA = 1 - smoothstep(0.24, 0.36, progress);
    const alphaB = smoothstep(0.26, 0.38, progress) * (1 - smoothstep(0.62, 0.73, progress));
    const alphaC = smoothstep(0.64, 0.76, progress);

    const textAlphaA = 1 - smoothstep(0.20, 0.29, progress);
    const textAlphaB = smoothstep(0.30, 0.39, progress) * (1 - smoothstep(0.61, 0.69, progress));
    const textAlphaC = smoothstep(0.69, 0.77, progress);

    const pA = clamp(progress / 0.34, 0, 1);
    const pB = clamp((progress - 0.28) / 0.40, 0, 1);

    if (stageNav) stageNav.inert = !portalOpen;
    applyScrubbedLayer(layerA, textAlphaA, reduced ? 0 : -pA * 34, portalOpen);
    applyScrubbedLayer(
      layerB,
      textAlphaB,
      reduced ? 0 : lerp(24, 0, smoothstep(0.30, 0.39, progress)) - smoothstep(0.61, 0.69, progress) * 24,
      portalOpen
    );
    applyScrubbedLayer(
      layerC,
      textAlphaC,
      reduced ? 0 : lerp(26, 0, smoothstep(0.69, 0.77, progress)),
      portalOpen
    );

    const stageIdx = progress < 0.33 ? 0 : progress < 0.67 ? 1 : 2;
    if (stageIdx !== lastStageIdx) {
      lastStageIdx = stageIdx;
      stageBtns.forEach((b, i) => b.classList.toggle('is-active', i === stageIdx));
    }

    // 1. Stage A: Giant "Ratchet" Wordmark + Concentric Rings
    const centerX = width * 0.5 + pointerX * 14;
    const centerY = height * 0.45 + pointerY * 10;
    const baseR = Math.min(width, height) * 0.24;

    if (alphaA > 0.01) {
      ctx.save();
      ctx.globalAlpha = alphaA;

      const zoom = reduced ? 1 : 1 + Math.pow(smoothstep(0.35, 1, pA), 2.0) * 5.2;
      ctx.translate(centerX, centerY);
      ctx.scale(zoom, zoom);

      const cycle = reduced ? 0 : (time * 0.22) % 4;
      const ringShapes = ['cookie12', 'clover4', 'sunny10', 'softBurst12'];
      const i0 = Math.floor(cycle) % 4;
      const i1 = (i0 + 1) % 4;
      const morphed = morphShapePoints(ringShapes[i0], ringShapes[i1], easeOutCubic(cycle - Math.floor(cycle)));

      const rings = [
        { r: baseR * 1.44, a: 0.10, rot: time * 0.10 },
        { r: baseR * 1.06, a: 0.16, rot: -time * 0.15 },
      ];
      rings.forEach((ring) => {
        tracePointsCanvas(ctx, morphed, 0, 0, ring.r, reduced ? 0 : ring.rot);
        ctx.fillStyle = `rgba(255, 255, 255, ${ring.a})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.2 / Math.max(1, zoom * 0.45);
        ctx.stroke();
      });

      const fontSize = clamp(width * 0.165, 64, 212);
      ctx.font = `700 ${fontSize}px 'Google Sans Flex', system-ui, -apple-system, sans-serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.055em';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Ratchet', 0, 0);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.restore();
    }

    // 2. Stage B: 5->5 de Casteljau 3-Lane Bezier Wires (clean center gutter on <=679px mobile!)
    if (alphaB > 0.01 && cachedSrcAnchors.length > 0 && cachedDstAnchors.length > 0) {
      ctx.save();
      ctx.globalAlpha = alphaB;
      const drawT = reduced ? 1 : easeOutCubic(smoothstep(0.0, 0.32, pB));
      const route = FLOW_ROUTES[activeRoute];
      const lanes = isStackedMobile ? [0] : [-9, 0, 9];
      const hubBottom = cachedHub.y + cachedHub.r * 0.92;

      cachedSrcAnchors.forEach((p0, idx) => {
        const isAct = idx === route.srcIndex;
        const p3 = isStackedMobile
          ? { x: cachedHub.x - 10, y: hubBottom }
          : { x: cachedHub.x - cachedHub.r * 0.85, y: cachedHub.y + (idx - 2) * 9 };
        const dx = Math.abs(p3.x - p0.x) * 0.52;

        lanes.forEach((offset, lIdx) => {
          const isMainLane = isStackedMobile || lIdx === 1;
          if (!isAct && !isMainLane) return;
          const p1 = isStackedMobile
            ? { x: cachedHub.x - 11, y: p0.y }
            : { x: p0.x + dx, y: p0.y + offset };
          const p2 = isStackedMobile
            ? { x: cachedHub.x - 11, y: hubBottom + 18 }
            : { x: p3.x - dx * 0.7, y: p3.y + offset * 0.6 };
          const seg = splitCubicBezier(p0, p1, p2, p3, drawT);

          ctx.beginPath();
          ctx.moveTo(seg[0].x, seg[0].y);
          ctx.bezierCurveTo(seg[1].x, seg[1].y, seg[2].x, seg[2].y, seg[3].x, seg[3].y);

          if (isAct && isMainLane) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.lineWidth = isStackedMobile ? 2.5 : 3;
            ctx.setLineDash([8, 8]);
            ctx.lineDashOffset = reduced ? 0 : -time * 52;
          } else if (isAct) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([5, 9]);
            ctx.lineDashOffset = reduced ? 0 : -time * 40;
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.lineWidth = 1.3;
            ctx.setLineDash([]);
          }
          ctx.stroke();

          if (isAct && isMainLane && drawT > 0.7 && !reduced) {
            const pt = evalCubicBezier(p0, p1, p2, p3, (time * 0.62) % 1);
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isStackedMobile ? 4.2 : 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
          }
        });
      });

      cachedDstAnchors.forEach((p3, idx) => {
        const isAct = idx === route.dstIndex;
        const p0 = isStackedMobile
          ? { x: cachedHub.x + 10, y: hubBottom }
          : { x: cachedHub.x + cachedHub.r * 0.85, y: cachedHub.y + (idx - 2) * 9 };
        const dx = Math.abs(p3.x - p0.x) * 0.52;

        lanes.forEach((offset, lIdx) => {
          const isMainLane = isStackedMobile || lIdx === 1;
          if (!isAct && !isMainLane) return;
          const p1 = isStackedMobile
            ? { x: cachedHub.x + 11, y: hubBottom + 18 }
            : { x: p0.x + dx * 0.7, y: p0.y + offset * 0.6 };
          const p2 = isStackedMobile
            ? { x: cachedHub.x + 11, y: p3.y }
            : { x: p3.x - dx, y: p3.y + offset };
          const seg = splitCubicBezier(p0, p1, p2, p3, drawT);

          ctx.beginPath();
          ctx.moveTo(seg[0].x, seg[0].y);
          ctx.bezierCurveTo(seg[1].x, seg[1].y, seg[2].x, seg[2].y, seg[3].x, seg[3].y);

          if (isAct && isMainLane) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.lineWidth = isStackedMobile ? 2.5 : 3;
            ctx.setLineDash([8, 8]);
            ctx.lineDashOffset = reduced ? 0 : -time * 52;
          } else if (isAct) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([5, 9]);
            ctx.lineDashOffset = reduced ? 0 : -time * 40;
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.lineWidth = 1.3;
            ctx.setLineDash([]);
          }
          ctx.stroke();

          if (isAct && isMainLane && drawT > 0.7 && !reduced) {
            const pt = evalCubicBezier(p0, p1, p2, p3, ((time * 0.62) + 0.5) % 1);
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isStackedMobile ? 4.2 : 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
          }
        });
      });

      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Stage C Guides: Crisp Concentric Hexagonal Radar Web & Spokes (precision engineering HUD)
    const metricObj = GATE_SPEC_DATA[activeMetric] || GATE_SPEC_DATA.coverage;
    const target = metricObj.modes[activeMode] || metricObj.modes.all;
    for (let i = 0; i < 6; i++) {
      curSturdy[i] = reduced ? target.sturdy[i] : damp(curSturdy[i], target.sturdy[i], 10, dt);
      curBase[i] = reduced ? target.baseline[i] : damp(curBase[i], target.baseline[i], 10, dt);
    }

    if (alphaC > 0.01) {
      ctx.save();
      ctx.globalAlpha = alphaC;
      const { x: px, y: py, r: maxR } = cachedPolar;

      // Subtle outer telemetry hex plate
      traceHexRing(ctx, px, py, maxR * 1.04);
      ctx.fillStyle = 'rgba(4, 24, 17, 0.14)';
      ctx.fill();

      // 3 crisp hexagonal grid webs
      [0.33, 0.66, 1].forEach((scale) => {
        traceHexRing(ctx, px, py, maxR * scale);
        ctx.strokeStyle = scale === 1 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = scale === 1 ? 1.2 : 1;
        ctx.setLineDash(scale < 1 ? [3, 4] : []);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // 6 radial spokes
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang) * maxR, py + Math.sin(ang) * maxR);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Shared Hero White Anchor: A -> B Hub -> C Crisp Hexagonal Sturdy UI Polygon
    const aToB = easeInOutCubic(smoothstep(0.20, 0.36, progress));
    const bToC = easeInOutCubic(smoothstep(0.60, 0.78, progress));

    const anchorX = lerp(lerp(centerX, cachedHub.x, aToB), cachedPolar.x, bToC);
    const anchorY = lerp(lerp(centerY, cachedHub.y, aToB), cachedPolar.y, bToC);
    const anchorR = lerp(lerp(baseR * 0.68, cachedHub.r, aToB), cachedPolar.r, bToC);
    const anchorFillAlpha = lerp(lerp(0.22, 0.96, aToB), 0.22, bToC);
    const anchorRot = reduced ? 0 : (1 - bToC) * time * 0.32;

    const cookiePts = getShapePoints('cookie12');
    const radarPts = sampleRadarPoints(curSturdy, cookiePts.length);
    const sharedPts = new Array(cookiePts.length);
    for (let i = 0; i < cookiePts.length; i++) {
      sharedPts[i] = {
        x: lerp(cookiePts[i].x, radarPts[i].x, bToC),
        y: lerp(cookiePts[i].y, radarPts[i].y, bToC),
      };
    }

    ctx.save();
    tracePointsCanvas(ctx, sharedPts, anchorX, anchorY, anchorR, anchorRot);
    const gMix = smoothstep(0.35, 0.78, bToC);
    if (gMix > 0.01) {
      const grad = ctx.createRadialGradient(anchorX, anchorY, anchorR * 0.1, anchorX, anchorY, anchorR);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(anchorFillAlpha * lerp(1, 1.45, gMix)).toFixed(3)})`);
      grad.addColorStop(1, `rgba(215, 255, 238, ${(anchorFillAlpha * lerp(1, 0.72, gMix)).toFixed(3)})`);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = `rgba(255, 255, 255, ${anchorFillAlpha.toFixed(3)})`;
    }
    ctx.fill();
    if (bToC > 0.08) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * bToC).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();

    // 5. Stage C Crisp Baseline Hex Polygon, Glowing Sturdy Vertices & Top-Layer Labels
    if (alphaC > 0.03) {
      ctx.save();
      ctx.globalAlpha = alphaC;
      const { x: px, y: py, r: maxR } = cachedPolar;
      const axes = lang === 'en' ? metricObj.axesEn : metricObj.axesZh;

      // Crisp 6-vertex straight-edged baseline comparison polygon
      ctx.beginPath();
      const baseVerts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const bx = px + Math.cos(ang) * maxR * curBase[i];
        const by = py + Math.sin(ang) * maxR * curBase[i];
        baseVerts.push({ x: bx, y: by });
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(4, 24, 17, 0.30)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small subtle vertex rings on baseline polygon
      baseVerts.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4, 24, 17, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      // Luminous double-ring Sturdy UI vertex nodes on the 6 axes
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const vr = maxR * curSturdy[i];
        const vx = px + Math.cos(ang) * vr;
        const vy = py + Math.sin(ang) * vr;
        ctx.beginPath();
        ctx.arc(vx, vy, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(6, 48, 34, 0.6)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 6 Axis Labels painted LAST with outward directional alignment — zero collision!
      const labelPad = isCompactViewport ? 13 : 18;
      const labelFontSize = isCompactViewport ? 10.5 : 12.5;
      ctx.font = `600 ${labelFontSize}px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const lx = px + cos * (maxR + labelPad);
        const ly = py + sin * (maxR + labelPad);

        if (Math.abs(cos) < 0.2) {
          ctx.textAlign = 'center';
          ctx.textBaseline = sin < 0 ? 'bottom' : 'top';
        } else {
          ctx.textAlign = cos > 0 ? 'left' : 'right';
          ctx.textBaseline = 'middle';
        }
        ctx.fillText(axes[i], lx, ly);
      }
      ctx.restore();
    }
  }

  function setLocale(nextLang) {
    lang = nextLang === 'en' ? 'en' : 'zh';
    renderActiveRoute();
    syncPerfText();
  }

  resize();
  update(0, 0.016, 0, prefersReducedMotion());
  return { update, resize, setLocale };
}
