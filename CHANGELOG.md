# Changelog

All notable changes to Sturdy UI (`sturdyui` and `@sturdyui/*`) are documented in this file.

## [0.3.0] - 2026-12-30

### Added
- **Scroll Choreography DNA, Runtime GPU/Shader Interception & Safe Interactive State-Machine Probing (`@sturdyui/ingestors`)**:
  - Multi-depth sticky scroll choreography analysis (prioritizing motion-bearing DOM/Canvas/SVG/3D layers with frame-damped sampling) plus bounded CSS 3D, Houdini `@property`, `linear()` spring, and Canvas 2D blueprint extraction into `MOTION.md` Section 6.
  - Zero-side-effect `addInitScript` WebGL/WebGL2/WebGPU runtime shader & uniform interception (bypassing JS bundler minification and string obfuscation) plus external 3D/runtime asset sniffing (`.glb`, `.gltf`, `.hdr`, `.ktx2`, `.riv`, `.lottie`, `.splat`, 3D WASM).
  - Project-agnostic safe non-scroll interactive state-machine & WAAPI transition probing (tabs, theme/accent switches, disclosures, dialogs, segmented controls) with strict navigation/destructive-action guards.
- **Micro-Craft DNA & Ambient Motion Density Detection (`@sturdyui/protocol`, `@sturdyui/ingestors`)**:
  - Linear-time `extractMicroCraftDna()` capturing typography fullness (H1 weight, tracking, loaded font faces, variable font axes), `corner-shape: superellipse(...)` exponents + visual radius compensation factors, exponential inertia time constants ($\tau$), Gaussian proximity waves, M3 `border-radius` spring shape-morphs, and tonal dissolve durations.
  - Full-document `computeAmbientMotionDensity()` measuring live scroll-animated SVG `<path>` mutations, active scroll-mutating layers, organic `clip-path: path(...)` wavefronts, cross-chapter accent shifts, staggered split-letter parallax, and pointer parallax — eliminating presence-only false 100/100 scores.
- **Objective Cross-Webpage Choreography Parity & Offline Filmstrip Board (`sturdyui parity`, 11th MCP tool `sturdyui_compare_choreography_parity`)**:
  - Compares a reference webpage against a target implementation across rendering primitives, sticky choreography patterns, interactive state transitions, runtime GPU/3D assets, Micro-Craft fidelity, Ambient Background Density, and 96-frame scroll continuity telemetry (`p50`/`p95`, `CLS`, `hardJumps`).
  - Exports a zero-CDN single-file HTML Choreography Parity & Synchronized Key-Frame Filmstrip board (`@sturdyui/probes-host`) with strict base64 raster URI validation and HTML escaping.
- **Gate L1.5 rAF Reflow AST Guards (`@sturdyui/project-profiler`)**:
  - Added `no-raf-layout-thrash` and `no-raf-layout-write` Babel AST rules (15 static motion rules total) plus lossless `MOTION.md` Section 6 round-trip serialization/parsing.
- **Official One-Take 120fps Website (`examples/sturdyui-motion-site`) & GitHub Pages Promotion**:
  - Dogfooded vanilla HTML/CSS/ESM official homepage featuring bidirectional scrolling wave seams, 180-sample morphing organic backdrop forms, scroll-driven multi-skin organic `clip-path: path(...)` theme wavefronts, cross-chapter accent flow, equal-arc-length G2 curvature comb, interactive 4-role capability/boundary & AI model pairing guide (`#personas`), and bilingual `中文`/`EN` switcher.
  - Promoted to the GitHub Pages root homepage (`/`), with the 4-app interactive showcase gallery preserved at `/gallery/` and all direct demo paths unchanged.

### Changed
- Added transparent 4-role capability boundaries (AI Vibe Coders, Frontend Engineers, Backend Developers, PMs & UI Designers) and AI model pairing guidance to `README.md`, `README.zh-CN.md`, and the official website.
- Tuned `vitest.config.ts` worker pool limits (`1..3` local / `1..2` on CI) and `testTimeout` (`60000` local / `90000` on CI) to prevent parallel Playwright Chromium starvation on multi-core hosts and software-rendered CI runners.

## [0.2.0] - 2026-12-29

### Added
- **Zero-config AI editor onboarding (`npx sturdyui setup`)**:
  - Automatically configures MCP server entries and installs the bundled `SKILL.md` for Claude Code, Cursor, and Antigravity in one command with zero manual JSON editing (preserves custom user overrides unless `--force` is passed).
  - Registered MCP server-level `instructions` and 4 built-in plain-language starter prompts (`build_from_webpage`, `build_from_screenshot`, `build_from_figma`, `build_from_idea`) so non-frontend builders can start directly from a prompt without knowing CLI flags or CSS jargon.
- **Live Webpage Structural & Typography DNA (`--url` / `referenceUrl`)**:
  - `extractMoodboardVisualSeed` now captures live webpage URLs in headless Chromium (`--device web|mobile`) and extracts structural layout DNA (`WebpageLayoutDnaSchema`): layout archetype (`sidebar-dashboard`, `landing-sections`, `mobile-tab-app`, `split-workspace`, `card-feed`), sidebar/top-nav/bottom-tab detection (with viewport bounds & off-canvas drawer guards), responsive grid columns, H1/body typography scale, card & pill-button (`9999px` -> `999`) corner radii, and surface craft (`crisp-borders`, `soft-shadows`, `flat-minimal`).
  - `synthesizeDesignContract` weaves extracted structural DNA, custom fonts (ignoring bare browser default `Times`/`serif`), and card/button radii into locked `DESIGN.md` contracts while preserving Figma and brownfield repository authority.
- **One-shot Desktop + Mobile Verification (`--device mobile | web | both`)**:
  - `sturdyui check` and `sturdyui_check` now support `--device both` to verify Desktop Web (`1440×900`) and Mobile (`375×812`) in a single command with non-colliding `@web`/`@mobile` scenes and screenshots, plus a compact human-readable report by default (`--json` for raw JSON).
- **MintLedger React 19 + TypeScript Showcase**:
  - Added `examples/mintledger-dashboard` (dark fintech treasury dashboard) and upgraded the live GitHub Pages gallery to serve all 4 interactive demos with a verified `100`-score responsive homepage.

### Changed
- **Node.js 20 LTS Compatibility (`engines.node >= 20.0.0`)**:
  - Built-in `node:sqlite` (`DatabaseSync`) is now lazy-loaded on demand in `@sturdyui/ingestors` and `@sturdyui/verifiers-fast` (before any `mkdirSync`), allowing core workflows (`setup`, `doctor`, `export-contracts`, `check`, `mcp`) to run cleanly on Node 20 LTS while keeping zero third-party native C++ SQLite dependencies. Node `>= 22.13.0` enables optional local SQLite icon `dHash` indexing, legacy baseline diffing, and ratchet history persistence.
  - Added a zero-static-import CLI bin entrypoint (`dist/bin.js`) that renders friendly Node version guidance before evaluating downstream ESM modules.
  - Rewrote `README.md`, `README.zh-CN.md`, package READMEs, `SKILL.md`, hero GIF, and GitHub Social Preview around plain-language creator workflows.

## [0.1.1] - 2026-12-28

### Added
- **Offline / air-gapped intranet Chromium resolution (`STURDYUI_CHROMIUM_PATH` & system browser fallback)**:
  - `@sturdyui/verifiers-fast`, `@sturdyui/probes-host`, and `@sturdyui/ingestors` now honor an explicit `STURDYUI_CHROMIUM_PATH` executable override (failing fast with actionable diagnostics on invalid, directory, or non-executable paths) and automatically fall back to system-installed Google Chrome, Microsoft Edge, Chromium, or Brave across macOS, Windows, and Linux when Playwright Chromium binaries are not downloaded.
  - Added support for modern Playwright Linux cache layouts (`chrome-linux64/chrome` and `chrome-linux-arm64/chrome`) alongside legacy `chrome-linux/chrome`, numeric revision sorting, and headless-shell launch fallback.
  - `sturdyui doctor` now uses the unified resolver and reports `READY` when using `STURDYUI_CHROMIUM_PATH` or a system browser fallback.
- **Bundled Agent Skill & `sturdyui init-skill` CLI**:
  - Packaged `skills/sturdyui/SKILL.md` directly inside the `sturdyui` npm tarball so npm-only and intranet consumers need no git clone.
  - Added `sturdyui init-skill [--target agents|antigravity|cursor|claude] [--dir <projectDir>] [--out <filePath>] [--force] [--print]` with overwrite, directory, and missing-value protection.
- **Handoff Brief Inference Ledger (`inferredDecisions`)**:
  - Added `InferredDecisionItemSchema` and `targetPlatform: 'web'` in `@sturdyui/protocol`, rendered a prioritized "图外由 AI 补全的推断清单" review table in `formatHumanHandoffBriefMarkdown`, and updated `sturdyui_format_handoff_brief` + `SKILL.md` guidance.

## [0.1.0] - 2026-12-27

### Added
- Initial public release of all 7 packages (`sturdyui` and `@sturdyui/{protocol,intent-compiler,ingestors,project-profiler,verifiers-fast,probes-host}`):
  - Multi-source design ingestion (Figma JSON/API, W3C DTCG, Lanhu, pure screenshot + `node:sqlite` 64-bit `dHash` icon registry, and offline Moodboard Visual DNA).
  - Locked `DESIGN.md` + `MOTION.md` (SPEC v2.0) contract synthesis, brownfield AST harvesting, `data-sturdy-loc` Babel plugin, and static motion/Taro auditors.
  - 4-tier Playwright Chromium fast-loop quality gate (L1 intent/WCAG/runtime hygiene, L1.5 runtime motion + interactive click probes, L2 5-state chaos geometry + anti-oscillation Ratchet, L3 SSIM/diff heatmaps) and zero-CDN HTML signoff boards.
  - Unified CLI (`sturdyui check`, `sturdyui doctor`, etc.) and 10-tool stdio MCP server.
