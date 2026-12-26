import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DesignIntentDocumentSchema,
  RawVisualDocumentSchema,
  type IntentNode,
  type RawVisualDocument,
} from '@sturdyui/protocol';
import {
  buildQuantizedStyleSystem,
  compileRawToDesignIntent,
  quantizeSpacingValue,
  runLlmSemanticPass,
} from '../src/index';

function findNode(root: IntentNode, id: string): IntentNode | undefined {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return undefined;
}

function loadOrderFixture(): RawVisualDocument {
  const fixturePath = resolve(
    process.cwd(),
    '../../fixtures/designs/sample-order-detail-raw-tree.json'
  );
  // Support running vitest from either repo root or package directory
  const altPath = resolve(
    process.cwd(),
    'fixtures/designs/sample-order-detail-raw-tree.json'
  );
  let rawJson: string;
  try {
    rawJson = readFileSync(fixturePath, 'utf8');
  } catch {
    rawJson = readFileSync(altPath, 'utf8');
  }
  return RawVisualDocumentSchema.parse(JSON.parse(rawJson));
}

describe('@sturdyui/intent-compiler M2 verification', () => {
  it('clusters near-identical colors via CIEDE2000 and snaps 4pt grid in strict-system mode', async () => {
    const rawDoc = loadOrderFixture();
    const styleSys = buildQuantizedStyleSystem(rawDoc, {
      quantizeMode: 'strict-system',
      spacingGridUnitPt: 4,
    });

    // #FEFEFE merges into #FFFFFF (CIEDE2000 ~= 0.2 <= 2.5)
    expect(styleSys.resolveColor('#FEFEFE')).toBe('#FFFFFF');
    // #20242A and #1F2329 merge into the same canonical dark text color
    expect(styleSys.resolveColor('#20242A')).toBe(styleSys.resolveColor('#1F2329'));
    // Semantic palette slots are populated
    expect(styleSys.designLanguage.palette.bgPrimary).toBe('#F6F7F9');
    expect(styleSys.designLanguage.palette.surfaceCard).toBe('#FFFFFF');
    expect(styleSys.designLanguage.palette.brandAccent).toBe('#1677FF');

    // Spacing quantization: 4pt grid, allowing 2pt half-grid for values < 6pt
    expect(quantizeSpacingValue(13, 'strict-system', 4)).toBe(12);
    expect(quantizeSpacingValue(15, 'strict-system', 4)).toBe(16);
    expect(quantizeSpacingValue(3, 'strict-system', 4)).toBe(4);
    expect(quantizeSpacingValue(2, 'strict-system', 4)).toBe(2);
    expect(quantizeSpacingValue(13, 'artistic-freeform', 4)).toBe(13);

    const intentDoc = await compileRawToDesignIntent(rawDoc, {
      quantizeMode: 'strict-system',
      spacingGridUnitPt: 4,
    });
    expect(() => DesignIntentDocumentSchema.parse(intentDoc)).not.toThrow();

    // Check quantized gap/padding on card-plan (11 -> 12, [15,16,15,16] -> [16,16,16,16])
    const card = findNode(intentDoc.rootNode, 'card-plan');
    expect(card?.layout.gapPt).toBe(12);
    expect(card?.layout.paddingPt).toEqual([16, 16, 16, 16]);
    expect(card?.style.fillTokenOrHex).toBe('#FFFFFF');
  });

  it('infers Left-Fluid / Right-Rigid anti-squeeze, sticky footer compensation, and 44pt touch targets', async () => {
    const rawDoc = loadOrderFixture();
    const intentDoc = await compileRawToDesignIntent(rawDoc, {
      quantizeMode: 'strict-system',
    });

    // 1. Left-Fluid / Right-Rigid anti-squeeze on MerchantRow
    const row = findNode(intentDoc.rootNode, 'row-header');
    const leftTitle = findNode(intentDoc.rootNode, 'merchant-title');
    const rightAmount = findNode(intentDoc.rootNode, 'amount-badge');

    expect(row?.layout.mode).toBe('flex-row');
    expect(row?.layout.justify).toBe('space-between');
    expect(leftTitle?.elasticUX.widthPolicy).toBe('fill-available');
    expect(leftTitle?.elasticUX.shrinkPriority).toBeGreaterThanOrEqual(1);
    expect(leftTitle?.elasticUX.textBehavior?.overflow).toMatch(
      /clamp-2-lines|ellipsis-1-line/
    );
    expect(rightAmount?.semanticRole).toBe('price-metric');
    expect(rightAmount?.elasticUX.widthPolicy).toBe('hug-content');
    expect(rightAmount?.elasticUX.shrinkPriority).toBe(0);

    // 2. Sticky footer identification & root bottom clearance compensation (68 + 16 = 84)
    const footer = findNode(intentDoc.rootNode, 'bottom-bar');
    expect(footer?.semanticRole).toBe('sticky-footer');
    expect(footer?.elasticUX.pinning).toBe('fixed-bottom');
    expect(footer?.elasticUX.safeAreaEdges).toContain('bottom');
    expect(intentDoc.rootNode.layout.paddingPt[2]).toBeGreaterThanOrEqual(84);

    // 3. 44x44pt minimum touch targets on interactive icon and primary button
    const backIcon = findNode(intentDoc.rootNode, 'nav-back-btn');
    const payButton = findNode(intentDoc.rootNode, 'btn-pay');
    expect(backIcon?.elasticUX.minTouchTargetPt).toEqual({ width: 44, height: 44 });
    expect(payButton?.semanticRole).toBe('action-button');
    expect(payButton?.elasticUX.minTouchTargetPt).toEqual({ width: 44, height: 44 });
  });

  it('preserves raw offsets, colors, and absolute-overlay layering in artistic-freeform poster mode', async () => {
    const freeformDoc: RawVisualDocument = {
      sourceType: 'figma',
      rawReferenceImagePath: 'fixtures/designs/promo-poster.png',
      viewportPt: { width: 375, height: 667 },
      assets: {},
      rootNode: {
        id: 'poster-root',
        name: 'PromoPoster',
        kind: 'container',
        boxPt: { x: 0, y: 0, width: 375, height: 667 },
        layoutHint: { direction: 'col', gapPt: 13, paddingPt: [17, 13, 19, 13] },
        rawStyle: { fillHex: '#101218' },
        children: [
          {
            id: 'hero-stage',
            name: 'BreakoutBanner',
            kind: 'container',
            boxPt: { x: 13, y: 17, width: 349, height: 220 },
            rawStyle: { fillHex: '#1A1C22', cornerRadiusPt: [17, 17, 17, 17] },
            children: [
              {
                id: 'hero-img',
                name: 'HeroArtwork',
                kind: 'image',
                boxPt: { x: 13, y: 17, width: 349, height: 220 },
                children: [],
              },
              {
                id: 'floating-badge',
                name: 'PromoBadge',
                kind: 'container',
                boxPt: { x: 250, y: 5, width: 120, height: 48 },
                rawStyle: { fillHex: '#1B1D23', cornerRadiusPt: [23, 23, 23, 23] },
                children: [],
              },
            ],
          },
        ],
      },
    };

    const intentDoc = await compileRawToDesignIntent(freeformDoc, {
      quantizeMode: 'artistic-freeform',
    });
    expect(intentDoc.sourceMeta.quantizeMode).toBe('artistic-freeform');
    expect(intentDoc.rootNode.layout.gapPt).toBe(13);
    expect(intentDoc.rootNode.layout.paddingPt).toEqual([17, 13, 19, 13]);

    const stage = findNode(intentDoc.rootNode, 'hero-stage');
    const badge = findNode(intentDoc.rootNode, 'floating-badge');
    // Overlapping breakout children infer absolute-overlay in freeform mode
    expect(stage?.layout.mode).toBe('absolute-overlay');
    // Distinct dark shades are NOT forcibly merged in artistic-freeform
    expect(stage?.style.fillTokenOrHex).toBe('#1A1C22');
    expect(badge?.style.fillTokenOrHex).toBe('#1B1D23');
    expect(badge?.style.cornerRadiusPt).toEqual([23, 23, 23, 23]);
  });

  it('infers multi-column grid layout for 2x2 product grid containers', async () => {
    const gridDoc: RawVisualDocument = {
      sourceType: 'screenshot',
      rawReferenceImagePath: 'fixtures/designs/grid.png',
      viewportPt: { width: 375, height: 812 },
      assets: {},
      rootNode: {
        id: 'grid-page',
        name: 'CatalogPage',
        kind: 'container',
        boxPt: { x: 0, y: 0, width: 375, height: 812 },
        children: [
          {
            id: 'product-grid',
            name: 'ProductSection',
            kind: 'container',
            boxPt: { x: 16, y: 20, width: 343, height: 320 },
            children: [
              { id: 'c1', name: 'Card1', kind: 'container', boxPt: { x: 16, y: 20, width: 165, height: 150 }, children: [] },
              { id: 'c2', name: 'Card2', kind: 'container', boxPt: { x: 194, y: 20, width: 165, height: 150 }, children: [] },
              { id: 'c3', name: 'Card3', kind: 'container', boxPt: { x: 16, y: 182, width: 165, height: 150 }, children: [] },
              { id: 'c4', name: 'Card4', kind: 'container', boxPt: { x: 194, y: 182, width: 165, height: 150 }, children: [] },
            ],
          },
        ],
      },
    };

    const intentDoc = await compileRawToDesignIntent(gridDoc, {
      quantizeMode: 'strict-system',
    });
    const grid = findNode(intentDoc.rootNode, 'product-grid');
    expect(grid?.layout.mode).toBe('grid');
    expect(grid?.layout.gridColumns).toBe(2);
    expect(grid?.semanticRole).toBe('list-container');
    expect(grid?.layout.gapPt).toBe(12);
  });

  it('falls back seamlessly when STURDYUI_LLM_API_KEY is unset and supports structured overrides when provided', async () => {
    const rawDoc = loadOrderFixture();
    const baseDoc = await compileRawToDesignIntent(rawDoc);

    // Offline fallback without API key
    const prevKey = process.env.STURDYUI_LLM_API_KEY;
    delete process.env.STURDYUI_LLM_API_KEY;
    try {
      const offlineResult = await runLlmSemanticPass(baseDoc);
      expect(offlineResult.usedLlm).toBe(false);
      expect(offlineResult.fallbackReason).toMatch(/STURDYUI_LLM_API_KEY/);
      expect(() => DesignIntentDocumentSchema.parse(offlineResult.document)).not.toThrow();
    } finally {
      if (prevKey !== undefined) {
        process.env.STURDYUI_LLM_API_KEY = prevKey;
      }
    }

    // Custom structured override test
    const mockResult = await runLlmSemanticPass(baseDoc, {
      customCompleter: async () => ({
        'card-plan': 'list-container',
      }),
    });
    expect(mockResult.usedLlm).toBe(true);
    expect(mockResult.adjustedNodeCount).toBe(1);
    expect(findNode(mockResult.document.rootNode, 'card-plan')?.semanticRole).toBe(
      'list-container'
    );
  });
});
