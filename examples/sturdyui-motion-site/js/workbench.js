// ==========================================================================
// Chapter 4 (Phase 1): Zero-Reflow 120fps Canvas 2D Responsive Morph Engine
// Morphs Mobile (375x812) <-> Desktop (1440x900) Sturdy UI Signoff Inspector
// - ZERO DOM style.width/height writes inside rAF (100% Gate L1.5 compliant)
// - Sub-pixel smooth cards, sidebar, traffic lights, notch & live sparklines
// ==========================================================================

import { clamp, lerp, damp, easeInOutCubic, prefersReducedMotion } from './shared.js';
import { getShapePoints, tracePointsCanvas, traceRoundRect } from './shapes.js';

const MOBILE_SHELL = { w: 268, h: 438, r: 34 };
const DESKTOP_SHELL = { w: 620, h: 396, r: 22 };

// 5 Bento cards normalized inside shell coordinates
const CARDS_MOBILE = [
  { x: 14, y: 36, w: 240, h: 92, r: 18 },  // 0: Hero Chaos Score
  { x: 14, y: 136, w: 116, h: 86, r: 16 }, // 1: L1.5 Motion AST
  { x: 138, y: 136, w: 116, h: 86, r: 16 },// 2: L3 SSIM
  { x: 14, y: 230, w: 240, h: 62, r: 16 }, // 3: 4-Layer Gates
  { x: 14, y: 300, w: 240, h: 78, r: 16 }, // 4: data-sturdy-loc log
];

const CARDS_DESKTOP = [
  { x: 142, y: 46, w: 254, h: 126, r: 18 }, // 0: Hero Chaos Score
  { x: 406, y: 46, w: 200, h: 126, r: 18 }, // 1: L1.5 Motion AST
  { x: 142, y: 182, w: 206, h: 96, r: 16 }, // 2: L3 SSIM
  { x: 358, y: 182, w: 248, h: 96, r: 16 }, // 3: 4-Layer Gates
  { x: 142, y: 288, w: 464, h: 94, r: 16 }, // 4: data-sturdy-loc log
];

export function createWorkbenchCanvas() {
  const canvas = document.getElementById('morph-canvas');
  const stageEl = document.getElementById('craft-stage');
  if (!canvas || !stageEl) return { draw() {}, resize() {}, refreshTheme() {}, setTarget() {} };

  const ctx = canvas.getContext('2d');
  const barFill = document.getElementById('morph-bar-fill');
  const readout = document.getElementById('morph-readout');
  const btnMob = document.getElementById('morph-btn-mobile');
  const btnDesk = document.getElementById('morph-btn-desktop');

  let width = 660;
  let height = 460;
  let dpr = 1;
  let curT = 0;
  let manualTarget = null;
  let manualUntil = 0;
  let lastReadoutText = '';

  // Cached theme colors read ONLY on init/theme-change (zero getComputedStyle inside rAF!)
  let colors = {
    bg: '#f2f5ff',
    surface: '#ffffff',
    surface2: '#e9eefc',
    ink: '#121826',
    ink2: '#4b556b',
    ink3: '#737f96',
    accent: '#3b5bfd',
    accent2: '#2538a8',
    accentSoft: '#e0e7ff',
    onAccent: '#ffffff',
    line: 'rgba(15, 23, 42, 0.12)',
  };

  function refreshTheme() {
    const scope = document.getElementById('craft') || document.documentElement;
    const cs = window.getComputedStyle(scope);
    colors = {
      bg: cs.getPropertyValue('--bg').trim() || colors.bg,
      surface: cs.getPropertyValue('--surface').trim() || colors.surface,
      surface2: cs.getPropertyValue('--surface-2').trim() || colors.surface2,
      ink: cs.getPropertyValue('--ink').trim() || colors.ink,
      ink2: cs.getPropertyValue('--ink-2').trim() || colors.ink2,
      ink3: cs.getPropertyValue('--ink-3').trim() || colors.ink3,
      accent: cs.getPropertyValue('--accent').trim() || colors.accent,
      accent2: cs.getPropertyValue('--accent-2').trim() || colors.accent2,
      accentSoft: cs.getPropertyValue('--accent-soft').trim() || colors.accentSoft,
      onAccent: cs.getPropertyValue('--on-accent').trim() || colors.onAccent,
      line: cs.getPropertyValue('--line-strong').trim() || colors.line,
    };
  }

  function resize() {
    const rect = stageEl.getBoundingClientRect();
    width = Math.max(280, rect.width);
    height = Math.max(340, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    refreshTheme();
  }

  function pinTarget(t) {
    manualTarget = t;
    manualUntil = performance.now() + 2600;
  }

  btnMob?.addEventListener('click', () => pinTarget(0));
  btnDesk?.addEventListener('click', () => pinTarget(1));

  function drawFrame(rawT, time) {
    const t = easeInOutCubic(clamp(rawT, 0, 1));
    ctx.clearRect(0, 0, width, height);

    const sw = lerp(MOBILE_SHELL.w, DESKTOP_SHELL.w, t);
    const sh = lerp(MOBILE_SHELL.h, DESKTOP_SHELL.h, t);
    const sr = lerp(MOBILE_SHELL.r, DESKTOP_SHELL.r, t);

    // Responsive fit scale keeps 390px viewports 100% centered with generous padding
    const fit = Math.min(1, (width - 20) / sw, (height - 20) / sh);

    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.scale(fit, fit);
    ctx.translate(-sw * 0.5, -sh * 0.5);

    // Drop shadow + Device Shell
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    traceRoundRect(ctx, 0, 0, sw, sh, sr);
    ctx.fillStyle = colors.bg;
    ctx.fill();
    ctx.restore();

    // Clip all internals strictly inside shell rounded corners
    ctx.save();
    traceRoundRect(ctx, 0, 0, sw, sh, sr);
    ctx.clip();

    // Desktop Top Window Chrome (fades & slides in for t > 0.35)
    const deskAlpha = clamp((t - 0.32) / 0.42);
    if (deskAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = deskAlpha;
      ctx.fillStyle = colors.surface;
      ctx.fillRect(0, 0, sw, 32);
      ctx.fillStyle = colors.line;
      ctx.fillRect(0, 31.5, sw, 1);

      // macOS Traffic Lights
      ['#ff5f57', '#febc2e', '#28c840'].forEach((hex, idx) => {
        ctx.beginPath();
        ctx.arc(16 + idx * 14, 16, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
      });

      ctx.font = `600 10px 'JetBrains Mono', monospace`;
      ctx.fillStyle = colors.ink3;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('sturdyui-signoff-report.html · --device both', sw * 0.52, 16);
      ctx.restore();
    }

    // Desktop Sidebar (slides cleanly from left)
    if (deskAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = deskAlpha;
      const sideX = lerp(-128, 0, deskAlpha);
      ctx.fillStyle = colors.surface2;
      ctx.fillRect(sideX, 32, 128, sh - 32);
      ctx.fillStyle = colors.line;
      ctx.fillRect(sideX + 127.5, 32, 1, sh - 32);

      const navItems = ['总览门禁', '5 态混沌', '动效 AST', 'SSIM 热图', '源码坐标'];
      navItems.forEach((label, i) => {
        const ny = 46 + i * 32;
        if (i === 0) {
          traceRoundRect(ctx, sideX + 10, ny, 108, 26, 10);
          ctx.fillStyle = colors.accentSoft;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(sideX + 22, ny + 13, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? colors.accent : colors.ink3;
        ctx.fill();

        ctx.font = `600 11px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = i === 0 ? colors.accent2 : colors.ink2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, sideX + 32, ny + 13.5);
      });
      ctx.restore();
    }

    // Mobile Dynamic Island Notch (fades out cleanly)
    const mobAlpha = clamp(1 - t / 0.42);
    if (mobAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = mobAlpha;
      traceRoundRect(ctx, sw * 0.5 - 32, 10, 64, 15, 8);
      ctx.fillStyle = colors.ink;
      ctx.fill();

      // Mobile Bottom Tab Bar
      const tabY = lerp(sh - 48, sh + 12, 1 - mobAlpha);
      traceRoundRect(ctx, 14, tabY, sw - 28, 36, 14);
      ctx.fillStyle = colors.surface;
      ctx.fill();
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      const tabs = ['总览', '混沌', '动效', '热图'];
      const tw = (sw - 40) / 4;
      tabs.forEach((label, i) => {
        const tx = 20 + i * tw;
        if (i === 0) {
          traceRoundRect(ctx, tx, tabY + 5, tw - 4, 26, 10);
          ctx.fillStyle = colors.accentSoft;
          ctx.fill();
        }
        ctx.font = `700 10px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = i === 0 ? colors.accent2 : colors.ink3;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tx + (tw - 4) * 0.5, tabY + 18.5);
      });
      ctx.restore();
    }

    // Draw all 5 continuously morphed Bento Cards
    const cookiePts = getShapePoints('cookie12');
    for (let i = 0; i < 5; i++) {
      const m = CARDS_MOBILE[i];
      const d = CARDS_DESKTOP[i];
      const x = lerp(m.x, d.x, t);
      const y = lerp(m.y, d.y, t);
      const w = lerp(m.w, d.w, t);
      const h = lerp(m.h, d.h, t);
      const r = lerp(m.r, d.r, t);

      traceRoundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = colors.surface;
      ctx.fill();
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.save();
      traceRoundRect(ctx, x, y, w, h, r);
      ctx.clip();

      if (i === 0) {
        // Card 0: Hero Chaos Gate Score + Rotating Scalloped Badge
        ctx.font = `600 10.5px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('几何健康度 · Ratchet', x + 12, y + 11);

        traceRoundRect(ctx, x + w - 70, y + 9, 58, 17, 9);
        ctx.fillStyle = colors.accentSoft;
        ctx.fill();
        ctx.font = `700 9.5px 'JetBrains Mono', monospace`;
        ctx.fillStyle = colors.accent2;
        ctx.textAlign = 'center';
        ctx.fillText('0 Blocker', x + w - 41, y + 13);

        ctx.font = `800 ${lerp(22, 28, t).toFixed(1)}px 'Google Sans Flex', sans-serif`;
        ctx.fillStyle = colors.ink;
        ctx.textAlign = 'left';
        ctx.fillText('99.4', x + 12, y + lerp(32, 46, t));

        ctx.font = `500 10.5px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink2;
        ctx.fillText('5 态混沌全绿 · 零重排', x + 12, y + h - 22);

        const badgeR = lerp(18, 24, t);
        tracePointsCanvas(
          ctx,
          cookiePts,
          x + w - badgeR - 14,
          y + h * 0.62,
          badgeR,
          prefersReducedMotion() ? 0 : time * 0.5
        );
        ctx.fillStyle = colors.accent;
        ctx.fill();
      } else if (i === 1) {
        // Card 1: L1.5 Motion AST + Live Sparkline
        ctx.font = `600 10px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('L1.5 动效门禁', x + 11, y + 10);

        ctx.font = `800 19px 'Google Sans Flex', sans-serif`;
        ctx.fillStyle = colors.ink;
        ctx.fillText('0.004', x + 11, y + 28);

        ctx.beginPath();
        const pts = [0.76, 0.72, 0.45, 0.54, 0.28, 0.18];
        const waveShift = prefersReducedMotion() ? 0 : Math.sin(time * 2.2) * 2.5;
        pts.forEach((pv, idx) => {
          const sx = x + 12 + (idx / (pts.length - 1)) * (w - 24);
          const sy = y + h - 10 - (1 - pv) * (h * 0.34) + (idx % 2 === 0 ? waveShift : -waveShift);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      } else if (i === 2) {
        // Card 2: L3 SSIM Similarity + Wave
        ctx.font = `600 10px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('L3 像素 SSIM', x + 11, y + 10);

        ctx.font = `800 19px 'Google Sans Flex', sans-serif`;
        ctx.fillStyle = colors.ink;
        ctx.fillText('0.974', x + 11, y + 28);

        ctx.beginPath();
        const segs = 22;
        for (let k = 0; k <= segs; k++) {
          const f = k / segs;
          const sx = x + 12 + f * (w - 24);
          const phase = prefersReducedMotion() ? 0 : time * 2.4;
          const sy = y + h - 18 + Math.sin(f * Math.PI * 4 - phase) * 5;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else if (i === 3) {
        // Card 3: 4-Layer Gate Chips (clean single row)
        ctx.font = `600 10px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('四层质量门禁矩阵', x + 12, y + 10);

        const gates = ['L1 WCAG', 'L1.5 rAF', 'L2 Chaos', 'L3 SSIM'];
        const chipW = (w - 24 - 15) / 4;
        gates.forEach((g, gIdx) => {
          const gx = x + 12 + gIdx * (chipW + 5);
          const gy = y + h - 30;
          traceRoundRect(ctx, gx, gy, chipW, 20, 8);
          ctx.fillStyle = colors.accent;
          ctx.fill();
          ctx.font = `700 8.5px 'JetBrains Mono', monospace`;
          ctx.fillStyle = colors.onAccent;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(g, gx + chipW * 0.5, gy + 10.5);
        });
      } else if (i === 4) {
        // Card 4: Exact Source Coordinate Log
        ctx.font = `600 10px 'Google Sans Flex', system-ui, -apple-system, 'PingFang SC', sans-serif`;
        ctx.fillStyle = colors.ink3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('data-sturdy-loc 源码坐标轨迹', x + 12, y + 10);

        const logs = [
          ['LONG_3X_STRESS · CardHeader.tsx:42', 'PASS'],
          ['NARROW_320PT · BottomBar.vue:88', 'PASS'],
        ];
        logs.forEach(([line, badge], lIdx) => {
          const ly = y + 28 + lIdx * 24;
          traceRoundRect(ctx, x + 12, ly, w - 24, 19, 6);
          ctx.fillStyle = colors.surface2;
          ctx.fill();

          ctx.font = `500 9.5px 'JetBrains Mono', monospace`;
          ctx.fillStyle = colors.ink2;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(line, x + 18, ly + 10, Math.max(40, w - 78));

          ctx.font = `700 9.5px 'JetBrains Mono', monospace`;
          ctx.fillStyle = colors.accent;
          ctx.textAlign = 'right';
          ctx.fillText(badge, x + w - 18, ly + 10);
        });
      }

      ctx.restore();
    }

    ctx.restore(); // end shell clip

    // Crisp shell border stroke
    traceRoundRect(ctx, 0, 0, sw, sh, sr);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();

    if (barFill) barFill.style.setProperty('--morph-t', t.toFixed(3));
    if (readout) {
      const nextText = `${Math.round(lerp(375, 1440, t))} × ${Math.round(lerp(812, 900, t))} px`;
      if (nextText !== lastReadoutText) {
        lastReadoutText = nextText;
        readout.textContent = nextText;
      }
    }
    if (btnMob) btnMob.classList.toggle('is-active', t < 0.5);
    if (btnDesk) btnDesk.classList.toggle('is-active', t >= 0.5);
  }

  function draw(scrollT, dt, time, isScrolling) {
    const now = performance.now();
    const isDiscrete = window.innerWidth <= 1060 || prefersReducedMotion();
    if (isScrolling && now > manualUntil && !isDiscrete) {
      manualTarget = null;
    }
    const target = manualTarget !== null ? manualTarget : isDiscrete ? curT : clamp(scrollT, 0, 1);
    curT = prefersReducedMotion() ? target : damp(curT, target, 11, dt);
    drawFrame(curT, time);
  }

  resize();
  drawFrame(0, 0);
  return { draw, resize, refreshTheme, setTarget: pinTarget };
}
