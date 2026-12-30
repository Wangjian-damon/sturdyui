import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HostRenderSnapshotSchema } from '@sturdyui/protocol';
import {
  formatHumanHandoffBriefMarkdown,
  generateChoreographyParityBoardHtml,
  generateMultiPageSignoffHtml,
  generateSignoffBoardHtml,
  H5WebKitProbe,
  IosSimulatorProbe,
  parseIdbAccessibilityTree,
  resolveProbeChromiumExecutable,
  WeappHostProbe,
  type CustomWeappHeadlessDriver,
} from '../src/index';

function resolveBrokenFixture(): string {
  const fromPkg = resolve(
    process.cwd(),
    '../../fixtures/chaos-html/broken-layout-sample.html'
  );
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures/chaos-html/broken-layout-sample.html');
}

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/probes-host M6 verification', () => {
  it('captures BASELINE and LONG_3X_STRESS snapshots via H5WebKitProbe (iPhone 15 Pro)', async () => {
    const outDir = createTempDir('sturdyui-m6-webkit-');
    const probe = new H5WebKitProbe({ outputDir: outDir });
    const fixture = resolveBrokenFixture();

    const baseSnap = await probe.mountAndCapture(fixture, 'BASELINE');
    const stressSnap = await probe.mountAndCapture(fixture, 'LONG_3X_STRESS');

    expect(() => HostRenderSnapshotSchema.parse(baseSnap)).not.toThrow();
    expect(() => HostRenderSnapshotSchema.parse(stressSnap)).not.toThrow();
    expect(baseSnap.platform).toBe('h5-webkit');
    expect(baseSnap.viewportPt.width).toBe(393);
    expect(existsSync(baseSnap.screenshotPath)).toBe(true);
    expect(existsSync(stressSnap.screenshotPath)).toBe(true);
    expect(baseSnap.nodes.length).toBeGreaterThan(0);
    expect(baseSnap.platformDiagnostics.some((d) => d.startsWith('engine='))).toBe(true);
  });

  it('supports pluggable CustomWeappHeadlessDriver and iOS Simulator precheck + idb accessibility tree parsing', async () => {
    const outDir = createTempDir('sturdyui-m6-weapp-ios-');
    const mockPngPath = join(outDir, 'weapp-base.png');
    // Minimal 1x1 PNG bytes
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    writeFileSync(mockPngPath, png1x1);

    const customDriver: CustomWeappHeadlessDriver = {
      async capturePageSnapshot(pageRoute, scenario) {
        return {
          platform: 'weapp-native',
          scenario,
          viewportPt: { width: 375, height: 812, dpr: 2 },
          safeAreaInsetsPt: [44, 0, 34, 0],
          screenshotPath: mockPngPath,
          nodes: [
            {
              intentNodeId: 'card-plan',
              sourceLoc: 'src/pages/OrderPage.tsx:7:6',
              framePt: { x: 16, y: 100, width: 343, height: 116 },
              isClipped: scenario === 'LONG_3X_STRESS',
              lineCount: scenario === 'LONG_3X_STRESS' ? 3 : 1,
              fontSizePt: 15,
            },
          ],
          platformDiagnostics: [`custom-driver route=${pageRoute}`],
        };
      },
    };

    const weappProbe = new WeappHostProbe({ customDriver });
    const weappBase = await weappProbe.mountAndCapture('/pages/order/index', 'BASELINE');
    const weappStress = await weappProbe.mountAndCapture('/pages/order/index', 'LONG_3X_STRESS');
    expect(weappBase.platform).toBe('weapp-native');
    expect(weappStress.nodes[0]?.isClipped).toBe(true);

    // Test iOS Simulator precheck (mocked no-booted-simulator returns structured result without crashing)
    const iosProbe = new IosSimulatorProbe({
      outputDir: outDir,
      hostPlatform: 'darwin',
      execCommand: async (cmd) => {
        if (cmd === 'xcrun') {
          return { stdout: JSON.stringify({ devices: {} }), stderr: '' };
        }
        throw new Error('idb not installed');
      },
    });

    const precheck = await iosProbe.precheck();
    expect(precheck.available).toBe(false);
    expect(precheck.xcrunAvailable).toBe(true);
    expect(precheck.diagnostics.length).toBeGreaterThan(0);

    const iosSnap = await iosProbe.mountAndCapture('myapp://order', 'BASELINE');
    expect(() => HostRenderSnapshotSchema.parse(iosSnap)).not.toThrow();
    expect(iosSnap.platformDiagnostics).toContain('precheck_failed');

    // Verify fallback SVG properly XML-escapes &, <, > in diagnostic messages
    const xmlEscapeProbe = new IosSimulatorProbe({
      outputDir: outDir,
      hostPlatform: 'darwin',
      execCommand: async () => {
        throw new Error('xcrun <failed> && stderr > 0');
      },
    });
    const xmlSnap = await xmlEscapeProbe.mountAndCapture('myapp://order', 'LONG_3X_STRESS');
    const svgXml = readFileSync(xmlSnap.screenshotPath, 'utf8');
    expect(svgXml).toContain('&lt;failed&gt;');
    expect(svgXml).toContain('&amp;&amp;');

    // Test idb ui describe-all --json parser
    const parsedNodes = parseIdbAccessibilityTree(
      JSON.stringify([
        {
          AXUniqueId: 'btn-pay',
          frame: { x: 16, y: 756, width: 343, height: 44 },
          children: [
            {
              AXUniqueId: 'overflow-badge',
              frame: { x: 350, y: 100, width: 80, height: 24 },
            },
          ],
        },
      ]),
      393
    );
    expect(parsedNodes).toHaveLength(2);
    expect(parsedNodes[0]?.isClipped).toBe(false);
    expect(parsedNodes[1]?.isClipped).toBe(true);

    // Generate single-file zero-CDN HTML signoff board
    const boardPath = await generateSignoffBoardHtml({
      title: 'Order Detail Signoff',
      rawReferenceImagePath: mockPngPath,
      snapshots: [weappBase, weappStress],
      outputHtmlPath: join(outDir, 'sturdyui-signoff-report.html'),
    });

    expect(existsSync(boardPath)).toBe(true);
    const html = readFileSync(boardPath, 'utf8');
    expect(html).toContain('Order Detail Signoff');
    expect(html).toContain('data:image/png;base64,');
    expect(html).toContain('anomaly-box');
    expect(html).toContain('cols-3');
    expect(html).not.toMatch(/https?:\/\/cdn\./i);

    // Generate 4-Column Executive Production Signoff Board with Gate Scorecard & Heatmap
    const heatmapPngPath = join(outDir, 'diff-heatmap.png');
    writeFileSync(heatmapPngPath, png1x1);
    const prodBoardPath = await generateSignoffBoardHtml({
      title: 'Order Detail 4-Tier Production Signoff',
      rawReferenceImagePath: mockPngPath,
      snapshots: [weappBase, weappStress],
      violations: [
        {
          ruleId: 'RUNTIME_CLS_EXCEEDED',
          severity: 'blocker',
          scenario: 'BASELINE',
          measuredValue: 'CLS=0.140',
          expectedConstraint: 'CLS<=0.050',
          suggestedFixHint: 'Reserve dimensions for late-loading banner.',
        },
        {
          ruleId: 'MOTION_CRAFT_VIOLATION',
          severity: 'blocker',
          scenario: 'BASELINE',
          measuredValue: '[no-scale-zero] scale(0)',
          expectedConstraint: 'scale >= 0.94',
          suggestedFixHint: 'Replace scale(0) with scale(0.95).',
        },
      ],
      productionGate: {
        intentAlignmentPassed: true,
        geometryPassed: true,
        runtimeHygiene: {
          consoleErrorCount: 0,
          pageErrorCount: 0,
          brokenImageCount: 0,
          failedRequestCount: 0,
          clsScore: 0.002,
          passed: true,
          details: [],
        },
        motionCraft: {
          filesScanned: 2,
          craftScore: 80,
          issueCount: 1,
          blockerCount: 1,
          warningCount: 0,
          passed: false,
          rulesTriggered: ['no-scale-zero'],
        },
        pixelPerceptual: {
          mode: 'design-reference-masked',
          referenceImagePath: mockPngPath,
          actualScreenshotPath: mockPngPath,
          diffHeatmapPath: heatmapPngPath,
          ssimScore: 0.9612,
          maskedSsimScore: 0.9915,
          pixelDiffRatio: 0.0124,
          colorSimilarity: 0.998,
          passed: true,
        },
        taroStatic: {
          filesScanned: 2,
          issueCount: 0,
          blockerCount: 0,
          passed: true,
        },
        overallPassed: true,
      },
      outputHtmlPath: join(outDir, 'sturdyui-4col-signoff-report.html'),
    });

    const prodHtml = readFileSync(prodBoardPath, 'utf8');
    expect(prodHtml).toContain('cols-4');
    expect(prodHtml).toContain('Gate L1');
    expect(prodHtml).toContain('Gate L1.5 · Motion &amp; Craft');
    expect(prodHtml).toContain('80/100');
    expect(prodHtml).toContain('L1.5 Motion');
    expect(prodHtml).toContain('Gate L2');
    expect(prodHtml).toContain('<div><span>Total L2 Issues</span><strong>0</strong></div>');
    expect(prodHtml).toContain('Gate L3');
    expect(prodHtml).toContain('Taro Static Compat');
    expect(prodHtml).toContain('Pixel Diff Heatmap');
    expect(prodHtml).toContain('99.15%');
    expect(prodHtml).toContain('GATE PASS');
    expect(prodHtml).toContain('RUNTIME_CLS_EXCEEDED');
    expect(prodHtml).toContain('L1 Hygiene');
    expect(prodHtml).not.toMatch(/https?:\/\/cdn\./i);

    // Generate Multi-Page Executive Signoff Dashboard HTML
    const multiBoardPath = await generateMultiPageSignoffHtml({
      title: 'Full-Project UI Audit',
      projectName: 'demo-miniapp',
      environmentFindings: ['h5.compile.include missing shared package'],
      scenes: [
        {
          id: 'A01',
          name: 'Home Guest',
          routePath: '/pages/home/index',
          sessionPreset: 'guest',
          figmaSample: 'A01',
          referencePreviewPath: mockPngPath,
          baselinePreviewPath: mockPngPath,
          diffHeatmapPreviewPath: heatmapPngPath,
          report: {
            passed: false,
            finalGeometryScore: 75,
            scenariosTested: ['BASELINE', 'LONG_3X_STRESS'],
            violations: [
              {
                ruleId: 'FIXED_FOOTER_OCCLUSION',
                severity: 'blocker',
                scenario: 'BASELINE',
                measuredValue: 'overlap 14px',
                expectedConstraint: '0px overlap',
                suggestedFixHint: 'Add bottom padding',
              },
            ],
            ratchetHistory: [],
            productionGate: {
              intentAlignmentPassed: true,
              geometryPassed: false,
              pixelPerceptual: {
                mode: 'design-reference-masked',
                referenceImagePath: mockPngPath,
                actualScreenshotPath: mockPngPath,
                diffHeatmapPath: heatmapPngPath,
                ssimScore: 0.72,
                maskedSsimScore: 0.81,
                worstRegionSsimScore: 0.54,
                pixelDiffRatio: 0.21,
                colorSimilarity: 0.96,
                passed: false,
              },
              overallPassed: false,
            },
          },
        },
        {
          id: 'card',
          name: 'Bank Card Placeholder',
          routePath: '/pages/card/index',
          sessionPreset: 'ready',
          baselinePreviewPath: mockPngPath,
          report: {
            passed: true,
            finalGeometryScore: 100,
            scenariosTested: ['BASELINE'],
            violations: [],
            ratchetHistory: [],
            productionGate: {
              intentAlignmentPassed: true,
              geometryPassed: true,
              overallPassed: true,
            },
          },
        },
      ],
      assetAudit: {
        assetsRoot: '/tmp/assets',
        totalAssets: 2,
        rasterPngOrWebpCount: 1,
        opaquePngOrWebpCount: 1,
        highRiskStickerCount: 1,
        svgCount: 1,
        items: [
          {
            relativePath: 'brand/logo.png',
            format: 'png',
            width: 840,
            height: 110,
            transparentPct: 0,
            cornerHex: '#F8F8F8',
            cornerUniformityMaxDist: 0,
            hasCompanionSvg: false,
            risk: 'high-risk-opaque-sticker',
            recommendation: 'Run alpha matting',
          },
          {
            relativePath: '<script>xss()</script>.png',
            format: 'png',
            width: 24,
            height: 24,
            transparentPct: 0,
            cornerHex: '#fff;background:url(javascript:alert(1))',
            cornerUniformityMaxDist: 0,
            hasCompanionSvg: false,
            risk: 'high-risk-opaque-sticker',
            recommendation: 'Check hex sanitization',
          },
        ],
      },
      taroStaticAudit: {
        summary: { filesScanned: 10, issueCount: 2, blockerCount: 0, passed: true },
        violations: [],
      },
      outputHtmlPath: join(outDir, 'sturdyui-multi-page-signoff.html'),
    });

    expect(existsSync(multiBoardPath)).toBe(true);
    const multiHtml = readFileSync(multiBoardPath, 'utf8');
    expect(multiHtml).toContain('Full-Project UI Audit');
    expect(multiHtml).toContain('Home Guest');
    expect(multiHtml).toContain('Bank Card Placeholder');
    expect(multiHtml).toContain('FIXED_FOOTER_OCCLUSION');
    expect(multiHtml).toContain('OPAQUE STICKER');
    expect(multiHtml).toContain('NO FIGMA REF');
    expect(multiHtml).toContain('h5.compile.include missing shared package');
    // CSS swatch injection MUST NOT render an inline style attribute for invalid cornerHex
    expect(multiHtml).not.toContain('style="background:#fff;background:url');
    // HTML special characters MUST be escaped
    expect(multiHtml).toContain('&lt;script&gt;xss()&lt;/script&gt;.png');
    expect(multiHtml).not.toContain('<script>xss()</script>');
    expect(multiHtml).not.toMatch(/https?:\/\/cdn\./i);

    // Empty scenes array MUST NOT report false PASS ("NO SCENES AUDITED")
    const emptyBoardPath = await generateMultiPageSignoffHtml({
      title: 'Empty Project Audit',
      projectName: 'empty-app',
      scenes: [],
      outputHtmlPath: join(outDir, 'sturdyui-empty-multi-page.html'),
    });
    const emptyHtml = readFileSync(emptyBoardPath, 'utf8');
    expect(emptyHtml).toContain('NO SCENES AUDITED');
    expect(emptyHtml).toContain('PROJECT GATE BLOCKED');

    // Interactive filter & Expand All Drawers round-trip sync verified in Playwright
    const { chromium, webkit } = await import('playwright');
    const uiBrowser = await chromium
      .launch({ headless: true, channel: 'chrome' })
      .catch(() => chromium.launch({ headless: true }))
      .catch(() => webkit.launch({ headless: true }));
    try {
      const uiPage = await uiBrowser.newPage({ viewport: { width: 1280, height: 800 } });
      await uiPage.goto(`file://${multiBoardPath}`, { waitUntil: 'load' });

      // Filter to Passed (1 row), expand all, then switch back to All (2 rows)
      await uiPage.click('button[data-filter="passed"]');
      await uiPage.click('#expand-all-btn');
      expect(await uiPage.locator('#expand-all-btn').innerText()).toBe('Collapse All Drawers');
      await uiPage.click('button[data-filter="all"]');
      // Only 1 of 2 visible rows is expanded -> button must re-sync back to Expand All Drawers!
      expect(await uiPage.locator('#expand-all-btn').innerText()).toBe('Expand All Drawers');
      // Hide previously expanded row by switching to Blocked, then back to All -> button text must reset to Inspect ▾
      await uiPage.click('button[data-filter="blocked"]');
      await uiPage.click('button[data-filter="all"]');
      const cardBtnText = await uiPage
        .locator('tr.scene-row', { hasText: 'Bank Card Placeholder' })
        .locator('.inspect-btn')
        .innerText();
      expect(cardBtnText).toBe('Inspect ▾');
    } finally {
      await uiBrowser.close();
    }

    // Format concise Human-by-Exception Handoff Brief Markdown (no HTML bloat by default)
    const briefMd = formatHumanHandoffBriefMarkdown({
      projectName: 'demo-miniapp 小程序',
      targetPlatform: 'weapp',
      deliverablePath: '/workspace/apps/miniapp',
      openInstructions: '在微信开发者工具直接打开该目录查看成品。',
      gateVerdict: 'PASS_WITH_DECISIONS',
      completedSummary: [
        '20/20 场景 L1+L2 强门禁全部通过（均分 G=100）。',
        '28 张实底 PNG 已完成去底，Taro 静态审计 0 告警。',
      ],
      gateStats: {
        scenesTotal: 20,
        l1L2Passed: 20,
        l3Matched: 9,
        l3Total: 12,
        taroIssues: 0,
        opaquePngRisks: 0,
        avgGeometryScore: 100,
        elapsedMs: 14200,
      },
      humanDecisions: [
        {
          id: 'c01-debt-list',
          area: 'C01 首页借据列表',
          question: '保留在双入口下方还是按 Figma 隐藏？',
          recommendation: '保留现网功能区',
          reason: 'product-vs-design-diff',
        },
      ],
    });
    expect(briefMd).toContain('# demo-miniapp 小程序 · 交付简报（微信小程序）');
    expect(briefMd).toContain('L1+L2: 20/20 (均分 G=100)');
    expect(briefMd).toContain('C01 首页借据列表');
    expect(briefMd).not.toContain('排障附件');

    const passNoDecisionsMd = formatHumanHandoffBriefMarkdown({
      projectName: 'clean-h5',
      targetPlatform: 'h5',
      deliverablePath: '/workspace/dist',
      openInstructions: '直接预览 dist。',
      gateVerdict: 'PASS',
      completedSummary: ['全量门禁绿灯。'],
      gateStats: {
        scenesTotal: 4,
        l1L2Passed: 4,
        l3Matched: 4,
        l3Total: 4,
        avgGeometryScore: 100,
        elapsedMs: 3200,
      },
      humanDecisions: [],
      debugArtifacts: { htmlBoardPath: '/tmp/debug.html' },
    });
    expect(passNoDecisionsMd).toContain('无，工程与视觉门禁已全量通过');
    expect(passNoDecisionsMd).toContain('HTML 排障看板: `/tmp/debug.html`');

    // BLOCKED verdict with empty humanDecisions MUST NOT claim "safe to submit"
    const blockedEmptyMd = formatHumanHandoffBriefMarkdown({
      projectName: 'blocked-app',
      targetPlatform: 'weapp',
      deliverablePath: '/workspace/miniapp',
      openInstructions: '修复后打开',
      gateVerdict: 'BLOCKED',
      completedSummary: ['L1+L2 门禁通过 18/20 个场景。'],
      gateStats: {
        scenesTotal: 20,
        l1L2Passed: 18,
        l3Matched: 8,
        l3Total: 12,
        avgGeometryScore: 80,
        elapsedMs: 11000,
      },
      humanDecisions: [],
    });
    expect(blockedEmptyMd).toContain('BLOCKED');
    expect(blockedEmptyMd).toContain('禁止直接验收或提交');
    expect(blockedEmptyMd).not.toContain('可直接验收或提交');

    const blockedWithEscMd = formatHumanHandoffBriefMarkdown({
      projectName: 'blocked-app',
      targetPlatform: 'weapp',
      deliverablePath: '/workspace/miniapp',
      openInstructions: '修复后打开',
      gateVerdict: 'BLOCKED',
      completedSummary: ['L1+L2 门禁通过 19/20 个场景。'],
      gateStats: {
        scenesTotal: 20,
        l1L2Passed: 19,
        l3Matched: 8,
        l3Total: 12,
        avgGeometryScore: 90,
        elapsedMs: 10000,
      },
      humanDecisions: [
        {
          id: 'blocked-A01',
          area: '场景 A01 门禁阻断',
          question: '触发 UNHANDLED_TEXT_CLIP',
          recommendation: '补齐 overflow-wrap: anywhere',
          reason: 'gate-blocked-escalation',
        },
      ],
    });
    expect(blockedWithEscMd).toContain('场景 A01 门禁阻断');
    expect(blockedWithEscMd).not.toContain('可直接验收或提交');
    expect(blockedWithEscMd).not.toContain('推断清单');

    // Inference Ledger: renders sorted Markdown table with escaping & confirmation summary
    const inferredLedgerMd = formatHumanHandoffBriefMarkdown({
      projectName: 'MintLedger',
      targetPlatform: 'web',
      deliverablePath: 'examples/mintledger-dashboard',
      openInstructions: 'Run pnpm preview on http://127.0.0.1:4178',
      gateVerdict: 'PASS_WITH_DECISIONS',
      completedSummary: ['3/3 views passed G=100'],
      gateStats: {
        scenesTotal: 3,
        l1L2Passed: 3,
        l3Matched: 0,
        l3Total: 0,
        avgGeometryScore: 100,
        elapsedMs: 8600,
      },
      humanDecisions: [],
      inferredDecisions: [
        {
          id: 'inf-high-confirmed',
          category: 'typography',
          decision: 'Inter + system sans fallback',
          basis: 'Static PNG has no font metadata',
          source: 'design-contract',
          confidence: 'high',
          needsConfirmation: false,
        },
        {
          id: 'inf-med-confirm',
          category: 'color-surface',
          decision: 'Card surface #17191F | refined from #4A4F4F',
          basis: 'Gradient highlight skewed median cluster\nadjusted to dark obsidian surface',
          source: 'moodboard-dna',
          confidence: 'medium',
          needsConfirmation: true,
          sourceLoc: 'src/styles/tokens.css:44:3',
        },
        {
          id: 'inf-low-confirm',
          category: 'scope-addition',
          decision: 'Added Split Rules & Payout Ledger views + 3 drawers',
          basis: 'Single overview shot did not depict secondary routes',
          source: 'agent-assumption',
          confidence: 'low',
          needsConfirmation: true,
        },
      ],
    });
    expect(inferredLedgerMd).toContain('# MintLedger · 交付简报（Web 应用）');
    expect(inferredLedgerMd).toContain('AI 推断项: 3（待确认 2）');
    // Section 3 MUST NOT contradict header verdict / pending inferred confirmations
    expect(inferredLedgerMd).not.toContain('可直接验收或提交');
    expect(inferredLedgerMd).toContain('优先复核下方「4. 推断清单」');
    expect(inferredLedgerMd).toContain('## 4. 推断清单（图外由 AI 补全的决策）');
    expect(inferredLedgerMd).toContain('共 3 项推断决策，其中 2 项标为「需确认」');
    // Pipe and newline inside cells MUST be escaped so the Markdown table stays valid
    expect(inferredLedgerMd).toContain('Card surface #17191F \\| refined from #4A4F4F');
    expect(inferredLedgerMd).toContain('adjusted to dark obsidian surface');
    expect(inferredLedgerMd).toContain('`src/styles/tokens.css:44:3`');
    // Ordering: needsConfirmation=true + low confidence first, then needsConfirmation=true + medium, then high
    const idxLow = inferredLedgerMd.indexOf('Added Split Rules & Payout Ledger views');
    const idxMed = inferredLedgerMd.indexOf('Card surface #17191F');
    const idxHigh = inferredLedgerMd.indexOf('Inter + system sans fallback');
    expect(idxLow).toBeGreaterThan(-1);
    expect(idxMed).toBeGreaterThan(idxLow);
    expect(idxHigh).toBeGreaterThan(idxMed);

    // Escaping edge cases: HTML tags (<script>, <View>), pre-escaped \|, bare \r, backticks in sourceLoc,
    // and confirmInferredCount === 0 under PASS still allows direct sign-off
    const edgeInferredMd = formatHumanHandoffBriefMarkdown({
      projectName: 'SafeLedger',
      targetPlatform: 'web',
      deliverablePath: 'dist',
      openInstructions: 'Open dist/index.html',
      gateVerdict: 'PASS',
      completedSummary: ['1/1 passed'],
      gateStats: {
        scenesTotal: 1,
        l1L2Passed: 1,
        l3Matched: 0,
        l3Total: 0,
        avgGeometryScore: 100,
        elapsedMs: 1200,
      },
      humanDecisions: [],
      inferredDecisions: [
        {
          id: 'inf-escape',
          category: 'accessibility',
          decision: 'Escape <script>alert(1)</script> and <View> \\| literal',
          basis: 'Line1\rLine2 with <img src=x>',
          source: 'platform-convention',
          confidence: 'high',
          needsConfirmation: false,
          sourceLoc: 'src/a`b.tsx:10:2',
        },
      ],
    });
    expect(edgeInferredMd).toContain('可直接验收或提交');
    expect(edgeInferredMd).toContain('AI 推断项: 1');
    expect(edgeInferredMd).not.toContain('待确认');
    expect(edgeInferredMd).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(edgeInferredMd).toContain('&lt;View&gt; \\\\\\| literal');
    expect(edgeInferredMd).toContain('Line1 Line2 with &lt;img src=x&gt;');
    expect(edgeInferredMd).toContain('``src/a`b.tsx:10:2``');

    // Empty inferredDecisions array omits Section 4 cleanly
    const emptyInferredMd = formatHumanHandoffBriefMarkdown({
      projectName: 'EmptyInferred',
      targetPlatform: 'web',
      deliverablePath: 'dist',
      openInstructions: 'Open dist/index.html',
      gateVerdict: 'PASS_WITH_DECISIONS',
      completedSummary: ['1/1 passed'],
      gateStats: {
        scenesTotal: 1,
        l1L2Passed: 1,
        l3Matched: 0,
        l3Total: 0,
        avgGeometryScore: 100,
        elapsedMs: 1000,
      },
      humanDecisions: [],
      inferredDecisions: [],
    });
    expect(emptyInferredMd).not.toContain('推断清单');
    expect(emptyInferredMd).not.toContain('可直接验收或提交');
    expect(emptyInferredMd).toContain('存在待拍板项');
  });

  it('renders clear Taro-only-blocked headline and BEFORE -> AFTER baselineComparison delta badges on multi-page signoff board', async () => {
    const outDir = createTempDir('sturdyui-m6-taro-baseline-');

    const passingScene = (id: string, name: string, routePath: string) => ({
      id,
      name,
      routePath,
      report: {
        passed: true,
        finalGeometryScore: 100,
        scenariosTested: ['BASELINE', 'LONG_3X_STRESS'] as Array<
          'BASELINE' | 'LONG_3X_STRESS'
        >,
        violations: [],
        ratchetHistory: [],
        productionGate: {
          intentAlignmentPassed: true,
          geometryPassed: true,
          overallPassed: true,
        },
      },
    });

    // Case 1: All scenes pass (blockedScenes === 0), but Taro static audit has 3 blockers
    const taroBlockedPath = await generateMultiPageSignoffHtml({
      title: 'Taro-Only Blocked Audit',
      projectName: 'taro-app',
      scenes: [
        passingScene('S01', 'Home', '/pages/home/index'),
        passingScene('S02', 'Mine', '/pages/mine/index'),
      ],
      taroStaticAudit: {
        summary: {
          filesScanned: 12,
          issueCount: 4,
          blockerCount: 3,
          passed: false,
        },
        violations: [
          {
            ruleId: 'TARO_STATIC_INCOMPATIBLE',
            severity: 'blocker',
            scenario: 'BASELINE',
            sourceLoc: 'src/pages/home/index.vue:12',
            measuredValue: 'Raw HTML <div> detected',
            expectedConstraint: 'Use Taro <view>',
            suggestedFixHint: 'Replace <div> with <view>.',
          },
        ],
      },
      outputHtmlPath: join(outDir, 'taro-only-blocked.html'),
    });

    const taroBlockedHtml = readFileSync(taroBlockedPath, 'utf8');
    expect(taroBlockedHtml).toContain('PROJECT GATE BLOCKED');
    expect(taroBlockedHtml).toContain(
      'ALL 2 SCENES PASSED — BLOCKED BY TARO STATIC AUDIT (3 BLOCKERS)'
    );
    expect(taroBlockedHtml).not.toContain('0 / 2 SCENES BLOCKED');
    expect(taroBlockedHtml).toContain('3 TARO BLOCKERS · 0 WARNINGS');
    expect(taroBlockedHtml).not.toContain('id="baseline-comparison"');

    // Case 2: Optional baselineComparison renders BEFORE -> AFTER delta badges cleanly
    const baselinePath = await generateMultiPageSignoffHtml({
      title: 'Remediated Full-Project Audit',
      projectName: 'demo-miniapp',
      baselineComparison: {
        beforeAvgGeometryScore: 24.8,
        beforeScenesPassed: 1,
        beforeHighRiskStickers: 28,
        beforeTaroIssues: 71,
        beforeTotalBlockers: 170,
      },
      scenes: [
        passingScene('A01', 'Home Guest', '/pages/home/index'),
        passingScene('C01', 'Home Overdue', '/pages/home/index'),
      ],
      assetAudit: {
        assetsRoot: '/tmp/assets',
        totalAssets: 34,
        rasterPngOrWebpCount: 28,
        opaquePngOrWebpCount: 0,
        highRiskStickerCount: 0,
        svgCount: 6,
        items: [],
      },
      taroStaticAudit: {
        summary: {
          filesScanned: 54,
          issueCount: 0,
          blockerCount: 0,
          passed: true,
        },
        violations: [],
      },
      outputHtmlPath: join(outDir, 'baseline-delta.html'),
    });

    const baselineHtml = readFileSync(baselinePath, 'utf8');
    expect(baselineHtml).toContain('PROJECT GATE PASS');
    expect(baselineHtml).toContain('ALL 2 SCENES PASSED PRODUCTION GATES');
    expect(baselineHtml).toContain('id="baseline-comparison"');
    expect(baselineHtml).toContain('Before → After Remediation Delta');
    expect(baselineHtml).toContain('1 → 2 (+1)');
    expect(baselineHtml).toContain('24.8 → 100 (+75.2)');
    expect(baselineHtml).toContain('170 → 0 (-170)');
    expect(baselineHtml).toContain('28 → 0 (-28)');
    expect(baselineHtml).toContain('71 → 0 (-71)');
    expect(baselineHtml).toContain('delta-improved');
    expect(baselineHtml).not.toContain('NaN');

    // Case 3: Regression badge styling + missing optional audits still render cleanly without NaN
    const regressedPath = await generateMultiPageSignoffHtml({
      title: 'Regressed Audit',
      projectName: 'regressed-app',
      baselineComparison: {
        beforeAvgGeometryScore: 98.5,
        beforeScenesPassed: 2,
        beforeHighRiskStickers: 0,
        beforeTaroIssues: 0,
        beforeTotalBlockers: 0,
      },
      scenes: [
        {
          id: 'R01',
          name: 'Broken Scene',
          routePath: '/pages/broken/index',
          report: {
            passed: false,
            finalGeometryScore: 75,
            scenariosTested: ['BASELINE'],
            violations: [
              {
                ruleId: 'FIXED_FOOTER_OCCLUSION',
                severity: 'blocker',
                scenario: 'BASELINE',
                measuredValue: 'overlap',
                expectedConstraint: '0px',
                suggestedFixHint: 'Add padding',
              },
            ],
            ratchetHistory: [],
          },
        },
      ],
      outputHtmlPath: join(outDir, 'regressed-delta.html'),
    });

    const regressedHtml = readFileSync(regressedPath, 'utf8');
    expect(regressedHtml).toContain('delta-regressed');
    expect(regressedHtml).toContain('98.5 → 75 (-23.5)');
    expect(regressedHtml).toContain('2 → 0 (-2)');
    expect(regressedHtml).toContain('0 → 1 (+1)');
    expect(regressedHtml).toContain('BEFORE 0 → N/A');
    expect(regressedHtml).not.toContain('NaN');
  });

  it('returns structured non-macOS precheck diagnostics when hostPlatform is linux', async () => {
    const outDir = createTempDir('sturdyui-m6-ios-linux-');
    let execCalled = false;
    const linuxIosProbe = new IosSimulatorProbe({
      outputDir: outDir,
      hostPlatform: 'linux',
      execCommand: async () => {
        execCalled = true;
        return { stdout: '', stderr: '' };
      },
    });

    const precheck = await linuxIosProbe.precheck();
    expect(precheck.available).toBe(false);
    expect(precheck.hostOs).toBe('linux');
    expect(precheck.xcrunAvailable).toBe(false);
    expect(precheck.idbAvailable).toBe(false);
    expect(precheck.diagnostics).toHaveLength(1);
    expect(precheck.diagnostics[0]).toContain('requires macOS (darwin)');
    expect(execCalled).toBe(false);

    const snap = await linuxIosProbe.mountAndCapture('myapp://order', 'BASELINE');
    expect(() => HostRenderSnapshotSchema.parse(snap)).not.toThrow();
    expect(snap.platformDiagnostics).toContain('precheck_failed');
    expect(
      snap.platformDiagnostics.some((d) => d.includes('requires macOS (darwin)'))
    ).toBe(true);
    expect(execCalled).toBe(false);
  });

  it('resolves Chromium fallback for H5 probe via STURDYUI_CHROMIUM_PATH, Linux chrome-linux64 cache, or system Chrome', () => {
    const envBin = '/opt/intranet/chrome';
    expect(
      resolveProbeChromiumExecutable({
        env: { STURDYUI_CHROMIUM_PATH: envBin },
        platform: 'linux',
        playwrightDefaultPath: null,
        exists: (p) => p === envBin,
        isExecutable: (p) => p === envBin,
      })
    ).toEqual({ executablePath: envBin, source: 'env' });

    const badEnv = resolveProbeChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: '/missing/chrome' },
      platform: 'linux',
      playwrightDefaultPath: null,
      exists: () => false,
      isExecutable: () => false,
    });
    expect(badEnv.source).toBe('missing');
    expect(badEnv.envOverrideError).toContain('STURDYUI_CHROMIUM_PATH');

    const cacheRoot = '/opt/pw';
    const linux64Bin = '/opt/pw/chromium-1208/chrome-linux64/chrome';
    expect(
      resolveProbeChromiumExecutable({
        env: { PLAYWRIGHT_BROWSERS_PATH: cacheRoot },
        platform: 'linux',
        homeDir: '/home/dev',
        playwrightDefaultPath: null,
        exists: (p) => p === cacheRoot || p === linux64Bin,
        isExecutable: (p) => p === linux64Bin,
        readDir: (p) => (p === cacheRoot ? ['chromium-1208'] : []),
      })
    ).toEqual({ executablePath: linux64Bin, source: 'playwright-cache' });

    const sysEdge = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
    expect(
      resolveProbeChromiumExecutable({
        env: {},
        platform: 'darwin',
        homeDir: '/Users/dev',
        playwrightDefaultPath: null,
        exists: (p) => p === sysEdge,
        isExecutable: (p) => p === sysEdge,
        readDir: () => [],
      })
    ).toEqual({ executablePath: sysEdge, source: 'system-browser' });
  });

  it('renders a standalone zero-CDN HTML Choreography Parity & Filmstrip report', () => {
    const html = generateChoreographyParityBoardHtml({
      referenceUrl: 'https://ref.example.com/',
      targetUrl: 'http://127.0.0.1:4173/',
      viewportPt: { width: 1440, height: 900 },
      primitiveCoverage: {
        covered: ['canvas-bezier', 'clip-path-portal', 'preserve-3d-stack'],
        missing: [],
        extra: ['exponential-damping'],
        coveragePct: 100,
      },
      cssFeatureCoverage: {
        lightDarkMatched: true,
        superellipseMatched: true,
        referenceRegisteredProps: 13,
        targetRegisteredProps: 15,
        variableFontAxesCovered: ['ROND'],
        variableFontAxesMissing: [],
      },
      trackParity: {
        referenceTrackCount: 6,
        targetTrackCount: 4,
        referencePatterns: ['portal-clip-handoff', 'canvas-continuous-scrub'],
        targetPatterns: ['portal-clip-handoff', 'canvas-continuous-scrub'],
        coveredPatterns: ['portal-clip-handoff', 'canvas-continuous-scrub'],
        missingPatterns: [],
        patternCoveragePct: 100,
      },
      continuityTelemetry: {
        totalScrollPx: 14948,
        framesSampled: 96,
        p50FrameMs: 16.7,
        p95FrameMs: 18.1,
        maxFrameMs: 28.4,
        framesOver20ms: 2,
        framesOver33ms: 0,
        cls: 0.012,
        hardJumpCount: 0,
        continuityScore: 100,
      },
      filmstripFrames: [
        {
          progressPct: 0,
          label: 'Hero (0%)',
          refDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
          targetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
        },
      ],
      overallCoverageScore: 100,
      status: 'PASS',
      gaps: [],
    });

    expect(html).toContain('Sturdy UI · Choreography Parity');
    expect(html).toContain('canvas-bezier');
    expect(html).toContain('Hero (0%)');
    expect(html).not.toMatch(/https:\/\/(?:cdn|unpkg|fonts)/i);

    // XSS & external-network hardening: escape untrusted URLs/labels/gaps and reject non-data image URIs
    const xssReport = {
      referenceUrl: 'https://ref.example.com/?q="><script>alert(1)</script>',
      targetUrl: 'http://127.0.0.1:4173/<img src=x>',
      viewportPt: { width: 1440, height: 900 },
      primitiveCoverage: {
        covered: ['<b>ok</b>'],
        missing: ['<svg onload=alert(2)>'],
        extra: [],
        coveragePct: 50,
      },
      cssFeatureCoverage: {
        lightDarkMatched: false,
        superellipseMatched: true,
        referenceRegisteredProps: 2,
        targetRegisteredProps: 0,
        variableFontAxesCovered: [],
        variableFontAxesMissing: [],
      },
      trackParity: {
        referenceTrackCount: 1,
        targetTrackCount: 0,
        referencePatterns: ['portal-clip-handoff'],
        targetPatterns: [],
        coveredPatterns: [],
        missingPatterns: ['portal-clip-handoff'],
        patternCoveragePct: 0,
      },
      interactiveParity: {
        referenceStateCount: 2,
        targetStateCount: 1,
        referenceKinds: ['tab-switch' as const, 'theme-switch' as const],
        targetKinds: ['tab-switch' as const],
        coveredKinds: ['tab-switch' as const],
        missingKinds: ['theme-switch' as const],
        coveragePct: 50,
      },
      gpuParity: {
        referenceContextKinds: ['webgl2' as const],
        targetContextKinds: [],
        referenceShaderCount: 2,
        targetShaderCount: 0,
        referenceExternal3dAssets: ['glb:hero.glb'],
        targetExternal3dAssets: [],
        referenceUniformCount: 3,
        targetUniformCount: 0,
        gpuMatched: false,
      },
      continuityTelemetry: {
        totalScrollPx: 1200,
        framesSampled: 24,
        p50FrameMs: 16.7,
        p95FrameMs: 22.0,
        maxFrameMs: 28.0,
        framesOver20ms: 1,
        framesOver33ms: 0,
        cls: 0,
        hardJumpCount: 0,
        continuityScore: 100,
      },
      filmstripFrames: [
        {
          progressPct: 0,
          label: 'Hero <script>boom()</script>',
          refDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
          targetDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        },
      ],
      overallCoverageScore: 45,
      status: 'FAIL' as const,
      gaps: ['Gap <script>evil()</script>'],
    };
    const escapedHtml = generateChoreographyParityBoardHtml(xssReport);
    expect(escapedHtml).not.toContain('<script>alert(1)</script>');
    expect(escapedHtml).not.toContain('<script>boom()</script>');
    expect(escapedHtml).not.toContain('<script>evil()</script>');
    expect(escapedHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapedHtml).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(escapedHtml).toContain('Interactive State Transitions (50%');
    expect(escapedHtml).toContain('Shaders 0 / 2');
    expect(escapedHtml).toContain('3D Assets 0 / 1');

    // Decoupled Shaders chip stays green ('ok') when shaders match even if external 3D assets are missing (!gpuMatched)
    const decoupledGpuHtml = generateChoreographyParityBoardHtml({
      ...xssReport,
      gpuParity: {
        referenceContextKinds: ['webgl2' as const],
        targetContextKinds: ['webgl2' as const],
        referenceShaderCount: 2,
        targetShaderCount: 2,
        referenceExternal3dAssets: ['glb:hero.glb'],
        targetExternal3dAssets: [],
        referenceUniformCount: 3,
        targetUniformCount: 3,
        gpuMatched: false,
      },
      microCraftParity: {
        fontFullnessMatched: true,
        superellipseCurvatureMatched: true,
        motionDelicacyMatched: false,
        referenceSuperellipses: ['superellipse(1.2)', 'superellipse(1.7)'],
        targetSuperellipses: ['superellipse(1.2)', 'superellipse(1.7)'],
        referenceDampingMs: [160, 220],
        targetDampingMs: [160],
        coveragePct: 67,
      },
      ambientDensityParity: {
        referenceAnimatedSvgPaths: 15,
        targetAnimatedSvgPaths: 2,
        referenceScrollMutatingElements: 60,
        targetScrollMutatingElements: 40,
        referenceOrganicClipPaths: 2,
        targetOrganicClipPaths: 0,
        referenceAccentShifts: 4,
        targetAccentShifts: 3,
        referenceDensityScore: 91,
        targetDensityScore: 55,
        svgPathRatioPct: 22,
        accentFlowMatched: true,
        organicClipMatched: false,
        coveragePct: 48,
      },
    });
    expect(decoupledGpuHtml).toContain('<span class="chip ok">Shaders 2 / 2</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip miss">3D Assets 0 / 1</span>');
    expect(decoupledGpuHtml).toContain('Micro-Craft Fidelity (67%)');
    expect(decoupledGpuHtml).toContain('<span class="chip ok">Typography Fullness</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip ok">Superellipse Curvature</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip miss">Motion Delicacy</span>');
    expect(decoupledGpuHtml).toContain('Inertia τ=160ms');
    expect(decoupledGpuHtml).toContain('Ambient Background Density (48%)');
    expect(decoupledGpuHtml).toContain('<span class="chip miss">SVG Paths 2 / 15</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip ok">Accent Flow 3 / 4</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip miss">Organic clip-path 0 / 2</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip extra">Mutating Layers 40 / 60</span>');
    expect(decoupledGpuHtml).toContain('<span class="chip extra">Density 55 / 91</span>');

    // When reference has <2 animated SVG paths, SVG Paths chip must stay 'ok' (aligned with gap logic)
    const singleSvgOkHtml = generateChoreographyParityBoardHtml({
      ...xssReport,
      ambientDensityParity: {
        referenceAnimatedSvgPaths: 1,
        targetAnimatedSvgPaths: 0,
        referenceScrollMutatingElements: 10,
        targetScrollMutatingElements: 10,
        referenceOrganicClipPaths: 0,
        targetOrganicClipPaths: 0,
        referenceAccentShifts: 0,
        targetAccentShifts: 0,
        referenceDensityScore: 22,
        targetDensityScore: 22,
        svgPathRatioPct: 100,
        accentFlowMatched: true,
        organicClipMatched: true,
        coveragePct: 100,
      },
    });
    expect(singleSvgOkHtml).toContain('<span class="chip ok">SVG Paths 0 / 1</span>');

    // Malicious attribute breakout or external HTTP URL inside filmstrip img src MUST throw
    expect(() =>
      generateChoreographyParityBoardHtml({
        ...xssReport,
        filmstripFrames: [
          {
            progressPct: 0,
            label: 'Bad',
            refDataUrl: '" onerror="alert(1)',
            targetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
          },
        ],
      })
    ).toThrow();
    expect(() =>
      generateChoreographyParityBoardHtml({
        ...xssReport,
        filmstripFrames: [
          {
            progressPct: 0,
            label: 'Remote',
            refDataUrl: 'https://evil.example.com/track.jpg',
            targetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
          },
        ],
      })
    ).toThrow();
  });
});
