# @sturdyui/verifiers-fast

Playwright Chromium 4-tier fast-loop verification engine and anti-oscillation Ratchet orchestrator for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)** (*AI-generated UI that survives real content*).

## Install

```bash
npm i @sturdyui/verifiers-fast
npx playwright install chromium
```

Requires **Node.js `>= 20.0.0`** (Node `>= 22.13.0` enables optional built-in unflagged `node:sqlite` for brownfield geometry baseline snapshots and ratchet history logs — zero `node-gyp` native SQLite bindings).

## Purpose

Executes deterministic headless Chromium verification gates before UI ships:
- **Gate L1:** Design-intent alignment (CIEDE2000, WCAG 2.1 contrast) + runtime hygiene (`console.error`, `pageerror`, HTTP `>= 400`, CLS, broken `<img>`, `IMAGE_CONTAINER_CLIP`).
- **Gate L1.5:** Runtime `MOTION.md` & `prefers-reduced-motion` audit, iOS `<input>` `>= 16px` check, and isolated interactive click/gesture probes.
- **Gate L2:** 5-state chaos mutation (`BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, `NARROW_320PT`), 7 relational geometry invariants with `data-sturdy-loc` attribution, `node:sqlite` legacy baseline diffing, and anti-oscillation Ratchet convergence.
- **Gate L3:** `8×8` SSIM, text-masked structural SSIM, shift-tolerant local media-region SSIM, and high-visibility diff heatmaps.

## Key Exports

- **Primary Entry:** `runFastLoopVerification`
- **Chaos & Geometry Invariants:** `ALL_CHAOS_SCENARIOS`, `applyChaosScenarioToPage`, `auditPageGeometry`, `capturePageGeometryNodes`, `mutateTextForScenario`, `mutatePayloadForScenario`, `registerChaosApiRoute`
- **Intent, Hygiene & Motion Auditors:** `auditIntentAlignment`, `attachRuntimeHygieneMonitor`, `auditMotionCraftRuntime`, `runMotionInteractionProbes`
- **Perceptual Pixel Diff:** `compareScreenshotsPerceptually`, `collectTextMaskBoxes`, `collectMediaRegionBoxes`
- **Ratchet & SQLite Baselines:** `runRatchetConvergence`, `GeometryBaselineStore`, `diffAgainstGeometryBaseline`, `launchHeadlessChromium`

## Example

```ts
import { runFastLoopVerification } from '@sturdyui/verifiers-fast';

const report = await runFastLoopVerification({
  targetUrlOrFilePath: 'http://127.0.0.1:4173/',
  viewportPt: { width: 375, height: 812 },
});

console.log(report.passed, report.finalGeometryScore, report.violations.length);
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
