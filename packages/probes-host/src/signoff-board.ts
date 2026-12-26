import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import {
  HostRenderSnapshotSchema,
  ProductionGateSummarySchema,
  type HostPlatform,
  type HostRenderSnapshot,
  type InvariantViolation,
  type PixelPerceptualSummary,
  type ProductionGateSummary,
  type ViolationRuleId,
} from '@sturdyui/protocol';
import type { SignoffBoardInput } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readImageDimensionsPx(buf: Buffer, ext: string): { width: number; height: number } | null {
  // PNG IHDR header: bytes 16..23 hold big-endian uint32 width & height
  if (
    ext === '.png' &&
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  return null;
}

function toInlineImageAsset(filePath: string): {
  dataUri: string;
  dimensionsPx: { width: number; height: number } | null;
} | null {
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
  const buf = readFileSync(abs);
  return {
    dataUri: `data:${mime};base64,${buf.toString('base64')}`,
    dimensionsPx: readImageDimensionsPx(buf, ext),
  };
}

function formatPct(ratio: number, digits = 1): string {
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

function renderGatePill(passed: boolean, passText = 'PASS', failText = 'FAIL'): string {
  return `<span class="gate-pill ${passed ? 'pill-pass' : 'pill-fail'}">${passed ? passText : failText}</span>`;
}

function renderExecutiveScorecard(
  gate: ProductionGateSummary | undefined,
  violations: readonly InvariantViolation[]
): string {
  if (!gate) return '';

  const l1HygienePassed = gate.runtimeHygiene ? gate.runtimeHygiene.passed : true;
  const l1Passed = gate.intentAlignmentPassed && l1HygienePassed;
  const hygiene = gate.runtimeHygiene;

  const l2Violations = violations.filter(
    (v) => classifyGateTier(v.ruleId).cls === 'tier-l2'
  );
  const l2Blockers = l2Violations.filter((v) => v.severity === 'blocker').length;
  const l2Warnings = l2Violations.filter((v) => v.severity === 'warning').length;

  const pixel = gate.pixelPerceptual;
  const taro = gate.taroStatic;
  const motion = gate.motionCraft;

  const l1Card = `
    <article class="gate-card ${l1Passed ? 'card-pass' : 'card-fail'}" data-gate="L1">
      <div class="gate-card-head">
        <span class="gate-title">Gate L1 · Intent + WCAG + Hygiene</span>
        ${renderGatePill(l1Passed)}
      </div>
      <div class="gate-metrics">
        <div><span>Intent &amp; WCAG</span><strong>${gate.intentAlignmentPassed ? 'Aligned' : 'Drifted'}</strong></div>
        <div><span>Console/Page Err</span><strong>${hygiene ? hygiene.consoleErrorCount + hygiene.pageErrorCount : 0}</strong></div>
        <div><span>Broken/Clipped Media</span><strong>${hygiene ? hygiene.brokenImageCount + (hygiene.clippedImageCount ?? 0) + hygiene.failedRequestCount : 0}</strong></div>
        <div><span>CLS</span><strong>${hygiene ? hygiene.clsScore.toFixed(3) : '0.000'}</strong></div>
      </div>
    </article>`;

  const l2Card = `
    <article class="gate-card ${gate.geometryPassed ? 'card-pass' : 'card-fail'}" data-gate="L2">
      <div class="gate-card-head">
        <span class="gate-title">Gate L2 · 5-State Chaos Geometry</span>
        ${renderGatePill(gate.geometryPassed)}
      </div>
      <div class="gate-metrics">
        <div><span>Blockers</span><strong>${l2Blockers}</strong></div>
        <div><span>Warnings</span><strong>${l2Warnings}</strong></div>
        <div><span>Total L2 Issues</span><strong>${l2Violations.length}</strong></div>
        <div><span>Status</span><strong>${gate.geometryPassed ? 'Elastic OK' : 'Broken'}</strong></div>
      </div>
    </article>`;

  const l3Card = pixel
    ? `
    <article class="gate-card ${pixel.passed ? 'card-pass' : 'card-fail'}" data-gate="L3">
      <div class="gate-card-head">
        <span class="gate-title">Gate L3 · Pixel SSIM &amp; Heatmap</span>
        ${renderGatePill(pixel.passed)}
      </div>
      <div class="gate-metrics">
        <div><span>SSIM</span><strong>${formatPct(pixel.ssimScore, 1)}</strong></div>
        <div><span>Masked SSIM</span><strong>${pixel.maskedSsimScore !== undefined ? formatPct(pixel.maskedSsimScore, 1) : 'N/A'}</strong></div>
        <div><span>Pixel Diff</span><strong>${formatPct(pixel.pixelDiffRatio, 2)}</strong></div>
        <div><span>Color Sim</span><strong>${formatPct(pixel.colorSimilarity, 1)}</strong></div>
      </div>
    </article>`
    : `
    <article class="gate-card card-neutral" data-gate="L3">
      <div class="gate-card-head">
        <span class="gate-title">Gate L3 · Pixel SSIM &amp; Heatmap</span>
        <span class="gate-pill pill-neutral">SKIPPED</span>
      </div>
      <div class="gate-metrics">
        <div><span>Mode</span><strong>No Ref Image</strong></div>
      </div>
    </article>`;

  const taroCard = taro
    ? `
    <article class="gate-card ${taro.passed ? 'card-pass' : 'card-fail'}" data-gate="TARO">
      <div class="gate-card-head">
        <span class="gate-title">Taro Static Compat</span>
        ${renderGatePill(taro.passed)}
      </div>
      <div class="gate-metrics">
        <div><span>Files Scanned</span><strong>${taro.filesScanned}</strong></div>
        <div><span>Blockers</span><strong>${taro.blockerCount}</strong></div>
        <div><span>Total Issues</span><strong>${taro.issueCount}</strong></div>
        <div><span>MiniApp Safe</span><strong>${taro.passed ? 'Yes' : 'No'}</strong></div>
      </div>
    </article>`
    : '';

  const motionCard = motion
    ? `
    <article class="gate-card ${motion.passed ? 'card-pass' : 'card-fail'}" data-gate="L1.5">
      <div class="gate-card-head">
        <span class="gate-title">Gate L1.5 · Motion &amp; Craft</span>
        ${renderGatePill(motion.passed)}
      </div>
      <div class="gate-metrics">
        <div><span>Craft Score</span><strong>${motion.craftScore}/100</strong></div>
        <div><span>Blockers</span><strong>${motion.blockerCount}</strong></div>
        <div><span>Warnings</span><strong>${motion.warningCount}</strong></div>
        <div><span>Status</span><strong>${motion.passed ? 'Refined' : 'Blocked'}</strong></div>
      </div>
    </article>`
    : '';

  return `
    <section class="scorecard-banner" aria-label="Production Quality Gate Scorecard">
      <div class="scorecard-verdict ${gate.overallPassed ? 'verdict-pass' : 'verdict-fail'}">
        <div class="verdict-left">
          <span class="verdict-eyebrow">PRODUCTION QUALITY GATE VERDICT</span>
          <strong>${gate.overallPassed ? 'APPROVED FOR RELEASE — ALL GATES GREEN' : 'BLOCKED — PRODUCTION GATE VIOLATIONS DETECTED'}</strong>
        </div>
        ${renderGatePill(gate.overallPassed, 'GATE PASS', 'GATE BLOCKED')}
      </div>
      <div class="scorecard-grid">
        ${l1Card}
        ${motionCard}
        ${l2Card}
        ${l3Card}
        ${taroCard}
      </div>
    </section>
  `;
}

function renderHeatmapColumn(pixel: PixelPerceptualSummary): string {
  const heatmapPath = pixel.diffHeatmapPath;
  const asset = heatmapPath ? toInlineImageAsset(heatmapPath) : null;
  const imgHtml = asset?.dataUri
    ? `<div class="shot-stage"><img src="${asset.dataUri}" alt="Pixel Diff Heatmap" /></div>`
    : `<div class="panel-empty">Missing heatmap file: <code>${escapeHtml(heatmapPath ?? 'n/a')}</code></div>`;

  const ssimVal = formatPct(pixel.ssimScore, 2);
  const maskedVal =
    pixel.maskedSsimScore !== undefined ? formatPct(pixel.maskedSsimScore, 2) : 'N/A';
  const diffVal = formatPct(pixel.pixelDiffRatio, 2);
  const colorVal = formatPct(pixel.colorSimilarity, 2);

  return `
    ${imgHtml}
    <div class="meta-bar heatmap-metrics">
      <span class="metric-chip">SSIM: <strong>${ssimVal}</strong></span>
      <span class="metric-chip">Masked SSIM: <strong>${maskedVal}</strong></span>
      <span class="metric-chip">Pixel Diff: <strong>${diffVal}</strong></span>
      <span class="metric-chip">Color Sim: <strong>${colorVal}</strong></span>
      <span class="${pixel.passed ? 'badge-ok' : 'badge-fail'}">${pixel.passed ? 'PERCEPTUAL OK' : 'DRIFT DETECTED'}</span>
    </div>
    <div class="heatmap-legend">
      <span><i class="swatch-drift"></i>Structural/Color Drift</span>
      <span><i class="swatch-masked"></i>Text AA Masked</span>
      <span>Mode: <code>${escapeHtml(pixel.mode)}</code></span>
    </div>
  `;
}

function renderScreenshotWithOverlays(
  snapshot: HostRenderSnapshot | undefined,
  label: string
): string {
  if (!snapshot) {
    return `<div class="panel-empty">No ${escapeHtml(label)} snapshot captured.</div>`;
  }

  const asset = toInlineImageAsset(snapshot.screenshotPath);
  const dataUri = asset?.dataUri ?? null;
  const dpr = Math.max(1, snapshot.viewportPt.dpr);
  const vw = Math.max(
    1,
    asset?.dimensionsPx ? asset.dimensionsPx.width / dpr : snapshot.viewportPt.width
  );
  const vh = Math.max(
    1,
    asset?.dimensionsPx ? asset.dimensionsPx.height / dpr : snapshot.viewportPt.height
  );

  const anomalyBoxes = snapshot.nodes
    .filter((n) => n.isClipped)
    .map((n) => {
      const leftPct = Math.max(0, Math.min(100, (n.framePt.x / vw) * 100));
      const topPct = Math.max(0, Math.min(100, (n.framePt.y / vh) * 100));
      const widthPct = Math.max(1, Math.min(100 - leftPct, (n.framePt.width / vw) * 100));
      const heightPct = Math.max(1, Math.min(100 - topPct, (n.framePt.height / vh) * 100));
      const tip = escapeHtml(
        `${n.intentNodeId ?? 'node'} (${n.sourceLoc ?? 'unknown loc'}) CLIPPED`
      );
      return `<div class="anomaly-box" title="${tip}" style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;height:${heightPct.toFixed(2)}%;"><span>${escapeHtml(n.intentNodeId ?? 'CLIP')}</span></div>`;
    })
    .join('');

  const imgHtml = dataUri
    ? `<div class="shot-stage"><img src="${dataUri}" alt="${escapeHtml(label)}" />${anomalyBoxes}</div>`
    : `<div class="panel-empty">Missing screenshot file: <code>${escapeHtml(snapshot.screenshotPath)}</code></div>`;

  const clippedCount = snapshot.nodes.filter((n) => n.isClipped).length;
  const diagHtml = snapshot.platformDiagnostics
    .map((d) => `<li>${escapeHtml(d)}</li>`)
    .join('');

  return `
    ${imgHtml}
    <div class="meta-bar">
      <span>Viewport: ${snapshot.viewportPt.width}x${snapshot.viewportPt.height} @${snapshot.viewportPt.dpr}x</span>
      <span>SafeArea: [${snapshot.safeAreaInsetsPt.join(', ')}]</span>
      <span class="${clippedCount > 0 ? 'badge-fail' : 'badge-ok'}">Clipped: ${clippedCount}</span>
    </div>
    ${diagHtml ? `<ul class="diag-list">${diagHtml}</ul>` : ''}
  `;
}

function renderViolationsTable(violations: readonly InvariantViolation[]): string {
  if (violations.length === 0) {
    return `<div class="banner-pass">All Production Quality Gate Invariants Passed (0 violations).</div>`;
  }
  const blockers = violations.filter((v) => v.severity === 'blocker').length;
  const warnings = violations.filter((v) => v.severity === 'warning').length;

  const rows = violations
    .map((v) => {
      const tier = classifyGateTier(v.ruleId);
      return `
      <tr>
        <td class="col-gate"><span class="tier-badge ${tier.cls}">${tier.label}</span></td>
        <td class="col-sev"><span class="sev-${v.severity}">${v.severity.toUpperCase()}</span></td>
        <td class="col-rule"><code>${escapeHtml(v.ruleId)}</code></td>
        <td class="col-scenario">${escapeHtml(v.scenario)}</td>
        <td class="col-loc"><code>${escapeHtml(v.sourceLoc ?? v.intentNodeId ?? v.selector ?? '-')}</code></td>
        <td class="col-measured">${escapeHtml(v.measuredValue)}</td>
        <td class="col-fix">${escapeHtml(v.suggestedFixHint)}</td>
      </tr>`;
    })
    .join('');

  return `
    <section class="violations-section">
      <div class="violations-head">
        <h2>Quality Gate Violations (${violations.length})</h2>
        <div class="violations-counts">
          <span class="sev-blocker">${blockers} BLOCKERS</span>
          <span class="sev-warning">${warnings} WARNINGS</span>
        </div>
      </div>
      <table>
        <thead>
          <tr><th>Gate</th><th>Severity</th><th>Rule</th><th>Scenario</th><th>Source Location</th><th>Measured</th><th>Suggested Fix</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
  `;
}

/**
 * Generates a zero-CDN, single-file interactive HTML Production Signoff Dashboard (`sturdyui-signoff-report.html`)
 * displaying the Executive Gate Scorecard, Original Design Reference, Host BASELINE Render,
 * optional Pixel Diff Heatmap (4-column mode), and Host LONG_3X_STRESS Anti-Squeeze Render.
 */
export async function generateSignoffBoardHtml(
  input: SignoffBoardInput
): Promise<string> {
  const snapshots = input.snapshots.map((s) => HostRenderSnapshotSchema.parse(s));
  const productionGate = input.productionGate
    ? ProductionGateSummarySchema.parse(input.productionGate)
    : undefined;
  const violations = input.violations ?? [];
  const outPath = resolve(input.outputHtmlPath);
  mkdirSync(dirname(outPath), { recursive: true });

  const refUri = toInlineImageAsset(input.rawReferenceImagePath)?.dataUri ?? null;
  const platforms = [...new Set(snapshots.map((s) => s.platform))] as HostPlatform[];
  const pixelSummary = productionGate?.pixelPerceptual;
  const hasHeatmapColumn = Boolean(pixelSummary?.diffHeatmapPath);
  const gridColsClass = hasHeatmapColumn ? 'cols-4' : 'cols-3';

  const platformSections = platforms
    .map((platform) => {
      const baseSnap = snapshots.find(
        (s) => s.platform === platform && s.scenario === 'BASELINE'
      );
      const stressSnap = snapshots.find(
        (s) => s.platform === platform && s.scenario === 'LONG_3X_STRESS'
      );

      const refPanel = refUri
        ? `<div class="shot-stage"><img src="${refUri}" alt="Original Figma Design Reference" /></div>`
        : `<div class="panel-empty">Reference path: <code>${escapeHtml(input.rawReferenceImagePath)}</code></div>`;

      const heatmapCol =
        hasHeatmapColumn && pixelSummary
          ? `
          <article class="compare-col" data-col="pixel-heatmap">
            <h3>3. Pixel Diff Heatmap</h3>
            ${renderHeatmapColumn(pixelSummary)}
          </article>`
          : '';

      const stressColTitle = hasHeatmapColumn
        ? '4. Host LONG_3X_STRESS Render'
        : '3. Host LONG_3X_STRESS Render';

      return `
      <section class="platform-block" data-platform="${escapeHtml(platform)}">
        <div class="platform-header">
          <h2>Host Platform: ${escapeHtml(platform)}</h2>
          <span class="layout-tag">${hasHeatmapColumn ? '4-Column Visual & Perceptual Signoff' : '3-Column Visual Signoff'}</span>
        </div>
        <div class="compare-grid ${gridColsClass}">
          <article class="compare-col" data-col="design-reference">
            <h3>1. Original Figma Design Reference</h3>
            ${refPanel}
          </article>
          <article class="compare-col" data-col="host-baseline">
            <h3>2. Host BASELINE Render</h3>
            ${renderScreenshotWithOverlays(baseSnap, `${platform} BASELINE`)}
          </article>
          ${heatmapCol}
          <article class="compare-col" data-col="host-stress">
            <h3>${stressColTitle}</h3>
            ${renderScreenshotWithOverlays(stressSnap, `${platform} LONG_3X_STRESS`)}
          </article>
        </div>
      </section>`;
    })
    .join('\n');

  const headerPill = productionGate
    ? renderGatePill(productionGate.overallPassed, 'PASSED', 'BLOCKED')
    : '';

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(input.title)} — Sturdy UI Signoff Board</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --card: #162033;
      --panel: #0c1424;
      --border: #263449;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --danger: #f43f5e;
      --danger-bg: rgba(244, 63, 94, 0.14);
      --warn: #f59e0b;
      --ok: #10b981;
      --ok-bg: rgba(16, 185, 129, 0.14);
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    header.topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--border); background: var(--surface); position: sticky; top: 0; z-index: 20; }
    .topbar-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    header.topbar h1 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.01em; }
    .controls { display: flex; gap: 16px; align-items: center; font-size: 12px; color: var(--muted); flex-shrink: 0; }
    .controls label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; color: var(--text); }
    main { max-width: 1520px; margin: 0 auto; padding: 20px 24px 48px; }

    /* Executive Gate Scorecard */
    .scorecard-banner { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; margin-bottom: 20px; }
    .scorecard-verdict { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 10px; margin-bottom: 14px; border: 1px solid var(--border); }
    .verdict-pass { background: var(--ok-bg); border-color: rgba(16, 185, 129, 0.45); }
    .verdict-fail { background: var(--danger-bg); border-color: rgba(244, 63, 94, 0.5); }
    .verdict-left { display: flex; flex-direction: column; gap: 2px; }
    .verdict-eyebrow { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: var(--muted); }
    .verdict-left strong { font-size: 14px; color: var(--text); }
    .scorecard-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .gate-card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
    .gate-card.card-pass { border-left: 3px solid var(--ok); }
    .gate-card.card-fail { border-left: 3px solid var(--danger); }
    .gate-card.card-neutral { border-left: 3px solid var(--muted); }
    .gate-card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .gate-title { font-size: 12px; font-weight: 700; color: var(--text); }
    .gate-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; }
    .gate-metrics > div { display: flex; justify-content: space-between; align-items: baseline; font-size: 11px; color: var(--muted); border-top: 1px solid rgba(51, 65, 85, 0.45); padding-top: 4px; }
    .gate-metrics strong { color: var(--text); font-size: 12px; font-variant-numeric: tabular-nums; }
    .gate-pill { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; flex-shrink: 0; }
    .pill-pass { background: var(--ok); color: #052e16; }
    .pill-fail { background: var(--danger); color: #fff; }
    .pill-neutral { background: #334155; color: #cbd5e1; }

    /* Comparison Columns */
    .platform-block { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; margin-bottom: 24px; }
    .platform-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .platform-header h2 { margin: 0; font-size: 15px; color: var(--accent); }
    .layout-tag { font-size: 11px; color: var(--muted); background: var(--panel); border: 1px solid var(--border); padding: 2px 8px; border-radius: 6px; }
    .compare-grid { display: grid; gap: 14px; }
    .compare-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .compare-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    @media (max-width: 1120px) { .compare-grid.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 820px) { .compare-grid.cols-3, .compare-grid.cols-4 { grid-template-columns: 1fr; } }
    .compare-col { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .compare-col h3 { margin: 0; font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .shot-stage { position: relative; width: 100%; border-radius: 8px; overflow: hidden; background: #fff; border: 1px solid rgba(148, 163, 184, 0.2); }
    .shot-stage img { display: block; width: 100%; height: auto; }
    .anomaly-box { position: absolute; border: 2px solid var(--danger); background: rgba(244, 63, 94, 0.2); pointer-events: auto; }
    .anomaly-box span { position: absolute; top: 0; left: 0; background: var(--danger); color: #fff; font-size: 10px; padding: 1px 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    body.hide-overlays .anomaly-box { display: none; }
    .meta-bar { display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 11px; color: var(--muted); align-items: center; }
    .metric-chip { background: rgba(30, 41, 59, 0.85); border: 1px solid var(--border); border-radius: 5px; padding: 2px 6px; color: var(--muted); }
    .metric-chip strong { color: var(--text); font-variant-numeric: tabular-nums; }
    .heatmap-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; color: var(--muted); align-items: center; }
    .heatmap-legend span { display: inline-flex; align-items: center; gap: 5px; }
    .swatch-drift { display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: #f43f5e; }
    .swatch-masked { display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: #60b9f5; }
    .badge-ok { color: var(--ok); font-weight: 700; }
    .badge-fail { color: var(--danger); font-weight: 700; }
    .diag-list { margin: 0; padding-left: 16px; font-size: 11px; color: var(--muted); }
    .panel-empty { padding: 24px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 8px; font-size: 12px; }
    .banner-pass { padding: 12px 16px; background: var(--ok-bg); border: 1px solid rgba(16, 185, 129, 0.5); border-radius: 10px; color: #a7f3d0; margin-bottom: 20px; font-size: 13px; font-weight: 600; }

    /* Violations Table */
    .violations-section { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; margin-bottom: 20px; overflow-x: auto; }
    .violations-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
    .violations-section h2 { margin: 0; font-size: 15px; }
    .violations-counts { display: flex; gap: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { color: var(--muted); font-weight: 600; white-space: nowrap; }
    .tier-badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700; white-space: nowrap; }
    .tier-l1 { background: rgba(168, 85, 247, 0.22); color: #d8b4fe; border: 1px solid rgba(168, 85, 247, 0.4); }
    .tier-l2 { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.4); }
    .tier-l3 { background: rgba(244, 63, 94, 0.2); color: #fda4af; border: 1px solid rgba(244, 63, 94, 0.4); }
    .tier-taro { background: rgba(245, 158, 11, 0.2); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.4); }
    .tier-motion { background: rgba(192, 132, 252, 0.2); color: #e9d5ff; border: 1px solid rgba(192, 132, 252, 0.45); }
    .sev-blocker { background: var(--danger); color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; white-space: nowrap; }
    .sev-warning { background: var(--warn); color: #111827; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; white-space: nowrap; }
    td.col-gate, td.col-sev, td.col-rule, td.col-scenario, td.col-loc { white-space: nowrap; }
    td.col-rule code, td.col-loc code { white-space: nowrap; word-break: normal; }
    td.col-measured, td.col-fix { min-width: 220px; word-break: break-word; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; word-break: break-word; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-left">
      <h1>${escapeHtml(input.title)}</h1>
      ${headerPill}
    </div>
    <div class="controls">
      <label><input type="checkbox" id="toggle-overlays" checked /> Show Anomaly Overlays</label>
      <span>Generated: ${new Date().toISOString()}</span>
    </div>
  </header>
  <main>
    ${renderExecutiveScorecard(productionGate, violations)}
    ${platformSections || '<div class="panel-empty">No host snapshots supplied.</div>'}
    ${renderViolationsTable(violations)}
  </main>
  <script>
    document.getElementById('toggle-overlays')?.addEventListener('change', function (e) {
      document.body.classList.toggle('hide-overlays', !e.target.checked);
    });
  </script>
</body>
</html>`;

  writeFileSync(outPath, html, 'utf8');
  return outPath;
}
