import { z } from 'zod';
import {
  AestheticCraftAuditSummarySchema,
  AestheticProfileSchema,
} from './aesthetic';
import { BoundingBoxPtSchema } from './raw-visual';
import {
  ChaosScenarioSchema,
  RatchetIterationRecordSchema,
  ViolationRuleIdSchema,
} from './verification';

export const StudioViolationSchema = z.object({
  id: z.string().min(1),
  severity: z.enum(['blocker', 'warning']),
  ruleId: ViolationRuleIdSchema,
  scenario: ChaosScenarioSchema,
  selector: z.string().optional(),
  sourceLoc: z.string().optional(),
  resolvedFileUri: z.string().optional(),
  boxPt: BoundingBoxPtSchema.optional(),
  measuredValue: z.string(),
  expectedConstraint: z.string(),
  suggestedFixHint: z.string(),
});
export type StudioViolation = z.infer<typeof StudioViolationSchema>;

export const StudioScenarioSnapshotSchema = z.object({
  scenario: ChaosScenarioSchema,
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  hasScreenshot: z.boolean(),
  screenshotRelPath: z.string().optional(),
  violationCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
});
export type StudioScenarioSnapshot = z.infer<typeof StudioScenarioSnapshotSchema>;

export const StudioSceneSnapshotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  routePath: z.string(),
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  geometryScore: z.number().min(0).max(100),
  motionScore: z.number().min(0).max(100),
  aestheticScore: z.number().min(0).max(100).optional(),
  aestheticAudit: AestheticCraftAuditSummarySchema.optional(),
  blockers: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative(),
  clsScore: z.number().nonnegative(),
  clippedImages: z.number().int().nonnegative(),
  overallPassed: z.boolean(),
  elapsedMs: z.number().nonnegative(),
  scenarioSnapshots: z.array(StudioScenarioSnapshotSchema),
  violations: z.array(StudioViolationSchema),
  ratchetHistory: z.array(RatchetIterationRecordSchema),
});
export type StudioSceneSnapshot = z.infer<typeof StudioSceneSnapshotSchema>;

export const StudioHistoryPointSchema = z.object({
  runId: z.string().min(1),
  timestampIso: z.string(),
  target: z.string(),
  overallPassed: z.boolean(),
  avgGeometryScore: z.number().min(0).max(100),
  totalBlockers: z.number().int().nonnegative(),
  totalWarnings: z.number().int().nonnegative(),
  motionScore: z.number().min(0).max(100),
  actionTaken: z.enum(['accepted', 'rolled-back', 'converged-exit', 'max-rounds-exit']),
});
export type StudioHistoryPoint = z.infer<typeof StudioHistoryPointSchema>;

export const StudioSessionSchema = z.object({
  schemaVersion: z.literal('1.0'),
  sessionId: z.string().min(1),
  createdAtIso: z.string(),
  workspaceRoot: z.string().min(1),
  projectName: z.string().min(1),
  target: z.string(),
  device: z.enum(['mobile', 'web', 'both']).optional(),
  overallPassed: z.boolean(),
  avgGeometryScore: z.number().min(0).max(100),
  totalBlockers: z.number().int().nonnegative(),
  totalWarnings: z.number().int().nonnegative(),
  staticMotionScore: z.number().min(0).max(100).optional(),
  designMdPath: z.string().optional(),
  designMdUri: z.string().optional(),
  motionMdPath: z.string().optional(),
  motionMdUri: z.string().optional(),
  signoffHtmlPath: z.string().optional(),
  scenes: z.array(StudioSceneSnapshotSchema),
  history: z.array(StudioHistoryPointSchema),
});
export type StudioSession = z.infer<typeof StudioSessionSchema>;

export const StudioContractsPayloadSchema = z.object({
  workspaceRoot: z.string().min(1),
  designMdPath: z.string().optional(),
  designMdUri: z.string().optional(),
  design: z
    .object({
      projectName: z.string(),
      authorityRule: z.string(),
      genre: z.string(),
      colorTokens: z.array(
        z.object({
          name: z.string(),
          hex: z.string(),
          usage: z.string(),
        })
      ),
      typography: z.array(
        z.object({
          role: z.string(),
          sizePt: z.number(),
          weight: z.number(),
          lineHeight: z.number(),
        })
      ),
      spacingGridUnitPt: z.number(),
      radiiPt: z.array(z.number()),
      layoutRules: z.array(z.string()),
      doNotRules: z.array(z.string()),
      aestheticProfile: AestheticProfileSchema.optional(),
    })
    .optional(),
  motionMdPath: z.string().optional(),
  motionMdUri: z.string().optional(),
  motion: z
    .object({
      id: z.string(),
      tempoMs: z.object({
        press: z.number(),
        micro: z.number(),
        enter: z.number(),
        panel: z.number(),
        exit: z.number(),
        max: z.number(),
      }),
      easing: z.object({
        enter: z.string(),
        move: z.string(),
        exit: z.string(),
        press: z.string(),
      }),
      reducedMotion: z.object({
        core: z.string(),
        decorative: z.string(),
        material: z.string(),
      }),
      doNotAnimate: z.array(z.string()),
    })
    .optional(),
});
export type StudioContractsPayload = z.infer<typeof StudioContractsPayloadSchema>;
