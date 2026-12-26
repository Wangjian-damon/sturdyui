import {
  DesignIntentDocumentSchema,
  RawVisualDocumentSchema,
  type DesignIntentDocument,
  type QuantizeMode,
  type RawVisualDocument,
} from '@sturdyui/protocol';
import { compileHeuristicIntent } from './heuristic-elastic';
import {
  runLlmSemanticPass,
  type LlmSemanticPassConfig,
} from './llm-semantic-pass';

export * from './style-quantizer';
export * from './heuristic-elastic';
export * from './llm-semantic-pass';

export interface CompileIntentOptions {
  quantizeMode?: QuantizeMode;
  spacingGridUnitPt?: 4 | 8;
  enableLlmSemanticPass?: boolean;
  llmConfig?: LlmSemanticPassConfig;
}

/**
 * M2 Core Entry: Compiles a static RawVisualDocument into an elastic DesignIntentDocument.
 * Enforces runtime Zod validation at both entry and exit boundaries.
 */
export async function compileRawToDesignIntent(
  rawDocInput: RawVisualDocument,
  options: CompileIntentOptions = {}
): Promise<DesignIntentDocument> {
  const rawDoc = RawVisualDocumentSchema.parse(rawDocInput);
  const heuristicDoc = compileHeuristicIntent(rawDoc, {
    quantizeMode: options.quantizeMode ?? 'strict-system',
    spacingGridUnitPt: options.spacingGridUnitPt ?? 4,
  });

  if (options.enableLlmSemanticPass) {
    const refined = await runLlmSemanticPass(heuristicDoc, options.llmConfig);
    return DesignIntentDocumentSchema.parse(refined.document);
  }

  return DesignIntentDocumentSchema.parse(heuristicDoc);
}
