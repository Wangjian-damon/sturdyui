# @sturdyui/intent-compiler

Design-intent compiler, CIELAB/OKLab style quantizer, and elastic UX rule synthesizer for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)** (*AI-generated UI that survives real content*).

## Install

```bash
npm i @sturdyui/intent-compiler
```

Requires **Node.js `>= 22.13.0`**.

## Purpose

Compiles static `RawVisualDocument` trees into elastic `DesignIntentDocument` intermediate representations with quantized color palettes, snapped `4pt`/`8pt` spacing scales, inferred semantic roles, anti-squish flex/truncation/touch-target contracts, and an optional LLM semantic refinement pass with 100% offline deterministic fallback.

## Key Exports

- **Primary Entry:** `compileRawToDesignIntent`
- **Heuristic Elastic Compiler:** `compileHeuristicIntent`, `inferNodeLayout`, `inferSemanticRole`
- **Style & Grid Quantizer:** `buildQuantizedStyleSystem`, `quantizeSpacingValue`, `normalizeHexColor`
- **Optional Semantic Refinement:** `runLlmSemanticPass`, `refineSemanticRolesDeterministically`

## Example

```ts
import { compileRawToDesignIntent } from '@sturdyui/intent-compiler';
import type { RawVisualDocument } from '@sturdyui/protocol';

export async function compileDesign(rawDoc: RawVisualDocument) {
  return compileRawToDesignIntent(rawDoc, {
    quantizeMode: 'strict-system',
    spacingGridUnitPt: 4,
  });
}
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
