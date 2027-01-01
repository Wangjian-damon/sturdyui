import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  generateMultiPageSignoffHtml,
  type MultiPageSceneAuditEntry,
} from '@sturdyui/probes-host';
import {
  auditMotionCraft,
  parseDesignMarkdown,
  parseMotionMarkdown,
  resolveAestheticPackInput,
} from '@sturdyui/project-profiler';
import type {
  AestheticCraftAuditSummary,
  ChaosScenario,
  DesignSystemContract,
  FastLoopReport,
  MotionContract,
  MotionCraftAuditSummary,
  RatchetIterationRecord,
} from '@sturdyui/protocol';
import {
  launchHeadlessChromium,
  runFastLoopVerification,
  type MotionInteractionProbe,
} from '@sturdyui/verifiers-fast';
import { collectMotionAuditFilesFromDir } from './file-collectors';
import {
  formatPrGateMarkdown,
  type FormatPrGateMarkdownOptions,
} from './pr-comment';

export const MotionInteractionProbeSchema = z.object({
  name: z.string().min(1),
  triggerSelector: z.string().min(1),
  targetSelector: z.string().min(1),
  backgroundAnchorSelector: z.string().min(1).optional(),
  dismissSelector: z.string().min(1).optional(),
  sampleDelayMs: z.number().int().min(0).max(10000).optional(),
});

export const CheckSceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  routePath: z.string().optional(),
  figmaSample: z.string().optional(),
  probes: z.array(MotionInteractionProbeSchema).optional(),
});

export type CheckSceneInput = z.infer<typeof CheckSceneSchema>;

export const CHECK_DEVICE_PRESETS = ['mobile', 'web', 'both'] as const;
export type CheckDevicePreset = (typeof CHECK_DEVICE_PRESETS)[number];

export function isCheckDevicePreset(value: string): value is CheckDevicePreset {
  return (CHECK_DEVICE_PRESETS as readonly string[]).includes(value);
}

export interface SturdyUiCheckOptions {
  targetUrlOrDir: string;
  srcDir?: string;
  designMdPath?: string;
  motionMdPath?: string;
  scenesJsonPath?: string;
  scenes?: CheckSceneInput[];
  probesJsonPath?: string;
  probes?: MotionInteractionProbe[];
  htmlPath?: string;
  outPath?: string;
  prCommentPath?: string;
  prCommentOptions?: FormatPrGateMarkdownOptions;
  shotsDir?: string;
  /** Device viewport preset: 'mobile' (375x812), 'web' (1440x900), or 'both' (runs both viewports per scene) */
  device?: CheckDevicePreset;
  viewportPt?: { width: number; height: number };
  minScore?: number;
  strictWarnings?: boolean;
  /** Optional aesthetic preset ID or path to a custom AestheticPack JSON for Gate L1.6 */
  aestheticPresetOrPath?: string;
  /** Optional workspace directory boundary confining custom AestheticPack JSON paths */
  aestheticPackBaseDir?: string;
  /** Enforce Gate L1.6 aesthetic craft violations as check failures (default: true when aestheticPresetOrPath is passed, false when passively inferred from DESIGN.md) */
  enforceAestheticGate?: boolean;
  /** Escalate Gate L1.6 aesthetic craft warnings to blockers */
  strictAestheticGate?: boolean;
  /** Optional directory where 5-state chaos screenshots per scene are saved for Sturdy UI Studio */
  captureStudioSnapshotsDir?: string;
}

export interface CheckSceneSummary {
  id: string;
  name: string;
  routePath: string;
  viewportPt?: { width: number; height: number };
  geometryScore: number;
  blockers: number;
  warnings: number;
  overallPassed: boolean;
  clippedImages: number;
  clsScore: number;
  motionScore: number;
  aestheticScore?: number;
  aestheticAudit?: AestheticCraftAuditSummary;
  probesRun: number;
  elapsedMs: number;
  baselineScreenshotPath?: string;
  violations: Array<{
    severity: 'blocker' | 'warning';
    ruleId: string;
    scenario: string;
    selector?: string;
    sourceLoc?: string;
    boxPt?: { x: number; y: number; width: number; height: number };
    measuredValue: string;
    expectedConstraint: string;
    suggestedFixHint: string;
  }>;
}

export interface CheckSummary {
  projectName: string;
  target: string;
  device?: CheckDevicePreset;
  viewportPt: { width: number; height: number };
  minScore: number;
  strictWarnings: boolean;
  authorityRule?: string;
  motionPreset?: string;
  staticMotionAudit?: MotionCraftAuditSummary;
  staticMotionViolations?: Array<{
    severity: 'blocker' | 'warning';
    ruleId: string;
    sourceLoc?: string;
    measuredValue: string;
    expectedConstraint: string;
    suggestedFixHint: string;
  }>;
  overallPassed: boolean;
  signoffHtmlPath?: string;
  shotsDir?: string;
  scenes: CheckSceneSummary[];
}

export interface CheckRunResult {
  summary: CheckSummary;
  exitCode: number;
  studioScenes?: Array<{
    sceneId: string;
    scenarioSnapshots: Array<{
      scenario: ChaosScenario;
      viewportPt: { width: number; height: number };
      screenshotPath: string;
    }>;
    ratchetHistory: RatchetIterationRecord[];
  }>;
}

const STATIC_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

interface EphemeralStaticServer {
  baseUrl: string;
  close: () => Promise<void>;
}

function startEphemeralStaticServer(
  rootDir: string
): Promise<EphemeralStaticServer> {
  const rootAbs = resolve(rootDir);
  return new Promise((resolveServer, rejectServer) => {
    const server = http.createServer((req, res) => {
      let urlPath = '/';
      try {
        urlPath = decodeURIComponent((req.url || '/').split('?')[0] ?? '/');
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      const relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      let filePath = resolve(rootAbs, relPath);
      if (filePath !== rootAbs && !filePath.startsWith(`${rootAbs}${sep}`)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(rootAbs, 'index.html');
      }
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const mime =
        STATIC_MIME_TYPES[extname(filePath).toLowerCase()] ??
        'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(readFileSync(filePath));
    });

    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to bind ephemeral HTTP static server'));
        return;
      }
      resolveServer({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((done) => {
            if (typeof server.closeAllConnections === 'function') {
              server.closeAllConnections();
            }
            server.close(() => done());
          }),
      });
    });
  });
}

function buildSceneUrl(baseTarget: string, routePath: string): string {
  if (!routePath) return baseTarget;
  if (/^(https?|file):\/\//i.test(routePath)) return routePath;

  if (/^https?:\/\//i.test(baseTarget)) {
    if (routePath.startsWith('?') || routePath.startsWith('#')) {
      return `${baseTarget}${routePath}`;
    }
    const trimmedBase = baseTarget.replace(/\/+$/, '');
    const normalizedRoute = routePath.startsWith('/')
      ? routePath
      : `/${routePath}`;
    return `${trimmedBase}${normalizedRoute}`;
  }

  const baseFileUrl = /^file:\/\//i.test(baseTarget)
    ? baseTarget
    : pathToFileURL(resolve(baseTarget)).href;
  if (routePath.startsWith('?') || routePath.startsWith('#')) {
    return `${baseFileUrl}${routePath}`;
  }
  return `${baseFileUrl.replace(/\/+$/, '')}/${routePath.replace(/^\/+/, '')}`;
}

function loadScenes(options: SturdyUiCheckOptions): CheckSceneInput[] {
  let defaultProbes: MotionInteractionProbe[] | undefined = options.probes;
  if (!defaultProbes && options.probesJsonPath) {
    const rawProbes = JSON.parse(
      readFileSync(resolve(options.probesJsonPath), 'utf8')
    ) as unknown;
    defaultProbes = z.array(MotionInteractionProbeSchema).parse(rawProbes);
  }

  if (options.scenes) {
    const parsed = z.array(CheckSceneSchema).parse(options.scenes);
    if (parsed.length === 0) {
      throw new Error('scenes must contain at least one scene.');
    }
    return parsed;
  }

  if (options.scenesJsonPath) {
    const raw = JSON.parse(
      readFileSync(resolve(options.scenesJsonPath), 'utf8')
    ) as unknown;
    const rawList =
      Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object' && 'scenes' in raw
          ? (raw as { scenes: unknown }).scenes
          : raw;
    const parsed = z.array(CheckSceneSchema).parse(rawList);
    if (parsed.length === 0) {
      throw new Error('scenes JSON must contain at least one scene.');
    }
    return parsed;
  }

  return [
    {
      id: 'DEFAULT',
      name: 'Main View',
      routePath: '',
      ...(defaultProbes ? { probes: defaultProbes } : {}),
    },
  ];
}

export async function runSturdyUiCheck(
  options: SturdyUiCheckOptions
): Promise<CheckRunResult> {
  const devicePreset: CheckDevicePreset | undefined = options.device;
  if (devicePreset === 'both' && options.viewportPt !== undefined) {
    throw new Error(
      'Cannot combine device="both" with an explicit viewportPt override; use device="web" or device="mobile" for a custom viewport.'
    );
  }
  const viewportRuns: Array<{
    suffix?: string;
    label?: string;
    viewportPt: { width: number; height: number };
  }> =
    devicePreset === 'both'
      ? [
          {
            suffix: 'web',
            label: 'Web 1440×900',
            viewportPt: { width: 1440, height: 900 },
          },
          {
            suffix: 'mobile',
            label: 'Mobile 375×812',
            viewportPt: { width: 375, height: 812 },
          },
        ]
      : devicePreset === 'web'
        ? [{ viewportPt: options.viewportPt ?? { width: 1440, height: 900 } }]
        : [{ viewportPt: options.viewportPt ?? { width: 375, height: 812 } }];
  const viewportPt = viewportRuns[0]!.viewportPt;
  const minScore = options.minScore ?? 95;
  const strictWarnings = options.strictWarnings ?? false;

  const designContract: DesignSystemContract | undefined = options.designMdPath
    ? parseDesignMarkdown(
        readFileSync(resolve(options.designMdPath), 'utf8'),
        resolve(options.designMdPath)
      )
    : undefined;

  const motionContract: MotionContract | undefined = options.motionMdPath
    ? parseMotionMarkdown(
        readFileSync(resolve(options.motionMdPath), 'utf8'),
        resolve(options.motionMdPath)
      )
    : undefined;

  const staticMotionAudit = options.srcDir
    ? auditMotionCraft(collectMotionAuditFilesFromDir(options.srcDir), {
        motionContract,
        checkUnscopedHover: true,
      })
    : undefined;

  const scenes = loadScenes(options);

  const explicitAestheticProfile = options.aestheticPresetOrPath
    ? resolveAestheticPackInput(
        options.aestheticPresetOrPath,
        options.aestheticPackBaseDir
          ? { baseDir: options.aestheticPackBaseDir }
          : undefined
      ).profile
    : undefined;
  const shouldEnforceAesthetic =
    options.enforceAestheticGate ??
    Boolean(options.aestheticPresetOrPath || options.strictAestheticGate);

  const isRemoteOrFileUrl = /^(https?|file):\/\//i.test(options.targetUrlOrDir);
  let staticServer: EphemeralStaticServer | undefined;
  let baseTarget = options.targetUrlOrDir;

  if (!isRemoteOrFileUrl) {
    const absTarget = resolve(options.targetUrlOrDir);
    if (!existsSync(absTarget)) {
      throw new Error(`Target path not found: ${absTarget}`);
    }
    if (statSync(absTarget).isDirectory()) {
      staticServer = await startEphemeralStaticServer(absTarget);
      baseTarget = staticServer.baseUrl;
    } else {
      baseTarget = absTarget;
    }
  }

  const shotsDir = options.shotsDir
    ? resolve(options.shotsDir)
    : options.htmlPath
      ? join(dirname(resolve(options.htmlPath)), 'screenshots')
      : undefined;

  if (shotsDir) {
    mkdirSync(shotsDir, { recursive: true });
  }

  let browser: Awaited<ReturnType<typeof launchHeadlessChromium>> | undefined;
  try {
    browser = await launchHeadlessChromium();

    const staticMotionPassed = staticMotionAudit
      ? staticMotionAudit.summary.passed &&
        (!strictWarnings || staticMotionAudit.summary.warningCount === 0)
      : true;
    let overallPassed = staticMotionPassed;

    const executedScenes: Array<{
      scene: CheckSceneInput;
      report: FastLoopReport;
      baselineScreenshotPath?: string;
      elapsedMs: number;
      summary: CheckSceneSummary;
      scenarioSnapshots: Array<{
        scenario: ChaosScenario;
        viewportPt: { width: number; height: number };
        screenshotPath: string;
      }>;
    }> = [];

    for (const scene of scenes) {
      for (const vpRun of viewportRuns) {
        const t0 = Date.now();
        const routePath = scene.routePath ?? '';
        const sceneUrl = buildSceneUrl(baseTarget, routePath);
        const runSceneId = vpRun.suffix ? `${scene.id}@${vpRun.suffix}` : scene.id;
        const runSceneName = vpRun.label
          ? `${scene.name} (${vpRun.label})`
          : scene.name;
        const runScene: CheckSceneInput = {
          ...scene,
          id: runSceneId,
          name: runSceneName,
        };

        const capturedScenarios: Array<{
          scenario: ChaosScenario;
          viewportPt: { width: number; height: number };
          screenshotPath: string;
        }> = [];
        const safeSceneDirName =
          runSceneId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'scene';
        const sceneShotsDir = options.captureStudioSnapshotsDir
          ? join(resolve(options.captureStudioSnapshotsDir), safeSceneDirName)
          : undefined;

        const effectiveAestheticProfile =
          explicitAestheticProfile ?? designContract?.aestheticProfile;

        const report = await runFastLoopVerification({
          targetUrlOrFilePath: sceneUrl,
          viewportPt: vpRun.viewportPt,
          enableRuntimeHygiene: true,
          enableMotionCraftRuntime: true,
          motionContract,
          motionInteractionProbes: scene.probes,
          ...(effectiveAestheticProfile
            ? {
                aestheticProfile: effectiveAestheticProfile,
                enableAestheticAudit: true,
                enforceAestheticGate: shouldEnforceAesthetic,
                strictAestheticGate: options.strictAestheticGate ?? false,
              }
            : {}),
          freezeMotionForStaticGates: true,
          settleWaitMs: 250,
          browser,
          ...(sceneShotsDir
            ? {
                captureScenarioShotsDir: sceneShotsDir,
                onScenarioCaptured: (info) => {
                  capturedScenarios.push(info);
                },
              }
            : {}),
        });

        let baselineScreenshotPath: string | undefined;
        if (shotsDir) {
          const safeId =
            runSceneId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'scene';
          baselineScreenshotPath = join(shotsDir, `${safeId}-baseline.png`);
          const shotCtx = await browser.newContext({
            viewport: {
              width: Math.round(vpRun.viewportPt.width),
              height: Math.round(vpRun.viewportPt.height),
            },
            deviceScaleFactor: 2,
          });
          try {
            const shotPage = await shotCtx.newPage();
            try {
              await shotPage.goto(sceneUrl, {
                waitUntil: 'networkidle',
                timeout: 15000,
              });
            } catch {
              await shotPage.goto(sceneUrl, { waitUntil: 'load' });
            }
            await shotPage.waitForTimeout(250);
            await shotPage.screenshot({
              path: baselineScreenshotPath,
              fullPage: false,
            });
          } finally {
            await shotCtx.close().catch(() => {});
          }
        }

        const blockers = report.violations.filter(
          (v) => v.severity === 'blocker'
        ).length;
        const warnings = report.violations.filter(
          (v) => v.severity === 'warning'
        ).length;
        const scenePassed =
          report.finalGeometryScore >= minScore &&
          blockers === 0 &&
          (!strictWarnings || warnings === 0) &&
          (report.productionGate?.overallPassed ?? true);

        if (!scenePassed) {
          overallPassed = false;
        }

        const elapsedMs = Date.now() - t0;
        const summary: CheckSceneSummary = {
          id: runSceneId,
          name: runSceneName,
          routePath,
          viewportPt: vpRun.viewportPt,
          geometryScore: report.finalGeometryScore,
          blockers,
          warnings,
          overallPassed: scenePassed,
          clippedImages: report.productionGate?.runtimeHygiene?.clippedImageCount ?? 0,
          clsScore: report.productionGate?.runtimeHygiene?.clsScore ?? 0,
          motionScore: report.productionGate?.motionCraft?.craftScore ?? 100,
          ...(report.productionGate?.aestheticCraft
            ? {
                aestheticScore: report.productionGate.aestheticCraft.craftScore,
                aestheticAudit: report.productionGate.aestheticCraft,
              }
            : {}),
          probesRun: scene.probes?.length ?? 0,
          elapsedMs,
          ...(baselineScreenshotPath ? { baselineScreenshotPath } : {}),
          violations: report.violations.map((v) => ({
            severity: v.severity,
            ruleId: v.ruleId,
            scenario: v.scenario,
            ...(v.selector ? { selector: v.selector } : {}),
            ...(v.sourceLoc ? { sourceLoc: v.sourceLoc } : {}),
            ...(v.boxPt ? { boxPt: v.boxPt } : {}),
            measuredValue: v.measuredValue,
            expectedConstraint: v.expectedConstraint,
            suggestedFixHint: v.suggestedFixHint,
          })),
        };

        executedScenes.push({
          scene: runScene,
          report,
          baselineScreenshotPath,
          elapsedMs,
          summary,
          scenarioSnapshots: capturedScenarios,
        });
      }
    }

    const projectName =
      designContract?.projectName ??
      (isRemoteOrFileUrl
        ? 'Sturdy UI Target'
        : basename(resolve(options.targetUrlOrDir)) || 'Sturdy UI Target');

    let signoffHtmlPath: string | undefined;
    if (options.htmlPath) {
      const envFindings: string[] = [];
      if (designContract) {
        envFindings.push(
          `Design Contract: authority=${designContract.authorityRule}, genre=${designContract.genre}, palette=${designContract.colorTokens.length} tokens${motionContract ? `, motion=${motionContract.id}` : ''}`
        );
      } else if (motionContract) {
        envFindings.push(
          `Motion Contract: preset=${motionContract.id} (${motionContract.tempoMs.press}/${motionContract.tempoMs.enter}/${motionContract.tempoMs.panel}/${motionContract.tempoMs.exit}ms)`
        );
      }
      if (staticMotionAudit) {
        envFindings.push(
          `Static MOTION.md Audit: ${staticMotionAudit.summary.craftScore}/100 (${staticMotionAudit.summary.filesScanned} files, ${staticMotionAudit.summary.issueCount} issues)`
        );
      }
      const probeNames = scenes.flatMap((s) =>
        (s.probes ?? []).map((p) => p.name)
      );
      if (probeNames.length > 0) {
        envFindings.push(
          `Live Interaction Click Probes: ${probeNames.length} probes (${probeNames.join(', ')})`
        );
      }

      const boardScenes: MultiPageSceneAuditEntry[] = executedScenes.map((item) => ({
        id: item.scene.id,
        name: item.scene.name,
        routePath: item.scene.routePath || '/',
        ...(item.scene.figmaSample ? { figmaSample: item.scene.figmaSample } : {}),
        report: item.report,
        ...(item.baselineScreenshotPath
          ? { baselinePreviewPath: item.baselineScreenshotPath }
          : {}),
        elapsedMs: item.elapsedMs,
      }));

      const boardProjectLabel = designContract
        ? `${designContract.projectName} (${designContract.genre}${motionContract ? ` / ${motionContract.id}` : ''})`
        : projectName;

      signoffHtmlPath = await generateMultiPageSignoffHtml({
        title: `${projectName} · Sturdy UI Quality Signoff Board`,
        projectName: boardProjectLabel,
        ...(envFindings.length > 0 ? { environmentFindings: envFindings } : {}),
        scenes: boardScenes,
        outputHtmlPath: resolve(options.htmlPath),
      });
    }

    const summary: CheckSummary = {
      projectName,
      target: options.targetUrlOrDir,
      ...(devicePreset ? { device: devicePreset } : {}),
      viewportPt,
      minScore,
      strictWarnings,
      ...(designContract ? { authorityRule: designContract.authorityRule } : {}),
      ...(motionContract ? { motionPreset: motionContract.id } : {}),
      ...(staticMotionAudit
        ? {
            staticMotionAudit: staticMotionAudit.summary,
            staticMotionViolations: staticMotionAudit.violations.map((v) => ({
              severity: v.severity,
              ruleId: v.ruleId,
              ...(v.sourceLoc ? { sourceLoc: v.sourceLoc } : {}),
              measuredValue: v.measuredValue,
              expectedConstraint: v.expectedConstraint,
              suggestedFixHint: v.suggestedFixHint,
            })),
          }
        : {}),
      overallPassed,
      ...(signoffHtmlPath ? { signoffHtmlPath } : {}),
      ...(shotsDir ? { shotsDir } : {}),
      scenes: executedScenes.map((e) => e.summary),
    };

    if (options.outPath) {
      const absOut = resolve(options.outPath);
      mkdirSync(dirname(absOut), { recursive: true });
      writeFileSync(absOut, JSON.stringify(summary, null, 2), 'utf8');
    }

    if (options.prCommentPath) {
      const absPr = resolve(options.prCommentPath);
      mkdirSync(dirname(absPr), { recursive: true });
      writeFileSync(
        absPr,
        formatPrGateMarkdown(summary, options.prCommentOptions),
        'utf8'
      );
    }

    return {
      summary,
      exitCode: overallPassed ? 0 : 1,
      studioScenes: executedScenes.map((e) => ({
        sceneId: e.scene.id,
        scenarioSnapshots: e.scenarioSnapshots,
        ratchetHistory: e.report.ratchetHistory,
      })),
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (staticServer) {
      await staticServer.close().catch(() => {});
    }
  }
}

export function formatCheckReport(summary: CheckSummary): string {
  const lines: string[] = [];
  const strictTag = summary.strictWarnings ? ' · strict warnings' : '';
  const vpLabel =
    summary.device === 'both'
      ? 'Web 1440×900 + Mobile 375×812'
      : `${summary.viewportPt.width}×${summary.viewportPt.height}`;
  lines.push(
    `Sturdy UI Check — ${summary.projectName} (${vpLabel} · min G>=${summary.minScore}${strictTag})`
  );
  lines.push(`Target: ${summary.target}`);
  lines.push('');

  let passedScenes = 0;
  for (const scene of summary.scenes) {
    if (scene.overallPassed) passedScenes += 1;
    const tag = scene.overallPassed ? '[PASS]' : '[FAIL]';
    const probePart = scene.probesRun > 0 ? ` · ${scene.probesRun} probes` : '';
    const aestheticPart =
      scene.aestheticScore !== undefined ? ` · A=${scene.aestheticScore}/100` : '';
    const routePart = scene.routePath ? ` (${scene.routePath})` : '';
    lines.push(
      `${tag} ${scene.id} · ${scene.name}${routePart}   G=${scene.geometryScore}/100${aestheticPart} · ${scene.blockers} blockers · ${scene.warnings} warnings${probePart} · ${scene.elapsedMs}ms`
    );

    if (scene.violations.length > 0) {
      const sorted = [...scene.violations].sort((a, b) =>
        a.severity === b.severity ? 0 : a.severity === 'blocker' ? -1 : 1
      );
      const maxDisplayed = 6;
      for (const v of sorted.slice(0, maxDisplayed)) {
        const sev = v.severity === 'blocker' ? 'BLOCKER' : 'WARN';
        const loc = v.sourceLoc ?? v.selector ?? '(page)';
        lines.push(`  - [${sev}] ${v.ruleId} [${v.scenario}] ${loc}`);
        lines.push(`    Measured: ${v.measuredValue}`);
        lines.push(`    Fix:      ${v.suggestedFixHint}`);
      }
      if (sorted.length > maxDisplayed) {
        lines.push(
          `  ... (+${sorted.length - maxDisplayed} more violation(s); pass --json or --html <path> for full details)`
        );
      }
    }
  }

  if (summary.staticMotionAudit) {
    const m = summary.staticMotionAudit;
    const mPassed =
      m.passed && (!summary.strictWarnings || m.warningCount === 0);
    const mTag = mPassed ? '[PASS]' : '[FAIL]';
    lines.push('');
    lines.push(
      `Static Motion Audit: ${mTag} ${m.craftScore}/100 (${m.filesScanned} files · ${m.blockerCount} blockers · ${m.warningCount} warnings)`
    );
    const motionViolations = [...(summary.staticMotionViolations ?? [])].sort(
      (a, b) =>
        a.severity === b.severity ? 0 : a.severity === 'blocker' ? -1 : 1
    );
    for (const v of motionViolations.slice(0, 4)) {
      const sev = v.severity === 'blocker' ? 'BLOCKER' : 'WARN';
      const loc = v.sourceLoc ?? '(source)';
      lines.push(`  - [${sev}] ${v.ruleId} ${loc} — ${v.measuredValue}`);
    }
    if (motionViolations.length > 4) {
      lines.push(
        `  ... (+${motionViolations.length - 4} more motion issue(s); pass --json for full list)`
      );
    }
  }

  lines.push('');
  if (summary.signoffHtmlPath) {
    lines.push(`Signoff HTML: ${summary.signoffHtmlPath}`);
  }
  const verdict = summary.overallPassed ? 'PASS' : 'FAIL';
  lines.push(
    `Result: ${verdict} (${passedScenes}/${summary.scenes.length} scenes passed)`
  );
  if (!summary.overallPassed && !summary.signoffHtmlPath) {
    lines.push(
      'Tip: Pass --html ./.sturdyui-out/signoff-board.html for an offline visual report, or --json for machine output.'
    );
  }
  return lines.join('\n');
}
