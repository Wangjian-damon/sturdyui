import { execFile } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { H5WebKitProbe } from '@sturdyui/probes-host';
import {
  DesignIntentDocumentSchema,
  FastLoopReportSchema,
  ProjectProfileSchema,
} from '@sturdyui/protocol';
import {
  collectTaroAuditFilesFromDir,
  createSturdyUiMcpServer,
  formatCheckReport,
  formatUnsupportedNodeError,
  getSturdyUiCapabilitiesSummary,
  isNodeSqliteVersionSupported,
  isNodeVersionSupported,
  runCli,
  runDoctor,
  type CheckSummary,
} from '../src/index';

const execFileAsync = promisify(execFile);

function resolveFixturesDir(): string {
  const fromPkg = resolve(process.cwd(), '../../fixtures');
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures');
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

function extractTextResult(result: unknown): string {
  if (!result || typeof result !== 'object' || !('content' in result)) {
    return '';
  }
  const content = (result as { content?: unknown }).content;
  const items = Array.isArray(content)
    ? (content as Array<{ type: string; text?: string }>)
    : [];
  const firstText = items.find((c) => c.type === 'text');
  return firstText?.text ?? '';
}

function createCleanDemoDistFixture(baseDir: string): {
  distDir: string;
  srcDir: string;
  probesPath: string;
  scenesPath: string;
} {
  const distDir = join(baseDir, 'dist');
  const srcDir = join(baseDir, 'src');
  mkdirSync(distDir, { recursive: true });
  mkdirSync(srcDir, { recursive: true });

  const cleanCss = `* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #F7F8FA; color: #18181B; font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 16px; line-height: 1.5; }
.page { width: 100%; max-width: 100%; padding: 16px; display: flex; flex-direction: column; gap: 12px; overflow-wrap: anywhere; }
.hero { background: #FFFFFF; border-radius: 14px; padding: 16px; border: 1px solid #E4E4E7; }
.hero-title { font-size: 18px; font-weight: 700; color: #18181B; overflow-wrap: anywhere; }
.hero-desc { font-size: 14px; color: #3F3F46; margin-top: 6px; overflow-wrap: anywhere; }
.open-sheet-btn { margin-top: 12px; display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 18px; border: 0; border-radius: 999px; background: #1D4ED8; color: #FFFFFF; font-size: 14px; font-weight: 600; cursor: pointer; transition: transform 120ms ease-out; }
.sheet { position: fixed; left: 16px; right: 16px; bottom: 16px; background: #FFFFFF; border-radius: 16px; padding: 16px; border: 1px solid #E4E4E7; visibility: hidden; opacity: 0; transform: translateY(20px); pointer-events: none; transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease-out; }
.sheet.open { visibility: visible; opacity: 1; transform: translateY(0); pointer-events: auto; transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out; }
.close-sheet-btn { margin-top: 10px; min-height: 40px; padding: 8px 14px; border: 1px solid #D4D4D8; border-radius: 999px; background: #FFFFFF; color: #18181B; font-size: 14px; cursor: pointer; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
}
`;

  writeFileSync(join(srcDir, 'app.css'), cleanCss, 'utf8');
  writeFileSync(
    join(distDir, 'index.html'),
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sturdy UI Check Fixture</title>
  <style>${cleanCss}</style>
</head>
<body>
  <main class="page" data-sturdy-loc="src/App.tsx:10">
    <section class="hero" data-sturdy-loc="src/App.tsx:11">
      <h1 class="hero-title">Sturdy Demo Card</h1>
      <p class="hero-desc">Elastic mobile content surviving stress modes cleanly.</p>
      <button type="button" class="open-sheet-btn">Open Details</button>
    </section>
  </main>
  <aside class="sheet" aria-label="Details">
    <h2>Details</h2>
    <p>Smooth compositor-only transition drawer.</p>
    <button type="button" class="close-sheet-btn">Close</button>
  </aside>
  <script>
    const openBtn = document.querySelector('.open-sheet-btn');
    const closeBtn = document.querySelector('.close-sheet-btn');
    const sheet = document.querySelector('.sheet');
    openBtn.addEventListener('click', () => sheet.classList.add('open'));
    closeBtn.addEventListener('click', () => sheet.classList.remove('open'));
  </script>
</body>
</html>`,
    'utf8'
  );

  const probes = [
    {
      name: 'details-sheet',
      triggerSelector: '.open-sheet-btn',
      targetSelector: '.sheet',
      backgroundAnchorSelector: '.hero',
      dismissSelector: '.close-sheet-btn',
    },
  ];
  const probesPath = join(baseDir, 'probes.json');
  writeFileSync(probesPath, JSON.stringify(probes, null, 2), 'utf8');

  const scenes = [
    {
      id: 'HOME',
      name: 'Demo Home',
      routePath: '/?tab=home',
      probes,
    },
  ];
  const scenesPath = join(baseDir, 'sturdyui.scenes.json');
  writeFileSync(scenesPath, JSON.stringify(scenes, null, 2), 'utf8');

  return { distDir, srcDir, probesPath, scenesPath };
}

describe('sturdyui MCP server and CLI integration', () => {
  it('executes the complete Sturdy UI pipeline through all 11 MCP tools over InMemoryTransport', async () => {
    const fixturesDir = resolveFixturesDir();
    const workDir = createTempDir('sturdyui-e2e-mcp-');

    const server = createSturdyUiMcpServer();
    const client = new Client({ name: 'sturdyui-e2e-test-client', version: '0.1.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      const toolNames = tools.map((t) => t.name).sort();
      expect(toolNames).toEqual([
        'sturdyui_audit_motion_craft',
        'sturdyui_audit_taro_static',
        'sturdyui_check',
        'sturdyui_compare_choreography_parity',
        'sturdyui_compile_design_to_ir',
        'sturdyui_export_design_contracts',
        'sturdyui_format_handoff_brief',
        'sturdyui_generate_signoff_board',
        'sturdyui_generate_target_code',
        'sturdyui_harvest_project_profile',
        'sturdyui_open_studio',
        'sturdyui_studio_get_scenario_shot',
        'sturdyui_studio_get_state',
        'sturdyui_studio_load_contracts',
        'sturdyui_studio_run_check',
        'sturdyui_verify_fast_loop',
      ]);

      // Step 1: Sample raw design tree -> elastic DesignIntentDocument
      const intentOutPath = join(workDir, 'intent.ir.json');
      const compileRes = await client.callTool({
        name: 'sturdyui_compile_design_to_ir',
        arguments: {
          rawVisualJsonPath: join(
            fixturesDir,
            'designs/sample-order-detail-raw-tree.json'
          ),
          quantizeMode: 'strict-system',
          outputPath: intentOutPath,
        },
      });
      const intentDoc = DesignIntentDocumentSchema.parse(
        JSON.parse(extractTextResult(compileRes))
      );
      expect(intentDoc.rootNode.layout.paddingPt[2]).toBeGreaterThanOrEqual(84);
      expect(existsSync(intentOutPath)).toBe(true);

      // Step 1b: figma-api source validation fails cleanly without required keys
      const figmaMissingRes = await client.callTool({
        name: 'sturdyui_compile_design_to_ir',
        arguments: {
          sourceKind: 'figma-api',
        },
      });
      expect((figmaMissingRes as { isError?: boolean }).isError).toBe(true);
      expect(extractTextResult(figmaMissingRes)).toContain('figmaFileKey');

      // Step 2: Harvest brownfield legacy project profile
      const profileOutPath = join(workDir, 'profile.json');
      const profileRes = await client.callTool({
        name: 'sturdyui_harvest_project_profile',
        arguments: {
          projectName: 'legacy-mini-project',
          repoRoot: join(fixturesDir, 'legacy-mini-project'),
          mode: 'brownfield',
          targetDialect: 'weapp-taro',
          outputPath: profileOutPath,
        },
      });
      const profile = ProjectProfileSchema.parse(
        JSON.parse(extractTextResult(profileRes))
      );
      expect(profile.componentManifest.entries.ActionCard?.usageCountInRepo).toBe(2);

      // Step 3: Synthesize target code reusing ActionCard + snapping LESS tokens
      const codeOutDir = join(workDir, 'generated');
      const codegenRes = await client.callTool({
        name: 'sturdyui_generate_target_code',
        arguments: {
          intentDocPath: intentOutPath,
          profilePath: profileOutPath,
          outputDir: codeOutDir,
        },
      });
      const bundle = JSON.parse(extractTextResult(codegenRes)) as {
        dialect: string;
        files: Array<{ relativePath: string; content: string }>;
        snappedTokenReport: Array<{ mappedToken: string }>;
      };
      expect(bundle.dialect).toBe('weapp-taro');
      expect(bundle.files[0]?.content).toContain('<ActionCard');
      expect(
        bundle.snappedTokenReport.some((r) => r.mappedToken === '@brand-primary')
      ).toBe(true);
      expect(existsSync(join(codeOutDir, bundle.files[0]!.relativePath))).toBe(true);

      // Step 3b: Static Taro compatibility audit via MCP tool
      const taroAuditOutPath = join(workDir, 'taro-audit.json');
      const taroAuditRes = await client.callTool({
        name: 'sturdyui_audit_taro_static',
        arguments: {
          dirPath: codeOutDir,
          profilePath: profileOutPath,
          outputPath: taroAuditOutPath,
        },
      });
      const taroAudit = JSON.parse(extractTextResult(taroAuditRes)) as {
        summary: { filesScanned: number; blockerCount: number; passed: boolean };
      };
      expect(taroAudit.summary.filesScanned).toBeGreaterThan(0);
      expect(taroAudit.summary.blockerCount).toBe(0);
      expect(taroAudit.summary.passed).toBe(true);
      expect(existsSync(taroAuditOutPath)).toBe(true);

      // Step 3c: Export locked DESIGN.md + MOTION.md contracts via MCP & verify static Motion Craft audit
      const contractsDir = join(workDir, 'contracts');
      const exportRes = await client.callTool({
        name: 'sturdyui_export_design_contracts',
        arguments: {
          projectName: 'legacy-mini-project',
          profilePath: profileOutPath,
          intentDocPaths: [intentOutPath],
          motionPreset: 'wechat',
          outputDir: contractsDir,
        },
      });
      const exported = JSON.parse(extractTextResult(exportRes)) as {
        designMdPath: string;
        motionMdPath: string;
        designMarkdown: string;
        motionMarkdown: string;
      };
      expect(existsSync(exported.designMdPath)).toBe(true);
      expect(existsSync(exported.motionMdPath)).toBe(true);
      expect(exported.designMarkdown).toContain(
        'New Feature Growth Rules (No-Figma Playbook)'
      );
      expect(exported.designMarkdown).toContain('@brand-primary');
      expect(exported.designMarkdown).toContain('ActionCard');
      expect(exported.motionMarkdown).toContain('id: wechat');

      const motionAuditRes = await client.callTool({
        name: 'sturdyui_audit_motion_craft',
        arguments: {
          dirPath: codeOutDir,
          motionMdPath: exported.motionMdPath,
        },
      });
      const motionAudit = JSON.parse(extractTextResult(motionAuditRes)) as {
        summary: { craftScore: number; blockerCount: number; passed: boolean };
      };
      expect(motionAudit.summary.passed).toBe(true);
      expect(motionAudit.summary.blockerCount).toBe(0);
      expect(motionAudit.summary.craftScore).toBe(100);

      // Step 4: Fast-loop Chromium 4-Tier Production Gate audit on broken chaos fixture
      const brokenHtml = join(fixturesDir, 'chaos-html/broken-layout-sample.html');
      const refPngPath = join(workDir, 'ref-design.png');
      writeFileSync(
        refPngPath,
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        )
      );
      const fastReportPath = join(workDir, 'fast-report.json');
      const verifyRes = await client.callTool({
        name: 'sturdyui_verify_fast_loop',
        arguments: {
          targetUrlOrFilePath: brokenHtml,
          intentDocPath: intentOutPath,
          referenceImagePath: refPngPath,
          pixelDiffOutputDir: join(workDir, 'pixel-diff'),
          scenarios: ['BASELINE', 'LONG_3X_STRESS'],
          outputPath: fastReportPath,
        },
      });
      const fastReport = FastLoopReportSchema.parse(
        JSON.parse(extractTextResult(verifyRes))
      );
      expect(fastReport.passed).toBe(false);
      expect(fastReport.violations.length).toBeGreaterThanOrEqual(3);
      expect(fastReport.productionGate).toBeDefined();
      expect(fastReport.productionGate?.pixelPerceptual?.diffHeatmapPath).toBeDefined();

      // Verify MCP pass-through of opaqueNodeIds & strictWcagAA on sturdyui_verify_fast_loop
      const opaqueHtmlPath = join(workDir, 'opaque-mcp-test.html');
      writeFileSync(
        opaqueHtmlPath,
        `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { background: #F6F7F9; }
          .page { min-height: 812px; padding: 16px 16px 84px 16px; background: #F6F7F9; }
          .card { background: #FFFFFF; border-radius: 12px; padding: 16px; }
          .mid-contrast { color: #8A8F99; font-size: 14px; }
        </style></head><body>
          <div class="page" data-sturdy-id="${intentDoc.rootNode.id}">
            <div class="card" data-sturdy-id="${intentDoc.rootNode.children[0]?.id ?? 'root-child'}">
              <span class="mid-contrast">中等对比度文案测试</span>
            </div>
          </div>
        </body></html>`,
        'utf8'
      );
      const mcpPassThroughRes = await client.callTool({
        name: 'sturdyui_verify_fast_loop',
        arguments: {
          targetUrlOrFilePath: opaqueHtmlPath,
          intentDocPath: intentOutPath,
          scenarios: ['BASELINE'],
          opaqueNodeIds: [intentDoc.rootNode.id],
          strictWcagAA: true,
        },
      });
      const mcpPassThroughReport = FastLoopReportSchema.parse(
        JSON.parse(extractTextResult(mcpPassThroughRes))
      );
      expect(
        mcpPassThroughReport.violations.filter((v) => v.ruleId === 'INTENT_NODE_MISSING')
      ).toHaveLength(0);
      const strictContrast = mcpPassThroughReport.violations.find(
        (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN'
      );
      expect(strictContrast?.severity).toBe('blocker');

      // Behaviorally verify MCP pass-through of copyCheckMode, respectDesignIntentContrast, and minMediaRegionSsim
      const firstTextNode = (() => {
        const stack = [intentDoc.rootNode];
        while (stack.length > 0) {
          const cur = stack.shift()!;
          if (cur.style.typography?.sampleText && cur.semanticRole !== 'price-metric') {
            return cur;
          }
          stack.push(...cur.children);
        }
        return undefined;
      })();
      const mutedIntentPath = join(workDir, 'muted-intent.json');
      const mutedIntentDoc = {
        ...intentDoc,
        designLanguage: {
          ...intentDoc.designLanguage,
          palette: { ...intentDoc.designLanguage.palette, textMuted: '#999999' },
        },
      };
      writeFileSync(mutedIntentPath, JSON.stringify(mutedIntentDoc, null, 2), 'utf8');

      const activeCopyHtmlPath = join(workDir, 'mcp-active-extra-args.html');
      writeFileSync(
        activeCopyHtmlPath,
        `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { background: #F6F7F9; }
          .page { min-height: 812px; padding: 16px; background: #F6F7F9; }
          .muted { color: #999999; font-size: 13px; background: #FFFFFF; padding: 8px; }
        </style></head><body>
          <div class="page" data-sturdy-id="${intentDoc.rootNode.id}">
            ${firstTextNode ? `<div data-sturdy-id="${firstTextNode.id}">被篡改的静态标题文案</div>` : ''}
            <div class="muted">原稿浅灰提示文案</div>
          </div>
        </body></html>`,
        'utf8'
      );
      const mcpExtraArgsRes = await client.callTool({
        name: 'sturdyui_verify_fast_loop',
        arguments: {
          targetUrlOrFilePath: activeCopyHtmlPath,
          intentDocPath: mutedIntentPath,
          scenarios: ['BASELINE'],
          strictWcagAA: false,
          respectDesignIntentContrast: false,
          copyCheckMode: 'static-labels',
          minMediaRegionSsim: 0.7,
          maxMediaRegionColorDelta: 24,
        },
      });
      const mcpExtraArgsReport = FastLoopReportSchema.parse(
        JSON.parse(extractTextResult(mcpExtraArgsRes))
      );
      if (firstTextNode) {
        expect(
          mcpExtraArgsReport.violations.some(
            (v) =>
              v.intentNodeId === firstTextNode.id &&
              v.measuredValue.includes('被篡改的静态标题文案')
          )
        ).toBe(true);
      }
      expect(
        mcpExtraArgsReport.violations.some(
          (v) =>
            v.ruleId === 'CONTRAST_OR_SCALE_BROKEN' &&
            v.severity === 'blocker' &&
            v.measuredValue.includes('原稿浅灰提示文案')
        )
      ).toBe(true);

      // Verify MCP motionInteractionProbes pass-through + sturdyui_check on clean demo dist dir
      const demoDir = join(workDir, 'mcp-check-demo');
      const { distDir, srcDir, scenesPath } = createCleanDemoDistFixture(demoDir);

      const probeVerifyRes = await client.callTool({
        name: 'sturdyui_verify_fast_loop',
        arguments: {
          targetUrlOrFilePath: join(distDir, 'index.html'),
          scenarios: ['BASELINE'],
          enableMotionCraftRuntime: true,
          motionInteractionProbes: [
            {
              name: 'details-sheet',
              triggerSelector: '.open-sheet-btn',
              targetSelector: '.sheet',
              backgroundAnchorSelector: '.hero',
              dismissSelector: '.close-sheet-btn',
            },
          ],
        },
      });
      const probeVerifyReport = FastLoopReportSchema.parse(
        JSON.parse(extractTextResult(probeVerifyRes))
      );
      expect(probeVerifyReport.passed).toBe(true);
      expect(probeVerifyReport.productionGate?.motionCraft?.craftScore).toBe(100);

      const mcpCheckHtml = join(workDir, 'mcp-check-out', 'signoff.html');
      const mcpCheckOut = join(workDir, 'mcp-check-out', 'summary.json');
      const mcpCheckRes = await client.callTool({
        name: 'sturdyui_check',
        arguments: {
          workspaceDir: workDir,
          targetUrlOrDir: distDir,
          srcDir,
          designMdPath: exported.designMdPath,
          motionMdPath: exported.motionMdPath,
          scenesJsonPath: scenesPath,
          htmlPath: mcpCheckHtml,
          outputPath: mcpCheckOut,
          minScore: 100,
          strictWarnings: true,
        },
      });
      const mcpCheckSummary = JSON.parse(extractTextResult(mcpCheckRes)) as {
        overallPassed: boolean;
        signoffHtmlPath?: string;
        staticMotionAudit?: { craftScore: number; passed: boolean };
        scenes: Array<{
          id: string;
          geometryScore: number;
          blockers: number;
          warnings: number;
          probesRun: number;
          overallPassed: boolean;
        }>;
      };
      expect(mcpCheckSummary.overallPassed).toBe(true);
      expect(mcpCheckSummary.staticMotionAudit?.craftScore).toBe(100);
      expect(mcpCheckSummary.scenes).toHaveLength(1);
      expect(mcpCheckSummary.scenes[0]?.geometryScore).toBe(100);
      expect(mcpCheckSummary.scenes[0]?.blockers).toBe(0);
      expect(mcpCheckSummary.scenes[0]?.warnings).toBe(0);
      expect(mcpCheckSummary.scenes[0]?.probesRun).toBe(1);
      expect(existsSync(mcpCheckHtml)).toBe(true);
      expect(existsSync(mcpCheckOut)).toBe(true);

      // Step 5b: Format concise Human Handoff Brief via MCP & verify emitDiffHeatmap=false
      const noHeatmapMcpDir = join(workDir, 'mcp-no-heatmap');
      const noHeatmapRes = await client.callTool({
        name: 'sturdyui_verify_fast_loop',
        arguments: {
          targetUrlOrFilePath: brokenHtml,
          referenceImagePath: refPngPath,
          pixelDiffOutputDir: noHeatmapMcpDir,
          emitDiffHeatmap: false,
          scenarios: ['BASELINE'],
        },
      });
      const noHeatmapReport = FastLoopReportSchema.parse(
        JSON.parse(extractTextResult(noHeatmapRes))
      );
      expect(noHeatmapReport.productionGate?.pixelPerceptual?.diffHeatmapPath).toBeUndefined();
      expect(existsSync(join(noHeatmapMcpDir, 'diff-heatmap.png'))).toBe(false);

      const briefOutPath = join(workDir, 'handoff-brief.md');
      const briefPayload = {
        projectName: 'OrderMiniapp',
        targetPlatform: 'weapp',
        deliverablePath: '/tmp/order-miniapp',
        openInstructions: '在微信开发者工具直接打开',
        gateVerdict: 'PASS',
        completedSummary: ['全量门禁绿灯'],
        gateStats: {
          scenesTotal: 1,
          l1L2Passed: 1,
          l3Matched: 1,
          l3Total: 1,
          avgGeometryScore: 100,
          elapsedMs: 900,
        },
        humanDecisions: [],
        inferredDecisions: [
          {
            id: 'inf-mcp-font',
            category: 'typography',
            decision: 'PingFang SC / system sans fallback',
            basis: 'Screenshot lacks font license metadata',
            source: 'design-contract',
            confidence: 'high',
            needsConfirmation: false,
          },
          {
            id: 'inf-mcp-drawer',
            category: 'interaction-motion',
            decision: 'Always-mounted 220ms compositor drawer',
            basis: 'Static reference omits transition specs',
            source: 'motion-contract',
            confidence: 'medium',
            needsConfirmation: true,
          },
        ],
      };
      const briefRes = await client.callTool({
        name: 'sturdyui_format_handoff_brief',
        arguments: {
          brief: briefPayload,
          outputMarkdownPath: briefOutPath,
        },
      });
      const briefText = extractTextResult(briefRes);
      expect(briefText).toContain('# OrderMiniapp · 交付简报（微信小程序）');
      expect(briefText).toContain('## 4. 推断清单（图外由 AI 补全的决策）');
      expect(briefText).toContain('AI 推断项: 2（待确认 1）');
      expect(briefText).toContain('Always-mounted 220ms compositor drawer');
      expect(existsSync(briefOutPath)).toBe(true);

      const briefFileJson = join(workDir, 'mcp-brief-input.json');
      writeFileSync(briefFileJson, JSON.stringify(briefPayload), 'utf8');
      const briefByPathRes = await client.callTool({
        name: 'sturdyui_format_handoff_brief',
        arguments: { briefJsonPath: briefFileJson },
      });
      expect(extractTextResult(briefByPathRes)).toBe(briefText);

      // Step 5: Capture host WebKit snapshots & generate 4-column single-file HTML signoff board
      const probe = new H5WebKitProbe({ outputDir: join(workDir, 'host-shots') });
      const baseSnap = await probe.mountAndCapture(brokenHtml, 'BASELINE');
      const stressSnap = await probe.mountAndCapture(brokenHtml, 'LONG_3X_STRESS');

      const signoffHtmlPath = join(workDir, 'sturdyui-signoff-report.html');
      const signoffRes = await client.callTool({
        name: 'sturdyui_generate_signoff_board',
        arguments: {
          title: 'Order Detail E2E Signoff',
          rawReferenceImagePath: refPngPath,
          snapshots: [baseSnap, stressSnap],
          fastReportJsonPath: fastReportPath,
          outputHtmlPath: signoffHtmlPath,
        },
      });
      const signoffSummary = JSON.parse(extractTextResult(signoffRes)) as {
        outputHtmlPath: string;
        snapshotCount: number;
        violationCount: number;
        hasProductionGate: boolean;
      };
      expect(signoffSummary.snapshotCount).toBe(2);
      expect(signoffSummary.violationCount).toBeGreaterThanOrEqual(3);
      expect(signoffSummary.hasProductionGate).toBe(true);
      expect(existsSync(signoffHtmlPath)).toBe(true);

      const html = readFileSync(signoffHtmlPath, 'utf8');
      expect(html).toContain('Order Detail E2E Signoff');
      expect(html).toContain('AABB_SIBLING_COLLISION');
      expect(html).toContain('FIXED_FOOTER_OCCLUSION');
      expect(html).toContain('cols-4');
      expect(html).toContain('Pixel Diff Heatmap');
      expect(html).toContain('data:image/png;base64,');
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('runs sturdyui doctor and sturdyui check CLI commands end-to-end', async () => {
    const workDir = createTempDir('sturdyui-check-doctor-');

    // 1. Doctor programmatic & CLI checks (human-readable and --json)
    const doctorData = await runDoctor();
    expect(doctorData.ok).toBe(true);
    expect(doctorData.checks.map((c) => c.id)).toEqual([
      'node',
      'node-sqlite',
      'playwright-chromium',
      'playwright-webkit',
      'vtracer',
      'xcrun',
    ]);

    const sqliteSupported = isNodeSqliteVersionSupported(process.versions.node);
    const doctorHumanRes = await runCli(['doctor']);
    expect(doctorHumanRes.exitCode).toBe(0);
    expect(doctorHumanRes.stdout).toContain('Sturdy UI Doctor');
    expect(doctorHumanRes.stdout).toContain('[PASS] Node.js >=20.0.0');
    expect(doctorHumanRes.stdout).toContain(
      sqliteSupported
        ? '[PASS] Built-in node:sqlite'
        : '[WARN] Built-in node:sqlite'
    );
    expect(doctorHumanRes.stdout).toContain('[PASS] Playwright Chromium');

    const doctorJsonRes = await runCli(['doctor', '--json']);
    expect(doctorJsonRes.exitCode).toBe(0);
    const parsedDoctor = JSON.parse(doctorJsonRes.stdout) as {
      ok: boolean;
      checks: Array<{ id: string; status: string }>;
    };
    expect(parsedDoctor.ok).toBe(true);
    expect(parsedDoctor.checks.find((c) => c.id === 'node-sqlite')?.status).toBe(
      sqliteSupported ? 'pass' : 'warn'
    );

    // 2. sturdyui check on a clean temp HTML dist directory with positional target + --scenes + --html + --out
    const passDir = join(workDir, 'clean-app');
    const { distDir, srcDir, probesPath, scenesPath } =
      createCleanDemoDistFixture(passDir);
    const contractsDir = join(passDir, 'contracts');
    const exportRes = await runCli([
      'export-contracts',
      '--name',
      'CleanCheckDemo',
      '--dialect',
      'h5-vue',
      '--archetype',
      'apple-tactile',
      '--out-dir',
      contractsDir,
    ]);
    expect(exportRes.exitCode).toBe(0);

    const htmlOut = join(workDir, 'check-out', 'signoff-board.html');
    const summaryOut = join(workDir, 'check-out', 'summary.json');
    const passCheckRes = await runCli([
      'check',
      distDir,
      '--src',
      srcDir,
      '--design',
      join(contractsDir, 'DESIGN.md'),
      '--motion',
      join(contractsDir, 'MOTION.md'),
      '--scenes',
      scenesPath,
      '--min-score',
      '100',
      '--strict-warnings',
      '--html',
      htmlOut,
      '--out',
      summaryOut,
      '--json',
    ]);
    expect(passCheckRes.exitCode).toBe(0);
    const passSummary = JSON.parse(passCheckRes.stdout) as CheckSummary;
    expect(passSummary.projectName).toBe('CleanCheckDemo');
    expect(passSummary.overallPassed).toBe(true);
    expect(passSummary.staticMotionAudit?.craftScore).toBe(100);
    expect(passSummary.scenes).toHaveLength(1);
    expect(passSummary.scenes[0]?.geometryScore).toBe(100);
    expect(passSummary.scenes[0]?.blockers).toBe(0);
    expect(passSummary.scenes[0]?.warnings).toBe(0);
    expect(passSummary.scenes[0]?.probesRun).toBe(1);
    expect(existsSync(htmlOut)).toBe(true);
    expect(existsSync(summaryOut)).toBe(true);
    expect(
      existsSync(join(workDir, 'check-out', 'screenshots', 'home-baseline.png'))
    ).toBe(true);

    // Human-readable formatter checks: PASS summary + strictWarnings FAIL + truncation & blocker-first sorting
    const formattedPass = formatCheckReport(passSummary);
    expect(formattedPass).toContain('Sturdy UI Check — CleanCheckDemo');
    expect(formattedPass).toContain('[PASS] HOME · Demo Home');
    expect(formattedPass).toContain('Static Motion Audit: [PASS] 100/100');
    expect(formattedPass).toContain(`Signoff HTML: ${htmlOut}`);
    expect(formattedPass).toContain('Result: PASS (1/1 scenes passed)');

    const syntheticEdgeSummary: CheckSummary = {
      projectName: 'EdgeDemo',
      target: './dist',
      viewportPt: { width: 375, height: 812 },
      minScore: 95,
      strictWarnings: true,
      overallPassed: false,
      staticMotionAudit: {
        filesScanned: 5,
        craftScore: 92,
        issueCount: 5,
        blockerCount: 0,
        warningCount: 5,
        passed: true,
        rulesTriggered: ['unscoped-hover'],
      },
      staticMotionViolations: [
        ...Array.from({ length: 4 }, (_, idx) => ({
          severity: 'warning' as const,
          ruleId: 'MOTION_CRAFT_VIOLATION',
          sourceLoc: `src/Warn${idx}.css:1`,
          measuredValue: `warning-${idx}`,
          expectedConstraint: 'scoped hover',
          suggestedFixHint: 'Wrap in @media (hover: hover)',
        })),
        {
          severity: 'blocker' as const,
          ruleId: 'MOTION_CRAFT_VIOLATION',
          sourceLoc: 'src/Blocker.css:9',
          measuredValue: 'transition: all',
          expectedConstraint: 'compositor properties only',
          suggestedFixHint: 'Specify transform/opacity',
        },
      ],
      scenes: [
        {
          id: 'MAIN',
          name: 'Main',
          routePath: '/',
          geometryScore: 70,
          blockers: 1,
          warnings: 6,
          overallPassed: false,
          clippedImages: 0,
          clsScore: 0,
          motionScore: 100,
          probesRun: 0,
          elapsedMs: 420,
          violations: [
            ...Array.from({ length: 6 }, (_, idx) => ({
              severity: 'warning' as const,
              ruleId: 'TOUCH_TARGET_UNDERSIZED',
              scenario: 'BASELINE',
              selector: `.btn-${idx}`,
              measuredValue: '30x30pt',
              expectedConstraint: '>= 44x44pt',
              suggestedFixHint: 'Expand hit area',
            })),
            {
              severity: 'blocker' as const,
              ruleId: 'HORIZONTAL_VIEWPORT_BLEED',
              scenario: 'LONG_3X_STRESS',
              sourceLoc: 'src/Row.tsx:42:8',
              measuredValue: 'scrollWidth=900px > clientWidth=375px',
              expectedConstraint: 'scrollWidth <= clientWidth',
              suggestedFixHint: 'Add min-width: 0',
            },
          ],
        },
      ],
    };
    const formattedEdge = formatCheckReport(syntheticEdgeSummary);
    expect(formattedEdge).toContain('Static Motion Audit: [FAIL] 92/100');
    expect(formattedEdge.indexOf('[BLOCKER] MOTION_CRAFT_VIOLATION src/Blocker.css:9')).toBeGreaterThan(-1);
    expect(formattedEdge.indexOf('[BLOCKER] MOTION_CRAFT_VIOLATION src/Blocker.css:9')).toBeLessThan(
      formattedEdge.indexOf('[WARN] MOTION_CRAFT_VIOLATION src/Warn0.css:1')
    );
    expect(formattedEdge).toContain('(+1 more motion issue(s)');
    expect(formattedEdge.indexOf('[BLOCKER] HORIZONTAL_VIEWPORT_BLEED')).toBeLessThan(
      formattedEdge.indexOf('[WARN] TOUCH_TARGET_UNDERSIZED')
    );
    expect(formattedEdge).toContain('(+1 more violation(s)');
    expect(formattedEdge).toContain('Tip: Pass --html');

    // 3. sturdyui check without --scenes or --json outputs crisp human-readable report by default
    const customShotsDir = join(workDir, 'custom-shots');
    const defaultSceneRes = await runCli([
      'check',
      '--strict-warnings',
      '--target',
      distDir,
      '--probes',
      probesPath,
      '--shots-dir',
      customShotsDir,
      '--min-score',
      '95',
    ]);
    expect(defaultSceneRes.exitCode).toBe(0);
    expect(defaultSceneRes.stdout).toContain('[PASS] DEFAULT · Main View');
    expect(defaultSceneRes.stdout).toContain('G=100/100');
    expect(defaultSceneRes.stdout).toContain('1 probes');
    expect(defaultSceneRes.stdout).toContain('Result: PASS (1/1 scenes passed)');
    expect(existsSync(join(customShotsDir, 'default-baseline.png'))).toBe(true);

    // 4. sturdyui check returns exitCode 1 with human-readable violations by default & raw JSON with --json
    const brokenDir = join(workDir, 'broken-dist');
    mkdirSync(brokenDir, { recursive: true });
    writeFileSync(
      join(brokenDir, 'index.html'),
      `<!DOCTYPE html><html><head><meta charset="UTF-8" /><style>
        body { margin: 0; }
        .wide { width: 900px; height: 80px; background: #111; color: #fff; }
      </style></head><body><div class="wide">Overflowing container</div></body></html>`,
      'utf8'
    );
    const failHumanRes = await runCli(['check', brokenDir, '--min-score', '95']);
    expect(failHumanRes.exitCode).toBe(1);
    expect(failHumanRes.stdout).toContain('[FAIL] DEFAULT · Main View');
    expect(failHumanRes.stdout).toContain('HORIZONTAL_VIEWPORT_BLEED');
    expect(failHumanRes.stdout).toContain('Result: FAIL (0/1 scenes passed)');

    const failJsonRes = await runCli([
      'check',
      brokenDir,
      '--min-score',
      '95',
      '--json',
    ]);
    expect(failJsonRes.exitCode).toBe(1);
    const failSummary = JSON.parse(failJsonRes.stdout) as {
      overallPassed: boolean;
      scenes: Array<{ blockers: number; overallPassed: boolean }>;
    };
    expect(failSummary.overallPassed).toBe(false);
    expect(failSummary.scenes[0]?.overallPassed).toBe(false);
    expect(failSummary.scenes[0]?.blockers).toBeGreaterThan(0);

    // 5. Missing target & invalid --device return exitCode 1 with helpful stderr
    const missingTargetRes = await runCli(['check']);
    expect(missingTargetRes.exitCode).toBe(1);
    expect(missingTargetRes.stderr).toContain('check requires');

    const badDeviceRes = await runCli(['check', distDir, '--device', 'watch']);
    expect(badDeviceRes.exitCode).toBe(1);
    expect(badDeviceRes.stderr).toContain('Invalid --device');

    const conflictDeviceRes = await runCli([
      'check',
      distDir,
      '--device',
      'both',
      '--width',
      '1280',
    ]);
    expect(conflictDeviceRes.exitCode).toBe(1);
    expect(conflictDeviceRes.stderr).toContain('Cannot combine --device both');

    const emptyMoodboardConflictRes = await runCli([
      'export-contracts',
      '--name',
      'BadMood',
      '--moodboard=',
      '--url=https://example.com',
      '--out-dir',
      join(workDir, 'bad-mood-out'),
    ]);
    expect(emptyMoodboardConflictRes.exitCode).toBe(1);
    expect(emptyMoodboardConflictRes.stderr).toContain('not both');

    // 5a. Standalone --device web checks Desktop 1440x900
    const webDeviceRes = await runCli([
      'check',
      distDir,
      '--device',
      'web',
      '--min-score',
      '95',
      '--json',
    ]);
    expect(webDeviceRes.exitCode).toBe(0);
    const webSummary = JSON.parse(webDeviceRes.stdout) as CheckSummary;
    expect(webSummary.device).toBe('web');
    expect(webSummary.overallPassed).toBe(true);
    expect(webSummary.scenes).toHaveLength(1);
    expect(webSummary.scenes[0]?.viewportPt).toEqual({
      width: 1440,
      height: 900,
    });

    // 5b. One-shot --device both verifies Web (1440x900) and Mobile (375x812) in a single run
    const bothDeviceRes = await runCli([
      'check',
      distDir,
      '--device',
      'both',
      '--min-score',
      '95',
      '--json',
    ]);
    expect(bothDeviceRes.exitCode).toBe(0);
    const bothSummary = JSON.parse(bothDeviceRes.stdout) as CheckSummary;
    expect(bothSummary.device).toBe('both');
    expect(bothSummary.overallPassed).toBe(true);
    expect(bothSummary.scenes.map((s) => s.id)).toEqual([
      'DEFAULT@web',
      'DEFAULT@mobile',
    ]);
    expect(bothSummary.scenes[0]?.viewportPt).toEqual({
      width: 1440,
      height: 900,
    });
    expect(bothSummary.scenes[1]?.viewportPt).toEqual({
      width: 375,
      height: 812,
    });
    expect(formatCheckReport(bothSummary)).toContain(
      'Web 1440×900 + Mobile 375×812'
    );

    // 5c. Partial-fail on --device both: passes Desktop (1440x900) but overflows Mobile (375x812) -> exitCode 1
    const partialDist = join(workDir, 'partial-both-dist');
    mkdirSync(partialDist, { recursive: true });
    writeFileSync(
      join(partialDist, 'index.html'),
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
        * { box-sizing: border-box; }
        body { margin: 0; padding: 24px; background: #F8FAFC; color: #0F172A; font-family: sans-serif; }
        .wide-panel { width: 100%; max-width: 640px; padding: 20px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow-wrap: anywhere; }
        @media (min-width: 340px) and (max-width: 500px) {
          .wide-panel { width: 720px; max-width: none; }
        }
        button { min-height: 44px; min-width: 120px; padding: 0 16px; border: 0; border-radius: 10px; background: #2563EB; color: #FFFFFF; font-size: 16px; }
      </style></head><body>
        <main class="wide-panel">
          <h1>Desktop-Only Panel</h1>
          <p>Fits desktop 1440px cleanly, overflows mobile 375px.</p>
          <button type="button">Continue</button>
        </main>
      </body></html>`,
      'utf8'
    );
    const partialBothRes = await runCli([
      'check',
      partialDist,
      '--device',
      'both',
      '--min-score',
      '95',
      '--json',
    ]);
    expect(partialBothRes.exitCode).toBe(1);
    const partialBothSummary = JSON.parse(partialBothRes.stdout) as CheckSummary;
    expect(partialBothSummary.overallPassed).toBe(false);
    expect(
      partialBothSummary.scenes.find((s) => s.id === 'DEFAULT@web')?.overallPassed
    ).toBe(true);
    expect(
      partialBothSummary.scenes.find((s) => s.id === 'DEFAULT@mobile')
        ?.overallPassed
    ).toBe(false);

    // 6. Friendly Node >= 20.0.0 core guard & Node >= 22.13.0 SQLite guard
    expect(isNodeVersionSupported('18.20.4')).toBe(false);
    expect(isNodeVersionSupported('19.9.0')).toBe(false);
    expect(isNodeVersionSupported('20.0.0')).toBe(true);
    expect(isNodeVersionSupported('20.18.0')).toBe(true);
    expect(isNodeVersionSupported('22.13.0')).toBe(true);
    expect(isNodeVersionSupported('v23.9.0')).toBe(true);
    expect(isNodeSqliteVersionSupported('20.18.0')).toBe(false);
    expect(isNodeSqliteVersionSupported('22.12.9')).toBe(false);
    expect(isNodeSqliteVersionSupported('22.13.0')).toBe(true);
    expect(formatUnsupportedNodeError('18.20.4')).toContain('Node.js >= 20.0.0');
    expect(formatUnsupportedNodeError('18.20.4')).toContain('v18.20.4');
    expect(formatUnsupportedNodeError('')).toContain('detected unknown');
  });

  it('exposes CLI subcommands (help, ingest figma-api, compile, profile, verify-fast --probes, audit-taro, signoff) and capabilities summary', async () => {
    const fixturesDir = resolveFixturesDir();
    const workDir = createTempDir('sturdyui-cli-');

    const summary = getSturdyUiCapabilitiesSummary();
    expect(summary.name).toBe('sturdyui');
    expect(summary.mcpTools).toHaveLength(12);
    expect(summary.mcpTools).toContain('sturdyui_check');
    expect(summary.mcpTools).toContain('sturdyui_open_studio');
    expect(summary.mcpTools).toContain('sturdyui_audit_taro_static');
    expect(summary.mcpTools).toContain('sturdyui_audit_motion_craft');
    expect(summary.mcpTools).toContain('sturdyui_export_design_contracts');
    expect(summary.mcpTools).toContain('sturdyui_format_handoff_brief');
    expect(summary.mcpTools).toContain('sturdyui_compare_choreography_parity');
    expect(summary.cliCommands).toContain('check');
    expect(summary.cliCommands).toContain('doctor');
    expect(summary.cliCommands).toContain('audit-taro');
    expect(summary.cliCommands).toContain('audit-motion');
    expect(summary.cliCommands).toContain('export-contracts');
    expect(summary.cliCommands).toContain('parity');
    expect(summary.cliCommands).toContain('brief');
    expect(summary.cliCommands).toContain('signoff');

    const helpRes = await runCli(['--help']);
    expect(helpRes.exitCode).toBe(0);
    expect(helpRes.stdout).toContain('Sturdy UI (sturdyui) CLI');
    expect(helpRes.stdout).toContain('sturdyui check');
    expect(helpRes.stdout).toContain('sturdyui doctor');
    expect(helpRes.stdout).toContain('sturdyui verify-fast');
    expect(helpRes.stdout).toContain('sturdyui audit-taro');

    // CLI ingest --source figma-api validation paths
    const figmaMissingArgs = await runCli(['ingest', '--source', 'figma-api']);
    expect(figmaMissingArgs.exitCode).toBe(1);
    expect(figmaMissingArgs.stderr).toContain('--file-key');

    const prevToken = process.env.FIGMA_TOKEN;
    delete process.env.FIGMA_TOKEN;
    try {
      const figmaMissingToken = await runCli([
        'ingest',
        '--source',
        'figma-api',
        '--file-key',
        'abc123',
        '--node-id',
        '1:2',
      ]);
      expect(figmaMissingToken.exitCode).toBe(1);
      expect(figmaMissingToken.stderr).toContain('FIGMA_TOKEN');
    } finally {
      if (prevToken !== undefined) process.env.FIGMA_TOKEN = prevToken;
    }

    const intentOut = join(workDir, 'cli-intent.json');
    const compileRes = await runCli([
      'compile',
      '--input',
      join(fixturesDir, 'designs/sample-order-detail-raw-tree.json'),
      '--out',
      intentOut,
    ]);
    expect(compileRes.exitCode).toBe(0);
    expect(existsSync(intentOut)).toBe(true);

    const profileOut = join(workDir, 'cli-profile.json');
    const profileRes = await runCli([
      'profile',
      '--repo',
      join(fixturesDir, 'legacy-mini-project'),
      '--name',
      'legacy-cli',
      '--dialect',
      'weapp-taro',
      '--out',
      profileOut,
    ]);
    expect(profileRes.exitCode).toBe(0);
    expect(existsSync(profileOut)).toBe(true);

    // CLI verify-fast --probes check on clean interactive fixture
    const probeFixture = createCleanDemoDistFixture(join(workDir, 'cli-probes-demo'));
    const verifyProbesRes = await runCli([
      'verify-fast',
      '--target',
      join(probeFixture.distDir, 'index.html'),
      '--scenarios',
      'BASELINE',
      '--motion-runtime',
      '--probes',
      probeFixture.probesPath,
    ]);
    expect(verifyProbesRes.exitCode).toBe(0);
    const verifyProbesReport = FastLoopReportSchema.parse(
      JSON.parse(verifyProbesRes.stdout)
    );
    expect(verifyProbesReport.passed).toBe(true);
    expect(verifyProbesReport.productionGate?.motionCraft?.craftScore).toBe(100);

    // CLI verify-fast check (including quality-gate flags & NaN guard)
    const fastOut = join(workDir, 'cli-fast.json');
    const verifyCliRes = await runCli([
      'verify-fast',
      '--target',
      join(fixturesDir, 'chaos-html/broken-layout-sample.html'),
      '--intent',
      intentOut,
      '--scenarios',
      'BASELINE',
      '--copy-check-mode',
      'static-labels',
      '--min-media-region-ssim',
      '0.7',
      '--max-media-region-color-delta',
      '24',
      '--no-heatmap',
      '--strict-wcag-aa',
      'true',
      '--respect-design-intent-contrast',
      'false',
      '--out',
      fastOut,
    ]);
    expect(verifyCliRes.exitCode).toBe(0);
    expect(existsSync(fastOut)).toBe(true);

    const invalidFlagRes = await runCli([
      'verify-fast',
      '--target',
      join(fixturesDir, 'chaos-html/broken-layout-sample.html'),
      '--min-media-region-ssim',
      'not-a-number',
    ]);
    expect(invalidFlagRes.exitCode).toBe(1);
    expect(invalidFlagRes.stderr).toContain('Invalid --min-media-region-ssim');

    const emptyFlagRes = await runCli([
      'verify-fast',
      '--target',
      join(fixturesDir, 'chaos-html/broken-layout-sample.html'),
      '--max-media-region-color-delta',
      '   ',
    ]);
    expect(emptyFlagRes.exitCode).toBe(1);
    expect(emptyFlagRes.stderr).toContain('Invalid --max-media-region-color-delta');

    const outOfRangeFlagRes = await runCli([
      'verify-fast',
      '--target',
      join(fixturesDir, 'chaos-html/broken-layout-sample.html'),
      '--max-media-region-color-delta',
      '500',
    ]);
    expect(outOfRangeFlagRes.exitCode).toBe(1);
    expect(outOfRangeFlagRes.stderr).toContain('Invalid --max-media-region-color-delta');

    // CLI verify-fast --ref-image + --no-heatmap behaviorally omits diffHeatmapPath
    const cliRefPng = join(workDir, 'cli-ref.png');
    writeFileSync(
      cliRefPng,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    );
    const cliNoHeatmapDir = join(workDir, 'cli-no-heatmap');
    const cliNoHeatmapOut = join(workDir, 'cli-no-heatmap.json');
    const cliNoHeatmapRes = await runCli([
      'verify-fast',
      '--target',
      join(fixturesDir, 'chaos-html/broken-layout-sample.html'),
      '--ref-image',
      cliRefPng,
      '--diff-dir',
      cliNoHeatmapDir,
      '--no-heatmap',
      '--scenarios',
      'BASELINE',
      '--out',
      cliNoHeatmapOut,
    ]);
    expect(cliNoHeatmapRes.exitCode).toBe(0);
    const cliNoHeatmapReport = FastLoopReportSchema.parse(
      JSON.parse(readFileSync(cliNoHeatmapOut, 'utf8'))
    );
    expect(cliNoHeatmapReport.productionGate?.pixelPerceptual?.diffHeatmapPath).toBeUndefined();
    expect(existsSync(join(cliNoHeatmapDir, 'diff-heatmap.png'))).toBe(false);

    // CLI brief check (concise human-by-exception handoff Markdown + error paths)
    const briefMissingInputRes = await runCli(['brief']);
    expect(briefMissingInputRes.exitCode).toBe(1);
    expect(briefMissingInputRes.stderr).toContain('brief requires --input');

    const badBriefJsonPath = join(workDir, 'bad-brief.json');
    writeFileSync(badBriefJsonPath, JSON.stringify({ projectName: '' }), 'utf8');
    const briefInvalidRes = await runCli(['brief', '--input', badBriefJsonPath]);
    expect(briefInvalidRes.exitCode).toBe(1);

    const briefJsonPath = join(workDir, 'cli-brief.json');
    const briefMdOut = join(workDir, 'cli-brief.md');
    writeFileSync(
      briefJsonPath,
      JSON.stringify({
        projectName: 'DemoWeapp',
        targetPlatform: 'weapp',
        deliverablePath: '/workspace/miniapp',
        openInstructions: '微信开发者工具打开',
        gateVerdict: 'PASS_WITH_DECISIONS',
        completedSummary: ['20/20 场景门禁通过'],
        gateStats: {
          scenesTotal: 20,
          l1L2Passed: 20,
          l3Matched: 10,
          l3Total: 12,
          taroIssues: 0,
          opaquePngRisks: 0,
          avgGeometryScore: 100,
          elapsedMs: 12500,
        },
        humanDecisions: [
          {
            id: 'd1',
            area: '首页卡片',
            question: '确认保留借据区？',
            recommendation: '保留',
            reason: 'product-vs-design-diff',
          },
        ],
      }),
      'utf8'
    );
    const briefCliRes = await runCli([
      'brief',
      '--input',
      briefJsonPath,
      '--out',
      briefMdOut,
    ]);
    expect(briefCliRes.exitCode).toBe(0);
    expect(briefCliRes.stdout).toContain('# DemoWeapp · 交付简报（微信小程序）');
    expect(briefCliRes.stdout).toContain('首页卡片');
    expect(existsSync(briefMdOut)).toBe(true);

    // CLI audit-taro check
    const taroAuditOut = join(workDir, 'cli-taro-audit.json');
    const taroCliRes = await runCli([
      'audit-taro',
      '--dir',
      join(fixturesDir, 'legacy-mini-project'),
      '--profile',
      profileOut,
      '--out',
      taroAuditOut,
    ]);
    expect(taroCliRes.exitCode).toBe(0);
    expect(existsSync(taroAuditOut)).toBe(true);

    // CLI export-contracts + audit-motion checks
    const cliContractsDir = join(workDir, 'cli-contracts');
    const exportCliRes = await runCli([
      'export-contracts',
      '--name',
      'LegacyOrderApp',
      '--profile',
      profileOut,
      '--intents',
      intentOut,
      '--motion-preset',
      'wechat',
      '--out-dir',
      cliContractsDir,
    ]);
    expect(exportCliRes.exitCode).toBe(0);
    expect(existsSync(join(cliContractsDir, 'DESIGN.md'))).toBe(true);
    expect(existsSync(join(cliContractsDir, 'MOTION.md'))).toBe(true);

    const motionAuditOut = join(workDir, 'cli-motion-audit.json');
    const motionCliRes = await runCli([
      'audit-motion',
      '--dir',
      join(fixturesDir, 'legacy-mini-project'),
      '--motion',
      join(cliContractsDir, 'MOTION.md'),
      '--out',
      motionAuditOut,
    ]);
    expect(motionCliRes.exitCode).toBe(0);
    expect(existsSync(motionAuditOut)).toBe(true);

    const invalidMaxMsRes = await runCli([
      'audit-motion',
      '--dir',
      join(fixturesDir, 'legacy-mini-project'),
      '--max-ms',
      '0',
    ]);
    expect(invalidMaxMsRes.exitCode).toBe(1);
    expect(invalidMaxMsRes.stderr).toContain('Invalid --max-ms');

    const invalidPresetRes = await runCli([
      'export-contracts',
      '--name',
      'LegacyOrderApp',
      '--motion-preset',
      'wechatt',
    ]);
    expect(invalidPresetRes.exitCode).toBe(1);
    expect(invalidPresetRes.stderr).toContain('Invalid --motion-preset');

    // Zero-Figma CLI export-contracts: archetype + brief + accent + dialect without --repo
    const zeroFigmaDir = join(workDir, 'zero-figma-cli');
    const zeroFigmaRes = await runCli([
      'export-contracts',
      '--name',
      'PulseBillTest',
      '--dialect',
      'h5-vue',
      '--archetype',
      'apple-tactile',
      '--brief',
      'Personal subscription & bill tracker',
      '--accent',
      '#0F766E',
      '--out-dir',
      zeroFigmaDir,
    ]);
    expect(zeroFigmaRes.exitCode).toBe(0);
    const zeroFigmaOut = JSON.parse(zeroFigmaRes.stdout) as {
      designMdPath: string;
      motionMdPath: string;
      motionPreset: string;
    };
    expect(zeroFigmaOut.motionPreset).toBe('apple');
    const zeroDesignMd = readFileSync(zeroFigmaOut.designMdPath, 'utf8');
    expect(zeroDesignMd).toContain('platforms: [h5-vue]');
    expect(zeroDesignMd).toContain('authority: contract-is-source-of-truth');
    expect(zeroDesignMd).toContain('#0F766E');

    // Zero-Figma dialect-only fallback without --repo/--archetype selects dialect-matched motion preset
    const weappDialectOnlyRes = await runCli([
      'export-contracts',
      '--name',
      'WeappQuickStart',
      '--dialect',
      'weapp-taro',
      '--out-dir',
      join(workDir, 'weapp-dialect-only'),
    ]);
    expect(weappDialectOnlyRes.exitCode).toBe(0);
    expect(
      (JSON.parse(weappDialectOnlyRes.stdout) as { motionPreset: string }).motionPreset
    ).toBe('wechat');

    // Invalid CLI flags fail cleanly with exitCode 1
    const invalidArchetypeRes = await runCli([
      'export-contracts',
      '--name',
      'BadApp',
      '--archetype',
      'neon-cyber',
    ]);
    expect(invalidArchetypeRes.exitCode).toBe(1);
    expect(invalidArchetypeRes.stderr).toContain('Invalid --archetype');

    const invalidDialectRes = await runCli([
      'export-contracts',
      '--name',
      'BadApp',
      '--dialect',
      'h5-vuee',
    ]);
    expect(invalidDialectRes.exitCode).toBe(1);
    expect(invalidDialectRes.stderr).toContain('Invalid --dialect');

    const invalidAccentRes = await runCli([
      'export-contracts',
      '--name',
      'BadApp',
      '--archetype',
      'apple-tactile',
      '--accent',
      'not-a-color',
    ]);
    expect(invalidAccentRes.exitCode).toBe(1);
    expect(invalidAccentRes.stderr).toContain('Invalid accentHex');

    // Mode 3 CLI --moodboard: extracts visual DNA from a real PNG and rejects missing paths cleanly
    const moodImgPath = join(workDir, 'mood-sample.png');
    writeFileSync(
      moodImgPath,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    );
    const moodOutDir = join(workDir, 'mood-contracts');
    const moodCliRes = await runCli([
      'export-contracts',
      '--name',
      'MoodSampleApp',
      '--dialect',
      'h5-vue',
      '--moodboard',
      moodImgPath,
      '--out-dir',
      moodOutDir,
    ]);
    expect(moodCliRes.exitCode).toBe(0);
    const moodCliOut = JSON.parse(moodCliRes.stdout) as {
      designMdPath: string;
      moodboardSeed?: { sourceImagePath: string; surfacePolarity: string };
    };
    expect(moodCliOut.moodboardSeed?.surfacePolarity).toBeDefined();
    expect(readFileSync(moodCliOut.designMdPath, 'utf8')).toContain(
      'Moodboard Visual DNA'
    );

    const missingMoodRes = await runCli([
      'export-contracts',
      '--name',
      'MoodMissing',
      '--moodboard',
      join(workDir, 'does-not-exist.png'),
    ]);
    expect(missingMoodRes.exitCode).toBe(1);
    expect(missingMoodRes.stderr).toContain('Moodboard image not found');

    // Mode 3 CLI --url: captures an existing webpage URL and extracts dark visual DNA
    const refHtmlPath = join(workDir, 'existing-site.html');
    writeFileSync(
      refHtmlPath,
      `<!doctype html><html><body style="margin:0;background:#0B0D12;color:#F8FAFC;padding:40px"><div style="background:#161B26;padding:24px;border-radius:12px"><h1>Reference App</h1><div style="width:180px;height:48px;background:#10B981;border-radius:10px"></div></div></body></html>`,
      'utf8'
    );
    const refPageUrl = pathToFileURL(refHtmlPath).href;
    const urlCliRes = await runCli([
      'export-contracts',
      '--name',
      'UrlRefApp',
      '--dialect',
      'h5-react',
      '--url',
      refPageUrl,
      '--out-dir',
      join(workDir, 'url-contracts'),
    ]);
    expect(urlCliRes.exitCode).toBe(0);
    const urlCliOut = JSON.parse(urlCliRes.stdout) as {
      moodboardSeed?: { surfacePolarity: string; sourceImagePath: string };
    };
    expect(urlCliOut.moodboardSeed?.surfacePolarity).toBe('dark');
    expect(urlCliOut.moodboardSeed?.sourceImagePath).toBe(refPageUrl);

    const invalidUrlCliRes = await runCli([
      'export-contracts',
      '--name',
      'BadUrlApp',
      '--url',
      'example.com',
    ]);
    expect(invalidUrlCliRes.exitCode).toBe(1);
    expect(invalidUrlCliRes.stderr).toContain('Invalid --url');

    const conflictUrlCliRes = await runCli([
      'export-contracts',
      '--name',
      'BothRefsApp',
      '--moodboard',
      moodImgPath,
      '--url',
      refPageUrl,
    ]);
    expect(conflictUrlCliRes.exitCode).toBe(1);
    expect(conflictUrlCliRes.stderr).toContain('not both');

    // MCP sturdyui_export_design_contracts zero-Figma pathway (brief + dialect + accent)
    const mcpServer = createSturdyUiMcpServer();
    const mcpClient = new Client({
      name: 'sturdyui-zero-figma-test',
      version: '0.1.0',
    });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([mcpServer.connect(st), mcpClient.connect(ct)]);
    try {
      const zfMcpRes = await mcpClient.callTool({
        name: 'sturdyui_export_design_contracts',
        arguments: {
          projectName: 'PulseBillMcp',
          targetDialect: 'h5-vue',
          brief: 'Apple fitness video guide subscription app',
          accentHex: '#0F766E',
        },
      });
      const zfMcpOut = JSON.parse(extractTextResult(zfMcpRes)) as {
        designContract: {
          authorityRule: string;
          targetPlatforms: string[];
          genre: string;
        };
        motionContract: { id: string };
      };
      expect(zfMcpOut.designContract.authorityRule).toBe(
        'contract-is-source-of-truth'
      );
      expect(zfMcpOut.designContract.targetPlatforms).toEqual(['h5-vue']);
      expect(zfMcpOut.designContract.genre).toBe('consumer-mobile-tactile');
      expect(zfMcpOut.motionContract.id).toBe('apple');

      const weappMcpRes = await mcpClient.callTool({
        name: 'sturdyui_export_design_contracts',
        arguments: {
          projectName: 'WeappMcpFallback',
          targetDialect: 'weapp-taro',
        },
      });
      const weappMcpOut = JSON.parse(extractTextResult(weappMcpRes)) as {
        motionContract: { id: string };
      };
      expect(weappMcpOut.motionContract.id).toBe('wechat');

      const moodMcpRes = await mcpClient.callTool({
        name: 'sturdyui_export_design_contracts',
        arguments: {
          projectName: 'OrbitMcpMood',
          targetDialect: 'h5-vue',
          moodboardImagePath: moodImgPath,
        },
      });
      const moodMcpOut = JSON.parse(extractTextResult(moodMcpRes)) as {
        moodboardSeed?: { sourceImagePath: string; surfacePolarity: string };
        designMarkdown: string;
      };
      expect(moodMcpOut.moodboardSeed?.sourceImagePath).toBe(moodImgPath);
      expect(moodMcpOut.designMarkdown).toContain('Moodboard Visual DNA');

      const urlMcpRes = await mcpClient.callTool({
        name: 'sturdyui_export_design_contracts',
        arguments: {
          projectName: 'WebRefMcpApp',
          targetDialect: 'h5-react',
          referenceUrl: refPageUrl,
        },
      });
      const urlMcpOut = JSON.parse(extractTextResult(urlMcpRes)) as {
        moodboardSeed?: { sourceImagePath: string; surfacePolarity: string };
        designMarkdown: string;
      };
      expect(urlMcpOut.moodboardSeed?.surfacePolarity).toBe('dark');
      expect(urlMcpOut.moodboardSeed?.sourceImagePath).toBe(refPageUrl);
      expect(urlMcpOut.designMarkdown).toContain('Moodboard Visual DNA');
      expect(urlMcpOut.designMarkdown).toContain('Webpage Structural DNA');
    } finally {
      await mcpClient.close();
      await mcpServer.close();
    }

    // Symlinked bin execution check (simulates node_modules/.bin/sturdyui)
    const builtDistBin = resolve(
      existsSync(resolve(process.cwd(), 'dist/bin.js'))
        ? resolve(process.cwd(), 'dist/bin.js')
        : resolve(process.cwd(), 'packages/mcp-server/dist/bin.js')
    );
    if (existsSync(builtDistBin)) {
      const binSource = readFileSync(builtDistBin, 'utf8');
      expect(binSource).not.toMatch(/^\s*import\b(?!\s*\()/m);
      const symlinkBin = join(workDir, 'sturdyui-symlink');
      symlinkSync(builtDistBin, symlinkBin);
      const { stdout } = await execFileAsync(process.execPath, [
        symlinkBin,
        '--help',
      ]);
      expect(stdout).toContain('Sturdy UI (sturdyui) CLI');
    }

    // Directory scan guards: maxFiles throws, maxFileBytes skips oversized files,
    // .wxss/.vue extensions are included, and broken/circular symlinks are safely skipped
    expect(() =>
      collectTaroAuditFilesFromDir(join(fixturesDir, 'legacy-mini-project'), {
        maxFiles: 1,
      })
    ).toThrow(/maxFiles limit/);

    const scanDir = join(workDir, 'taro-scan-edge');
    mkdirSync(scanDir, { recursive: true });
    writeFileSync(join(scanDir, 'small.wxss'), '.card { padding: 16rpx; }', 'utf8');
    writeFileSync(join(scanDir, 'page.vue'), '<template><view /></template>', 'utf8');
    writeFileSync(
      join(scanDir, 'huge.less'),
      '.a { color: red; }\n'.repeat(100),
      'utf8'
    );
    symlinkSync(
      join(scanDir, 'does-not-exist.tsx'),
      join(scanDir, 'broken-link.tsx')
    );
    symlinkSync(scanDir, join(scanDir, 'loop-dir'));

    const scanned = collectTaroAuditFilesFromDir(scanDir, { maxFileBytes: 256 });
    const relPaths = scanned.map((f) => f.relativePath);
    expect(relPaths).toContain('small.wxss');
    expect(relPaths).toContain('page.vue');
    expect(relPaths).not.toContain('huge.less');
    expect(relPaths).not.toContain('broken-link.tsx');
  });

  it('exercises sturdyui_compare_choreography_parity MCP tool end-to-end', async () => {
    const workDir = createTempDir('sturdyui-parity-mcp-');
    const bareMotionHtml = join(workDir, 'parity-bare.html');
    writeFileSync(
      bareMotionHtml,
      `<!doctype html><html><body><div>Bare</div></body></html>`,
      'utf8'
    );
    const bareUrl = pathToFileURL(bareMotionHtml).href;

    const server = createSturdyUiMcpServer();
    const client = new Client({ name: 'sturdyui-parity-mcp-client', version: '0.3.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const mcpParityHtml = join(workDir, 'mcp-parity-board.html');
      const parityRes = await client.callTool({
        name: 'sturdyui_compare_choreography_parity',
        arguments: {
          referenceUrl: bareUrl,
          targetUrl: bareUrl,
          device: 'web',
          includeFilmstrip: false,
          outputHtmlPath: mcpParityHtml,
        },
      });
      const parityParsed = JSON.parse(extractTextResult(parityRes)) as {
        status: 'PASS' | 'PASS_WITH_GAPS' | 'FAIL';
        overallCoverageScore: number;
        gaps: string[];
        htmlReportPath?: string;
      };
      expect(
        parityParsed.gaps.filter((g) => !g.includes('scroll frames exceeded 33ms'))
      ).toEqual([]);
      expect(['PASS', 'PASS_WITH_GAPS']).toContain(parityParsed.status);
      expect(parityParsed.overallCoverageScore).toBeGreaterThanOrEqual(85);
      expect(parityParsed.htmlReportPath).toBe(mcpParityHtml);
      expect(existsSync(mcpParityHtml)).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('exercises sturdyui parity CLI validation, self-parity, and FAIL exit codes', async () => {
    const workDir = createTempDir('sturdyui-parity-cli-');
    const richMotionHtml = join(workDir, 'parity-rich.html');
    const bareMotionHtml = join(workDir, 'parity-bare.html');
    writeFileSync(
      richMotionHtml,
      `<!doctype html><html><head><style>
        @property --a { syntax: '<color>'; inherits: true; initial-value: #059669; }
        :root { color-scheme: light dark; --bg: light-dark(#fff, #111); }
        .card { corner-shape: superellipse(1.5); perspective: 1800px; transform-style: preserve-3d; clip-path: circle(50% at 50% 50%); }
      </style></head><body><div class="card">Rich</div><script>
        const c = document.createElement('canvas').getContext('2d');
        if (c) { c.bezierCurveTo(0,0,10,10,20,20); c.setLineDash([4,4]); }
        Math.exp(-0.1);
      </script></body></html>`,
      'utf8'
    );
    writeFileSync(
      bareMotionHtml,
      `<!doctype html><html><body><div>Bare</div></body></html>`,
      'utf8'
    );
    const richUrl = pathToFileURL(richMotionHtml).href;
    const bareUrl = pathToFileURL(bareMotionHtml).href;

    const parityValueless = await runCli([
      'parity',
      '--ref',
      richUrl,
      '--target',
      richUrl,
      '--html',
    ]);
    expect(parityValueless.exitCode).toBe(1);
    expect(parityValueless.stderr).toContain('--html requires a value');

    const parityHtmlPath = join(workDir, 'cli-parity-board.html');
    const parityOutJson = join(workDir, 'cli-parity-report.json');
    const parityPositionalRes = await runCli([
      'parity',
      '--no-filmstrip',
      '--json',
      '--html',
      parityHtmlPath,
      '--out',
      parityOutJson,
      bareUrl,
      bareUrl,
    ]);
    expect(parityPositionalRes.exitCode).toBe(0);
    const parityCliPayload = JSON.parse(parityPositionalRes.stdout) as {
      status: string;
      overallCoverageScore: number;
      gaps: string[];
      filmstripFrames: unknown[];
      htmlReportPath?: string;
    };
    expect(
      parityCliPayload.gaps.filter((g) => !g.includes('scroll frames exceeded 33ms'))
    ).toEqual([]);
    expect(['PASS', 'PASS_WITH_GAPS']).toContain(parityCliPayload.status);
    expect(parityCliPayload.overallCoverageScore).toBeGreaterThanOrEqual(85);
    expect(parityCliPayload.filmstripFrames).toHaveLength(0);
    expect(parityCliPayload.htmlReportPath).toBe(parityHtmlPath);
    expect(existsSync(parityHtmlPath)).toBe(true);
    expect(existsSync(parityOutJson)).toBe(true);

    const parityFailRes = await runCli([
      'parity',
      '--ref',
      richUrl,
      '--target',
      bareUrl,
      '--no-filmstrip',
      '--json',
    ]);
    expect(parityFailRes.exitCode).toBe(1);
    const parityFailPayload = JSON.parse(parityFailRes.stdout) as {
      status: string;
      gaps: string[];
    };
    expect(parityFailPayload.status).toBe('FAIL');
    expect(parityFailPayload.gaps.length).toBeGreaterThan(0);
  });

  it('prints human-readable GPU, interactive state, micro-craft, and ambient density lines from sturdyui parity CLI', async () => {
    const workDir = createTempDir('sturdyui-parity-human-');
    const bareMotionHtml = join(workDir, 'parity-bare.html');
    const gpuInteractiveHtml = join(workDir, 'parity-gpu-interactive.html');
    writeFileSync(
      bareMotionHtml,
      `<!doctype html><html><body><div>Bare</div></body></html>`,
      'utf8'
    );
    writeFileSync(
      gpuInteractiveHtml,
      `<!doctype html><html data-accent="emerald"><head><style>
        body { margin: 0; height: 2200px; corner-shape: superellipse(1.2); }
        header { position: fixed; top: 0; left: 0; right: 0; height: 44px; }
        h1 { font-weight: 700; font-variation-settings: "ROND" 100; }
      </style></head><body>
        <header id="hdr" data-accent="emerald">Bar</header>
        <h1>GPU Interactive Demo</h1>
        <svg viewBox="0 0 1000 40"><path id="w" d="M0 20 Q500 0 1000 20"/></svg>
        <canvas id="gl" width="64" height="64"></canvas>
        <button type="button" role="tab" id="t1" aria-selected="true">A</button>
        <button type="button" role="tab" id="t2" aria-selected="false">B</button>
        <script>
          const gl = document.getElementById('gl').getContext('webgl2') || document.getElementById('gl').getContext('webgl');
          if (gl) {
            const fs = gl.createShader(gl.FRAGMENT_SHADER);
            gl.shaderSource(fs, 'precision mediump float; uniform float u_t; void main(){ gl_FragColor = vec4(u_t,0.0,0.0,1.0); }');
            gl.compileShader(fs);
          }
          document.getElementById('t2').addEventListener('click', () => {
            document.getElementById('t1').setAttribute('aria-selected', 'false');
            document.getElementById('t2').setAttribute('aria-selected', 'true');
          });
          window.addEventListener('scroll', () => {
            const y = Math.round(window.scrollY);
            document.getElementById('hdr').setAttribute('data-accent', y > 400 ? 'cobalt' : 'emerald');
            document.getElementById('w').setAttribute('d', 'M0 20 Q500 ' + (y % 30) + ' 1000 20');
          }, { passive: true });
        </script>
      </body></html>`,
      'utf8'
    );
    const ambientBoardPath = join(workDir, 'cli-ambient-board.html');
    const humanParityRes = await runCli([
      'parity',
      '--ref',
      pathToFileURL(gpuInteractiveHtml).href,
      '--target',
      pathToFileURL(bareMotionHtml).href,
      '--html',
      ambientBoardPath,
      '--no-filmstrip',
    ]);
    expect(humanParityRes.stdout).toContain('Interactive States:');
    expect(humanParityRes.stdout).toContain('Runtime GPU / 3D:');
    expect(humanParityRes.stdout).toContain('Micro-Craft:');
    expect(humanParityRes.stdout).toContain('Ambient Density:');
    expect(readFileSync(ambientBoardPath, 'utf8')).toContain('Ambient Background Density');
  });
});
