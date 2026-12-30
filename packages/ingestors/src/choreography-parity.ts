import sharp from 'sharp';
import {
  ChoreographyParityReportSchema,
  type AmbientDensityParitySummary,
  type ChoreographyContinuityTelemetry,
  type ChoreographyParityFilmstripFrame,
  type ChoreographyParityReport,
  type GpuParitySummary,
  type InteractionStateKind,
  type InteractiveParitySummary,
  type MicroCraftParitySummary,
} from '@sturdyui/protocol';
import { launchIngestorChromium } from './lanhu/index';
import { extractMoodboardVisualSeed, isWebpageMoodboardUrl } from './moodboard';

export interface CompareChoreographyParityOptions {
  /** Viewport preset ('web' = 1440x900, 'mobile' = 375x812) */
  device?: 'web' | 'mobile';
  /** Explicit viewport override */
  viewport?: { width: number; height: number };
  /** Navigation timeout in ms (default: 25000) */
  timeoutMs?: number;
  /** Number of scroll telemetry frames to sample across target document (default: 96) */
  telemetryFrames?: number;
  /** Whether to capture synchronized reference-vs-target keyframe filmstrip (default: true) */
  includeFilmstrip?: boolean;
  /** Normalized scroll percentages [0..100] to capture in filmstrip */
  filmstripStopsPct?: readonly number[];
}

const DEFAULT_FILMSTRIP_STOPS = [0, 18, 36, 54, 72, 90, 100] as const;

async function captureFilmstripSet(
  url: string,
  viewport: { width: number; height: number },
  stopsPct: readonly number[],
  timeoutMs: number
): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  const browser = await launchIngestorChromium();
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
      await page
        .waitForLoadState('networkidle', { timeout: Math.min(3_000, timeoutMs) })
        .catch(() => undefined);

      const maxScroll = await page.evaluate(() =>
        Math.max(
          0,
          Math.max(
            document.documentElement.scrollHeight,
            document.body?.scrollHeight ?? 0
          ) - window.innerHeight
        )
      );

      for (const pct of stopsPct) {
        const y = Math.round((pct / 100) * maxScroll);
        await page.evaluate(async (scrollY) => {
          window.scrollTo(0, scrollY);
          for (let f = 0; f < 6; f++) {
            await new Promise<void>((r) => requestAnimationFrame(() => r()));
          }
        }, y);
        const png = await page.screenshot({ type: 'png', fullPage: false });
        const compact = await sharp(png)
          .resize({ width: 480, withoutEnlargement: true })
          .jpeg({ quality: 76 })
          .toBuffer();
        out.set(pct, `data:image/jpeg;base64,${compact.toString('base64')}`);
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
  return out;
}

async function measureScrollContinuityTelemetry(
  url: string,
  viewport: { width: number; height: number },
  frames: number,
  timeoutMs: number
): Promise<ChoreographyContinuityTelemetry> {
  const browser = await launchIngestorChromium();
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
      await page
        .waitForLoadState('networkidle', { timeout: Math.min(3_000, timeoutMs) })
        .catch(() => undefined);

      const safeStepCount = Number.isFinite(frames)
        ? Math.max(24, Math.min(240, Math.round(frames)))
        : 96;

      return await page.evaluate(async (stepCount) => {
        let cls = 0;
        let lsObserver: PerformanceObserver | undefined;
        try {
          lsObserver = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const ls = entry as PerformanceEntry & {
                hadRecentInput?: boolean;
                value?: number;
              };
              if (!ls.hadRecentInput && typeof ls.value === 'number') {
                cls += ls.value;
              }
            }
          });
          lsObserver.observe({ type: 'layout-shift', buffered: true });
        } catch {
          // PerformanceObserver layout-shift unsupported
        }

        // Track sticky section layers to detect abrupt opacity 0 -> 1 pop cuts across consecutive frames
        const watchedLayers = Array.from(
          document.querySelectorAll(
            '[class*="layer"], [class*="pane"], [class*="card"], [class*="panel"], [class*="chapter"], [class*="stage"]'
          )
        ).slice(0, 40);
        let prevOpacities = watchedLayers.map((el) =>
          parseFloat(window.getComputedStyle(el).opacity || '1')
        );

        const maxY = Math.max(
          0,
          Math.max(
            document.documentElement.scrollHeight,
            document.body?.scrollHeight ?? 0
          ) - window.innerHeight
        );
        const frameDeltas: number[] = [];
        let hardJumpCount = 0;
        let prevTime = performance.now();

        for (let i = 0; i <= stepCount; i++) {
          const y = maxY > 0 ? (i / stepCount) * maxY : 0;
          window.scrollTo(0, y);
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
          const now = performance.now();
          if (i > 0) {
            frameDeltas.push(now - prevTime);
            const curOpacities = watchedLayers.map((el) =>
              parseFloat(window.getComputedStyle(el).opacity || '1')
            );
            let frameJump = false;
            for (let k = 0; k < curOpacities.length; k++) {
              if (Math.abs((curOpacities[k] ?? 1) - (prevOpacities[k] ?? 1)) >= 0.85) {
                frameJump = true;
                break;
              }
            }
            if (frameJump) hardJumpCount += 1;
            prevOpacities = curOpacities;
          }
          prevTime = now;
        }

        const sorted = [...frameDeltas].sort((a, b) => a - b);
        const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 16.7;
        const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 16.7;
        const maxMs = sorted[sorted.length - 1] ?? 16.7;
        const over20 = frameDeltas.filter((d) => d > 20).length;
        const over33 = frameDeltas.filter((d) => d > 33).length;
        const clsRounded = Math.round(cls * 10000) / 10000;

        // Compute deterministic 0..100 continuity score
        let score = 100;
        score -= Math.min(35, over33 * 6);
        score -= Math.min(20, Math.max(0, over20 - 3) * 1.5);
        score -= Math.min(25, hardJumpCount * 8);
        if (clsRounded > 0.05) score -= Math.min(20, (clsRounded - 0.05) * 200);
        score = Math.max(0, Math.min(100, Math.round(score)));

        lsObserver?.disconnect();
        window.scrollTo(0, 0);
        return {
          totalScrollPx: Math.round(maxY),
          framesSampled: Math.max(1, frameDeltas.length),
          p50FrameMs: Math.round(p50 * 10) / 10,
          p95FrameMs: Math.round(p95 * 10) / 10,
          maxFrameMs: Math.round(maxMs * 10) / 10,
          framesOver20ms: over20,
          framesOver33ms: over33,
          cls: clsRounded,
          hardJumpCount,
          continuityScore: score,
        };
      }, safeStepCount);
    } finally {
      await context.close().catch(() => undefined);
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
}

/**
 * Objectively compares two live webpages (reference vs target implementation) across:
 * 1. Rendering & 3D/Motion primitive coverage
 * 2. CSS modern feature parity (@property, light-dark(), superellipse, variable font axes)
 * 3. Sticky choreography pattern coverage
 * 4. Multi-frame continuous scroll telemetry (p50/p95 frame time, dropped frames, CLS, hard-cut jump detector)
 * 5. Synchronized normalized scroll keyframe filmstrip for visual signoff
 */
export async function compareChoreographyParity(
  referenceUrl: string,
  targetUrl: string,
  options?: CompareChoreographyParityOptions
): Promise<ChoreographyParityReport> {
  if (!isWebpageMoodboardUrl(referenceUrl)) {
    throw new Error(`Invalid referenceUrl="${referenceUrl}": expected http(s):// or file:// HTML URL.`);
  }
  if (!isWebpageMoodboardUrl(targetUrl)) {
    throw new Error(`Invalid targetUrl="${targetUrl}": expected http(s):// or file:// HTML URL.`);
  }

  const viewport =
    options?.viewport ??
    (options?.device === 'mobile'
      ? { width: 375, height: 812 }
      : { width: 1440, height: 900 });
  const timeoutMs = options?.timeoutMs ?? 25_000;
  const includeFilmstrip = options?.includeFilmstrip ?? true;
  const stops = options?.filmstripStopsPct ?? DEFAULT_FILMSTRIP_STOPS;

  const [refSeed, targetSeed] = await Promise.all([
    extractMoodboardVisualSeed(referenceUrl, {
      viewport,
      timeoutMs,
      extractChoreography: true,
    }),
    extractMoodboardVisualSeed(targetUrl, {
      viewport,
      timeoutMs,
      extractChoreography: true,
    }),
  ]);

  const refChoreo = refSeed.webpageLayoutDna?.choreographyDna;
  const targetChoreo = targetSeed.webpageLayoutDna?.choreographyDna;

  const refPrims = new Set(refChoreo?.resourceFingerprint.renderingPrimitives ?? []);
  const targetPrims = new Set(targetChoreo?.resourceFingerprint.renderingPrimitives ?? []);

  const coveredPrims = [...refPrims].filter((p) => targetPrims.has(p));
  const missingPrims = [...refPrims].filter((p) => !targetPrims.has(p));
  const extraPrims = [...targetPrims].filter((p) => !refPrims.has(p));
  const primitiveCoveragePct =
    refPrims.size === 0 ? 100 : Math.round((coveredPrims.length / refPrims.size) * 100);

  const refFp = refChoreo?.resourceFingerprint;
  const targetFp = targetChoreo?.resourceFingerprint;
  const lightDarkMatched = !refFp?.usesLightDark || Boolean(targetFp?.usesLightDark);
  const superellipseMatched =
    !refFp?.usesCornerShapeSuperellipse || Boolean(targetFp?.usesCornerShapeSuperellipse);

  const refAxes = new Set(refFp?.variableFontAxes ?? []);
  const targetAxes = new Set(targetFp?.variableFontAxes ?? []);
  const variableFontAxesCovered = [...refAxes].filter((a) => targetAxes.has(a));
  const variableFontAxesMissing = [...refAxes].filter((a) => !targetAxes.has(a));

  const refPatterns = new Set<string>();
  for (const tr of refChoreo?.stickyTracks ?? []) {
    for (const pat of tr.detectedPatterns) refPatterns.add(pat);
  }
  const targetPatterns = new Set<string>();
  for (const tr of targetChoreo?.stickyTracks ?? []) {
    for (const pat of tr.detectedPatterns) targetPatterns.add(pat);
  }
  const coveredPatterns = [...refPatterns].filter((p) => targetPatterns.has(p));
  const missingPatterns = [...refPatterns].filter((p) => !targetPatterns.has(p));
  const patternCoveragePct =
    refPatterns.size === 0 ? 100 : Math.round((coveredPatterns.length / refPatterns.size) * 100);

  // Interactive non-scroll state-machine parity (tabs, themes, disclosures, overlays, toggles)
  const refStates = refChoreo?.interactiveStates ?? [];
  const targetStates = targetChoreo?.interactiveStates ?? [];
  const refKinds = [...new Set(refStates.map((s) => s.kind))] as InteractionStateKind[];
  const targetKinds = [...new Set(targetStates.map((s) => s.kind))] as InteractionStateKind[];
  const targetKindSet = new Set(targetKinds);
  const coveredKinds = refKinds.filter((k) => targetKindSet.has(k));
  const missingKinds = refKinds.filter((k) => !targetKindSet.has(k));
  const interactiveCoveragePct =
    refKinds.length === 0 ? 100 : Math.round((coveredKinds.length / refKinds.length) * 100);
  const interactiveParity: InteractiveParitySummary = {
    referenceStateCount: refStates.length,
    targetStateCount: targetStates.length,
    referenceKinds: refKinds,
    targetKinds,
    coveredKinds,
    missingKinds,
    coveragePct: interactiveCoveragePct,
  };

  // Runtime GPU / WebGL / WebGPU & external 3D asset parity
  const refGpu = refFp?.runtimeGpuCapture;
  const targetGpu = targetFp?.runtimeGpuCapture;
  const refShaderCount = refGpu?.shaderCount ?? 0;
  const targetShaderCount = targetGpu?.shaderCount ?? 0;
  const ref3dAssets = refGpu?.external3dAssets ?? [];
  const target3dAssets = targetGpu?.external3dAssets ?? [];
  const refRequiresShaders = refShaderCount > 0;
  const refRequires3dAssets = ref3dAssets.length > 0;
  const gpuMatched =
    (!refRequiresShaders || targetShaderCount > 0) &&
    (!refRequires3dAssets || target3dAssets.length > 0);
  const gpuParity: GpuParitySummary | undefined =
    refGpu || targetGpu
      ? {
          referenceContextKinds: refGpu?.contextKinds ?? [],
          targetContextKinds: targetGpu?.contextKinds ?? [],
          referenceShaderCount: refShaderCount,
          targetShaderCount,
          referenceExternal3dAssets: ref3dAssets,
          targetExternal3dAssets: target3dAssets,
          referenceUniformCount: refGpu?.uniformNames.length ?? 0,
          targetUniformCount: targetGpu?.uniformNames.length ?? 0,
          gpuMatched,
        }
      : undefined;

  // Fine-grained Micro-Craft parity (typography fullness, superellipse curvature, motion delicacy)
  const refMc = refFp?.microCraftDna;
  const targetMc = targetFp?.microCraftDna;
  let microCraftParity: MicroCraftParitySummary | undefined;
  if (refMc) {
    const refNeedsPlumpH1 = (refMc.headingFontWeight ?? 0) >= 600;
    const refNeedsVarFont = refMc.variableFontRules.length > 0;
    const fontFullnessMatched =
      (!refNeedsPlumpH1 || (targetMc?.headingFontWeight ?? 0) >= 600) &&
      (!refNeedsVarFont || (targetMc?.variableFontRules.length ?? 0) > 0);

    const refNeedsGlobalSe = Boolean(refMc.globalCornerShape);
    const refNeedsAnySe = refMc.superellipseValues.length > 0;
    const superellipseCurvatureMatched =
      (!refNeedsGlobalSe || Boolean(targetMc?.globalCornerShape)) &&
      (!refNeedsAnySe || (targetMc?.superellipseValues.length ?? 0) > 0);

    const refDelicacySignals =
      (refMc.dampingTimeConstantsMs.length > 0 ? 1 : 0) +
      (refMc.usesShapeMorphTransition ? 1 : 0) +
      (refMc.usesGaussianProximity ? 1 : 0);
    const targetDelicacyMatchedCount =
      (refMc.dampingTimeConstantsMs.length > 0 && (targetMc?.dampingTimeConstantsMs.length ?? 0) > 0
        ? 1
        : 0) +
      (refMc.usesShapeMorphTransition && targetMc?.usesShapeMorphTransition ? 1 : 0) +
      (refMc.usesGaussianProximity && targetMc?.usesGaussianProximity ? 1 : 0);
    const motionDelicacyMatched =
      refDelicacySignals === 0 || targetDelicacyMatchedCount >= refDelicacySignals;

    const mcChecksPassed =
      (fontFullnessMatched ? 1 : 0) +
      (superellipseCurvatureMatched ? 1 : 0) +
      (motionDelicacyMatched ? 1 : 0);
    microCraftParity = {
      fontFullnessMatched,
      superellipseCurvatureMatched,
      motionDelicacyMatched,
      referenceSuperellipses: refMc.superellipseValues,
      targetSuperellipses: targetMc?.superellipseValues ?? [],
      referenceDampingMs: refMc.dampingTimeConstantsMs,
      targetDampingMs: targetMc?.dampingTimeConstantsMs ?? [],
      coveragePct: Math.round((mcChecksPassed / 3) * 100),
    };
  }

  // Background & Ambient Choreography Density parity (animated scroll SVG paths,
  // organic clip-path wavefronts, cross-chapter accent shifts & active mutating layer density)
  const refAmbient = refChoreo?.ambientMotionDensity;
  const targetAmbient = targetChoreo?.ambientMotionDensity;
  let ambientDensityParity: AmbientDensityParitySummary | undefined;
  if (
    refAmbient &&
    (refAmbient.densityScore >= 20 ||
      refAmbient.animatedSvgPathCount >= 2 ||
      refAmbient.organicClipPathTransitions >= 1 ||
      refAmbient.crossChapterAccentShifts >= 1)
  ) {
    const refSvg = refAmbient.animatedSvgPathCount;
    const targetSvg = targetAmbient?.animatedSvgPathCount ?? 0;
    // Require >= 2 animated SVG paths on reference before penalizing or flagging SVG path parity
    const svgTargetMin = refSvg >= 3 ? Math.max(2, Math.ceil(refSvg * 0.6)) : refSvg;
    const svgPathRatioPct =
      refSvg < 2 ? 100 : Math.min(100, Math.round((targetSvg / Math.max(1, svgTargetMin)) * 100));

    const refMut = refAmbient.scrollMutatingElementCount;
    const targetMut = targetAmbient?.scrollMutatingElementCount ?? 0;
    const mutTargetMin = refMut >= 4 ? Math.max(2, Math.ceil(refMut * 0.55)) : refMut;
    const mutRatioPct =
      refMut === 0 ? 100 : Math.min(100, Math.round((targetMut / Math.max(1, mutTargetMin)) * 100));

    const refOrg = refAmbient.organicClipPathTransitions;
    const targetOrg = targetAmbient?.organicClipPathTransitions ?? 0;
    const organicClipMatched = refOrg === 0 || targetOrg >= 1;

    const refAcc = refAmbient.crossChapterAccentShifts;
    const targetAcc = targetAmbient?.crossChapterAccentShifts ?? 0;
    const accentFlowMatched = refAcc === 0 || targetAcc >= 1;

    const coveragePct = Math.round(
      svgPathRatioPct * 0.35 +
        (accentFlowMatched ? 100 : 0) * 0.25 +
        (organicClipMatched ? 100 : 0) * 0.2 +
        mutRatioPct * 0.2
    );

    ambientDensityParity = {
      referenceAnimatedSvgPaths: refSvg,
      targetAnimatedSvgPaths: targetSvg,
      referenceScrollMutatingElements: refMut,
      targetScrollMutatingElements: targetMut,
      referenceOrganicClipPaths: refOrg,
      targetOrganicClipPaths: targetOrg,
      referenceAccentShifts: refAcc,
      targetAccentShifts: targetAcc,
      referenceDensityScore: refAmbient.densityScore,
      targetDensityScore: targetAmbient?.densityScore ?? 0,
      svgPathRatioPct,
      accentFlowMatched,
      organicClipMatched,
      coveragePct,
    };
  }

  const continuityTelemetry = await measureScrollContinuityTelemetry(
    targetUrl,
    viewport,
    options?.telemetryFrames ?? 96,
    timeoutMs
  );

  const filmstripFrames: ChoreographyParityFilmstripFrame[] = [];
  if (includeFilmstrip) {
    const [refShots, targetShots] = await Promise.all([
      captureFilmstripSet(referenceUrl, viewport, stops, timeoutMs),
      captureFilmstripSet(targetUrl, viewport, stops, timeoutMs),
    ]);
    for (const pct of stops) {
      const rUrl = refShots.get(pct);
      const tUrl = targetShots.get(pct);
      if (rUrl && tUrl) {
        filmstripFrames.push({
          progressPct: pct,
          label: pct === 0 ? 'Hero (0%)' : pct === 100 ? 'Footer (100%)' : `Scroll ${pct}%`,
          refDataUrl: rUrl,
          targetDataUrl: tUrl,
        });
      }
    }
  }

  const missingRegisteredProps =
    (refFp?.cssRegisteredProperties.length ?? 0) > 0 &&
    (targetFp?.cssRegisteredProperties.length ?? 0) === 0;
  let cssScore = 100;
  if (!lightDarkMatched) cssScore -= 30;
  if (!superellipseMatched) cssScore -= 25;
  if (variableFontAxesMissing.length > 0) {
    cssScore -= Math.min(30, variableFontAxesMissing.length * 15);
  }
  if (missingRegisteredProps) {
    cssScore -= 15;
  }
  cssScore = Math.max(0, cssScore);

  const choreographyExtractionFailed = !refChoreo || !targetChoreo;
  const baseCoverageScore =
    refKinds.length > 0
      ? Math.round(
          primitiveCoveragePct * 0.40 +
            patternCoveragePct * 0.20 +
            interactiveCoveragePct * 0.15 +
            cssScore * 0.10 +
            continuityTelemetry.continuityScore * 0.15
        )
      : Math.round(
          primitiveCoveragePct * 0.45 +
            patternCoveragePct * 0.25 +
            cssScore * 0.15 +
            continuityTelemetry.continuityScore * 0.15
        );
  const gpuPenalty =
    (refRequiresShaders && targetShaderCount === 0 ? 25 : 0) +
    (refRequires3dAssets && target3dAssets.length === 0 ? 15 : 0);
  const microCraftPenalty = microCraftParity
    ? Math.round(((100 - microCraftParity.coveragePct) / 100) * 12)
    : 0;
  const ambientDensityPenalty = ambientDensityParity
    ? Math.round(((100 - ambientDensityParity.coveragePct) / 100) * 18)
    : 0;
  const rawCoverageScore = Math.max(
    0,
    baseCoverageScore - gpuPenalty - microCraftPenalty - ambientDensityPenalty
  );
  const overallCoverageScore = choreographyExtractionFailed
    ? Math.min(rawCoverageScore, 40)
    : rawCoverageScore;

  const gaps: string[] = [];
  if (!refChoreo) {
    gaps.push('Failed to extract scroll choreography DNA from reference webpage');
  }
  if (!targetChoreo) {
    gaps.push('Failed to extract scroll choreography DNA from target webpage');
  }
  if (missingPrims.length > 0) {
    gaps.push(`Missing rendering primitives: ${missingPrims.join(', ')}`);
  }
  if (missingPatterns.length > 0) {
    gaps.push(`Missing sticky choreography patterns: ${missingPatterns.join(', ')}`);
  }
  if (missingKinds.length > 0) {
    gaps.push(`Missing interactive state transitions: ${missingKinds.join(', ')}`);
  }
  if (refRequiresShaders && targetShaderCount === 0) {
    gaps.push(
      `Missing runtime GPU shaders (reference compiles ${refShaderCount} WebGL/WebGPU shader(s))`
    );
  }
  if (refRequires3dAssets && target3dAssets.length === 0) {
    gaps.push(
      `Missing external 3D/runtime assets (reference loads ${ref3dAssets.slice(0, 4).join(', ')})`
    );
  }
  if (microCraftParity && !microCraftParity.fontFullnessMatched) {
    gaps.push(
      `Micro-craft typography fullness gap (ref H1 weight ${refMc?.headingFontWeight ?? 'n/a'}, variable font rules: ${refMc?.variableFontRules.length ?? 0})`
    );
  }
  if (microCraftParity && !microCraftParity.superellipseCurvatureMatched) {
    gaps.push(
      `Micro-craft superellipse curvature gap (ref global corner-shape: ${refMc?.globalCornerShape ?? 'local'}, curves: ${refMc?.superellipseValues.slice(0, 3).join(', ') || 'none'})`
    );
  }
  if (microCraftParity && !microCraftParity.motionDelicacyMatched) {
    const missingDelicacy: string[] = [];
    if (
      (refMc?.dampingTimeConstantsMs.length ?? 0) > 0 &&
      (targetMc?.dampingTimeConstantsMs.length ?? 0) === 0
    ) {
      missingDelicacy.push(`inertial damping (${refMc?.dampingTimeConstantsMs.join('/')}ms)`);
    }
    if (refMc?.usesShapeMorphTransition && !targetMc?.usesShapeMorphTransition) {
      missingDelicacy.push('border-radius spring shape-morph');
    }
    if (refMc?.usesGaussianProximity && !targetMc?.usesGaussianProximity) {
      missingDelicacy.push('Gaussian proximity falloff');
    }
    if (missingDelicacy.length > 0) {
      gaps.push(`Micro-craft motion delicacy gap: missing ${missingDelicacy.join(', ')}`);
    }
  }
  if (ambientDensityParity) {
    if (
      ambientDensityParity.referenceAnimatedSvgPaths >= 2 &&
      ambientDensityParity.svgPathRatioPct < 75
    ) {
      gaps.push(
        `Ambient choreography gap: animated scroll SVG paths (${ambientDensityParity.targetAnimatedSvgPaths} vs ref ${ambientDensityParity.referenceAnimatedSvgPaths})`
      );
    }
    if (!ambientDensityParity.accentFlowMatched) {
      gaps.push(
        `Ambient choreography gap: missing cross-chapter scroll accent flow (ref shifts ${ambientDensityParity.referenceAccentShifts}x during scroll)`
      );
    }
    if (!ambientDensityParity.organicClipMatched) {
      gaps.push(
        `Ambient choreography gap: missing organic clip-path: path(...) scroll wavefronts (ref has ${ambientDensityParity.referenceOrganicClipPaths})`
      );
    }
    if (
      ambientDensityParity.referenceDensityScore >= 20 &&
      ambientDensityParity.targetDensityScore < Math.round(ambientDensityParity.referenceDensityScore * 0.65)
    ) {
      gaps.push(
        `Ambient choreography gap: background motion density (${ambientDensityParity.targetDensityScore}/100 vs ref ${ambientDensityParity.referenceDensityScore}/100)`
      );
    }
  }
  if (!lightDarkMatched) gaps.push('Missing CSS light-dark() adaptive color scheme');
  if (!superellipseMatched) gaps.push('Missing corner-shape: superellipse() support');
  if (variableFontAxesMissing.length > 0) {
    gaps.push(`Missing variable font axes: ${variableFontAxesMissing.join(', ')}`);
  }
  if (missingRegisteredProps) {
    gaps.push(
      `Missing CSS @property registrations (reference registers ${refFp?.cssRegisteredProperties.length ?? 0} Houdini tokens)`
    );
  }
  if (continuityTelemetry.hardJumpCount > 2) {
    gaps.push(
      `Detected ${continuityTelemetry.hardJumpCount} abrupt opacity/visibility step jumps during scroll`
    );
  }
  if (continuityTelemetry.framesOver33ms > 3) {
    gaps.push(
      `${continuityTelemetry.framesOver33ms} scroll frames exceeded 33ms (<30fps stutter)`
    );
  }
  if (continuityTelemetry.cls > 0.05) {
    gaps.push(`Scroll CLS ${continuityTelemetry.cls} exceeds Gate L1 threshold (<= 0.05)`);
  }

  const status: ChoreographyParityReport['status'] = choreographyExtractionFailed
    ? 'FAIL'
    : overallCoverageScore >= 85 && gaps.length === 0
      ? 'PASS'
      : overallCoverageScore >= 65
        ? 'PASS_WITH_GAPS'
        : 'FAIL';

  return ChoreographyParityReportSchema.parse({
    referenceUrl,
    targetUrl,
    viewportPt: viewport,
    primitiveCoverage: {
      covered: coveredPrims,
      missing: missingPrims,
      extra: extraPrims,
      coveragePct: primitiveCoveragePct,
    },
    cssFeatureCoverage: {
      lightDarkMatched,
      superellipseMatched,
      referenceRegisteredProps: refFp?.cssRegisteredProperties.length ?? 0,
      targetRegisteredProps: targetFp?.cssRegisteredProperties.length ?? 0,
      variableFontAxesCovered,
      variableFontAxesMissing,
    },
    trackParity: {
      referenceTrackCount: refChoreo?.stickyTracks.length ?? 0,
      targetTrackCount: targetChoreo?.stickyTracks.length ?? 0,
      referencePatterns: [...refPatterns],
      targetPatterns: [...targetPatterns],
      coveredPatterns,
      missingPatterns,
      patternCoveragePct,
    },
    ...(refStates.length > 0 || targetStates.length > 0 ? { interactiveParity } : {}),
    ...(gpuParity ? { gpuParity } : {}),
    ...(microCraftParity ? { microCraftParity } : {}),
    ...(ambientDensityParity ? { ambientDensityParity } : {}),
    continuityTelemetry,
    filmstripFrames,
    overallCoverageScore,
    status,
    gaps,
  });
}
