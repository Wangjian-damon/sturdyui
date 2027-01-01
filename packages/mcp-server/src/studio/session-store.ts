import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  parseDesignMarkdown,
  parseMotionMarkdown,
} from '@sturdyui/project-profiler';
import {
  StudioContractsPayloadSchema,
  StudioHistoryPointSchema,
  StudioSessionSchema,
  type ChaosScenario,
  type RatchetIterationRecord,
  type StudioContractsPayload,
  type StudioHistoryPoint,
  type StudioSceneSnapshot,
  type StudioSession,
} from '@sturdyui/protocol';
import type { CheckSummary } from '../check';

export const STUDIO_UI_RESOURCE_URI = 'ui://sturdyui/studio.html';
export const STUDIO_UI_MIME_TYPE = 'text/html;profile=mcp-app';

const MAX_RAW_SHOT_BYTES = 700 * 1024; // ~933 KB base64 -> strictly under SEP-1865 1 MiB CallToolResult cap
const MAX_STORED_SHOT_SESSIONS = 10;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const ALL_SCENARIOS: readonly ChaosScenario[] = [
  'BASELINE',
  'EMPTY_STATE',
  'SHORT_2CHAR',
  'LONG_3X_STRESS',
  'NARROW_320PT',
];

export interface StudioSceneCaptureInput {
  sceneId: string;
  scenarioSnapshots: Array<{
    scenario: ChaosScenario;
    viewportPt: { width: number; height: number };
    screenshotPath: string;
  }>;
  ratchetHistory: RatchetIterationRecord[];
}

export function getStudioDir(workspaceRoot: string): string {
  return join(resolve(workspaceRoot), '.sturdyui', 'studio');
}

export function getStudioShotsRoot(workspaceRoot: string): string {
  return join(getStudioDir(workspaceRoot), 'shots');
}

/**
 * Resolves a path strictly confined within `rootDir`, blocking null bytes,
 * `..` traversal, sibling-prefix bypasses, AND symlink escapes via `realpathSync`.
 */
export function resolveSafeSubpath(
  rootDir: string,
  relOrAbs: string,
  options?: { requireExistingFile?: boolean }
): string | undefined {
  if (!relOrAbs || relOrAbs.includes('\0') || rootDir.includes('\0')) {
    return undefined;
  }
  const rootAbs = resolve(rootDir);
  const candidate = resolve(rootAbs, relOrAbs);
  if (candidate !== rootAbs && !candidate.startsWith(`${rootAbs}${sep}`)) {
    return undefined;
  }

  if (options?.requireExistingFile) {
    if (!existsSync(rootAbs) || !existsSync(candidate)) {
      return undefined;
    }
    try {
      const realRoot = realpathSync(rootAbs);
      const realTarget = realpathSync(candidate);
      if (realTarget !== realRoot && !realTarget.startsWith(`${realRoot}${sep}`)) {
        return undefined;
      }
      if (!statSync(realTarget).isFile()) {
        return undefined;
      }
      return realTarget;
    } catch {
      return undefined;
    }
  }

  return candidate;
}

/**
 * Resolves a `data-sturdy-loc` pointer (e.g. `src/Card.tsx:42:4`) into a safe `file://` URI
 * strictly confined within `workspaceRoot` (symlink-safe, null-byte-safe).
 */
export function resolveWorkspaceSourceUri(
  workspaceRoot: string,
  sourceLoc?: string
): string | undefined {
  if (!sourceLoc || sourceLoc.includes('\0')) return undefined;
  const trimmed = sourceLoc.trim();
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return undefined;
  }
  const filePart = trimmed.replace(/:(\d+)(?::(\d+))?$/, '');
  const realTarget = resolveSafeSubpath(workspaceRoot, filePart, {
    requireExistingFile: true,
  });
  if (!realTarget) return undefined;
  return pathToFileURL(realTarget).href;
}

function findContractFile(
  workspaceRoot: string,
  fileName: 'DESIGN.md' | 'MOTION.md',
  explicitPath?: string
): string | undefined {
  const rootAbs = resolve(workspaceRoot);
  if (explicitPath) {
    const safeExplicit = resolveSafeSubpath(rootAbs, explicitPath, {
      requireExistingFile: true,
    });
    if (safeExplicit) return safeExplicit;
    return undefined;
  }
  return resolveSafeSubpath(rootAbs, fileName, { requireExistingFile: true });
}

export function loadWorkspaceContracts(
  workspaceRoot: string,
  opts?: { designMdPath?: string; motionMdPath?: string }
): StudioContractsPayload {
  const rootAbs = resolve(workspaceRoot);
  const designMdPath = findContractFile(rootAbs, 'DESIGN.md', opts?.designMdPath);
  const motionMdPath = findContractFile(rootAbs, 'MOTION.md', opts?.motionMdPath);

  let design: StudioContractsPayload['design'];
  if (designMdPath) {
    try {
      const parsed = parseDesignMarkdown(readFileSync(designMdPath, 'utf8'), designMdPath);
      design = {
        projectName: parsed.projectName,
        authorityRule: parsed.authorityRule,
        genre: parsed.genre,
        colorTokens: parsed.colorTokens.map((c) => ({
          name: c.tokenName || c.role,
          hex: SAFE_HEX_COLOR_RE.test(c.hex.trim()) ? c.hex.trim() : '#000000',
          usage: c.usage ?? c.role,
        })),
        typography: parsed.typographyScale.map((t) => ({
          role: t.role,
          sizePt: t.fontSizePt,
          weight: t.fontWeight,
          lineHeight: t.lineHeightRatio,
        })),
        spacingGridUnitPt: parsed.spacingGridUnitPt,
        radiiPt: parsed.cornerRadiusScalePt,
        layoutRules: parsed.layoutRules,
        doNotRules: parsed.doNotRules,
        ...(parsed.aestheticProfile
          ? { aestheticProfile: parsed.aestheticProfile }
          : {}),
      };
    } catch {
      design = undefined;
    }
  }

  let motion: StudioContractsPayload['motion'];
  if (motionMdPath) {
    try {
      const parsed = parseMotionMarkdown(readFileSync(motionMdPath, 'utf8'), motionMdPath);
      motion = {
        id: parsed.id,
        tempoMs: parsed.tempoMs,
        easing: parsed.easing,
        reducedMotion: parsed.reducedMotion,
        doNotAnimate: parsed.doNotAnimate,
      };
    } catch {
      motion = undefined;
    }
  }

  return StudioContractsPayloadSchema.parse({
    workspaceRoot: rootAbs,
    ...(designMdPath
      ? { designMdPath, designMdUri: pathToFileURL(designMdPath).href }
      : {}),
    ...(design ? { design } : {}),
    ...(motionMdPath
      ? { motionMdPath, motionMdUri: pathToFileURL(motionMdPath).href }
      : {}),
    ...(motion ? { motion } : {}),
  });
}

function loadStudioHistory(workspaceRoot: string): StudioHistoryPoint[] {
  const historyPath = join(getStudioDir(workspaceRoot), 'history.json');
  if (!existsSync(historyPath)) return [];
  try {
    const raw = JSON.parse(readFileSync(historyPath, 'utf8')) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => StudioHistoryPointSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function saveStudioHistory(
  workspaceRoot: string,
  history: StudioHistoryPoint[]
): void {
  const dir = getStudioDir(workspaceRoot);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'history.json'),
    JSON.stringify(history.slice(-40), null, 2),
    'utf8'
  );
}

function pruneOldStudioShotDirs(workspaceRoot: string, keepSessionId: string): void {
  const shotsRoot = getStudioShotsRoot(workspaceRoot);
  if (!existsSync(shotsRoot)) return;
  try {
    const entries = readdirSync(shotsRoot, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name.startsWith('run-'))
      .map((e) => {
        const full = join(shotsRoot, e.name);
        return { name: e.name, full, mtimeMs: statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    for (const entry of entries.slice(MAX_STORED_SHOT_SESSIONS)) {
      if (entry.name !== keepSessionId) {
        rmSync(entry.full, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal cleanup failure
  }
}

export function buildAndPersistStudioSession(params: {
  workspaceRoot: string;
  sessionId: string;
  summary: CheckSummary;
  studioScenes?: StudioSceneCaptureInput[];
  designMdPath?: string;
  motionMdPath?: string;
}): StudioSession {
  const rootAbs = resolve(params.workspaceRoot);
  const shotsRoot = getStudioShotsRoot(rootAbs);
  const realShotsRoot = existsSync(shotsRoot) ? realpathSync(shotsRoot) : shotsRoot;
  const captureByScene = new Map<string, StudioSceneCaptureInput>();
  for (const s of params.studioScenes ?? []) {
    captureByScene.set(s.sceneId, s);
  }

  const scenes: StudioSceneSnapshot[] = params.summary.scenes.map((scene) => {
    const captured = captureByScene.get(scene.id);
    const shotByScenario = new Map(
      (captured?.scenarioSnapshots ?? []).map((item) => [item.scenario, item])
    );

    const violations = scene.violations.map((v, idx) => {
      const resolvedFileUri = resolveWorkspaceSourceUri(rootAbs, v.sourceLoc);
      const validScenario = ALL_SCENARIOS.includes(v.scenario as ChaosScenario)
        ? (v.scenario as ChaosScenario)
        : 'BASELINE';
      return {
        id: `${scene.id}-v${idx + 1}`,
        severity: v.severity,
        ruleId: v.ruleId as StudioSceneSnapshot['violations'][number]['ruleId'],
        scenario: validScenario,
        ...(v.selector ? { selector: v.selector } : {}),
        ...(v.sourceLoc ? { sourceLoc: v.sourceLoc } : {}),
        ...(resolvedFileUri ? { resolvedFileUri } : {}),
        ...(v.boxPt ? { boxPt: v.boxPt } : {}),
        measuredValue: v.measuredValue,
        expectedConstraint: v.expectedConstraint,
        suggestedFixHint: v.suggestedFixHint,
      };
    });

    const baseVp = scene.viewportPt ?? params.summary.viewportPt;
    const scenarioSnapshots = ALL_SCENARIOS.map((sc) => {
      const scViolations = violations.filter((v) => v.scenario === sc);
      const scShot = shotByScenario.get(sc);
      const scViewport =
        scShot?.viewportPt ??
        (sc === 'NARROW_320PT' ? { width: 320, height: baseVp.height } : baseVp);
      let screenshotRelPath: string | undefined;
      if (scShot?.screenshotPath && existsSync(scShot.screenshotPath)) {
        try {
          const realShot = realpathSync(scShot.screenshotPath);
          if (realShot.startsWith(`${realShotsRoot}${sep}`)) {
            screenshotRelPath = relative(realShotsRoot, realShot)
              .split(sep)
              .join('/');
          }
        } catch {
          screenshotRelPath = undefined;
        }
      }
      return {
        scenario: sc,
        viewportPt: scViewport,
        hasScreenshot: Boolean(screenshotRelPath),
        ...(screenshotRelPath ? { screenshotRelPath } : {}),
        violationCount: scViolations.length,
        blockerCount: scViolations.filter((v) => v.severity === 'blocker').length,
        warningCount: scViolations.filter((v) => v.severity === 'warning').length,
      };
    });

    const ratchetHistory: RatchetIterationRecord[] =
      captured?.ratchetHistory && captured.ratchetHistory.length > 0
        ? captured.ratchetHistory
        : [
            {
              round: 1,
              geometryScore: scene.geometryScore,
              blockerCount: scene.blockers,
              warningCount: scene.warnings,
              vlmInvoked: false,
              actionTaken: scene.overallPassed ? 'converged-exit' : 'accepted',
            },
          ];

    return {
      id: scene.id,
      name: scene.name,
      routePath: scene.routePath,
      viewportPt: baseVp,
      geometryScore: scene.geometryScore,
      motionScore: scene.motionScore,
      ...(scene.aestheticScore !== undefined
        ? { aestheticScore: scene.aestheticScore }
        : {}),
      ...(scene.aestheticAudit ? { aestheticAudit: scene.aestheticAudit } : {}),
      blockers: scene.blockers,
      warnings: scene.warnings,
      clsScore: scene.clsScore,
      clippedImages: scene.clippedImages,
      overallPassed: scene.overallPassed,
      elapsedMs: scene.elapsedMs,
      scenarioSnapshots,
      violations,
      ratchetHistory,
    };
  });

  const avgGeometryScore =
    scenes.length > 0
      ? Math.round(
          scenes.reduce((sum, s) => sum + s.geometryScore, 0) / scenes.length
        )
      : 100;
  const totalBlockers = scenes.reduce((sum, s) => sum + s.blockers, 0);
  const totalWarnings = scenes.reduce((sum, s) => sum + s.warnings, 0);
  const avgMotionScore =
    scenes.length > 0
      ? Math.round(
          scenes.reduce((sum, s) => sum + s.motionScore, 0) / scenes.length
        )
      : 100;

  const prevHistory = loadStudioHistory(rootAbs);
  const prevScore = prevHistory.at(-1)?.avgGeometryScore;
  const actionTaken: StudioHistoryPoint['actionTaken'] =
    prevScore !== undefined && avgGeometryScore < prevScore
      ? 'rolled-back'
      : params.summary.overallPassed && avgGeometryScore >= 100
        ? 'converged-exit'
        : 'accepted';

  const historyPoint: StudioHistoryPoint = StudioHistoryPointSchema.parse({
    runId: params.sessionId,
    timestampIso: new Date().toISOString(),
    target: params.summary.target,
    overallPassed: params.summary.overallPassed,
    avgGeometryScore,
    totalBlockers,
    totalWarnings,
    motionScore: params.summary.staticMotionAudit?.craftScore ?? avgMotionScore,
    actionTaken,
  });

  const nextHistory = [...prevHistory, historyPoint].slice(-40);
  saveStudioHistory(rootAbs, nextHistory);
  pruneOldStudioShotDirs(rootAbs, params.sessionId);

  const designMdPath = findContractFile(rootAbs, 'DESIGN.md', params.designMdPath);
  const motionMdPath = findContractFile(rootAbs, 'MOTION.md', params.motionMdPath);

  const session = StudioSessionSchema.parse({
    schemaVersion: '1.0',
    sessionId: params.sessionId,
    createdAtIso: historyPoint.timestampIso,
    workspaceRoot: rootAbs,
    projectName: params.summary.projectName,
    target: params.summary.target,
    ...(params.summary.device ? { device: params.summary.device } : {}),
    overallPassed: params.summary.overallPassed,
    avgGeometryScore,
    totalBlockers,
    totalWarnings,
    ...(params.summary.staticMotionAudit
      ? { staticMotionScore: params.summary.staticMotionAudit.craftScore }
      : {}),
    ...(designMdPath
      ? { designMdPath, designMdUri: pathToFileURL(designMdPath).href }
      : {}),
    ...(motionMdPath
      ? { motionMdPath, motionMdUri: pathToFileURL(motionMdPath).href }
      : {}),
    ...(params.summary.signoffHtmlPath
      ? { signoffHtmlPath: params.summary.signoffHtmlPath }
      : {}),
    scenes,
    history: nextHistory,
  });

  const studioDir = getStudioDir(rootAbs);
  mkdirSync(studioDir, { recursive: true });
  writeFileSync(
    join(studioDir, 'session.json'),
    JSON.stringify(session, null, 2),
    'utf8'
  );

  return session;
}

export function loadLatestStudioSession(workspaceRoot: string): StudioSession {
  const rootAbs = resolve(workspaceRoot);
  const sessionPath = join(getStudioDir(rootAbs), 'session.json');
  const history = loadStudioHistory(rootAbs);
  const designMdPath = findContractFile(rootAbs, 'DESIGN.md');
  const motionMdPath = findContractFile(rootAbs, 'MOTION.md');

  if (existsSync(sessionPath)) {
    try {
      const parsed = StudioSessionSchema.safeParse(
        JSON.parse(readFileSync(sessionPath, 'utf8'))
      );
      if (parsed.success) {
        return StudioSessionSchema.parse({
          ...parsed.data,
          history: history.length > 0 ? history : parsed.data.history,
          ...(designMdPath
            ? { designMdPath, designMdUri: pathToFileURL(designMdPath).href }
            : {}),
          ...(motionMdPath
            ? { motionMdPath, motionMdUri: pathToFileURL(motionMdPath).href }
            : {}),
        });
      }
    } catch {
      // Fall through to empty default Studio state
    }
  }

  return StudioSessionSchema.parse({
    schemaVersion: '1.0',
    sessionId: 'empty',
    createdAtIso: new Date().toISOString(),
    workspaceRoot: rootAbs,
    projectName: basename(rootAbs) || 'Sturdy UI Workspace',
    target: '',
    overallPassed: true,
    avgGeometryScore: 100,
    totalBlockers: 0,
    totalWarnings: 0,
    ...(designMdPath
      ? { designMdPath, designMdUri: pathToFileURL(designMdPath).href }
      : {}),
    ...(motionMdPath
      ? { motionMdPath, motionMdUri: pathToFileURL(motionMdPath).href }
      : {}),
    scenes: [],
    history,
  });
}

export function readStudioScenarioShotDataUrl(
  workspaceRoot: string,
  screenshotRelPath: string
): { dataUrl: string; byteLength: number } | undefined {
  if (!screenshotRelPath || screenshotRelPath.includes('\0')) return undefined;
  const shotsRoot = getStudioShotsRoot(workspaceRoot);
  const realTarget = resolveSafeSubpath(shotsRoot, screenshotRelPath, {
    requireExistingFile: true,
  });
  if (!realTarget || extname(realTarget).toLowerCase() !== '.png') {
    return undefined;
  }
  const st = statSync(realTarget);
  if (st.size < PNG_MAGIC.length || st.size > MAX_RAW_SHOT_BYTES) {
    return undefined;
  }
  const buf = readFileSync(realTarget);
  if (!buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) {
    return undefined;
  }
  return {
    dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
    byteLength: buf.byteLength,
  };
}

export function loadStudioAppHtml(): string {
  const overridePath = process.env.STURDYUI_STUDIO_HTML?.trim();
  if (overridePath && existsSync(overridePath)) {
    return readFileSync(overridePath, 'utf8');
  }
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(currentDir, 'studio-app.html'),
    resolve(currentDir, '..', 'dist', 'studio-app.html'),
    resolve(currentDir, '..', '..', 'dist', 'studio-app.html'),
  ];
  for (const p of candidates) {
    if (existsSync(p) && statSync(p).isFile()) {
      return readFileSync(p, 'utf8');
    }
  }
  throw new Error(
    `Sturdy UI Studio HTML bundle not found (searched: ${candidates.join(', ')}). Run "pnpm --filter sturdyui build".`
  );
}
