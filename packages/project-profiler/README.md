# @sturdyui/project-profiler

Brownfield AST component harvester, `DESIGN.md` / `MOTION.md` contract synthesizer & parser, multi-dialect codegen, Babel `data-sturdy-loc` source-coordinate injector, and static Motion Craft / Taro auditors for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)**.

## Install

```bash
npm i @sturdyui/project-profiler
```

Requires **Node.js `>= 20.0.0`**.

## Purpose

Grounds AI code generation in your real codebase and locked design/motion contracts:
- Harvests existing React/Vue/Taro components (`ts-morph`) and CSS/LESS/SCSS/Tailwind tokens with CIELAB perceptual snapping.
- Synthesizes and parses `DESIGN.md` + `MOTION.md` contracts across Figma, Zero-Figma Brief (`apple-tactile`, `wechat-utility`, `linear-craft`, `editorial-warm`), and Moodboard DNA workflows.
- Audits source code offline against 15 `MOTION.md` craft rules (including `no-raf-layout-thrash` and `no-raf-layout-write`) and Taro Mini Program static compatibility rules.

## Key Exports

- **Brownfield Harvesting:** `harvestProjectProfile`, `harvestComponentManifest`, `harvestProjectTokens`, `snapColorToToken`, `snapNumericToToken`
- **Design & Motion Contracts:** `synthesizeDesignContract`, `writeProjectDesignContracts`, `discoverProjectContracts`, `parseDesignMarkdown`, `parseMotionMarkdown`, `renderDesignMarkdown`, `renderMotionMarkdown`, `createDefaultMotionContract`, `inferDesignArchetypeFromBrief`, `getDefaultMotionPresetForArchetype`, `DESIGN_ARCHETYPE_IDS`
- **Static Auditors:** `auditMotionCraft`, `auditTaroCompatibility`
- **Source Tracking & Codegen:** `createSourceLocBabelPlugin`, `transformJsxWithSourceLoc`, `synthesizeDialectCode`

## Example

```ts
import { auditMotionCraft, createDefaultMotionContract } from '@sturdyui/project-profiler';

const report = auditMotionCraft(
  [{ relativePath: 'src/Modal.vue', content: '<style>.card { transition: all 0.3s linear; }</style>' }],
  { motionContract: createDefaultMotionContract('apple') }
);
console.log(report.summary.craftScore, report.violations.length);
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
