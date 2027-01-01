import { z } from 'zod';

/**
 * Composable 6-axis Aesthetic Profile (`v0.5`).
 * Decouples visual taste from hardcoded opinions so every project can mix and match
 * presets, per-axis overrides, shareable JSON packs, or reference-inferred aesthetics,
 * and verify compliance deterministically in Gate L1.6.
 */
export const AestheticDensitySchema = z.enum([
  'airy',
  'balanced',
  'compact',
  'editorial',
]);
export type AestheticDensity = z.infer<typeof AestheticDensitySchema>;

export const SurfaceCraftSchema = z.enum([
  'borderless-tonal',
  'hairline-precision',
  'tactile-layered',
  'glass-translucent',
  'brutalist-ink',
]);
export type SurfaceCraft = z.infer<typeof SurfaceCraftSchema>;

export const ColorStrategySchema = z.enum([
  'monochrome-90-9-1',
  'chromatic-accent',
  'warm-paper',
  'high-contrast-swiss',
]);
export type ColorStrategy = z.infer<typeof ColorStrategySchema>;

export const GeometryGrammarSchema = z.enum([
  'sharp-swiss',
  'precision-crisp',
  'tactile-soft',
  'organic-pill',
]);
export type GeometryGrammar = z.infer<typeof GeometryGrammarSchema>;

export const AestheticProfileSchema = z.object({
  presetId: z.string().min(1).optional(),
  density: AestheticDensitySchema,
  surfaceCraft: SurfaceCraftSchema,
  colorStrategy: ColorStrategySchema,
  geometryGrammar: GeometryGrammarSchema,
  maxAccentAreaPct: z.number().min(1).max(60),
  maxCardNestingDepth: z.number().int().min(0).max(4),
  minDisplayToBodyRatio: z.number().min(1.2).max(4.0),
  displayTrackingEm: z.number().min(-0.1).max(0.1),
  requireTabularNums: z.boolean(),
  maxRadiusPt: z.number().min(0).max(999),
  forbidUniformCardWall: z.boolean(),
  bannedPatterns: z.array(z.string().min(1)),
  notes: z.array(z.string().min(1)).optional(),
});
export type AestheticProfile = z.infer<typeof AestheticProfileSchema>;

/**
 * Portable, shareable user/team Aesthetic Pack JSON format
 * (`--aesthetic ./brand-taste.json`).
 */
export const AestheticPackSchema = z.object({
  schemaVersion: z.literal('1.0'),
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  surfacePolarity: z.enum(['light', 'dark']).optional(),
  accentHex: z.string().min(1).optional(),
  fontFamilies: z
    .object({
      display: z.string().min(1),
      body: z.string().min(1),
      mono: z.string().min(1).optional(),
    })
    .optional(),
  profile: AestheticProfileSchema,
});
export type AestheticPack = z.infer<typeof AestheticPackSchema>;

export const AestheticCraftMetricsSchema = z.object({
  accentAreaPct: z.number().min(0).max(100),
  maxObservedCardNesting: z.number().int().nonnegative(),
  observedDisplayToBodyRatio: z.number().positive().optional(),
  maxObservedNonPillRadiusPt: z.number().nonnegative(),
  nonTabularNumericCount: z.number().int().nonnegative(),
  emojiIconCount: z.number().int().nonnegative(),
});
export type AestheticCraftMetrics = z.infer<typeof AestheticCraftMetricsSchema>;

export const AestheticCraftAuditSummarySchema = z.object({
  enabled: z.boolean(),
  presetId: z.string().min(1).optional(),
  craftScore: z.number().min(0).max(100),
  passed: z.boolean(),
  violationCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
  metrics: AestheticCraftMetricsSchema,
  rulesTriggered: z.array(z.string()),
});
export type AestheticCraftAuditSummary = z.infer<
  typeof AestheticCraftAuditSummarySchema
>;
