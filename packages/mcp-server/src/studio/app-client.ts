import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps/app-with-deps';
import type {
  ChaosScenario,
  StudioContractsPayload,
  StudioSceneSnapshot,
  StudioSession,
  StudioViolation,
} from '@sturdyui/protocol';

const ALL_SCENARIOS: readonly ChaosScenario[] = [
  'BASELINE',
  'EMPTY_STATE',
  'SHORT_2CHAR',
  'LONG_3X_STRESS',
  'NARROW_320PT',
];

const SCENARIO_LABELS: Record<ChaosScenario, string> = {
  BASELINE: 'Baseline',
  EMPTY_STATE: 'Empty',
  SHORT_2CHAR: '2-Char',
  LONG_3X_STRESS: '3× Long',
  NARROW_320PT: '320pt',
};

const SAFE_PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_EASING_RE =
  /^(?:linear|ease|ease-in|ease-out|ease-in-out|cubic-bezier\(\s*-?\d*\.?\d+\s*,\s*-?\d*\.?\d+\s*,\s*-?\d*\.?\d+\s*,\s*-?\d*\.?\d+\s*\))$/i;

function safeSeverity(severity: string): 'blocker' | 'warning' {
  return severity === 'blocker' ? 'blocker' : 'warning';
}

function extractResultText(res: unknown): string {
  if (!res || typeof res !== 'object') return '';
  const content = (res as { content?: Array<{ type?: string; text?: string }> }).content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((item) => item?.type === 'text' && typeof item.text === 'string')
    .map((item) => item.text!)
    .join(' ')
    .trim();
}

const PASSTHROUGH_SCHEMA = {
  '~standard': {
    version: 1 as const,
    vendor: 'sturdyui',
    validate: (value: unknown) => ({
      value: (value ?? {}) as { isError?: boolean },
    }),
  },
};

type StudioTabId = 'inspector' | 'ratchet' | 'contracts';

interface StudioUiState {
  session: StudioSession | null;
  contracts: StudioContractsPayload | null;
  activeTab: StudioTabId;
  studioSkin: 'linear' | 'ceramic' | 'swiss';
  activeSceneId: string;
  activeScenario: ChaosScenario;
  selectedViolationIds: Set<string>;
  focusedViolationId: string | null;
  showBoxes: boolean;
  isChecking: boolean;
  statusMessage: string;
  shotCache: Map<string, string>;
  loadingShotKey: string | null;
}

const state: StudioUiState = {
  session: null,
  contracts: null,
  activeTab: 'inspector',
  studioSkin: 'linear',
  activeSceneId: '',
  activeScenario: 'BASELINE',
  selectedViolationIds: new Set<string>(),
  focusedViolationId: null,
  showBoxes: true,
  isChecking: false,
  statusMessage: '',
  shotCache: new Map<string, string>(),
  loadingShotKey: null,
};

const app = new App({ name: 'Sturdy UI Studio', version: '0.5.0' }, {});
let hasReceivedToolResult = false;

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getEl<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function setToast(message: string): void {
  state.statusMessage = message;
  const el = getEl('studio-toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = !message;
}

function getActiveScene(): StudioSceneSnapshot | null {
  const scenes = state.session?.scenes ?? [];
  if (scenes.length === 0) return null;
  return scenes.find((s) => s.id === state.activeSceneId) ?? scenes[0] ?? null;
}

function getScenarioViolations(
  scene: StudioSceneSnapshot | null,
  scenario: ChaosScenario
): StudioViolation[] {
  if (!scene) return [];
  return scene.violations.filter((v) => v.scenario === scenario);
}

function applySession(nextSession: StudioSession): void {
  state.session = nextSession;
  if (
    !nextSession.scenes.some((s) => s.id === state.activeSceneId) &&
    nextSession.scenes.length > 0
  ) {
    state.activeSceneId = nextSession.scenes[0]!.id;
  }

  const scene = getActiveScene();
  if (scene) {
    // Auto-select first scenario with blockers if current scenario has none
    const currentHasBlockers =
      scene.scenarioSnapshots.find((s) => s.scenario === state.activeScenario)
        ?.blockerCount ?? 0;
    if (currentHasBlockers === 0) {
      const firstFailing = scene.scenarioSnapshots.find((s) => s.blockerCount > 0);
      if (firstFailing) {
        state.activeScenario = firstFailing.scenario;
      }
    }
    // Pre-select blockers for 1-click fix dispatch
    state.selectedViolationIds.clear();
    for (const v of scene.violations) {
      if (v.severity === 'blocker') {
        state.selectedViolationIds.add(v.id);
      }
    }
  }

  const targetInput = getEl<HTMLInputElement>('studio-target-input');
  if (targetInput && nextSession.target && !targetInput.value) {
    targetInput.value = nextSession.target;
  }
  const deviceSelect = getEl<HTMLSelectElement>('studio-device-select');
  if (deviceSelect && nextSession.device) {
    deviceSelect.value = nextSession.device;
  }

  renderAll();
  void ensureActiveScenarioShot();
}

async function ensureActiveScenarioShot(): Promise<void> {
  const session = state.session;
  const scene = getActiveScene();
  if (!session || !scene) return;
  const snap = scene.scenarioSnapshots.find(
    (s) => s.scenario === state.activeScenario
  );
  if (!snap?.hasScreenshot || !snap.screenshotRelPath) return;

  const cacheKey = `${session.sessionId}:${snap.screenshotRelPath}`;
  if (state.shotCache.has(cacheKey) || state.loadingShotKey === cacheKey) {
    return;
  }

  const caps = app.getHostCapabilities();
  if (!caps?.serverTools) return;

  state.loadingShotKey = cacheKey;
  renderCanvasStage();
  try {
    const res = await app.callServerTool({
      name: 'sturdyui_studio_get_scenario_shot',
      arguments: {
        workspaceDir: session.workspaceRoot,
        screenshotRelPath: snap.screenshotRelPath,
      },
    });
    if (res.isError) {
      setToast(`Screenshot load failed: ${extractResultText(res) || 'server error'}`);
      return;
    }
    const sc = res.structuredContent as
      | { dataUrl?: string; error?: string }
      | undefined;
    if (typeof sc?.dataUrl === 'string' && SAFE_PNG_DATA_URL_RE.test(sc.dataUrl)) {
      state.shotCache.set(cacheKey, sc.dataUrl);
    } else if (sc?.error) {
      setToast(`Screenshot unavailable (${sc.error}).`);
    }
  } catch (err) {
    setToast(
      `Screenshot load failed: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    if (state.loadingShotKey === cacheKey) {
      state.loadingShotKey = null;
    }
    renderCanvasStage();
  }
}

async function loadContractsFromServer(): Promise<void> {
  const caps = app.getHostCapabilities();
  if (!caps?.serverTools) return;
  try {
    const res = await app.callServerTool({
      name: 'sturdyui_studio_load_contracts',
      arguments: {
        ...(state.session?.workspaceRoot
          ? { workspaceDir: state.session.workspaceRoot }
          : {}),
      },
    });
    if (res.isError) {
      setToast(`Failed to load contracts: ${extractResultText(res) || 'server error'}`);
      return;
    }
    const sc = res.structuredContent as StudioContractsPayload | undefined;
    if (sc && typeof sc.workspaceRoot === 'string') {
      state.contracts = sc;
      renderContractsTab();
    }
  } catch (err) {
    setToast(
      `Failed to load contracts: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

async function openFileInHost(fileUri?: string, fallbackLabel?: string): Promise<void> {
  if (!fileUri) {
    if (fallbackLabel) {
      await copyText(fallbackLabel);
      setToast(`Copied source pointer: ${fallbackLabel}`);
    }
    return;
  }
  try {
    const rawResult = await app.request(
      {
        method: 'com.google.antigravity/toggle-aux-pane',
        params: { tabType: 'fileView', uri: fileUri },
      },
      PASSTHROUGH_SCHEMA
    );
    const result = rawResult as { isError?: boolean } | undefined;
    if (result?.isError) {
      await copyText(fallbackLabel ?? fileUri);
      setToast(`Host side-pane unavailable — copied ${fallbackLabel ?? fileUri}`);
    } else {
      setToast(`Opened ${fallbackLabel ?? fileUri}`);
    }
  } catch {
    await copyText(fallbackLabel ?? fileUri);
    setToast(`Copied source pointer: ${fallbackLabel ?? fileUri}`);
  }
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function buildSelectiveFixPrompt(): { prompt: string; count: number } {
  const scene = getActiveScene();
  if (!scene || !state.session) return { prompt: '', count: 0 };
  const selected = scene.violations.filter((v) =>
    state.selectedViolationIds.has(v.id)
  );
  if (selected.length === 0) return { prompt: '', count: 0 };

  const lines: string[] = [
    `Fix the following ${selected.length} Sturdy UI verification finding(s) in "${state.session.projectName}" (${scene.name}, target: ${state.session.target || 'current workspace'}), then re-run sturdyui_check until geometry score reaches 100 with 0 blockers:`,
    '',
  ];
  selected.forEach((v, idx) => {
    const loc = v.sourceLoc ?? v.selector ?? '(page root)';
    lines.push(
      `${idx + 1}. [${v.severity.toUpperCase()}] ${v.ruleId} (${v.scenario}) @ ${loc}`
    );
    lines.push(`   - Measured: ${v.measuredValue}`);
    lines.push(`   - Expected: ${v.expectedConstraint}`);
    lines.push(`   - Fix hint: ${v.suggestedFixHint}`);
  });
  return { prompt: lines.join('\n'), count: selected.length };
}

async function handleFixNow(): Promise<void> {
  const { prompt, count } = buildSelectiveFixPrompt();
  if (count === 0) {
    setToast('Select at least one finding first.');
    return;
  }
  const caps = app.getHostCapabilities();
  if (!caps?.message) {
    await copyText(prompt);
    setToast(`Copied fix prompt for ${count} finding(s).`);
    return;
  }
  try {
    const res = await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text: prompt }],
    });
    if ((res as { isError?: boolean } | undefined)?.isError) {
      await copyText(prompt);
      setToast('Host declined message dispatch — copied prompt instead.');
      return;
    }
    setToast(`Dispatched ${count} selected fix(es) to agent.`);
  } catch (err) {
    await copyText(prompt);
    setToast(
      `Message dispatch failed (${err instanceof Error ? err.message : 'host error'}) — copied prompt instead.`
    );
  }
}

async function handleAttachContext(): Promise<void> {
  const { prompt, count } = buildSelectiveFixPrompt();
  if (count === 0) {
    setToast('Select at least one finding first.');
    return;
  }
  const caps = app.getHostCapabilities();
  if (!caps?.updateModelContext) {
    await copyText(prompt);
    setToast(`Copied fix context for ${count} finding(s).`);
    return;
  }
  try {
    const res = await app.updateModelContext({
      content: [
        {
          type: 'text',
          text: prompt,
          _meta: {
            'com.google.antigravity/ui': {
              label: `Sturdy UI: ${count} selected fix${count > 1 ? 'es' : ''}`,
              description: 'Selected chaos geometry & motion violations with exact data-sturdy-loc pointers',
            },
          },
        } as unknown as { type: 'text'; text: string },
      ],
    });
    if ((res as { isError?: boolean } | undefined)?.isError) {
      await copyText(prompt);
      setToast('Host declined context attach — copied fix prompt instead.');
      return;
    }
    setToast(`Attached ${count} finding(s) to your next message.`);
  } catch (err) {
    setToast(
      `Attach failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

async function handleRunLiveCheck(): Promise<void> {
  const targetInput = getEl<HTMLInputElement>('studio-target-input');
  const deviceSelect = getEl<HTMLSelectElement>('studio-device-select');
  const target = targetInput?.value.trim() ?? '';
  if (!target) {
    setToast('Enter a dist directory, HTML file, or live http:// URL first.');
    targetInput?.focus();
    return;
  }

  const caps = app.getHostCapabilities();
  if (!caps?.serverTools) {
    setToast('Host does not expose server tool proxy in this surface.');
    return;
  }

  state.isChecking = true;
  renderHeader();
  setToast(`Running 5-state chaos & motion gate on ${target}...`);

  try {
    const res = await app.callServerTool({
      name: 'sturdyui_studio_run_check',
      arguments: {
        targetUrlOrDir: target,
        device: (deviceSelect?.value as 'mobile' | 'web' | 'both') || 'mobile',
        ...(state.session?.workspaceRoot
          ? { workspaceDir: state.session.workspaceRoot }
          : {}),
      },
    });
    if (res.isError) {
      setToast(`Check failed: ${extractResultText(res) || 'server error'}`);
      return;
    }
    const sc = res.structuredContent as StudioSession | undefined;
    if (sc && sc.schemaVersion === '1.0') {
      state.shotCache.clear();
      applySession(sc);
      setToast(
        sc.overallPassed
          ? `Gate passed: G=${sc.avgGeometryScore}/100 · 0 blockers.`
          : `Gate finished: G=${sc.avgGeometryScore}/100 · ${sc.totalBlockers} blocker(s).`
      );
    } else {
      setToast('Check finished with unexpected payload.');
    }
  } catch (err) {
    setToast(
      `Check failed: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    state.isChecking = false;
    renderHeader();
  }
}

function switchTab(nextTab: StudioTabId, moveFocus = false): void {
  state.activeTab = nextTab;
  const tabs: StudioTabId[] = ['inspector', 'ratchet', 'contracts'];
  for (const id of tabs) {
    const btn = getEl<HTMLButtonElement>(`tab-${id}`);
    const panel = getEl<HTMLElement>(`panel-${id}`);
    const selected = id === nextTab;
    if (btn) {
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      if (selected && moveFocus) btn.focus();
    }
    if (panel) {
      panel.hidden = !selected;
    }
  }

  if (nextTab === 'contracts' && !state.contracts) {
    void loadContractsFromServer();
  }
  if (nextTab === 'ratchet') {
    renderRatchetTab();
  }
}

function renderHeader(): void {
  const session = state.session;
  const nameEl = getEl('studio-project-name');
  const scorePill = getEl('studio-score-pill');
  const metaEl = getEl('studio-header-meta');
  const runBtn = getEl<HTMLButtonElement>('studio-run-btn');

  if (nameEl) {
    nameEl.textContent = session?.projectName ?? 'Sturdy UI Studio';
  }
  if (scorePill) {
    if (!session || session.scenes.length === 0) {
      scorePill.textContent = 'READY';
      scorePill.className = 'score-pill is-idle';
    } else {
      scorePill.textContent = `${session.overallPassed ? 'PASS' : 'FAIL'} · G=${session.avgGeometryScore}`;
      scorePill.className = `score-pill ${session.overallPassed ? 'is-pass' : 'is-fail'}`;
    }
  }
  if (metaEl) {
    if (!session || session.scenes.length === 0) {
      metaEl.textContent =
        'Run sturdyui_check or enter a local dist/ folder or URL below to inspect 5-state chaos geometry.';
    } else {
      metaEl.textContent = `${session.scenes.length} scene(s) · ${session.totalBlockers} blocker(s) · ${session.totalWarnings} warning(s) · ${session.target}`;
    }
  }
  if (runBtn) {
    runBtn.disabled = state.isChecking;
    runBtn.textContent = state.isChecking ? 'Checking…' : 'Run Check';
  }
}

function renderSceneAndChaosBars(): void {
  const sceneBar = getEl('studio-scene-bar');
  const chaosBar = getEl('studio-chaos-bar');
  const session = state.session;
  const scene = getActiveScene();

  if (sceneBar) {
    if (!session || session.scenes.length <= 1) {
      sceneBar.hidden = true;
      sceneBar.innerHTML = '';
    } else {
      sceneBar.hidden = false;
      sceneBar.innerHTML = session.scenes
        .map((s) => {
          const active = s.id === scene?.id;
          const score = Number.isFinite(Number(s.geometryScore))
            ? Number(s.geometryScore)
            : 0;
          return `<button type="button" class="pill-btn ${active ? 'is-active' : ''}" data-scene-id="${esc(s.id)}">
            <span>${esc(s.name)}</span>
            <span class="mini-badge ${s.overallPassed ? 'ok' : 'err'}">G=${score}</span>
          </button>`;
        })
        .join('');
    }
  }

  if (chaosBar) {
    if (!scene) {
      chaosBar.innerHTML = '';
      return;
    }
    chaosBar.innerHTML = ALL_SCENARIOS.map((sc) => {
      const snap = scene.scenarioSnapshots.find((item) => item.scenario === sc);
      const blockers = Number.isFinite(Number(snap?.blockerCount))
        ? Number(snap?.blockerCount)
        : 0;
      const warnings = Number.isFinite(Number(snap?.warningCount))
        ? Number(snap?.warningCount)
        : 0;
      const active = state.activeScenario === sc;
      const badge =
        blockers > 0
          ? `<span class="mini-badge err">${blockers}</span>`
          : warnings > 0
            ? `<span class="mini-badge warn">${warnings}</span>`
            : `<span class="mini-badge ok">✓</span>`;
      return `<button type="button" class="chaos-btn ${active ? 'is-active' : ''}" data-scenario="${sc}" aria-pressed="${active ? 'true' : 'false'}">
        <span>${SCENARIO_LABELS[sc]}</span>${badge}
      </button>`;
    }).join('');
  }
}

function renderCanvasStage(): void {
  const stage = getEl('studio-canvas-stage');
  const vpTag = getEl('studio-vp-tag');
  const boxToggle = getEl<HTMLButtonElement>('studio-toggle-boxes');
  const session = state.session;
  const scene = getActiveScene();

  if (boxToggle) {
    boxToggle.setAttribute('aria-pressed', state.showBoxes ? 'true' : 'false');
    boxToggle.textContent = state.showBoxes ? 'Boxes: On' : 'Boxes: Off';
  }

  if (!stage) return;
  if (!session || !scene) {
    if (vpTag) vpTag.textContent = 'No active capture';
    stage.innerHTML = `<div class="empty-stage">
      <strong>No verification session captured yet</strong>
      <p>Enter a built <code>./dist</code> folder or live <code>http://localhost</code> URL in the bar above and click <b>Run Check</b>, or call <code>sturdyui_check</code> from your agent.</p>
    </div>`;
    return;
  }

  const snap = scene.scenarioSnapshots.find(
    (s) => s.scenario === state.activeScenario
  );
  const vp = snap?.viewportPt ?? scene.viewportPt;
  if (vpTag) {
    vpTag.textContent = `${SCENARIO_LABELS[state.activeScenario]} · ${Math.round(vp.width)}×${Math.round(vp.height)}pt`;
  }

  const cacheKey = snap?.screenshotRelPath
    ? `${session.sessionId}:${snap.screenshotRelPath}`
    : '';
  const dataUrl = cacheKey ? state.shotCache.get(cacheKey) : undefined;
  const violations = getScenarioViolations(scene, state.activeScenario);

  if (state.loadingShotKey === cacheKey && cacheKey) {
    stage.innerHTML = `<div class="empty-stage"><p>Loading ${esc(SCENARIO_LABELS[state.activeScenario])} capture…</p></div>`;
    return;
  }

  const boxLayerHtml = state.showBoxes
    ? violations
        .map((v, idx) => ({ v, num: idx + 1 }))
        .filter(({ v }) => v.boxPt && v.boxPt.width > 0 && v.boxPt.height > 0)
        // Paint larger container boxes first so smaller nested element boxes stay clickable on top
        .sort(
          (a, b) =>
            b.v.boxPt!.width * b.v.boxPt!.height -
            a.v.boxPt!.width * a.v.boxPt!.height
        )
        .map(({ v, num }) => {
          const b = v.boxPt!;
          if (vp.width <= 0 || vp.height <= 0) return '';
          const x1 = Math.max(0, b.x);
          const y1 = Math.max(0, b.y);
          const x2 = Math.min(vp.width, b.x + b.width);
          const y2 = Math.min(vp.height, b.y + b.height);
          if (x2 <= x1 || y2 <= y1) return '';
          const leftPct = (x1 / vp.width) * 100;
          const topPct = (y1 / vp.height) * 100;
          const widthPct = Math.max(
            2,
            Math.min(100 - leftPct, ((x2 - x1) / vp.width) * 100)
          );
          const heightPct = Math.max(
            2,
            Math.min(100 - topPct, ((y2 - y1) / vp.height) * 100)
          );
          const sev = safeSeverity(v.severity);
          const focused = state.focusedViolationId === v.id;
          return `<button type="button" class="bbox-marker is-${sev} ${focused ? 'is-focused' : ''}" data-focus-v="${esc(v.id)}" style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;height:${heightPct.toFixed(2)}%;" title="${esc(v.ruleId)}: ${esc(v.measuredValue)}" aria-label="Finding #${num}: ${esc(v.ruleId)} (${sev})">
            <span class="bbox-tag">#${num}</span>
          </button>`;
        })
        .join('')
    : '';

  if (dataUrl && SAFE_PNG_DATA_URL_RE.test(dataUrl)) {
    stage.innerHTML = `<div class="shot-frame">
      <img src="${esc(dataUrl)}" alt="${esc(scene.name)} ${esc(state.activeScenario)} screenshot" />
      <div class="bbox-layer">${boxLayerHtml}</div>
    </div>`;
  } else {
    stage.innerHTML = `<div class="empty-stage">
      <strong>${esc(SCENARIO_LABELS[state.activeScenario])} (${Math.round(vp.width)}×${Math.round(vp.height)}pt)</strong>
      <p>${violations.length === 0 ? '0 violations in this chaos state.' : `${violations.length} finding(s) recorded below. Re-run check from Studio to capture interactive 5-state screenshots.`}</p>
    </div>`;
  }
}

function renderViolationList(): void {
  const listEl = getEl('studio-violation-list');
  const countEl = getEl('studio-violation-count');
  const fixBtn = getEl<HTMLButtonElement>('studio-fix-now');
  const attachBtn = getEl<HTMLButtonElement>('studio-attach-ctx');
  const copyBtn = getEl<HTMLButtonElement>('studio-copy-fix');
  const scene = getActiveScene();

  const caps = app.getHostCapabilities();
  if (fixBtn) fixBtn.hidden = !caps?.message;
  if (attachBtn) attachBtn.hidden = !caps?.updateModelContext;

  const selectedCount = scene
    ? scene.violations.filter((v) => state.selectedViolationIds.has(v.id)).length
    : 0;
  if (fixBtn) {
    fixBtn.disabled = selectedCount === 0;
    fixBtn.textContent = `Fix Selected (${selectedCount})`;
  }
  if (attachBtn) {
    attachBtn.disabled = selectedCount === 0;
    attachBtn.textContent = `Attach Context (${selectedCount})`;
  }
  if (copyBtn) {
    copyBtn.disabled = selectedCount === 0;
  }

  if (!listEl || !countEl) return;
  if (!scene) {
    countEl.textContent = '0 findings';
    listEl.innerHTML = '';
    return;
  }

  const activeViolations = getScenarioViolations(scene, state.activeScenario);
  countEl.textContent = `${activeViolations.length} finding(s) in ${SCENARIO_LABELS[state.activeScenario]} · ${scene.violations.length} total`;

  if (activeViolations.length === 0) {
    listEl.innerHTML = `<div class="clean-banner">✓ All geometry &amp; hygiene invariants passed in <strong>${esc(SCENARIO_LABELS[state.activeScenario])}</strong>.</div>`;
    return;
  }

  listEl.innerHTML = activeViolations
    .map((v, idx) => {
      const checked = state.selectedViolationIds.has(v.id);
      const focused = state.focusedViolationId === v.id;
      const sev = safeSeverity(v.severity);
      const locLabel = v.sourceLoc ?? v.selector ?? '(page)';
      return `<article class="v-card is-${sev} ${focused ? 'is-focused' : ''}" data-card-v="${esc(v.id)}">
        <div class="v-head">
          <label class="v-check">
            <input type="checkbox" data-toggle-v="${esc(v.id)}" ${checked ? 'checked' : ''} />
            <span class="sev-pill is-${sev}">#${idx + 1} ${sev.toUpperCase()}</span>
            <code class="v-rule">${esc(v.ruleId)}</code>
          </label>
          <button type="button" class="loc-btn" data-jump-uri="${esc(v.resolvedFileUri ?? '')}" data-jump-label="${esc(locLabel)}" title="Jump to source or copy pointer">
            ${esc(locLabel)} ↗
          </button>
        </div>
        <div class="v-body">
          <div><span class="v-k">Measured:</span> ${esc(v.measuredValue)}</div>
          <div><span class="v-k">Fix:</span> ${esc(v.suggestedFixHint)}</div>
        </div>
      </article>`;
    })
    .join('');
}

function renderRatchetTab(): void {
  const chartEl = getEl('studio-ratchet-chart');
  const tableEl = getEl('studio-ratchet-table');
  if (!chartEl || !tableEl) return;

  const history = state.session?.history ?? [];
  const activeScene = getActiveScene();
  const points =
    history.length > 0
      ? history.map((h, i) => ({
          label: `R${i + 1}`,
          score: h.avgGeometryScore,
          blockers: h.totalBlockers,
          warnings: h.totalWarnings,
          motion: h.motionScore,
          action: h.actionTaken,
          time: h.timestampIso.slice(11, 19),
        }))
      : (activeScene?.ratchetHistory ?? []).map((r) => ({
          label: `R${r.round}`,
          score: r.geometryScore,
          blockers: r.blockerCount,
          warnings: r.warningCount,
          motion: activeScene?.motionScore ?? 100,
          action: r.actionTaken,
          time: 'current',
        }));

  if (points.length === 0) {
    chartEl.innerHTML = `<div class="empty-stage"><p>Run a verification check to start tracking Ratchet geometry convergence.</p></div>`;
    tableEl.innerHTML = '';
    return;
  }

  const W = 540;
  const H = 190;
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const innerInsetX = 18;
  const usableW = Math.max(1, plotW - innerInsetX * 2);

  const toX = (idx: number) =>
    points.length === 1
      ? padL + plotW / 2
      : padL + innerInsetX + (idx / (points.length - 1)) * usableW;
  const toY = (score: number) =>
    padT + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;

  const polyPts = points
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.score).toFixed(1)}`)
    .join(' ');
  const areaPts = `${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${polyPts} ${toX(points.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
  const gateY = toY(95).toFixed(1);

  const dots = points
    .map((p, i) => {
      const cx = toX(i).toFixed(1);
      const cy = toY(p.score).toFixed(1);
      const score = Number.isFinite(Number(p.score)) ? Number(p.score) : 0;
      const fill =
        p.action === 'rolled-back'
          ? '#f59e0b'
          : Number(p.blockers) > 0
            ? '#ef4444'
            : '#0f9d6e';
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="5.5" fill="${fill}" stroke="var(--bg)" stroke-width="2" />
        <text x="${cx}" y="${(Number(cy) - 10).toFixed(1)}" text-anchor="middle" class="svg-val">${score}</text>
        <text x="${cx}" y="${(H - 8).toFixed(1)}" text-anchor="middle" class="svg-axis">${esc(p.label)}</text>
      </g>`;
    })
    .join('');

  const polyMarkup =
    points.length >= 2
      ? `<polygon points="${areaPts}" fill="rgba(15, 157, 110, 0.14)" />
    <polyline points="${polyPts}" fill="none" stroke="#0f9d6e" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />`
      : '';

  chartEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="trend-svg" role="img" aria-label="Ratchet geometry convergence trend">
    <line x1="${padL}" y1="${gateY}" x2="${W - padR}" y2="${gateY}" stroke="#0f9d6e" stroke-dasharray="4 4" stroke-opacity="0.7" />
    <text x="${padL + 6}" y="${(Number(gateY) + 12).toFixed(1)}" text-anchor="start" class="svg-gate">G ≥ 95 Gate</text>
    <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" class="svg-axis">100</text>
    <text x="${padL - 6}" y="${(padT + plotH / 2 + 3).toFixed(1)}" text-anchor="end" class="svg-axis">50</text>
    <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" class="svg-axis">0</text>
    ${polyMarkup}
    ${dots}
  </svg>`;

  tableEl.innerHTML = `<div class="table-wrap"><table class="audit-table">
    <thead><tr><th>Run</th><th>Score</th><th>Blk</th><th>Warn</th><th>Motion</th><th>Action</th></tr></thead>
    <tbody>
      ${points
        .slice()
        .reverse()
        .map((p) => {
          const safeAction = /^[a-z0-9-]+$/.test(p.action) ? p.action : 'unknown';
          const score = Number.isFinite(Number(p.score)) ? Number(p.score) : 0;
          const blockers = Number.isFinite(Number(p.blockers)) ? Number(p.blockers) : 0;
          const warnings = Number.isFinite(Number(p.warnings)) ? Number(p.warnings) : 0;
          const motion = Number.isFinite(Number(p.motion)) ? Number(p.motion) : 0;
          return `<tr>
        <td><code>${esc(p.label)}</code> <span class="muted">${esc(p.time)}</span></td>
        <td><strong>${score}</strong></td>
        <td>${blockers}</td>
        <td>${warnings}</td>
        <td>${motion}</td>
        <td><span class="action-tag is-${safeAction}">${esc(p.action)}</span></td>
      </tr>`;
        })
        .join('')}
    </tbody>
  </table></div>`;
}

function renderContractsTab(): void {
  const host = getEl('studio-contracts-body');
  if (!host) return;
  const c = state.contracts;
  if (!c) {
    host.innerHTML = `<div class="empty-stage"><p>Loading workspace <code>DESIGN.md</code> &amp; <code>MOTION.md</code> contracts…</p></div>`;
    return;
  }

  const designHtml = c.design
    ? `<section class="lab-card">
        <div class="lab-head">
          <div>
            <h3>DESIGN.md · ${esc(c.design.projectName)}</h3>
            <p class="muted">${esc(c.design.genre)} · ${esc(c.design.authorityRule)} · ${Number(c.design.spacingGridUnitPt) || 8}pt grid</p>
          </div>
          ${c.designMdUri ? `<button type="button" class="pill-btn" data-jump-uri="${esc(c.designMdUri)}" data-jump-label="DESIGN.md">Open DESIGN.md ↗</button>` : ''}
        </div>
        <div class="swatch-grid">
          ${c.design.colorTokens
            .slice(0, 12)
            .map((tok) => {
              const safeHex = SAFE_HEX_RE.test(tok.hex) ? tok.hex : 'transparent';
              return `<button type="button" class="swatch-card" data-copy-hex="${esc(tok.hex)}" title="Copy ${esc(tok.hex)}">
                <span class="swatch-chip" style="background:${safeHex};"></span>
                <span class="swatch-meta"><strong>${esc(tok.name)}</strong><code>${esc(tok.hex)}</code></span>
              </button>`;
            })
            .join('')}
        </div>
        ${
          c.design.typography.length > 0
            ? `<div class="type-list">${c.design.typography
                .slice(0, 6)
                .map(
                  (t) => `<div class="type-row">
                    <span>${esc(t.role)}</span>
                    <code>${Number(t.sizePt) || 0}pt / w${Number(t.weight) || 400} / lh ${Number(t.lineHeight) || 1.4}</code>
                  </div>`
                )
                .join('')}</div>`
            : ''
        }
      </section>`
    : `<section class="lab-card"><p class="muted">No <code>DESIGN.md</code> found in <code>${esc(c.workspaceRoot)}</code>. Call <code>sturdyui_export_design_contracts</code> to lock your visual tokens.</p></section>`;

  const motionHtml = c.motion
    ? `<section class="lab-card">
        <div class="lab-head">
          <div>
            <h3>MOTION.md · ${esc(c.motion.id)}</h3>
            <p class="muted">Reduced motion: core=${esc(c.motion.reducedMotion.core)} · decorative=${esc(c.motion.reducedMotion.decorative)} · max=${Number(c.motion.tempoMs.max) || 0}ms</p>
          </div>
          ${c.motionMdUri ? `<button type="button" class="pill-btn" data-jump-uri="${esc(c.motionMdUri)}" data-jump-label="MOTION.md">Open MOTION.md ↗</button>` : ''}
        </div>
        <div class="tempo-bars">
          ${(
            [
              ['press', Number(c.motion.tempoMs.press) || 0],
              ['micro', Number(c.motion.tempoMs.micro) || 0],
              ['enter', Number(c.motion.tempoMs.enter) || 0],
              ['panel', Number(c.motion.tempoMs.panel) || 0],
              ['exit', Number(c.motion.tempoMs.exit) || 0],
            ] as const
          )
            .map(([k, ms]) => {
              const maxMs = Math.max(1, Number(c.motion!.tempoMs.max) || 1);
              const pct = Math.max(0, Math.min(100, Math.round((ms / maxMs) * 100)));
              return `<div class="tempo-row">
                <span class="tempo-k">${k}</span>
                <span class="tempo-track"><span class="tempo-fill" style="width:${pct}%;"></span></span>
                <code class="tempo-ms">${ms}ms</code>
              </div>`;
            })
            .join('')}
        </div>
        <div class="curve-preview">
          <div class="curve-head">
            <span>Enter curve: <code>${esc(c.motion.easing.enter)}</code></span>
            <button type="button" class="pill-btn" id="studio-replay-curve">Replay Curve</button>
          </div>
          <div class="curve-rail">
            <span id="studio-curve-dot" class="curve-dot" data-easing="${esc(c.motion.easing.enter)}" data-ms="${Number(c.motion.tempoMs.enter) || 280}"></span>
          </div>
        </div>
      </section>`
    : `<section class="lab-card"><p class="muted">No <code>MOTION.md</code> found in <code>${esc(c.workspaceRoot)}</code>.</p></section>`;

  const skinSwitcherHtml = `<section class="lab-card">
    <div class="lab-head">
      <div>
        <h3>Studio Surface · Customizable Aesthetics</h3>
        <p class="muted">Switch Studio's own surface grammar live to preview Linear, Ceramic, or Swiss Sharp craft.</p>
      </div>
      <div class="skin-bar" role="group" aria-label="Studio surface preset">
        ${(['linear', 'ceramic', 'swiss'] as const)
          .map(
            (skin) =>
              `<button type="button" class="pill-btn ${state.studioSkin === skin ? 'is-active' : ''}" data-studio-skin-pick="${skin}" aria-pressed="${state.studioSkin === skin ? 'true' : 'false'}">${skin[0]!.toUpperCase()}${skin.slice(1)}</button>`
          )
          .join('')}
      </div>
    </div>
  </section>`;

  const ap = c.design?.aestheticProfile;
  const aestheticHtml = ap
    ? `<section class="lab-card">
        <div class="lab-head">
          <div>
            <h3>Aesthetic Profile · ${esc(String(ap.presetId ?? 'custom'))}</h3>
            <p class="muted">Gate L1.6 contract-driven 6-axis aesthetic targets (overrides &amp; custom packs supported).</p>
          </div>
        </div>
        <div class="axis-grid">
          <div class="axis-cell"><span class="axis-k">Density</span><span class="axis-v">${esc(String(ap.density ?? ''))}</span></div>
          <div class="axis-cell"><span class="axis-k">Surface Craft</span><span class="axis-v">${esc(String(ap.surfaceCraft ?? ''))}</span></div>
          <div class="axis-cell"><span class="axis-k">Color Strategy</span><span class="axis-v">${esc(String(ap.colorStrategy ?? ''))}</span></div>
          <div class="axis-cell"><span class="axis-k">Geometry</span><span class="axis-v">${esc(String(ap.geometryGrammar ?? ''))} (&le;${Number(ap.maxRadiusPt) || 0}pt)</span></div>
          <div class="axis-cell"><span class="axis-k">Accent Budget</span><span class="axis-v">&le; ${Number(ap.maxAccentAreaPct) || 0}% · Nest &le; ${Number(ap.maxCardNestingDepth) || 0}</span></div>
          <div class="axis-cell"><span class="axis-k">Type Tension</span><span class="axis-v">&ge; ${Number(ap.minDisplayToBodyRatio) || 1.5}x · ${ap.requireTabularNums ? 'tabular' : 'proportional'}</span></div>
        </div>
      </section>`
    : '';

  host.innerHTML = skinSwitcherHtml + aestheticHtml + designHtml + motionHtml;
}

function renderAll(): void {
  renderHeader();
  renderSceneAndChaosBars();
  renderCanvasStage();
  renderViolationList();
  renderRatchetTab();
  if (state.contracts) renderContractsTab();
}

function bindEvents(): void {
  // Accessible tablist navigation (roving tabindex + Arrow/Home/End keys)
  const tablist = getEl('studio-tablist');
  const tabOrder: StudioTabId[] = ['inspector', 'ratchet', 'contracts'];
  tablist?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (!btn) return;
    switchTab(btn.dataset.tab as StudioTabId);
  });
  tablist?.addEventListener('keydown', (e) => {
    const idx = tabOrder.indexOf(state.activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      switchTab(tabOrder[(idx + 1) % tabOrder.length]!, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      switchTab(tabOrder[(idx - 1 + tabOrder.length) % tabOrder.length]!, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      switchTab(tabOrder[0]!, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      switchTab(tabOrder[tabOrder.length - 1]!, true);
    }
  });

  // Live check form
  getEl('studio-run-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    void handleRunLiveCheck();
  });

  // Scene switcher & Chaos switcher
  getEl('studio-scene-bar')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-scene-id]');
    if (!btn?.dataset.sceneId) return;
    state.activeSceneId = btn.dataset.sceneId;
    state.focusedViolationId = null;
    renderAll();
    void ensureActiveScenarioShot();
  });

  getEl('studio-chaos-bar')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-scenario]');
    if (!btn?.dataset.scenario) return;
    state.activeScenario = btn.dataset.scenario as ChaosScenario;
    state.focusedViolationId = null;
    renderSceneAndChaosBars();
    renderCanvasStage();
    renderViolationList();
    void ensureActiveScenarioShot();
  });

  // Overlay box toggle
  getEl('studio-toggle-boxes')?.addEventListener('click', () => {
    state.showBoxes = !state.showBoxes;
    renderCanvasStage();
  });

  // Click bounding box on screenshot -> focus matching diagnostic card
  getEl('studio-canvas-stage')?.addEventListener('click', (e) => {
    const marker = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-focus-v]');
    if (!marker?.dataset.focusV) return;
    state.focusedViolationId = marker.dataset.focusV;
    renderCanvasStage();
    renderViolationList();
    const card = document.querySelector<HTMLElement>(
      `[data-card-v="${CSS.escape(marker.dataset.focusV)}"]`
    );
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  });

  // Diagnostic list checkboxes, card focus, and source jump
  getEl('studio-violation-list')?.addEventListener('change', (e) => {
    const cb = (e.target as HTMLElement).closest<HTMLInputElement>('[data-toggle-v]');
    if (!cb?.dataset.toggleV) return;
    if (cb.checked) state.selectedViolationIds.add(cb.dataset.toggleV);
    else state.selectedViolationIds.delete(cb.dataset.toggleV);
    renderViolationList();
  });

  document.body.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;

    const jumpBtn = target.closest<HTMLButtonElement>('[data-jump-uri]');
    if (jumpBtn) {
      void openFileInHost(jumpBtn.dataset.jumpUri, jumpBtn.dataset.jumpLabel);
      return;
    }

    const skinBtn = target.closest<HTMLButtonElement>('[data-studio-skin-pick]');
    if (skinBtn?.dataset.studioSkinPick) {
      const nextSkin = skinBtn.dataset.studioSkinPick;
      if (nextSkin === 'linear' || nextSkin === 'ceramic' || nextSkin === 'swiss') {
        state.studioSkin = nextSkin;
        document.documentElement.setAttribute('data-studio-skin', nextSkin);
        renderContractsTab();
        setToast(`Studio surface switched to ${nextSkin}.`);
      }
      return;
    }

    const swatchBtn = target.closest<HTMLButtonElement>('[data-copy-hex]');
    if (swatchBtn?.dataset.copyHex) {
      void copyText(swatchBtn.dataset.copyHex).then(() =>
        setToast(`Copied color ${swatchBtn.dataset.copyHex}`)
      );
      return;
    }

    if (target.closest('#studio-replay-curve')) {
      const dot = getEl('studio-curve-dot');
      if (!dot) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const rawEasing = (dot.dataset.easing ?? '').trim();
      const easing = SAFE_EASING_RE.test(rawEasing)
        ? rawEasing
        : 'cubic-bezier(0.22, 1, 0.36, 1)';
      const ms = reduced ? 1 : Number(dot.dataset.ms) || 280;
      const travelPx = Math.max(40, (dot.parentElement?.clientWidth ?? 240) - 24);
      dot.style.transition = 'none';
      dot.style.transform = 'translateX(0)';
      void dot.offsetWidth;
      dot.style.transition = `transform ${ms}ms ${easing}`;
      dot.style.transform = `translateX(${travelPx}px)`;
      return;
    }

    const card = target.closest<HTMLElement>('[data-card-v]');
    if (card?.dataset.cardV && !target.closest('input, button, label')) {
      state.focusedViolationId = card.dataset.cardV;
      renderCanvasStage();
      renderViolationList();
    }
  });

  // Selective fix dispatch controls
  getEl('studio-select-blockers')?.addEventListener('click', () => {
    const scene = getActiveScene();
    if (!scene) return;
    state.selectedViolationIds.clear();
    for (const v of scene.violations) {
      if (v.severity === 'blocker') state.selectedViolationIds.add(v.id);
    }
    renderViolationList();
  });

  getEl('studio-clear-selection')?.addEventListener('click', () => {
    state.selectedViolationIds.clear();
    renderViolationList();
  });

  getEl('studio-fix-now')?.addEventListener('click', () => void handleFixNow());
  getEl('studio-attach-ctx')?.addEventListener(
    'click',
    () => void handleAttachContext()
  );
  getEl('studio-copy-fix')?.addEventListener('click', async () => {
    const { prompt, count } = buildSelectiveFixPrompt();
    if (count === 0) return;
    await copyText(prompt);
    setToast(`Copied fix prompt for ${count} finding(s).`);
  });

  getEl('studio-refresh-contracts')?.addEventListener(
    'click',
    () => void loadContractsFromServer()
  );
}

function applyHostContext(ctx: ReturnType<App['getHostContext']>): void {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

async function bootstrap(): Promise<void> {
  bindEvents();

  // Register ALL SEP-1865 lifecycle handlers BEFORE connecting
  app.ontoolinput = ({ arguments: args }) => {
    const target = typeof args?.targetUrlOrDir === 'string' ? args.targetUrlOrDir : '';
    if (target) {
      setToast(`Verifying ${target}…`);
    }
  };

  app.ontoolresult = (result) => {
    hasReceivedToolResult = true;
    const sc = result.structuredContent as StudioSession | undefined;
    if (sc && sc.schemaVersion === '1.0') {
      state.shotCache.clear();
      applySession(sc);
      setToast('');
    }
  };

  app.ontoolcancelled = () => {
    state.isChecking = false;
    renderHeader();
    setToast('Verification cancelled.');
  };

  app.onhostcontextchanged = (ctx) => {
    applyHostContext(ctx);
  };

  try {
    await app.connect();
    applyHostContext(app.getHostContext());

    // Fetch latest workspace state on standalone/entrypoint launch if no tool result arrived yet
    if (!hasReceivedToolResult && !state.session && app.getHostCapabilities()?.serverTools) {
      const res = await app.callServerTool({
        name: 'sturdyui_studio_get_state',
        arguments: {},
      });
      const sc = res.structuredContent as StudioSession | undefined;
      if (!hasReceivedToolResult && !state.session && !res.isError && sc && sc.schemaVersion === '1.0') {
        applySession(sc);
      }
    }
  } catch (err) {
    setToast(
      `Standalone preview mode (${err instanceof Error ? err.message : 'no MCP host'})`
    );
  }

  renderAll();
}

void bootstrap();
