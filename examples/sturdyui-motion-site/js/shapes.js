// ==========================================================================
// Parametric Material 3 Expressive Organic Shapes, Superellipse Path &
// Live Bidirectional Scroll-Driven Sinusoidal Wave Seams
// ==========================================================================

const SAMPLES = 180;

const SHAPE_SPECS = {
  circle: () => 1,
  cookie12: (t) => 1 + 0.088 * Math.cos(12 * t) + 0.016 * Math.cos(24 * t),
  clover4: (t) => 1 + 0.145 * Math.cos(4 * t - Math.PI / 4) - 0.032 * Math.cos(8 * t),
  clover8: (t) => 1 + 0.112 * Math.cos(8 * t - Math.PI / 8) - 0.022 * Math.cos(16 * t),
  starburst8: (t) => 1 + 0.135 * Math.cos(8 * t) + 0.025 * Math.cos(16 * t),
  sunny10: (t) => 1 + 0.108 * Math.cos(10 * t) + 0.02 * Math.cos(20 * t),
  softBurst12: (t) => 1 + 0.142 * Math.cos(12 * t + Math.PI / 12) + 0.026 * Math.cos(24 * t),
  flower6: (t) => 1 + 0.128 * Math.cos(6 * t) - 0.018 * Math.cos(12 * t),
  puffy8: (t) => 1 + 0.095 * Math.cos(8 * t + Math.PI / 8) - 0.014 * Math.cos(16 * t),
  squircle6: (t) => 1 + 0.064 * Math.cos(6 * t) + 0.012 * Math.cos(12 * t),
  ambientBlob: (t) => 1 + 0.09 * Math.cos(5 * t) + 0.045 * Math.sin(3 * t) + 0.025 * Math.cos(10 * t),
};

const cache = new Map();

export function getShapePoints(name) {
  if (cache.has(name)) return cache.get(name);
  const fn = SHAPE_SPECS[name] || SHAPE_SPECS.cookie12;
  let maxR = 0;
  const raw = [];
  for (let i = 0; i < SAMPLES; i++) {
    const theta = (i / SAMPLES) * Math.PI * 2;
    const r = fn(theta);
    if (r > maxR) maxR = r;
    raw.push({ theta, r });
  }
  const pts = raw.map(({ theta, r }) => {
    const nr = r / maxR;
    return { x: Math.cos(theta) * nr, y: Math.sin(theta) * nr };
  });
  cache.set(name, pts);
  return pts;
}

export function morphShapePoints(nameA, nameB, t) {
  const a = getShapePoints(nameA);
  const b = getShapePoints(nameB);
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) {
    out[i] = {
      x: a[i].x + (b[i].x - a[i].x) * t,
      y: a[i].y + (b[i].y - a[i].y) * t,
    };
  }
  return out;
}

/**
 * Generates a smooth quadratic-midpoint closed SVG path interpolating any two
 * star-shaped organic contours — works for both `<svg><path d="..."/></svg>`
 * AND CSS `clip-path: path("...")` organic wavefront reveals.
 */
export function morphShapeSvgPath(
  nameA,
  nameB,
  t = 0,
  { cx = 500, cy = 500, radius = 470, rotation = 0, step = 2 } = {}
) {
  const a = getShapePoints(nameA);
  const b = getShapePoints(nameB || nameA);
  const stride = Math.max(1, Math.round(step));
  const total = a.length;
  const cos = Math.cos(rotation) * radius;
  const sin = Math.sin(rotation) * radius;
  const digits = radius > 250 ? 1 : 2;
  const fmt = (v) => v.toFixed(digits);

  const count = Math.floor(total / stride);
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const k = (i * stride) % total;
    const lx = a[k].x + (b[k].x - a[k].x) * t;
    const ly = a[k].y + (b[k].y - a[k].y) * t;
    xs[i] = cx + lx * cos - ly * sin;
    ys[i] = cy + lx * sin + ly * cos;
  }

  let d = '';
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    const mx = (xs[i] + xs[next]) * 0.5;
    const my = (ys[i] + ys[next]) * 0.5;
    if (i === 0) {
      const prev = count - 1;
      const sx = (xs[prev] + xs[0]) * 0.5;
      const sy = (ys[prev] + ys[0]) * 0.5;
      d = `M ${fmt(sx)} ${fmt(sy)} `;
    }
    d += `Q ${fmt(xs[i])} ${fmt(ys[i])} ${fmt(mx)} ${fmt(my)} `;
  }
  return d + 'Z';
}

export function shapeToSvgPath(name, radius = 47, cx = 50, cy = 50) {
  return morphShapeSvgPath(name, name, 0, { cx, cy, radius, rotation: 0, step: 2 });
}

export function createShapeSvg(name, className = '') {
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${shapeToSvgPath(name)}" fill="currentColor"/></svg>`;
}

export function tracePointsCanvas(ctx, pts, cx, cy, radius, rotation = 0) {
  const n = pts.length;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const tx = (p) => cx + (p.x * cos - p.y * sin) * radius;
  const ty = (p) => cy + (p.x * sin + p.y * cos) * radius;

  const last = pts[n - 1];
  const first = pts[0];
  ctx.beginPath();
  ctx.moveTo((tx(last) + tx(first)) * 0.5, (ty(last) + ty(first)) * 0.5);
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const x = tx(curr);
    const y = ty(curr);
    const mx = (x + tx(next)) * 0.5;
    const my = (y + ty(next)) * 0.5;
    ctx.quadraticCurveTo(x, y, mx, my);
  }
  ctx.closePath();
}

// Precomputed normalized parametric G2 superellipse corner arc (|x|^n + |y|^n = 1, n = 4.0)
// Guarantees exact symmetry and zero-kink G2 curvature continuity into straight edges.
const SQUIRCLE_EXP = 4.0;
const SQUIRCLE_SEGMENTS = 10;
const SQUIRCLE_ARC = Array.from({ length: SQUIRCLE_SEGMENTS + 1 }, (_, i) => {
  const theta = (i / SQUIRCLE_SEGMENTS) * (Math.PI * 0.5);
  const p = 2 / SQUIRCLE_EXP;
  return {
    c: Math.pow(Math.cos(theta), p),
    s: Math.pow(Math.sin(theta), p),
  };
});

/**
 * Draw a mathematically symmetric G2-continuous superellipse squircle on Canvas 2D
 * (zero DOM layout cost, guarded against degenerate/non-finite dimensions).
 */
export function traceRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (!(w > 0 && h > 0)) return;
  const rad = Number.isFinite(r) ? Math.min(Math.max(0, r), w * 0.5, h * 0.5) : 0;
  if (rad <= 0.01) {
    ctx.rect(x, y, w, h);
    return;
  }
  const rx = Math.min(rad * 1.18, w * 0.5);
  const ry = Math.min(rad * 1.18, h * 0.5);

  for (let i = 0; i <= SQUIRCLE_SEGMENTS; i++) {
    const { c, s } = SQUIRCLE_ARC[i];
    const px = x + w - rx + s * rx;
    const py = y + ry - c * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = 0; i <= SQUIRCLE_SEGMENTS; i++) {
    const { c, s } = SQUIRCLE_ARC[i];
    ctx.lineTo(x + w - rx + c * rx, y + h - ry + s * ry);
  }
  for (let i = 0; i <= SQUIRCLE_SEGMENTS; i++) {
    const { c, s } = SQUIRCLE_ARC[i];
    ctx.lineTo(x + rx - s * rx, y + h - ry + c * ry);
  }
  for (let i = 0; i <= SQUIRCLE_SEGMENTS; i++) {
    const { c, s } = SQUIRCLE_ARC[i];
    ctx.lineTo(x + rx - c * rx, y + ry - s * ry);
  }
  ctx.closePath();
}

const WAVE_CFG = { width: 1440, height: 48, period: 132, amp: 13 };

function buildWavePath(phasePx, w = WAVE_CFG.width) {
  const { height, period, amp } = WAVE_CFG;
  const half = period * 0.5;
  const mid = height * 0.5;
  const shift = ((phasePx % period) + period) % period;
  let x = -period + shift;
  let sign = 1;
  let d = `M ${x.toFixed(1)} ${height} V ${mid}`;
  for (; x < w + period; x += half, sign = -sign) {
    const cx = x + half * 0.5;
    const cy = mid + amp * sign * 1.35;
    const nx = x + half;
    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${nx.toFixed(1)} ${mid}`;
  }
  return `${d} V ${height} Z`;
}

export function mountWaveSeams() {
  const seams = [...document.querySelectorAll('.wave-seam')];
  const entries = seams.map((el, idx) => {
    const topColor = el.dataset.top || 'var(--bg)';
    const bottomColor = el.dataset.bottom || 'var(--field-bg)';
    const dir = idx % 2 === 0 ? 1 : -1;
    el.innerHTML = `
      <svg class="edge" data-edge viewBox="0 0 ${WAVE_CFG.width} ${WAVE_CFG.height}" preserveAspectRatio="none" aria-hidden="true">
        <rect width="${WAVE_CFG.width}" height="${WAVE_CFG.height}" fill="${topColor}"></rect>
        <path class="wave-seam-path" d="${buildWavePath(0)}" fill="${bottomColor}"></path>
      </svg>`;
    const pathEl = el.querySelector('.wave-seam-path');
    return { el, pathEl, dir, top: 0, lastPhase: -9999 };
  });

  function measure() {
    for (const item of entries) {
      item.top = item.el.offsetTop;
      item.lastPhase = -9999;
    }
  }

  function update(scrollY, vh, reduced) {
    for (const item of entries) {
      if (!item.pathEl) continue;
      // Only update seams near or inside viewport (zero wasted mutations off-screen!)
      if (item.top < scrollY - vh * 1.4 || item.top > scrollY + vh * 2.2) continue;
      const phase = reduced ? 0 : Math.round(scrollY * 0.35 * item.dir * 2) * 0.5;
      if (phase === item.lastPhase) continue;
      item.lastPhase = phase;
      item.pathEl.setAttribute('d', buildWavePath(phase));
    }
  }

  measure();
  return { measure, update };
}
