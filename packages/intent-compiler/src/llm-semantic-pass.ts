import OpenAI from 'openai';
import {
  DesignIntentDocumentSchema,
  SemanticRoleSchema,
  type DesignIntentDocument,
  type IntentNode,
  type SemanticRole,
} from '@sturdyui/protocol';

export interface LlmSemanticPassConfig {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  /** Optional custom requester for deterministic unit testing without real HTTP calls */
  customCompleter?: (
    summaries: NodeSemanticSummary[]
  ) => Promise<Record<string, SemanticRole>>;
}

export interface NodeSemanticSummary {
  id: string;
  name: string;
  currentRole: SemanticRole;
  parentRole?: SemanticRole;
  textSample?: string;
  boxPt: { x: number; y: number; width: number; height: number };
  childCount: number;
}

export interface LlmSemanticPassResult {
  document: DesignIntentDocument;
  usedLlm: boolean;
  adjustedNodeCount: number;
  fallbackReason?: string;
}

function parseRoleOverridesPayload(
  raw: unknown
): Array<{ id: string; semanticRole: SemanticRole }> {
  if (!raw || typeof raw !== 'object' || !('overrides' in raw)) {
    throw new Error('Malformed LLM response: missing overrides array');
  }
  const overrides = (raw as { overrides: unknown }).overrides;
  if (!Array.isArray(overrides)) {
    throw new Error('Malformed LLM response: overrides must be an array');
  }
  const result: Array<{ id: string; semanticRole: SemanticRole }> = [];
  for (const item of overrides) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { id?: unknown; semanticRole?: unknown };
    if (typeof candidate.id !== 'string' || candidate.id.length === 0) continue;
    const parsedRole = SemanticRoleSchema.safeParse(candidate.semanticRole);
    if (parsedRole.success) {
      result.push({ id: candidate.id, semanticRole: parsedRole.data });
    }
  }
  return result;
}

function collectNodeSummaries(
  node: IntentNode,
  parentRole?: SemanticRole,
  acc: NodeSemanticSummary[] = []
): NodeSemanticSummary[] {
  acc.push({
    id: node.id,
    name: node.name,
    currentRole: node.semanticRole,
    parentRole,
    textSample: node.style.typography?.sampleText,
    boxPt: node.referenceBoxPt,
    childCount: node.children.length,
  });
  for (const child of node.children) {
    collectNodeSummaries(child, node.semanticRole, acc);
  }
  return acc;
}

function cloneNodeTree(node: IntentNode): IntentNode {
  return {
    ...node,
    referenceBoxPt: { ...node.referenceBoxPt },
    layout: {
      ...node.layout,
      paddingPt: [...node.layout.paddingPt] as [number, number, number, number],
    },
    style: {
      ...node.style,
      ...(node.style.cornerRadiusPt
        ? {
            cornerRadiusPt: [...node.style.cornerRadiusPt] as [
              number,
              number,
              number,
              number,
            ],
          }
        : {}),
      ...(node.style.typography ? { typography: { ...node.style.typography } } : {}),
    },
    elasticUX: {
      ...node.elasticUX,
      safeAreaEdges: [...node.elasticUX.safeAreaEdges],
      ...(node.elasticUX.textBehavior
        ? { textBehavior: { ...node.elasticUX.textBehavior } }
        : {}),
      ...(node.elasticUX.minTouchTargetPt
        ? { minTouchTargetPt: { ...node.elasticUX.minTouchTargetPt } }
        : {}),
    },
    children: node.children.map(cloneNodeTree),
  };
}

function applyRoleOverrides(
  node: IntentNode,
  overrides: Map<string, SemanticRole>
): number {
  let count = 0;
  const nextRole = overrides.get(node.id);
  if (nextRole && nextRole !== node.semanticRole) {
    node.semanticRole = nextRole;
    if (nextRole === 'action-button' || nextRole === 'input-field') {
      node.elasticUX.minTouchTargetPt = node.elasticUX.minTouchTargetPt ?? {
        width: 44,
        height: 44,
      };
    } else if (nextRole === 'sticky-footer') {
      node.elasticUX.pinning = 'fixed-bottom';
      if (!node.elasticUX.safeAreaEdges.includes('bottom')) {
        node.elasticUX.safeAreaEdges.push('bottom');
      }
    }
    count += 1;
  }
  for (const child of node.children) {
    count += applyRoleOverrides(child, overrides);
  }
  return count;
}

/**
 * Deterministic fallback classifier when no LLM API key is configured.
 * Refines ambiguous roles using structural and content heuristics.
 */
export function refineSemanticRolesDeterministically(
  doc: DesignIntentDocument
): { document: DesignIntentDocument; adjustedNodeCount: number } {
  const clonedRoot = cloneNodeTree(doc.rootNode);
  const overrides = new Map<string, SemanticRole>();

  const visit = (node: IntentNode) => {
    // Refine section-card containing >= 3 structurally uniform rows into list-container
    if (
      node.semanticRole === 'section-card' &&
      node.children.length >= 3 &&
      node.children.every((c) => c.semanticRole === 'list-row')
    ) {
      overrides.set(node.id, 'list-container');
    }

    // Refine short high-contrast action text inside filled pill container into action-button
    if (
      node.semanticRole === 'section-card' &&
      node.children.length === 1 &&
      node.children[0]?.style.typography &&
      node.referenceBoxPt.height >= 32 &&
      node.referenceBoxPt.height <= 56 &&
      Boolean(node.style.fillTokenOrHex) &&
      /(提交|确认|支付|还款|立即|下一步|登录|保存|确定|submit|pay|confirm|save)/i.test(
        node.children[0].style.typography.sampleText
      )
    ) {
      overrides.set(node.id, 'action-button');
    }

    for (const child of node.children) {
      visit(child);
    }
  };

  visit(clonedRoot);
  const adjustedNodeCount = applyRoleOverrides(clonedRoot, overrides);

  const nextDoc = DesignIntentDocumentSchema.parse({
    ...doc,
    rootNode: clonedRoot,
  });
  return { document: nextDoc, adjustedNodeCount };
}

export async function runLlmSemanticPass(
  docInput: DesignIntentDocument,
  config: LlmSemanticPassConfig = {}
): Promise<LlmSemanticPassResult> {
  const doc = DesignIntentDocumentSchema.parse(docInput);
  const summaries = collectNodeSummaries(doc.rootNode);

  if (config.customCompleter) {
    try {
      const rawMap = await config.customCompleter(summaries);
      const overrideMap = new Map<string, SemanticRole>();
      for (const [id, role] of Object.entries(rawMap)) {
        const parsedRole = SemanticRoleSchema.safeParse(role);
        if (parsedRole.success) {
          overrideMap.set(id, parsedRole.data);
        }
      }
      const clonedRoot = cloneNodeTree(doc.rootNode);
      const adjustedNodeCount = applyRoleOverrides(clonedRoot, overrideMap);
      return {
        document: DesignIntentDocumentSchema.parse({ ...doc, rootNode: clonedRoot }),
        usedLlm: true,
        adjustedNodeCount,
      };
    } catch (error) {
      const fallback = refineSemanticRolesDeterministically(doc);
      return {
        ...fallback,
        usedLlm: false,
        fallbackReason: `Custom semantic completer failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  const apiKey = config.apiKey ?? process.env.STURDYUI_LLM_API_KEY;
  const baseURL = config.baseUrl ?? process.env.STURDYUI_LLM_BASE_URL;
  const model = config.model ?? process.env.STURDYUI_LLM_MODEL ?? 'gpt-4o-mini';

  if (!apiKey) {
    const fallback = refineSemanticRolesDeterministically(doc);
    return {
      ...fallback,
      usedLlm: false,
      fallbackReason:
        'STURDYUI_LLM_API_KEY not configured; fell back to deterministic heuristic semantic classifier.',
    };
  }

  try {
    const client = new OpenAI({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
      timeout: config.timeoutMs ?? 15000,
    });

    const response = await client.chat.completions.create({
      model,
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            'You are a UI semantic role auditor. Return JSON {"overrides": [{"id": "...", "semanticRole": "..."}]} ONLY for nodes whose semanticRole should be corrected. Allowed roles: ' +
            SemanticRoleSchema.options.join(', '),
        },
        {
          role: 'user',
          content: JSON.stringify({ nodes: summaries }),
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'sturdyui_semantic_role_overrides',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              overrides: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string' },
                    semanticRole: {
                      type: 'string',
                      enum: [...SemanticRoleSchema.options],
                    },
                  },
                  required: ['id', 'semanticRole'],
                },
              },
            },
            required: ['overrides'],
          },
        },
      },
    });

    const rawText = response.choices[0]?.message?.content;
    if (!rawText) {
      throw new Error('Empty LLM response content');
    }

    const parsedOverrides = parseRoleOverridesPayload(JSON.parse(rawText));
    const overrideMap = new Map<string, SemanticRole>();
    for (const item of parsedOverrides) {
      overrideMap.set(item.id, item.semanticRole);
    }

    const clonedRoot = cloneNodeTree(doc.rootNode);
    const adjustedNodeCount = applyRoleOverrides(clonedRoot, overrideMap);

    return {
      document: DesignIntentDocumentSchema.parse({ ...doc, rootNode: clonedRoot }),
      usedLlm: true,
      adjustedNodeCount,
    };
  } catch (error) {
    const fallback = refineSemanticRolesDeterministically(doc);
    return {
      ...fallback,
      usedLlm: false,
      fallbackReason: `LLM semantic pass unavailable (${error instanceof Error ? error.message : String(error)}); fell back to deterministic heuristic classifier.`,
    };
  }
}
