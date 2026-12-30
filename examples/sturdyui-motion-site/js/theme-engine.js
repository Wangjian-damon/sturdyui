// ==========================================================================
// Chapter 5: Real Verified Showcase Wavefront Engine + Appearance Switcher
// - Drives scroll-linked & click-triggered multi-layer organic
//   `clip-path: path(...)` wavefront transitions across the 4 REAL shipped apps
// - Manages System / Light / Dark appearance toggle in the top floating bar
// ==========================================================================

import { SHOWCASE_APPS, clamp, easeInOutCubic, prefersReducedMotion } from './shared.js';
import { createShapeSvg, morphShapeSvgPath } from './shapes.js';

const STORAGE_SCHEME = 'sturdyui-color-scheme';
const APPEARANCE_ORDER = ['auto', 'light', 'dark'];
const APPEARANCE_ICONS = { auto: '◐', light: '☀', dark: '☾' };

function paintSkinContent(skinEl, app) {
  if (!skinEl || !app) return;
  skinEl.dataset.accent = app.accent;
  const urlEl = skinEl.querySelector('[data-slot="url"]');
  const badgeEl = skinEl.querySelector('[data-slot="badge"]');
  const imgEl = skinEl.querySelector('[data-slot="img"]');
  if (urlEl) urlEl.textContent = `wangjian-damon.github.io/sturdyui/${app.id}/`;
  if (badgeEl) badgeEl.textContent = `G: ${app.score} · PASS`;
  if (imgEl && imgEl.getAttribute('src') !== app.img) {
    imgEl.setAttribute('src', app.img);
    imgEl.setAttribute('alt', `${app.name} verified preview`);
  }
}

export function createThemeEngine({ onThemeChange } = {}) {
  const root = document.documentElement;
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const appearanceBtn = document.getElementById('appearance-btn');
  const appearanceIcon = document.getElementById('appearance-icon');
  const wipeEl = document.getElementById('theme-wipe');

  const pickerHost = document.getElementById('showcase-picker');
  const showcaseStage = document.getElementById('showcase-stage');
  const skinsHost = document.getElementById('showcase-skins');
  const baseSkin = skinsHost?.querySelector('.skin-base');

  const nameEl = document.getElementById('showcase-app-name');
  const modeEl = document.getElementById('showcase-app-mode');
  const scoreEl = document.getElementById('showcase-app-score');
  const descEl = document.getElementById('showcase-app-desc');
  const cmdEl = document.getElementById('showcase-app-cmd');
  const openLinkEl = document.getElementById('showcase-open-link');

  // Mount luminous leading-edge wavefront rim + incoming real-app overlay skin
  let frontSkin = null;
  let overSkin = null;
  if (skinsHost && baseSkin) {
    frontSkin = document.createElement('div');
    frontSkin.className = 'skin-front';
    frontSkin.setAttribute('data-skin', 'front');
    frontSkin.setAttribute('data-accent', SHOWCASE_APPS[1].accent);
    frontSkin.setAttribute('aria-hidden', 'true');

    overSkin = baseSkin.cloneNode(true);
    overSkin.classList.remove('skin-base');
    overSkin.classList.add('skin-over');
    overSkin.setAttribute('data-skin', 'over');
    overSkin.setAttribute('aria-hidden', 'true');
    overSkin.inert = true;
    overSkin.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));

    skinsHost.appendChild(frontSkin);
    skinsHost.appendChild(overSkin);
  }

  let currentAppIdx = 0;
  let previewAppIdx = 0;
  let userPickedApp = false;
  let clickTweenRaf = 0;
  let lastPaintKey = '';
  let currentMode = 'auto';
  let lang = 'zh';

  let stageW = 620;
  let stageH = 440;
  let stageDiag = 820;
  let pickShapeEls = [];

  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function safeSet(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch { /* ignore */ }
  }

  function notifyCanvas() {
    if (onThemeChange) {
      requestAnimationFrame(() => onThemeChange());
    }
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

  function syncAppearanceButton() {
    if (!appearanceBtn) return;
    if (appearanceIcon) appearanceIcon.textContent = APPEARANCE_ICONS[currentMode] || '◐';
    const labelMap =
      lang === 'en'
        ? { auto: 'Appearance: System', light: 'Appearance: Light', dark: 'Appearance: Dark' }
        : { auto: '外观：跟随系统', light: '外观：浅色模式', dark: '外观：深色模式' };
    const lbl = labelMap[currentMode] || labelMap.auto;
    appearanceBtn.setAttribute('aria-label', lbl);
    appearanceBtn.setAttribute('title', lbl);
  }

  function applyMode(mode, { persist = true, wipeFrom = null } = {}) {
    if (!APPEARANCE_ORDER.includes(mode)) mode = 'auto';
    currentMode = mode;
    root.dataset.theme = mode;
    if (metaScheme) {
      metaScheme.content = mode === 'auto' ? 'light dark' : mode;
    }
    syncAppearanceButton();
    if (persist) {
      safeSet(STORAGE_SCHEME, mode === 'auto' ? null : mode);
      if (wipeFrom) triggerRadialWipe(wipeFrom);
    }
    notifyCanvas();
  }

  appearanceBtn?.addEventListener('click', () => {
    const nextIdx = (APPEARANCE_ORDER.indexOf(currentMode) + 1) % APPEARANCE_ORDER.length;
    applyMode(APPEARANCE_ORDER[nextIdx], { persist: true, wipeFrom: appearanceBtn });
  });

  darkMedia.addEventListener?.('change', () => {
    if (currentMode === 'auto') notifyCanvas();
  });

  function syncMetaCard(idx) {
    const app = SHOWCASE_APPS[idx] || SHOWCASE_APPS[0];
    const isEn = lang === 'en';
    if (nameEl) nameEl.textContent = app.name;
    if (modeEl) modeEl.textContent = `${isEn ? app.modeEn : app.modeZh} · ${app.stack}`;
    if (scoreEl) scoreEl.textContent = app.score;
    if (descEl) descEl.textContent = isEn ? app.descEn : app.descZh;
    if (cmdEl) cmdEl.textContent = app.cmd;
    if (openLinkEl) openLinkEl.setAttribute('href', app.href);
  }

  function syncPickButtons(activeIdx) {
    pickerHost?.querySelectorAll('.showcase-pick-btn').forEach((btn) => {
      const active = Number(btn.dataset.appIdx) === activeIdx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function originForApp(idx) {
    return {
      cx: stageW * (0.18 + (idx % 4) * 0.21),
      cy: stageH * (idx % 2 === 0 ? 0.34 : 0.66),
    };
  }

  function paintSkins(fromIdx, toIdx, rawT) {
    if (!baseSkin || !frontSkin || !overSkin) return;
    const t = clamp(rawT, 0, 1);
    const key = `${fromIdx}|${toIdx}|${t.toFixed(3)}|${stageW.toFixed(0)}`;
    if (key === lastPaintKey) return;
    lastPaintKey = key;

    const fromApp = SHOWCASE_APPS[fromIdx] || SHOWCASE_APPS[0];
    const toApp = SHOWCASE_APPS[toIdx] || SHOWCASE_APPS[0];
    paintSkinContent(baseSkin, fromApp);
    frontSkin.dataset.accent = toApp.accent;
    paintSkinContent(overSkin, toApp);

    const activeIdx = t >= 0.5 ? toIdx : fromIdx;
    if (activeIdx !== previewAppIdx) {
      previewAppIdx = activeIdx;
      syncMetaCard(activeIdx);
      syncPickButtons(activeIdx);
    }

    if (t <= 0.002 || fromIdx === toIdx) {
      frontSkin.style.clipPath = 'path("M 0 0 Z")';
      overSkin.style.clipPath = 'path("M 0 0 Z")';
      frontSkin.style.opacity = '0';
      overSkin.style.opacity = '0';
      return;
    }

    if (t >= 0.998) {
      paintSkinContent(baseSkin, toApp);
      frontSkin.style.clipPath = 'path("M 0 0 Z")';
      overSkin.style.clipPath = 'path("M 0 0 Z")';
      frontSkin.style.opacity = '0';
      overSkin.style.opacity = '0';
      return;
    }

    const { cx, cy } = originForApp(toIdx);
    const k = easeInOutCubic(t);
    const baseRadius = 18 * Math.pow(Math.max(2, stageDiag / 18), k);
    const rimExtra = 44 * Math.sin(Math.PI * Math.sqrt(t));
    const rot = t * 1.35;
    const roundMix = k * 0.28;

    const rimPath = morphShapeSvgPath(toApp.shape, 'circle', roundMix, {
      cx,
      cy,
      radius: baseRadius + rimExtra,
      rotation: rot,
      step: 4,
    });
    const skinPath = morphShapeSvgPath(toApp.shape, 'circle', roundMix, {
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

  function triggerOrganicBloom(fromIdx, toIdx) {
    if (clickTweenRaf) {
      cancelAnimationFrame(clickTweenRaf);
      clickTweenRaf = 0;
    }
    if (prefersReducedMotion() || fromIdx === toIdx) {
      paintSkins(toIdx, toIdx, 0);
      syncMetaCard(toIdx);
      syncPickButtons(toIdx);
      return;
    }
    const start = performance.now();
    const dur = 500;
    const tick = (now) => {
      const t = clamp((now - start) / dur, 0, 1);
      paintSkins(fromIdx, toIdx, t);
      if (t < 1) {
        clickTweenRaf = requestAnimationFrame(tick);
      } else {
        clickTweenRaf = 0;
      }
    };
    clickTweenRaf = requestAnimationFrame(tick);
  }

  function renderPicker() {
    if (!pickerHost) return;
    const isEn = lang === 'en';
    pickerHost.innerHTML = SHOWCASE_APPS.map(
      (app, idx) => `
      <button type="button" class="showcase-pick-btn ${idx === previewAppIdx ? 'is-active' : ''}" data-app-idx="${idx}" aria-pressed="${idx === previewAppIdx ? 'true' : 'false'}" style="--sw-color: ${app.color}">
        <span class="swatch-shape">
          ${createShapeSvg(app.shape, 'shape-bg')}
          <svg class="swatch-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <span class="swatch-label">${app.name}</span>
        <span class="swatch-sub">${isEn ? app.inputTagEn : app.inputTagZh}</span>
      </button>
    `
    ).join('');

    pickShapeEls = [...pickerHost.querySelectorAll('.swatch-shape svg.shape-bg')];
    pickerHost.querySelectorAll('.showcase-pick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIdx = Number(btn.dataset.appIdx);
        const prevIdx = previewAppIdx;
        userPickedApp = true;
        currentAppIdx = nextIdx;
        previewAppIdx = nextIdx;
        syncMetaCard(nextIdx);
        syncPickButtons(nextIdx);
        const nextAccent = (SHOWCASE_APPS[nextIdx] || SHOWCASE_APPS[0]).accent;
        const topBarEl = document.getElementById('top-bar');
        const railEl = document.getElementById('scroll-rail');
        if (topBarEl) topBarEl.dataset.accent = nextAccent;
        if (railEl) railEl.dataset.accent = nextAccent;
        triggerOrganicBloom(prevIdx, nextIdx);
      });
    });
  }

  function measure() {
    if (!showcaseStage) return;
    const rect = showcaseStage.getBoundingClientRect();
    stageW = Math.max(280, rect.width || 620);
    stageH = Math.max(320, rect.height || 440);
    stageDiag = Math.hypot(stageW, stageH) * 1.18;
    lastPaintKey = '';
    const reduced = prefersReducedMotion();
    if (reduced) {
      for (let i = 0; i < pickShapeEls.length; i++) {
        pickShapeEls[i].style.transform = '';
      }
    }
    if (!clickTweenRaf && (reduced || window.innerWidth <= 1060)) {
      paintSkins(currentAppIdx, currentAppIdx, 0);
      syncPickButtons(currentAppIdx);
    }
  }

  const savedScheme = safeGet(STORAGE_SCHEME);
  if (savedScheme === 'light' || savedScheme === 'dark') currentMode = savedScheme;

  // Preload all 4 real showcase screenshots so first organic wavefront reveal has 0 blank flash
  SHOWCASE_APPS.forEach((app) => {
    const preload = new Image();
    preload.decoding = 'async';
    preload.src = app.img;
  });

  renderPicker();
  syncMetaCard(0);
  measure();
  paintSkins(0, 0, 0);
  applyMode(currentMode, { persist: false });

  return {
    measure,
    updateScroll(progress, reduced) {
      const p = clamp(progress, 0, 1);
      if (reduced) {
        for (let i = 0; i < pickShapeEls.length; i++) {
          pickShapeEls[i].style.transform = '';
        }
      } else {
        for (let i = 0; i < pickShapeEls.length; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          pickShapeEls[i].style.transform = `rotate(${(p * 90 * dir).toFixed(1)}deg)`;
        }
      }
      if (clickTweenRaf) return;
      if (reduced || window.innerWidth <= 1060) {
        paintSkins(currentAppIdx, currentAppIdx, 0);
        syncPickButtons(currentAppIdx);
        return;
      }
      if (userPickedApp) {
        paintSkins(currentAppIdx, currentAppIdx, 0);
        return;
      }
      const at = clamp((p - 0.03) / 0.94, 0, 1) * (SHOWCASE_APPS.length - 1);
      const step = Math.min(Math.floor(at), SHOWCASE_APPS.length - 2);
      const localT = clamp((at - step - 0.06) / 0.88, 0, 1);
      paintSkins(step, step + 1, localT);
    },
    getActiveAccent() {
      return (SHOWCASE_APPS[previewAppIdx] || SHOWCASE_APPS[0]).accent;
    },
    setLocale(nextLang) {
      lang = nextLang === 'en' ? 'en' : 'zh';
      syncAppearanceButton();
      const isEn = lang === 'en';
      pickerHost?.querySelectorAll('.showcase-pick-btn').forEach((btn) => {
        const app = SHOWCASE_APPS[Number(btn.dataset.appIdx)];
        const subEl = btn.querySelector('.swatch-sub');
        if (app && subEl) subEl.textContent = isEn ? app.inputTagEn : app.inputTagZh;
      });
      syncMetaCard(previewAppIdx);
    },
  };
}
