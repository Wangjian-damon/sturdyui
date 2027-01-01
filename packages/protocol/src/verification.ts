import { z } from 'zod';
import { AestheticCraftAuditSummarySchema } from './aesthetic';
import { MotionCraftAuditSummarySchema } from './design-motion';
import { BoundingBoxPtSchema } from './raw-visual';

export const ChaosScenarioSchema = z.enum([
  'BASELINE',
  'EMPTY_STATE',
  'SHORT_2CHAR',
  'LONG_3X_STRESS',
  'NARROW_320PT',
]);
export type ChaosScenario = z.infer<typeof ChaosScenarioSchema>;

export const ViolationRuleIdSchema = z.enum([
  'HORIZONTAL_VIEWPORT_BLEED',
  'UNHANDLED_TEXT_CLIP',
  'AABB_SIBLING_COLLISION',
  'COLLINEARITY_DRIFT',
  'RHYTHM_HIERARCHY_INVERTED',
  'CONTRAST_OR_SCALE_BROKEN',
  'FIXED_FOOTER_OCCLUSION',
  'TOUCH_TARGET_UNDERSIZED',
  'LEGACY_BASELINE_REGRESSION',
  'INTENT_NODE_MISSING',
  'INTENT_STYLE_DRIFT',
  'RUNTIME_CONSOLE_OR_PAGE_ERROR',
  'RUNTIME_CLS_EXCEEDED',
  'BROKEN_MEDIA_OR_NETWORK_ASSET',
  'IMAGE_CONTAINER_CLIP',
  'PIXEL_PERCEPTUAL_DRIFT',
  'TARO_STATIC_INCOMPATIBLE',
  'MOTION_CRAFT_VIOLATION',
  'AESTHETIC_CRAFT_VIOLATION',
]);
export type ViolationRuleId = z.infer<typeof ViolationRuleIdSchema>;

export const InvariantViolationSchema = z.object({
  ruleId: ViolationRuleIdSchema,
  severity: z.enum(['blocker', 'warning']),
  scenario: ChaosScenarioSchema,
  intentNodeId: z.string().optional(),
  sourceLoc: z.string().optional(),
  selector: z.string().optional(),
  boxPt: BoundingBoxPtSchema.optional(),
  measuredValue: z.string(),
  expectedConstraint: z.string(),
  suggestedFixHint: z.string(),
});
export type InvariantViolation = z.infer<typeof InvariantViolationSchema>;

export const GeometryBaselineNodeSchema = z.object({
  nodeKey: z.string().min(1),
  sourceLoc: z.string().optional(),
  boxPt: BoundingBoxPtSchema,
});
export type GeometryBaselineNode = z.infer<typeof GeometryBaselineNodeSchema>;

export const GeometryBaselineSnapshotSchema = z.object({
  routeId: z.string().min(1),
  capturedAtIso: z.string(),
  viewportPt: z.object({ width: z.number().positive(), height: z.number().positive() }),
  nodes: z.array(GeometryBaselineNodeSchema),
});
export type GeometryBaselineSnapshot = z.infer<typeof GeometryBaselineSnapshotSchema>;

export const RatchetIterationRecordSchema = z.object({
  round: z.number().int().positive(),
  geometryScore: z.number().min(0).max(100),
  blockerCount: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
  vlmInvoked: z.boolean(),
  actionTaken: z.enum(['accepted', 'rolled-back', 'converged-exit', 'max-rounds-exit']),
  notes: z.string().optional(),
});
export type RatchetIterationRecord = z.infer<typeof RatchetIterationRecordSchema>;

export const RuntimeHygieneSummarySchema = z.object({
  consoleErrorCount: z.number().int().nonnegative(),
  pageErrorCount: z.number().int().nonnegative(),
  brokenImageCount: z.number().int().nonnegative(),
  clippedImageCount: z.number().int().nonnegative().optional(),
  failedRequestCount: z.number().int().nonnegative(),
  clsScore: z.number().nonnegative(),
  passed: z.boolean(),
  details: z.array(z.string()),
});
export type RuntimeHygieneSummary = z.infer<typeof RuntimeHygieneSummarySchema>;

export const PixelPerceptualSummarySchema = z.object({
  mode: z.enum(['design-reference-masked', 'baseline-regression']),
  referenceImagePath: z.string().min(1),
  actualScreenshotPath: z.string().min(1).optional(),
  diffHeatmapPath: z.string().optional(),
  ssimScore: z.number().min(0).max(1),
  maskedSsimScore: z.number().min(0).max(1).optional(),
  worstRegionSsimScore: z.number().min(0).max(1).optional(),
  pixelDiffRatio: z.number().min(0).max(1),
  colorSimilarity: z.number().min(0).max(1),
  passed: z.boolean(),
});
export type PixelPerceptualSummary = z.infer<typeof PixelPerceptualSummarySchema>;

export const TaroStaticAuditSummarySchema = z.object({
  filesScanned: z.number().int().nonnegative(),
  issueCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  passed: z.boolean(),
});
export type TaroStaticAuditSummary = z.infer<typeof TaroStaticAuditSummarySchema>;

export const AssetTransparencyRiskSchema = z.enum([
  'high-risk-opaque-sticker',
  'opaque-backdrop',
  'transparent-ok',
]);
export type AssetTransparencyRisk = z.infer<typeof AssetTransparencyRiskSchema>;

export const AssetTransparencyItemSchema = z.object({
  relativePath: z.string().min(1),
  format: z.string().min(1),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  transparentPct: z.number().min(0).max(100),
  cornerHex: z.string().min(1),
  cornerUniformityMaxDist: z.number().nonnegative(),
  hasCompanionSvg: z.boolean(),
  risk: AssetTransparencyRiskSchema,
  recommendation: z.string(),
});
export type AssetTransparencyItem = z.infer<typeof AssetTransparencyItemSchema>;

export const AssetTransparencyAuditResultSchema = z.object({
  assetsRoot: z.string().min(1),
  totalAssets: z.number().int().nonnegative(),
  rasterPngOrWebpCount: z.number().int().nonnegative(),
  opaquePngOrWebpCount: z.number().int().nonnegative(),
  highRiskStickerCount: z.number().int().nonnegative(),
  svgCount: z.number().int().nonnegative(),
  items: z.array(AssetTransparencyItemSchema),
});
export type AssetTransparencyAuditResult = z.infer<
  typeof AssetTransparencyAuditResultSchema
>;

export const HumanDecisionReasonSchema = z.enum([
  'product-vs-design-diff',
  'host-chrome-diff',
  'device-ergonomics-check',
  'gate-blocked-escalation',
  'inferred-assumption-review',
]);
export type HumanDecisionReason = z.infer<typeof HumanDecisionReasonSchema>;

export const HumanDecisionItemSchema = z.object({
  id: z.string().min(1),
  area: z.string().min(1),
  question: z.string().min(1),
  recommendation: z.string().min(1),
  reason: HumanDecisionReasonSchema,
});
export type HumanDecisionItem = z.infer<typeof HumanDecisionItemSchema>;

export const InferredDecisionCategorySchema = z.enum([
  'typography',
  'color-surface',
  'layout-breakpoint',
  'state-edge',
  'interaction-motion',
  'accessibility',
  'scope-addition',
  'copy-data',
]);
export type InferredDecisionCategory = z.infer<
  typeof InferredDecisionCategorySchema
>;

export const InferredDecisionSourceSchema = z.enum([
  'moodboard-dna',
  'design-contract',
  'motion-contract',
  'gate-self-heal',
  'agent-assumption',
  'platform-convention',
]);
export type InferredDecisionSource = z.infer<
  typeof InferredDecisionSourceSchema
>;

export const InferredDecisionConfidenceSchema = z.enum([
  'high',
  'medium',
  'low',
]);
export type InferredDecisionConfidence = z.infer<
  typeof InferredDecisionConfidenceSchema
>;

export const InferredDecisionItemSchema = z.object({
  id: z.string().min(1),
  category: InferredDecisionCategorySchema,
  decision: z.string().min(1),
  basis: z.string().min(1),
  source: InferredDecisionSourceSchema,
  confidence: InferredDecisionConfidenceSchema,
  needsConfirmation: z.boolean().optional(),
  sourceLoc: z.string().min(1).optional(),
});
export type InferredDecisionItem = z.infer<typeof InferredDecisionItemSchema>;

export const HumanHandoffBriefSchema = z.object({
  projectName: z.string().min(1),
  targetPlatform: z.enum(['weapp', 'h5', 'web', 'ios', 'multi']),
  deliverablePath: z.string().min(1),
  openInstructions: z.string().min(1),
  gateVerdict: z.enum(['PASS', 'PASS_WITH_DECISIONS', 'BLOCKED']),
  completedSummary: z.array(z.string().min(1)).min(1),
  gateStats: z.object({
    scenesTotal: z.number().int().nonnegative(),
    l1L2Passed: z.number().int().nonnegative(),
    l3Matched: z.number().int().nonnegative(),
    l3Total: z.number().int().nonnegative(),
    taroIssues: z.number().int().nonnegative().optional(),
    opaquePngRisks: z.number().int().nonnegative().optional(),
    avgGeometryScore: z.number().min(0).max(100),
    elapsedMs: z.number().nonnegative(),
  }),
  humanDecisions: z.array(HumanDecisionItemSchema),
  inferredDecisions: z.array(InferredDecisionItemSchema).optional(),
  debugArtifacts: z
    .object({
      summaryJsonPath: z.string().min(1).optional(),
      htmlBoardPath: z.string().min(1).optional(),
    })
    .optional(),
});
export type HumanHandoffBrief = z.infer<typeof HumanHandoffBriefSchema>;

export const ProductionGateSummarySchema = z.object({
  intentAlignmentPassed: z.boolean(),
  geometryPassed: z.boolean(),
  runtimeHygiene: RuntimeHygieneSummarySchema.optional(),
  pixelPerceptual: PixelPerceptualSummarySchema.optional(),
  taroStatic: TaroStaticAuditSummarySchema.optional(),
  motionCraft: MotionCraftAuditSummarySchema.optional(),
  aestheticCraft: AestheticCraftAuditSummarySchema.optional(),
  overallPassed: z.boolean(),
});
export type ProductionGateSummary = z.infer<typeof ProductionGateSummarySchema>;

export const FastLoopReportSchema = z.object({
  passed: z.boolean(),
  finalGeometryScore: z.number().min(0).max(100),
  scenariosTested: z.array(ChaosScenarioSchema),
  violations: z.array(InvariantViolationSchema),
  ratchetHistory: z.array(RatchetIterationRecordSchema),
  productionGate: ProductionGateSummarySchema.optional(),
});
export type FastLoopReport = z.infer<typeof FastLoopReportSchema>;

export function computeGeometryScore(violations: readonly InvariantViolation[]): number {
  let score = 100;
  for (const v of violations) {
    score -= v.severity === 'blocker' ? 25 : 5;
  }
  return Math.max(0, score);
}

export const HostPlatformSchema = z.enum(['h5-webkit', 'weapp-native', 'ios-simulator']);
export type HostPlatform = z.infer<typeof HostPlatformSchema>;

export const HostRenderedNodeSchema = z.object({
  intentNodeId: z.string().optional(),
  sourceLoc: z.string().optional(),
  framePt: BoundingBoxPtSchema,
  isClipped: z.boolean(),
  lineCount: z.number().int().nonnegative().optional(),
  fontSizePt: z.number().positive().optional(),
});
export type HostRenderedNode = z.infer<typeof HostRenderedNodeSchema>;

export const HostRenderSnapshotSchema = z.object({
  platform: HostPlatformSchema,
  scenario: ChaosScenarioSchema,
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    dpr: z.number().positive(),
  }),
  safeAreaInsetsPt: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  screenshotPath: z.string().min(1),
  nodes: z.array(HostRenderedNodeSchema),
  platformDiagnostics: z.array(z.string()),
});
export type HostRenderSnapshot = z.infer<typeof HostRenderSnapshotSchema>;
