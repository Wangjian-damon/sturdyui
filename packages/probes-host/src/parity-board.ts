import {
  ChoreographyParityReportSchema,
  type ChoreographyParityReport,
} from '@sturdyui/protocol';

const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageDataUrl(raw: string): string {
  if (!SAFE_RASTER_DATA_URI_RE.test(raw)) {
    throw new Error('Invalid filmstrip image URI: expected base64 raster data:image/* URI');
  }
  return esc(raw);
}

/**
 * Generates a 100% offline, zero-CDN single-file HTML Choreography Parity &
 * Synchronized Key-Frame Filmstrip report (`sturdyui-parity-report.html`).
 */
export function generateChoreographyParityBoardHtml(
  reportInput: ChoreographyParityReport
): string {
  const r = ChoreographyParityReportSchema.parse(reportInput);
  const statusClass =
    r.status === 'PASS' ? 'pass' : r.status === 'PASS_WITH_GAPS' ? 'warn' : 'fail';

  const chipList = (items: readonly string[], cls: string, emptyLabel: string) =>
    items.length === 0
      ? `<span class="chip muted">${esc(emptyLabel)}</span>`
      : items.map((item) => `<span class="chip ${cls}">${esc(item)}</span>`).join('');

  const filmstripHtml =
    r.filmstripFrames.length === 0
      ? `<p class="empty">Filmstrip capture was disabled for this run.</p>`
      : r.filmstripFrames
          .map(
            (f) => `
      <div class="frame-pair">
        <div class="frame-head">
          <strong>${esc(f.label)}</strong>
          <span>Scroll ${f.progressPct}%</span>
        </div>
        <div class="frame-grid">
          <figure>
            <figcaption>Reference</figcaption>
            <img src="${sanitizeImageDataUrl(f.refDataUrl)}" alt="Reference at ${f.progressPct}%" loading="lazy" />
          </figure>
          <figure>
            <figcaption>Target Implementation</figcaption>
            <img src="${sanitizeImageDataUrl(f.targetDataUrl)}" alt="Target at ${f.progressPct}%" loading="lazy" />
          </figure>
        </div>
      </div>`
          )
          .join('');

  const gapsHtml =
    r.gaps.length === 0
      ? `<div class="gap-ok">Zero choreography parity or scroll-continuity gaps detected.</div>`
      : `<ul class="gap-list">${r.gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>Sturdy UI Choreography Parity Board — ${r.overallCoverageScore}/100</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: light-dark(#f6f8f7, #0d1110);
      --card: light-dark(#ffffff, #161d1a);
      --card2: light-dark(#eef3f0, #1e2724);
      --ink: light-dark(#101814, #f0f6f3);
      --ink2: light-dark(#4d5d55, #9fb0a7);
      --line: light-dark(rgba(16,24,20,0.1), rgba(240,246,243,0.12));
      --pass: #0f9d6e;
      --warn: #d97706;
      --fail: #dc2626;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px clamp(16px, 4vw, 44px) 56px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Noto Sans SC', sans-serif;
      line-height: 1.55;
    }
    .wrap { max-width: 1220px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
    .hero {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
      padding: 24px 28px; border-radius: 22px; background: var(--card); border: 1px solid var(--line);
    }
    .hero h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: -0.02em; }
    .urls { font-family: ui-monospace, Menlo, monospace; font-size: 12px; color: var(--ink2); display: flex; flex-direction: column; gap: 3px; }
    .score-box { display: flex; align-items: center; gap: 14px; }
    .score { font-size: 46px; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -0.04em; }
    .badge { padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: 12px; color: #fff; }
    .badge.pass { background: var(--pass); }
    .badge.warn { background: var(--warn); }
    .badge.fail { background: var(--fail); }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; }
    .card { padding: 20px; border-radius: 20px; background: var(--card); border: 1px solid var(--line); }
    .card h2 { margin: 0 0 12px; font-size: 15px; }
    .kpi-val { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 12px; color: var(--ink2); margin-top: 4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
    .chip { padding: 4px 10px; border-radius: 999px; font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; font-weight: 600; }
    .chip.ok { background: color-mix(in srgb, var(--pass) 16%, transparent); color: var(--pass); }
    .chip.miss { background: color-mix(in srgb, var(--fail) 16%, transparent); color: var(--fail); }
    .chip.extra { background: var(--card2); color: var(--ink2); }
    .chip.muted { background: var(--card2); color: var(--ink2); opacity: 0.7; }
    .gap-ok { padding: 12px 16px; border-radius: 14px; background: color-mix(in srgb, var(--pass) 14%, transparent); color: var(--pass); font-weight: 600; }
    .gap-list { margin: 0; padding-left: 20px; color: var(--warn); font-weight: 600; display: flex; flex-direction: column; gap: 6px; }
    .filmstrip { display: flex; flex-direction: column; gap: 18px; }
    .frame-pair { padding: 16px; border-radius: 18px; background: var(--card2); border: 1px solid var(--line); }
    .frame-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 13px; }
    .frame-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    figure { margin: 0; display: flex; flex-direction: column; gap: 6px; }
    figcaption { font-size: 11.5px; font-weight: 700; color: var(--ink2); text-transform: uppercase; letter-spacing: 0.04em; }
    img { width: 100%; border-radius: 12px; border: 1px solid var(--line); display: block; background: #000; }
    @media (max-width: 760px) { .frame-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <div>
        <h1>Sturdy UI · Choreography Parity &amp; Filmstrip Report</h1>
        <div class="urls">
          <span>REF: ${esc(r.referenceUrl)}</span>
          <span>TGT: ${esc(r.targetUrl)} (${r.viewportPt.width}×${r.viewportPt.height})</span>
        </div>
      </div>
      <div class="score-box">
        <div class="score">${r.overallCoverageScore}</div>
        <span class="badge ${statusClass}">${esc(r.status)}</span>
      </div>
    </section>

    <section class="kpi-grid">
      <div class="card">
        <h2>Rendering Primitives</h2>
        <div class="kpi-val">${r.primitiveCoverage.coveragePct}%</div>
        <div class="kpi-sub">${r.primitiveCoverage.covered.length} covered · ${r.primitiveCoverage.missing.length} missing</div>
      </div>
      <div class="card">
        <h2>Sticky Track Patterns</h2>
        <div class="kpi-val">${r.trackParity.patternCoveragePct}%</div>
        <div class="kpi-sub">Ref ${r.trackParity.referenceTrackCount} tracks → Target ${r.trackParity.targetTrackCount} tracks</div>
      </div>
      <div class="card">
        <h2>Scroll Frame Timing</h2>
        <div class="kpi-val">${r.continuityTelemetry.p50FrameMs}ms / ${r.continuityTelemetry.p95FrameMs}ms</div>
        <div class="kpi-sub">p50 / p95 (${r.continuityTelemetry.framesSampled} frames · ${r.continuityTelemetry.framesOver33ms} &gt;33ms)</div>
      </div>
      <div class="card">
        <h2>Continuity &amp; CLS</h2>
        <div class="kpi-val">${r.continuityTelemetry.continuityScore}/100</div>
        <div class="kpi-sub">CLS ${r.continuityTelemetry.cls} · ${r.continuityTelemetry.hardJumpCount} hard jumps</div>
      </div>
    </section>

    <section class="card">
      <h2>Coverage Matrix</h2>
      <div><strong>Covered Primitives:</strong></div>
      <div class="chips">${chipList(r.primitiveCoverage.covered, 'ok', 'None')}</div>
      <div style="margin-top:12px"><strong>Missing Primitives:</strong></div>
      <div class="chips">${chipList(r.primitiveCoverage.missing, 'miss', 'None — 100% Covered')}</div>
      <div style="margin-top:12px"><strong>Sticky Choreography Patterns Covered:</strong></div>
      <div class="chips">${chipList(r.trackParity.coveredPatterns, 'ok', 'None')}</div>
      <div style="margin-top:12px"><strong>Sticky Patterns Missing:</strong></div>
      <div class="chips">${chipList(r.trackParity.missingPatterns, 'miss', 'None — 100% Covered')}</div>
      <div style="margin-top:12px"><strong>CSS Features:</strong>
        <span class="chip ${r.cssFeatureCoverage.lightDarkMatched ? 'ok' : 'miss'}">light-dark()</span>
        <span class="chip ${r.cssFeatureCoverage.superellipseMatched ? 'ok' : 'miss'}">superellipse</span>
        <span class="chip extra">@property ${r.cssFeatureCoverage.targetRegisteredProps} / ${r.cssFeatureCoverage.referenceRegisteredProps}</span>
      </div>${
        r.interactiveParity
          ? `
      <div style="margin-top:12px"><strong>Interactive State Transitions (${r.interactiveParity.coveragePct}% · Ref ${r.interactiveParity.referenceStateCount} → Target ${r.interactiveParity.targetStateCount}):</strong></div>
      <div class="chips">${
        r.interactiveParity.coveredKinds.length === 0 &&
        r.interactiveParity.missingKinds.length === 0
          ? `<span class="chip muted">None</span>`
          : `${r.interactiveParity.coveredKinds
              .map((item) => `<span class="chip ok">${esc(item)}</span>`)
              .join('')}${r.interactiveParity.missingKinds
              .map((item) => `<span class="chip miss">${esc(item)}</span>`)
              .join('')}`
      }</div>`
          : ''
      }${
        r.gpuParity
          ? `
      <div style="margin-top:12px"><strong>Runtime GPU &amp; 3D Assets:</strong>
        <span class="chip ${
          r.gpuParity.referenceShaderCount === 0 || r.gpuParity.targetShaderCount > 0 ? 'ok' : 'miss'
        }">Shaders ${r.gpuParity.targetShaderCount} / ${r.gpuParity.referenceShaderCount}</span>
        <span class="chip extra">Uniforms ${r.gpuParity.targetUniformCount} / ${r.gpuParity.referenceUniformCount}</span>
        ${
          r.gpuParity.referenceContextKinds.length > 0
            ? `<span class="chip extra">Ref GPU: ${esc(r.gpuParity.referenceContextKinds.join('/'))}</span>`
            : ''
        }
        ${
          r.gpuParity.referenceExternal3dAssets.length > 0
            ? `<span class="chip ${r.gpuParity.targetExternal3dAssets.length > 0 ? 'ok' : 'miss'}">3D Assets ${r.gpuParity.targetExternal3dAssets.length} / ${r.gpuParity.referenceExternal3dAssets.length}</span>`
            : ''
        }
      </div>`
          : ''
      }${
        r.microCraftParity
          ? `
      <div style="margin-top:12px"><strong>Micro-Craft Fidelity (${r.microCraftParity.coveragePct}%):</strong>
        <span class="chip ${r.microCraftParity.fontFullnessMatched ? 'ok' : 'miss'}">Typography Fullness</span>
        <span class="chip ${r.microCraftParity.superellipseCurvatureMatched ? 'ok' : 'miss'}">Superellipse Curvature</span>
        <span class="chip ${r.microCraftParity.motionDelicacyMatched ? 'ok' : 'miss'}">Motion Delicacy</span>
        ${
          r.microCraftParity.targetDampingMs.length > 0
            ? `<span class="chip extra">Inertia τ=${esc(r.microCraftParity.targetDampingMs.join('/'))}ms</span>`
            : ''
        }
      </div>`
          : ''
      }${
        r.ambientDensityParity
          ? `
      <div style="margin-top:12px"><strong>Ambient Background Density (${r.ambientDensityParity.coveragePct}%):</strong>
        <span class="chip ${
          r.ambientDensityParity.referenceAnimatedSvgPaths < 2 ||
          r.ambientDensityParity.svgPathRatioPct >= 75
            ? 'ok'
            : 'miss'
        }">SVG Paths ${r.ambientDensityParity.targetAnimatedSvgPaths} / ${r.ambientDensityParity.referenceAnimatedSvgPaths}</span>
        <span class="chip ${r.ambientDensityParity.accentFlowMatched ? 'ok' : 'miss'}">Accent Flow ${r.ambientDensityParity.targetAccentShifts} / ${r.ambientDensityParity.referenceAccentShifts}</span>
        <span class="chip ${r.ambientDensityParity.organicClipMatched ? 'ok' : 'miss'}">Organic clip-path ${r.ambientDensityParity.targetOrganicClipPaths} / ${r.ambientDensityParity.referenceOrganicClipPaths}</span>
        <span class="chip extra">Mutating Layers ${r.ambientDensityParity.targetScrollMutatingElements} / ${r.ambientDensityParity.referenceScrollMutatingElements}</span>
        <span class="chip extra">Density ${r.ambientDensityParity.targetDensityScore} / ${r.ambientDensityParity.referenceDensityScore}</span>
      </div>`
          : ''
      }
    </section>

    <section class="card">
      <h2>Actionable Gaps</h2>
      ${gapsHtml}
    </section>

    <section class="card">
      <h2>Synchronized Scroll Key-Frame Filmstrip</h2>
      <div class="filmstrip">${filmstripHtml}</div>
    </section>
  </div>
</body>
</html>`;
}
