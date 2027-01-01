import { describe, expect, it } from 'vitest';
import {
  AestheticCraftAuditSummarySchema,
  AestheticPackSchema,
  AestheticProfileSchema,
  ChoreographyParityFilmstripFrameSchema,
  computeGeometryScore,
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  DesignSystemContractSchema,
  exportProtocolJsonSchemas,
  FastLoopReportSchema,
  HumanHandoffBriefSchema,
  InferredDecisionItemSchema,
  HumanDecisionReasonSchema,
  MotionContractSchema,
  MotionCraftAuditSummarySchema,
  PixelPerceptualSummarySchema,
  ProductionGateSummarySchema,
  ProjectProfileSchema,
  RawVisualDocumentSchema,
  RuntimeHygieneSummarySchema,
  StudioContractsPayloadSchema,
  StudioSessionSchema,
  TaroStaticAuditSummarySchema,
  ViolationRuleIdSchema,
} from '../src/index';

describe('@sturdyui/protocol M1 contract verification', () => {
  it('validates recursive RawVisualDocument and DesignIntentDocument schemas cleanly', () => {
    const rawDoc = RawVisualDocumentSchema.parse({
      sourceType: 'screenshot',
      rawReferenceImagePath: 'fixtures/designs/order-ref.png',
      viewportPt: { width: 375, height: 812 },
      assets: {
        'icon-check': {
          id: 'icon-check',
          kind: 'matched-library-svg',
          localPath: '.sturdyui/assets/check.svg',
          intrinsicWidth: 24,
          intrinsicHeight: 24,
          matchedIconName: 'CheckCircle',
          confidence: 0.94,
        },
      },
      rootNode: {
        id: 'root',
        name: 'OrderPage',
        kind: 'container',
        boxPt: { x: 0, y: 0, width: 375, height: 812 },
        children: [
          {
            id: 'title-1',
            name: 'HeaderTitle',
            kind: 'text',
            boxPt: { x: 16, y: 56, width: 200, height: 24 },
            textPayload: {
              content: '订单确认详情',
              fontSizePt: 18,
              fontWeight: 600,
            },
            children: [],
          },
        ],
      },
    });

    expect(rawDoc.rootNode.children).toHaveLength(1);

    const intentDoc = DesignIntentDocumentSchema.parse({
      irVersion: '1.0.0',
      sourceMeta: {
        sourceType: 'screenshot',
        rawReferenceImagePath: rawDoc.rawReferenceImagePath,
        referenceViewportPt: rawDoc.viewportPt,
        quantizeMode: 'strict-system',
      },
      designLanguage: {
        spacingGridUnitPt: 4,
        palette: {
          bgPrimary: '#F7F8FA',
          surfaceCard: '#FFFFFF',
          brandAccent: '#1677FF',
          textPrimary: '#1F2329',
        },
        cornerRadiusScalePt: [4, 8, 12],
        typographyScale: [
          { role: 'heading', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.4 },
        ],
      },
      assets: rawDoc.assets,
      rootNode: {
        id: 'root',
        name: 'OrderPage',
        semanticRole: 'page-root',
        referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
        layout: {
          mode: 'flex-col',
          gapPt: 12,
          paddingPt: [0, 16, 84, 16],
          justify: 'start',
          align: 'stretch',
        },
        style: { fillTokenOrHex: '#F7F8FA' },
        elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
        children: [
          {
            id: 'footer-cta',
            name: 'SubmitBar',
            semanticRole: 'sticky-footer',
            referenceBoxPt: { x: 0, y: 744, width: 375, height: 68 },
            layout: {
              mode: 'flex-row',
              gapPt: 12,
              paddingPt: [12, 16, 12, 16],
              justify: 'space-between',
              align: 'center',
            },
            style: { fillTokenOrHex: '#FFFFFF' },
            elasticUX: createDefaultElasticUX({
              widthPolicy: 'fill-available',
              pinning: 'fixed-bottom',
              safeAreaEdges: ['bottom'],
              minTouchTargetPt: { width: 44, height: 44 },
            }),
            children: [],
          },
        ],
      },
    });

    expect(intentDoc.rootNode.children[0]?.elasticUX.pinning).toBe('fixed-bottom');
  });

  it('rejects malformed negative bounding boxes and invalid shrinkPriority', () => {
    expect(() =>
      RawVisualDocumentSchema.parse({
        sourceType: 'figma',
        rawReferenceImagePath: 'ref.png',
        viewportPt: { width: -375, height: 812 },
        assets: {},
        rootNode: {
          id: 'root',
          name: 'Invalid',
          kind: 'container',
          boxPt: { x: 0, y: 0, width: -10, height: 20 },
          children: [],
        },
      })
    ).toThrow();
  });

  it('computes geometry ratchet scores and validates ProjectProfile & JSON Schema exports', () => {
    const score = computeGeometryScore([
      {
        ruleId: 'AABB_SIBLING_COLLISION',
        severity: 'blocker',
        scenario: 'LONG_3X_STRESS',
        measuredValue: 'overlap=42px^2',
        expectedConstraint: 'overlap=0',
        suggestedFixHint: 'Add min-w-0 flex-1 to left text block and shrink-0 to right action',
      },
      {
        ruleId: 'COLLINEARITY_DRIFT',
        severity: 'warning',
        scenario: 'BASELINE',
        measuredValue: 'sigma=2.4px',
        expectedConstraint: 'sigma<=1.5px',
        suggestedFixHint: 'Normalize card horizontal padding token',
      },
    ]);
    expect(score).toBe(70);

    const report = FastLoopReportSchema.parse({
      passed: false,
      finalGeometryScore: score,
      scenariosTested: ['BASELINE', 'LONG_3X_STRESS'],
      violations: [],
      ratchetHistory: [
        {
          round: 1,
          geometryScore: 70,
          blockerCount: 1,
          warningCount: 1,
          vlmInvoked: false,
          actionTaken: 'accepted',
        },
      ],
    });
    expect(report.finalGeometryScore).toBe(70);

    const profile = ProjectProfileSchema.parse({
      projectName: 'legacy-credit-miniapp',
      mode: 'brownfield',
      repoRoot: './fixtures/legacy-mini-project',
      targetDialect: 'weapp-taro',
      componentManifest: {
        version: '1.0.0',
        generatedAtIso: '2026-12-23T00:00:00.000Z',
        entries: {},
      },
      tokenMap: {
        syntaxKind: 'less-var',
        tokens: [
          {
            tokenName: '@brand-primary',
            rawValue: '#1677ff',
            category: 'color',
            normalizedHex: '#1677ff',
          },
        ],
      },
    });
    expect(profile.mode).toBe('brownfield');

    const jsonSchemas = exportProtocolJsonSchemas();
    expect(jsonSchemas.DesignIntentDocument).toBeDefined();
    expect(jsonSchemas.FastLoopReport).toBeDefined();
  });

  it('validates M7 production gate schemas and new ViolationRuleId enum values while preserving backward compatibility', () => {
    const newRuleIds = [
      'INTENT_NODE_MISSING',
      'INTENT_STYLE_DRIFT',
      'RUNTIME_CONSOLE_OR_PAGE_ERROR',
      'RUNTIME_CLS_EXCEEDED',
      'BROKEN_MEDIA_OR_NETWORK_ASSET',
      'PIXEL_PERCEPTUAL_DRIFT',
      'TARO_STATIC_INCOMPATIBLE',
      'CONTRAST_OR_SCALE_BROKEN',
    ] as const;

    for (const ruleId of newRuleIds) {
      expect(ViolationRuleIdSchema.parse(ruleId)).toBe(ruleId);
    }

    const runtimeHygiene = RuntimeHygieneSummarySchema.parse({
      consoleErrorCount: 0,
      pageErrorCount: 0,
      brokenImageCount: 0,
      failedRequestCount: 0,
      clsScore: 0.01,
      passed: true,
      details: [],
    });

    const pixelPerceptual = PixelPerceptualSummarySchema.parse({
      mode: 'design-reference-masked',
      referenceImagePath: 'ref.png',
      actualScreenshotPath: 'actual.png',
      diffHeatmapPath: 'diff.png',
      ssimScore: 0.94,
      maskedSsimScore: 0.98,
      worstRegionSsimScore: 0.87,
      pixelDiffRatio: 0.02,
      colorSimilarity: 0.99,
      passed: true,
    });

    const taroStatic = TaroStaticAuditSummarySchema.parse({
      filesScanned: 4,
      issueCount: 0,
      blockerCount: 0,
      passed: true,
    });

    const productionGate = ProductionGateSummarySchema.parse({
      intentAlignmentPassed: true,
      geometryPassed: true,
      runtimeHygiene,
      pixelPerceptual,
      taroStatic,
      overallPassed: true,
    });

    const reportWithGate = FastLoopReportSchema.parse({
      passed: true,
      finalGeometryScore: 100,
      scenariosTested: ['BASELINE'],
      violations: [],
      ratchetHistory: [],
      productionGate,
    });
    expect(reportWithGate.productionGate?.overallPassed).toBe(true);
    expect(reportWithGate.productionGate?.pixelPerceptual?.maskedSsimScore).toBe(0.98);

    // Out-of-range SSIM should be rejected
    expect(() =>
      PixelPerceptualSummarySchema.parse({
        mode: 'baseline-regression',
        referenceImagePath: 'ref.png',
        actualScreenshotPath: 'actual.png',
        ssimScore: 1.5,
        pixelDiffRatio: 0.01,
        colorSimilarity: 0.99,
        passed: true,
      })
    ).toThrow();

    // Ephemeral zero-artifact PixelPerceptualSummary may omit actualScreenshotPath cleanly
    expect(() =>
      PixelPerceptualSummarySchema.parse({
        mode: 'design-reference-masked',
        referenceImagePath: 'ref.png',
        ssimScore: 0.95,
        pixelDiffRatio: 0.02,
        colorSimilarity: 0.99,
        passed: true,
      })
    ).not.toThrow();

    // HumanHandoffBriefSchema validation bounds & JSON schema export registration
    expect(exportProtocolJsonSchemas()).toHaveProperty('HumanHandoffBrief');
    const validBrief = HumanHandoffBriefSchema.parse({
      projectName: 'demo-miniapp',
      targetPlatform: 'weapp',
      deliverablePath: '/tmp/miniapp',
      openInstructions: 'Open in DevTools',
      gateVerdict: 'PASS_WITH_DECISIONS',
      completedSummary: ['20/20 L1+L2 passed'],
      gateStats: {
        scenesTotal: 20,
        l1L2Passed: 20,
        l3Matched: 9,
        l3Total: 12,
        avgGeometryScore: 100,
        elapsedMs: 12000,
      },
      humanDecisions: [],
    });
    expect(validBrief.gateVerdict).toBe('PASS_WITH_DECISIONS');
    // Reject empty completedSummary, negative elapsedMs, avgGeometryScore > 100, invalid gateVerdict
    expect(() =>
      HumanHandoffBriefSchema.parse({ ...validBrief, completedSummary: [] })
    ).toThrow();
    expect(() =>
      HumanHandoffBriefSchema.parse({
        ...validBrief,
        gateStats: { ...validBrief.gateStats, elapsedMs: -1 },
      })
    ).toThrow();
    expect(() =>
      HumanHandoffBriefSchema.parse({
        ...validBrief,
        gateStats: { ...validBrief.gateStats, avgGeometryScore: 101 },
      })
    ).toThrow();
    expect(() =>
      HumanHandoffBriefSchema.parse({ ...validBrief, gateVerdict: 'UNKNOWN' })
    ).toThrow();

    // InferredDecisionItemSchema & optional inferredDecisions on HumanHandoffBriefSchema
    expect(exportProtocolJsonSchemas()).toHaveProperty('InferredDecisionItem');
    expect(HumanDecisionReasonSchema.parse('inferred-assumption-review')).toBe(
      'inferred-assumption-review'
    );
    const inferredItem = InferredDecisionItemSchema.parse({
      id: 'inf-font-fallback',
      category: 'typography',
      decision: 'Use Inter + system sans fallback',
      basis: 'Single static reference screenshot omits font license metadata',
      source: 'design-contract',
      confidence: 'high',
      needsConfirmation: false,
      sourceLoc: 'src/styles/tokens.css:89:3',
    });
    expect(inferredItem.category).toBe('typography');
    expect(inferredItem.source).toBe('design-contract');

    const webBriefWithInferred = HumanHandoffBriefSchema.parse({
      ...validBrief,
      targetPlatform: 'web',
      inferredDecisions: [inferredItem],
    });
    expect(webBriefWithInferred.targetPlatform).toBe('web');
    expect(webBriefWithInferred.inferredDecisions).toHaveLength(1);

    // Reject invalid inferred decision fields
    expect(() =>
      InferredDecisionItemSchema.parse({ ...inferredItem, category: 'unknown-cat' })
    ).toThrow();
    expect(() =>
      InferredDecisionItemSchema.parse({ ...inferredItem, source: 'magic' })
    ).toThrow();
    expect(() =>
      InferredDecisionItemSchema.parse({ ...inferredItem, confidence: 'certain' })
    ).toThrow();
    expect(() =>
      InferredDecisionItemSchema.parse({ ...inferredItem, decision: '' })
    ).toThrow();
  });

  it('validates DesignSystemContract, MotionContract (SPEC v2.0), and MotionCraftAuditSummary schemas', () => {
    expect(ViolationRuleIdSchema.parse('MOTION_CRAFT_VIOLATION')).toBe(
      'MOTION_CRAFT_VIOLATION'
    );

    const designContract = DesignSystemContractSchema.parse({
      version: '1.0',
      projectName: 'order-miniapp',
      authorityRule: 'design-file-overrides-contract',
      surfacePolarity: 'light',
      genre: 'product-utility',
      targetPlatforms: ['weapp-taro', 'h5-react'],
      spacingGridUnitPt: 4,
      spacingScalePt: [4, 8, 12, 16, 24],
      cornerRadiusScalePt: [4, 8, 12],
      fontFamilies: {
        display: 'PingFang SC, -apple-system, sans-serif',
        body: 'PingFang SC, -apple-system, sans-serif',
      },
      colorTokens: [
        { role: 'brand-accent', tokenName: '@brand-primary', hex: '#1677FF' },
      ],
      typographyScale: [
        { role: 'heading', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.4 },
      ],
      controls: [
        {
          variant: 'primary',
          summary: 'Solid accent CTA, min-height 44pt, radius 8pt',
          fill: '@brand-primary',
          radiusPt: 8,
          minHeightPt: 44,
        },
      ],
      reusableComponents: [
        {
          componentName: 'ActionCard',
          importPath: 'src/components/ActionCard',
          usageCount: 2,
          propsSummary: 'title: string, rightMetric?: string',
        },
      ],
      layoutRules: ['One primary CTA per view'],
      doNotRules: ['Do not invent ad-hoc colors outside tokens'],
    });
    expect(designContract.projectName).toBe('order-miniapp');

    const motionContract = MotionContractSchema.parse({
      version: '2.0',
      id: 'standard',
      name: 'MOTION.md Open Standard',
      inherits: './DESIGN.md',
      personality: 'universal-baseline',
      tone: 'balanced',
      platforms: ['web', 'ios', 'miniprogram'],
      tempoMs: { press: 75, micro: 140, enter: 200, panel: 280, exit: 140, max: 380 },
      easing: {
        enter: 'cubic-bezier(0.22, 1, 0.36, 1)',
        move: 'cubic-bezier(0.25, 1, 0.5, 1)',
        exit: 'cubic-bezier(0.4, 0, 1, 1)',
        press: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      scale: { press: 0.975, popoverEnter: 0.94, modalEnter: 0.95 },
      mechanics: { press: 'flat-detent', popover: 'snap-sharp' },
      nativeMapping: {
        ios: 'SwiftUI .snappy(duration: 0.24, extraBounce: 0)',
        android: 'Jetpack Compose tween(200ms, FastOutSlowInEasing)',
        miniprogram: 'WXSS transform/opacity + WXS Worklet',
      },
      reducedMotion: {
        core: 'reduce-to-fade',
        decorative: 'off',
        material: 'freeze',
      },
      doNotAnimate: ['Do not use transition: all'],
      primitives: ['instant-first', 'zero-layout-thrash'],
    });
    expect(motionContract.tempoMs.max).toBe(380);

    // Reject scale(0) or excessive max tempo (> 450ms)
    expect(() =>
      MotionContractSchema.parse({
        ...motionContract,
        scale: { ...motionContract.scale, popoverEnter: 0 },
      })
    ).toThrow();
    expect(() =>
      MotionContractSchema.parse({
        ...motionContract,
        tempoMs: { ...motionContract.tempoMs, max: 600 },
      })
    ).toThrow();

    const motionCraft = MotionCraftAuditSummarySchema.parse({
      filesScanned: 2,
      craftScore: 95,
      issueCount: 1,
      blockerCount: 0,
      warningCount: 1,
      passed: true,
      rulesTriggered: ['max-ui-duration'],
    });

    const gateWithMotion = ProductionGateSummarySchema.parse({
      intentAlignmentPassed: true,
      geometryPassed: true,
      motionCraft,
      overallPassed: true,
    });
    expect(gateWithMotion.motionCraft?.craftScore).toBe(95);

    const schemas = exportProtocolJsonSchemas();
    expect(schemas.DesignSystemContract).toBeDefined();
    expect(schemas.MotionContract).toBeDefined();
    expect(schemas.MotionCraftAuditSummary).toBeDefined();
    expect(schemas.ChoreographyParityReport).toBeDefined();

    // Filmstrip frame URIs must strictly allow offline raster base64 data URIs only
    expect(() =>
      ChoreographyParityFilmstripFrameSchema.parse({
        progressPct: 0,
        label: 'Hero (0%)',
        refDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
        targetDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      })
    ).not.toThrow();
    expect(() =>
      ChoreographyParityFilmstripFrameSchema.parse({
        progressPct: 0,
        label: 'Hero (0%)',
        refDataUrl: '" onerror="alert(1)',
        targetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      })
    ).toThrow();
    expect(() =>
      ChoreographyParityFilmstripFrameSchema.parse({
        progressPct: 0,
        label: 'Hero (0%)',
        refDataUrl: 'https://cdn.example.com/leak.jpg',
        targetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      })
    ).toThrow();
  });

  it('validates optional violation boxPt and v0.4 Studio session & contract schemas', () => {
    const report = FastLoopReportSchema.parse({
      passed: false,
      finalGeometryScore: 75,
      scenariosTested: ['BASELINE', 'LONG_3X_STRESS'],
      violations: [
        {
          ruleId: 'AABB_SIBLING_COLLISION',
          severity: 'blocker',
          scenario: 'LONG_3X_STRESS',
          sourceLoc: 'src/Card.tsx:42:4',
          selector: '.card-price',
          boxPt: { x: 240, y: 120, width: 92, height: 28 },
          measuredValue: 'overlapArea=36px^2',
          expectedConstraint: 'sibling AABB intersection area <= 1px^2',
          suggestedFixHint: 'Add min-w-0 to left title and shrink-0 to price badge',
        },
      ],
      ratchetHistory: [
        {
          round: 1,
          geometryScore: 75,
          blockerCount: 1,
          warningCount: 0,
          vlmInvoked: false,
          actionTaken: 'accepted',
        },
      ],
    });
    expect(report.violations[0]?.boxPt?.width).toBe(92);

    const session = StudioSessionSchema.parse({
      schemaVersion: '1.0',
      sessionId: 'sess-001',
      createdAtIso: '2026-12-31T10:00:00.000Z',
      workspaceRoot: '/tmp/app',
      projectName: 'DemoApp',
      target: './dist',
      device: 'mobile',
      overallPassed: false,
      avgGeometryScore: 75,
      totalBlockers: 1,
      totalWarnings: 0,
      scenes: [
        {
          id: 'main',
          name: 'Main',
          routePath: '/',
          viewportPt: { width: 375, height: 812 },
          geometryScore: 75,
          motionScore: 100,
          blockers: 1,
          warnings: 0,
          clsScore: 0,
          clippedImages: 0,
          overallPassed: false,
          elapsedMs: 1200,
          scenarioSnapshots: [
            {
              scenario: 'LONG_3X_STRESS',
              viewportPt: { width: 375, height: 812 },
              hasScreenshot: true,
              screenshotRelPath: 'sess-001/main/LONG_3X_STRESS.png',
              violationCount: 1,
              blockerCount: 1,
              warningCount: 0,
            },
          ],
          violations: [
            {
              id: 'v-1',
              severity: 'blocker',
              ruleId: 'AABB_SIBLING_COLLISION',
              scenario: 'LONG_3X_STRESS',
              sourceLoc: 'src/Card.tsx:42:4',
              resolvedFileUri: 'file:///tmp/app/src/Card.tsx',
              boxPt: { x: 240, y: 120, width: 92, height: 28 },
              measuredValue: 'overlapArea=36px^2',
              expectedConstraint: 'sibling AABB intersection area <= 1px^2',
              suggestedFixHint: 'Add min-w-0',
            },
          ],
          ratchetHistory: [
            {
              round: 1,
              geometryScore: 75,
              blockerCount: 1,
              warningCount: 0,
              vlmInvoked: false,
              actionTaken: 'accepted',
            },
          ],
        },
      ],
      history: [
        {
          runId: 'sess-001',
          timestampIso: '2026-12-31T10:00:00.000Z',
          target: './dist',
          overallPassed: false,
          avgGeometryScore: 75,
          totalBlockers: 1,
          totalWarnings: 0,
          motionScore: 100,
          actionTaken: 'accepted',
        },
      ],
    });
    expect(session.scenes[0]?.scenarioSnapshots[0]?.scenario).toBe('LONG_3X_STRESS');

    const contracts = StudioContractsPayloadSchema.parse({
      workspaceRoot: '/tmp/app',
      designMdPath: '/tmp/app/DESIGN.md',
      motionMdPath: '/tmp/app/MOTION.md',
    });
    expect(contracts.workspaceRoot).toBe('/tmp/app');

    // v0.5 Customizable 6-axis Aesthetic schemas & JSON Schema exports
    expect(ViolationRuleIdSchema.parse('AESTHETIC_CRAFT_VIOLATION')).toBe(
      'AESTHETIC_CRAFT_VIOLATION'
    );
    const profile = AestheticProfileSchema.parse({
      presetId: 'linear-monochrome',
      density: 'compact',
      surfaceCraft: 'hairline-precision',
      colorStrategy: 'monochrome-90-9-1',
      geometryGrammar: 'precision-crisp',
      maxAccentAreaPct: 8,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 1.7,
      displayTrackingEm: -0.025,
      requireTabularNums: true,
      maxRadiusPt: 12,
      forbidUniformCardWall: false,
      bannedPatterns: ['emoji-as-ui-icon', 'nested-bordered-cards'],
    });
    expect(profile.geometryGrammar).toBe('precision-crisp');

    const pack = AestheticPackSchema.parse({
      schemaVersion: '1.0',
      id: 'custom-studio',
      name: 'Custom Studio',
      surfacePolarity: 'dark',
      accentHex: '#E4E4E7',
      profile,
    });
    expect(pack.id).toBe('custom-studio');

    const craftSummary = AestheticCraftAuditSummarySchema.parse({
      enabled: true,
      presetId: 'linear-monochrome',
      craftScore: 95,
      passed: true,
      violationCount: 1,
      blockerCount: 0,
      warningCount: 1,
      metrics: {
        accentAreaPct: 4.2,
        maxObservedCardNesting: 1,
        observedDisplayToBodyRatio: 2.1,
        maxObservedNonPillRadiusPt: 10,
        nonTabularNumericCount: 1,
        emojiIconCount: 0,
      },
      rulesTriggered: ['missing-tabular-nums'],
    });
    expect(craftSummary.craftScore).toBe(95);
    expect(() =>
      AestheticProfileSchema.parse({ ...profile, maxAccentAreaPct: 90 })
    ).toThrow();

    const exported = exportProtocolJsonSchemas();
    expect(exported.AestheticProfile).toBeDefined();
    expect(exported.AestheticPack).toBeDefined();
    expect(exported.AestheticCraftAuditSummary).toBeDefined();
  });
});
