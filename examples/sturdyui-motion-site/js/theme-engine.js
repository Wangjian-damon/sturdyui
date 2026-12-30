// ==========================================================================
// Chapter 6A: Dynamic Theme Engine (8 Accents × 4 Styles × 3 Appearance Modes)
// - Scroll-driven multi-layer organic `clip-path: path(...)` wavefront reveal
//   with luminous leading edge rim (skin-front)
// - Respects manual user pick vs scroll-driven chapter accent walk
// ==========================================================================

import { ACCENTS, clamp, easeInOutCubic, prefersReducedMotion } from './shared.js';
import { createShapeSvg, morphShapeSvgPath } from './shapes.js';

const STORAGE_SCHEME = 'sturdyui-color-scheme';
const STORAGE_ACCENT = 'sturdyui-accent';
const STORAGE_STYLE = 'sturdyui-style';
const COLOR_WALK = ['emerald', 'cobalt', 'indigo', 'amber'];

export function createThemeEngine({ onThemeChange } = {}) {
  const root = document.documentElement;
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const swatchGrid = document.getElementById('swatch-grid');
  const styleBtns = [...document.querySelectorAll('[data-theme-style]')];
  const modeBtns = [...document.querySelectorAll('[data-theme-mode]')];
  const wipeEl = document.getElementById('theme-wipe');
  const studioBadge = document.getElementById('studio-orb-badge');
  const themeStage = document.getElementById('theme-stage');
  const skinsHost = document.getElementById('theme-skins');
  const baseSkin = skinsHost?.querySelector('.skin-base');

  if (studioBadge) {
    studioBadge.innerHTML = createShapeSvg('cookie12');
  }

  // Mount luminous leading-edge wavefront rim + incoming Studio skin overlay
  let frontSkin = null;
  let overSkin = null;
  if (skinsHost && baseSkin) {
    frontSkin = document.createElement('div');
    frontSkin.className = 'skin-front';
    frontSkin.setAttribute('data-skin', 'front');
    frontSkin.setAttribute('data-accent', 'cobalt');
    frontSkin.setAttribute('aria-hidden', 'true');

    overSkin = baseSkin.cloneNode(true);
    overSkin.classList.remove('skin-base');
    overSkin.classList.add('skin-over');
    overSkin.setAttribute('data-skin', 'over');
    overSkin.setAttribute('data-accent', 'cobalt');
    overSkin.setAttribute('aria-hidden', 'true');
    overSkin.inert = true;
    // Strip duplicate IDs in cloned overlay skin
    overSkin.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));

    skinsHost.appendChild(frontSkin);
    skinsHost.appendChild(overSkin);
  }

  let currentAccent = 'emerald';
  let currentStyle = 'vivid';
  let currentMode = 'auto';
  let lang = 'zh';
  let userPickedAccent = false;
  let clickTweenRaf = 0;
  let previewAt = 'emerald';
  let lastPaintKey = '';

  // Cached stage box & per-swatch relative anchor (measured outside rAF!)
  let stageW = 620;
  let stageH = 440;
  let stageDiag = 820;
  let swatchShapeEls = [];

  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function safeSet(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch { /* ignore blocked storage */ }
  }

  function notifyCanvas() {
    if (onThemeChange) {
      requestAnimationFrame(() => onThemeChange());
    }
  }

  function measure() {
    if (!themeStage) return;
    const rect = themeStage.getBoundingClientRect();
    stageW = Math.max(280, rect.width || 620);
    stageH = Math.max(320, rect.height || 440);
    stageDiag = Math.hypot(stageW, stageH) * 1.18;
    lastPaintKey = '';
    const reduced = prefersReducedMotion();
    if (reduced) {
      for (let i = 0; i < swatchShapeEls.length; i++) {
        swatchShapeEls[i].style.transform = '';
      }
    }
    if (!clickTweenRaf && (reduced || window.innerWidth <= 1060)) {
      paintSkins(currentAccent, currentAccent, 0);
      syncSwatchButtons(currentAccent);
    }
  }

  function shapeForAccent(accentId) {
    return ACCENTS.find((a) => a.id === accentId)?.shape || 'cookie12';
  }

  function originForAccent(accentId) {
    const idx = Math.max(0, ACCENTS.findIndex((a) => a.id === accentId));
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    return {
      cx: stageW * (0.12 + col * 0.24),
      cy: stageH * (0.28 + row * 0.44),
    };
  }

  /**
   * Paints two synchronized organic `clip-path: path(...)` wavefronts across the
   * Studio window: an outer luminous accent rim (`frontSkin`) + the incoming skin (`overSkin`).
   */
  function paintSkins(fromAccent, toAccent, rawT) {
    if (!baseSkin || !frontSkin || !overSkin) return;
    const t = clamp(rawT, 0, 1);
    const key = `${fromAccent}|${toAccent}|${t.toFixed(3)}|${stageW.toFixed(0)}`;
    if (key === lastPaintKey) return;
    lastPaintKey = key;

    baseSkin.dataset.accent = fromAccent;
    frontSkin.dataset.accent = toAccent;
    overSkin.dataset.accent = toAccent;
    previewAt = t >= 0.5 ? toAccent : fromAccent;

    if (t <= 0.002 || fromAccent === toAccent) {
      frontSkin.style.clipPath = 'path("M 0 0 Z")';
      overSkin.style.clipPath = 'path("M 0 0 Z")';
      frontSkin.style.opacity = '0';
      overSkin.style.opacity = '0';
      return;
    }

    if (t >= 0.998) {
      baseSkin.dataset.accent = toAccent;
      frontSkin.style.clipPath = 'path("M 0 0 Z")';
      overSkin.style.clipPath = 'path("M 0 0 Z")';
      frontSkin.style.opacity = '0';
      overSkin.style.opacity = '0';
      return;
    }

    const { cx, cy } = originForAccent(toAccent);
    const shape = shapeForAccent(toAccent);
    const k = easeInOutCubic(t);
    const baseRadius = 18 * Math.pow(Math.max(2, stageDiag / 18), k);
    const rimExtra = 46 * Math.sin(Math.PI * Math.sqrt(t));
    const rot = t * 1.45;
    const roundMix = k * 0.28;

    const rimPath = morphShapeSvgPath(shape, 'circle', roundMix, {
      cx,
      cy,
      radius: baseRadius + rimExtra,
      rotation: rot,
      step: 4,
    });
    const skinPath = morphShapeSvgPath(shape, 'circle', roundMix, {
      cx,
      cy,
      radius: baseRadius,
      rotation: rot,
      step: 4,
    });

    frontSkin.style.opacity = '0.94';
    overSkin.style.opacity = '1';
    frontSkin.style.clipPath = `path("${rimPath}")`;
    overSkin.style.clipPath = `path("${skinPath}")`;
  }

  function triggerOrganicBloom(fromAccent, toAccent) {
    if (clickTweenRaf) {
      cancelAnimationFrame(clickTweenRaf);
      clickTweenRaf = 0;
    }
    if (prefersReducedMotion() || fromAccent === toAccent) {
      paintSkins(toAccent, toAccent, 0);
      return;
    }
    const start = performance.now();
    const dur = 520;
    const tick = (now) => {
      const t = clamp((now - start) / dur, 0, 1);
      paintSkins(fromAccent, toAccent, t);
      if (t < 1) {
        clickTweenRaf = requestAnimationFrame(tick);
      } else {
        clickTweenRaf = 0;
      }
    };
    clickTweenRaf = requestAnimationFrame(tick);
  }

  function triggerRadialWipe(originEl) {
    if (!wipeEl || prefersReducedMotion()) return;
    if (originEl) {
      const r = originEl.getBoundingClientRect();
      const x = ((r.left + r.width * 0.5) / window.innerWidth) * 100;
      const y = ((r.top + r.height * 0.5) / window.innerHeight) * 100;
      wipeEl.style.setProperty('--wipe-x', `${x.toFixed(1)}%`);
      wipeEl.style.setProperty('--wipe-y', `${y.toFixed(1)}%`);
    }
    wipeEl.classList.remove('active');
    void wipeEl.offsetWidth;
    wipeEl.classList.add('active');
  }

  function updateSystemModeLabel() {
    const autoBtn = modeBtns.find((b) => b.dataset.themeMode === 'auto');
    if (!autoBtn) return;
    const resolvedDark = darkMedia.matches;
    autoBtn.textContent =
      lang === 'en'
        ? resolvedDark ? 'System (Dark)' : 'System (Light)'
        : resolvedDark ? '跟随系统（深色）' : '跟随系统（浅色）';
  }

  function syncSwatchButtons(activeId) {
    swatchGrid?.querySelectorAll('.swatch-btn').forEach((btn) => {
      const active = btn.dataset.accentId === activeId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyAccent(id, { persist = true, wipeFrom = null } = {}) {
    if (!ACCENTS.some((a) => a.id === id)) id = 'emerald';
    const prev = previewAt || currentAccent;
    currentAccent = id;
    root.dataset.accent = id;
    if (userPickedAccent || persist) {
      const topBarEl = document.getElementById('top-bar');
      const railEl = document.getElementById('scroll-rail');
      if (topBarEl) topBarEl.dataset.accent = id;
      if (railEl) railEl.dataset.accent = id;
    }
    if (persist) safeSet(STORAGE_ACCENT, id);
    if (wipeFrom) {
      triggerRadialWipe(wipeFrom);
      triggerOrganicBloom(prev, id);
    } else {
      paintSkins(id, id, 0);
    }
    syncSwatchButtons(id);
    notifyCanvas();
  }

  function applyStyle(styleId, { persist = true } = {}) {
    currentStyle = styleId;
    root.dataset.style = styleId;
    if (persist) safeSet(STORAGE_STYLE, styleId);
    styleBtns.forEach((btn) => {
      const active = btn.dataset.themeStyle === styleId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    notifyCanvas();
  }

  function applyMode(mode, { persist = true } = {}) {
    currentMode = mode;
    if (metaScheme) metaScheme.content = mode === 'auto' ? 'light dark' : mode;
    root.dataset.theme = mode;
    if (persist) safeSet(STORAGE_SCHEME, mode === 'auto' ? null : mode);
    modeBtns.forEach((btn) => {
      const active = btn.dataset.themeMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    updateSystemModeLabel();
    notifyCanvas();
  }

  function renderSwatches() {
    if (!swatchGrid) return;
    swatchGrid.innerHTML = ACCENTS.map((item) => {
      const label = lang === 'en' ? item.en : item.zh;
      const active = item.id === currentAccent;
      return `
        <button type="button" class="swatch-btn ${active ? 'is-active' : ''}" data-accent-id="${item.id}" aria-pressed="${active}">
          <span class="swatch-shape" style="--sw-color: ${item.color}">
            ${createShapeSvg(item.shape, 'shape-bg')}
            <svg class="swatch-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </span>
          <span class="swatch-label">${label}</span>
        </button>`;
    }).join('');

    swatchShapeEls = [...swatchGrid.querySelectorAll('.swatch-shape svg.shape-bg')];

    swatchGrid.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        userPickedAccent = true;
        applyAccent(btn.dataset.accentId, { persist: true, wipeFrom: btn });
      });
    });
  }

  styleBtns.forEach((btn) =>
    btn.addEventListener('click', () => applyStyle(btn.dataset.themeStyle, { persist: true }))
  );
  modeBtns.forEach((btn) =>
    btn.addEventListener('click', () => applyMode(btn.dataset.themeMode, { persist: true }))
  );

  darkMedia.addEventListener('change', () => {
    updateSystemModeLabel();
    notifyCanvas();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_SCHEME) applyMode(e.newValue || 'auto', { persist: false });
    else if (e.key === STORAGE_ACCENT && e.newValue) applyAccent(e.newValue, { persist: false });
    else if (e.key === STORAGE_STYLE && e.newValue) applyStyle(e.newValue, { persist: false });
  });

  const savedAccent = safeGet(STORAGE_ACCENT);
  const savedStyle = safeGet(STORAGE_STYLE);
  const savedScheme = safeGet(STORAGE_SCHEME);
  if (savedAccent) {
    currentAccent = savedAccent;
    userPickedAccent = true;
  }
  if (savedStyle) currentStyle = savedStyle;
  if (savedScheme === 'light' || savedScheme === 'dark') currentMode = savedScheme;

  renderSwatches();
  measure();
  applyAccent(currentAccent, { persist: false });
  applyStyle(currentStyle, { persist: false });
  applyMode(currentMode, { persist: false });

  return {
    measure,
    updateScroll(progress, reduced) {
      const p = clamp(progress, 0, 1);
      if (reduced) {
        for (let i = 0; i < swatchShapeEls.length; i++) {
          swatchShapeEls[i].style.transform = '';
        }
      } else {
        for (let i = 0; i < swatchShapeEls.length; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          swatchShapeEls[i].style.transform = `rotate(${(p * 120 * dir).toFixed(1)}deg)`;
        }
      }
      if (clickTweenRaf) return;
      if (reduced || window.innerWidth <= 1060) {
        paintSkins(currentAccent, currentAccent, 0);
        syncSwatchButtons(currentAccent);
        return;
      }
      if (userPickedAccent) {
        paintSkins(currentAccent, currentAccent, 0);
        return;
      }
      const at = clamp((p - 0.03) / 0.94, 0, 1) * (COLOR_WALK.length - 1);
      const step = Math.min(Math.floor(at), COLOR_WALK.length - 2);
      const localT = clamp((at - step - 0.06) / 0.88, 0, 1);
      const fromAcc = COLOR_WALK[step];
      const toAcc = COLOR_WALK[step + 1];
      paintSkins(fromAcc, toAcc, localT);
      syncSwatchButtons(previewAt);
    },
    isUserPicked() {
      return userPickedAccent;
    },
    getActiveAccent() {
      return userPickedAccent ? currentAccent : previewAt;
    },
    setLocale(nextLang) {
      lang = nextLang;
      renderSwatches();
      updateSystemModeLabel();
    },
  };
}
