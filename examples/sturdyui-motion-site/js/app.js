// ==========================================================================
// Sturdy UI One-Take 120fps Motion Showcase — Application Bootstrapper
// ==========================================================================

import { INSTALL_TABS, PERSONA_GUIDES, RELEASE_HIGHLIGHTS, I18N, prefersReducedMotion } from './shared.js';
import { createShapeSvg, morphShapeSvgPath, mountWaveSeams } from './shapes.js';
import { createCoreEngine } from './core-canvas.js';
import { createCraftLens } from './interface-lab.js';
import { createThemeEngine } from './theme-engine.js';
import { createSceneOrchestrator } from './scene.js';

const STORAGE_LANG = 'sturdyui-lang';

function normalizeLang(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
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
    const list = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    for (const loc of list) {
      const lower = String(loc || '').toLowerCase();
      if (lower.startsWith('zh')) return 'zh';
      if (lower.startsWith('en')) return 'en';
    }
  } catch { /* ignore */ }
  return 'en';
}

let currentLang = detectInitialLang();

function mountDecorations() {
  const waveSeams = mountWaveSeams();
  const heroBlob = document.getElementById('hero-blob-bg');
  if (heroBlob) heroBlob.innerHTML = createShapeSvg('ambientBlob');
  const orbShape = document.getElementById('gate-orb-shape');
  if (orbShape) orbShape.innerHTML = createShapeSvg('cookie12');
  const verBlob = document.getElementById('ver-blob');
  if (verBlob) verBlob.innerHTML = createShapeSvg('sunny10');

  // Seed initial organic SVG paths for all ambient morphing forms + Hero halo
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

function initHeroOrb() {
  const orb = document.getElementById('gate-orb');
  const statusEl = document.getElementById('gate-orb-status');
  const scoreEl = document.getElementById('gate-orb-score');
  const playIcon = document.getElementById('orb-icon-play');
  const pauseIcon = document.getElementById('orb-icon-pause');
  if (!orb) return { refreshOrb() {} };

  let running = false;

  function renderOrb() {
    orb.classList.toggle('is-running', running);
    orb.setAttribute(
      'aria-label',
      running
        ? currentLang === 'en' ? 'Pause Ratchet Guard' : '暂停棘轮守护'
        : currentLang === 'en' ? 'Start Ratchet Guard' : '启动棘轮守护'
    );
    if (playIcon) playIcon.style.display = running ? 'none' : 'block';
    if (pauseIcon) pauseIcon.style.display = running ? 'block' : 'none';
    if (statusEl) {
      statusEl.textContent = running
        ? currentLang === 'en' ? 'Ratchet Active' : '棘轮守护中'
        : currentLang === 'en' ? 'Standby Gate' : '待命校验';
    }
    if (scoreEl) {
      scoreEl.textContent = running ? 'G: 99.4 · 0 Blocker' : 'Click to Run L1–L3';
    }
  }

  orb.addEventListener('click', () => {
    running = !running;
    renderOrb();
  });

  renderOrb();
  setTimeout(() => {
    running = true;
    renderOrb();
  }, prefersReducedMotion() ? 60 : 720);

  return { refreshOrb: renderOrb };
}

function initMarqueeControls() {
  const stack = document.getElementById('marquee-stack');
  const btn = document.getElementById('marquee-pause-btn');
  if (!stack || !btn) return { refreshMarquee() {} };

  let paused = false;
  function syncBtn() {
    stack.classList.toggle('is-paused', paused);
    btn.textContent = paused
      ? currentLang === 'en' ? '▶ Resume Marquee' : '▶ 恢复滚动'
      : currentLang === 'en' ? '⏸ Pause Marquee' : '⏸ 暂停滚动';
  }

  btn.addEventListener('click', () => {
    paused = !paused;
    syncBtn();
  });
  syncBtn();
  return { refreshMarquee: syncBtn };
}

function initMicroWidgets() {
  const scoreOut = document.getElementById('deck-gate-score');
  const deckSwitches = [...document.querySelectorAll('[data-deck-gate]')];

  function recalcGateScore() {
    if (!scoreOut) return;
    const enabled = deckSwitches.filter((sw) => sw.getAttribute('aria-checked') === 'true').length;
    scoreOut.textContent = `G: ${(78 + enabled * 5.35).toFixed(1)}`;
  }

  document.querySelectorAll('.ios-switch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const next = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', next ? 'true' : 'false');
      recalcGateScore();
    });
  });

  document.querySelectorAll('.st-seg').forEach((seg) => {
    const btns = [...seg.querySelectorAll('button')];
    btns.forEach((b) =>
      b.addEventListener('click', () => btns.forEach((x) => x.classList.toggle('is-active', x === b)))
    );
  });

  // 5-State Chaos Sandbox inside Deck Card 1
  const chaosBtns = [...document.querySelectorAll('[data-chaos-state]')];
  const chaosCard = document.getElementById('chaos-mini-card');
  const chaosTitle = document.getElementById('chaos-mini-title');
  const chaosDesc = document.getElementById('chaos-mini-desc');
  const chaosBadge = document.getElementById('chaos-mini-badge');

  const CHAOS_STATES = {
    base: {
      w: '100%',
      title: 'MintLedger · 工作室月度结算',
      desc: '所有几何边界、按钮触控区与文字截断处于标准状态。',
      badge: 'BASELINE · PASS',
    },
    empty: {
      w: '100%',
      title: '暂无待签收账单',
      desc: '空态引导保持稳定高度与清晰主操作，不塌陷不偏移。',
      badge: 'EMPTY_STATE · PASS',
    },
    short2: {
      w: '100%',
      title: '账单',
      desc: '极短两字文案下保持容器重心与视觉对齐，不失衡。',
      badge: 'SHORT_2CHAR · PASS',
    },
    long3x: {
      w: '100%',
      title: '超高密度超长三倍压力测试标题——用于自动暴露溢出、重叠与截断异常',
      desc: '验证多行 line-clamp、min-w-0 约束与按钮防挤出规则在极端真实内容下依然稳定不破版。',
      badge: 'LONG_3X · 0 OVERFLOW',
    },
    narrow: {
      w: '220px',
      title: '320pt 窄屏卡片自适应校验',
      desc: '极端小屏下零横滚、零遮挡、圆角与间距保持呼吸感。',
      badge: 'NARROW_320PT · PASS',
    },
  };

  chaosBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = CHAOS_STATES[btn.dataset.chaosState] || CHAOS_STATES.base;
      chaosBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      if (chaosCard) chaosCard.style.maxWidth = st.w;
      if (chaosTitle) chaosTitle.textContent = st.title;
      if (chaosDesc) chaosDesc.textContent = st.desc;
      if (chaosBadge) chaosBadge.textContent = st.badge;
    });
  });

  // 64-bit dHash Visual Grid inside Deck Card 2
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
      activeId = btn.dataset.personaId;
      renderActive();
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length;
      activeId = tabBtns[next].dataset.personaId;
      renderActive();
      tabBtns[next].focus();
    });
  });

  renderActive();
  return { refreshPersonas: renderActive };
}

function initInstallAndReleases() {
  const tabHost = document.getElementById('install-tabs');
  const listHost = document.getElementById('install-cmd-list');
  const relHost = document.getElementById('rel-items');
  const relSearch = document.getElementById('rel-search');
  if (!tabHost || !listHost) return { refreshInstall() {} };

  let activeTab = 'quickstart';

  const COPY_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const CHECK_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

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
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(cmd);
        } catch { /* ignore */ }
        btn.classList.add('is-copied');
        btn.innerHTML = CHECK_SVG;
        setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.innerHTML = COPY_SVG;
        }, 1600);
      });
    });
  }

  function renderReleases() {
    if (!relHost) return;
    const q = (relSearch?.value || '').trim().toLowerCase();
    const matched = RELEASE_HIGHLIGHTS.filter((r) => {
      if (!q) return true;
      return `${r.ver} ${r.zh} ${r.en}`.toLowerCase().includes(q);
    });
    relHost.innerHTML =
      matched
        .map(
          (r) => `
        <div class="rel-item">
          <span class="rel-ver-tag">${r.ver}</span>
          <span>${currentLang === 'en' ? r.en : r.zh}</span>
        </div>`
        )
        .join('') ||
      `<div class="rel-item"><span>${currentLang === 'en' ? 'No matching releases.' : '无匹配发布记录。'}</span></div>`;
  }

  relSearch?.addEventListener('input', renderReleases);

  function refreshInstall() {
    tabBtns.forEach((b) => {
      const cfg = INSTALL_TABS[b.dataset.instTab];
      if (cfg) b.textContent = currentLang === 'en' ? cfg.en : cfg.zh;
    });
    renderPanel();
    renderReleases();
  }

  selectTab(activeTab);
  renderReleases();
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
      if (dict[key]) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.dataset.i18nPlaceholder;
      if (dict[key]) el.setAttribute('placeholder', dict[key]);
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

// Smooth navigation for ALL #core anchor links (Hero CTA + Footer link)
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
const orbCtrl = initHeroOrb();
const marqueeCtrl = initMarqueeControls();
initMicroWidgets();

const core = createCoreEngine();
const craftLens = createCraftLens();
const themeEngine = createThemeEngine({
  onThemeChange: () => craftLens.refreshTheme(),
});
const scene = createSceneOrchestrator({ core, craftLens, themeEngine, waveSeams });
const personaCtrl = initPersonaGuides();
const installCtrl = initInstallAndReleases();

initLocaleSwitcher([
  (l) => core.setLocale(l),
  (l) => themeEngine.setLocale(l),
  (l) => scene.setLocale(l),
  () => orbCtrl.refreshOrb(),
  () => marqueeCtrl.refreshMarquee(),
  () => personaCtrl.refreshPersonas(),
  () => installCtrl.refreshInstall(),
]);
