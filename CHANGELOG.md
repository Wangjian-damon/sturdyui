# Changelog

All notable changes to Sturdy UI (`sturdyui` and `@sturdyui/*`) are documented in this file.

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
