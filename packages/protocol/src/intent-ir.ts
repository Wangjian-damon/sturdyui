import { z } from 'zod';
import { AssetItemSchema, BoundingBoxPt, BoundingBoxPtSchema } from './raw-visual';

export const SemanticRoleSchema = z.enum([
  'page-root',
  'nav-bar',
  'section-card',
  'list-container',
  'list-row',
  'avatar-media',
  'icon',
  'text-heading',
  'text-body',
  'text-caption',
  'price-metric',
  'tag-pill',
  'action-button',
  'input-field',
  'sticky-footer',
]);
export type SemanticRole = z.infer<typeof SemanticRoleSchema>;

export const ElasticUXContractSchema = z.object({
  widthPolicy: z.enum(['hug-content', 'fill-available', 'fixed-pt', 'aspect-ratio']),
  heightPolicy: z.enum(['grow-with-content', 'fixed-pt']),
  shrinkPriority: z.number().int().min(0).max(10),
  textBehavior: z
    .object({
      overflow: z.enum(['ellipsis-1-line', 'clamp-2-lines', 'clamp-3-lines', 'multi-line-wrap']),
      crossAxisAlignOnWrap: z.enum(['keep-top', 'keep-center']),
    })
    .optional(),
  minTouchTargetPt: z
    .object({
      width: z.number().positive(),
      height: z.number().positive(),
    })
    .optional(),
  pinning: z.enum(['none', 'sticky-top', 'fixed-bottom']),
  safeAreaEdges: z.array(z.enum(['top', 'bottom', 'left', 'right'])),
});
export type ElasticUXContract = z.infer<typeof ElasticUXContractSchema>;

export function createDefaultElasticUX(
  overrides: Partial<ElasticUXContract> = {}
): ElasticUXContract {
  return {
    widthPolicy: 'hug-content',
    heightPolicy: 'grow-with-content',
    shrinkPriority: 0,
    pinning: 'none',
    safeAreaEdges: [],
    ...overrides,
  };
}

export const NodeLayoutSchema = z.object({
  mode: z.enum(['flex-row', 'flex-col', 'grid', 'absolute-overlay']),
  gapPt: z.number().nonnegative(),
  paddingPt: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  justify: z.enum(['start', 'center', 'end', 'space-between']),
  align: z.enum(['start', 'center', 'end', 'stretch', 'baseline']),
  gridColumns: z.number().int().positive().optional(),
});
export type NodeLayout = z.infer<typeof NodeLayoutSchema>;

export const NodeStyleSchema = z.object({
  fillTokenOrHex: z.string().optional(),
  textColorTokenOrHex: z.string().optional(),
  borderColorTokenOrHex: z.string().optional(),
  borderWidthPt: z.number().nonnegative().optional(),
  cornerRadiusPt: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  typography: z
    .object({
      fontSizePt: z.number().positive(),
      fontWeight: z.number().int().positive(),
      lineHeightPt: z.number().positive(),
      textAlign: z.enum(['left', 'center', 'right']),
      sampleText: z.string(),
    })
    .optional(),
});
export type NodeStyle = z.infer<typeof NodeStyleSchema>;

export type IntentNode = {
  id: string;
  name: string;
  semanticRole: SemanticRole;
  referenceBoxPt: BoundingBoxPt;
  layout: NodeLayout;
  style: NodeStyle;
  assetId?: string;
  figmaComponentKey?: string;
  elasticUX: ElasticUXContract;
  children: IntentNode[];
};

export const IntentNodeSchema: z.ZodType<IntentNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    name: z.string(),
    semanticRole: SemanticRoleSchema,
    referenceBoxPt: BoundingBoxPtSchema,
    layout: NodeLayoutSchema,
    style: NodeStyleSchema,
    assetId: z.string().optional(),
    figmaComponentKey: z.string().optional(),
    elasticUX: ElasticUXContractSchema,
    children: z.array(IntentNodeSchema),
  })
);

export const DesignLanguageSchema = z.object({
  spacingGridUnitPt: z.union([z.literal(4), z.literal(8)]),
  palette: z.record(z.string(), z.string()),
  cornerRadiusScalePt: z.array(z.number().nonnegative()),
  typographyScale: z.array(
    z.object({
      role: z.string(),
      fontSizePt: z.number().positive(),
      fontWeight: z.number().int().positive(),
      lineHeightRatio: z.number().positive(),
    })
  ),
});
export type DesignLanguage = z.infer<typeof DesignLanguageSchema>;

export const QuantizeModeSchema = z.enum(['strict-system', 'artistic-freeform']);
export type QuantizeMode = z.infer<typeof QuantizeModeSchema>;

export const DesignIntentDocumentSchema = z.object({
  irVersion: z.literal('1.0.0'),
  sourceMeta: z.object({
    sourceType: z.enum(['figma', 'lanhu', 'screenshot']),
    rawReferenceImagePath: z.string().min(1),
    referenceViewportPt: z.object({
      width: z.number().positive(),
      height: z.number().positive(),
    }),
    quantizeMode: QuantizeModeSchema,
  }),
  designLanguage: DesignLanguageSchema,
  assets: z.record(z.string(), AssetItemSchema),
  rootNode: IntentNodeSchema,
});
export type DesignIntentDocument = z.infer<typeof DesignIntentDocumentSchema>;
