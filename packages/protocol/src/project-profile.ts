import { z } from 'zod';
import {
  DesignSystemContractSchema,
  MotionContractSchema,
} from './design-motion';

export const TargetDialectSchema = z.enum([
  'h5-react',
  'h5-vue',
  'weapp-taro',
  'weapp-native',
  'ios-swiftui',
]);
export type TargetDialect = z.infer<typeof TargetDialectSchema>;

export const ComponentPropSpecSchema = z.object({
  typeText: z.string().min(1),
  required: z.boolean(),
  defaultValueText: z.string().optional(),
  description: z.string().optional(),
});
export type ComponentPropSpec = z.infer<typeof ComponentPropSpecSchema>;

export const ComponentManifestEntrySchema = z.object({
  componentName: z.string().min(1),
  importPath: z.string().min(1),
  exportKind: z.enum(['named', 'default']),
  figmaComponentKey: z.string().optional(),
  supportedDialects: z.array(TargetDialectSchema),
  description: z.string().optional(),
  props: z.record(z.string(), ComponentPropSpecSchema),
  slots: z.array(z.string()),
  usageCountInRepo: z.number().int().nonnegative(),
  realWorldSnippets: z.array(z.string()),
  platformCaveats: z.record(z.string(), z.string()).optional(),
});
export type ComponentManifestEntry = z.infer<typeof ComponentManifestEntrySchema>;

export const ComponentManifestSchema = z.object({
  version: z.literal('1.0.0'),
  generatedAtIso: z.string(),
  entries: z.record(z.string(), ComponentManifestEntrySchema),
});
export type ComponentManifest = z.infer<typeof ComponentManifestSchema>;

export const StyleTokenEntrySchema = z.object({
  tokenName: z.string().min(1),
  rawValue: z.string().min(1),
  category: z.enum(['color', 'spacing', 'font-size', 'radius', 'shadow']),
  numericPtValue: z.number().optional(),
  normalizedHex: z.string().optional(),
  sourceFile: z.string().optional(),
});
export type StyleTokenEntry = z.infer<typeof StyleTokenEntrySchema>;

export const ProjectTokenMapSchema = z.object({
  syntaxKind: z.enum(['css-var', 'less-var', 'scss-var', 'tailwind-class', 'swift-token']),
  tokens: z.array(StyleTokenEntrySchema),
});
export type ProjectTokenMap = z.infer<typeof ProjectTokenMapSchema>;

export const HostWrapperConfigSchema = z.object({
  wrapperComponentImport: z.string().optional(),
  rootClassName: z.string().optional(),
  globalStyleImports: z.array(z.string()),
  reservedTopNavHeightPt: z.number().nonnegative(),
});
export type HostWrapperConfig = z.infer<typeof HostWrapperConfigSchema>;

export const ProjectProfileSchema = z.object({
  projectName: z.string().min(1),
  mode: z.enum(['greenfield', 'brownfield']),
  repoRoot: z.string().min(1),
  targetDialect: TargetDialectSchema,
  componentManifest: ComponentManifestSchema,
  tokenMap: ProjectTokenMapSchema,
  hostWrapper: HostWrapperConfigSchema.optional(),
  designContract: DesignSystemContractSchema.optional(),
  motionContract: MotionContractSchema.optional(),
});
export type ProjectProfile = z.infer<typeof ProjectProfileSchema>;
