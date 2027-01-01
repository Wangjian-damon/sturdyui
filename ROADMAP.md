# Sturdy UI Roadmap

Sturdy UI is a project-agnostic UI design/motion contract compiler and dual-loop (headless fast-loop + real host probe) verification harness that ensures AI-generated UI survives real content.

---

## Completed Milestones

- [x] **M1 — `@sturdyui/protocol`: Core Contracts & JSON Schema Exports**
  - Strict Zod schemas for `RawVisualDocument`, `DesignIntentDocument`, `ProjectProfile`, `DesignContract`, `MotionContract`, `FastLoopReport`, `ProductionGateSummary`, `HostRenderSnapshot`, and `HumanHandoffBrief`.
  - Symmetric `z.input` / `z.output` types and JSON Schema export helpers.
- [x] **M2 — `@sturdyui/intent-compiler`: Color/Grid Quantization & Elastic UX Inference**
  - CIELAB `CIEDE2000` palette quantization, typography hierarchy clustering, and `4pt/8pt` grid snapping (`strict-system` & `artistic-freeform` modes).
  - Heuristic `ElasticUXContract` inference (anti-squish flex layouts, sticky-footer clearance, `44×44pt` touch targets, single/multi-line truncation) with optional `STURDYUI_LLM_*` semantic pass and offline deterministic fallback.
- [x] **M3 — `@sturdyui/ingestors`: Multi-Source Ingestion & Deterministic Asset Extraction**
  - Figma JSON & REST API, Lanhu annotation snapshots, pure screenshot segmentation, and Moodboard Visual DNA extraction.
  - Built-in `node:sqlite` 64-bit `dHash` icon registry (`@resvg/resvg-js` + `sharp`) with alpha cutout / optional `vtracer` vectorization (zero LLM-handwritten SVG paths).
- [x] **M4 — `@sturdyui/project-profiler`: Brownfield AST Harvesting, Contract Export & Dialect Codegen**
  - `ts-morph` component manifest harvester, CIELAB token snapping for CSS/LESS/SCSS/Tailwind, Babel `data-sturdy-loc` source-coordinate injection plugin.
  - `DESIGN.md` + `MOTION.md` contract synthesis (supporting Figma/Lanhu, Zero-Figma briefs, and Moodboard DNA) plus `h5-react`, `h5-vue`, `weapp-taro`, and `ios-swiftui` codegen & static Taro/Motion Craft auditors.
- [x] **M5 — `@sturdyui/verifiers-fast`: 4-Tier Fast-Loop Gate & Ratchet Convergence**
  - 5-state chaos mutation (`BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, `NARROW_320PT`), 7 deterministic geometry invariants, L1 runtime hygiene, L1.5 motion runtime + interactive click/gesture probes, L3 SSIM/diff heatmaps, `node:sqlite` legacy baseline regression differ, and anti-oscillation Ratchet orchestrator.
- [x] **M6 — `@sturdyui/probes-host` & `sturdyui` CLI / MCP Server**
  - H5 WebKit, WeChat Mini Program (`miniprogram-automator` + pluggable headless driver), and iOS Simulator (`xcrun simctl` + `idb`) host render probes.
  - Zero-CDN standalone `sturdyui-signoff-report.html` board and multi-scene signoff dashboard.
  - Unified `sturdyui` CLI and stdio MCP server with 10 tools (`sturdyui_*` + `sturdyui_check`).
- [x] **Sturdy UI v0.1 Open-Source Release**
  - One-shot `sturdyui check` (ephemeral static server + static motion audit + multi-scene 5-state chaos geometry + interactive probes + HTML signoff board) and `sturdyui doctor` environment diagnostics.
  - 4 public reference examples (`echopod-moodboard`, `voltgrid-moodboard`, `pulsebill-zero-figma`, `figma-h5-taro-paradigm`), official Agent Skill (`skills/sturdyui/SKILL.md`), CI workflow, and GitHub Pages interactive demo gallery.
- [x] **npm Registry Publishing (`sturdyui` & `@sturdyui/*` v0.1.0)**
  - Published all 7 packages (`sturdyui` and `@sturdyui/{protocol,intent-compiler,ingestors,project-profiler,verifiers-fast,probes-host}`) to npmjs.org, enabling zero-clone `npx sturdyui check`, `npx sturdyui doctor`, and `npx -y sturdyui mcp`.
- [x] **v0.1.1 — Intranet/Offline Readiness, Bundled Skill & Inference Ledger**
  - Added `STURDYUI_CHROMIUM_PATH` override, modern Linux Playwright cache resolution (`chrome-linux64`/`chrome-linux-arm64`), and automatic system Chrome/Edge/Chromium fallback across `@sturdyui/verifiers-fast`, `@sturdyui/probes-host`, `@sturdyui/ingestors`, and `sturdyui doctor`.
  - Bundled `skills/sturdyui/SKILL.md` directly inside the `sturdyui` npm package with `sturdyui init-skill` for zero-clone/intranet agent setup.
  - Added Handoff Brief Inference Ledger (`inferredDecisions` + `targetPlatform: 'web'`) in `@sturdyui/protocol`, `@sturdyui/probes-host`, and `sturdyui_format_handoff_brief`.
  - Published via automated GitHub Actions OIDC Trusted Publishing (`v0.1.1`).
- [x] **v0.2.0 — Creator-First Onboarding, Webpage Structural DNA, Multi-Device Gate & Node 20 LTS**
  - Added one-command `npx sturdyui setup` auto-configuring Claude Code, Cursor, and Antigravity (MCP + `SKILL.md`) plus MCP server instructions and 4 plain-language starter prompts.
  - Added live webpage URL structural, typography, and corner-radius DNA extraction (`WebpageLayoutDnaSchema`) woven directly into `DESIGN.md`.
  - Added one-shot `--device mobile | web | both` verification and human-readable CLI check reports.
  - Lazy-loaded built-in `node:sqlite` so core workflows run on Node.js 20 LTS (`>= 20.0.0`) with optional `>= 22.13.0` SQLite persistence.
  - Added the React 19 + TypeScript MintLedger dark fintech dashboard showcase (`examples/mintledger-dashboard`) to the GitHub Pages interactive gallery.
- [x] **v0.3.0 — Continuous Choreography DNA, Runtime GPU/Shader Hook, Micro-Craft & Ambient Density Parity Gate, Official One-Take Website**
  - Upgraded `@sturdyui/ingestors` with multi-depth sticky scroll choreography probing (96 prioritized motion nodes + 6-frame damping), bounded CSS/3D/spring/Canvas reference blueprint extraction, zero-side-effect `addInitScript` WebGL/WebGL2/WebGPU runtime shader & uniform interception (bypassing JS bundler obfuscation), 3D/runtime asset sniffing (`.glb/.gltf/.hdr/.ktx2/.riv/.lottie/.splat`/3D WASM), safe non-scroll interactive state-machine + WAAPI animation probing, **Micro-Craft DNA** (typography fullness, `superellipse` curvature + visual radius compensation, inertial damping $\tau$, Gaussian proximity, M3 shape-morph springs), and **Ambient Motion Density** (scroll-animated SVG paths, cross-chapter scroll accent shifts, organic `clip-path: path(...)` wavefronts, staggered letter parallax, pointer parallax).
  - Extended `@sturdyui/project-profiler` with Gate L1.5 Babel AST rules (`no-raf-layout-thrash`, `no-raf-layout-write`, 15 rules total) and lossless `MOTION.md` Section 6 blueprint/GPU/interaction/micro-craft/ambient-density round-trip sync.
  - Added objective cross-webpage `compareChoreographyParity()`, zero-CDN offline HTML Parity & Synchronized Key-Frame Filmstrip board (`@sturdyui/probes-host`), CLI `sturdyui parity`, and MCP tool `sturdyui_compare_choreography_parity` (11 MCP tools total).
  - Shipped the dogfooded one-take 120fps Sturdy UI official website (`examples/sturdyui-motion-site`) with bidirectional scrolling wave seams, 180-sample morphing organic backdrop forms, scroll-driven multi-skin organic `clip-path: path(...)` theme wavefronts, cross-chapter accent flow, equal-arc-length G2 curvature comb, split-letter parallax, and interactive 4-role/AI-model guidance — deployed as the GitHub Pages root homepage (`/`) alongside the 4-app gallery (`/gallery/`), validated at `100/100` static motion craft and `100/100 PASS` (`Ambient Density 100%`, `Micro-Craft 100%`, `CLS 0.0018`, `hardJumps = 0`) live parity against `FlClash/zh/`.
- [x] **v0.4.0 — Sturdy UI Studio (SEP-1865 MCP App), PR Gate GitHub Action & Built-In Lucide `dHash` Icon Pack**
  - Added SEP-1865 `ui://sturdyui/studio.html` (`text/html;profile=mcp-app`) zero-CDN self-contained Studio cockpit bundled with `@modelcontextprotocol/ext-apps`, wired to `sturdyui_open_studio` (`aux_pane` with `hideFloatingComposer: true` + `global` entrypoints), inline `sturdyui_check` rendering, and 4 app-only server tools (`sturdyui_studio_get_state`, `sturdyui_studio_get_scenario_shot`, `sturdyui_studio_run_check`, `sturdyui_studio_load_contracts`).
  - Extended `InvariantViolationSchema` with optional `boxPt` and `runFastLoopVerification()` with winning-round 5-state chaos screenshot capture (`BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, `NARROW_320PT`) for live proportional violation bounding-box overlays.
  - Built click-to-jump `data-sturdy-loc` source navigation (`com.google.antigravity/toggle-aux-pane` with clipboard fallback), selective fix dispatch (`app.sendMessage` / `app.updateModelContext` gated on host capabilities), Ratchet convergence SVG trend chart with persisted multi-run history, and interactive `DESIGN.md` / `MOTION.md` Contract Lab.
  - Added turnkey **PR Gate GitHub Action** (`action.yml`) + `formatPrGateMarkdown()` + `sturdyui check --pr-comment <path>` posting idempotent score tables (`<!-- sturdyui-pr-gate -->`) on pull requests and uploading standalone zero-CDN HTML signoff reports as workflow artifacts.
  - Bundled **268 precomputed ISC-licensed Lucide 64-bit `dHash` UI icons** inside `@sturdyui/ingestors` (`matchBuiltinLucideIcon()`, `AssetRegistry.seedBuiltinLucidePack()`, and automatic zero-config fallback inside `ingestScreenshot()` on both Node 20 LTS and Node 22.13+).
- [x] **v0.5.0 — Composable 6-Axis Aesthetic Engine, Contract-Driven Gate L1.6, Monochrome Studio & Multi-Skin Official Website**
  - Added symmetric `AestheticProfileSchema`, `AestheticPackSchema`, and `AestheticCraftAuditSummarySchema` in `@sturdyui/protocol` decoupling aesthetics into 6 orthogonal composable axes (`density`, `surfaceCraft`, `colorStrategy`, `geometryGrammar`, typographic tension + `tabular-nums`, and anti-slop `bannedPatterns`).
  - Shipped 6 diverse built-in packs (`linear-monochrome`, `apple-ceramic`, `swiss-editorial`, `stripe-luminous`, `wechat-utility`, `brutalist-studio`), portable custom JSON pack loading (`--aesthetic ./pack.json`), per-axis CLI/MCP mix-and-match overrides, reference-URL 6-axis auto-inference (`WebpageLayoutDna.inferredAesthetic`), and lossless `DESIGN.md` `## 7. Aesthetic Profile` round-trip parsing.
  - Built contract-driven **Gate L1.6 (`auditAestheticCraftRuntime`)** verifying live DOM/CSS compliance against each project's own declared `AestheticProfile` (`card-nesting-overflow`, `accent-area-overbudget`, `timid-display-scale`, `radius-grammar-mismatch`, `missing-tabular-nums`, `banned-emoji-icon`) with exact `data-sturdy-loc` & `boxPt` pointers.
  - Dogfooded 90/9/1 neutral monochrome craft onto **Sturdy UI Studio** with a live customizable surface switcher (`Linear` / `Ceramic` / `Swiss`) and 6-axis `AestheticProfile` Contract Lab panel.

---

## Upcoming Roadmap

- [ ] **Deeper Native Host Probes**
  - First-class headless WeChat Mini Program driver adapter and CI recipes.
  - Live SwiftUI / iOS Simulator accessibility-tree & Dynamic Type stress probes via `xcrun simctl` + `idb`.
  - Android Emulator / Jetpack Compose hierarchy & font-scaling probe.
- [ ] **Ecosystem & Extensibility**
  - Additional community icon `dHash` packs (Tabler, SF Symbols silhouettes) alongside the bundled Lucide pack.
  - Additional design token adapters (Figma Variables API, Style Dictionary v4, DTCG 2025 extensions).

---

## Verification Gate

Run the full repository gate at any time (Node.js `>= 20.0.0`, optional `>= 22.13.0` for built-in `node:sqlite`, pnpm `9.x`):

```bash
pnpm build && pnpm typecheck && pnpm test
pnpm doctor
```
