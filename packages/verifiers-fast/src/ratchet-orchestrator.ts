import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { DatabaseSync as NodeDatabaseSync } from 'node:sqlite';
import {
  computeGeometryScore,
  FastLoopReportSchema,
  type ChaosScenario,
  type FastLoopReport,
  type InvariantViolation,
  type RatchetIterationRecord,
} from '@sturdyui/protocol';

const nodeRequire = createRequire(import.meta.url);
const { DatabaseSync } = nodeRequire('node:sqlite') as typeof import('node:sqlite');

export interface GeometryEvalOutcome<TMeta = unknown> {
  scenariosTested: ChaosScenario[];
  violations: InvariantViolation[];
  meta?: TMeta;
}

export interface RatchetOrchestratorOptions<TArtifact, TMeta = unknown> {
  initialArtifact: TArtifact;
  evaluateGeometry: (artifact: TArtifact) => Promise<GeometryEvalOutcome<TMeta>>;
  /** Optional structural fix producer invoked only when G < 95 or blocker > 0 */
  applyGeometryFix?: (
    artifact: TArtifact,
    violations: readonly InvariantViolation[],
    round: number
  ) => Promise<TArtifact | null>;
  /**
   * Optional VLM visual polish producer.
   * IRON LAW: Strictly blocked whenever blockerCount > 0 or geometryScore < 95.
   * Any polish patch that reduces geometryScore or adds a blocker is automatically rolled back.
   */
  applyVlmVisualPolish?: (
    artifact: TArtifact,
    round: number
  ) => Promise<TArtifact | null>;
  maxRounds?: number;
  vlmGateScore?: number;
  ratchetLogDbPath?: string;
}

export interface RatchetRunResult<TArtifact, TMeta = unknown> {
  report: FastLoopReport;
  bestArtifact: TArtifact;
  bestMeta?: TMeta;
  rolledBack: boolean;
}

function persistRatchetHistory(
  dbPath: string,
  records: readonly RatchetIterationRecord[]
): void {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(resolve(dbPath)), { recursive: true });
  }
  const db: NodeDatabaseSync = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ratchet_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        recorded_at_iso TEXT NOT NULL,
        round INTEGER NOT NULL,
        geometry_score REAL NOT NULL,
        blocker_count INTEGER NOT NULL,
        warning_count INTEGER NOT NULL,
        vlm_invoked INTEGER NOT NULL,
        action_taken TEXT NOT NULL,
        notes TEXT
      );
    `);
    const stmt = db.prepare(`
      INSERT INTO ratchet_logs
        (recorded_at_iso, round, geometry_score, blocker_count, warning_count, vlm_invoked, action_taken, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const r of records) {
      stmt.run(
        now,
        r.round,
        r.geometryScore,
        r.blockerCount,
        r.warningCount,
        r.vlmInvoked ? 1 : 0,
        r.actionTaken,
        r.notes ?? null
      );
    }
  } finally {
    db.close();
  }
}

export async function runRatchetConvergence<TArtifact, TMeta = unknown>(
  options: RatchetOrchestratorOptions<TArtifact, TMeta>
): Promise<RatchetRunResult<TArtifact, TMeta>> {
  const maxRounds = Math.max(1, options.maxRounds ?? 4);
  const vlmGateScore = options.vlmGateScore ?? 95;

  let currentArtifact = options.initialArtifact;
  let bestArtifact = options.initialArtifact;
  let bestScore = -1;
  let bestBlockerCount = Number.POSITIVE_INFINITY;
  let bestOutcome: GeometryEvalOutcome<TMeta> = {
    scenariosTested: [],
    violations: [],
  };

  const history: RatchetIterationRecord[] = [];
  let rolledBack = false;

  for (let round = 1; round <= maxRounds; round += 1) {
    const evalRes = await options.evaluateGeometry(currentArtifact);
    const blockerCount = evalRes.violations.filter(
      (v) => v.severity === 'blocker'
    ).length;
    const warningCount = evalRes.violations.filter(
      (v) => v.severity === 'warning'
    ).length;
    const score = computeGeometryScore(evalRes.violations);

    const isBetterOrFirst =
      bestScore < 0 ||
      blockerCount < bestBlockerCount ||
      (blockerCount === bestBlockerCount && score >= bestScore);

    if (isBetterOrFirst) {
      bestArtifact = currentArtifact;
      bestScore = score;
      bestBlockerCount = blockerCount;
      bestOutcome = evalRes;
    }

    const geometryHealthy = blockerCount === 0 && score >= vlmGateScore;

    // ------------------------------------------------------------------
    // IRON LAW 1: Forbid VLM calls whenever blockerCount > 0 or G < 95
    // ------------------------------------------------------------------
    if (!geometryHealthy) {
      if (!options.applyGeometryFix || round === maxRounds) {
        history.push({
          round,
          geometryScore: score,
          blockerCount,
          warningCount,
          vlmInvoked: false,
          actionTaken: 'max-rounds-exit',
          notes:
            'Geometry hard gate not met (G < 95 or blocker > 0); VLM polish blocked.',
        });
        break;
      }

      history.push({
        round,
        geometryScore: score,
        blockerCount,
        warningCount,
        vlmInvoked: false,
        actionTaken: 'accepted',
        notes:
          'Geometry hard gate not met; VLM polish blocked, invoking deterministic geometry fix.',
      });

      const nextArtifact = await options.applyGeometryFix(
        currentArtifact,
        evalRes.violations,
        round
      );
      if (nextArtifact === null) {
        break;
      }
      currentArtifact = nextArtifact;
      continue;
    }

    // ------------------------------------------------------------------
    // Geometry hard gate passed (G >= 95 and 0 blockers)
    // ------------------------------------------------------------------
    if (!options.applyVlmVisualPolish) {
      history.push({
        round,
        geometryScore: score,
        blockerCount,
        warningCount,
        vlmInvoked: false,
        actionTaken: 'converged-exit',
        notes: 'Geometry hard gate passed with 0 blockers and G >= 95.',
      });
      break;
    }

    const polished = await options.applyVlmVisualPolish(bestArtifact, round);
    if (polished === null) {
      history.push({
        round,
        geometryScore: score,
        blockerCount,
        warningCount,
        vlmInvoked: true,
        actionTaken: 'converged-exit',
        notes: 'VLM Judge requested no visual modifications.',
      });
      break;
    }

    // ------------------------------------------------------------------
    // IRON LAW 2: Re-audit geometry after VLM patch; auto-rollback on regression
    // ------------------------------------------------------------------
    const postEval = await options.evaluateGeometry(polished);
    const postBlockers = postEval.violations.filter(
      (v) => v.severity === 'blocker'
    ).length;
    const postWarnings = postEval.violations.filter(
      (v) => v.severity === 'warning'
    ).length;
    const postScore = computeGeometryScore(postEval.violations);

    if (postScore < bestScore || postBlockers > 0) {
      rolledBack = true;
      history.push({
        round,
        geometryScore: postScore,
        blockerCount: postBlockers,
        warningCount: postWarnings,
        vlmInvoked: true,
        actionTaken: 'rolled-back',
        notes: `VLM polish regressed geometry (${bestScore} -> ${postScore}, blockers=${postBlockers}); automatically rolled back and locked previous best artifact.`,
      });
      // Lock previous best artifact and exit loop to prevent oscillation
      break;
    }

    // VLM polish preserved/improved geometry health
    bestArtifact = polished;
    currentArtifact = polished;
    bestScore = postScore;
    bestBlockerCount = postBlockers;
    bestOutcome = postEval;

    history.push({
      round,
      geometryScore: postScore,
      blockerCount: postBlockers,
      warningCount: postWarnings,
      vlmInvoked: true,
      actionTaken: round === maxRounds ? 'converged-exit' : 'accepted',
      notes: 'VLM visual polish verified with zero geometry regression.',
    });

    if (postScore === 100) {
      history[history.length - 1]!.actionTaken = 'converged-exit';
      break;
    }
  }

  if (options.ratchetLogDbPath) {
    persistRatchetHistory(options.ratchetLogDbPath, history);
  }

  const finalScore = Math.max(0, bestScore);
  const passed = bestBlockerCount === 0 && finalScore >= vlmGateScore;

  const report = FastLoopReportSchema.parse({
    passed,
    finalGeometryScore: finalScore,
    scenariosTested: bestOutcome.scenariosTested,
    violations: bestOutcome.violations,
    ratchetHistory: history,
  });

  return {
    report,
    bestArtifact,
    ...(bestOutcome.meta !== undefined ? { bestMeta: bestOutcome.meta } : {}),
    rolledBack,
  };
}
