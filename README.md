English | [简体中文](./README.zh-CN.md)

# Sturdy UI

> **AI-generated UI that survives real content.**

[![npm version](https://img.shields.io/npm/v/sturdyui.svg)](https://www.npmjs.com/package/sturdyui)
[![CI](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml/badge.svg)](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0F172A.svg)](https://wangjian-damon.github.io/sturdyui/)
[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](./LICENSE)
[![Node >= 22.13.0](https://img.shields.io/badge/Node-%3E%3D22.13.0%20%28native%20sqlite%29-339933.svg)](#30-second-zero-clone-quick-start)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-strict-3178C6.svg)](#architecture--engineering-moat)
[![MCP Ready](https://img.shields.io/badge/MCP-10%20Tools%20%2B%20CLI-2563EB.svg)](#mcp-server-configuration-10-tools-via-stdio)

**Sturdy UI** is a project-agnostic **design/motion contract compiler** and **4-tier Playwright chaos-geometry verification harness** for AI coding agents and frontend engineers.

Static "screenshot-to-code" breaks the moment real data hits the page: long titles clip or collide with badges, empty states collapse, bottom bars cover the last action, `v-if` modals hard-cut without motion, and mobile inputs trigger unwanted viewport zoom. Sturdy UI turns any design starting point—a Figma file, a one-sentence brief, or a moodboard reference—into locked **`DESIGN.md`** + **`MOTION.md`** contracts and proves layout, motion, and visual resilience in headless Chromium before code ships.

---

## Three Workflows

| Mode | Best For | Typical Command | Source-of-Truth Authority |
| :--- | :--- | :--- | :--- |
| **Mode 1 · Figma / Lanhu 1:1 Restoration** | Team apps and brownfield upgrades with exact design specs | `npx sturdyui ingest` → `npx sturdyui compile` → `npx sturdyui verify-fast` | `design-file-overrides-contract` — verifies pixel SSIM, CIEDE2000 color drift, WCAG 2.1 contrast, 5-state chaos geometry, and Taro compatibility against the design spec |
| **Mode 2 · Zero-Figma Brief** | Indie builders and fast MVPs with no designer or Figma file | `npx sturdyui export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --brief "..."` | `contract-is-source-of-truth` — synthesizes `DESIGN.md` + `MOTION.md` from 4 original archetypes (`apple-tactile`, `wechat-utility`, `linear-craft`, `editorial-warm`) |
| **Mode 3 · Moodboard DNA Extraction** | Translating visual style DNA from an inspiration board into an original product | `npx sturdyui export-contracts --name EchoPod --dialect h5-vue --moodboard ./ref.png` | `contract-is-source-of-truth` — deterministically extracts polarity, canvas/surface/accent palette, and motion preset offline via `sharp`, then enforces all Sturdy UI gates |

---

## Interactive Showcase Gallery

Try all three flagship mobile Vue apps live in the **[Interactive Demo Gallery](https://wangjian-damon.github.io/sturdyui/)**, or inspect their standalone source, `DESIGN.md` / `MOTION.md` contracts, and one-command `pnpm gate:sturdyui` scripts in [`examples/`](./examples/) — every app passes **100% of scenes at `G=100`, `0 blockers / 0 warnings`, and `MOTION 100/100`**:

### 1. EchoPod — Podcast Queue, Chapter Player & Timestamped Clip Notes *(Mode 3 · Moodboard DNA)*
> **[Live Demo](https://wangjian-damon.github.io/sturdyui/echopod/)** · [`examples/echopod-moodboard`](./examples/echopod-moodboard/README.md) · **3/3 scenes `G=100` · 4/4 live click probes passed · `MOTION 100/100`**

| Discover | Chapter Player | Clip Notes |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/echopod-discover.png" width="240" alt="EchoPod Discover" /> | <img src="./docs/assets/showcase/echopod-player.png" width="240" alt="EchoPod Chapter Player" /> | <img src="./docs/assets/showcase/echopod-clips.png" width="240" alt="EchoPod Clip Notes" /> |

### 2. VoltGrid — EV Fast-Charging Hub & Live Session Manager *(Mode 3 · Moodboard DNA)*
> **[Live Demo](https://wangjian-damon.github.io/sturdyui/voltgrid/)** · [`examples/voltgrid-moodboard`](./examples/voltgrid-moodboard/README.md) · **3/3 scenes `G=100` · 3/3 live click probes passed · `MOTION 100/100`**

| Stations | Live Charge | Energy History |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/voltgrid-stations.png" width="240" alt="VoltGrid Stations" /> | <img src="./docs/assets/showcase/voltgrid-charge.png" width="240" alt="VoltGrid Live Charge" /> | <img src="./docs/assets/showcase/voltgrid-history.png" width="240" alt="VoltGrid Energy History" /> |

### 3. PulseBill — Minimal Subscription & Bill Tracker *(Mode 2 · Zero-Figma Brief)*
> **[Live Demo](https://wangjian-damon.github.io/sturdyui/pulsebill/)** · [`examples/pulsebill-zero-figma`](./examples/pulsebill-zero-figma/README.md) · **4/4 scenes `G=100` · 3/3 live click probes passed · `MOTION 100/100`**

| Overview | Quick-Add Bottom Sheet | Insights & Budget Breakdown |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/pulsebill-overview.png" width="240" alt="PulseBill Overview" /> | <img src="./docs/assets/showcase/pulsebill-sheet.png" width="240" alt="PulseBill Sheet" /> | <img src="./docs/assets/showcase/pulsebill-insights.png" width="240" alt="PulseBill Insights" /> |

Plus a complete **Mode 1 · Figma-to-H5/Taro 4-Tier Gate Paradigm** in [`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md), demonstrating brownfield AST component harvesting, dual-dialect codegen (`h5-react` + `weapp-taro`), Taro static compatibility auditing, PASS vs. FAIL regression comparison, and zero-CDN HTML signoff boards.

> **Provenance & Originality Notice:** Mode 3 transfers **visual style DNA only** (palette polarity, surface/accent tokens, corner-radius grammar, and motion rhythm) into completely original product domains, layouts, copy, components, and procedurally generated illustrations (`scripts/render-*.mjs`), with zero redistributed moodboard images; all code and generated assets in this repository are original and MIT-licensed.

---

## Positioning Comparison

| Capability | **Sturdy UI** | Figma MCP | v0 / Bolt | Percy / Chromatic | Storybook |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Primary Role** | Design/motion contract compiler + chaos-geometry gate | Design tree reader for AI agents | Prompt-to-UI generator | Cloud visual regression SaaS | Component workshop & docs |
| **Works Without Figma** | Yes (Brief & Moodboard DNA) | No | Yes | N/A | Yes |
| **Locked `DESIGN.md` + `MOTION.md`** | Yes (synthesized + audited) | No | No | No | Manual docs |
| **5-State Real-Content Chaos Gate** | **Yes** (`EMPTY`, `2CHAR`, `3X_LONG`, `320pt`, overflow/AABB/footer) | No | No | Single-state snapshot diff | Manual stories |
| **Motion Physics & Reduced-Motion Gate** | **Yes** (static AST/CSS + live click probes) | No | No | No | Manual |
| **Offline Local / Zero SaaS** | **Yes** (Playwright + built-in `node:sqlite`) | Partial (Figma API) | No (Cloud) | No (Cloud SaaS) | Yes |
| **Agent Self-Healing Attribution** | **Yes** (`data-sturdy-loc="file:line:col"` + Ratchet) | No | Prompt-only | Human visual review | Human review |

---

## Architecture & Engineering Moat

1. **4-Tier Production Quality Gate (`@sturdyui/verifiers-fast`)**
   - **Gate L1 · Intent Alignment + WCAG 2.1 + Runtime Hygiene**: Audits node completeness, CIEDE2000 color drift, typography/radius drift, WCAG 2.1 contrast, zero `console.error` / `pageerror` / failed HTTP assets, CLS (`<= 0.05`), broken `<img>` elements, and **`IMAGE_CONTAINER_CLIP`** (catches small icons or `contain`/`aspectFit` images clipped by `overflow: hidden` parents).
   - **Gate L1.5 · Static & Runtime `MOTION.md` Physics Gate**: Runs 13 static AST/CSS rules (blocking `transition: all`, layout-property transitions, `scale(0)`, `linear` UI motion, unscoped `:hover`, missing `prefers-reduced-motion`, excessive durations, **`no-hard-cut-overlay`** bare `v-if` modal cuts, and Mini Program `touchmove` `setData`). At runtime, emulates `prefers-reduced-motion: reduce`, checks mobile `<input>` `>= 16px` font-size (iOS Safari zoom trap), and runs isolated **`motionInteractionProbes`** to verify real compositor transitions and `0px` background jump.
   - **Gate L2 · 5-State Chaos Geometry + Anti-Oscillation Ratchet**: Mutates live pages across `BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, and `NARROW_320PT`, asserting 7 relational invariants (zero horizontal viewport bleed, zero unhandled text clip, zero sibling AABB collision, collinearity drift, spacing rhythm conservation, zero fixed-footer occlusion, and `44x44pt` touch targets) with exact `data-sturdy-loc` source pointers. Geometry always outranks VLM polish: if `G < 95` or any `blocker` exists, VLM polish is blocked; any visual patch that regresses geometry rolls back automatically.
   - **Gate L3 · Perceptual Pixel Audit + Zero-CDN Signoff Board**: Computes anti-aliasing-tolerant diff ratio, `8×8` Wang-Bovik SSIM, text-masked structural SSIM, `8×8×8` RGB histogram similarity, shift-tolerant local media-region SSIM, and high-visibility diff heatmaps, exporting a single-file, zero-CDN `sturdyui-signoff-report.html`.
2. **Zero Native C++ Compilation**: Local persistence (64-bit icon `dHash` registry and brownfield geometry baseline snapshots) uses Node.js `>=22.13.0` built-in unflagged `node:sqlite` (`DatabaseSync`) — zero `better-sqlite3` / `node-gyp` dependencies.
3. **Strict Unidirectional Dependency DAG**:
   - `@sturdyui/protocol` — zero internal dependencies; single Zod source of truth for all schemas.
   - `@sturdyui/ingestors`, `@sturdyui/intent-compiler`, `@sturdyui/project-profiler`, `@sturdyui/verifiers-fast`, `@sturdyui/probes-host` — depend **only** on `@sturdyui/protocol`.
   - `sturdyui` (`packages/mcp-server`) — top-level CLI and MCP stdio orchestrator.

---

## Copy-Paste Setup

### 30-Second Zero-Clone Quick Start

Prerequisites: **Node.js `>= 22.13.0`** (for unflagged built-in `node:sqlite`). No repository clone required — run `sturdyui` directly via `npx` from any frontend project:

```bash
# 0. Install Playwright Chromium once (skip if already installed)
npx playwright install chromium

# 1. Verify local runtime readiness (Node >= 22.13, node:sqlite, Playwright browsers)
npx sturdyui doctor

# 2. One-shot 4-tier verification gate on any built directory or live URL
npx sturdyui check ./dist \
  --src ./src \
  --motion ./MOTION.md \
  --html ./.sturdyui-out/signoff-board.html

# 3. Mode 2 (Zero-Figma Brief): generate DESIGN.md + MOTION.md from a one-sentence brief
npx sturdyui export-contracts \
  --name PulseBill \
  --dialect h5-vue \
  --archetype apple-tactile \
  --brief "Minimal personal subscription & bill tracker with calm Apple Tactile light aesthetics" \
  --out-dir ./my-app

# 4. Mode 3 (Moodboard DNA): extract palette, polarity & motion preset offline from an image
npx sturdyui export-contracts \
  --name EchoPod \
  --dialect h5-vue \
  --moodboard ./path/to/reference.png \
  --brief "Podcast queue, chapter player, and timestamped clip notes" \
  --out-dir ./my-moodboard-app

# 5. Static MOTION.md craft audit (0-100 score + exact file:line diagnostics)
npx sturdyui audit-motion --dir ./src --motion ./MOTION.md
```

### MCP Server Configuration (10 Tools via stdio)

Zero clone needed — register `npx -y sturdyui mcp` directly in your AI coding client:

<details>
<summary><strong>Claude Code</strong> (CLI one-liner or project <code>.mcp.json</code>)</summary>

```bash
claude mcp add sturdyui -- npx -y sturdyui mcp
```

Or add to `.mcp.json` in your workspace root:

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

</details>

<details>
<summary><strong>Cursor</strong> (<code>.cursor/mcp.json</code>)</summary>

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

</details>

<details>
<summary><strong>Antigravity</strong> (<code>.agents/mcp_config.json</code> or global MCP config)</summary>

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

</details>

**Exposed MCP Tools (10):** `sturdyui_check`, `sturdyui_export_design_contracts`, `sturdyui_compile_design_to_ir`, `sturdyui_harvest_project_profile`, `sturdyui_generate_target_code`, `sturdyui_verify_fast_loop`, `sturdyui_audit_motion_craft`, `sturdyui_audit_taro_static`, `sturdyui_generate_signoff_board`, and `sturdyui_format_handoff_brief`.

**Bundled Agent Skill:** Pair the MCP server with [`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md) so Claude Code, Cursor, or Antigravity automatically follows the contract-first build and self-healing `data-sturdy-loc` convergence loop.

### Contributing & Running Local Showcase Examples

To contribute to the monorepo, run the full Vitest suite, or experiment with the bundled examples locally (requires **Node.js `>= 22.13.0`** and **pnpm `9.x`**):

```bash
git clone https://github.com/Wangjian-damon/sturdyui.git
cd sturdyui
pnpm install
npx playwright install chromium webkit
pnpm build && pnpm typecheck && pnpm test && pnpm doctor

# Run any of the 3 Vue mobile showcase apps & verify its full gate
cd examples/echopod-moodboard   # or voltgrid-moodboard / pulsebill-zero-figma
pnpm install && pnpm build && pnpm audit:motion && pnpm gate:sturdyui && pnpm preview

# Or run the offline Figma-to-H5/Taro 4-tier paradigm from the repo root
node examples/figma-h5-taro-paradigm/run-paradigm.mjs
```

---

## Feature Maturity Matrix

| Maturity | Capabilities | Notes |
| :--- | :--- | :--- |
| **Stable** | Published npm packages (`sturdyui` & `@sturdyui/*` v0.1.0 for zero-clone `npx sturdyui`), `@sturdyui/protocol`, `@sturdyui/intent-compiler`, Moodboard DNA + W3C DTCG + Figma JSON/API ingestors, `DESIGN.md` / `MOTION.md` contract synthesis, static motion & Taro auditors, Playwright Chromium 4-Tier Gate (L1 + L1.5 + L2 5-state chaos + L3 SSIM/heatmap), `sturdyui check` & `sturdyui doctor`, H5 WebKit probe, zero-CDN HTML signoff board, MCP stdio server (10 tools: 9 `sturdyui_*` + `sturdyui_check`) | 100% deterministic offline test coverage; production-ready for local CI and AI coding loops |
| **Experimental** | Pure screenshot layout segmentation + `dHash`/`vtracer` icon extraction, WeChat Mini Program probe, iOS Simulator probe, optional LLM semantic pass (`STURDYUI_LLM_API_KEY`) | WeChat probe requires WeChat DevTools or a `CustomWeappHeadlessDriver`; iOS Simulator probe is macOS-only and requires a Booted Simulator + `xcrun simctl` + `idb` (returns a structured precheck SVG fallback when unavailable) |
| **Planned** | **Sturdy UI Studio** (Interactive MCP App, SEP-1865, planned v0.2), React/Next.js + Tailwind showcase example, GitHub Action for automated PR gate comments | Tracked in [`ROADMAP.md`](./ROADMAP.md) |

---

## Documentation & Governance

| Document | Purpose |
| :--- | :--- |
| **[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)** | Full dataflow, algorithms (CIEDE2000, Moodboard DNA, DTCG, 13 motion rules, 7 geometry formulas, L1–L3 gates), and CLI/MCP architecture |
| **[`docs/00-CONTEXT-AND-VISION.md`](./docs/00-CONTEXT-AND-VISION.md)** | Design rationale, brownfield adoption principles, and key architectural trade-offs |
| **[`AGENTS.md`](./AGENTS.md)** | Engineering constitution: unidirectional DAG, native `node:sqlite`, deterministic icon extraction, and ratchet convergence |
| **[`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md)** | Ready-to-use Agent Skill for Claude Code, Cursor, and Antigravity |
| **[`ROADMAP.md`](./ROADMAP.md)** | Completed milestones and upcoming public roadmap |
| **[`CONTRIBUTING.md`](./CONTRIBUTING.md)** | Local setup, coding standards, and contribution workflow |
| **[`LICENSE`](./LICENSE)** | MIT License |
