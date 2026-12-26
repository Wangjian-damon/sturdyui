# Figma + H5/Taro 4-Tier Production Quality Gate Paradigm

End-to-end runnable showcase demonstrating the full **Sturdy UI** closed loop on a real Figma order-repayment design (`fixtures/designs/sample-order-detail-raw-tree.json`) targeting a brownfield H5 / Taro Mini Program repository (`fixtures/legacy-mini-project`).

## What This Demo Runs (100% Offline & Deterministic)

1. **Design Intent Compilation (`@sturdyui/intent-compiler`)**: Compiles Figma raw JSON into an elastic `DesignIntentDocument` (CIEDE2000 palette quantization, 4pt spacing grid snap, anti-squeeze row rules, sticky-footer safe-area compensation).
2. **Brownfield Harvest & Dual-Dialect Codegen (`@sturdyui/project-profiler`)**: Harvests `fixtures/legacy-mini-project` (reusing `ActionCard` and snapping `@brand-primary`, `@bg-card`, `@radius-card` tokens) and synthesizes both **`h5-react`** and **`weapp-taro`** code bundles.
3. **Taro Static Compatibility Audit (`auditTaroCompatibility`)**: Audits the generated `weapp-taro` bundle (verified 0 blockers) vs. a broken Taro sample containing Mini Program CSS/layout traps.
4. **4-Tier Production Quality Gate (`@sturdyui/verifiers-fast`)** executed on both a **PASS** elastic page and a **FAIL** regression page:
   - **Gate L1**: Intent Alignment (node completeness, CIELAB ΔE00 color drift, font/radius drift, WCAG 2.1 contrast) + Runtime Hygiene (`console.error`, `pageerror`, broken `<img>`, failed HTTP assets, CLS).
   - **Gate L2**: 5-State Chaos Geometry (`BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, `NARROW_320PT`) with exact `data-sturdy-loc` attribution.
   - **Gate L3**: Playwright Pixel Perceptual Audit (anti-aliasing tolerant diff ratio, 8x8 Wang-Bovik SSIM, Text-Masked Structural SSIM, 8x8x8 RGB histogram cosine similarity, and high-visibility red/magenta diff heatmap PNG).
5. **Host Mobile WebKit Probe & 4-Column Signoff Dashboard (`@sturdyui/probes-host`)**: Captures mobile `BASELINE` & `LONG_3X_STRESS` renders and writes two zero-CDN single-file interactive HTML reports:
   - `out/pass-signoff-report.html`
   - `out/fail-signoff-report.html`

## Run

```bash
pnpm build
node examples/figma-h5-taro-paradigm/run-paradigm.mjs
```

You can also inspect individual steps via the `sturdyui` CLI (`node packages/mcp-server/dist/index.js --help`).
