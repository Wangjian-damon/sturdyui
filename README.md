English | [简体中文](./README.zh-CN.md)

# Sturdy UI

### Turn any Figma, webpage, screenshot, or idea into a real app — no frontend skills needed.

[![npm version](https://img.shields.io/npm/v/sturdyui.svg)](https://www.npmjs.com/package/sturdyui)
[![CI](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml/badge.svg)](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demos-Try%204%20Apps-0F172A.svg)](https://wangjian-damon.github.io/sturdyui/)
[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](./LICENSE)

If you use **Claude Code**, **Cursor**, or **Antigravity** to build apps — even as a PM, designer, founder, or backend developer — you've probably seen AI produce generic layouts or broken buttons you don't know how to describe or fix.

**Sturdy UI** plugs into your AI editor in one command. Give your AI any reference you already have (a Figma design, an existing website, a screenshot, or one sentence) and Sturdy UI makes sure the finished **Web App, Mini Program, or Mobile UI** actually matches your vision — automatically checking and fixing visual glitches in a real browser behind the scenes before showing it to you.

<p align="center">
  <img src="./docs/assets/hero-chaos-demo.gif" width="100%" alt="Sturdy UI overview: start from Figma, an existing webpage URL, any screenshot, or one sentence — tell your AI what you want, get real interactive Web Apps and Mini Programs that auto-fix broken layouts behind the scenes" />
</p>

---

## Start in 30 Seconds (2 Steps · Zero Manual Config)

### Step 1 — Run one command in your project folder

```bash
npx sturdyui setup
```

That's it. It automatically wires up **Claude Code**, **Cursor**, and **Antigravity** for you — no JSON files to edit, no extra downloads needed if you already have Chrome or Edge (works on [Node.js 20+ LTS](https://nodejs.org/)).

### Step 2 — Reopen your AI editor and type one plain sentence

No commands or CSS terms to memorize — just say what you want (or pick one of the 4 built-in MCP starter prompts):

```text
• Copy a website's style:   "Use Sturdy UI to match https://example.com and build my studio dashboard."
• Copy a screenshot's look: "Use Sturdy UI to extract the style from ./ref.png and build my podcast app."
• Build from Figma:         "Use Sturdy UI to build this Figma design as a working web app or Mini Program."
• Start from 1 sentence:    "Use Sturdy UI to design and build a calm personal bill-tracker app."
```

Your AI will lock the visual style, build the real runnable app, open it in a browser to catch overlapping text or cut-off buttons automatically, fix them on its own, and tell you how to preview your finished app.

---

## Four Ways to Start

| What You Have | What You Hand to Your AI | What You Get Back |
| :--- | :--- | :--- |
| **A Figma Design** | A Figma link or exported design file | A real, clickable Web App, WeChat Mini Program, or mobile screen matching your design 1:1 |
| **An Existing Website** | Any `https://...` URL you like the look of | Automatically captures the site's layout skeleton, typography, corner radius & colors, then builds your own original app in that style |
| **Any Screenshot** | A `.png` / `.jpg` screenshot or moodboard | Extracts the palette, contrast & layout rhythm into an original, polished app (zero ugly AI templates) |
| **Just One Sentence** | Plain description of your app idea | Picks a crafted visual & animation style automatically and builds a complete, working app from scratch |

---

## Real Apps Built With Sturdy UI (Click to Try)

All four apps below are **real, interactive apps** — not static mockups. Click any link to try them live in the **[Interactive Demo Gallery](https://wangjian-damon.github.io/sturdyui/)**:

### 1. MintLedger — Dark-Mode Studio Payout Dashboard *(Desktop + Mobile)*
> **[Try Live Demo](https://wangjian-damon.github.io/sturdyui/mintledger/)** · [`Source`](./examples/mintledger-dashboard/README.md) · *Built from a dark fintech visual reference*

<p align="center">
  <img src="./docs/assets/showcase/mintledger-overview.png" width="100%" alt="MintLedger dark-mode fintech dashboard overview" />
</p>

### 2. EchoPod — Podcast Queue, Chapter Player & Clip Notes
> **[Try Live Demo](https://wangjian-damon.github.io/sturdyui/echopod/)** · [`Source`](./examples/echopod-moodboard/README.md) · *Built from a light editorial screenshot*

| Discover | Chapter Player | Clip Notes |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/echopod-discover.png" width="240" alt="EchoPod Discover" /> | <img src="./docs/assets/showcase/echopod-player.png" width="240" alt="EchoPod Chapter Player" /> | <img src="./docs/assets/showcase/echopod-clips.png" width="240" alt="EchoPod Clip Notes" /> |

### 3. VoltGrid — EV Fast-Charging Hub & Live Session Manager
> **[Try Live Demo](https://wangjian-damon.github.io/sturdyui/voltgrid/)** · [`Source`](./examples/voltgrid-moodboard/README.md) · *Built from a clean utility screenshot*

| Stations | Live Charge | Energy History |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/voltgrid-stations.png" width="240" alt="VoltGrid Stations" /> | <img src="./docs/assets/showcase/voltgrid-charge.png" width="240" alt="VoltGrid Live Charge" /> | <img src="./docs/assets/showcase/voltgrid-history.png" width="240" alt="VoltGrid Energy History" /> |

### 4. PulseBill — Minimal Subscription & Bill Tracker
> **[Try Live Demo](https://wangjian-damon.github.io/sturdyui/pulsebill/)** · [`Source`](./examples/pulsebill-zero-figma/README.md) · *Built from one sentence — zero Figma files*

| Overview | Quick-Add Sheet | Insights & Budget |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/pulsebill-overview.png" width="240" alt="PulseBill Overview" /> | <img src="./docs/assets/showcase/pulsebill-sheet.png" width="240" alt="PulseBill Sheet" /> | <img src="./docs/assets/showcase/pulsebill-insights.png" width="240" alt="PulseBill Insights" /> |

> **Originality Notice:** Reference-style mode extracts **visual style only** (colors, dark/light polarity, corner radius, and motion feel) into completely original products, copy, code, and procedurally generated illustrations (`examples/*/scripts/render-*.mjs`). No third-party reference images are redistributed.

---

## Why Non-Frontend Builders Use Sturdy UI

- **No CSS or design vocabulary needed** — Instead of struggling to explain *"why does this look off?"*, Sturdy UI turns your reference into exact rules your AI actually follows.
- **No need to manually hunt for UI bugs** — Before handing the app back to you, Sturdy UI automatically opens it in a real browser, tests long text, empty lists, and tiny phone screens, and guides your AI to fix overlapping text, cut-off buttons, and clunky popups on its own.
- **4 built-in starter prompts** — Inside Claude Code, Cursor, or Antigravity, you can also select the built-in MCP prompts (`build_from_webpage`, `build_from_screenshot`, `build_from_figma`, `build_from_idea`) and just fill in your link or sentence.
- **100% local, private, and free** — Runs completely on your own computer under the MIT license. No account, no cloud upload, no subscription.

---

## Quick FAQ

- **Do I need to know React, Vue, or CSS?**
  No. Just run `npx sturdyui setup` once and talk to Claude Code, Cursor, or Antigravity in plain English or Chinese.
- **Which AI editors does it work with?**
  **Claude Code**, **Cursor**, and **Antigravity** (all configured automatically by `npx sturdyui setup`).
- **What do I need on my computer first?**
  [Node.js 20+ (LTS)](https://nodejs.org/) and a regular browser like Google Chrome or Microsoft Edge (Sturdy UI reuses your existing Chrome/Edge automatically if Playwright isn't installed; Node 22.13+ enables optional local SQLite icon/baseline persistence).
- **Can it build WeChat Mini Programs as well as Web Apps?**
  Yes — just tell your AI you want a WeChat Mini Program (Taro) or a Web App. See [`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md) for a full Figma-to-Mini-Program example.

---

## How It Compares

| What Matters to Builders | **Sturdy UI** | Plain AI Prompts | Figma MCP | v0 / Bolt |
| :--- | :---: | :---: | :---: | :---: |
| **Start from Figma, Webpage URL, Screenshot, or 1 Sentence** | **All 4** | Unstructured | Figma only | Prompt / image |
| **One-Command Setup for Claude Code, Cursor & Antigravity** | **Yes** (`npx sturdyui setup`) | N/A | Manual JSON | Cloud web UI |
| **Keeps Style & Smooth Animations Consistent** | **Yes** | Drifts into boilerplate | Reads tree only | Generic templates |
| **Auto-Checks & Fixes Broken Layouts Before You See Them** | **Yes** (automatic browser loop) | You spot & re-prompt | No | Manual re-prompts |
| **Web Apps + WeChat Mini Programs** | **Yes** | Hit-or-miss | Manual | Web only |
| **100% Local & Free (MIT)** | **Yes** | Depends on IDE | Partial | Paid cloud SaaS |

---

## For Developers & Power Users

<details>
<summary><strong>Manual MCP Config, Direct CLI Commands &amp; Built-In Prompts</strong></summary>

### Manual MCP Registration

If you prefer registering the MCP server yourself instead of running `npx sturdyui setup`:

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
# Auto-configure Claude Code, Cursor & Antigravity + check local readiness
npx sturdyui setup

# Verify Node >= 20, optional built-in node:sqlite (>= 22.13), and Chromium / system Chrome
npx sturdyui doctor

# Export locked DESIGN.md + MOTION.md contracts from a webpage URL, screenshot, or brief
npx sturdyui export-contracts --name MyApp --dialect h5-react --url https://example.com --brief "My studio dashboard" --out-dir ./my-app
npx sturdyui export-contracts --name MyApp --dialect h5-vue --moodboard ./ref.png --brief "My podcast player" --out-dir ./my-app
npx sturdyui export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --brief "Calm bill tracker" --out-dir ./my-app

# Run the 4-tier verification gate on Desktop + Mobile in one command (+ offline HTML report)
npx sturdyui check ./dist --device both --src ./src --html ./.sturdyui-out/signoff-board.html

# Export bundled SKILL.md into any repo (zero git clone)
npx sturdyui init-skill --target cursor
```

**10 Exposed MCP Tools:** `sturdyui_check`, `sturdyui_export_design_contracts`, `sturdyui_compile_design_to_ir`, `sturdyui_harvest_project_profile`, `sturdyui_generate_target_code`, `sturdyui_verify_fast_loop`, `sturdyui_audit_motion_craft`, `sturdyui_audit_taro_static`, `sturdyui_generate_signoff_board`, and `sturdyui_format_handoff_brief`.

**4 Built-In MCP Prompts:** `build_from_webpage`, `build_from_screenshot`, `build_from_figma`, and `build_from_idea`.

</details>

<details>
<summary><strong>Technical Architecture: 4-Tier Gate, Anti-Oscillation Ratchet, Built-in <code>node:sqlite</code> &amp; Strict DAG</strong></summary>

1. **4-Tier Production Quality Gate (`@sturdyui/verifiers-fast`)**
   - **Gate L1 · Intent Alignment + WCAG 2.1 + Runtime Hygiene**: Audits node completeness, CIEDE2000 color drift, typography/radius drift, WCAG 2.1 contrast, zero `console.error` / `pageerror` / failed HTTP assets, CLS (`<= 0.05`), broken `<img>`, and `IMAGE_CONTAINER_CLIP`.
   - **Gate L1.5 · Static & Runtime `MOTION.md` Physics Gate**: Runs 13 static AST/CSS rules (blocking `transition: all`, layout-property transitions, `scale(0)`, `linear` UI motion, unscoped `:hover`, missing `prefers-reduced-motion`, excessive durations, `no-hard-cut-overlay` bare `v-if` cuts, and Mini Program `touchmove` `setData`), plus runtime `<16px` mobile input checks and isolated click transition probes.
   - **Gate L2 · 5-State Chaos Geometry + Anti-Oscillation Ratchet**: Mutates live pages across `BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, and `NARROW_320PT`, asserting 7 geometric invariants with exact `data-sturdy-loc` source pointers and automatic rollback if any visual tweak drops geometry score.
   - **Gate L3 · Perceptual Pixel Audit + Zero-CDN Signoff Board**: Computes `8×8` Wang-Bovik SSIM, text-masked structural SSIM, `8×8×8` RGB histogram similarity, local media-region SSIM, diff heatmaps, and single-file `sturdyui-signoff-report.html`.
2. **Zero Native C++ Compilation**: Local persistence (64-bit icon `dHash` registry and brownfield baseline snapshots) uses Node.js `>= 22.13.0` built-in unflagged `node:sqlite` (`DatabaseSync`).
3. **Strict Unidirectional Dependency DAG**:
   - `@sturdyui/protocol` — zero internal dependencies; single Zod source of truth.
   - `@sturdyui/ingestors`, `@sturdyui/intent-compiler`, `@sturdyui/project-profiler`, `@sturdyui/verifiers-fast`, `@sturdyui/probes-host` — depend **only** on `@sturdyui/protocol`.
   - `sturdyui` (`packages/mcp-server`) — top-level CLI and MCP stdio orchestrator.

</details>

<details>
<summary><strong>Feature Maturity, Contributing &amp; Engineering Docs</strong></summary>

| Maturity | Capabilities | Notes |
| :--- | :--- | :--- |
| **Stable** | `sturdyui` & `@sturdyui/*` npm packages, `npx sturdyui setup`, Figma JSON/API + W3C DTCG + screenshot + live webpage URL style extraction, `DESIGN.md` / `MOTION.md` synthesis, static motion & Taro auditors, Playwright Chromium 4-Tier Gate, `sturdyui check` & `doctor` & `init-skill`, H5 WebKit probe, zero-CDN HTML signoff board, MCP stdio server (10 tools + 4 prompts) | 100% deterministic offline test coverage |
| **Experimental** | Pure screenshot layout segmentation + `dHash`/`vtracer` icon extraction, WeChat Mini Program probe, iOS Simulator probe, optional LLM semantic pass (`STURDYUI_LLM_API_KEY`) | WeChat probe requires WeChat DevTools or a custom driver; iOS Simulator probe is macOS-only (`xcrun simctl` + `idb`) |
| **Planned** | **Sturdy UI Studio** (Interactive MCP App, SEP-1865, v0.2), Next.js + Tailwind showcase, PR Gate GitHub Action | Tracked in [`ROADMAP.md`](./ROADMAP.md) |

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
