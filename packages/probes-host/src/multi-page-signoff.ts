import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import {
  AssetTransparencyAuditResultSchema,
  FastLoopReportSchema,
  InvariantViolationSchema,
  TaroStaticAuditSummarySchema,
  type AssetTransparencyAuditResult,
  type AssetTransparencyItem,
  type FastLoopReport,
  type InvariantViolation,
  type TaroStaticAuditSummary,
  type ViolationRuleId,
} from '@sturdyui/protocol';

export type MultiPageAssetAuditItem = AssetTransparencyItem;
export type MultiPageAssetAuditSummary = AssetTransparencyAuditResult;

export interface MultiPageSceneAuditEntry {
  id: string;
  name: string;
  routePath: string;
  sessionPreset?: string;
  figmaSample?: string;
  gapNote?: string;
  report: FastLoopReport;
  /** Optional paths to preview images (embedded as base64 in the single-file HTML) */
  referencePreviewPath?: string;
  baselinePreviewPath?: string;
  diffHeatmapPreviewPath?: string;
  stressPreviewPath?: string;
  elapsedMs?: number;
}

export interface MultiPageBaselineComparison {
  beforeAvgGeometryScore: number;
  beforeScenesPassed: number;
  beforeHighRiskStickers: number;
  beforeTaroIssues: number;
  beforeTotalBlockers: number;
}

export interface MultiPageSignoffBoardInput {
  title: string;
  projectName: string;
  generatedAtIso?: string;
  /** Optional build/environment findings captured during sandbox harness setup */
  environmentFindings?: string[];
  /** Optional pre-fix baseline snapshot totals for rendering BEFORE -> AFTER delta badges */
  baselineComparison?: MultiPageBaselineComparison;
  scenes: MultiPageSceneAuditEntry[];
  assetAudit?: MultiPageAssetAuditSummary;
  taroStaticAudit?: {
    summary: TaroStaticAuditSummary;
    violations: InvariantViolation[];
  };
  outputHtmlPath: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toInlineDataUri(filePath: string | undefined): string | null {
  if (!filePath) return null;
  const abs = resolve(filePath);
  if (!existsSync(abs)) return null;
  const ext = extname(abs).toLowerCase();
  const mime =
    ext === '.svg'
      ? 'image/svg+xml'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/png';
  return `data:${mime};base64,${readFileSync(abs).toString('base64')}`;
}

function formatPct(ratio: number | undefined, digits = 1): string {
  if (ratio === undefined || !Number.isFinite(ratio)) return 'N/A';
  return `${(ratio * 100).toFixed(digits)}%`;
}

function classifyGateTier(ruleId: ViolationRuleId): { label: string; cls: string } {
  switch (ruleId) {
    case 'INTENT_NODE_MISSING':
    case 'INTENT_STYLE_DRIFT':
    case 'CONTRAST_OR_SCALE_BROKEN':
      return { label: 'L1 Intent/WCAG', cls: 'tier-l1' };
    case 'RUNTIME_CONSOLE_OR_PAGE_ERROR':
    case 'RUNTIME_CLS_EXCEEDED':
    case 'BROKEN_MEDIA_OR_NETWORK_ASSET':
    case 'IMAGE_CONTAINER_CLIP':
      return { label: 'L1 Hygiene', cls: 'tier-l1' };
    case 'PIXEL_PERCEPTUAL_DRIFT':
      return { label: 'L3 Pixel', cls: 'tier-l3' };
    case 'TARO_STATIC_INCOMPATIBLE':
      return { label: 'Taro Static', cls: 'tier-taro' };
    case 'MOTION_CRAFT_VIOLATION':
      return { label: 'L1.5 Motion', cls: 'tier-motion' };
    default:
      return { label: 'L2 Geometry', cls: 'tier-l2' };
  }
}

function pill(passed: boolean, passLabel = 'PASS', failLabel = 'FAIL'): string {
  return `<span class="pill ${passed ? 'pill-pass' : 'pill-fail'}">${passed ? passLabel : failLabel}</span>`;
}

function formatMetricNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return 'N/A';
  if (decimals <= 0) return String(Math.round(value));
  const rounded = Number(value.toFixed(decimals));
  const normalized = rounded === 0 ? 0 : rounded;
  return Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(decimals);
}

function renderDeltaBadge(
  before: number,
  after: number | undefined,
  options: { higherIsBetter: boolean; decimals?: number }
): string {
  const decimals = options.decimals ?? 0;
  if (!Number.isFinite(before)) return '';
  const beforeStr = formatMetricNumber(before, decimals);
  if (after === undefined || !Number.isFinite(after)) {
    return `<div class="delta-badge delta-neutral">BEFORE ${escapeHtml(beforeStr)} → N/A</div>`;
  }
  const afterStr = formatMetricNumber(after, decimals);
  const rawDiff = Number((after - before).toFixed(decimals));
  const normalizedDiff = rawDiff === 0 ? 0 : rawDiff;
  const sign = normalizedDiff > 0 ? '+' : '';
  const diffStr = `${sign}${formatMetricNumber(normalizedDiff, decimals)}`;
  const cls =
    normalizedDiff === 0
      ? 'delta-neutral'
      : (options.higherIsBetter ? normalizedDiff > 0 : normalizedDiff < 0)
        ? 'delta-improved'
        : 'delta-regressed';
  return `<div class="delta-badge ${cls}">${escapeHtml(beforeStr)} → ${escapeHtml(afterStr)} (${escapeHtml(diffStr)})</div>`;
}

function renderSceneVisualDrawer(scene: MultiPageSceneAuditEntry): string {
  const refUri = toInlineDataUri(scene.referencePreviewPath);
  const baseUri = toInlineDataUri(scene.baselinePreviewPath);
  const diffUri = toInlineDataUri(scene.diffHeatmapPreviewPath);
  const stressUri = toInlineDataUri(scene.stressPreviewPath);

  const panels: string[] = [];
  if (refUri) {
    panels.push(
      `<figure class="shot-card"><figcaption>${panels.length + 1}. Figma Ref (Cropped)</figcaption><img loading="lazy" src="${refUri}" alt="${escapeHtml(scene.id)} Figma Ref" /></figure>`
    );
  }
  if (baseUri) {
    panels.push(
      `<figure class="shot-card"><figcaption>${panels.length + 1}. Live H5 BASELINE</figcaption><img loading="lazy" src="${baseUri}" alt="${escapeHtml(scene.id)} Live H5" /></figure>`
    );
  }
  if (diffUri) {
    panels.push(
      `<figure class="shot-card"><figcaption>${panels.length + 1}. Pixel Diff Heatmap</figcaption><img loading="lazy" src="${diffUri}" alt="${escapeHtml(scene.id)} Diff Heatmap" /></figure>`
    );
  }
  if (stressUri) {
    panels.push(
      `<figure class="shot-card"><figcaption>${panels.length + 1}. LONG_3X_STRESS</figcaption><img loading="lazy" src="${stressUri}" alt="${escapeHtml(scene.id)} 3x Stress" /></figure>`
    );
  }

  const violations = scene.report.violations;
  const violHtml =
    violations.length === 0
      ? `<div class="empty-ok">All active gates passed for this scene (0 violations).</div>`
      : `<table class="sub-table">
          <thead>
            <tr><th>Gate</th><th>Sev</th><th>Rule</th><th>Scenario</th><th>Selector / Loc</th><th>Measured</th><th>Suggested Fix</th></tr>
          </thead>
          <tbody>
            ${violations
              .map((v) => {
                const tier = classifyGateTier(v.ruleId);
                return `<tr>
                  <td><span class="tier ${tier.cls}">${tier.label}</span></td>
                  <td><span class="sev-${v.severity}">${v.severity.toUpperCase()}</span></td>
                  <td><code>${escapeHtml(v.ruleId)}</code></td>
                  <td>${escapeHtml(v.scenario)}</td>
                  <td><code>${escapeHtml(v.sourceLoc ?? v.selector ?? v.intentNodeId ?? '-')}</code></td>
                  <td>${escapeHtml(v.measuredValue)}</td>
                  <td>${escapeHtml(v.suggestedFixHint)}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>`;

  return `
    <div class="drawer-inner">
      <div class="drawer-meta">
        <span>Route: <code>${escapeHtml(scene.routePath)}</code></span>
        ${scene.sessionPreset ? `<span>Session: <code>${escapeHtml(scene.sessionPreset)}</code></span>` : ''}
        ${scene.figmaSample ? `<span>Figma: <code>${escapeHtml(scene.figmaSample)}</code></span>` : '<span>Figma: <em>No dedicated design frame (L1 Hygiene + L2 Chaos Geometry only)</em></span>'}
        ${scene.gapNote ? `<span>Note: ${escapeHtml(scene.gapNote)}</span>` : ''}
      </div>
      ${panels.length > 0 ? `<div class="shot-grid cols-${Math.min(4, Math.max(1, panels.length))}">${panels.join('')}</div>` : ''}
      ${violHtml}
    </div>
  `;
}

/**
 * Generates a zero-CDN, single-file multi-page Executive Quality Signoff Dashboard HTML
 * aggregating full-project scene matrix results, visual diff drawers, asset alpha audit,
 * and Taro static compatibility audit.
 */
export async function generateMultiPageSignoffHtml(
  input: MultiPageSignoffBoardInput
): Promise<string> {
  const scenes = input.scenes.map((s) => ({
    ...s,
    report: FastLoopReportSchema.parse(s.report),
  }));
  const assetAudit = input.assetAudit
    ? AssetTransparencyAuditResultSchema.parse(input.assetAudit)
    : undefined;
  const taroAudit = input.taroStaticAudit
    ? {
        summary: TaroStaticAuditSummarySchema.parse(input.taroStaticAudit.summary),
        violations: input.taroStaticAudit.violations.map((v) =>
          InvariantViolationSchema.parse(v)
        ),
      }
    : undefined;
  const outPath = resolve(input.outputHtmlPath);
  mkdirSync(dirname(outPath), { recursive: true });

  const totalScenes = scenes.length;
  const passedScenes = scenes.filter((s) => s.report.passed).length;
  const blockedScenes = totalScenes - passedScenes;
  const figmaScenes = scenes.filter((s) =>
    Boolean(s.report.productionGate?.pixelPerceptual)
  );
  const figmaPassed = figmaScenes.filter(
    (s) => s.report.productionGate?.pixelPerceptual?.passed
  ).length;
  const avgGeom =
    totalScenes > 0
      ? Math.round(
          (scenes.reduce((acc, s) => acc + s.report.finalGeometryScore, 0) / totalScenes) *
            10
        ) / 10
      : 0;
  const avgMaskedSsim =
    figmaScenes.length > 0
      ? figmaScenes.reduce((acc, s) => {
          const p = s.report.productionGate!.pixelPerceptual!;
          return acc + (p.maskedSsimScore ?? p.ssimScore);
        }, 0) / figmaScenes.length
      : undefined;

  const totalBlockers = scenes.reduce(
    (acc, s) => acc + s.report.violations.filter((v) => v.severity === 'blocker').length,
    0
  );
  const totalWarnings = scenes.reduce(
    (acc, s) => acc + s.report.violations.filter((v) => v.severity === 'warning').length,
    0
  );

  // Aggregate violation rules across all scenes for top-issues summary
  const ruleCounts = new Map<string, { blockers: number; warnings: number }>();
  for (const s of scenes) {
    for (const v of s.report.violations) {
      const prev = ruleCounts.get(v.ruleId) ?? { blockers: 0, warnings: 0 };
      if (v.severity === 'blocker') prev.blockers += 1;
      else prev.warnings += 1;
      ruleCounts.set(v.ruleId, prev);
    }
  }
  const topRulesHtml = [...ruleCounts.entries()]
    .sort((a, b) => b[1].blockers * 10 + b[1].warnings - (a[1].blockers * 10 + a[1].warnings))
    .map(
      ([rule, counts]) =>
        `<span class="rule-chip"><code>${escapeHtml(rule)}</code> <strong>${counts.blockers}B</strong> / ${counts.warnings}W</span>`
    )
    .join('');

  const projectPassed =
    totalScenes > 0 &&
    blockedScenes === 0 &&
    (taroAudit ? taroAudit.summary.passed : true);

  const taroBlockerCount = taroAudit ? taroAudit.summary.blockerCount : 0;
  const taroOnlyBlocked =
    totalScenes > 0 &&
    blockedScenes === 0 &&
    Boolean(taroAudit && !taroAudit.summary.passed);

  const verdictHeadline =
    totalScenes === 0
      ? 'NO SCENES AUDITED'
      : projectPassed
        ? `ALL ${totalScenes} SCENES PASSED PRODUCTION GATES`
        : taroOnlyBlocked
          ? `ALL ${totalScenes} SCENES PASSED — BLOCKED BY TARO STATIC AUDIT (${taroBlockerCount} BLOCKERS)`
          : `${blockedScenes} / ${totalScenes} SCENES BLOCKED — ACTIONABLE DEFECTS CAPTURED BELOW`;

  const combinedBlockerCount = totalBlockers + taroBlockerCount;
  const verdictFailPillLabel = taroOnlyBlocked
    ? `${taroBlockerCount} TARO BLOCKERS · ${totalWarnings} WARNINGS`
    : taroBlockerCount > 0
      ? `${combinedBlockerCount} BLOCKERS (${taroBlockerCount} TARO) · ${totalWarnings} WARNINGS`
      : `${totalBlockers} BLOCKERS · ${totalWarnings} WARNINGS`;

  const bc = input.baselineComparison;
  const baselineComparisonHtml = bc
    ? `<section class="panel-box delta-strip" id="baseline-comparison">
        <div class="section-head">
          <h2>Before → After Remediation Delta</h2>
          <span class="pill pill-neutral">BASELINE COMPARISON</span>
        </div>
        <div class="delta-grid">
          <div class="delta-item">
            <span class="kpi-label">Scenes Passed</span>
            ${renderDeltaBadge(bc.beforeScenesPassed, passedScenes, { higherIsBetter: true })}
          </div>
          <div class="delta-item">
            <span class="kpi-label">Avg Geometry Score</span>
            ${renderDeltaBadge(bc.beforeAvgGeometryScore, avgGeom, { higherIsBetter: true, decimals: 1 })}
          </div>
          <div class="delta-item">
            <span class="kpi-label">Total Scene Blockers</span>
            ${renderDeltaBadge(bc.beforeTotalBlockers, totalBlockers, { higherIsBetter: false })}
          </div>
          <div class="delta-item">
            <span class="kpi-label">High-Risk Stickers</span>
            ${renderDeltaBadge(bc.beforeHighRiskStickers, assetAudit?.highRiskStickerCount, { higherIsBetter: false })}
          </div>
          <div class="delta-item">
            <span class="kpi-label">Taro Static Issues</span>
            ${renderDeltaBadge(bc.beforeTaroIssues, taroAudit?.summary.issueCount, { higherIsBetter: false })}
          </div>
        </div>
      </section>`
    : '';

  const sceneRowsHtml = scenes
    .map((scene, idx) => {
      const gate = scene.report.productionGate;
      const hygiene = gate?.runtimeHygiene;
      const pixel = gate?.pixelPerceptual;
      const hasFigma = Boolean(pixel);
      const l1Ok =
        (gate ? gate.intentAlignmentPassed : true) && (hygiene ? hygiene.passed : true);
      const l2Ok = gate ? gate.geometryPassed : scene.report.finalGeometryScore >= 95;
      const blockers = scene.report.violations.filter(
        (v) => v.severity === 'blocker'
      ).length;
      const warnings = scene.report.violations.filter(
        (v) => v.severity === 'warning'
      ).length;

      const l3Cell = pixel
        ? `<div class="l3-cell">
            ${pill(pixel.passed)}
            <span class="mono">mSSIM ${formatPct(pixel.maskedSsimScore ?? pixel.ssimScore, 1)}</span>
            <span class="mono">Diff ${formatPct(pixel.pixelDiffRatio, 1)}</span>
            ${pixel.worstRegionSsimScore !== undefined ? `<span class="mono">Reg ${formatPct(pixel.worstRegionSsimScore, 1)}</span>` : ''}
          </div>`
        : `<span class="pill pill-neutral">NO FIGMA REF</span>`;

      const rowStatus = scene.report.passed ? 'passed' : 'blocked';
      const drawerId = `drawer-${idx}`;

      return `
        <tr class="scene-row" data-status="${rowStatus}" data-figma="${hasFigma ? 'yes' : 'no'}" data-search="${escapeHtml(`${scene.id} ${scene.name} ${scene.routePath}`.toLowerCase())}">
          <td><strong>${escapeHtml(scene.id)}</strong></td>
          <td>
            <div class="scene-name">${escapeHtml(scene.name)}</div>
            <div class="scene-route"><code>${escapeHtml(scene.routePath)}</code>${scene.sessionPreset ? ` · <span>${escapeHtml(scene.sessionPreset)}</span>` : ''}</div>
          </td>
          <td>
            ${pill(l1Ok)}
            <div class="tiny-meta">Err:${hygiene ? hygiene.consoleErrorCount + hygiene.pageErrorCount : 0} Img:${hygiene ? hygiene.brokenImageCount + (hygiene.clippedImageCount ?? 0) : 0} CLS:${hygiene ? hygiene.clsScore.toFixed(2) : '0.00'}</div>
          </td>
          <td>
            ${pill(l2Ok, `G=${scene.report.finalGeometryScore}`, `G=${scene.report.finalGeometryScore}`)}
            <div class="tiny-meta">${blockers}B / ${warnings}W</div>
          </td>
          <td>${l3Cell}</td>
          <td>${pill(scene.report.passed, 'PASS', 'BLOCKED')}</td>
          <td>
            <button type="button" class="inspect-btn" data-target="${drawerId}" aria-expanded="false">Inspect ▾</button>
          </td>
        </tr>
        <tr class="drawer-row hidden" id="${drawerId}" data-parent-status="${rowStatus}" data-parent-figma="${hasFigma ? 'yes' : 'no'}">
          <td colspan="7">${renderSceneVisualDrawer(scene)}</td>
        </tr>`;
    })
    .join('\n');

  const envFindingsHtml =
    input.environmentFindings && input.environmentFindings.length > 0
      ? `<section class="panel-box env-box">
          <h2>Build &amp; Harness Findings (${input.environmentFindings.length})</h2>
          <ul>${input.environmentFindings.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
        </section>`
      : '';

  const assetAuditHtml = assetAudit
    ? `<section class="panel-box" id="asset-audit">
        <div class="section-head">
          <h2>Asset Transparency Pre-Flight Audit (${assetAudit.totalAssets} assets)</h2>
          <div class="head-badges">
            <span class="pill ${assetAudit.highRiskStickerCount > 0 ? 'pill-fail' : 'pill-pass'}">${assetAudit.highRiskStickerCount} High-Risk Opaque Stickers</span>
            <span class="pill pill-neutral">${assetAudit.opaquePngOrWebpCount}/${assetAudit.rasterPngOrWebpCount} Opaque PNG/WebP</span>
            <span class="pill pill-neutral">${assetAudit.svgCount} SVG</span>
          </div>
        </div>
        <table class="data-table">
          <thead>
            <tr><th>Asset Path</th><th>Dims</th><th>Transparent %</th><th>Corner Bg</th><th>Risk</th><th>Recommendation</th></tr>
          </thead>
          <tbody>
            ${assetAudit.items
              .map((item) => {
                const isSafeHex = /^#[0-9a-fA-F]{3,8}$/.test(item.cornerHex);
                const swatch = isSafeHex
                  ? `<span class="swatch" style="background:${item.cornerHex}"></span>`
                  : '';
                const riskPill =
                  item.risk === 'high-risk-opaque-sticker'
                    ? `<span class="pill pill-fail">OPAQUE STICKER</span>`
                    : item.risk === 'transparent-ok'
                      ? `<span class="pill pill-pass">TRANSPARENT OK</span>`
                      : `<span class="pill pill-neutral">BACKDROP</span>`;
                return `<tr>
                  <td><code>${escapeHtml(item.relativePath)}</code></td>
                  <td class="mono">${item.format === 'svg' ? 'vector' : `${item.width}x${item.height}`}</td>
                  <td class="mono">${item.transparentPct.toFixed(1)}%</td>
                  <td class="mono">${swatch}${escapeHtml(item.cornerHex)}</td>
                  <td>${riskPill}</td>
                  <td>${escapeHtml(item.recommendation)}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </section>`
    : '';

  const taroAuditHtml = taroAudit
    ? `<section class="panel-box" id="taro-audit">
        <div class="section-head">
          <h2>Taro Vue 3 Static Compatibility Audit (${taroAudit.summary.filesScanned} files)</h2>
          <div class="head-badges">
            ${pill(taroAudit.summary.passed, '0 BLOCKERS', `${taroAudit.summary.blockerCount} BLOCKERS`)}
            <span class="pill pill-warn">${taroAudit.summary.issueCount} Total Issues</span>
          </div>
        </div>
        ${
          taroAudit.violations.length === 0
            ? `<div class="empty-ok">Zero Taro static compatibility issues across all scanned files.</div>`
            : `<table class="data-table">
                <thead>
                  <tr><th>Severity</th><th>Source Location</th><th>Measured</th><th>Suggested Fix</th></tr>
                </thead>
                <tbody>
                  ${taroAudit.violations
                    .map(
                      (v) => `<tr>
                        <td><span class="sev-${v.severity}">${v.severity.toUpperCase()}</span></td>
                        <td><code>${escapeHtml(v.sourceLoc ?? '-')}</code></td>
                        <td>${escapeHtml(v.measuredValue)}</td>
                        <td>${escapeHtml(v.suggestedFixHint)}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
        }
      </section>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(input.title)} — Sturdy UI Multi-Page Audit Dashboard</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --card: #162033;
      --panel: #0d1526;
      --border: #263449;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --ok: #10b981;
      --ok-bg: rgba(16, 185, 129, 0.14);
      --fail: #f43f5e;
      --fail-bg: rgba(244, 63, 94, 0.14);
      --warn: #f59e0b;
      --warn-bg: rgba(245, 158, 11, 0.14);
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    header.topbar { position: sticky; top: 0; z-index: 30; display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 24px; background: var(--surface); border-bottom: 1px solid var(--border); }
    .topbar h1 { margin: 0; font-size: 17px; font-weight: 700; }
    .topbar-sub { font-size: 12px; color: var(--muted); }
    main { max-width: 1540px; margin: 0 auto; padding: 20px 24px 64px; display: flex; flex-direction: column; gap: 20px; }

    .verdict-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 18px; border-radius: 12px; border: 1px solid var(--border); }
    .verdict-pass { background: var(--ok-bg); border-color: rgba(16, 185, 129, 0.45); }
    .verdict-fail { background: var(--fail-bg); border-color: rgba(244, 63, 94, 0.5); }
    .verdict-eyebrow { display: block; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: var(--muted); }
    .verdict-bar strong { font-size: 15px; }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
    .kpi-card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
    .kpi-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { margin-top: 6px; font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .kpi-sub { margin-top: 2px; font-size: 12px; color: var(--muted); }
    .delta-badge { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; width: fit-content; }
    .delta-improved { background: var(--ok-bg); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.35); }
    .delta-regressed { background: var(--fail-bg); color: #fda4af; border: 1px solid rgba(244, 63, 94, 0.35); }
    .delta-neutral { background: rgba(148, 163, 184, 0.14); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.3); }
    .delta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
    .delta-item { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; }
    .delta-item .delta-badge { margin-top: 2px; }

    .panel-box { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px; overflow-x: auto; }
    .env-box { border-left: 4px solid var(--warn); }
    .env-box ul { margin: 8px 0 0; padding-left: 20px; font-size: 13px; color: #fde68a; }
    .section-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
    .section-head h2 { margin: 0; font-size: 15px; }
    .head-badges { display: flex; flex-wrap: wrap; gap: 8px; }

    .rule-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .rule-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: var(--panel); border: 1px solid var(--border); font-size: 12px; }
    .rule-chip strong { color: #fda4af; }

    .filter-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; }
    .filter-pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .filter-btn { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--panel); color: var(--muted); font-size: 12px; font-weight: 600; cursor: pointer; }
    .filter-btn.active { background: rgba(56, 189, 248, 0.18); border-color: var(--accent); color: var(--text); }
    .search-input { min-width: 240px; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--panel); color: var(--text); font-size: 12px; }

    table.data-table, table.sub-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    table.data-table th, table.data-table td, table.sub-table th, table.sub-table td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    table.data-table th, table.sub-table th { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; background: var(--panel); }
    .scene-name { font-weight: 600; color: var(--text); }
    .scene-route { margin-top: 2px; font-size: 11px; color: var(--muted); }
    .tiny-meta { margin-top: 3px; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .l3-cell { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }

    .pill { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; white-space: nowrap; }
    .pill-pass { background: var(--ok); color: #052e16; }
    .pill-fail { background: var(--fail); color: #fff1f2; }
    .pill-warn { background: var(--warn); color: #451a03; }
    .pill-neutral { background: #334155; color: #e2e8f0; }

    .tier { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
    .tier-l1 { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; }
    .tier-l2 { background: rgba(168, 85, 247, 0.18); color: #d8b4fe; }
    .tier-l3 { background: rgba(244, 63, 94, 0.18); color: #fda4af; }
    .tier-taro { background: rgba(245, 158, 11, 0.18); color: #fcd34d; }
    .tier-motion { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    .sev-blocker { color: #fda4af; font-weight: 700; }
    .sev-warning { color: #fcd34d; font-weight: 700; }

    .inspect-btn { padding: 5px 10px; border-radius: 6px; border: 1px solid var(--border); background: var(--panel); color: var(--accent); font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .inspect-btn:hover { border-color: var(--accent); }

    .drawer-row.hidden { display: none; }
    .drawer-row td { background: var(--panel); padding: 14px 16px; }
    .drawer-meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: var(--muted); margin-bottom: 12px; }
    .shot-grid { display: grid; gap: 12px; margin-bottom: 14px; }
    .shot-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .shot-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .shot-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .shot-grid.cols-1 { grid-template-columns: minmax(0, 360px); }
    .shot-card { margin: 0; background: #090e1a; border: 1px solid var(--border); border-radius: 10px; padding: 8px; }
    .shot-card figcaption { font-size: 11px; font-weight: 600; color: var(--muted); margin-bottom: 6px; }
    .shot-card img { display: block; width: 100%; height: auto; border-radius: 6px; border: 1px solid #1e293b; }
    .empty-ok { padding: 10px 14px; border-radius: 8px; background: var(--ok-bg); color: #6ee7b7; font-weight: 600; font-size: 12px; }
    .swatch { display: inline-block; width: 11px; height: 11px; border-radius: 2px; border: 1px solid rgba(255,255,255,0.35); margin-right: 6px; vertical-align: middle; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #bae6fd; }
  </style>
</head>
<body>
  <header class="topbar">
    <div>
      <h1>${escapeHtml(input.title)}</h1>
      <div class="topbar-sub">Project: ${escapeHtml(input.projectName)} · Generated: ${escapeHtml(input.generatedAtIso ?? new Date().toISOString())}</div>
    </div>
    <div>${pill(projectPassed, 'PROJECT GATE PASS', 'PROJECT GATE BLOCKED')}</div>
  </header>
  <main>
    <section class="verdict-bar ${projectPassed ? 'verdict-pass' : 'verdict-fail'}">
      <div>
        <span class="verdict-eyebrow">FULL-PROJECT UI FIDELITY EXECUTIVE VERDICT</span>
        <strong>${escapeHtml(verdictHeadline)}</strong>
      </div>
      <div>${pill(projectPassed, 'RELEASE READY', escapeHtml(verdictFailPillLabel))}</div>
    </section>

    <section class="kpi-grid">
      <article class="kpi-card">
        <div class="kpi-label">Scenes Passed</div>
        <div class="kpi-val">${passedScenes} / ${totalScenes}</div>
        <div class="kpi-sub">${blockedScenes} blocked across live H5 matrix</div>
        ${bc ? renderDeltaBadge(bc.beforeScenesPassed, passedScenes, { higherIsBetter: true }) : ''}
      </article>
      <article class="kpi-card">
        <div class="kpi-label">Avg Geometry Score</div>
        <div class="kpi-val">${avgGeom}</div>
        <div class="kpi-sub">5-state chaos audit (BASELINE..320pt)</div>
        ${bc ? renderDeltaBadge(bc.beforeAvgGeometryScore, avgGeom, { higherIsBetter: true, decimals: 1 }) : ''}
      </article>
      <article class="kpi-card">
        <div class="kpi-label">Figma L3 Coverage</div>
        <div class="kpi-val">${figmaPassed} / ${figmaScenes.length}</div>
        <div class="kpi-sub">Avg Masked SSIM: ${formatPct(avgMaskedSsim, 1)}</div>
      </article>
      <article class="kpi-card">
        <div class="kpi-label">Opaque PNG Risks</div>
        <div class="kpi-val">${assetAudit ? assetAudit.highRiskStickerCount : 'N/A'}</div>
        <div class="kpi-sub">${assetAudit ? `${assetAudit.opaquePngOrWebpCount}/${assetAudit.rasterPngOrWebpCount} PNGs have 0% alpha` : 'Not scanned'}</div>
        ${bc ? renderDeltaBadge(bc.beforeHighRiskStickers, assetAudit?.highRiskStickerCount, { higherIsBetter: false }) : ''}
      </article>
      <article class="kpi-card">
        <div class="kpi-label">Taro Static Audit</div>
        <div class="kpi-val">${taroAudit ? taroAudit.summary.issueCount : 'N/A'}</div>
        <div class="kpi-sub">${taroAudit ? `${taroAudit.summary.blockerCount} blockers across ${taroAudit.summary.filesScanned} files` : 'Not scanned'}</div>
        ${bc ? renderDeltaBadge(bc.beforeTaroIssues, taroAudit?.summary.issueCount, { higherIsBetter: false }) : ''}
      </article>
    </section>

    ${baselineComparisonHtml}

    ${envFindingsHtml}

    <section class="panel-box" id="scene-matrix">
      <div class="section-head">
        <h2>Scene Quality Gate Matrix (${totalScenes} scenes)</h2>
        <div class="head-badges">
          <button type="button" class="inspect-btn" id="expand-all-btn">Expand All Drawers</button>
        </div>
      </div>
      ${topRulesHtml ? `<div class="rule-bar">${topRulesHtml}</div>` : ''}
      <div class="filter-bar">
        <div class="filter-pills" role="group" aria-label="Filter scenes">
          <button type="button" class="filter-btn active" data-filter="all">All (${totalScenes})</button>
          <button type="button" class="filter-btn" data-filter="blocked">Blocked (${blockedScenes})</button>
          <button type="button" class="filter-btn" data-filter="passed">Passed (${passedScenes})</button>
          <button type="button" class="filter-btn" data-filter="figma">With Figma Ref (${figmaScenes.length})</button>
          <button type="button" class="filter-btn" data-filter="no-figma">No Figma Ref (${totalScenes - figmaScenes.length})</button>
        </div>
        <input type="search" class="search-input" id="scene-search" placeholder="Filter by scene ID, name, or route..." />
      </div>
      <table class="data-table">
        <thead>
          <tr><th>Scene</th><th>Name &amp; Route</th><th>L1 Hygiene/WCAG</th><th>L2 5-State Chaos</th><th>L3 Figma Perceptual</th><th>Verdict</th><th>Details</th></tr>
        </thead>
        <tbody>
          ${sceneRowsHtml}
        </tbody>
      </table>
    </section>

    ${assetAuditHtml}
    ${taroAuditHtml}
  </main>

  <script>
    (function () {
      const filterBtns = Array.from(document.querySelectorAll('.filter-btn'));
      const searchInput = document.getElementById('scene-search');
      const sceneRows = Array.from(document.querySelectorAll('.scene-row'));
      const expandAllBtn = document.getElementById('expand-all-btn');
      let activeFilter = 'all';

      function syncExpandAllButton() {
        if (!expandAllBtn) return;
        const visibleRows = sceneRows.filter((r) => r.style.display !== 'none');
        const allOpen =
          visibleRows.length > 0 &&
          visibleRows.every((row) => {
            const btn = row.querySelector('.inspect-btn[data-target]');
            const drawer = btn ? document.getElementById(btn.getAttribute('data-target')) : null;
            return Boolean(drawer && !drawer.classList.contains('hidden'));
          });
        expandAllBtn.setAttribute('data-expanded', allOpen ? 'true' : 'false');
        expandAllBtn.textContent = allOpen ? 'Collapse All Drawers' : 'Expand All Drawers';
      }

      function applyFilters() {
        const q = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
        for (const row of sceneRows) {
          const status = row.getAttribute('data-status');
          const hasFigma = row.getAttribute('data-figma');
          const hay = row.getAttribute('data-search') || '';
          const matchFilter =
            activeFilter === 'all' ||
            (activeFilter === 'blocked' && status === 'blocked') ||
            (activeFilter === 'passed' && status === 'passed') ||
            (activeFilter === 'figma' && hasFigma === 'yes') ||
            (activeFilter === 'no-figma' && hasFigma === 'no');
          const matchQuery = !q || hay.includes(q);
          const visible = matchFilter && matchQuery;
          row.style.display = visible ? '' : 'none';
          const btn = row.querySelector('.inspect-btn[data-target]');
          const drawer = btn ? document.getElementById(btn.getAttribute('data-target')) : null;
          if (drawer && !visible) {
            drawer.classList.add('hidden');
            if (btn) {
              btn.setAttribute('aria-expanded', 'false');
              btn.textContent = 'Inspect ▾';
            }
          }
        }
        syncExpandAllButton();
      }

      for (const btn of filterBtns) {
        btn.addEventListener('click', () => {
          activeFilter = btn.getAttribute('data-filter') || 'all';
          for (const b of filterBtns) b.classList.toggle('active', b === btn);
          applyFilters();
        });
      }
      if (searchInput) searchInput.addEventListener('input', applyFilters);

      for (const btn of Array.from(document.querySelectorAll('.inspect-btn[data-target]'))) {
        btn.addEventListener('click', () => {
          const drawer = document.getElementById(btn.getAttribute('data-target'));
          if (!drawer) return;
          const isHidden = drawer.classList.toggle('hidden');
          btn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
          btn.textContent = isHidden ? 'Inspect ▾' : 'Hide ▴';
          syncExpandAllButton();
        });
      }

      if (expandAllBtn) {
        expandAllBtn.addEventListener('click', () => {
          const shouldExpand = expandAllBtn.getAttribute('data-expanded') !== 'true';
          for (const row of sceneRows) {
            if (row.style.display === 'none') continue;
            const btn = row.querySelector('.inspect-btn[data-target]');
            const drawer = btn ? document.getElementById(btn.getAttribute('data-target')) : null;
            if (!drawer || !btn) continue;
            drawer.classList.toggle('hidden', !shouldExpand);
            btn.setAttribute('aria-expanded', shouldExpand ? 'true' : 'false');
            btn.textContent = shouldExpand ? 'Hide ▴' : 'Inspect ▾';
          }
          syncExpandAllButton();
        });
      }
      syncExpandAllButton();
    })();
  </script>
</body>
</html>`;

  writeFileSync(outPath, html, 'utf8');
  return outPath;
}
