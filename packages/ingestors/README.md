# @sturdyui/ingestors

Multi-source design ingestors (Figma JSON/API, W3C DTCG tokens, Lanhu snapshots, pure screenshots, and Moodboard Visual DNA) plus a native `node:sqlite` 64-bit `dHash` icon registry for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)**.

## Install

```bash
npm i @sturdyui/ingestors
```

Requires **Node.js `>= 20.0.0`** (Node `>= 22.13.0` enables optional built-in unflagged `node:sqlite` for the `AssetRegistry` icon dHash store — zero `node-gyp` native SQLite bindings).

## Purpose

Normalizes heterogeneous design sources into `@sturdyui/protocol`'s `RawVisualDocument` or `MoodboardVisualSeed` with deterministic asset extraction (`sharp`, `@resvg/resvg-js`, `dHash` matching, alpha cutout, and optional `vtracer` vectorization — never LLM-handwritten SVG `<path>` strings).

## Key Exports

- **Unified Entry:** `ingestDesignSource`
- **Figma & DTCG:** `ingestFigmaJson`, `ingestFigmaApi`, `mapFigmaNodeToRawVisualDocument`, `parseW3cDtcgTokens`
- **Lanhu & Screenshot Segmentation:** `ingestLanhu`, `parseLanhuHtmlSnapshot`, `ingestScreenshot`, `detectScreenshotEdgesAndRegions`, `snapBoxToPhysicalEdges`, `generateCoordinateGridOverlay`
- **Moodboard Visual DNA (Mode 3):** `extractMoodboardVisualSeed`
- **Deterministic Icon & Asset Tooling:** `AssetRegistry`, `computeImageDHashHex`, `computeSvgDHashHex`, `computeHammingDistance`, `extractTransparentIconPng`, `auditAssetTransparency`, `cssColorToHex`

## Example

```ts
import { extractMoodboardVisualSeed } from '@sturdyui/ingestors';

const seed = await extractMoodboardVisualSeed('./reference-moodboard.png');
console.log(seed.surfacePolarity, seed.suggestedAccentHex, seed.recommendedMotionPreset);
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
