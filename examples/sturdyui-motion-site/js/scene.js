// ==========================================================================
// Single 120fps requestAnimationFrame Scroll Choreographer
// - ZERO DOM layout reads (getBoundingClientRect/offsetTop) inside rAF
// - ZERO layout-property writes (style.width/height) inside rAF
// - Frame-rate-independent exponential damping (Math.exp)
// - Overlapping Hero -> Core live radial portal + Fractional-scrubbed 3D deck
// ==========================================================================

import {
  clamp,
  lerp,
  damp,
  smoothstep,
  easeOutCubic,
  prefersReducedMotion,
  CHAPTERS,
} from './shared.js';
import { morphShapeSvgPath } from './shapes.js';

export function createSceneOrchestrator({ core, craftLens, themeEngine, waveSeams }) {
  const topBar = document.getElementById('top-bar');
  const railEl = document.getElementById('scroll-rail');
  const heroSec = document.getElementById('top');
  const heroCopy = document.getElementById('hero-copy');
  const heroWordmark = document.getElementById('hero-wordmark');
  const heroWordLetters = [...document.querySelectorAll('#hero-wordmark span')];
  const heroAmbientForms = [...document.querySelectorAll('#top .ambient-form')].map((svg) => ({
    svg,
    path: svg.querySelector('path'),
    from: svg.dataset.form || 'clover4',
    to: svg.dataset.to || 'clover8',
    depth: Number(svg.dataset.depth || 0.24),
    sway: Number(svg.dataset.sway || 1),
    lastT: -1,
  }));
  const heroHaloSvg = document.getElementById('hero-halo');
  const heroHaloPath = heroHaloSvg?.querySelector('path') || null;
  const installFormSvg = document.querySelector('#install .form-install');
  const installFormPath = installFormSvg?.querySelector('path') || null;
  const gateOrb = document.getElementById('gate-orb');
  const coreSec = document.getElementById('core');
  const coreSticky = document.getElementById('core-sticky');
  const craftSec = document.getElementById('craft');
  const themeSec = document.getElementById('theme');
  const featSec = document.getElementById('features');
  const installSec = document.getElementById('install');
  const footSec = document.getElementById('foot');
  const footLetters = [...document.querySelectorAll('#foot-word span')];
  const accentZones = [...document.querySelectorAll('[data-accent-step]')].map((el) => ({
    el,
    step: el.dataset.accentStep || 'emerald',
    top: 0,
    height: 0,
  }));
  let lastChromeAccent = '';
  let lastHaloT = -1;
  let lastInstallFormT = -1;

  const featItems = [...document.querySelectorAll('[data-feat-idx]')];
  const deckCards = [...document.querySelectorAll('[data-deck-idx]')];
  let deckPos = 0;
  let lastDeckRendered = -1;
  let activeFeatIdx = -1;
  let deckManualTarget = null;
  let deckManualUntil = 0;

  // Bottom SVG Vernier Chapter Ruler
  const railSvg = document.getElementById('rail-svg');
  const railChapterRow = document.getElementById('rail-chapters');
  const TICK_COUNT = 72;
  let tickEls = [];
  let needleEl = null;
  let railBtns = [];
  let lang = 'zh';

  // Cached layout geometry — ONLY refreshed in measure() outside rAF!
  let vh = window.innerHeight;
  let vw = window.innerWidth;
  let docHeight = document.documentElement.scrollHeight;
  let orbPortalX = 73;
  let orbPortalY = 46;
  let sectionRects = new Map();
  let lastRenderedY = -1;
  let coreWasOpen = false;

  function measure() {
    vh = window.innerHeight;
    vw = window.innerWidth;
    docHeight = document.documentElement.scrollHeight;

    const ids = ['top', 'core', 'inputs', 'craft', 'features', 'theme', 'personas', 'install', 'foot'];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        sectionRects.set(id, {
          top: el.offsetTop,
          height: el.offsetHeight,
        });
      }
    });

    for (const z of accentZones) {
      z.top = z.el.offsetTop;
      z.height = z.el.offsetHeight;
    }

    waveSeams?.measure?.();
    themeEngine?.measure?.();

    // Cache exact viewport percentage of Hero's Chaos Gate Orb so portal opens directly from it!
    if (gateOrb && heroSec) {
      const prevScale = gateOrb.style.scale;
      gateOrb.style.scale = '';
      const r = gateOrb.getBoundingClientRect();
      // Only cache valid on-screen rest position near scroll top
      if (window.scrollY < 160 && r.width > 0) {
        orbPortalX = clamp(((r.left + r.width * 0.5) / Math.max(1, vw)) * 100, 15, 85);
        orbPortalY = clamp(((r.top + r.height * 0.5) / Math.max(1, vh)) * 100, 18, 82);
      } else {
        orbPortalX = vw <= 899 ? 50 : 73;
        orbPortalY = vw <= 899 ? 66 : 45;
      }
      gateOrb.style.scale = prevScale;
    }

    core.resize();
    craftLens.resize();
    if (vw <= 1060 || prefersReducedMotion()) {
      if (deckCards.length > 0) {
        deckPos = clamp(Math.round(deckPos), 0, deckCards.length - 1);
        renderDeck(deckPos);
      }
    } else {
      // Clear mobile-pinned deck target when returning to desktop scroll scrubbing
      deckManualTarget = null;
    }
    lastRenderedY = -1;
    lastDeckRendered = -1;
  }

  function initRuler() {
    if (railSvg) {
      const w = 1000;
      const lines = [];
      for (let i = 0; i <= TICK_COUNT; i++) {
        const x = (i / TICK_COUNT) * w;
        const isMajor = i % 12 === 0;
        const y1 = isMajor ? 4 : 11;
        lines.push(
          `<line class="rail-tick" data-x="${x.toFixed(1)}" data-major="${isMajor ? 1 : 0}" x1="${x.toFixed(1)}" y1="${y1}" x2="${x.toFixed(1)}" y2="23" stroke="currentColor" stroke-opacity="${isMajor ? 0.42 : 0.2}" stroke-width="${isMajor ? 1.5 : 1}" stroke-linecap="round"/>`
        );
      }
      lines.push(
        `<line id="rail-needle" x1="0" y1="1" x2="0" y2="24" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>`
      );
      railSvg.innerHTML = lines.join('');
      tickEls = [...railSvg.querySelectorAll('.rail-tick')];
      needleEl = document.getElementById('rail-needle');
    }
    renderRailLabels();
  }

  function renderRailLabels() {
    if (!railChapterRow) return;
    railChapterRow.innerHTML = CHAPTERS.map(
      (ch, idx) =>
        `<button type="button" class="rail-btn ${idx === 0 ? 'is-active' : ''}" data-rail-target="${ch.id}">${lang === 'en' ? ch.en : ch.zh}</button>`
    ).join('');
    railBtns = [...railChapterRow.querySelectorAll('.rail-btn')];
    railBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.railTarget;
        const rect = sectionRects.get(id);
        if (!rect) return;
        // For #core (fully overlapping #top in normal motion), land right as radial portal completes
        const heroR = sectionRects.get('top');
        const portalEnd = heroR ? Math.max(0, heroR.height - vh) : vh;
        const targetY = id === 'core' && !prefersReducedMotion() ? rect.top + portalEnd : rect.top + 4;
        window.scrollTo({
          top: targetY,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      });
    });
  }

  // TRUE CONTINUOUS FRACTIONAL 3D CARD DECK (zero Math.floor snapping!)
  function renderDeck(pos) {
    const compact = vw <= 540;
    const nearest = clamp(Math.round(pos), 0, deckCards.length - 1);

    if (nearest !== activeFeatIdx) {
      activeFeatIdx = nearest;
      featItems.forEach((item, i) => {
        item.classList.toggle('is-active', i === nearest);
        item.setAttribute('aria-expanded', i === nearest ? 'true' : 'false');
      });
    }

    deckCards.forEach((card, i) => {
      const d = i - pos; // fractional offset: 0 = front, <0 = peeling off, >0 = fanned behind
      let tx = 0;
      let ty = 0;
      let tz = 0;
      let rot = 0;
      let scale = 1;
      let op = 1;

      if (d < 0) {
        // Actively peeling off top-left pixel-by-pixel with scroll (hidden cleanly when stacked)
        const peel = clamp(-d, 0, 1.4);
        tx = -(compact ? 58 : 115) * peel;
        ty = -(compact ? 42 : 76) * peel;
        tz = 36 * peel;
        rot = -(compact ? 6 : 11) * peel;
        scale = 1 - 0.06 * peel;
        op = vw <= 1060 || prefersReducedMotion()
          ? clamp(1 - peel * 1.4, 0, 1)
          : clamp(1 - peel * 0.92, 0, 1);
      } else {
        // Smoothly rising up from fanned stack behind
        tx = (compact ? 6 : 15) * d;
        ty = (compact ? 11 : 17) * d;
        tz = -52 * d;
        rot = (compact ? 1.5 : 3.0) * d;
        scale = Math.max(0.8, 1 - d * 0.048);
        op = clamp(1 - Math.max(0, d - 0.4) * 0.22, 0.2, 1);
      }

      const depth = d >= 0 ? Math.min(d, 3) : 0;
      const isInteractive = Math.abs(d) < 0.45;
      card.style.zIndex = String(Math.round(30 - Math.abs(d) * 5 + (d < 0 ? 12 : 0)));
      card.style.setProperty('--deep', depth.toFixed(2));
      card.style.opacity = op.toFixed(3);
      card.style.pointerEvents = isInteractive ? 'auto' : 'none';
      card.inert = !isInteractive;
      card.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateZ(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    });
  }

  featItems.forEach((item, idx) => {
    item.addEventListener('click', () => {
      if (vw <= 1060 || prefersReducedMotion()) {
        deckManualTarget = idx;
        deckManualUntil = performance.now() + 999999;
        if (prefersReducedMotion()) {
          deckPos = idx;
          lastDeckRendered = idx;
          renderDeck(idx);
        }
      } else {
        const rect = sectionRects.get('features');
        if (!rect) return;
        const span = Math.max(1, rect.height - vh);
        const frac = idx / Math.max(1, deckCards.length - 1);
        window.scrollTo({
          top: rect.top + span * frac,
          behavior: 'smooth',
        });
      }
    });
  });

  // Scroll state with dual-constant exponential inertia (tau=160ms follow, tau=220ms heavy mass)
  let lastY = window.scrollY;
  let smoothY = window.scrollY;
  let heavyY = window.scrollY;
  let lastScrollTime = 0;
  let lastFrameTime = performance.now();

  window.addEventListener(
    'scroll',
    () => {
      lastScrollTime = performance.now();
    },
    { passive: true }
  );

  function sectionProgress(id, y) {
    const r = sectionRects.get(id);
    if (!r) return 0;
    const span = Math.max(1, r.height - vh);
    return clamp((y - r.top) / span, 0, 1);
  }

  function frame(now) {
    const dtMs = Math.min(50, Math.max(1, now - lastFrameTime));
    const dt = dtMs / 1000;
    lastFrameTime = now;
    const time = now / 1000;
    const rawY = window.scrollY;
    const dy = rawY - lastY;
    lastY = rawY;
    const reduced = prefersReducedMotion();

    // Frame-rate-independent dual-mass inertial damping (silky liquid scroll glide).
    // Snap immediately on reduced-motion OR instantaneous multi-viewport teleports (e.g. hash jumps).
    if (reduced || Math.abs(rawY - smoothY) > vh * 2.0) {
      smoothY = rawY;
      heavyY = rawY;
    } else {
      const kFast = 1 - Math.exp(-dtMs / 160);
      const kHeavy = 1 - Math.exp(-dtMs / 220);
      smoothY += (rawY - smoothY) * kFast;
      heavyY += (rawY - heavyY) * kHeavy;
      if (Math.abs(rawY - smoothY) < 0.15) smoothY = rawY;
      if (Math.abs(rawY - heavyY) < 0.15) heavyY = rawY;
    }

    const y = smoothY;
    const yChanged =
      Math.abs(y - lastRenderedY) > 0.15 ||
      Math.abs(rawY - smoothY) > 0.15 ||
      Math.abs(rawY - heavyY) > 0.15;
    const isScrolling = now - lastScrollTime < 150;

    // 1. Top floating pill auto-hide
    if (topBar && yChanged) {
      if (rawY < 90) topBar.classList.remove('away');
      else if (dy > 6) topBar.classList.add('away');
      else if (dy < -4) topBar.classList.remove('away');
    }

    // 2. SEAMLESS OVERLAPPING HERO -> CORE PORTAL HANDOFF
    const heroRect = sectionRects.get('top');
    const coreRect = sectionRects.get('core');
    let portalR = 0;

    if (heroSec && heroRect && coreSec && coreSticky) {
      // Hero portal opens smoothly with 160ms inertial scroll follow; heavy copy/wordmark trail at 220ms
      const hp = sectionProgress('top', y);
      const hpHeavy = sectionProgress('top', heavyY);
      const portalT = reduced ? 1 : smoothstep(0.10, 0.96, hp);
      portalR = reduced ? 155 : easeOutCubic(portalT) * 155;

      if (yChanged) {
        coreSticky.style.setProperty('--portal-x', `${orbPortalX.toFixed(1)}%`);
        coreSticky.style.setProperty('--portal-y', `${orbPortalY.toFixed(1)}%`);
        coreSticky.style.setProperty('--portal-r', `${portalR.toFixed(2)}%`);
        coreSec.classList.toggle('is-open', portalR > 72 || reduced);

        if (heroCopy && !reduced) {
          const fadeOut = 1 - smoothstep(0.06, 0.44, hpHeavy);
          heroCopy.style.opacity = fadeOut.toFixed(3);
          heroCopy.style.transform = `translate3d(0, ${(-hpHeavy * 46).toFixed(1)}px, 0)`;
        }

        if (gateOrb && !reduced) {
          if (hp > 0.04) {
            gateOrb.style.scale = (1 + smoothstep(0.04, 0.46, hp) * 0.45).toFixed(3);
          } else {
            gateOrb.style.scale = '';
          }
        }

        if (heroWordmark && !reduced) {
          const heroRond = Math.round(lerp(28, 100, smoothstep(0, 0.55, hpHeavy)));
          heroWordmark.style.setProperty('--hero-rond', String(heroRond));
          heroWordmark.style.opacity = clamp(1 - hpHeavy * 1.35, 0, 1).toFixed(3);
          for (let i = 0; i < heroWordLetters.length; i++) {
            const lift = -hpHeavy * vh * (0.14 + i * 0.042);
            heroWordLetters[i].style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
          }
        }

        // Scroll-morphed Hero ambient sculptures + breathing CTA halo
        if (!reduced) {
          const morphT = smoothstep(0, 0.85, hp);
          const qT = Math.round(morphT * 100) / 100;
          for (const f of heroAmbientForms) {
            if (f.path && qT !== f.lastT) {
              f.lastT = qT;
              f.path.setAttribute(
                'd',
                morphShapeSvgPath(f.from, f.to, qT, { cx: 500, cy: 500, radius: 465, step: 3 })
              );
            }
            const shiftY = -hpHeavy * vh * f.depth;
            const rotDeg = hpHeavy * 110 * f.sway;
            f.svg.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) rotate(${rotDeg.toFixed(1)}deg)`;
          }
          if (heroHaloSvg && heroHaloPath) {
            const haloT = smoothstep(0, 0.65, hp);
            const qH = Math.round(haloT * 100) / 100;
            if (qH !== lastHaloT) {
              lastHaloT = qH;
              heroHaloPath.setAttribute(
                'd',
                morphShapeSvgPath('cookie12', 'softBurst12', qH, {
                  cx: 500,
                  cy: 500,
                  radius: 470,
                  step: 3,
                })
              );
            }
            const haloScale = 1 + portalT * 1.45;
            heroHaloSvg.style.transform = `translate(-50%, -50%) scale(${haloScale.toFixed(3)}) rotate(${(-hp * 85).toFixed(1)}deg)`;
            heroHaloSvg.style.opacity = (0.62 * (1 - smoothstep(0.18, 0.62, portalT))).toFixed(3);
          }
        }
      }

      // Render live Ratchet Core Canvas ALREADY while portal is opening from top: 0!
      if (coreRect) {
        const portalEnd = Math.max(1, heroRect.height - vh);
        const portalIsOpen = portalR > 72 || reduced;
        const inCoreWindow =
          portalR > 1.5 && y - vh * 0.4 <= coreRect.top + coreRect.height;
        if (inCoreWindow) {
          const coreSpan = Math.max(1, coreRect.height - vh - portalEnd);
          const cp = clamp((y - (coreRect.top + portalEnd)) / coreSpan, 0, 1);
          core.update(cp, dt, time, portalIsOpen);
          coreWasOpen = portalIsOpen;
        } else if (coreWasOpen && !reduced) {
          // Keep edge progress (0 at Hero top, 1 past #core bottom) so layers NEVER snap while toggling inert
          const edgeCp = portalR <= 1.5 ? 0 : 1;
          core.update(edgeCp, dt, time, false);
          coreWasOpen = false;
        }
      }
    }

    // 3. Chapter 4: Unified 3-Phase Continuous Craft & Responsive Morph Lens
    if (craftSec) {
      const cr = sectionRects.get('craft');
      if (cr && y + vh * 1.2 >= cr.top && y - vh * 0.4 <= cr.top + cr.height) {
        craftLens.update(sectionProgress('craft', y), dt, time, isScrolling);
      }
    }

    // 4. Chapter 5: Continuous Fractional-Scrubbed 3D Capability Card Deck
    if (featSec && deckCards.length > 0) {
      const fr = sectionRects.get('features');
      const inFeat = fr ? y + vh * 1.1 >= fr.top && y - vh * 0.4 <= fr.top + fr.height : false;
      if (inFeat) {
        const isDiscrete = vw <= 1060 || reduced;
        if (!isDiscrete && isScrolling && now > deckManualUntil) {
          deckManualTarget = null;
        }
        const desiredPos =
          deckManualTarget !== null
            ? deckManualTarget
            : isDiscrete
              ? clamp(Math.round(deckPos), 0, deckCards.length - 1)
              : sectionProgress('features', y) * (deckCards.length - 1);
        deckPos = reduced ? desiredPos : damp(deckPos, desiredPos, 11, dt);
        if (Math.abs(deckPos - lastDeckRendered) > 0.0008) {
          lastDeckRendered = deckPos;
          renderDeck(deckPos);
        }
      }
    }

    // 5. Chapter 6A: Scroll-Driven Multi-Skin Organic Theme Wavefront
    if (themeSec && yChanged) {
      const tr = sectionRects.get('theme');
      if (tr && y + vh * 1.1 >= tr.top && y - vh * 0.4 <= tr.top + tr.height) {
        themeEngine?.updateScroll?.(sectionProgress('theme', y), reduced);
      }
    }

    // 5B. Chapter 6B Install Ambient Form Morph + Bidirectional Scroll Wave Seams
    if (yChanged) {
      waveSeams?.update?.(y, vh, reduced);
      if (installSec && installFormSvg && installFormPath && !reduced) {
        const ir = sectionRects.get('install');
        if (ir && y + vh * 1.2 >= ir.top && y - vh * 0.4 <= ir.top + ir.height) {
          const seen = clamp((y + vh - ir.top) / Math.max(1, ir.height + vh), 0, 1);
          const qI = Math.round(seen * 100) / 100;
          if (qI !== lastInstallFormT) {
            lastInstallFormT = qI;
            installFormPath.setAttribute(
              'd',
              morphShapeSvgPath('cookie12', 'sunny10', qI, {
                cx: 500,
                cy: 500,
                radius: 468,
                step: 3,
              })
            );
          }
          installFormSvg.style.transform = `translate3d(0, ${((1 - seen) * 90).toFixed(1)}px, 0) rotate(${(seen * 135).toFixed(1)}deg)`;
        }
      }

      // Cross-Chapter Scroll Accent Flow on fixed top pill & bottom vernier rail
      // Automatically honors manual user theme choice once picked in #theme.
      let targetChromeAccent = themeEngine?.getActiveAccent?.() || 'emerald';
      if (!themeEngine?.isUserPicked?.() && accentZones.length > 0) {
        const midY = y + vh * 0.45;
        let matched = accentZones[0];
        for (let i = 0; i < accentZones.length; i++) {
          if (accentZones[i].top <= midY) matched = accentZones[i];
        }
        targetChromeAccent =
          matched.el.id === 'theme' ? themeEngine?.getActiveAccent?.() || matched.step : matched.step;
      }
      if (targetChromeAccent && targetChromeAccent !== lastChromeAccent) {
        lastChromeAccent = targetChromeAccent;
        if (topBar) topBar.dataset.accent = targetChromeAccent;
        if (railEl) railEl.dataset.accent = targetChromeAccent;
      }
    }

    // 6. Bottom SVG Vernier Ruler & Footer Variable Font ROND Parallax (idle-gated!)
    if (yChanged) {
      lastRenderedY = y;
      const maxScroll = Math.max(1, docHeight - vh);
      const globalP = clamp(y / maxScroll, 0, 1);
      const needleX = globalP * 1000;

      if (needleEl) {
        needleEl.setAttribute('x1', needleX.toFixed(1));
        needleEl.setAttribute('x2', needleX.toFixed(1));
      }
      for (let i = 0; i < tickEls.length; i++) {
        const el = tickEls[i];
        const tx = Number(el.dataset.x);
        const dist = Math.abs(tx - needleX);
        const isMajor = el.dataset.major === '1';
        if (dist < 62) {
          // Gaussian bell-curve proximity wave (silky organic falloff around scroll needle)
          const boost = Math.exp(-((dist / 26) ** 2));
          el.setAttribute('y1', lerp(isMajor ? 4 : 11, 1.5, boost).toFixed(1));
          el.setAttribute('stroke', 'var(--accent)');
          el.setAttribute('stroke-opacity', lerp(0.32, 0.96, boost).toFixed(2));
        } else {
          el.setAttribute('y1', isMajor ? '4' : '11');
          el.setAttribute('stroke', 'currentColor');
          el.setAttribute('stroke-opacity', isMajor ? '0.42' : '0.2');
        }
      }

      const heroR = sectionRects.get('top');
      const portalEnd = heroR ? Math.max(0, heroR.height - vh) : vh;
      let currentChapter = CHAPTERS[0].id;
      for (let i = 0; i < CHAPTERS.length; i++) {
        const r = sectionRects.get(CHAPTERS[i].id);
        const threshold = CHAPTERS[i].id === 'core' ? (r ? r.top + portalEnd * 0.78 : 0) : (r ? r.top : 0);
        if (r && y + vh * 0.36 >= threshold) {
          currentChapter = CHAPTERS[i].id;
        }
      }
      railBtns.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.railTarget === currentChapter);
      });

      if (footSec && footLetters.length > 0) {
        const fr = sectionRects.get('foot');
        if (fr) {
          const footEnter = clamp((heavyY + vh - fr.top) / Math.max(1, fr.height + 120), 0, 1);
          const rondVal = reduced ? 80 : Math.round(easeOutCubic(footEnter) * 100);
          footLetters.forEach((span, idx) => {
            const stagger = Math.sin(idx * 0.85 + 0.5) * 0.5 + 0.5;
            const offsetY = reduced ? 0 : (1 - easeOutCubic(footEnter)) * (26 + stagger * 44);
            span.style.setProperty('--foot-rond', String(rondVal));
            span.style.setProperty('--letter-y', `${offsetY.toFixed(1)}px`);
          });
        }
      }
    }

    requestAnimationFrame(frame);
  }

  initRuler();
  measure();
  renderDeck(0);
  window.addEventListener('resize', measure, { passive: true });
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
  }
  requestAnimationFrame(frame);

  return {
    setLocale(nextLang) {
      lang = nextLang;
      renderRailLabels();
      lastRenderedY = -1;
    },
    remeasure: measure,
  };
}
