# Changelog

All notable changes to Sturdy UI (`sturdyui` and `@sturdyui/*`) are documented in this file.

## [0.5.0] - 2027-01-01

### Added
- **Customizable 6-Axis Aesthetic Engine (`@sturdyui/protocol`, `@sturdyui/project-profiler`)**:
  - Added symmetric Zod contracts (`AestheticProfileSchema`, `AestheticPackSchema`, `AestheticCraftAuditSummarySchema`), `AESTHETIC_CRAFT_VIOLATION` rule ID, and JSON Schema exports (`AestheticProfile`, `AestheticPack`, `AestheticCraftAuditSummary`), plus optional `aestheticScore` and `aestheticAudit` telemetry on `StudioSceneSnapshotSchema`.
  - Shipped 6 distinct built-in aesthetic packs (`linear-monochrome`, `apple-ceramic`, `swiss-editorial`, `stripe-luminous`, `wechat-utility`, `brutalist-studio`), single-axis composition (`composeAestheticProfile()`), and workspace-confined portable JSON pack loading (`loadAestheticPackFile()` with lexical + `realpathSync` containment, `.json` validation, 256 KB cap, and sanitized parse errors).
  - Added lossless `DESIGN.md` `## 7. Aesthetic Profile (Gate L1.6 Contract)` serialization and round-trip parsing, aligning explicit aesthetic pack polarity with fallback archetype & moodboard surface tokens.
- **Reference-URL 6-Axis Aesthetic Auto-Inference (`@sturdyui/ingestors`)**:
  - `extractMoodboardVisualSeed()` now infers `WebpageLayoutDna.inferredAesthetic` directly from live reference webpages with CSS Color 4 (`oklch`/`color(srgb ...)`) canvas fallback, nested chromatic block deduplication, border alpha detection, and genuine `0px` sharp-corner preservation.
- **Contract-Driven Gate L1.6 Runtime Aesthetic Craft Auditor (`@sturdyui/verifiers-fast`)**:
  - Added `auditAestheticCraftRuntime()` evaluating 6 deterministic DOM/CSS rules against each project's own declared `AestheticProfile` (`card-nesting-overflow`, `accent-area-overbudget`, `timid-display-scale`, `radius-grammar-mismatch`, `missing-tabular-nums`, `banned-emoji-icon`), while preserving the anti-oscillation Ratchet Iron Law (Gate L2 Geometry `G >= 95` & `0 blockers` strictly outranks Gate L1.6 and VLM).
- **CLI / MCP Customization Flags & PR Gate L1.6 Reporting (`sturdyui`)**:
  - Added `--aesthetic <preset|path.json>`, single-axis override flags (`--density`, `--surface-craft`, `--color-strategy`, `--geometry-grammar`, `--max-accent-pct`, `--max-card-nesting`, `--min-display-ratio`, `--max-radius`), `--out` alias for `--out-dir`, `--aesthetic-gate`, and `--strict-aesthetic` across CLI (`export-contracts`, `check`), MCP (`sturdyui_export_design_contracts`, `sturdyui_check`, `sturdyui_open_studio`, `sturdyui_studio_run_check`), and `formatPrGateMarkdown()`.
- **90/9/1 Monochrome Sturdy UI Studio Redesign & Live Multi-Skin Official Website**:
  - Redesigned Sturdy UI Studio (`dist/studio-app.html`) with restrained 90/9/1 neutral surfaces, WCAG AA/AAA dark & light contrast, 6-axis `AestheticProfile` Contract Lab cards, and a live `Linear | Ceramic | Swiss` surface switcher.
  - Upgraded the 120fps official website (`examples/sturdyui-motion-site`) with a live 4-pack 6-axis aesthetic engine (`Linear Monochrome`, `Apple Ceramic`, `Swiss Editorial`, `Emerald Signature`), zero-FOUC persistence, cross-tab sync, Forced Colors Mode accessibility, and a dedicated `#aesthetic` + Studio MCP App showcase chapter.

## [0.4.0] - 2026-12-31

### Added
- **Sturdy UI Studio — Interactive SEP-1865 MCP App (`@sturdyui/protocol`, `@sturdyui/verifiers-fast`, `sturdyui`)**:
  - Bundled zero-CDN single-file Studio cockpit (`dist/studio-app.html`, served via `ui://sturdyui/studio.html`, MIME `text/html;profile=mcp-app`) using `@modelcontextprotocol/ext-apps`, with `prefersBorder: false` and `permissions.clipboardWrite`.
  - Registered model-facing & side-pane/global entrypoint `sturdyui_open_studio` (`aux_pane` with `hideFloatingComposer: true` + `global`), inline UI metadata on `sturdyui_check`, and 4 app-only tools (`visibility: ['app']`: `sturdyui_studio_get_state`, `sturdyui_studio_get_scenario_shot`, `sturdyui_studio_run_check`, `sturdyui_studio_load_contracts`).
  - Added document-origin `boxPt` coordinates across all 7 geometry invariants and winning-round 5-state chaos screenshot capture (`BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, `NARROW_320PT`) with automatic `sharp` compression (`< 480 KB` raw) to stay strictly under SEP-1865's 1 MiB `CallToolResult` cap.
  - Built 3 interactive Studio views: **Chaos Inspector** (5-state switcher, proportional clipped violation bounding-box overlays aligned with finding indices, `com.google.antigravity/toggle-aux-pane` click-to-jump `data-sturdy-loc` source navigation, and capability-gated `Fix Selected` / `Attach Context` dispatch), **Ratchet Trend** (multi-run convergence SVG chart with `G >= 95` line & rollback markers), and **Contract Lab** (`DESIGN.md` color swatches + typography scale and `MOTION.md` tempo bars + live easing curve replay respecting `prefers-reduced-motion`).
  - Hardened Studio path and client security with `realpathSync` symlink containment, null-byte rejection, PNG magic-byte verification, workspace-confined contract resolution, shot-session pruning (latest 10 runs), and strict client-side PNG data-URL / hex / easing allowlists.
- **Turnkey PR Gate GitHub Action (`action.yml`, `formatPrGateMarkdown`, `--pr-comment`)**:
  - Added composite root `action.yml` (`uses: Wangjian-damon/sturdyui@v0.4.0`) passing all user inputs strictly through `env:` (zero raw `${{ inputs.* }}` shell interpolation), posting/updating idempotent PR score tables (`<!-- sturdyui-pr-gate -->`) via `actions/github-script@v7`, and uploading standalone zero-CDN HTML signoff boards via `actions/upload-artifact@v4`.
  - Added `formatPrGateMarkdown()` and `sturdyui check --pr-comment <path>` (`--artifact-name`, `--commit-sha`, `--workflow-url`) emitting blocker-first collapsible findings tables with escaped Markdown cells.
- **Built-In 268-Icon Lucide 64-Bit `dHash` Pack (`@sturdyui/ingestors`)**:
  - Precomputed 268 visually distinct ISC-licensed Lucide UI icons (`packages/ingestors/src/data/lucide-dhash-pack.json`, ~59.8 KB) using `@resvg/resvg-js` + `sharp`.
  - Added `matchBuiltinLucideIcon()`, `listBuiltinLucideIcons()`, `getBuiltinLucidePackInfo()`, `renderBuiltinLucideSvg()` (works purely in-memory on Node 20 LTS and Node 22+), `AssetRegistry.seedBuiltinLucidePack()`, and automatic zero-config Lucide matching inside `ingestScreenshot()` (`useBuiltinIconPack`, default `true`, while still prioritizing custom project icon registries first).
- **Protocol JSON Schema Exports**:
  - Added `StudioSession` and `StudioContractsPayload` to `exportProtocolJsonSchemas()`.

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
