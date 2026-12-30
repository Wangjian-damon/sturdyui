// ==========================================================================
// Sturdy UI Official Website — Application Bootstrapper
// ==========================================================================

import {
  HERO_GATE_STATES,
  CHAOS_SANDBOX_STATES,
  INSTALL_TABS,
  PERSONA_GUIDES,
  STARTER_PROMPTS,
  I18N,
  prefersReducedMotion,
} from './shared.js';
import { createShapeSvg, morphShapeSvgPath, mountWaveSeams } from './shapes.js';
import { createCoreEngine } from './core-canvas.js';
import { createCraftLens } from './interface-lab.js';
import { createThemeEngine } from './theme-engine.js';
import { createSceneOrchestrator } from './scene.js';

const STORAGE_LANG = 'sturdyui-lang';
const COPY_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

function normalizeLang(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase().replace(/_/g, '-');
  if (v === 'en' || v.startsWith('en-')) return 'en';
  if (v === 'zh' || v.startsWith('zh-')) return 'zh';
  return null;
}

function detectInitialLang() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeLang(params.get('lang'));
    if (fromQuery) return fromQuery;
  } catch { /* ignore */ }
  try {
    const saved = normalizeLang(localStorage.getItem(STORAGE_LANG));
    if (saved) return saved;
  } catch { /* ignore */ }
  try {
    const list =
      Array.isArray(navigator.languages) && navigator.languages.length
        ? navigator.languages
        : [navigator.language];
    for (const loc of list) {
      const normalized = normalizeLang(loc);
      if (normalized) return normalized;
    }
  } catch { /* ignore */ }
  return 'en';
}

let currentLang = detectInitialLang();

async function copyText(str) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(str);
    }
  } catch { /* ignore */ }
}

function mountDecorations() {
  const waveSeams = mountWaveSeams();
  const heroBlob = document.getElementById('hero-blob-bg');
  if (heroBlob) heroBlob.innerHTML = createShapeSvg('ambientBlob');
  const orbShape = document.getElementById('gate-orb-shape');
  if (orbShape) orbShape.innerHTML = createShapeSvg('cookie12');
  const verBlob = document.getElementById('ver-blob');
  if (verBlob) verBlob.innerHTML = createShapeSvg('sunny10');

  document.querySelectorAll('.ambient-form, #hero-halo').forEach((svg) => {
    const pathEl = svg.querySelector('path');
    if (!pathEl) return;
    const from = svg.dataset.form || 'cookie12';
    const to = svg.dataset.to || from;
    pathEl.setAttribute(
      'd',
      morphShapeSvgPath(from, to, 0, { cx: 500, cy: 500, radius: 468, step: 3 })
    );
  });
  return waveSeams;
}

function initHeroControls() {
  const heroCopyBtn = document.getElementById('hero-copy-btn');
  heroCopyBtn?.addEventListener('click', async () => {
    await copyText('npx sturdyui setup');
    heroCopyBtn.classList.add('is-copied');
    heroCopyBtn.innerHTML = CHECK_SVG;
    setTimeout(() => {
      heroCopyBtn.classList.remove('is-copied');
      heroCopyBtn.innerHTML = COPY_SVG;
    }, 1600);
  });

  const orb = document.getElementById('gate-orb');
  const tagEl = document.getElementById('gate-orb-tag');
  const scoreEl = document.getElementById('gate-orb-score');
  const statusEl = document.getElementById('gate-orb-status');
  if (!orb) return { refreshOrb() {} };

  let stateIdx = 0;

  function renderOrb() {
    const st = HERO_GATE_STATES[stateIdx] || HERO_GATE_STATES[0];
    if (tagEl) tagEl.textContent = st.tag;
    if (scoreEl) scoreEl.textContent = st.score;
    if (statusEl) statusEl.textContent = currentLang === 'en' ? st.en : st.zh;
    orb.setAttribute(
      'aria-label',
      currentLang === 'en'
        ? `Live gate state: ${st.tag} ${st.score}. Click to cycle.`
        : `实时门禁态：${st.tag} ${st.score}，点击切换。`
    );
  }

  orb.addEventListener('click', () => {
    stateIdx = (stateIdx + 1) % HERO_GATE_STATES.length;
    orb.classList.toggle('is-pulse');
    renderOrb();
  });

  renderOrb();
  return { refreshOrb: renderOrb };
}

function initMicroWidgets() {
  const scoreOut = document.getElementById('deck-gate-score');
  const deckSwitches = [...document.querySelectorAll('[data-deck-gate]')];

  function recalcGateScore() {
    if (!scoreOut) return;
    const enabled = deckSwitches.filter((sw) => sw.getAttribute('aria-checked') === 'true').length;
    scoreOut.textContent = `G: ${(78 + enabled * 5.5).toFixed(1)}`;
  }

  document.querySelectorAll('.ios-switch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const next = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', next ? 'true' : 'false');
      recalcGateScore();
    });
  });

  // Bilingual 5-State Chaos Sandbox inside Deck Card 1
  const chaosBtns = [...document.querySelectorAll('[data-chaos-state]')];
  const chaosCard = document.getElementById('chaos-mini-card');
  const chaosTitle = document.getElementById('chaos-mini-title');
  const chaosDesc = document.getElementById('chaos-mini-desc');
  const chaosBadge = document.getElementById('chaos-mini-badge');
  let activeChaosKey = 'base';

  function renderChaosState() {
    const st = CHAOS_SANDBOX_STATES[activeChaosKey] || CHAOS_SANDBOX_STATES.base;
    chaosBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.chaosState === activeChaosKey));
    if (chaosCard) chaosCard.style.maxWidth = st.w;
    if (chaosTitle) chaosTitle.textContent = currentLang === 'en' ? st.titleEn : st.titleZh;
    if (chaosDesc) chaosDesc.textContent = currentLang === 'en' ? st.descEn : st.descZh;
    if (chaosBadge) chaosBadge.textContent = st.badge;
  }

  chaosBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChaosKey = btn.dataset.chaosState || 'base';
      renderChaosState();
    });
  });
  renderChaosState();

  const dhashEl = document.getElementById('dhash-matrix');
  if (dhashEl) {
    const bits = [
      0,1,1,1,1,1,1,0,
      1,1,0,0,0,0,1,1,
      1,0,1,1,1,1,0,1,
      1,0,1,0,0,1,0,1,
      1,0,1,0,0,1,0,1,
      1,0,1,1,1,1,0,1,
      0,1,0,0,0,0,1,0,
      0,0,1,1,1,1,0,0,
    ];
    dhashEl.innerHTML = bits.map((b) => `<i class="${b ? 'on' : ''}"></i>`).join('');
  }

  return { refreshWidgets: renderChaosState };
}

function initPersonaGuides() {
  const tabHost = document.getElementById('persona-tabs');
  const panelEl = document.getElementById('persona-detail');
  const titleEl = document.getElementById('persona-role-title');
  const tagEl = document.getElementById('persona-role-tag');
  const scoreEl = document.getElementById('persona-role-score');
  const reachEl = document.getElementById('persona-reach-text');
  const limitEl = document.getElementById('persona-limit-text');
  const cmdEl = document.getElementById('persona-cmd-code');
  if (!tabHost || !panelEl) return { refreshPersonas() {} };

  let activeId = PERSONA_GUIDES[0].id;

  tabHost.innerHTML = PERSONA_GUIDES.map(
    (p, idx) =>
      `<button type="button" id="persona-tab-${p.id}" role="tab" aria-controls="persona-detail" aria-selected="${
        idx === 0 ? 'true' : 'false'
      }" tabindex="${idx === 0 ? '0' : '-1'}" class="persona-tab ${
        idx === 0 ? 'is-active' : ''
      }" data-persona-id="${p.id}">${currentLang === 'en' ? p.tabEn : p.tabZh}</button>`
  ).join('');

  const tabBtns = [...tabHost.querySelectorAll('[role="tab"]')];

  function renderActive() {
    const item = PERSONA_GUIDES.find((p) => p.id === activeId) || PERSONA_GUIDES[0];
    const isEn = currentLang === 'en';
    tabBtns.forEach((btn) => {
      const p = PERSONA_GUIDES.find((x) => x.id === btn.dataset.personaId);
      const act = btn.dataset.personaId === item.id;
      if (p) btn.textContent = isEn ? p.tabEn : p.tabZh;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-selected', act ? 'true' : 'false');
      btn.tabIndex = act ? 0 : -1;
    });
    panelEl.setAttribute('aria-labelledby', `persona-tab-${item.id}`);
    if (titleEl) titleEl.textContent = isEn ? item.tabEn : item.tabZh;
    if (tagEl) tagEl.textContent = isEn ? item.tagEn : item.tagZh;
    if (scoreEl) scoreEl.textContent = isEn ? item.scoreEn : item.scoreZh;
    if (reachEl) reachEl.textContent = isEn ? item.reachEn : item.reachZh;
    if (limitEl) limitEl.textContent = isEn ? item.limitEn : item.limitZh;
    if (cmdEl) cmdEl.textContent = item.cmd;
  }

  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      activeId = btn.dataset.personaId || PERSONA_GUIDES[0].id;
      renderActive();
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length;
      activeId = tabBtns[next].dataset.personaId || PERSONA_GUIDES[0].id;
      renderActive();
      tabBtns[next].focus();
    });
  });

  renderActive();
  return { refreshPersonas: renderActive };
}

function initInstallAndPrompts() {
  const tabHost = document.getElementById('install-tabs');
  const listHost = document.getElementById('install-cmd-list');
  const promptsHost = document.getElementById('starter-prompts-list');
  if (!tabHost || !listHost) return { refreshInstall() {} };

  let activeTab = 'quickstart';

  const tabEntries = Object.entries(INSTALL_TABS);
  tabHost.innerHTML = tabEntries
    .map(
      ([key, cfg]) =>
        `<button type="button" id="install-tab-${key}" role="tab" aria-controls="install-cmd-list" aria-selected="${
          key === activeTab ? 'true' : 'false'
        }" tabindex="${key === activeTab ? '0' : '-1'}" class="install-tab ${
          key === activeTab ? 'is-active' : ''
        }" data-inst-tab="${key}">${currentLang === 'en' ? cfg.en : cfg.zh}</button>`
    )
    .join('');

  const tabBtns = [...tabHost.querySelectorAll('[role="tab"]')];

  function selectTab(key) {
    activeTab = key;
    tabBtns.forEach((b) => {
      const act = b.dataset.instTab === activeTab;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-selected', act ? 'true' : 'false');
      b.tabIndex = act ? 0 : -1;
    });
    listHost.setAttribute('aria-labelledby', `install-tab-${activeTab}`);
    renderPanel();
  }

  tabBtns.forEach((b, idx) => {
    b.addEventListener('click', () => selectTab(b.dataset.instTab));
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length;
      selectTab(tabBtns[next].dataset.instTab);
      tabBtns[next].focus();
    });
  });

  function renderPanel() {
    const rows = INSTALL_TABS[activeTab].rows;
    listHost.innerHTML = rows
      .map(
        (r, i) => `
      <div class="cmd-row">
        <div class="cmd-info">
          <div class="cmd-title-line">
            <span>${currentLang === 'en' ? r.titleEn : r.titleZh}</span>
            ${r.recommended ? `<span class="rec-badge">${currentLang === 'en' ? 'Recommended' : '推荐'}</span>` : ''}
          </div>
          <code class="cmd-code">${r.cmd}</code>
        </div>
        <button type="button" class="copy-btn" data-copy-idx="${i}" aria-label="${currentLang === 'en' ? 'Copy command' : '复制命令'}">
          ${COPY_SVG}
        </button>
      </div>`
      )
      .join('');

    listHost.querySelectorAll('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cmd = rows[Number(btn.dataset.copyIdx)]?.cmd || '';
        await copyText(cmd);
        btn.classList.add('is-copied');
        btn.innerHTML = CHECK_SVG;
        setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.innerHTML = COPY_SVG;
        }, 1600);
      });
    });
  }

  function renderStarterPrompts() {
    if (!promptsHost) return;
    const isEn = currentLang === 'en';
    promptsHost.innerHTML = STARTER_PROMPTS.map(
      (item, idx) => `
      <button type="button" class="prompt-card" data-prompt-idx="${idx}">
        <div class="prompt-card-top">
          <span class="prompt-badge">${item.badge}</span>
          <span class="prompt-copy-tag" data-prompt-status="${idx}">${isEn ? 'Copy' : '点击复制'}</span>
        </div>
        <p>${isEn ? item.en : item.zh}</p>
      </button>
    `
    ).join('');

    promptsHost.querySelectorAll('.prompt-card').forEach((card) => {
      card.addEventListener('click', async () => {
        const idx = Number(card.dataset.promptIdx);
        const item = STARTER_PROMPTS[idx];
        if (!item) return;
        const rawText = (currentLang === 'en' ? item.en : item.zh).replace(/^[「"]|[」"]$/g, '');
        await copyText(rawText);
        card.classList.add('is-copied');
        const stEl = card.querySelector(`[data-prompt-status="${idx}"]`);
        if (stEl) stEl.textContent = currentLang === 'en' ? 'Copied ✓' : '已复制 ✓';
        setTimeout(() => {
          card.classList.remove('is-copied');
          if (stEl) stEl.textContent = currentLang === 'en' ? 'Copy' : '点击复制';
        }, 1600);
      });
    });
  }

  function refreshInstall() {
    tabBtns.forEach((b) => {
      const cfg = INSTALL_TABS[b.dataset.instTab];
      if (cfg) b.textContent = currentLang === 'en' ? cfg.en : cfg.zh;
    });
    renderPanel();
    renderStarterPrompts();
  }

  selectTab(activeTab);
  renderStarterPrompts();
  return { refreshInstall };
}

function initLocaleSwitcher(callbacks) {
  const btns = [...document.querySelectorAll('[data-lang]')];
  function applyLang(nextLang, { persist = false } = {}) {
    currentLang = nextLang === 'en' ? 'en' : 'zh';
    document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-CN';
    document.title =
      currentLang === 'en'
        ? 'Sturdy UI — AI-generated UI that survives real content'
        : 'Sturdy UI — AI 生成的界面，经得起真实内容考验';
    const dict = I18N[currentLang];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (key && Object.hasOwn(dict, key)) el.textContent = dict[key];
    });
    btns.forEach((b) => {
      const act = b.dataset.lang === currentLang;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    });
    if (persist) {
      try {
        localStorage.setItem(STORAGE_LANG, currentLang);
      } catch { /* ignore */ }
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('lang')) {
          url.searchParams.set('lang', currentLang);
          history.replaceState(null, '', url.toString());
        }
      } catch { /* ignore */ }
    }
    callbacks.forEach((fn) => fn?.(currentLang));
  }
  btns.forEach((btn) =>
    btn.addEventListener('click', () => applyLang(btn.dataset.lang, { persist: true }))
  );
  applyLang(currentLang, { persist: false });
}

document.querySelectorAll('a[href="#core"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const sec = document.getElementById('core');
    const hero = document.getElementById('top');
    if (!sec) return;
    if (prefersReducedMotion()) {
      sec.scrollIntoView({ behavior: 'auto', block: 'start' });
      return;
    }
    const portalEnd = hero ? Math.max(0, hero.offsetHeight - window.innerHeight) : window.innerHeight;
    window.scrollTo({
      top: sec.offsetTop + portalEnd,
      behavior: 'smooth',
    });
  });
});

// Boot Sequence
const waveSeams = mountDecorations();
const heroCtrl = initHeroControls();
const widgetCtrl = initMicroWidgets();

const core = createCoreEngine();
const craftLens = createCraftLens();
const themeEngine = createThemeEngine({
  onThemeChange: () => craftLens.refreshTheme(),
});
const scene = createSceneOrchestrator({ core, craftLens, themeEngine, waveSeams });
const personaCtrl = initPersonaGuides();
const installCtrl = initInstallAndPrompts();

initLocaleSwitcher([
  (l) => core.setLocale(l),
  (l) => craftLens.setLocale(l),
  (l) => themeEngine.setLocale(l),
  (l) => scene.setLocale(l),
  () => heroCtrl.refreshOrb(),
  () => widgetCtrl.refreshWidgets(),
  () => personaCtrl.refreshPersonas(),
  () => installCtrl.refreshInstall(),
]);
