import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import {
  FastLoopReportSchema,
  type InvariantViolation,
} from '@sturdyui/protocol';
import {
  diffAgainstGeometryBaseline,
  GeometryBaselineStore,
  launchHeadlessChromium,
  mutatePayloadForScenario,
  runFastLoopVerification,
  runRatchetConvergence,
} from '../src/index';

function resolveChaosHtmlFixture(): string {
  const fromPkg = resolve(
    process.cwd(),
    '../../fixtures/chaos-html/broken-layout-sample.html'
  );
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures/chaos-html/broken-layout-sample.html');
}

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/verifiers-fast M5 verification', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await launchHeadlessChromium();
  });

  afterAll(async () => {
    await browser?.close();
  });

  it('detects horizontal bleed, sibling AABB collision, footer occlusion, and tiny touch target with exact data-sturdy-loc in Chromium', async () => {
    const brokenFixture = resolveChaosHtmlFixture();
    const report = await runFastLoopVerification({
      targetUrlOrFilePath: brokenFixture,
      scenarios: ['BASELINE', 'LONG_3X_STRESS', 'NARROW_320PT'],
      viewportPt: { width: 375, height: 812 },
      browser,
    });

    expect(() => FastLoopReportSchema.parse(report)).not.toThrow();
    expect(report.passed).toBe(false);
    expect(report.finalGeometryScore).toBeLessThan(95);

    const ruleIds = new Set(report.violations.map((v) => v.ruleId));
    expect(ruleIds.has('HORIZONTAL_VIEWPORT_BLEED')).toBe(true);
    expect(ruleIds.has('AABB_SIBLING_COLLISION')).toBe(true);
    expect(ruleIds.has('FIXED_FOOTER_OCCLUSION')).toBe(true);
    expect(ruleIds.has('TOUCH_TARGET_UNDERSIZED')).toBe(true);

    // Exact source-loc attribution checks
    const collision = report.violations.find(
      (v) => v.ruleId === 'AABB_SIBLING_COLLISION'
    );
    expect(collision?.sourceLoc).toBe('src/pages/BrokenOrder.tsx:24:8');

    const occlusion = report.violations.find(
      (v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION'
    );
    expect(occlusion?.sourceLoc).toBe('src/pages/BrokenOrder.tsx:35:4');
    expect(occlusion?.intentNodeId).toBe('occluded-btn');

    const tinyBtn = report.violations.find(
      (v) => v.ruleId === 'TOUCH_TARGET_UNDERSIZED'
    );
    expect(tinyBtn?.sourceLoc).toBe('src/pages/BrokenOrder.tsx:27:6');
  });

  it('passes all 5 chaos scenarios cleanly on an elastic-compliant HTML page and detects collinearity drift on misaligned cards', async () => {
    const dir = createTempDir('sturdyui-m5-html-');
    const cleanHtmlPath = join(dir, 'clean-elastic.html');
    writeFileSync(
      cleanHtmlPath,
      `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, sans-serif; background: #f7f8fa; padding: 12px 16px 96px 16px; }
    .card { background: #fff; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
    .row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .title { flex: 1 1 auto; min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .price { flex-shrink: 0; white-space: nowrap; font-weight: 700; color: #1677ff; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; padding: 12px 16px; }
    .cta { width: 100%; min-height: 44px; background: #1677ff; color: #fff; border: none; border-radius: 8px; }
  </style>
</head>
<body>
  <section class="card" data-sturdy-id="card-a" data-sturdy-loc="src/Clean.tsx:10:4">
    <div class="row">
      <div class="title" data-sturdy-id="title-a">优选分期消费账单</div>
      <div class="price" data-sturdy-id="price-a">¥ 1,280.00</div>
    </div>
  </section>
  <section class="card" data-sturdy-id="card-b" data-sturdy-loc="src/Clean.tsx:16:4">
    <div class="row">
      <div class="title" data-sturdy-id="title-b">本期应还明细</div>
      <div class="price" data-sturdy-id="price-b">¥ 320.00</div>
    </div>
  </section>
  <footer class="footer" data-sturdy-id="footer">
    <button class="cta">立即还款</button>
  </footer>
</body>
</html>`,
      'utf8'
    );

    const cleanReport = await runFastLoopVerification({
      targetUrlOrFilePath: cleanHtmlPath,
      viewportPt: { width: 375, height: 812 },
      browser,
    });

    expect(cleanReport.passed).toBe(true);
    expect(cleanReport.finalGeometryScore).toBe(100);
    expect(cleanReport.scenariosTested).toHaveLength(5);
    expect(cleanReport.violations).toHaveLength(0);

    // Verify collinearity drift detection (> 1.5px std-dev)
    const driftHtmlPath = join(dir, 'drift.html');
    writeFileSync(
      driftHtmlPath,
      `<!DOCTYPE html>
<html><head><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  section { background: #fff; height: 48px; margin-bottom: 12px; width: 320px; }
</style></head><body>
  <section data-sturdy-id="c1" data-sturdy-loc="src/Drift.tsx:1:2" style="margin-left: 16px;">A</section>
  <section data-sturdy-id="c2" data-sturdy-loc="src/Drift.tsx:2:2" style="margin-left: 24px;">B</section>
  <section data-sturdy-id="c3" data-sturdy-loc="src/Drift.tsx:3:2" style="margin-left: 16px;">C</section>
</body></html>`,
      'utf8'
    );
    const driftReport = await runFastLoopVerification({
      targetUrlOrFilePath: driftHtmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 600 },
      browser,
    });
    const driftViolation = driftReport.violations.find(
      (v) => v.ruleId === 'COLLINEARITY_DRIFT'
    );
    expect(driftViolation).toBeDefined();
    expect(driftViolation?.sourceLoc).toBe('src/Drift.tsx:2:2');
  });

  it('restores text after EMPTY_STATE so LONG_3X_STRESS catches UNHANDLED_TEXT_CLIP and detects RHYTHM_HIERARCHY_INVERTED', async () => {
    const dir = createTempDir('sturdyui-m5-regressions-');
    // Page passes BASELINE/EMPTY_STATE/SHORT_2CHAR, but has nowrap clipped text without ellipsis
    // that ONLY clips when LONG_3X_STRESS expands the restored text node!
    const stressOnlyClipHtml = join(dir, 'stress-clip.html');
    writeFileSync(
      stressOnlyClipHtml,
      `<!DOCTYPE html>
<html><head><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 375px; padding: 12px 16px; background: #f7f8fa; }
  .card { background: #fff; padding: 16px; margin-bottom: 8px; }
  .clip-label { width: 180px; white-space: nowrap; overflow: hidden; }
  .inner-a { margin-bottom: 24px; } /* g_inner=24px > g_outer=8px -> RHYTHM_HIERARCHY_INVERTED */
</style></head><body>
  <section class="card" data-sturdy-id="card-1" data-sturdy-loc="src/Stress.tsx:10:4">
    <div class="clip-label inner-a" data-sturdy-id="clip-only-on-stress" data-sturdy-loc="src/Stress.tsx:11:6">短标题</div>
    <div data-sturdy-id="sub-1">次级说明</div>
  </section>
  <section class="card" data-sturdy-id="card-2" data-sturdy-loc="src/Stress.tsx:14:4">
    <div>第二卡片</div>
  </section>
</body></html>`,
      'utf8'
    );

    // Run default all-5 scenarios in canonical order (BASELINE -> EMPTY_STATE -> SHORT_2CHAR -> LONG_3X_STRESS -> NARROW_320PT)
    const report = await runFastLoopVerification({
      targetUrlOrFilePath: stressOnlyClipHtml,
      viewportPt: { width: 375, height: 812 },
      browser,
    });

    expect(report.scenariosTested).toEqual([
      'BASELINE',
      'EMPTY_STATE',
      'SHORT_2CHAR',
      'LONG_3X_STRESS',
      'NARROW_320PT',
    ]);
    const stressClip = report.violations.find(
      (v) =>
        v.ruleId === 'UNHANDLED_TEXT_CLIP' &&
        v.scenario === 'LONG_3X_STRESS' &&
        v.intentNodeId === 'clip-only-on-stress'
    );
    expect(stressClip).toBeDefined();
    expect(stressClip?.sourceLoc).toBe('src/Stress.tsx:11:6');

    const rhythm = report.violations.find(
      (v) => v.ruleId === 'RHYTHM_HIERARCHY_INVERTED'
    );
    expect(rhythm).toBeDefined();
  });

  it('persists legacy geometry baseline in node:sqlite and catches >2px regressions on untouched nodes', () => {
    const dir = createTempDir('sturdyui-m5-sqlite-');
    const dbPath = join(dir, 'baselines.sqlite');
    const store = new GeometryBaselineStore(dbPath);
    try {
      store.saveBaseline({
        routeId: '/orders/detail',
        capturedAtIso: '2026-12-23T00:00:00.000Z',
        viewportPt: { width: 375, height: 812 },
        nodes: [
          { nodeKey: 'legacy-header', sourceLoc: 'src/Header.tsx:4:2', boxPt: { x: 0, y: 0, width: 375, height: 64 } },
          { nodeKey: 'edited-card', sourceLoc: 'src/Card.tsx:10:2', boxPt: { x: 16, y: 80, width: 343, height: 120 } },
        ],
      });

      const loaded = store.getBaseline('/orders/detail');
      expect(loaded?.nodes).toHaveLength(2);

      const regressions = diffAgainstGeometryBaseline(
        loaded!,
        [
          // Untouched legacy header shifted down by 6px -> regression!
          { nodeKey: 'legacy-header', sourceLoc: 'src/Header.tsx:4:2', boxPt: { x: 0, y: 6, width: 375, height: 64 } },
          // Touched card changed height by 30px -> allowed because in touchedNodeKeys
          { nodeKey: 'edited-card', sourceLoc: 'src/Card.tsx:10:2', boxPt: { x: 16, y: 80, width: 343, height: 150 } },
        ],
        { touchedNodeKeys: new Set(['edited-card']) }
      );

      expect(regressions).toHaveLength(1);
      expect(regressions[0]?.ruleId).toBe('LEGACY_BASELINE_REGRESSION');
      expect(regressions[0]?.intentNodeId).toBe('legacy-header');

      // Missing untouched baseline node must also be flagged as LEGACY_BASELINE_REGRESSION
      const missingRegressions = diffAgainstGeometryBaseline(
        loaded!,
        [
          { nodeKey: 'edited-card', sourceLoc: 'src/Card.tsx:10:2', boxPt: { x: 16, y: 80, width: 343, height: 150 } },
        ],
        { touchedNodeKeys: new Set(['edited-card']) }
      );
      expect(missingRegressions).toHaveLength(1);
      expect(missingRegressions[0]?.measuredValue).toContain('missing');
    } finally {
      store.close();
    }
  });

  it('enforces Ratchet Convergence Iron Law: blocks VLM when G < 95 and rolls back VLM polish on geometry regression', async () => {
    const dir = createTempDir('sturdyui-m5-ratchet-');
    const logDb = join(dir, 'ratchet.sqlite');

    const blockerViolation: InvariantViolation = {
      ruleId: 'AABB_SIBLING_COLLISION',
      severity: 'blocker',
      scenario: 'LONG_3X_STRESS',
      measuredValue: 'overlap=32px^2',
      expectedConstraint: 'overlap<=1px^2',
      suggestedFixHint: 'Add min-w-0',
    };

    let vlmCalls = 0;

    // Scenario A: Round 1 has blocker (G=75) -> VLM MUST NOT be invoked -> geometry fix fixes it (G=100)
    // -> Round 2 invokes VLM polish -> VLM patch introduces regression (G=75) -> MUST roll back to Round 2 clean artifact!
    const result = await runRatchetConvergence({
      initialArtifact: 'v1-broken-geometry',
      maxRounds: 4,
      ratchetLogDbPath: logDb,
      evaluateGeometry: async (artifact) => {
        if (artifact === 'v1-broken-geometry') {
          return { scenariosTested: ['BASELINE', 'LONG_3X_STRESS'], violations: [blockerViolation] };
        }
        if (artifact === 'v2-fixed-geometry') {
          return { scenariosTested: ['BASELINE', 'LONG_3X_STRESS'], violations: [] };
        }
        // v3-vlm-regressed reintroduces collision!
        return { scenariosTested: ['BASELINE', 'LONG_3X_STRESS'], violations: [blockerViolation] };
      },
      applyGeometryFix: async () => 'v2-fixed-geometry',
      applyVlmVisualPolish: async () => {
        vlmCalls += 1;
        return 'v3-vlm-regressed';
      },
    });

    expect(vlmCalls).toBe(1); // Only called AFTER geometry reached 100 in round 2!
    expect(result.rolledBack).toBe(true);
    expect(result.bestArtifact).toBe('v2-fixed-geometry');
    expect(result.report.passed).toBe(true);
    expect(result.report.finalGeometryScore).toBe(100);
    expect(result.report.ratchetHistory).toHaveLength(2);
    expect(result.report.ratchetHistory[0]?.vlmInvoked).toBe(false);
    expect(result.report.ratchetHistory[1]?.vlmInvoked).toBe(true);
    expect(result.report.ratchetHistory[1]?.actionTaken).toBe('rolled-back');

    // Chaos payload mutator quick sanity check
    const mutated = mutatePayloadForScenario(
      { title: '账单', items: [{ name: 'A' }] },
      'EMPTY_STATE'
    );
    expect(mutated.items).toEqual([]);
  });

  it('ignores overlapping SVG vector primitives (<circle>/<rect>) inside <svg> icons during AABB_SIBLING_COLLISION checks', async () => {
    const dir = createTempDir('sturdyui-m5-svg-primitives-');
    const htmlPath = join(dir, 'svg-icon-page.html');
    writeFileSync(
      htmlPath,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #F8F8F8; padding: 16px; }
  .bar { display: flex; align-items: center; justify-content: space-between; background: #FFFFFF; padding: 12px 16px; border-radius: 8px; }
</style></head>
<body>
  <div class="bar">
    <span>优享账单</span>
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="4" width="18" height="14" rx="2" stroke="#000" fill="none" />
      <rect x="5" y="7" width="12" height="8" rx="1" fill="#000" />
      <circle cx="12" cy="11" r="6" stroke="#000" fill="none" />
      <circle cx="12" cy="11" r="2.5" fill="#000" />
    </svg>
  </div>
</body></html>`,
      'utf8'
    );

    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });

    expect(report.passed).toBe(true);
    expect(report.finalGeometryScore).toBe(100);
    expect(
      report.violations.filter((v) => v.ruleId === 'AABB_SIBLING_COLLISION')
    ).toHaveLength(0);

    // Negative check: two overlapping sibling <svg> elements inside an HTML container MUST still be caught!
    const collidingSvgHtmlPath = join(dir, 'colliding-svgs.html');
    writeFileSync(
      collidingSvgHtmlPath,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .row { display: flex; padding: 16px; }
  .overlap { margin-left: -16px; }
</style></head>
<body>
  <div class="row">
    <svg width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" fill="#1677FF" /></svg>
    <svg class="overlap" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" fill="#DF3020" /></svg>
  </div>
</body></html>`,
      'utf8'
    );
    const collidingReport = await runFastLoopVerification({
      targetUrlOrFilePath: collidingSvgHtmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(collidingReport.passed).toBe(false);
    expect(
      collidingReport.violations.some((v) => v.ruleId === 'AABB_SIBLING_COLLISION')
    ).toBe(true);
  });

  it('detects FIXED_FOOTER_OCCLUSION on bottom in-flow <img> content tiles while ignoring aria-hidden decorative backdrops', async () => {
    const dir = createTempDir('sturdyui-m5-img-footer-');
    const tinyPngDataUri =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const occludedImgHtml = join(dir, 'occluded-img.html');
    writeFileSync(
      occludedImgHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { position: relative; min-height: 700px; padding: 16px 16px 0 16px; display: flex; flex-direction: column; justify-content: flex-end; }
  .bg { position: absolute; left: 0; top: 0; width: 100%; height: 700px; pointer-events: none; }
  .tile { width: 160px; height: 70px; display: block; }
  .tabbar { position: fixed; left: 0; right: 0; bottom: 0; height: 84px; background: #FFFFFF; }
</style></head>
<body>
  <div class="page">
    <img class="bg" src="${tinyPngDataUri}" alt="" aria-hidden="true" />
    <img class="tile" src="${tinyPngDataUri}" alt="借据详情" data-sturdy-loc="src/Home.vue:106" />
    <footer class="tabbar">TabBar</footer>
  </div>
</body></html>`,
      'utf8'
    );

    const occludedReport = await runFastLoopVerification({
      targetUrlOrFilePath: occludedImgHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(occludedReport.passed).toBe(false);
    expect(
      occludedReport.violations.some(
        (v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION' && v.severity === 'blocker'
      )
    ).toBe(true);

    // With sufficient bottom clearance, decorative aria-hidden backdrop MUST NOT false-trigger occlusion
    const cleanImgHtml = join(dir, 'clean-img.html');
    writeFileSync(
      cleanImgHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { position: relative; min-height: 700px; padding: 16px 16px 96px 16px; display: flex; flex-direction: column; justify-content: flex-end; }
  .bg { position: absolute; left: 0; top: 0; width: 100%; height: 700px; pointer-events: none; }
  .tile { width: 160px; height: 70px; display: block; }
  .tabbar { position: fixed; left: 0; right: 0; bottom: 0; height: 84px; background: #FFFFFF; }
</style></head>
<body>
  <div class="page">
    <img class="bg" src="${tinyPngDataUri}" alt="" aria-hidden="true" />
    <img class="tile" src="${tinyPngDataUri}" alt="借据详情" data-sturdy-loc="src/Home.vue:106" />
    <footer class="tabbar">TabBar</footer>
  </div>
</body></html>`,
      'utf8'
    );

    const cleanReport = await runFastLoopVerification({
      targetUrlOrFilePath: cleanImgHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(cleanReport.passed).toBe(true);
    expect(
      cleanReport.violations.filter((v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION')
    ).toHaveLength(0);

    // Media inside a position:absolute wrapper (without aria-hidden/pointer-events:none)
    // and media clipped above footer by an overflow:hidden ancestor MUST NOT false-trigger occlusion
    const edgeNonOccludedHtml = join(dir, 'edge-non-occluded.html');
    writeFileSync(
      edgeNonOccludedHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { position: relative; min-height: 700px; padding: 16px 16px 110px 16px; }
  .abs-wrap { position: absolute; left: 0; top: 0; width: 100%; height: 700px; }
  .abs-wrap img { width: 100%; height: 700px; display: block; }
  .clip-box { width: 160px; height: 100px; overflow: hidden; margin-top: 400px; }
  .clip-box img { width: 160px; height: 400px; display: block; }
  .tabbar { position: fixed; left: 0; right: 0; bottom: 0; height: 84px; background: #FFFFFF; }
</style></head>
<body>
  <div class="page">
    <div class="abs-wrap"><img src="${tinyPngDataUri}" alt="wrapper-bg" /></div>
    <div class="clip-box"><img src="${tinyPngDataUri}" alt="clipped-media" /></div>
    <footer class="tabbar">TabBar</footer>
  </div>
</body></html>`,
      'utf8'
    );
    const edgeNonOccludedReport = await runFastLoopVerification({
      targetUrlOrFilePath: edgeNonOccludedHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(edgeNonOccludedReport.passed).toBe(true);
    expect(
      edgeNonOccludedReport.violations.filter((v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION')
    ).toHaveLength(0);

    // Fullscreen fixed modal backdrop (inset: 0) and tall bottom sheet (>35% viewport height)
    // MUST NOT be misclassified as a persistent fixed footer bar!
    const modalSheetHtml = join(dir, 'modal-sheet.html');
    writeFileSync(
      modalSheetHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { padding: 16px; min-height: 640px; }
  .item { padding: 16px; margin-bottom: 12px; background: #FFFFFF; color: #111111; }
  .mask { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.45); display: flex; align-items: flex-end; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; height: 340px; background: #FFFFFF; padding: 20px; }
</style></head>
<body>
  <div class="page">
    <div class="item">背景列表项 1</div>
    <div class="item">背景列表项 2</div>
    <div class="item" style="margin-top: 420px;">底部文案</div>
  </div>
  <div class="mask">
    <div class="sheet" role="dialog" aria-modal="true">登录半屏弹窗</div>
  </div>
</body></html>`,
      'utf8'
    );
    const modalSheetReport = await runFastLoopVerification({
      targetUrlOrFilePath: modalSheetHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(
      modalSheetReport.violations.filter((v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION')
    ).toHaveLength(0);
  });

  it('handles Rule 6 FIXED_FOOTER_OCCLUSION sub-cases: skips short fixed bar inside [role="dialog"], skips translateY(100%) offscreen drawer, and picks min footerRect.top for stacked fixed footers', async () => {
    const dir = createTempDir('sturdyui-m5-footer-subcases-');

    // (a) Short fixed bar (height=60px <= 200px) nested inside [role="dialog"] MUST be skipped
    const dialogFixedBarHtml = join(dir, 'dialog-short-fixed-bar.html');
    writeFileSync(
      dialogFixedBarHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { padding: 16px; min-height: 640px; }
  .bottom-copy { margin-top: 560px; height: 48px; line-height: 48px; }
  .dialog-action-bar { position: fixed; left: 0; right: 0; bottom: 0; height: 60px; background: #FFFFFF; }
</style></head>
<body>
  <div class="page">
    <p class="bottom-copy" data-sturdy-id="bg-bottom-copy">页面最底部正文内容</p>
  </div>
  <div role="dialog" aria-label="确认弹窗">
    <div class="dialog-action-bar" data-sturdy-id="dialog-bar">弹窗底部固定按钮栏</div>
  </div>
</body></html>`,
      'utf8'
    );
    const dialogReport = await runFastLoopVerification({
      targetUrlOrFilePath: dialogFixedBarHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(
      dialogReport.violations.filter((v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION')
    ).toHaveLength(0);

    // (b) Offscreen-below transform: translateY(100%) fixed drawer MUST be skipped
    const offscreenDrawerHtml = join(dir, 'offscreen-drawer.html');
    writeFileSync(
      offscreenDrawerHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { padding: 16px; min-height: 640px; }
  .bottom-copy { margin-top: 560px; height: 48px; line-height: 48px; }
  .hidden-drawer { position: fixed; left: 0; right: 0; bottom: 0; height: 120px; background: #FFFFFF; transform: translateY(100%); }
</style></head>
<body>
  <div class="page">
    <p class="bottom-copy" data-sturdy-id="page-bottom-copy">正常页面底栏文案</p>
  </div>
  <div class="hidden-drawer" data-sturdy-id="offscreen-drawer">收起的底部抽屉</div>
</body></html>`,
      'utf8'
    );
    const offscreenReport = await runFastLoopVerification({
      targetUrlOrFilePath: offscreenDrawerHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(offscreenReport.passed).toBe(true);
    expect(
      offscreenReport.violations.filter((v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION')
    ).toHaveLength(0);

    // (c) Multiple stacked fixed footers MUST pick the minimum footerRect.top
    // Footer #1 (DOM first): bottom: 0, height: 48px -> top=592px (does NOT occlude content at bottom=560px)
    // Footer #2 (DOM second): bottom: 44px, height: 64px -> top=532px (DOES occlude content at bottom=560px)
    const stackedFootersHtml = join(dir, 'stacked-footers.html');
    writeFileSync(
      stackedFootersHtml,
      `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .page { padding: 0 16px 80px 16px; }
  .spacer { height: 600px; }
  .bottom-note { height: 40px; line-height: 40px; }
  .tabbar { position: fixed; left: 0; right: 0; bottom: 0; height: 48px; background: #FFFFFF; }
  .floating-cta { position: fixed; left: 0; right: 0; bottom: 44px; height: 64px; background: #1677FF; color: #FFFFFF; }
</style></head>
<body>
  <div class="page">
    <div class="spacer">主体内容区</div>
    <p class="bottom-note" data-sturdy-id="stacked-occluded-note" data-sturdy-loc="src/Stacked.vue:28:4">被上层吸底栏遮挡的文案</p>
  </div>
  <footer class="tabbar" data-sturdy-id="lower-tabbar">TabBar</footer>
  <div class="floating-cta" data-sturdy-id="upper-cta-bar">立即还款吸底栏</div>
</body></html>`,
      'utf8'
    );
    const stackedReport = await runFastLoopVerification({
      targetUrlOrFilePath: stackedFootersHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      browser,
    });
    expect(stackedReport.passed).toBe(false);
    const occlusion = stackedReport.violations.find(
      (v) => v.ruleId === 'FIXED_FOOTER_OCCLUSION' && v.severity === 'blocker'
    );
    expect(occlusion).toBeDefined();
    expect(occlusion?.intentNodeId).toBe('stacked-occluded-note');
    expect(occlusion?.sourceLoc).toBe('src/Stacked.vue:28:4');
    expect(occlusion?.measuredValue).toContain('footerTop=532.0px');
    expect(occlusion?.boxPt).toBeDefined();
    expect((occlusion?.boxPt?.width ?? 0)).toBeGreaterThan(0);
  });

  it('captures per-scenario 5-state chaos screenshots and populates violation boxPt for Sturdy UI Studio', async () => {
    const dir = createTempDir('sturdyui-studio-shots-');
    const shotsDir = join(dir, 'shots');
    const htmlPath = join(dir, 'collision.html');
    writeFileSync(
      htmlPath,
      `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: sans-serif; padding: 16px; }
  .row { display: flex; align-items: center; }
  .title { width: 280px; flex-shrink: 0; white-space: nowrap; }
  .price { margin-left: -40px; width: 90px; }
</style></head>
<body>
  <div class="row" data-sturdy-loc="src/Row.tsx:10:2">
    <div class="title" data-sturdy-id="row-title">Annual Billing Plan</div>
    <div class="price" data-sturdy-id="row-price" data-sturdy-loc="src/Row.tsx:12:4">$1,200</div>
  </div>
</body></html>`,
      'utf8'
    );

    const captured: Array<{ scenario: string; width: number; path: string }> = [];
    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      viewportPt: { width: 375, height: 640 },
      captureScenarioShotsDir: shotsDir,
      onScenarioCaptured: (info) => {
        captured.push({
          scenario: info.scenario,
          width: info.viewportPt.width,
          path: info.screenshotPath,
        });
      },
      browser,
    });

    expect(captured).toHaveLength(5);
    expect(captured.map((c) => c.scenario)).toEqual([
      'BASELINE',
      'EMPTY_STATE',
      'SHORT_2CHAR',
      'LONG_3X_STRESS',
      'NARROW_320PT',
    ]);
    expect(captured.find((c) => c.scenario === 'NARROW_320PT')?.width).toBe(320);
    for (const c of captured) {
      expect(existsSync(c.path)).toBe(true);
    }

    const collision = report.violations.find(
      (v) => v.ruleId === 'AABB_SIBLING_COLLISION' && v.scenario === 'BASELINE'
    );
    expect(collision).toBeDefined();
    expect(collision?.sourceLoc).toBe('src/Row.tsx:12:4');
    expect(collision?.boxPt).toBeDefined();
    expect(collision?.boxPt?.width).toBeGreaterThan(50);
  });
});
