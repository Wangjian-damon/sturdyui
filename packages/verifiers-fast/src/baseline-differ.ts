import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { DatabaseSync as NodeDatabaseSync } from 'node:sqlite';
import {
  GeometryBaselineSnapshotSchema,
  InvariantViolationSchema,
  type ChaosScenario,
  type GeometryBaselineNode,
  type GeometryBaselineSnapshot,
  type InvariantViolation,
} from '@sturdyui/protocol';

const nodeRequire = createRequire(import.meta.url);
const { DatabaseSync } = nodeRequire('node:sqlite') as typeof import('node:sqlite');

/**
 * Node 22+ native SQLite (`node:sqlite`) store for pre-edit legacy page bounding-box baselines.
 */
export class GeometryBaselineStore {
  private readonly db: NodeDatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS geometry_baselines (
        route_id TEXT PRIMARY KEY,
        captured_at_iso TEXT NOT NULL,
        viewport_json TEXT NOT NULL,
        nodes_json TEXT NOT NULL
      );
    `);
  }

  saveBaseline(snapshotInput: GeometryBaselineSnapshot): GeometryBaselineSnapshot {
    const snapshot = GeometryBaselineSnapshotSchema.parse(snapshotInput);
    const stmt = this.db.prepare(`
      INSERT INTO geometry_baselines (route_id, captured_at_iso, viewport_json, nodes_json)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(route_id) DO UPDATE SET
        captured_at_iso = excluded.captured_at_iso,
        viewport_json = excluded.viewport_json,
        nodes_json = excluded.nodes_json
    `);
    stmt.run(
      snapshot.routeId,
      snapshot.capturedAtIso,
      JSON.stringify(snapshot.viewportPt),
      JSON.stringify(snapshot.nodes)
    );
    return snapshot;
  }

  getBaseline(routeId: string): GeometryBaselineSnapshot | null {
    const row = this.db
      .prepare(
        'SELECT route_id, captured_at_iso, viewport_json, nodes_json FROM geometry_baselines WHERE route_id = ?'
      )
      .get(routeId) as
      | {
          route_id: string;
          captured_at_iso: string;
          viewport_json: string;
          nodes_json: string;
        }
      | undefined;

    if (!row) return null;

    return GeometryBaselineSnapshotSchema.parse({
      routeId: row.route_id,
      capturedAtIso: row.captured_at_iso,
      viewportPt: JSON.parse(row.viewport_json),
      nodes: JSON.parse(row.nodes_json),
    });
  }

  close(): void {
    this.db.close();
  }
}

export interface BaselineDiffOptions {
  touchedNodeKeys?: ReadonlySet<string>;
  tolerancePx?: number;
  scenario?: ChaosScenario;
}

/**
 * Compares untouched legacy nodes against their pre-edit baseline snapshot.
 * Flags any position/size shift > `tolerancePx` (default 2px) as LEGACY_BASELINE_REGRESSION.
 */
export function diffAgainstGeometryBaseline(
  baselineInput: GeometryBaselineSnapshot,
  currentNodes: readonly GeometryBaselineNode[],
  options: BaselineDiffOptions = {}
): InvariantViolation[] {
  const baseline = GeometryBaselineSnapshotSchema.parse(baselineInput);
  const tolerancePx = options.tolerancePx ?? 2;
  const scenario: ChaosScenario = options.scenario ?? 'BASELINE';
  const touched = options.touchedNodeKeys ?? new Set<string>();

  const currentMap = new Map<string, GeometryBaselineNode>();
  for (const node of currentNodes) {
    currentMap.set(node.nodeKey, node);
  }

  const violations: InvariantViolation[] = [];
  for (const prev of baseline.nodes) {
    if (touched.has(prev.nodeKey)) continue;
    const curr = currentMap.get(prev.nodeKey);
    if (!curr) {
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'LEGACY_BASELINE_REGRESSION',
          severity: 'blocker',
          scenario,
          intentNodeId: prev.nodeKey,
          sourceLoc: prev.sourceLoc,
          measuredValue: 'node missing from rendered DOM',
          expectedConstraint: `untouched legacy node '${prev.nodeKey}' must remain present within <= ${tolerancePx}px`,
          suggestedFixHint:
            'Verify new edits did not accidentally unmount or hide untouched legacy page elements.',
        })
      );
      continue;
    }

    const dx = Math.abs(curr.boxPt.x - prev.boxPt.x);
    const dy = Math.abs(curr.boxPt.y - prev.boxPt.y);
    const dw = Math.abs(curr.boxPt.width - prev.boxPt.width);
    const dh = Math.abs(curr.boxPt.height - prev.boxPt.height);
    const maxDrift = Math.max(dx, dy, dw, dh);

    if (maxDrift > tolerancePx) {
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'LEGACY_BASELINE_REGRESSION',
          severity: 'blocker',
          scenario,
          intentNodeId: prev.nodeKey,
          sourceLoc: curr.sourceLoc ?? prev.sourceLoc,
          measuredValue: `drift=${maxDrift.toFixed(1)}px (dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)}, dw=${dw.toFixed(1)}, dh=${dh.toFixed(1)})`,
          expectedConstraint: `untouched legacy node drift <= ${tolerancePx}px`,
          suggestedFixHint:
            'Scope new module CSS selectors to prevent global style leakage into untouched legacy page regions.',
        })
      );
    }
  }

  return violations;
}
