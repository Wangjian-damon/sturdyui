import { z } from 'zod';

/**
 * Structured representation of a repository's locked `DESIGN.md`
 * ("How it looks" — cross-page design constitution synthesized from verified designs
 * and/or brownfield tokens so subsequent features stay visually cohesive without Figma).
 */
export const DesignContractColorTokenSchema = z.object({
  role: z.string().min(1),
  tokenName: z.string().min(1),
  hex: z.string().min(1),
  usage: z.string().optional(),
});
export type DesignContractColorToken = z.infer<typeof DesignContractColorTokenSchema>;

export const DesignContractTypographyRoleSchema = z.object({
  role: z.string().min(1),
  fontSizePt: z.number().positive(),
  fontWeight: z.number().int().positive(),
  lineHeightRatio: z.number().positive(),
  usage: z.string().optional(),
});
export type DesignContractTypographyRole = z.infer<
  typeof DesignContractTypographyRoleSchema
>;

export const DesignContractControlSpecSchema = z.object({
  variant: z.enum(['primary', 'secondary', 'destructive', 'ghost', 'input', 'card']),
  summary: z.string().min(1),
  fill: z.string().optional(),
  textColor: z.string().optional(),
  border: z.string().optional(),
  radiusPt: z.number().nonnegative().optional(),
  minHeightPt: z.number().positive().optional(),
});
export type DesignContractControlSpec = z.infer<typeof DesignContractControlSpecSchema>;

export const DesignContractComponentSummarySchema = z.object({
  componentName: z.string().min(1),
  importPath: z.string().min(1),
  usageCount: z.number().int().nonnegative(),
  propsSummary: z.string(),
  exampleSnippet: z.string().optional(),
});
export type DesignContractComponentSummary = z.infer<
  typeof DesignContractComponentSummarySchema
>;

export const DesignSystemContractSchema = z.object({
  version: z.literal('1.0'),
  projectName: z.string().min(1),
  sourcePath: z.string().optional(),
  generatedAtIso: z.string().optional(),
  authorityRule: z.enum([
    'design-file-overrides-contract',
    'contract-is-source-of-truth',
  ]),
  surfacePolarity: z.enum(['light', 'dark']),
  genre: z.string().min(1),
  targetPlatforms: z.array(z.string().min(1)),
  spacingGridUnitPt: z.union([z.literal(4), z.literal(8)]),
  spacingScalePt: z.array(z.number().nonnegative()),
  cornerRadiusScalePt: z.array(z.number().nonnegative()),
  fontFamilies: z.object({
    display: z.string().min(1),
    body: z.string().min(1),
    mono: z.string().min(1).optional(),
  }),
  colorTokens: z.array(DesignContractColorTokenSchema),
  typographyScale: z.array(DesignContractTypographyRoleSchema),
  controls: z.array(DesignContractControlSpecSchema),
  reusableComponents: z.array(DesignContractComponentSummarySchema),
  layoutRules: z.array(z.string().min(1)),
  doNotRules: z.array(z.string().min(1)),
  variantsMarkdown: z.string().optional(),
});
export type DesignSystemContract = z.infer<typeof DesignSystemContractSchema>;

/**
 * Structured representation of a repository's `MOTION.md` (SPEC v2.0 compatible)
 * ("How it feels" — universal physics, tempo ladder, cross-platform ergonomics,
 * reduced-motion isolation, and Do NOT Animate restraint).
 */
export const MotionToneSchema = z.enum(['restrained', 'balanced', 'showcase']);
export type MotionTone = z.infer<typeof MotionToneSchema>;

export const MotionContractSchema = z.object({
  version: z.literal('2.0'),
  id: z.string().min(1),
  name: z.string().min(1),
  sourcePath: z.string().optional(),
  inherits: z.string().min(1),
  personality: z.string().min(1),
  tone: MotionToneSchema,
  platforms: z.array(z.string().min(1)),
  tempoMs: z.object({
    press: z.number().nonnegative().max(200),
    micro: z.number().nonnegative().max(250),
    enter: z.number().nonnegative().max(380),
    panel: z.number().nonnegative().max(450),
    exit: z.number().nonnegative().max(300),
    max: z.number().positive().max(450),
  }),
  easing: z.object({
    enter: z.string().min(1),
    move: z.string().min(1),
    exit: z.string().min(1),
    press: z.string().min(1),
  }),
  scale: z.object({
    press: z.number().min(0.9).max(1),
    popoverEnter: z.number().min(0.84).max(1),
    modalEnter: z.number().min(0.84).max(1),
  }),
  mechanics: z.record(z.string(), z.string()),
  nativeMapping: z.object({
    ios: z.string().min(1),
    android: z.string().min(1),
    miniprogram: z.string().min(1),
  }),
  reducedMotion: z.object({
    core: z.enum(['reduce-to-fade', 'instant']),
    decorative: z.enum(['off']),
    material: z.enum(['freeze']),
  }),
  doNotAnimate: z.array(z.string().min(1)),
  primitives: z.array(z.string().min(1)),
});
export type MotionContract = z.infer<typeof MotionContractSchema>;

export const MotionCraftAuditSummarySchema = z.object({
  filesScanned: z.number().int().nonnegative(),
  craftScore: z.number().min(0).max(100),
  issueCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
  passed: z.boolean(),
  rulesTriggered: z.array(z.string()),
});
export type MotionCraftAuditSummary = z.infer<typeof MotionCraftAuditSummarySchema>;

export const WebpageLayoutArchetypeSchema = z.enum([
  'sidebar-dashboard',
  'landing-sections',
  'mobile-tab-app',
  'split-workspace',
  'card-feed',
]);
export type WebpageLayoutArchetype = z.infer<typeof WebpageLayoutArchetypeSchema>;

export const WebpageLayoutDnaSchema = z.object({
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  layoutArchetype: WebpageLayoutArchetypeSchema,
  hasSidebar: z.boolean(),
  hasTopNav: z.boolean(),
  hasBottomTabBar: z.boolean(),
  maxGridColumns: z.number().int().min(1).max(12),
  headingFontFamily: z.string().min(1).optional(),
  bodyFontFamily: z.string().min(1).optional(),
  headingSizePx: z.number().positive().optional(),
  bodySizePx: z.number().positive().optional(),
  medianCardRadiusPx: z.number().nonnegative().optional(),
  medianButtonRadiusPx: z.number().nonnegative().optional(),
  surfaceStyle: z.enum(['crisp-borders', 'soft-shadows', 'flat-minimal']),
  sectionSummary: z.array(z.string().min(1)),
});
export type WebpageLayoutDna = z.infer<typeof WebpageLayoutDnaSchema>;

/**
 * Deterministic visual DNA extracted from a reference moodboard/inspiration image
 * or live webpage URL (Mode 3) by `@sturdyui/ingestors` using `sharp` + optional
 * Chromium structural sampling, consumed by `@sturdyui/project-profiler` to synthesize
 * original `DESIGN.md` + `MOTION.md` contracts without Figma source files.
 */
export const MoodboardVisualSeedSchema = z.object({
  sourceImagePath: z.string().min(1),
  surfacePolarity: z.enum(['light', 'dark']),
  suggestedCanvasHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  suggestedCardHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  suggestedAccentHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  suggestedSecondaryAccentHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  suggestedInkHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  extractedPaletteHexes: z.array(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).min(1),
  colorfulnessScore: z.number().min(0).max(1),
  recommendedArchetype: z.enum([
    'wechat-utility',
    'apple-tactile',
    'linear-craft',
    'editorial-warm',
  ]),
  recommendedMotionPreset: z.enum(['standard', 'wechat', 'linear', 'apple']),
  webpageLayoutDna: WebpageLayoutDnaSchema.optional(),
});
export type MoodboardVisualSeed = z.infer<typeof MoodboardVisualSeedSchema>;
