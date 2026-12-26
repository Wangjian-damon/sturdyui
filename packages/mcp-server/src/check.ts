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
} from '@sturdyui/project-profiler';
import type {
  DesignSystemContract,
  FastLoopReport,
  MotionContract,
  MotionCraftAuditSummary,
} from '@sturdyui/protocol';
import {
  launchHeadlessChromium,
  runFastLoopVerification,
  type MotionInteractionProbe,
} from '@sturdyui/verifiers-fast';
import { collectMotionAuditFilesFromDir } from './file-collectors';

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
  shotsDir?: string;
  viewportPt?: { width: number; height: number };
  minScore?: number;
  strictWarnings?: boolean;
}

export interface CheckSceneSummary {
  id: string;
  name: string;
  routePath: string;
  geometryScore: number;
  blockers: number;
  warnings: number;
  overallPassed: boolean;
  clippedImages: number;
  clsScore: number;
  motionScore: number;
  probesRun: number;
  elapsedMs: number;
  baselineScreenshotPath?: string;
  violations: Array<{
    severity: 'blocker' | 'warning';
    ruleId: string;
    scenario: string;
    selector?: string;
    sourceLoc?: string;
    measuredValue: string;
    expectedConstraint: string;
    suggestedFixHint: string;
  }>;
}

export interface CheckSummary {
  projectName: string;
  target: string;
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
  const viewportPt = options.viewportPt ?? { width: 375, height: 812 };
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
    }> = [];

    for (const scene of scenes) {
      const t0 = Date.now();
      const routePath = scene.routePath ?? '';
      const sceneUrl = buildSceneUrl(baseTarget, routePath);

      const report = await runFastLoopVerification({
        targetUrlOrFilePath: sceneUrl,
        viewportPt,
        enableRuntimeHygiene: true,
        enableMotionCraftRuntime: true,
        motionContract,
        motionInteractionProbes: scene.probes,
        freezeMotionForStaticGates: true,
        settleWaitMs: 250,
        browser,
      });

      let baselineScreenshotPath: string | undefined;
      if (shotsDir) {
        const safeId =
          scene.id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'scene';
        baselineScreenshotPath = join(shotsDir, `${safeId}-baseline.png`);
        const shotCtx = await browser.newContext({
          viewport: {
            width: Math.round(viewportPt.width),
            height: Math.round(viewportPt.height),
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
        id: scene.id,
        name: scene.name,
        routePath,
        geometryScore: report.finalGeometryScore,
        blockers,
        warnings,
        overallPassed: scenePassed,
        clippedImages: report.productionGate?.runtimeHygiene?.clippedImageCount ?? 0,
        clsScore: report.productionGate?.runtimeHygiene?.clsScore ?? 0,
        motionScore: report.productionGate?.motionCraft?.craftScore ?? 100,
        probesRun: scene.probes?.length ?? 0,
        elapsedMs,
        ...(baselineScreenshotPath ? { baselineScreenshotPath } : {}),
        violations: report.violations.map((v) => ({
          severity: v.severity,
          ruleId: v.ruleId,
          scenario: v.scenario,
          ...(v.selector ? { selector: v.selector } : {}),
          ...(v.sourceLoc ? { sourceLoc: v.sourceLoc } : {}),
          measuredValue: v.measuredValue,
          expectedConstraint: v.expectedConstraint,
          suggestedFixHint: v.suggestedFixHint,
        })),
      };

      executedScenes.push({
        scene,
        report,
        baselineScreenshotPath,
        elapsedMs,
        summary,
      });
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

    return {
      summary,
      exitCode: overallPassed ? 0 : 1,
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
