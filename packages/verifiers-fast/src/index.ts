import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, BrowserContext } from 'playwright';
import sharp from 'sharp';
import {
  FastLoopReportSchema,
  ProductionGateSummarySchema,
  type AestheticCraftAuditSummary,
  type AestheticProfile,
  type ChaosScenario,
  type DesignIntentDocument,
  type FastLoopReport,
  type InvariantViolation,
  type MotionContract,
  type MotionCraftAuditSummary,
  type PixelPerceptualSummary,
  type RuntimeHygieneSummary,
} from '@sturdyui/protocol';
import { auditAestheticCraftRuntime } from './aesthetic-auditor';
import {
  diffAgainstGeometryBaseline,
  GeometryBaselineStore,
} from './baseline-differ';
import { launchHeadlessChromium } from './browser-launcher';
import {
  ALL_CHAOS_SCENARIOS,
  applyChaosScenarioToPage,
} from './chaos-mutator';
import {
  auditPageGeometry,
  capturePageGeometryNodes,
  type PaddingSnapshot,
} from './geometry-auditor';
import { auditIntentAlignment } from './intent-alignment-auditor';
import {
  auditMotionCraftRuntime,
  runMotionInteractionProbes,
  type MotionInteractionProbe,
} from './motion-runtime-auditor';
import {
  collectMediaRegionBoxes,
  collectTextMaskBoxes,
  compareScreenshotsPerceptually,
  type ImageCropInsetPt,
} from './pixel-perceptual-auditor';
import { runRatchetConvergence } from './ratchet-orchestrator';
import { attachRuntimeHygieneMonitor } from './runtime-hygiene-auditor';

export * from './browser-launcher';
export * from './chaos-mutator';
export * from './geometry-auditor';
export * from './aesthetic-auditor';
export * from './baseline-differ';
export * from './ratchet-orchestrator';
export * from './intent-alignment-auditor';
export * from './motion-runtime-auditor';
export * from './runtime-hygiene-auditor';
export * from './pixel-perceptual-auditor';

export interface FastLoopVerifyOptions {
  targetUrlOrFilePath: string;
  intentDoc?: DesignIntentDocument;
  scenarios?: ChaosScenario[];
  viewportPt?: { width: number; height: number };
  legacyBaselineDbPath?: string;
  legacyBaselineRouteId?: string;
  touchedNodeKeys?: ReadonlySet<string>;
  maxRatchetRounds?: number;
  /** Optional structural fix hook invoked when G < 95 or blocker > 0; returns updated target URL/file path or null */
  applyGeometryFix?: (
    currentTargetUrl: string,
    violations: readonly InvariantViolation[],
    round: number
  ) => Promise<string | null>;
  /** Optional VLM visual polish hook invoked only when G >= 95 and 0 blockers; auto-rolls back on geometry regression */
  applyVlmVisualPolish?: (
    currentTargetUrl: string,
    round: number
  ) => Promise<string | null>;
  /** Gate L1: Enable DesignIntentDocument node/style & WCAG 2.1 contrast audit (default: true when intentDoc is provided) */
  enableIntentAlignment?: boolean;
  /** Gate L1: Encapsulated reused brownfield component IDs whose children skip missing-node checks */
  opaqueNodeIds?: ReadonlySet<string>;
  /** Gate L1: Escalate normal-text WCAG 2.1 AA contrast failures (3.0..4.49) to blocker (default: false) */
  strictWcagAA?: boolean;
  /** Gate L1: Downgrade design-authored readable muted text colors (>=2.2:1) to warning when strictWcagAA is false */
  respectDesignIntentContrast?: boolean;
  /** Gate L1: Static copy fidelity check ('off' | 'static-labels' | 'strict-all', default: 'off') */
  copyCheckMode?: 'off' | 'static-labels' | 'strict-all';
  /** Gate L1: Enable console/pageerror/broken-image/HTTP>=400/CLS hygiene monitor (default: true) */
  enableRuntimeHygiene?: boolean;
  /** Gate L3: Reference PNG path to run perceptual SSIM + diff heatmap comparison against BASELINE render */
  referenceImagePath?: string;
  /** Directory where Gate L3 actual screenshot and diff heatmap PNG are written */
  pixelDiffOutputDir?: string;
  /** Gate L3: Generate red/magenta pixel diff heatmap PNG on disk (default: true; set false for fast headless CI gate with zero heatmap I/O) */
  emitDiffHeatmap?: boolean;
  /** Optional pre-launched Playwright Browser to reuse across multi-scene matrices (a fresh isolated BrowserContext is still created & closed per call; caller retains browser ownership) */
  browser?: Browser;
  /** Gate L3 comparison mode (default: 'design-reference-masked') */
  pixelMode?: 'design-reference-masked' | 'baseline-regression';
  /** Gate L3 minimum SSIM / masked SSIM threshold */
  minSsim?: number;
  /** Gate L3 minimum shift-tolerant local SSIM for each visible content <img> region */
  minMediaRegionSsim?: number;
  /** Gate L3 maximum shift-aligned mean RGB color delta per visible content <img> region */
  maxMediaRegionColorDelta?: number;
  /** Gate L3 optional inset crop (in logical CSS pt) trimmed from the reference image (e.g. native WeChat top 88pt + bottom 34pt chrome when comparing against H5) */
  referenceCropPt?: ImageCropInsetPt;
  /** Gate L3 optional inset crop (in logical CSS pt) trimmed from the actual screenshot before comparison */
  actualCropPt?: ImageCropInsetPt;
  /** Optional SPA redirect wait: wait until window.location.href contains this substring after page.goto */
  waitForUrlIncludes?: string;
  /** Optional post-navigation settle delay in milliseconds (0..15000) for SPA route hydration / async mock fetches */
  settleWaitMs?: number;
  /** Gate L3 maximum allowed pixel diff ratio (0..1) */
  maxPixelDiffRatio?: number;
  /** Gate L1.5: Run Playwright runtime MOTION.md & reduced-motion audit (default: true when motionContract is provided) */
  enableMotionCraftRuntime?: boolean;
  /** Gate L1.5: Optional parsed MOTION.md contract configuring runtime duration ceiling */
  motionContract?: MotionContract;
  /** Gate L1.5: Optional lightweight interactive click probes verifying smooth non-0ms transitions & 0px background jump */
  motionInteractionProbes?: MotionInteractionProbe[];
  /** Gate L1.6: Optional 6-axis customizable AestheticProfile contract from DESIGN.md */
  aestheticProfile?: AestheticProfile;
  /** Gate L1.6: Run contract-driven aesthetic craft audit (default: true when aestheticProfile is provided) */
  enableAestheticAudit?: boolean;
  /** Gate L1.6: Escalate aesthetic craft warnings to blockers (default: false) */
  strictAestheticGate?: boolean;
  /** Gate L1.6: Include aesthetic audit pass/fail & violations in overall report pass/fail (default: true when aestheticProfile is provided) */
  enforceAestheticGate?: boolean;
  /** Freeze CSS motion (`prefers-reduced-motion: reduce`) during L2/L3 static geometry & pixel capture to avoid mid-frame flakiness */
  freezeMotionForStaticGates?: boolean;
  /** Optional directory where per-scenario chaos screenshots (BASELINE..NARROW_320PT.png) are persisted for Sturdy UI Studio */
  captureScenarioShotsDir?: string;
  /** Optional callback invoked for each captured scenario screenshot of the winning ratchet round */
  onScenarioCaptured?: (info: {
    scenario: ChaosScenario;
    viewportPt: { width: number; height: number };
    screenshotPath: string;
  }) => void;
}

function normalizeTargetUrl(targetUrlOrFilePath: string): string {
  if (/^(https?|file):\/\//i.test(targetUrlOrFilePath)) {
    return targetUrlOrFilePath;
  }
  return pathToFileURL(resolve(targetUrlOrFilePath)).href;
}

/**
 * M5/M7 Core Entry: Executes the unified 4-Tier Production Quality Gate inside Playwright Chromium:
 * - Gate L1: Intent Alignment (node presence, CIEDE2000 color, typography/radius, WCAG 2.1 contrast)
 *            + Runtime Hygiene (console/page errors, broken media/network assets, CLS)
 * - Gate L2: 5-State Chaos Geometry Invariants + optional SQLite legacy baseline diff + Ratchet Convergence
 * - Gate L3: Perceptual Pixel Diff (anti-aliasing tolerant pixel diff heatmap, 8x8 SSIM,
 *            text-masked structural SSIM, and 8x8x8 RGB color histogram similarity)
 */
export async function runFastLoopVerification(
  options: FastLoopVerifyOptions
): Promise<FastLoopReport> {
  const scenarios = options.scenarios ?? [...ALL_CHAOS_SCENARIOS];
  const viewportPt =
    options.viewportPt ??
    options.intentDoc?.sourceMeta.referenceViewportPt ?? {
      width: 375,
      height: 812,
    };
  const dpr = 2;
  const targetUrl = normalizeTargetUrl(options.targetUrlOrFilePath);

  const shouldRunIntentAlignment =
    (options.enableIntentAlignment ?? Boolean(options.intentDoc)) &&
    Boolean(options.intentDoc);
  const shouldRunRuntimeHygiene = options.enableRuntimeHygiene ?? true;
  const shouldRunMotionRuntime =
    options.enableMotionCraftRuntime ?? Boolean(options.motionContract);
  const shouldRunAestheticAudit =
    (options.enableAestheticAudit ?? Boolean(options.aestheticProfile)) &&
    Boolean(options.aestheticProfile);
  const shouldEnforceAestheticGate = options.enforceAestheticGate ?? true;
  const shouldFreezeMotionForStatic = options.freezeMotionForStaticGates ?? false;

  interface RoundExtraAuditSnapshot {
    evalId: number;
    intentPassed: boolean;
    intentViolations: InvariantViolation[];
    hygieneSummary?: RuntimeHygieneSummary;
    hygieneViolations: InvariantViolation[];
    motionSummary?: MotionCraftAuditSummary;
    motionViolations: InvariantViolation[];
    aestheticSummary?: AestheticCraftAuditSummary;
    aestheticViolations: InvariantViolation[];
    pixelSummary?: PixelPerceptualSummary;
    pixelViolations: InvariantViolation[];
    tempActualScreenshotPath?: string;
    tempDiffHeatmapPath?: string;
    tempScenarioShots: Array<{
      scenario: ChaosScenario;
      viewportPt: { width: number; height: number };
      tempPath: string;
    }>;
  }

  const shouldEmitDiffHeatmap = options.emitDiffHeatmap ?? true;
  let evalCounter = 0;
  const tempPixelArtifactPaths: string[] = [];

  const createdEphemeralPixelDir =
    Boolean(options.referenceImagePath) && !options.pixelDiffOutputDir;
  let sharedPixelDiffDir: string | undefined;

  const ownsBrowser = !options.browser;
  let browser: Browser | undefined = options.browser;
  let context: BrowserContext | undefined;
  try {
    if (options.referenceImagePath) {
      sharedPixelDiffDir = options.pixelDiffOutputDir
        ? resolve(options.pixelDiffOutputDir)
        : mkdtempSync(join(tmpdir(), 'sturdyui-pixel-diff-'));
    }
    if (!browser) {
      browser = await launchHeadlessChromium();
    }
    context = await browser.newContext({
      viewport: {
        width: Math.round(viewportPt.width),
        height: Math.round(viewportPt.height),
      },
      deviceScaleFactor: dpr,
    });
    const page = await context.newPage();

    const ratchetResult = await runRatchetConvergence<string, RoundExtraAuditSnapshot>({
      initialArtifact: targetUrl,
      maxRounds: options.maxRatchetRounds ?? 1,
      applyGeometryFix: options.applyGeometryFix
        ? async (currUrl, violations, round) => {
            const next = await options.applyGeometryFix!(currUrl, violations, round);
            return next === null ? null : normalizeTargetUrl(next);
          }
        : undefined,
      applyVlmVisualPolish: options.applyVlmVisualPolish
        ? async (currUrl, round) => {
            const next = await options.applyVlmVisualPolish!(currUrl, round);
            return next === null ? null : normalizeTargetUrl(next);
          }
        : undefined,
      evaluateGeometry: async (url) => {
        evalCounter += 1;
        const evalId = evalCounter;
        const hygieneMonitor = shouldRunRuntimeHygiene
          ? attachRuntimeHygieneMonitor(page)
          : null;

        try {
          if (hygieneMonitor) {
            await hygieneMonitor.ready;
          }
          await page.goto(url, { waitUntil: 'load' });
          if (options.waitForUrlIncludes) {
            await page.waitForFunction(
              (expectedSubstr: string) => window.location.href.includes(expectedSubstr),
              options.waitForUrlIncludes,
              { timeout: 8000 }
            );
          }
          const settleMs =
            options.settleWaitMs !== undefined && Number.isFinite(options.settleWaitMs)
              ? Math.max(0, Math.min(15000, Math.round(options.settleWaitMs)))
              : 0;
          if (settleMs > 0) {
            await page.waitForTimeout(settleMs);
          }

          // Ensure pristine BASELINE viewport/DOM state before running Gate L1 & Gate L3
          await applyChaosScenarioToPage(page, 'BASELINE', viewportPt);

          let intentPassed = true;
          let intentViolations: InvariantViolation[] = [];
          if (shouldRunIntentAlignment && options.intentDoc) {
            const intentRes = await auditIntentAlignment(
              page,
              options.intentDoc,
              'BASELINE',
              {
                opaqueNodeIds: options.opaqueNodeIds,
                strictWcagAA: options.strictWcagAA,
                respectDesignIntentContrast: options.respectDesignIntentContrast,
                copyCheckMode: options.copyCheckMode,
              }
            );
            intentPassed = intentRes.passed;
            intentViolations = intentRes.violations;
          }

          let hygieneSummary: RuntimeHygieneSummary | undefined;
          let hygieneViolations: InvariantViolation[] = [];
          if (hygieneMonitor) {
            const hygieneRes = await hygieneMonitor.collect('BASELINE');
            hygieneSummary = hygieneRes.summary;
            hygieneViolations = hygieneRes.violations;
          }

          let motionSummary: MotionCraftAuditSummary | undefined;
          let motionViolations: InvariantViolation[] = [];
          if (shouldRunMotionRuntime) {
            const motionRes = await auditMotionCraftRuntime(page, 'BASELINE', {
              motionContract: options.motionContract,
              viewportWidthPt: viewportPt.width,
            });
            motionSummary = motionRes.summary;
            motionViolations = motionRes.violations;
          }

          let aestheticSummary: AestheticCraftAuditSummary | undefined;
          let aestheticViolations: InvariantViolation[] = [];
          if (shouldRunAestheticAudit && options.aestheticProfile) {
            const aestheticRes = await auditAestheticCraftRuntime(page, {
              profile: options.aestheticProfile,
              strictMode: options.strictAestheticGate,
            });
            aestheticSummary = aestheticRes.summary;
            aestheticViolations = aestheticRes.violations;
          }

          if (shouldFreezeMotionForStatic) {
            await page.emulateMedia({ reducedMotion: 'reduce' });
          }

          let pixelSummary: PixelPerceptualSummary | undefined;
          let pixelViolations: InvariantViolation[] = [];
          let tempActualScreenshotPath: string | undefined;
          let tempDiffHeatmapPath: string | undefined;
          if (options.referenceImagePath && sharedPixelDiffDir) {
            const refAbs = resolve(options.referenceImagePath);
            const refMeta = await sharp(refAbs).metadata();
            const refCropW =
              (options.referenceCropPt?.left ?? 0) + (options.referenceCropPt?.right ?? 0);
            const refCropH =
              (options.referenceCropPt?.top ?? 0) + (options.referenceCropPt?.bottom ?? 0);
            const actCropW =
              (options.actualCropPt?.left ?? 0) + (options.actualCropPt?.right ?? 0);
            const actCropH =
              (options.actualCropPt?.top ?? 0) + (options.actualCropPt?.bottom ?? 0);
            const effectiveActW = Math.max(1, viewportPt.width - actCropW);
            const effectiveActH = Math.max(1, viewportPt.height - actCropH);
            const refScale =
              refMeta.width && effectiveActW + refCropW > 0
                ? refMeta.width / (effectiveActW + refCropW)
                : dpr;
            const effectiveRefHeightPx = refMeta.height
              ? Math.max(1, refMeta.height - Math.round(refCropH * refScale))
              : 0;
            const fullPage = Boolean(
              effectiveRefHeightPx &&
                effectiveRefHeightPx > Math.round(effectiveActH * refScale) + 24
            );
            mkdirSync(sharedPixelDiffDir, { recursive: true });

            // Write isolated per-evaluation PNGs so a later rolled-back candidate never
            // clobbers the locked winning round's screenshot or diff heatmap on disk.
            tempActualScreenshotPath = join(
              sharedPixelDiffDir,
              `.eval-${evalId}-actual-baseline.png`
            );
            tempPixelArtifactPaths.push(tempActualScreenshotPath);
            if (shouldEmitDiffHeatmap) {
              tempDiffHeatmapPath = join(
                sharedPixelDiffDir,
                `.eval-${evalId}-diff-heatmap.png`
              );
              tempPixelArtifactPaths.push(tempDiffHeatmapPath);
            }

            await page.screenshot({ path: tempActualScreenshotPath, fullPage });

            const pixelMode = options.pixelMode ?? 'design-reference-masked';
            const textMaskBoxesPt =
              pixelMode === 'design-reference-masked'
                ? await collectTextMaskBoxes(page)
                : undefined;
            const mediaRegionBoxesPt = await collectMediaRegionBoxes(page, {
              fullPage,
            });

            const pixelRes = await compareScreenshotsPerceptually({
              referenceImagePath: refAbs,
              actualScreenshotPath: tempActualScreenshotPath,
              diffHeatmapOutputPath: shouldEmitDiffHeatmap
                ? tempDiffHeatmapPath
                : undefined,
              mode: pixelMode,
              textMaskBoxesPt,
              mediaRegionBoxesPt,
              minMediaRegionSsim: options.minMediaRegionSsim,
              maxMediaRegionColorDelta: options.maxMediaRegionColorDelta,
              referenceCropPt: options.referenceCropPt,
              actualCropPt: options.actualCropPt,
              viewportPt,
              dpr,
              minSsim: options.minSsim,
              maxPixelDiffRatio: options.maxPixelDiffRatio,
              scenario: 'BASELINE',
            });
            pixelSummary = pixelRes.summary;
            pixelViolations = pixelRes.violations;
          }

          const evalSnapshot: RoundExtraAuditSnapshot = {
            evalId,
            intentPassed,
            intentViolations,
            hygieneSummary,
            hygieneViolations,
            motionSummary,
            motionViolations,
            aestheticSummary,
            aestheticViolations,
            pixelSummary,
            pixelViolations,
            tempActualScreenshotPath,
            tempDiffHeatmapPath,
            tempScenarioShots: [],
          };

          // Gate L2: 5-State Chaos Geometry Audit
          const geometryViolations: InvariantViolation[] = [];
          let baselinePaddings: PaddingSnapshot[] = [];
          const scenarioShotsDir = options.captureScenarioShotsDir
            ? resolve(options.captureScenarioShotsDir)
            : undefined;
          if (scenarioShotsDir) {
            mkdirSync(scenarioShotsDir, { recursive: true });
          }

          for (const scenario of scenarios) {
            await applyChaosScenarioToPage(page, scenario, viewportPt);
            const activeViewportPt =
              scenario === 'NARROW_320PT'
                ? { width: 320, height: viewportPt.height }
                : viewportPt;
            if (scenarioShotsDir) {
              const tempShotPath = join(
                scenarioShotsDir,
                `.eval-${evalId}-${scenario}.png`
              );
              tempPixelArtifactPaths.push(tempShotPath);
              await page.screenshot({ path: tempShotPath, fullPage: false });
              evalSnapshot.tempScenarioShots.push({
                scenario,
                viewportPt: activeViewportPt,
                tempPath: tempShotPath,
              });
            }
            const audit = await auditPageGeometry(
              page,
              scenario,
              baselinePaddings
            );
            if (scenario === 'BASELINE') {
              baselinePaddings = audit.paddingSnapshots;
              if (options.legacyBaselineDbPath) {
                const store = new GeometryBaselineStore(
                  options.legacyBaselineDbPath
                );
                try {
                  const routeId = options.legacyBaselineRouteId ?? targetUrl;
                  const prevBaseline = store.getBaseline(routeId);
                  if (prevBaseline) {
                    const currentNodes = await capturePageGeometryNodes(page);
                    geometryViolations.push(
                      ...diffAgainstGeometryBaseline(
                        prevBaseline,
                        currentNodes,
                        {
                          touchedNodeKeys: options.touchedNodeKeys,
                          scenario: 'BASELINE',
                        }
                      )
                    );
                  }
                } finally {
                  store.close();
                }
              }
            }
            geometryViolations.push(...audit.violations);
          }

          // Optional post-L2 interactive motion probes: run in a fresh isolated Page inside
          // the same BrowserContext so hash-route SPAs (#/...), file:// URLs, prior chaos DOM
          // mutations, and debounced NARROW_320PT resize listeners can never bleed across.
          if (
            options.motionInteractionProbes &&
            options.motionInteractionProbes.length > 0 &&
            context
          ) {
            const probePage = await context.newPage();
            try {
              await probePage.goto(url, { waitUntil: 'load' });
              if (options.waitForUrlIncludes) {
                await probePage.waitForFunction(
                  (expectedSubstr: string) => window.location.href.includes(expectedSubstr),
                  options.waitForUrlIncludes,
                  { timeout: 8000 }
                );
              }
              if (settleMs > 0) {
                await probePage.waitForTimeout(settleMs);
              }
              const probeRes = await runMotionInteractionProbes(
                probePage,
                options.motionInteractionProbes,
                'BASELINE',
                {
                  motionContract: options.motionContract,
                  viewportWidthPt: viewportPt.width,
                }
              );
              const mergedMotionViolations = [
                ...evalSnapshot.motionViolations,
                ...probeRes.violations,
              ];
              const prevSummary = evalSnapshot.motionSummary;
              const totalBlockers = mergedMotionViolations.filter(
                (v) => v.severity === 'blocker'
              ).length;
              const totalWarnings = mergedMotionViolations.length - totalBlockers;
              evalSnapshot.motionViolations = mergedMotionViolations;
              evalSnapshot.motionSummary = {
                filesScanned: (prevSummary?.filesScanned ?? 0) + probeRes.summary.filesScanned,
                craftScore: Math.max(0, 100 - totalBlockers * 20 - totalWarnings * 5),
                issueCount: mergedMotionViolations.length,
                blockerCount: totalBlockers,
                warningCount: totalWarnings,
                passed: totalBlockers === 0,
                rulesTriggered: [
                  ...new Set([
                    ...(prevSummary?.rulesTriggered ?? []),
                    ...probeRes.summary.rulesTriggered,
                  ]),
                ].sort(),
              };
            } finally {
              await probePage.close().catch(() => {});
            }
          }

          return {
            scenariosTested: scenarios,
            violations: geometryViolations,
            meta: evalSnapshot,
          };
        } finally {
          if (shouldFreezeMotionForStatic) {
            await page.emulateMedia({ reducedMotion: null }).catch(() => {});
          }
          hygieneMonitor?.dispose();
        }
      },
    });

    // Bind directly to ratchetResult.bestMeta so L1/L3 metrics & artifacts match
    // bestOutcome.violations 1:1 across VLM acceptances, rollbacks, and max-rounds-exit.
    const winningSnap: RoundExtraAuditSnapshot = ratchetResult.bestMeta ?? {
      evalId: 0,
      intentPassed: true,
      intentViolations: [],
      hygieneViolations: [],
      motionViolations: [],
      aestheticViolations: [],
      pixelViolations: [],
      tempScenarioShots: [],
    };

    if (options.captureScenarioShotsDir && winningSnap.tempScenarioShots.length > 0) {
      const scenarioShotsDir = resolve(options.captureScenarioShotsDir);
      mkdirSync(scenarioShotsDir, { recursive: true });
      const MAX_STUDIO_SHOT_BYTES = 480 * 1024;
      for (const shot of winningSnap.tempScenarioShots) {
        const canonicalPath = join(scenarioShotsDir, `${shot.scenario}.png`);
        if (existsSync(shot.tempPath)) {
          if (statSync(shot.tempPath).size > MAX_STUDIO_SHOT_BYTES) {
            await sharp(shot.tempPath)
              .resize({ width: 1280, withoutEnlargement: true })
              .png({ compressionLevel: 9, palette: true, quality: 85 })
              .toFile(canonicalPath);
          } else {
            copyFileSync(shot.tempPath, canonicalPath);
          }
          options.onScenarioCaptured?.({
            scenario: shot.scenario,
            viewportPt: shot.viewportPt,
            screenshotPath: canonicalPath,
          });
        }
      }
    }

    // Promote the winning round's per-eval PNGs to canonical paths (skip disk persistence in ephemeral fast mode)
    let finalPixelSummary = winningSnap.pixelSummary;
    let finalPixelViolations = winningSnap.pixelViolations;
    if (sharedPixelDiffDir && winningSnap.pixelSummary) {
      const persistOnDisk = Boolean(options.pixelDiffOutputDir) || shouldEmitDiffHeatmap;
      const canonicalActualPath = join(sharedPixelDiffDir, 'actual-baseline.png');
      const canonicalHeatmapPath = join(sharedPixelDiffDir, 'diff-heatmap.png');

      if (
        persistOnDisk &&
        winningSnap.tempActualScreenshotPath &&
        existsSync(winningSnap.tempActualScreenshotPath)
      ) {
        copyFileSync(winningSnap.tempActualScreenshotPath, canonicalActualPath);
      }
      if (
        persistOnDisk &&
        winningSnap.tempDiffHeatmapPath &&
        existsSync(winningSnap.tempDiffHeatmapPath)
      ) {
        copyFileSync(winningSnap.tempDiffHeatmapPath, canonicalHeatmapPath);
      }

      const prevHeatmapPath = winningSnap.pixelSummary.diffHeatmapPath;
      if (persistOnDisk) {
        finalPixelSummary = {
          ...winningSnap.pixelSummary,
          actualScreenshotPath: canonicalActualPath,
          ...(prevHeatmapPath ? { diffHeatmapPath: canonicalHeatmapPath } : {}),
        };
      } else {
        const {
          actualScreenshotPath: _omittedActual,
          diffHeatmapPath: _omittedHeatmap,
          ...ephemeralRest
        } = winningSnap.pixelSummary;
        finalPixelSummary = ephemeralRest;
      }

      if (persistOnDisk && prevHeatmapPath && prevHeatmapPath !== canonicalHeatmapPath) {
        finalPixelViolations = winningSnap.pixelViolations.map((v) => ({
          ...v,
          suggestedFixHint: v.suggestedFixHint.replaceAll(
            prevHeatmapPath,
            canonicalHeatmapPath
          ),
        }));
      }
    }
    const geometryPassed = ratchetResult.report.passed;
    const hygienePassed = winningSnap.hygieneSummary
      ? winningSnap.hygieneSummary.passed
      : true;
    const motionPassed = winningSnap.motionSummary
      ? winningSnap.motionSummary.passed
      : true;
    const aestheticPassed =
      !shouldEnforceAestheticGate || !winningSnap.aestheticSummary
        ? true
        : winningSnap.aestheticSummary.passed;
    const pixelPassed = finalPixelSummary ? finalPixelSummary.passed : true;
    const overallPassed =
      winningSnap.intentPassed &&
      geometryPassed &&
      hygienePassed &&
      motionPassed &&
      aestheticPassed &&
      pixelPassed;

    const productionGate = ProductionGateSummarySchema.parse({
      intentAlignmentPassed: winningSnap.intentPassed,
      geometryPassed,
      ...(winningSnap.hygieneSummary
        ? { runtimeHygiene: winningSnap.hygieneSummary }
        : {}),
      ...(winningSnap.motionSummary
        ? { motionCraft: winningSnap.motionSummary }
        : {}),
      ...(winningSnap.aestheticSummary
        ? { aestheticCraft: winningSnap.aestheticSummary }
        : {}),
      ...(finalPixelSummary ? { pixelPerceptual: finalPixelSummary } : {}),
      overallPassed,
    });

    const mergedViolations: InvariantViolation[] = [
      ...ratchetResult.report.violations,
      ...winningSnap.intentViolations,
      ...winningSnap.hygieneViolations,
      ...winningSnap.motionViolations,
      ...(shouldEnforceAestheticGate ? winningSnap.aestheticViolations : []),
      ...finalPixelViolations,
    ];

    return FastLoopReportSchema.parse({
      ...ratchetResult.report,
      passed: overallPassed,
      violations: mergedViolations,
      productionGate,
    });
  } finally {
    for (const tmpPath of tempPixelArtifactPaths) {
      if (existsSync(tmpPath)) {
        rmSync(tmpPath, { force: true });
      }
    }
    if (createdEphemeralPixelDir && !shouldEmitDiffHeatmap && sharedPixelDiffDir) {
      rmSync(sharedPixelDiffDir, { recursive: true, force: true });
    }
    if (context) {
      try {
        await context.close();
      } catch {
        // Ignore teardown errors
      }
    }
    if (ownsBrowser && browser) {
      try {
        await browser.close();
      } catch {
        // Ignore teardown errors
      }
    }
  }
}
