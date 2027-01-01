import { z } from 'zod';
import { AestheticProfileSchema } from './aesthetic';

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
  aestheticProfile: AestheticProfileSchema.optional(),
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

export const MotionImplementationSnippetKindSchema = z.enum([
  'keyframes',
  'property',
  'spring-easing',
  'css-3d-scene',
  'scroll-timeline',
  'canvas-2d-routine',
  'webgl-shader',
]);
export type MotionImplementationSnippetKind = z.infer<
  typeof MotionImplementationSnippetKindSchema
>;

export const MotionImplementationSnippetSchema = z.object({
  kind: MotionImplementationSnippetKindSchema,
  label: z.string().min(1),
  summary: z.string().min(1),
  codeExcerpt: z.string().min(1),
});
export type MotionImplementationSnippet = z.infer<
  typeof MotionImplementationSnippetSchema
>;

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
  choreographySummary: z.array(z.string().min(1)).optional(),
  implementationSnippets: z.array(MotionImplementationSnippetSchema).optional(),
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

export const ScrollChoreographyPatternSchema = z.enum([
  'portal-clip-handoff',
  'canvas-continuous-scrub',
  'continuous-transform-scrub',
  '3d-exploded-stack',
  'variable-font-axis',
  'css-var-scrub',
  'fixed-progress-rail',
]);
export type ScrollChoreographyPattern = z.infer<
  typeof ScrollChoreographyPatternSchema
>;

export const StickyTrackDnaSchema = z.object({
  selector: z.string().min(1),
  id: z.string().min(1).optional(),
  trackHeightVh: z.number().positive(),
  startScrollPct: z.number().min(0).max(100),
  endScrollPct: z.number().min(0).max(100),
  hasCanvas: z.boolean(),
  hasSvg: z.boolean(),
  detectedPatterns: z.array(ScrollChoreographyPatternSchema),
  sampledDeltaScore: z.number().min(0).max(1),
});
export type StickyTrackDna = z.infer<typeof StickyTrackDnaSchema>;

export const RuntimeGpuContextKindSchema = z.enum(['webgl', 'webgl2', 'webgpu']);
export type RuntimeGpuContextKind = z.infer<typeof RuntimeGpuContextKindSchema>;

export const RuntimeGpuCaptureSchema = z.object({
  contextKinds: z.array(RuntimeGpuContextKindSchema),
  shaderCount: z.number().int().nonnegative(),
  vertexShadersCaptured: z.number().int().nonnegative(),
  fragmentShadersCaptured: z.number().int().nonnegative(),
  uniformNames: z.array(z.string().min(1)),
  external3dAssets: z.array(z.string().min(1)),
});
export type RuntimeGpuCapture = z.infer<typeof RuntimeGpuCaptureSchema>;

export const InteractionStateKindSchema = z.enum([
  'tab-switch',
  'theme-switch',
  'disclosure-toggle',
  'overlay-reveal',
  'state-toggle',
]);
export type InteractionStateKind = z.infer<typeof InteractionStateKindSchema>;

export const InteractionStateDnaSchema = z.object({
  triggerSelector: z.string().min(1),
  triggerLabel: z.string().min(1).optional(),
  kind: InteractionStateKindSchema,
  domMutationsSummary: z.string().min(1),
  waapiAnimations: z.array(z.string().min(1)),
});
export type InteractionStateDna = z.infer<typeof InteractionStateDnaSchema>;

export const MicroCraftDnaSchema = z.object({
  loadedFontFamilies: z.array(z.string().min(1)),
  headingFontWeight: z.number().int().min(100).max(1000).optional(),
  bodyFontWeight: z.number().int().min(100).max(1000).optional(),
  headingLetterSpacingEm: z.number().optional(),
  bodyLineHeightRatio: z.number().positive().optional(),
  variableFontRules: z.array(z.string().min(1)),
  superellipseValues: z.array(z.string().min(1)),
  globalCornerShape: z.string().min(1).optional(),
  radiusCompensationFactor: z.number().positive().optional(),
  dampingTimeConstantsMs: z.array(z.number().positive()),
  usesGaussianProximity: z.boolean(),
  usesShapeMorphTransition: z.boolean(),
  themeTransitionMs: z.number().positive().optional(),
});
export type MicroCraftDna = z.infer<typeof MicroCraftDnaSchema>;

export const ResourceMotionFingerprintSchema = z.object({
  cssRegisteredProperties: z.array(z.string().min(1)),
  springLinearCurves: z.array(z.string().min(1)),
  keyframeNames: z.array(z.string().min(1)),
  usesLightDark: z.boolean(),
  usesCornerShapeSuperellipse: z.boolean(),
  variableFontAxes: z.array(z.string().min(1)),
  detectedEngines: z.array(z.string().min(1)),
  renderingPrimitives: z.array(z.string().min(1)),
  fixedNavigationRails: z.array(z.string().min(1)),
  webglAnd3dSignals: z.array(z.string().min(1)).optional(),
  implementationSnippets: z.array(MotionImplementationSnippetSchema).optional(),
  runtimeGpuCapture: RuntimeGpuCaptureSchema.optional(),
  microCraftDna: MicroCraftDnaSchema.optional(),
});
export type ResourceMotionFingerprint = z.infer<
  typeof ResourceMotionFingerprintSchema
>;

export const AmbientMotionDensitySchema = z.object({
  animatedSvgPathCount: z.number().int().nonnegative(),
  scrollMutatingElementCount: z.number().int().nonnegative(),
  organicClipPathTransitions: z.number().int().nonnegative(),
  crossChapterAccentShifts: z.number().int().nonnegative(),
  staggeredLetterParallaxCount: z.number().int().nonnegative(),
  hasPointerParallax: z.boolean(),
  densityScore: z.number().min(0).max(100),
});
export type AmbientMotionDensity = z.infer<typeof AmbientMotionDensitySchema>;

export const ScrollChoreographyDnaSchema = z.object({
  scrollHeightRatio: z.number().positive(),
  stickyTracks: z.array(StickyTrackDnaSchema),
  resourceFingerprint: ResourceMotionFingerprintSchema,
  choreographySummary: z.array(z.string().min(1)),
  interactiveStates: z.array(InteractionStateDnaSchema).optional(),
  ambientMotionDensity: AmbientMotionDensitySchema.optional(),
});
export type ScrollChoreographyDna = z.infer<typeof ScrollChoreographyDnaSchema>;

export const ChoreographyContinuityTelemetrySchema = z.object({
  totalScrollPx: z.number().nonnegative(),
  framesSampled: z.number().int().positive(),
  p50FrameMs: z.number().nonnegative(),
  p95FrameMs: z.number().nonnegative(),
  maxFrameMs: z.number().nonnegative(),
  framesOver20ms: z.number().int().nonnegative(),
  framesOver33ms: z.number().int().nonnegative(),
  cls: z.number().nonnegative(),
  hardJumpCount: z.number().int().nonnegative(),
  continuityScore: z.number().min(0).max(100),
});
export type ChoreographyContinuityTelemetry = z.infer<
  typeof ChoreographyContinuityTelemetrySchema
>;

const RASTER_IMAGE_DATA_URL_RE =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export const ChoreographyParityFilmstripFrameSchema = z.object({
  progressPct: z.number().min(0).max(100),
  label: z.string().min(1),
  refDataUrl: z
    .string()
    .regex(RASTER_IMAGE_DATA_URL_RE, 'refDataUrl must be a base64 raster data:image URI'),
  targetDataUrl: z
    .string()
    .regex(RASTER_IMAGE_DATA_URL_RE, 'targetDataUrl must be a base64 raster data:image URI'),
});
export type ChoreographyParityFilmstripFrame = z.infer<
  typeof ChoreographyParityFilmstripFrameSchema
>;

export const InteractiveParitySummarySchema = z.object({
  referenceStateCount: z.number().int().nonnegative(),
  targetStateCount: z.number().int().nonnegative(),
  referenceKinds: z.array(InteractionStateKindSchema),
  targetKinds: z.array(InteractionStateKindSchema),
  coveredKinds: z.array(InteractionStateKindSchema),
  missingKinds: z.array(InteractionStateKindSchema),
  coveragePct: z.number().min(0).max(100),
});
export type InteractiveParitySummary = z.infer<typeof InteractiveParitySummarySchema>;

export const GpuParitySummarySchema = z.object({
  referenceContextKinds: z.array(RuntimeGpuContextKindSchema),
  targetContextKinds: z.array(RuntimeGpuContextKindSchema),
  referenceShaderCount: z.number().int().nonnegative(),
  targetShaderCount: z.number().int().nonnegative(),
  referenceExternal3dAssets: z.array(z.string().min(1)),
  targetExternal3dAssets: z.array(z.string().min(1)),
  referenceUniformCount: z.number().int().nonnegative(),
  targetUniformCount: z.number().int().nonnegative(),
  gpuMatched: z.boolean(),
});
export type GpuParitySummary = z.infer<typeof GpuParitySummarySchema>;

export const MicroCraftParitySummarySchema = z.object({
  fontFullnessMatched: z.boolean(),
  superellipseCurvatureMatched: z.boolean(),
  motionDelicacyMatched: z.boolean(),
  referenceSuperellipses: z.array(z.string().min(1)),
  targetSuperellipses: z.array(z.string().min(1)),
  referenceDampingMs: z.array(z.number().positive()),
  targetDampingMs: z.array(z.number().positive()),
  coveragePct: z.number().min(0).max(100),
});
export type MicroCraftParitySummary = z.infer<typeof MicroCraftParitySummarySchema>;

export const AmbientDensityParitySummarySchema = z.object({
  referenceAnimatedSvgPaths: z.number().int().nonnegative(),
  targetAnimatedSvgPaths: z.number().int().nonnegative(),
  referenceScrollMutatingElements: z.number().int().nonnegative(),
  targetScrollMutatingElements: z.number().int().nonnegative(),
  referenceOrganicClipPaths: z.number().int().nonnegative(),
  targetOrganicClipPaths: z.number().int().nonnegative(),
  referenceAccentShifts: z.number().int().nonnegative(),
  targetAccentShifts: z.number().int().nonnegative(),
  referenceDensityScore: z.number().min(0).max(100),
  targetDensityScore: z.number().min(0).max(100),
  svgPathRatioPct: z.number().min(0).max(100),
  accentFlowMatched: z.boolean(),
  organicClipMatched: z.boolean(),
  coveragePct: z.number().min(0).max(100),
});
export type AmbientDensityParitySummary = z.infer<
  typeof AmbientDensityParitySummarySchema
>;

export const ChoreographyParityReportSchema = z.object({
  referenceUrl: z.string().min(1),
  targetUrl: z.string().min(1),
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  primitiveCoverage: z.object({
    covered: z.array(z.string()),
    missing: z.array(z.string()),
    extra: z.array(z.string()),
    coveragePct: z.number().min(0).max(100),
  }),
  cssFeatureCoverage: z.object({
    lightDarkMatched: z.boolean(),
    superellipseMatched: z.boolean(),
    referenceRegisteredProps: z.number().int().nonnegative(),
    targetRegisteredProps: z.number().int().nonnegative(),
    variableFontAxesCovered: z.array(z.string()),
    variableFontAxesMissing: z.array(z.string()),
  }),
  trackParity: z.object({
    referenceTrackCount: z.number().int().nonnegative(),
    targetTrackCount: z.number().int().nonnegative(),
    referencePatterns: z.array(z.string()),
    targetPatterns: z.array(z.string()),
    coveredPatterns: z.array(z.string()),
    missingPatterns: z.array(z.string()),
    patternCoveragePct: z.number().min(0).max(100),
  }),
  interactiveParity: InteractiveParitySummarySchema.optional(),
  gpuParity: GpuParitySummarySchema.optional(),
  microCraftParity: MicroCraftParitySummarySchema.optional(),
  ambientDensityParity: AmbientDensityParitySummarySchema.optional(),
  continuityTelemetry: ChoreographyContinuityTelemetrySchema,
  filmstripFrames: z.array(ChoreographyParityFilmstripFrameSchema),
  overallCoverageScore: z.number().min(0).max(100),
  status: z.enum(['PASS', 'PASS_WITH_GAPS', 'FAIL']),
  gaps: z.array(z.string()),
});
export type ChoreographyParityReport = z.infer<
  typeof ChoreographyParityReportSchema
>;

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
  inferredAesthetic: AestheticProfileSchema.optional(),
  choreographyDna: ScrollChoreographyDnaSchema.optional(),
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
