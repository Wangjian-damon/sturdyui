<div align="center">

<a href="https://wangjian-damon.github.io/sturdyui/?lang=en">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme-hero-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/readme-hero-light.png" />
    <img src="./docs/assets/readme-hero-light.png" width="100%" alt="Sturdy UI — AI-generated UI that survives real content" />
  </picture>
</a>

<br />

<h3>Turn any Figma, webpage URL, screenshot, or 1 sentence into a G = 100 verified Web App or Mini Program.</h3>

<p>
  <a href="https://www.npmjs.com/package/sturdyui"><img src="https://img.shields.io/npm/v/sturdyui?style=flat-square&color=0F9D6E&label=npm" alt="npm version" /></a>
  <a href="https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Wangjian-damon/sturdyui/ci.yml?style=flat-square&label=CI" alt="CI status" /></a>
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=en"><img src="https://img.shields.io/badge/Official%20Site-120fps%20Live-0F9D6E?style=flat-square" alt="Official Site" /></a>
  <a href="https://wangjian-damon.github.io/sturdyui/gallery/"><img src="https://img.shields.io/badge/Live%20Gallery-Try%204%20Apps-0F172A?style=flat-square" alt="Interactive Demo Gallery" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-1E293B?style=flat-square" alt="License: MIT" /></a>
</p>

<p>
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=en"><strong>Live 120fps Website</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://wangjian-damon.github.io/sturdyui/gallery/"><strong>4-App Gallery</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#start-in-30-seconds"><strong>30s Quick Start</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#how-the-anti-oscillation-ratchet-works"><strong>Architecture</strong></a>
  &nbsp;&middot;&nbsp;
  <strong>English</strong> / <a href="./README.zh-CN.md">简体中文</a>
</p>

</div>

---

| `G = 100` Chaos Geometry | `15` Motion & rAF AST Rules | `12` MCP Tools + Studio App | `268` Lucide dHash + PR Gate |
| :---: | :---: | :---: | :---: |
| 5-state live browser stress sandbox (`320pt`–`1440px`) | Blocks layout reflow, hard cuts & missing `reduced-motion` | Interactive SEP-1865 MCP App for Claude Code, Cursor & Antigravity | Built-in ISC Lucide icons + turnkey GitHub PR Action · MIT |

> **Why Sturdy UI?** AI coding agents generate layouts that look fine in a lucky screenshot, then shatter under long text, narrow mobile screens, or real interaction. **Sturdy UI** plugs into your AI editor in one command: it compiles your reference (Figma, webpage URL, screenshot, or 1 sentence) into locked `DESIGN.md` + `MOTION.md` contracts, runs a real headless browser behind the scenes to catch overlaps, clipping, contrast failures, and janky animations, and guides your AI to fix exact `file:line` pointers until `G = 100`.

---

## Start in 30 Seconds

### 1. Wire up your AI editor with one command (zero manual JSON)

```bash
npx sturdyui setup
```

Automatically configures **Claude Code**, **Cursor**, and **Antigravity**, checks [Node.js 20+ LTS](https://nodejs.org/), and reuses your local Chrome or Edge automatically.

### 2. Reopen your editor and describe what you want in plain language

```text
• From a webpage URL:   "Use Sturdy UI to extract https://example.com and build my studio dashboard."
• From a screenshot:    "Use Sturdy UI to extract the style from ./ref.png and build my podcast app."
• From Figma:           "Use Sturdy UI to build this Figma design as a real Web App or Mini Program."
• From 1 sentence:      "Use Sturdy UI to design and build a calm personal bill-tracker app."
```

*(You can also trigger the 4 built-in MCP prompts directly: `build_from_webpage`, `build_from_screenshot`, `build_from_figma`, `build_from_idea`, or launch the interactive **Sturdy UI Studio** side-pane via `sturdyui_open_studio`.)*

---

## New in v0.5.0 — Customizable 6-Axis Aesthetic Engine & Gate L1.6

Sturdy UI never forces a single hardcoded house style. Define your own visual taste along **6 orthogonal axes** (`density`, `surfaceCraft`, `colorStrategy`, `geometryGrammar`, `accentBudget` & `cardNesting`, `displayScale` & `tabular-nums`) and verify compliance objectively in **Gate L1.6** — while keeping Gate L2 Geometry (`G >= 95`, `0 blockers`) strictly supreme in the anti-oscillation Ratchet:

- **6 distinct built-in packs**: `linear-monochrome`, `apple-ceramic`, `swiss-editorial`, `stripe-luminous`, `wechat-utility`, `brutalist-studio`
- **Single-axis mix-and-match** or **portable team JSON packs** (`--aesthetic ./brand-taste.json`), round-tripped losslessly through `DESIGN.md` (`## 7. Aesthetic Profile`)
- **Reference-URL 6-axis auto-inference**: `--url` automatically infers `WebpageLayoutDna.inferredAesthetic` from live webpages
- **90/9/1 Monochrome Studio & Live Multi-Skin Website**: dogfooded live surface switchers (`Linear` / `Ceramic` / `Swiss`) in both Sturdy UI Studio and the 120fps official website

```bash
# Mix Linear monochrome surface with Swiss 2pt sharp corners & 2.3x display scale
npx sturdyui export-contracts --name MyApp --aesthetic linear-monochrome \
  --geometry-grammar sharp-swiss --max-radius 2 --min-display-ratio 2.3 --out-dir .

# Enforce your own portable team AestheticPack JSON in Gate L1.6
npx sturdyui check ./dist --aesthetic ./brand-taste.json --aesthetic-gate
```

---

## Interactive Studio MCP App, PR Gate Action & 268 Lucide Icons (`v0.4.0+`)

### 1. Sturdy UI Studio (SEP-1865 Interactive MCP App)

Inspect all 5 chaos states live inside your AI editor without leaving the conversation — toggle violation bounding boxes on real screenshots, click `data-sturdy-loc` to jump straight to source lines, dispatch selected fixes back to your agent, track Ratchet convergence (`G = 72 → 100`), and replay `MOTION.md` curves in the **Contract Lab**:

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/studio-cockpit-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/studio-cockpit-light.png" />
    <img src="./docs/assets/studio-cockpit-dark.png" width="100%" alt="Sturdy UI v0.5.0 Studio SEP-1865 MCP App triptych: 5-state Chaos Inspector with live bounding boxes, Ratchet convergence trend, and 6-axis Contract Lab" />
  </picture>
</div>

### 2. Turnkey PR Gate GitHub Action (Auto PR Score Table + Offline HTML Artifact)

Catch AI layout regressions on every pull request in 10 lines of YAML:

```yaml
name: Sturdy UI PR Gate
on: [pull_request]
permissions:
  contents: read
  pull-requests: write
jobs:
  ui-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
      - uses: Wangjian-damon/sturdyui@v0.5.0
        with:
          target: ./dist
          src-dir: ./src
          device: both
          min-score: '95'
```

### 3. Built-In 268-Icon Lucide 64-Bit `dHash` Pack (Zero-Config Screenshot Icons)

Drop any product screenshot without setting up an icon library first: `@sturdyui/ingestors` ships **268 precomputed ISC-licensed Lucide UI icons** (working in-memory on Node 20 LTS and seeding `node:sqlite` on Node 22.13+), routing standard UI icons deterministically to clean `<svg>` files instead of LLM-handwritten paths.

---

## Any Reference → Real Verified Apps (Click to Try)

Every showcase below is a **real, clickable interactive product** built and verified with Sturdy UI — not a static mockup.

### Webpage URL Reference (`--url`) → 120fps Official Website (`parity 100/100`)

<div align="center">
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=en">
    <img src="./docs/assets/official-site-strip-en.png" width="100%" alt="Sturdy UI 120fps Official Website live triptych: Hero Gate Pulse, 6-Axis Hexagonal Radar HUD, and 4-App Organic Wavefront Showcase" />
  </a>
</div>

<br />

### Design Ref · Screenshot Ref · Dense UI Ref · 1-Sentence Brief → 4 Live Apps (`G = 100`)

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. MintLedger</strong> &nbsp;<code>Design Ref</code> &nbsp;<code>G = 100</code><br />
      <sub>Dark fintech payout dashboard · Desktop Web + Mobile H5 · React 19</sub><br /><br />
      <a href="https://wangjian-damon.github.io/sturdyui/mintledger/">
        <img src="./docs/assets/showcase/mintledger-overview.png" width="100%" alt="MintLedger live desktop dashboard" />
      </a><br /><br />
      <a href="https://wangjian-damon.github.io/sturdyui/mintledger/"><strong>Open Live App →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/mintledger-dashboard/README.md">Source</a>
    </td>
    <td width="50%" valign="top">
      <strong>2. EchoPod</strong> &nbsp;<code>Screenshot Ref</code> &nbsp;<code>G = 100</code><br />
      <sub>Warm editorial podcast queue, player & clip notes · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/echopod/">
          <img src="./docs/assets/showcase/echopod-discover.png" width="31%" alt="EchoPod Discover" />
          <img src="./docs/assets/showcase/echopod-player.png" width="31%" alt="EchoPod Player" />
          <img src="./docs/assets/showcase/echopod-clips.png" width="31%" alt="EchoPod Clips" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/echopod/"><strong>Open Live App →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/echopod-moodboard/README.md">Source</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. VoltGrid</strong> &nbsp;<code>Dense UI Ref</code> &nbsp;<code>G = 100</code><br />
      <sub>High-density EV fast-charging hub · 320pt narrow-safe · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/voltgrid/">
          <img src="./docs/assets/showcase/voltgrid-stations.png" width="31%" alt="VoltGrid Stations" />
          <img src="./docs/assets/showcase/voltgrid-charge.png" width="31%" alt="VoltGrid Live Charge" />
          <img src="./docs/assets/showcase/voltgrid-history.png" width="31%" alt="VoltGrid Energy History" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/voltgrid/"><strong>Open Live App →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/voltgrid-moodboard/README.md">Source</a>
    </td>
    <td width="50%" valign="top">
      <strong>4. PulseBill</strong> &nbsp;<code>1-Sentence Brief</code> &nbsp;<code>G = 100</code><br />
      <sub>Zero-Figma subscription & bill tracker · Apple Tactile · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/pulsebill/">
          <img src="./docs/assets/showcase/pulsebill-overview.png" width="31%" alt="PulseBill Overview" />
          <img src="./docs/assets/showcase/pulsebill-sheet.png" width="31%" alt="PulseBill Sheet" />
          <img src="./docs/assets/showcase/pulsebill-insights.png" width="31%" alt="PulseBill Insights" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/pulsebill/"><strong>Open Live App →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/pulsebill-zero-figma/README.md">Source</a>
    </td>
  </tr>
</table>

> **Originality Notice:** Reference modes extract **visual tokens & motion grammar only** (color polarity, typography scale, radii, choreography) into completely original products, code, and procedurally generated illustrations (`examples/*/scripts/render-*.mjs`). No third-party reference assets are redistributed.

<details>
<summary><strong>Watch the Real Automated Before → After Chaos Self-Healing Loop (GIF)</strong></summary>

<br />

<p align="center">
  <img src="./docs/assets/hero-chaos-demo.gif" width="100%" alt="Sturdy UI automated before and after chaos geometry verification and self-healing demo" />
</p>

</details>

---

## How the Anti-Oscillation Ratchet Works

Deterministic geometry & motion gates **always outrank subjective visual tweaks**. Any polish patch that drops geometry score (`G_new < G_prev`) or introduces a blocker is automatically rolled back.

```mermaid
flowchart LR
  A["4 Reference Inputs<br/>Figma · URL · Screenshot · 1 Sentence"] --> B["Contract Compiler<br/>DESIGN.md + MOTION.md<br/>64-bit dHash (node:sqlite)"]
  B --> C["AI Editor Builds App<br/>Claude Code · Cursor · Antigravity"]
  C --> D["4-Tier Browser Gate<br/>L1 WCAG · L1.5 15 AST<br/>L2 5-State Chaos · L3 SSIM"]
  D -->|"G < 95 or Blocker"| E["Pinpoint data-sturdy-loc<br/>Auto-Patch & Re-Verify"]
  E --> D
  D -->|"Visual Tweak Regresses"| F["Ratchet Auto-Rollback<br/>Lock Best Geometry State"]
  F --> G["Ship G = 100 App +<br/>Zero-CDN HTML Signoff"]
  D -->|"G = 100 · 0 Blockers"| G
```

---

## Who Is Sturdy UI For? Honest Boundaries & AI Model Guide

No silver-bullet hype — here is transparently what works out of the box today, where real boundaries sit, and how much AI model strength you actually need:

| Role / Starting Point | What Works Out of the Box Today | Current Honest Boundaries | Recommended Entry |
| :--- | :--- | :--- | :--- |
| **AI Vibe Coders**<br>*(Moodboard / URL / 1 Sentence)* | **85%–95% ship-ready**: locks palette, typography, radii & motion contracts automatically; `--device both` runs 5-state chaos checks and self-heals to `G = 100` | Multi-page IA and business rules absent from a single reference remain AI-inferred (logged in the Inference Ledger); bespoke illustrations/3D models can't be conjured from a blurry crop | `npx sturdyui export-contracts --name MyApp --moodboard ./ref.png --out-dir .` |
| **Frontend Engineers**<br>*(Figma/Lanhu & Brownfield Repos)* | **85%–90% fidelity + guardrails**: harvests existing components & CSS/LESS/Tailwind tokens; routes icons via 64-bit `dHash` (banning LLM hand-coded SVG paths); L3 SSIM heatmaps, Taro audits & live `parity` | Focused on visual fidelity, motion craft & layout resilience — not complex state machines, auth/API wiring, or custom map/chart canvases. Chromium Web/H5 is mature; deep native WeChat & iOS probes are on the roadmap | `npx sturdyui check ./dist --src ./src --device both --html signoff.html` |
| **Backend Developers**<br>*(Basic Frontend · Solo Shipping)* | **80%–90% pro frontend bar**: turns UI craft into a backend-native loop — strict contracts → automated CI-style gates → fix exact `file:line` diagnostics to green | Audits UI & motion hygiene rather than build tooling; complex Vite/Webpack conflicts, SSR hydration bugs, or native SDK bridges still need standard debugging | `npx sturdyui setup && npx sturdyui check ./dist --device both` |
| **PMs & UI Designers**<br>*(Prototypes & Visual Sign-Off)* | **Prototypes & live Studio sign-off**: 4 plain-language prompts build clickable prototypes; inspect 5-state chaos boxes, Ratchet trends & `DESIGN.md` tokens inside **Sturdy UI Studio** or a zero-CDN HTML board | Requires Node 20+ inside an AI editor/CLI; direct layout edits happen via `Fix Selected` / code rather than Figma drag handles | `npx sturdyui setup` + `sturdyui_open_studio` |

### Do You Need an Expensive Frontier Model?

**Short answer: No — Sturdy UI works as a deterministic exoskeleton that lowers reliance on frontier models for daily UI work.**

- **Fast / Mid Coding Models (Flash / Sonnet / Strong Open Models) → Daily Workhorse (`G = 100`)**: Token extraction, `dHash` icon routing, WebGL/choreography capture, and all 4 gates run deterministically locally. Models fix exact `file:line` diagnostics instead of guessing aesthetics, while the Ratchet blocks regressions.
- **Frontier Reasoning Models (Pro / Opus) → Creative Ceiling**: For multi-chapter 120fps scroll-choreography sites, complex Canvas/WebGL replication, or zero-Figma architecture from scratch, pairing a strong reasoning model with Sturdy UI's objective `parity` gates hits the highest fidelity in 2–3 iterations.

---

## How It Compares

| What Matters to Builders | **Sturdy UI** | Plain AI Prompts | Figma MCP | v0 / Bolt |
| :--- | :---: | :---: | :---: | :---: |
| **Start from Figma, Webpage URL, Screenshot, or 1 Sentence** | **All 4** | Unstructured | Figma only | Prompt / image |
| **One-Command Setup (Claude Code, Cursor & Antigravity)** | **Yes** (`npx sturdyui setup`) | N/A | Manual JSON | Cloud web UI |
| **Locked Visual & 120fps Motion Contracts** | **Yes** (`DESIGN.md` + `MOTION.md`) | Drifts into boilerplate | Reads tree only | Generic templates |
| **5-State Chaos Geometry + Auto-Rollback Ratchet** | **Yes** (real browser loop) | Manual spot & re-prompt | No | Manual re-prompts |
| **Web Apps + WeChat Mini Programs (Taro)** | **Yes** | Hit-or-miss | Manual | Web only |
| **100% Local & Free (MIT)** | **Yes** | Depends on IDE | Partial | Paid cloud SaaS |

---

## Quick FAQ

- **Do I need to know React, Vue, or CSS?** No — run `npx sturdyui setup` once and talk to Claude Code, Cursor, or Antigravity in plain English or Chinese.
- **What prerequisites do I need?** [Node.js 20+ (LTS)](https://nodejs.org/) and Chrome or Edge (automatically reused; Node 22.13+ enables built-in `node:sqlite` icon/baseline persistence with zero C++ compilation).
- **Can it build WeChat Mini Programs as well as Web Apps?** Yes — ask for a WeChat Mini Program (Taro) directly. See [`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md).
- **Does my code or design leave my machine?** Never. Everything runs 100% locally under the MIT license.

---

## Developers, CLI & Technical Architecture

<details>
<summary><strong>Manual MCP Config, CLI Commands, 12 MCP Tools (+ Studio App) &amp; 4 Prompts</strong></summary>

### Manual MCP Registration

- **Claude Code:** `claude mcp add sturdyui -- npx -y sturdyui mcp` (or `.mcp.json`)
- **Cursor:** `.cursor/mcp.json`
- **Antigravity:** `.agents/mcp_config.json`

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

### Direct CLI Commands

```bash
# Auto-configure Claude Code, Cursor & Antigravity + verify local readiness
npx sturdyui setup

# Verify Node >= 20, optional built-in node:sqlite (>= 22.13), and Chromium / system Chrome
npx sturdyui doctor

# Export locked DESIGN.md + MOTION.md contracts from a webpage URL, screenshot, or brief
npx sturdyui export-contracts --name MyApp --dialect h5-react --url https://example.com --brief "Studio dashboard" --out-dir ./my-app
npx sturdyui export-contracts --name MyApp --dialect h5-vue --moodboard ./ref.png --brief "Podcast player" --out-dir ./my-app
npx sturdyui export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --brief "Calm bill tracker" --out-dir ./my-app

# Run the 4-tier verification gate on Desktop + Mobile in one command (+ offline HTML board & PR Markdown)
npx sturdyui check ./dist --device both --src ./src --html ./.sturdyui-out/signoff-board.html --pr-comment ./.sturdyui-out/pr-comment.md

# Compare scroll choreography, GPU shaders, interactive states, micro-craft & ambient density against a reference URL
npx sturdyui parity --ref https://example.com --target http://127.0.0.1:4173 --device web --html ./.sturdyui-out/parity-report.html

# Export bundled SKILL.md into any repo (zero git clone)
npx sturdyui init-skill --target cursor
```

**12 Exposed MCP Tools (+ 4 App-Only Studio Tools):** `sturdyui_open_studio`, `sturdyui_check`, `sturdyui_export_design_contracts`, `sturdyui_compile_design_to_ir`, `sturdyui_harvest_project_profile`, `sturdyui_generate_target_code`, `sturdyui_verify_fast_loop`, `sturdyui_audit_motion_craft`, `sturdyui_audit_taro_static`, `sturdyui_generate_signoff_board`, `sturdyui_format_handoff_brief`, and `sturdyui_compare_choreography_parity`.

**4 Built-In MCP Prompts:** `build_from_webpage`, `build_from_screenshot`, `build_from_figma`, and `build_from_idea`.

</details>

<details>
<summary><strong>4-Tier Quality Gate, Built-In <code>node:sqlite</code> &amp; Strict Unidirectional DAG</strong></summary>

1. **4-Tier Production Quality Gate (`@sturdyui/verifiers-fast`)**
   - **Gate L1 · Intent Alignment + WCAG 2.1 + Runtime Hygiene**: Audits node completeness, CIEDE2000 color drift, typography/radius drift, WCAG 2.1 contrast, zero `console.error` / `pageerror` / failed HTTP assets, CLS (`<= 0.05`), broken `<img>`, and `IMAGE_CONTAINER_CLIP`.
   - **Gate L1.5 · Static & Runtime `MOTION.md` Physics Gate**: Runs 15 static AST/CSS rules (blocking `transition: all`, layout-property transitions, `scale(0)`, `linear` UI motion, unscoped `:hover`, missing `prefers-reduced-motion`, excessive durations, `no-hard-cut-overlay` bare `v-if` cuts, `no-raf-layout-thrash` / `no-raf-layout-write`, and Mini Program `touchmove` `setData`), plus runtime `<16px` mobile input checks and isolated click transition probes.
   - **Gate L2 · 5-State Chaos Geometry + Anti-Oscillation Ratchet**: Mutates live pages across `BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, and `NARROW_320PT`, asserting 7 geometric invariants with exact `data-sturdy-loc` source pointers and automatic rollback if any visual tweak drops geometry score.
   - **Gate L3 · Perceptual Pixel Audit + Zero-CDN Signoff Board**: Computes `8×8` Wang-Bovik SSIM, text-masked structural SSIM, `8×8×8` RGB histogram similarity, local media-region SSIM, diff heatmaps, and single-file `sturdyui-signoff-report.html`.
2. **Zero Native C++ Compilation**: Local persistence (64-bit icon `dHash` registry and brownfield baseline snapshots) uses Node.js `>= 22.13.0` built-in unflagged `node:sqlite` (`DatabaseSync`).
3. **Strict Unidirectional Dependency DAG**:
   - `@sturdyui/protocol` — zero internal dependencies; single Zod source of truth.
   - `@sturdyui/ingestors`, `@sturdyui/intent-compiler`, `@sturdyui/project-profiler`, `@sturdyui/verifiers-fast`, `@sturdyui/probes-host` — depend **only** on `@sturdyui/protocol`.
   - `sturdyui` (`packages/mcp-server`) — top-level CLI and MCP stdio orchestrator.

</details>

<details>
<summary><strong>Feature Maturity, Local Development &amp; Engineering Docs</strong></summary>

| Maturity | Capabilities | Notes |
| :--- | :--- | :--- |
| **Stable** | `sturdyui` & `@sturdyui/*` npm packages, `npx sturdyui setup`, **Sturdy UI Studio** (SEP-1865 Interactive MCP App), **PR Gate GitHub Action** (`action.yml` + `--pr-comment`), **268 built-in Lucide `dHash` icons**, Figma JSON/API + W3C DTCG + screenshot + live webpage URL style & choreography DNA extraction, `DESIGN.md` / `MOTION.md` synthesis, static motion & Taro auditors, Playwright Chromium 4-Tier Gate, `sturdyui check` & `parity` & `doctor` & `init-skill`, H5 WebKit probe, zero-CDN HTML signoff & parity boards, MCP stdio server (12 tools + 4 app-only tools + 4 prompts) | 100% deterministic offline test coverage |
| **Experimental** | Pure screenshot layout segmentation + `dHash`/`vtracer` icon extraction, WeChat Mini Program probe, iOS Simulator probe, optional LLM semantic pass (`STURDYUI_LLM_API_KEY`) | WeChat probe requires WeChat DevTools or a custom driver; iOS Simulator probe is macOS-only (`xcrun simctl` + `idb`) |
| **Planned** | Deeper native host probes (headless WeChat CI driver, live SwiftUI Dynamic Type, Android Compose), Tabler/SF Symbols icon packs, Figma Variables API & Style Dictionary v4 adapters | Tracked in [`ROADMAP.md`](./ROADMAP.md) |

```bash
git clone https://github.com/Wangjian-damon/sturdyui.git
cd sturdyui
pnpm install
npx playwright install chromium webkit
pnpm build && pnpm typecheck && pnpm test && pnpm doctor
```

| Document | Purpose |
| :--- | :--- |
| **[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)** | Full dataflow, algorithms, and CLI/MCP architecture |
| **[`docs/00-CONTEXT-AND-VISION.md`](./docs/00-CONTEXT-AND-VISION.md)** | Design rationale and architectural trade-offs |
| **[`AGENTS.md`](./AGENTS.md)** | Engineering constitution & repository guardrails |
| **[`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md)** | Bundled Agent Skill for Claude Code, Cursor, and Antigravity |
| **[`ROADMAP.md`](./ROADMAP.md)** | Completed milestones and public roadmap |
| **[`CONTRIBUTING.md`](./CONTRIBUTING.md)** | Local setup and contribution workflow |
| **[`LICENSE`](./LICENSE)** | MIT License |

</details>
