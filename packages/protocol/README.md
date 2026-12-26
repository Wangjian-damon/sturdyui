# @sturdyui/protocol

Zero-internal-dependency Zod schemas, TypeScript contracts, and JSON Schema exporters for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)** (*AI-generated UI that survives real content*).

## Install

```bash
npm i @sturdyui/protocol
```

Requires **Node.js `>= 22.13.0`**.

## Purpose

`@sturdyui/protocol` is the single source of truth for every cross-package contract in Sturdy UI. All ingestion, compilation, profiling, fast-loop verification, and host-probe modules validate inputs and outputs against these symmetric Zod schemas.

## Key Exports

- **Visual & Intent Contracts:** `RawVisualDocumentSchema`, `RawVisualNodeSchema`, `DesignIntentDocumentSchema`, `IntentNodeSchema`, `ElasticUXContractSchema`, `NodeLayoutSchema`, `NodeStyleSchema`, `SemanticRoleSchema`, `createDefaultElasticUX`
- **Design & Motion Contracts:** `DesignSystemContractSchema`, `MotionContractSchema`, `MoodboardVisualSeedSchema`, `DesignLanguageSchema`, `MotionToneSchema`
- **Project Profile Contracts:** `ProjectProfileSchema`, `ComponentManifestSchema`, `ProjectTokenMapSchema`, `TargetDialectSchema`, `HostWrapperConfigSchema`
- **Verification & Signoff Contracts:** `FastLoopReportSchema`, `ProductionGateSummarySchema`, `InvariantViolationSchema`, `ChaosScenarioSchema`, `GeometryBaselineSnapshotSchema`, `MotionCraftAuditSummarySchema`, `TaroStaticAuditSummarySchema`, `RuntimeHygieneSummarySchema`, `PixelPerceptualSummarySchema`, `HostRenderSnapshotSchema`, `HumanHandoffBriefSchema`, `computeGeometryScore`
- **JSON Schema Exporter:** `exportProtocolJsonSchemas`

## Example

```ts
import {
  DesignIntentDocumentSchema,
  computeGeometryScore,
  exportProtocolJsonSchemas,
} from '@sturdyui/protocol';

const schemas = exportProtocolJsonSchemas();
console.log(Object.keys(schemas));

const score = computeGeometryScore([]);
console.log(score); // 100
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
