import { z } from 'zod';

export const BoundingBoxPtSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
});
export type BoundingBoxPt = z.infer<typeof BoundingBoxPtSchema>;

export const AssetItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['matched-library-svg', 'extracted-svg', 'matting-png']),
  localPath: z.string().min(1),
  intrinsicWidth: z.number().positive(),
  intrinsicHeight: z.number().positive(),
  matchedIconName: z.string().optional(),
  confidence: z.number().min(0).max(1),
});
export type AssetItem = z.infer<typeof AssetItemSchema>;

export type RawVisualNode = {
  id: string;
  name: string;
  kind: 'container' | 'text' | 'icon' | 'image' | 'input' | 'shape';
  boxPt: BoundingBoxPt;
  layoutHint?: {
    direction?: 'row' | 'col';
    gapPt?: number;
    paddingPt?: [number, number, number, number];
    justify?: 'start' | 'center' | 'end' | 'space-between';
    align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  };
  rawStyle?: {
    fillHex?: string;
    textColorHex?: string;
    borderColorHex?: string;
    borderWidthPt?: number;
    cornerRadiusPt?: [number, number, number, number];
    opacity?: number;
  };
  textPayload?: {
    content: string;
    fontSizePt: number;
    fontWeight: number;
    lineHeightPt?: number;
    textAlign?: 'left' | 'center' | 'right';
  };
  assetId?: string;
  figmaComponentKey?: string;
  children: RawVisualNode[];
};

export const RawVisualNodeSchema: z.ZodType<RawVisualNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    name: z.string(),
    kind: z.enum(['container', 'text', 'icon', 'image', 'input', 'shape']),
    boxPt: BoundingBoxPtSchema,
    layoutHint: z
      .object({
        direction: z.enum(['row', 'col']).optional(),
        gapPt: z.number().nonnegative().optional(),
        paddingPt: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
        justify: z.enum(['start', 'center', 'end', 'space-between']).optional(),
        align: z.enum(['start', 'center', 'end', 'stretch', 'baseline']).optional(),
      })
      .optional(),
    rawStyle: z
      .object({
        fillHex: z.string().optional(),
        textColorHex: z.string().optional(),
        borderColorHex: z.string().optional(),
        borderWidthPt: z.number().nonnegative().optional(),
        cornerRadiusPt: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
        opacity: z.number().min(0).max(1).optional(),
      })
      .optional(),
    textPayload: z
      .object({
        content: z.string(),
        fontSizePt: z.number().positive(),
        fontWeight: z.number().int().positive(),
        lineHeightPt: z.number().positive().optional(),
        textAlign: z.enum(['left', 'center', 'right']).optional(),
      })
      .optional(),
    assetId: z.string().optional(),
    figmaComponentKey: z.string().optional(),
    children: z.array(RawVisualNodeSchema),
  })
);

export const RawVisualDocumentSchema = z.object({
  sourceType: z.enum(['figma', 'lanhu', 'screenshot']),
  rawReferenceImagePath: z.string().min(1),
  viewportPt: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  assets: z.record(z.string(), AssetItemSchema),
  rootNode: RawVisualNodeSchema,
});
export type RawVisualDocument = z.infer<typeof RawVisualDocumentSchema>;
