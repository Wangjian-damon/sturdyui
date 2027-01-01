# sturdyui

> **AI-generated UI that survives real content.**

[![npm version](https://img.shields.io/npm/v/sturdyui.svg)](https://www.npmjs.com/package/sturdyui)
[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](./LICENSE)
[![Node >= 20.0.0](https://img.shields.io/badge/Node-%3E%3D20.0.0%20%28LTS%29-339933.svg)](#requirements)
[![MCP Ready](https://img.shields.io/badge/MCP-12%20Tools%20%2B%20Studio%20App%20%2B%2016%20CLI-2563EB.svg)](#mcp-server-setup)
[![Official Site](https://img.shields.io/badge/Official%20Site-One--Take%20Showcase-0F9D6E.svg)](https://wangjian-damon.github.io/sturdyui/)
[![Live Demo](https://img.shields.io/badge/Demo-Interactive%20Gallery-0EA5E9.svg)](https://wangjian-damon.github.io/sturdyui/gallery/)

**Sturdy UI (`sturdyui`)** is the CLI and Model Context Protocol (MCP) server for a project-agnostic **design/motion contract compiler** and **4-tier Playwright chaos-geometry verification harness**.

Static "screenshot-to-code" breaks the moment real content hits production: long titles clip or collide with badges, empty states collapse, sticky footers cover the last action, `v-if` modals hard-cut without motion, and mobile inputs trigger iOS viewport zoom. `sturdyui` compiles any starting point (Figma, a one-sentence brief, or a moodboard reference) into locked `DESIGN.md` + `MOTION.md` contracts and verifies layout, motion, WCAG contrast, and perceptual fidelity in headless Chromium before code ships.

- **Official One-Take Website:** https://wangjian-damon.github.io/sturdyui/
- **4-App Interactive Gallery & Live Reports:** https://wangjian-damon.github.io/sturdyui/gallery/
- **GitHub Repository & Docs:** https://github.com/Wangjian-damon/sturdyui

---

## Requirements

- **Node.js `>= 20.0.0`** (works on Node 20 LTS out of the box; Node `>= 22.13.0` enables optional built-in `node:sqlite` persistence for icon `dHash` DB & legacy baseline diff — zero native C++ `node-gyp` builds)
- **Playwright Chromium** (optional WebKit for H5 host probes). In offline / air-gapped intranet environments where Playwright cannot download browsers, `sturdyui` automatically falls back to system-installed Google Chrome, Microsoft Edge, or Chromium — or honors `STURDYUI_CHROMIUM_PATH=/path/to/chrome`:

```bash
npx playwright install chromium webkit
# Or offline / intranet: export STURDYUI_CHROMIUM_PATH="/path/to/chrome"
```

---

## Quick Start (Zero-Clone CLI)

```bash
# 0. One-command setup for Claude Code, Cursor & Antigravity (writes MCP config + SKILL.md, zero JSON editing)
npx sturdyui setup

# 1. Verify Node >= 20, optional built-in node:sqlite (>= 22.13), and Chromium (Playwright or system Chrome/Edge)
npx sturdyui doctor

# 1b. Or export only the bundled agent skill into your repo (no git clone needed)
npx sturdyui init-skill                 # ./.agents/skills/sturdyui/SKILL.md (or --target cursor|claude / --print)

# 2. One-shot 4-tier UI quality gate on Desktop + Mobile (+ offline HTML board & PR comment Markdown)
npx sturdyui check ./dist \
  --device both \
  --src ./src \
  --design ./DESIGN.md \
  --motion ./MOTION.md \
  --html ./.sturdyui-out/signoff-board.html \
  --pr-comment ./.sturdyui-out/pr-comment.md \
  --out ./.sturdyui-out/sturdyui-gate-summary.json \
  --min-score 95

# 3. Synthesize locked DESIGN.md + MOTION.md contracts from a brief (Mode 2: Zero-Figma)
npx sturdyui export-contracts \
  --name PulseBill \
  --dialect h5-vue \
  --archetype apple-tactile \
  --brief "Minimal personal subscription & bill tracker with calm Apple Tactile light aesthetics" \
  --out-dir ./my-app

# 4. Extract visual style DNA from a screenshot OR an existing live webpage URL (Mode 3)
npx sturdyui export-contracts \
  --name EchoPod \
  --dialect h5-vue \
  --moodboard ./reference.png \
  --brief "Podcast queue, chapter player, and timestamped clip notes" \
  --out-dir ./my-moodboard-app

npx sturdyui export-contracts \
  --name MintLedger \
  --dialect h5-react \
  --url https://example.com \
  --brief "Studio payout & split dashboard" \
  --out-dir ./my-web-app

# 5. Static MOTION.md craft audit (0–100 score + exact file:line diagnostics)
npx sturdyui audit-motion --dir ./src --motion ./MOTION.md

# 6. Live choreography, GPU shader, micro-craft & ambient density parity (+ offline filmstrip HTML)
npx sturdyui parity --ref https://example.com --target http://127.0.0.1:4173 --device web --html ./.sturdyui-out/parity-report.html
```

---

## MCP Server Setup & Sturdy UI Studio (SEP-1865 MCP App)

Run `sturdyui` as a stdio MCP server exposing **12 model-facing tools + 4 app-only Studio tools + 4 built-in starter prompts** and the bundled zero-CDN **Sturdy UI Studio** interactive MCP App (`ui://sturdyui/studio.html`, `sturdyui_open_studio`) directly inside Claude Code, Cursor, or Antigravity:

### Claude Code

```bash
claude mcp add sturdyui -- npx -y sturdyui mcp
```

Or add to `.mcp.json` in your repository root:

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

### Antigravity (`.agents/mcp_config.json`)

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

---

## What `sturdyui` Verifies (4-Tier Gate)

| Gate | Checks Enforced |
| :--- | :--- |
| **L1 · Intent, WCAG & Runtime Hygiene** | Design-intent node completeness, CIEDE2000 color drift, WCAG 2.1 contrast, zero `console.error` / `pageerror` / HTTP `>= 400`, CLS `<= 0.05`, broken `<img>`, and `IMAGE_CONTAINER_CLIP`. |
| **L1.5 · `MOTION.md` Static & Runtime** | 15 static AST/CSS rules (blocking `transition: all`, layout transitions, `scale(0)`, bare `v-if` modal hard-cuts, `no-raf-layout-thrash` / `no-raf-layout-write`, unscoped `:hover`, missing `prefers-reduced-motion`) + runtime mobile `<input>` `>= 16px` check and isolated click/gesture probes. |
| **L1.6 · 6-Axis Aesthetic Craft** | Contract-driven runtime verification against each project's own `AestheticProfile` (6 built-in packs, single-axis mix-and-match, or custom JSON packs via `--aesthetic`): checks card nesting depth, accent area budget, display-to-body scale, radius grammar, `tabular-nums`, and chrome emoji bans while keeping Gate L2 Geometry supreme. |
| **L2 · 5-State Chaos Geometry + Ratchet** | Mutates live pages across `BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, and `NARROW_320PT`, checking 7 geometric invariants with `data-sturdy-loc` source pointers and automatic rollback on geometry regression. |
| **L3 · Perceptual Pixel Audit & Signoff** | `8×8` Wang-Bovik SSIM, text-masked structural SSIM, local media-region SSIM, diff heatmaps, and zero-CDN single-file `sturdyui-signoff-report.html`. |

---

## Exposed CLI Commands, MCP Tools & Prompts

- **16 CLI commands:** `setup`, `check` (with `--pr-comment`), `parity`, `doctor`, `init-skill`, `ingest`, `compile`, `profile`, `verify-fast`, `audit-taro`, `audit-motion`, `export-contracts`, `probe-host`, `brief`, `signoff`, `mcp`
- **12 Model-Facing MCP tools (+ 4 App-Only Studio tools):** `sturdyui_open_studio`, `sturdyui_check`, `sturdyui_export_design_contracts`, `sturdyui_compile_design_to_ir`, `sturdyui_harvest_project_profile`, `sturdyui_generate_target_code`, `sturdyui_verify_fast_loop`, `sturdyui_audit_motion_craft`, `sturdyui_audit_taro_static`, `sturdyui_generate_signoff_board`, `sturdyui_format_handoff_brief`, `sturdyui_compare_choreography_parity`
- **4 Built-in MCP prompts:** `build_from_webpage`, `build_from_screenshot`, `build_from_figma`, `build_from_idea`
- **Turnkey PR Gate GitHub Action:** `uses: Wangjian-damon/sturdyui@v0.5.0` (posts idempotent PR score tables and uploads zero-CDN HTML signoff artifacts)
- **Customizable 6-Axis Aesthetic Engine:** 6 built-in packs (`linear-monochrome`, `apple-ceramic`, `swiss-editorial`, `stripe-luminous`, `wechat-utility`, `brutalist-studio`), per-axis overrides, custom `.json` packs, and lossless `DESIGN.md` Section 7 round-trip (`--aesthetic`, `--aesthetic-gate`)
- **Built-in 268 Lucide `dHash` Icons:** Deterministic screenshot icon matching in `@sturdyui/ingestors` (zero LLM-handwritten SVGs, Node 20+ compatible)

---

## Programmatic ESM Usage

```ts
import {
  getSturdyUiCapabilitiesSummary,
  runDoctor,
  runSturdyUiCheck,
} from 'sturdyui';

const capabilities = getSturdyUiCapabilitiesSummary();
console.log(capabilities.mcpTools.length, capabilities.cliCommands.length);

const env = await runDoctor();
if (env.ok) {
  const result = await runSturdyUiCheck({
    targetUrlOrDir: './dist',
    srcDir: './src',
    minScore: 95,
  });
  console.log(result.summary.overallPassed, result.summary.scenes.length);
}
```

---

## Scoped Packages

Sturdy UI is also published as modular, strictly unidirectional packages:

- [`@sturdyui/protocol`](https://www.npmjs.com/package/@sturdyui/protocol) — Core Zod schemas & TypeScript contracts
- [`@sturdyui/intent-compiler`](https://www.npmjs.com/package/@sturdyui/intent-compiler) — Color/grid quantization & elastic UX compiler
- [`@sturdyui/ingestors`](https://www.npmjs.com/package/@sturdyui/ingestors) — Figma, DTCG, Lanhu, screenshot & moodboard DNA ingestors
- [`@sturdyui/project-profiler`](https://www.npmjs.com/package/@sturdyui/project-profiler) — Brownfield AST harvesting, `DESIGN.md`/`MOTION.md` contracts, dialect codegen & static auditors
- [`@sturdyui/verifiers-fast`](https://www.npmjs.com/package/@sturdyui/verifiers-fast) — Playwright Chromium 4-tier verification & Ratchet engine
- [`@sturdyui/probes-host`](https://www.npmjs.com/package/@sturdyui/probes-host) — WebKit / Mini Program / iOS Simulator probes & zero-CDN HTML signoff boards

---

## Links & License

- **Official Website:** https://wangjian-damon.github.io/sturdyui/
- **Demo Gallery:** https://wangjian-damon.github.io/sturdyui/gallery/
- **GitHub:** https://github.com/Wangjian-damon/sturdyui
- **Issues:** https://github.com/Wangjian-damon/sturdyui/issues
- **License:** [MIT](./LICENSE)
