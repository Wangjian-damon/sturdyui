#!/usr/bin/env node
/**
 * Bundles `src/studio/app-client.ts` (with `@modelcontextprotocol/ext-apps/app-with-deps`)
 * into a single zero-CDN, SEP-1865-compliant HTML document at `dist/studio-app.html`.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(__dirname, '..');
const DIST_DIR = join(PKG_ROOT, 'dist');
const TMP_BUNDLE_DIR = join(DIST_DIR, '.studio-client-tmp');
const ENTRY_TS = join(PKG_ROOT, 'src', 'studio', 'app-client.ts');
const OUT_HTML = join(DIST_DIR, 'studio-app.html');

const STUDIO_CSS = `
:root {
  color-scheme: light dark;
  --bg: var(--color-background-primary, light-dark(#f8f8fa, #09090b));
  --surface: var(--color-background-secondary, light-dark(#ffffff, #111113));
  --surface-2: var(--color-background-tertiary, light-dark(#f2f2f5, #18181b));
  --ink: var(--color-text-primary, light-dark(#09090b, #fafafa));
  --ink-2: var(--color-text-secondary, light-dark(#52525b, #a1a1aa));
  --ink-3: var(--color-text-tertiary, light-dark(#52525b, #a1a1aa));
  --line: var(--color-border-primary, light-dark(rgba(9, 9, 11, 0.09), rgba(255, 255, 255, 0.09)));
  --line-strong: light-dark(rgba(9, 9, 11, 0.16), rgba(255, 255, 255, 0.16));
  --cta-bg: light-dark(#18181b, #fafafa);
  --cta-ink: light-dark(#fafafa, #09090b);
  --accent: light-dark(#047857, #34d399);
  --accent-soft: light-dark(rgba(4, 120, 87, 0.10), rgba(52, 211, 153, 0.13));
  --danger: var(--color-text-danger, light-dark(#b91c1c, #f87171));
  --danger-soft: light-dark(rgba(185, 28, 28, 0.09), rgba(248, 113, 113, 0.14));
  --warn: var(--color-text-warning, light-dark(#92400e, #fbbf24));
  --warn-soft: light-dark(rgba(146, 64, 14, 0.10), rgba(251, 191, 36, 0.14));
  --radius-card: 10px;
  --radius-ctrl: 7px;
  --card-shadow: 0 1px 2px light-dark(rgba(9, 9, 11, 0.04), rgba(0, 0, 0, 0.28)), inset 0 1px 0 light-dark(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.05));
  --font-ui: var(--font-sans, "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif);
  --font-mono: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}

[data-studio-skin="ceramic"] {
  --bg: light-dark(#f5f4f0, #121210);
  --surface: light-dark(#ffffff, #1b1b18);
  --surface-2: light-dark(#efede7, #252520);
  --radius-card: 16px;
  --radius-ctrl: 999px;
  --card-shadow: 0 1px 2px light-dark(rgba(24, 24, 27, 0.05), rgba(0, 0, 0, 0.28)), 0 8px 20px light-dark(rgba(24, 24, 27, 0.06), rgba(0, 0, 0, 0.28));
}

[data-studio-skin="swiss"] {
  --bg: light-dark(#faf9f6, #0a0a0a);
  --surface: light-dark(#ffffff, #111111);
  --surface-2: light-dark(#f1efe9, #191919);
  --line: light-dark(rgba(10, 10, 10, 0.22), rgba(255, 255, 255, 0.20));
  --radius-card: 2px;
  --radius-ctrl: 2px;
  --card-shadow: none;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 13px;
  line-height: 1.48;
  -webkit-font-smoothing: antialiased;
}
button, input, select { font: inherit; color: inherit; }
button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
code { font-family: var(--font-mono); font-size: 0.92em; }

.studio-shell {
  display: flex;
  flex-direction: column;
}

.studio-header {
  padding: 12px 14px 10px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.brand-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--ink);
  flex-shrink: 0;
}

.brand-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.025em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.score-pill {
  padding: 2px 9px;
  border-radius: var(--radius-ctrl);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid transparent;
  flex-shrink: 0;
}
.score-pill.is-pass { background: var(--accent-soft); color: var(--accent); border-color: rgba(16, 185, 129, 0.22); }
.score-pill.is-fail { background: var(--danger-soft); color: var(--danger); border-color: rgba(239, 68, 68, 0.24); }
.score-pill.is-idle { background: var(--surface-2); color: var(--ink-2); border-color: var(--line); }

.header-meta {
  font-size: 11.5px;
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-form {
  display: flex;
  gap: 6px;
  align-items: center;
}

.run-input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--line);
  background: var(--bg);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.run-select {
  height: 30px;
  padding: 0 8px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 11.5px;
}

.btn-primary, .btn-ghost, .pill-btn, .chaos-btn {
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--line);
  cursor: pointer;
  transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease, background-color 140ms ease, border-color 140ms ease;
}
.btn-primary:active, .btn-ghost:active { transform: scale(0.97); }
.btn-primary:disabled, .btn-ghost:disabled { opacity: 0.42; cursor: not-allowed; }

.btn-primary {
  height: 30px;
  padding: 0 12px;
  background: var(--cta-bg);
  border-color: var(--cta-bg);
  color: var(--cta-ink);
  font-weight: 650;
  font-size: 12px;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.btn-ghost {
  height: 30px;
  padding: 0 10px;
  background: var(--surface);
  color: var(--ink);
  font-weight: 550;
  font-size: 12px;
  white-space: nowrap;
}

.tablist {
  display: flex;
  gap: 4px;
  padding: 0 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
}

[role="tab"] {
  position: relative;
  flex: none;
  padding: 9px 10px;
  background: transparent;
  border: none;
  color: var(--ink-2);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

[role="tab"][aria-selected="true"] {
  color: var(--ink);
}

[role="tab"][aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: auto 4px 0;
  border-block-end: 2px solid var(--ink);
}

.studio-toast {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--surface-2);
  border: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 11.5px;
}

.studio-main {
  flex: 1;
  padding: 12px 14px 16px;
}

.panel-inner {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pill-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pill-btn, .chaos-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  background: var(--surface);
  color: var(--ink-2);
  font-size: 11.5px;
  font-weight: 650;
  white-space: nowrap;
  flex-shrink: 0;
}

.pill-btn.is-active, .chaos-btn.is-active {
  border-color: var(--line-strong);
  background: var(--surface-2);
  color: var(--ink);
  box-shadow: var(--card-shadow);
}

.mini-badge {
  padding: 1px 6px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  font-weight: 700;
}
.mini-badge.ok { background: var(--accent-soft); color: var(--accent); }
.mini-badge.err { background: var(--danger-soft); color: var(--danger); }
.mini-badge.warn { background: var(--warn-soft); color: var(--warn); }

.stage-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-2);
}

.canvas-stage {
  border-radius: var(--radius-card);
  border: 1px solid var(--line);
  background: var(--surface-2);
  padding: 12px;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 200px;
  overflow: hidden;
}

.shot-frame {
  position: relative;
  display: inline-block;
  max-width: 100%;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--surface);
  line-height: 0;
}

.shot-frame img {
  display: block;
  max-width: 100%;
  max-height: 440px;
  width: auto;
  height: auto;
}

.bbox-layer {
  position: absolute;
  inset: 0;
}

.bbox-marker {
  position: absolute;
  padding: 0;
  border-radius: 4px;
  background: rgba(239, 68, 68, 0.14);
  border: 2px solid var(--danger);
  cursor: pointer;
}
.bbox-marker.is-warning {
  background: rgba(245, 158, 11, 0.14);
  border-color: var(--warn);
}
.bbox-marker.is-focused {
  box-shadow: 0 0 0 3px var(--accent);
  z-index: 4;
}

.bbox-tag {
  position: absolute;
  top: -1px;
  left: -1px;
  padding: 0 4px;
  border-radius: 3px;
  background: var(--danger);
  color: light-dark(#ffffff, #09090b);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.4;
}
.bbox-marker.is-warning .bbox-tag { background: var(--warn); }

.empty-stage {
  text-align: center;
  max-width: 360px;
  padding: 18px 12px;
  color: var(--ink-2);
}
.empty-stage strong { color: var(--ink); display: block; margin-bottom: 4px; }
.empty-stage p { margin: 0; font-size: 12px; }

.section-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.v-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.v-card {
  border-radius: var(--radius-card);
  border: 1px solid var(--line);
  border-left: 2.5px solid var(--danger);
  background: var(--surface);
  box-shadow: var(--card-shadow);
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v-card.is-warning { border-left-color: var(--warn); }
.v-card.is-focused { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }

.v-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.v-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  min-width: 0;
}

.sev-pill {
  padding: 1px 6px;
  border-radius: 5px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 800;
}
.sev-pill.is-blocker { background: var(--danger-soft); color: var(--danger); }
.sev-pill.is-warning { background: var(--warn-soft); color: var(--warn); }

.v-rule { font-weight: 700; color: var(--ink); }

.loc-btn {
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.v-body {
  font-size: 11.5px;
  color: var(--ink-2);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.v-k { font-weight: 700; color: var(--ink); }

.clean-banner {
  padding: 12px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--ink);
  font-size: 12.5px;
}

.action-footer {
  position: sticky;
  bottom: 0;
  z-index: 10;
  padding: 9px 14px;
  background: var(--surface);
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.trend-svg {
  width: 100%;
  height: auto;
  display: block;
}
.svg-axis { font-size: 10px; fill: var(--ink-3); font-family: var(--font-mono); }
.svg-gate { font-size: 9.5px; font-weight: 700; fill: var(--accent); font-family: var(--font-mono); }
.svg-val { font-size: 10.5px; font-weight: 700; fill: var(--ink); font-family: var(--font-mono); }

.table-wrap {
  width: 100%;
  overflow-x: auto;
}
.audit-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}
.audit-table th, .audit-table td {
  padding: 6px 5px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.audit-table th { color: var(--ink-2); font-weight: 700; }

.action-tag {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
  background: var(--surface-2);
}
.action-tag.is-converged-exit { background: var(--accent-soft); color: var(--accent); }
.action-tag.is-rolled-back { background: var(--warn-soft); color: var(--warn); }

.lab-card {
  border-radius: var(--radius-card);
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--card-shadow);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.axis-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.axis-cell {
  padding: 7px 9px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--line);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.axis-k {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-3);
  font-weight: 700;
}
.axis-v {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--ink);
}
.skin-bar {
  display: inline-flex;
  gap: 4px;
}
.lab-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.lab-head h3 { margin: 0; font-size: 13.5px; }
.muted { margin: 2px 0 0; font-size: 11.5px; color: var(--ink-2); }

.swatch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: 7px;
}
.swatch-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--bg);
  text-align: left;
  cursor: pointer;
}
.swatch-chip {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 1px solid var(--line);
  flex-shrink: 0;
}
.swatch-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: 10.5px;
}
.swatch-meta strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.swatch-meta code { color: var(--ink-2); }

.type-list { display: flex; flex-direction: column; gap: 4px; }
.type-row {
  display: flex;
  justify-content: space-between;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--surface-2);
  font-size: 11.5px;
}

.tempo-bars { display: flex; flex-direction: column; gap: 6px; }
.tempo-row {
  display: grid;
  grid-template-columns: 46px 1fr 48px;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
}
.tempo-k { font-family: var(--font-mono); color: var(--ink-2); }
.tempo-track { height: 7px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.tempo-fill { display: block; height: 100%; border-radius: 999px; background: var(--accent); }
.tempo-ms { text-align: right; }

.curve-preview {
  padding: 9px 10px;
  border-radius: 8px;
  background: var(--surface-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.curve-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; }
.curve-rail {
  height: 24px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--line);
  padding: 3px;
  display: flex;
  align-items: center;
}
.curve-dot {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--accent);
  display: block;
}

@media (prefers-reduced-motion: reduce) {
  .btn-primary, .btn-ghost, .pill-btn, .chaos-btn { transition-duration: 0.01ms; }
}
`;

async function main() {
  mkdirSync(DIST_DIR, { recursive: true });
  rmSync(TMP_BUNDLE_DIR, { recursive: true, force: true });

  await build({
    entry: [ENTRY_TS],
    format: ['iife'],
    platform: 'browser',
    target: 'es2022',
    minify: true,
    splitting: false,
    dts: false,
    sourcemap: false,
    noExternal: [/.*/],
    outDir: TMP_BUNDLE_DIR,
    silent: true,
  });

  const bundledJsPath = join(TMP_BUNDLE_DIR, 'app-client.global.js');
  if (!existsSync(bundledJsPath)) {
    throw new Error(`Expected bundled studio client at ${bundledJsPath}`);
  }
  const bundledJs = readFileSync(bundledJsPath, 'utf8').replace(
    /<\/script/gi,
    '<\\/script'
  );
  rmSync(TMP_BUNDLE_DIR, { recursive: true, force: true });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>Sturdy UI Studio</title>
  <style>${STUDIO_CSS}</style>
</head>
<body>
  <div class="studio-shell">
    <header class="studio-header">
      <div class="header-top">
        <div class="brand-lockup">
          <span class="brand-dot" aria-hidden="true"></span>
          <h1 id="studio-project-name" class="brand-title">Sturdy UI Studio</h1>
        </div>
        <span id="studio-score-pill" class="score-pill is-idle">READY</span>
      </div>
      <div id="studio-header-meta" class="header-meta">Connecting to Sturdy UI MCP server…</div>
      <form id="studio-run-form" class="run-form">
        <input id="studio-target-input" class="run-input" type="text" placeholder="./dist or http://127.0.0.1:4173" aria-label="Verification target directory or URL" />
        <select id="studio-device-select" class="run-select" aria-label="Target device preset">
          <option value="mobile">mobile</option>
          <option value="web">web</option>
          <option value="both">both</option>
        </select>
        <button id="studio-run-btn" type="submit" class="btn-primary">Run Check</button>
      </form>
    </header>

    <div id="studio-tablist" class="tablist" role="tablist" aria-label="Sturdy UI Studio views">
      <button type="button" id="tab-inspector" role="tab" data-tab="inspector" aria-controls="panel-inspector" aria-selected="true" tabindex="0">Chaos Inspector</button>
      <button type="button" id="tab-ratchet" role="tab" data-tab="ratchet" aria-controls="panel-ratchet" aria-selected="false" tabindex="-1">Ratchet Trend</button>
      <button type="button" id="tab-contracts" role="tab" data-tab="contracts" aria-controls="panel-contracts" aria-selected="false" tabindex="-1">Contract Lab</button>
    </div>

    <div id="studio-toast" class="studio-toast" role="status" aria-live="polite" hidden></div>

    <main class="studio-main">
      <div id="panel-inspector" role="tabpanel" aria-labelledby="tab-inspector">
        <div class="panel-inner">
          <div id="studio-scene-bar" class="pill-bar" hidden></div>
          <div id="studio-chaos-bar" class="pill-bar" role="group" aria-label="5-state chaos switcher"></div>
          <div class="stage-toolbar">
            <span id="studio-vp-tag">No active capture</span>
            <button id="studio-toggle-boxes" type="button" class="pill-btn" aria-pressed="true">Boxes: On</button>
          </div>
          <div id="studio-canvas-stage" class="canvas-stage"></div>
          <div class="section-bar">
            <strong id="studio-violation-count">0 findings</strong>
            <div class="pill-bar">
              <button id="studio-select-blockers" type="button" class="pill-btn">Select Blockers</button>
              <button id="studio-clear-selection" type="button" class="pill-btn">Clear</button>
            </div>
          </div>
          <div id="studio-violation-list" class="v-list"></div>
        </div>
      </div>

      <div id="panel-ratchet" role="tabpanel" aria-labelledby="tab-ratchet" hidden>
        <div class="panel-inner">
          <section class="lab-card">
            <div class="lab-head">
              <div>
                <h3>Ratchet Geometry Convergence</h3>
                <p class="muted">Geometry hard gate (G &ge; 95, 0 blockers) always outranks visual polish.</p>
              </div>
            </div>
            <div id="studio-ratchet-chart"></div>
          </section>
          <section class="lab-card">
            <div id="studio-ratchet-table"></div>
          </section>
        </div>
      </div>

      <div id="panel-contracts" role="tabpanel" aria-labelledby="tab-contracts" hidden>
        <div class="panel-inner">
          <div class="section-bar">
            <strong>Workspace Contracts</strong>
            <button id="studio-refresh-contracts" type="button" class="pill-btn">Reload Contracts</button>
          </div>
          <div id="studio-contracts-body" class="panel-inner"></div>
        </div>
      </div>
    </main>

    <footer class="action-footer">
      <button id="studio-fix-now" type="button" class="btn-primary" disabled>Fix Selected (0)</button>
      <button id="studio-attach-ctx" type="button" class="btn-ghost" disabled>Attach Context (0)</button>
      <button id="studio-copy-fix" type="button" class="btn-ghost" disabled>Copy Fix Prompt</button>
    </footer>
  </div>

  <script>${bundledJs}</script>
</body>
</html>`;

  writeFileSync(OUT_HTML, html, 'utf8');
  const kb = (statSync(OUT_HTML).size / 1024).toFixed(1);
  console.log(`[build-studio-app] Built ${OUT_HTML} (${kb} KB)`);
}

main().catch((err) => {
  console.error('[build-studio-app] FAILED:', err);
  process.exit(1);
});
