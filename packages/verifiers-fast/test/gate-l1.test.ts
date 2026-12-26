import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  RuntimeHygieneSummarySchema,
  type DesignIntentDocument,
} from '@sturdyui/protocol';
import { launchHeadlessChromium } from '../src/browser-launcher';
import { auditIntentAlignment } from '../src/intent-alignment-auditor';
import { attachRuntimeHygieneMonitor } from '../src/runtime-hygiene-auditor';

function createSampleIntentDoc(): DesignIntentDocument {
  return DesignIntentDocumentSchema.parse({
    irVersion: '1.0.0',
    sourceMeta: {
      sourceType: 'figma',
      rawReferenceImagePath: 'fixtures/designs/sample-order-detail-ref.png',
      referenceViewportPt: { width: 375, height: 812 },
      quantizeMode: 'strict-system',
    },
    designLanguage: {
      spacingGridUnitPt: 4,
      palette: {
        bgPrimary: '#F7F8FA',
        surfaceCard: '#FFFFFF',
        brandAccent: '#1677FF',
        textPrimary: '#1F2329',
      },
      cornerRadiusScalePt: [4, 8, 12],
      typographyScale: [
        { role: 'heading', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.4 },
        { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.5 },
      ],
    },
    assets: {},
    rootNode: {
      id: 'page-root',
      name: 'OrderPage',
      semanticRole: 'page-root',
      referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
      layout: {
        mode: 'flex-col',
        gapPt: 12,
        paddingPt: [16, 16, 84, 16],
        justify: 'start',
        align: 'stretch',
      },
      style: {
        fillTokenOrHex: 'bgPrimary',
      },
      elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
      children: [
        {
          id: 'order-card',
          name: 'OrderCard',
          semanticRole: 'section-card',
          referenceBoxPt: { x: 16, y: 16, width: 343, height: 120 },
          layout: {
            mode: 'flex-col',
            gapPt: 8,
            paddingPt: [16, 16, 16, 16],
            justify: 'start',
            align: 'stretch',
          },
          style: {
            fillTokenOrHex: '#FFFFFF',
            cornerRadiusPt: [12, 12, 12, 12],
          },
          elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
          children: [
            {
              id: 'card-title',
              name: 'CardTitle',
              semanticRole: 'text-heading',
              referenceBoxPt: { x: 32, y: 32, width: 200, height: 24 },
              layout: {
                mode: 'flex-row',
                gapPt: 0,
                paddingPt: [0, 0, 0, 0],
                justify: 'start',
                align: 'center',
              },
              style: {
                textColorTokenOrHex: 'textPrimary',
                typography: {
                  fontSizePt: 18,
                  fontWeight: 600,
                  lineHeightPt: 25,
                  textAlign: 'left',
                  sampleText: '账单还款详情',
                },
              },
              elasticUX: createDefaultElasticUX(),
              children: [],
            },
            {
              id: 'amount-text',
              name: 'AmountText',
              semanticRole: 'price-metric',
              referenceBoxPt: { x: 32, y: 64, width: 120, height: 22 },
              layout: {
                mode: 'flex-row',
                gapPt: 0,
                paddingPt: [0, 0, 0, 0],
                justify: 'start',
                align: 'center',
              },
              style: {
                textColorTokenOrHex: 'brandAccent',
                typography: {
                  fontSizePt: 16,
                  fontWeight: 700,
                  lineHeightPt: 22,
                  textAlign: 'left',
                  sampleText: '¥ 1,280.00',
                },
              },
              elasticUX: createDefaultElasticUX(),
              children: [],
            },
          ],
        },
        {
          id: 'pay-cta',
          name: 'PayButton',
          semanticRole: 'action-button',
          referenceBoxPt: { x: 16, y: 152, width: 343, height: 44 },
          layout: {
            mode: 'flex-row',
            gapPt: 0,
            paddingPt: [10, 16, 10, 16],
            justify: 'center',
            align: 'center',
          },
          style: {
            fillTokenOrHex: '#0F5CD9',
            textColorTokenOrHex: '#FFFFFF',
            cornerRadiusPt: [999, 999, 999, 999],
            typography: {
              fontSizePt: 16,
              fontWeight: 700,
              lineHeightPt: 22,
              textAlign: 'center',
              sampleText: '立即还款',
            },
          },
          elasticUX: createDefaultElasticUX({
            minTouchTargetPt: { width: 44, height: 44 },
          }),
          children: [],
        },
      ],
    },
  });
}

// Minimal valid 1x1 transparent PNG data URI
const VALID_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('@sturdyui/verifiers-fast Gate L1 auditors', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await launchHeadlessChromium();
  });

  afterAll(async () => {
    await browser.close();
  });

  it('passes Gate L1 intent alignment, WCAG 2.1 contrast, and runtime hygiene on a compliant page', async () => {
    const intentDoc = createSampleIntentDoc();
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const hygiene = attachRuntimeHygieneMonitor(page);

    try {
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #F7F8FA; font-family: -apple-system, sans-serif; }
    main { background: #F7F8FA; padding: 16px; min-height: 100vh; }
    .card { background: #FFFFFF; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
    .title { color: #1F2329; font-size: 18px; font-weight: 600; margin-bottom: 8px; }
    .amount { color: #1677FF; font-size: 16px; font-weight: 700; }
    .cta {
      width: 100%; height: 44px; border: none; border-radius: 22px;
      background: #0F5CD9; color: #FFFFFF; font-size: 16px; font-weight: 700;
    }
    .dark-banner { background: #10141A; color: #FFFFFF; padding: 12px; margin-top: 12px; border-radius: 8px; font-size: 14px; }
  </style>
</head>
<body>
  <main data-sturdy-id="page-root" data-sturdy-loc="src/OrderPage.tsx:10:4">
    <section class="card" data-sturdy-id="order-card" data-sturdy-loc="src/OrderPage.tsx:12:6">
      <h2 class="title" data-sturdy-id="card-title" data-sturdy-loc="src/OrderPage.tsx:13:8">账单还款详情</h2>
      <div class="amount" data-sturdy-id="amount-text" data-sturdy-loc="src/OrderPage.tsx:14:8">¥ 1,280.00</div>
      <img src="${VALID_PNG_DATA_URI}" width="16" height="16" alt="ok" />
    </section>
    <button class="cta" data-sturdy-id="pay-cta" data-sturdy-loc="src/OrderPage.tsx:18:6">立即还款</button>
    <div class="dark-banner"><span>深色容器继承背景对比度通过</span></div>
  </main>
</body>
</html>`);

      const intentResult = await auditIntentAlignment(page, intentDoc, 'BASELINE');
      expect(intentResult.passed).toBe(true);
      expect(intentResult.totalIntentNodes).toBe(5);
      expect(intentResult.matchedIntentNodes).toBe(5);
      expect(intentResult.missingNodeIds).toEqual([]);
      expect(intentResult.violations).toEqual([]);

      const hygieneResult = await hygiene.collect('BASELINE');
      expect(() => RuntimeHygieneSummarySchema.parse(hygieneResult.summary)).not.toThrow();
      expect(hygieneResult.summary.passed).toBe(true);
      expect(hygieneResult.summary.consoleErrorCount).toBe(0);
      expect(hygieneResult.summary.pageErrorCount).toBe(0);
      expect(hygieneResult.summary.brokenImageCount).toBe(0);
      expect(hygieneResult.summary.failedRequestCount).toBe(0);
      expect(hygieneResult.summary.clsScore).toBeLessThanOrEqual(0.05);
      expect(hygieneResult.violations).toEqual([]);
    } finally {
      hygiene.dispose();
      await context.close();
    }
  });

  it('detects missing & hidden intent nodes, CIELAB color drift (warning + blocker), font-size drift, and corner-radius drift', async () => {
    const intentDoc = createSampleIntentDoc();
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    try {
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    /* bgPrimary expects #F7F8FA; #E4E7ED has moderate CIEDE2000 drift (~4..10 -> warning) */
    main { background: #E4E7ED; padding: 16px; min-height: 100vh; }
    /* cornerRadius expects 12px; 2px drifts by 10px (> 3px -> warning) */
    .card { background: #FFFFFF; border-radius: 2px; padding: 16px; }
    /* fontSize expects 18px; 23px drifts by 5px (> 1.5px -> warning) */
    .title { color: #1F2329; font-size: 23px; font-weight: 600; }
    /* Hidden node -> INTENT_NODE_MISSING blocker */
    .hidden-amount { display: none; color: #1677FF; font-size: 16px; font-weight: 700; }
    /* Severe color drift: expects #0F5CD9, actual #D92B2B (CIEDE2000 > 12 -> blocker) */
    .cta {
      width: 100%; height: 44px; border: none; border-radius: 22px;
      background: #D92B2B; color: #FFFFFF; font-size: 16px; font-weight: 700;
    }
  </style>
</head>
<body>
  <main data-sturdy-id="page-root" data-sturdy-loc="src/DriftPage.tsx:5:2">
    <section class="card" data-sturdy-id="order-card" data-sturdy-loc="src/DriftPage.tsx:8:4">
      <h2 class="title" data-sturdy-id="card-title" data-sturdy-loc="src/DriftPage.tsx:9:6">账单还款详情</h2>
      <div class="hidden-amount" data-sturdy-id="amount-text" data-sturdy-loc="src/DriftPage.tsx:10:6">¥ 1,280.00</div>
    </section>
    <!-- pay-cta rendered with severe fill color drift -->
    <button class="cta" data-sturdy-id="pay-cta" data-sturdy-loc="src/DriftPage.tsx:14:4">立即还款</button>
  </main>
</body>
</html>`);

      // Also test completely omitted node by cloning intentDoc with an extra required node
      const extendedIntent: DesignIntentDocument = {
        ...intentDoc,
        rootNode: {
          ...intentDoc.rootNode,
          children: [
            ...intentDoc.rootNode.children,
            {
              id: 'missing-footer',
              name: 'MissingFooter',
              semanticRole: 'sticky-footer',
              referenceBoxPt: { x: 0, y: 744, width: 375, height: 68 },
              layout: {
                mode: 'flex-row',
                gapPt: 8,
                paddingPt: [12, 16, 12, 16],
                justify: 'center',
                align: 'center',
              },
              style: { fillTokenOrHex: '#FFFFFF' },
              elasticUX: createDefaultElasticUX({ pinning: 'fixed-bottom' }),
              children: [],
            },
          ],
        },
      };

      const result = await auditIntentAlignment(page, extendedIntent, 'BASELINE');
      expect(result.passed).toBe(false);
      expect(result.missingNodeIds).toEqual(
        expect.arrayContaining(['amount-text', 'missing-footer'])
      );

      const missingViolations = result.violations.filter(
        (v) => v.ruleId === 'INTENT_NODE_MISSING'
      );
      expect(missingViolations).toHaveLength(2);
      expect(missingViolations.every((v) => v.severity === 'blocker')).toBe(true);

      const rootColorWarn = result.violations.find(
        (v) =>
          v.ruleId === 'INTENT_STYLE_DRIFT' &&
          v.intentNodeId === 'page-root' &&
          v.measuredValue.includes('backgroundColor')
      );
      expect(rootColorWarn?.severity).toBe('warning');
      expect(rootColorWarn?.sourceLoc).toBe('src/DriftPage.tsx:5:2');

      const ctaColorBlocker = result.violations.find(
        (v) =>
          v.ruleId === 'INTENT_STYLE_DRIFT' &&
          v.intentNodeId === 'pay-cta' &&
          v.measuredValue.includes('backgroundColor')
      );
      expect(ctaColorBlocker?.severity).toBe('blocker');
      expect(ctaColorBlocker?.sourceLoc).toBe('src/DriftPage.tsx:14:4');

      const fontDrift = result.violations.find(
        (v) =>
          v.ruleId === 'INTENT_STYLE_DRIFT' &&
          v.intentNodeId === 'card-title' &&
          v.measuredValue.includes('fontSize')
      );
      expect(fontDrift?.severity).toBe('warning');

      const radiusDrift = result.violations.find(
        (v) =>
          v.ruleId === 'INTENT_STYLE_DRIFT' &&
          v.intentNodeId === 'order-card' &&
          v.measuredValue.includes('borderRadius')
      );
      expect(radiusDrift?.severity).toBe('warning');
    } finally {
      await context.close();
    }
  });

  it('enforces WCAG 2.1 contrast thresholds for normal text, large/bold text, and translucent text', async () => {
    const intentDoc = DesignIntentDocumentSchema.parse({
      irVersion: '1.0.0',
      sourceMeta: {
        sourceType: 'figma',
        rawReferenceImagePath: 'ref.png',
        referenceViewportPt: { width: 375, height: 600 },
        quantizeMode: 'strict-system',
      },
      designLanguage: {
        spacingGridUnitPt: 4,
        palette: {},
        cornerRadiusScalePt: [],
        typographyScale: [],
      },
      assets: {},
      rootNode: {
        id: 'wcag-root',
        name: 'WcagPage',
        semanticRole: 'page-root',
        referenceBoxPt: { x: 0, y: 0, width: 375, height: 600 },
        layout: {
          mode: 'flex-col',
          gapPt: 8,
          paddingPt: [16, 16, 16, 16],
          justify: 'start',
          align: 'stretch',
        },
        style: { fillTokenOrHex: '#FFFFFF' },
        elasticUX: createDefaultElasticUX(),
        children: [],
      },
    });

    const context = await browser.newContext({
      viewport: { width: 375, height: 600 },
    });
    const page = await context.newPage();

    try {
      await page.setContent(`<!DOCTYPE html>
<html>
<head><style>
  body, main { background: #FFFFFF; margin: 0; padding: 16px; font-family: sans-serif; }
  /* #CCCCCC on #FFFFFF -> contrast ~1.61 (< 3.0 -> blocker) */
  .severe { color: #CCCCCC; font-size: 14px; font-weight: 400; }
  /* #888888 on #FFFFFF -> contrast ~3.54 (3.0..4.5 on normal 14px -> warning) */
  .borderline { color: #888888; font-size: 14px; font-weight: 400; }
  /* #888888 on #FFFFFF -> contrast ~3.54 on large 18px -> PASS (>= 3.0) */
  .large-ok { color: #888888; font-size: 18px; font-weight: 400; }
  /* #888888 on #FFFFFF -> contrast ~3.54 on bold 14px -> PASS (>= 3.0) */
  .bold-ok { color: #888888; font-size: 14px; font-weight: 700; }
  /* rgba(0, 0, 0, 0.25) over #FFFFFF -> #BFBFBF, contrast ~1.81 (< 3.0 -> blocker) */
  .translucent-bad { color: rgba(0, 0, 0, 0.25); font-size: 14px; font-weight: 400; }
</style></head>
<body>
  <main data-sturdy-id="wcag-root">
    <p class="severe" data-sturdy-id="t-severe" data-sturdy-loc="src/Wcag.tsx:10:4">极低对比度文案</p>
    <p class="borderline" data-sturdy-id="t-warn" data-sturdy-loc="src/Wcag.tsx:11:4">临界对比度普通正文</p>
    <p class="large-ok" data-sturdy-id="t-large" data-sturdy-loc="src/Wcag.tsx:12:4">大号标题合规</p>
    <p class="bold-ok" data-sturdy-id="t-bold" data-sturdy-loc="src/Wcag.tsx:13:4">加粗14pt合规</p>
    <p class="translucent-bad" data-sturdy-id="t-alpha" data-sturdy-loc="src/Wcag.tsx:14:4">半透明低对比度</p>
  </main>
</body>
</html>`);

      const result = await auditIntentAlignment(page, intentDoc, 'BASELINE');
      expect(result.passed).toBe(false);

      const contrastViolations = result.violations.filter(
        (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN'
      );
      expect(contrastViolations).toHaveLength(3);

      const severe = contrastViolations.find((v) => v.intentNodeId === 't-severe');
      expect(severe?.severity).toBe('blocker');
      expect(severe?.sourceLoc).toBe('src/Wcag.tsx:10:4');

      const warn = contrastViolations.find((v) => v.intentNodeId === 't-warn');
      expect(warn?.severity).toBe('warning');
      expect(warn?.sourceLoc).toBe('src/Wcag.tsx:11:4');

      const alphaBad = contrastViolations.find((v) => v.intentNodeId === 't-alpha');
      expect(alphaBad?.severity).toBe('blocker');

      // Large 18px and bold 14px should NOT fail WCAG 3.0 threshold
      expect(contrastViolations.find((v) => v.intentNodeId === 't-large')).toBeUndefined();
      expect(contrastViolations.find((v) => v.intentNodeId === 't-bold')).toBeUndefined();

      // strictWcagAA escalates normal-text 3.0..4.49 contrast failures to blocker
      const strictResult = await auditIntentAlignment(page, intentDoc, 'BASELINE', {
        strictWcagAA: true,
      });
      const strictWarn = strictResult.violations.find(
        (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN' && v.intentNodeId === 't-warn'
      );
      expect(strictWarn?.severity).toBe('blocker');
    } finally {
      await context.close();
    }
  });

  it('captures console.error, uncaught pageerror, HTTP >= 400 assets, broken images, CLS > 0.05, and respects dispose()', async () => {
    const server: Server = createServer((req, res) => {
      if (req.url === '/broken-page') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!DOCTYPE html>
<html>
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:16px;">
  <div id="top-slot"></div>
  <div id="hero" style="height:240px;background:#1677ff;color:#fff;padding:16px;">Hero Content</div>
  <img
    data-sturdy-id="broken-avatar"
    data-sturdy-loc="src/BrokenMedia.tsx:22:6"
    src="/missing-image.png"
    width="48"
    height="48"
    alt="missing"
  />
  <script>
    console.error('Sturdy UI synthetic console error');
    window.__sturdyFetchDone = fetch('/api/broken-endpoint').catch(() => undefined);
    setTimeout(() => {
      throw new Error('Sturdy UI synthetic uncaught pageerror');
    }, 0);
  </script>
</body>
</html>`);
        return;
      }
      if (req.url === '/api/broken-endpoint') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'server failure' }));
        return;
      }
      if (req.url === '/missing-image.png') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const hygiene = attachRuntimeHygieneMonitor(page);

    try {
      await hygiene.ready;
      const pageErrorReceived = page.waitForEvent('pageerror');
      await page.goto(`${baseUrl}/broken-page`, { waitUntil: 'load' });
      await pageErrorReceived;

      // Ensure fetch 500 finished and Chromium has committed initial paint of #hero
      // before injecting the 220px top banner so layout-shift fires deterministically.
      await page.evaluate(async () => {
        const win = window as unknown as { __sturdyFetchDone?: Promise<unknown> };
        if (win.__sturdyFetchDone) {
          await win.__sturdyFetchDone;
        }
        const nextFrame = () =>
          new Promise<void>((resolve) =>
            window.requestAnimationFrame(() => resolve())
          );
        await nextFrame();
        await nextFrame();

        const banner = document.createElement('div');
        banner.style.height = '220px';
        banner.style.background = '#ffeb3b';
        banner.textContent = 'Late Injected Banner';
        document.getElementById('top-slot')?.appendChild(banner);

        await nextFrame();
        await nextFrame();
      });

      const { summary, violations } = await hygiene.collect('BASELINE');
      expect(() => RuntimeHygieneSummarySchema.parse(summary)).not.toThrow();
      expect(summary.passed).toBe(false);
      expect(summary.consoleErrorCount).toBeGreaterThanOrEqual(1);
      expect(summary.pageErrorCount).toBeGreaterThanOrEqual(1);
      expect(summary.brokenImageCount).toBe(1);
      expect(summary.failedRequestCount).toBeGreaterThanOrEqual(2);
      expect(summary.clsScore).toBeGreaterThan(0.05);

      const runtimeErrorViolations = violations.filter(
        (v) => v.ruleId === 'RUNTIME_CONSOLE_OR_PAGE_ERROR'
      );
      expect(runtimeErrorViolations.length).toBeGreaterThanOrEqual(2);
      expect(runtimeErrorViolations.every((v) => v.severity === 'blocker')).toBe(
        true
      );
      expect(
        runtimeErrorViolations.some((v) =>
          v.measuredValue.includes('Sturdy UI synthetic console error')
        )
      ).toBe(true);
      expect(
        runtimeErrorViolations.some((v) =>
          v.measuredValue.includes('Sturdy UI synthetic uncaught pageerror')
        )
      ).toBe(true);

      const brokenMediaViolations = violations.filter(
        (v) => v.ruleId === 'BROKEN_MEDIA_OR_NETWORK_ASSET'
      );
      expect(brokenMediaViolations.length).toBeGreaterThanOrEqual(2);
      expect(brokenMediaViolations.every((v) => v.severity === 'blocker')).toBe(
        true
      );
      const brokenImgViolation = brokenMediaViolations.find(
        (v) => v.intentNodeId === 'broken-avatar'
      );
      expect(brokenImgViolation?.sourceLoc).toBe('src/BrokenMedia.tsx:22:6');

      // CLS > 0.05 must emit an actionable RUNTIME_CLS_EXCEEDED blocker violation
      const clsViolation = violations.find(
        (v) => v.ruleId === 'RUNTIME_CLS_EXCEEDED'
      );
      expect(clsViolation).toBeDefined();
      expect(clsViolation?.severity).toBe('blocker');
      expect(clsViolation?.measuredValue).toContain('CLS=');

      // Verify dispose() stops recording subsequent errors
      const prevConsoleCount = summary.consoleErrorCount;
      hygiene.dispose();
      await page.evaluate(() => {
        console.error('post-dispose error should not be captured');
      });
      const afterDispose = await hygiene.collect('BASELINE');
      expect(afterDispose.summary.consoleErrorCount).toBe(prevConsoleCount);
    } finally {
      hygiene.dispose();
      await context.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('respects brownfield data-sturdy-opaque="true" component boundaries without false INTENT_NODE_MISSING while still auditing inner WCAG contrast', async () => {
    const intentDoc = createSampleIntentDoc();
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    try {
      // Simulate reused brownfield <ActionCard data-sturdy-id="order-card" data-sturdy-opaque="true">:
      // internal descendants `card-title` & `amount-text` do NOT carry data-sturdy-id.
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    main { background: #F7F8FA; padding: 16px; min-height: 100vh; }
    .legacy-card { background: #FFFFFF; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
    .legacy-title { color: #1F2329; font-size: 18px; font-weight: 600; }
    .legacy-low-contrast { color: #CCCCCC; font-size: 14px; }
    .cta {
      width: 100%; height: 44px; border: none; border-radius: 22px;
      background: #0F5CD9; color: #FFFFFF; font-size: 16px; font-weight: 700;
    }
  </style>
</head>
<body>
  <main data-sturdy-id="page-root">
    <div class="legacy-card" data-sturdy-id="order-card" data-sturdy-opaque="true" data-sturdy-loc="src/pages/OrderPage.tsx:7:6">
      <span class="legacy-title">复用老组件内部标题</span>
      <span class="legacy-low-contrast">老组件内部低对比度风险</span>
    </div>
    <button class="cta" data-sturdy-id="pay-cta">立即还款</button>
  </main>
</body>
</html>`);

      const result = await auditIntentAlignment(page, intentDoc, 'BASELINE');
      // Zero missing-node false positives for encapsulated card-title / amount-text!
      expect(result.missingNodeIds).toEqual([]);
      expect(
        result.violations.filter((v) => v.ruleId === 'INTENT_NODE_MISSING')
      ).toHaveLength(0);
      // Inner text contrast is STILL caught!
      expect(
        result.violations.some((v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN')
      ).toBe(true);

      // Also verify programmatic options.opaqueNodeIds works without data-sturdy-opaque in DOM
      await page.evaluate(() => {
        document.querySelector('[data-sturdy-id="order-card"]')?.removeAttribute('data-sturdy-opaque');
      });
      const withoutOption = await auditIntentAlignment(page, intentDoc, 'BASELINE');
      expect(withoutOption.missingNodeIds).toEqual(
        expect.arrayContaining(['card-title', 'amount-text'])
      );
      const withOption = await auditIntentAlignment(page, intentDoc, 'BASELINE', {
        opaqueNodeIds: new Set(['order-card']),
      });
      expect(withOption.missingNodeIds).toEqual([]);
      expect(
        withOption.violations.some((v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN')
      ).toBe(true);
    } finally {
      await context.close();
    }
  });

  it('escalates severe font-size drift & corner-radius collapse to blocker, enforces static copy modes, and respects design-authored muted contrast when non-strict', async () => {
    const baseDoc = createSampleIntentDoc();
    // Author #999999 (2.85:1 on #FFFFFF) explicitly in design intent for caption testing
    const designMutedDoc: DesignIntentDocument = {
      ...baseDoc,
      designLanguage: {
        ...baseDoc.designLanguage,
        palette: {
          ...baseDoc.designLanguage.palette,
          textMuted: '#999999',
        },
      },
      rootNode: {
        ...baseDoc.rootNode,
        children: [
          {
            ...baseDoc.rootNode.children[0]!,
            children: [
              baseDoc.rootNode.children[0]!.children[0]!,
              {
                ...baseDoc.rootNode.children[0]!.children[1]!,
                style: {
                  ...baseDoc.rootNode.children[0]!.children[1]!.style,
                  typography: {
                    ...baseDoc.rootNode.children[0]!.children[1]!.style.typography!,
                    fontSizePt: 30,
                    sampleText: '2,000.60',
                  },
                },
              },
            ],
          },
          baseDoc.rootNode.children[1]!,
        ],
      },
    };

    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    try {
      // 1. Severe font-size shrink (30px -> 22px, 8px >= 6px) + full card corner collapse (12px -> 0px) => both blocker!
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  main { background: #F7F8FA; padding: 16px; min-height: 100vh; }
  .card { background: #FFFFFF; border-radius: 0px; padding: 16px; }
  .title { color: #1F2329; font-size: 18px; font-weight: 600; }
  .amount { color: #1677FF; font-size: 22px; font-weight: 700; }
  .cta { width: 100%; height: 44px; border: none; border-radius: 22px; background: #0F5CD9; color: #FFFFFF; font-size: 16px; font-weight: 700; }
</style></head>
<body>
  <main data-sturdy-id="page-root">
    <section class="card" data-sturdy-id="order-card">
      <h2 class="title" data-sturdy-id="card-title">账单还款详情</h2>
      <div class="amount" data-sturdy-id="amount-text">2,000.60</div>
    </section>
    <button class="cta" data-sturdy-id="pay-cta">立即还款</button>
  </main>
</body></html>`);

      const severeRes = await auditIntentAlignment(page, designMutedDoc, 'BASELINE');
      expect(severeRes.passed).toBe(false);
      const severeFont = severeRes.violations.find(
        (v) => v.intentNodeId === 'amount-text' && v.measuredValue.includes('fontSize')
      );
      expect(severeFont?.severity).toBe('blocker');
      const collapsedRadius = severeRes.violations.find(
        (v) => v.intentNodeId === 'order-card' && v.measuredValue.includes('borderRadius')
      );
      expect(collapsedRadius?.severity).toBe('blocker');

      // 2. Copy check modes + design-authored #999999 muted caption tolerance
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  main { background: #F7F8FA; padding: 16px; min-height: 100vh; }
  .card { background: #FFFFFF; border-radius: 12px; padding: 16px; }
  .title { color: #1F2329; font-size: 18px; font-weight: 600; }
  .amount { color: #1677FF; font-size: 30px; font-weight: 700; }
  .caption { color: #999999; font-size: 12px; }
  .cta { width: 100%; height: 44px; border: none; border-radius: 22px; background: #0F5CD9; color: #FFFFFF; font-size: 16px; font-weight: 700; }
</style></head>
<body>
  <main data-sturdy-id="page-root">
    <section class="card" data-sturdy-id="order-card">
      <h2 class="title" data-sturdy-id="card-title">账单还款详情</h2>
      <div class="amount" data-sturdy-id="amount-text">9,999.00</div>
      <div class="caption">设计稿原生浅灰说明</div>
    </section>
    <button class="cta" data-sturdy-id="pay-cta">立即还款</button>
  </main>
</body></html>`);

      // Non-strict mode + static-labels: #999999 matches design palette textMuted -> warning only (passed=true),
      // and dynamic price-metric "9,999.00" is exempted from static-labels!
      const staticLabelsOk = await auditIntentAlignment(page, designMutedDoc, 'BASELINE', {
        strictWcagAA: false,
        copyCheckMode: 'static-labels',
      });
      expect(staticLabelsOk.passed).toBe(true);
      expect(
        staticLabelsOk.violations.some(
          (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN' && v.severity === 'warning'
        )
      ).toBe(true);

      // strict-all catches corrupted amount "9,999.00" vs expected "2,000.60"!
      const strictCopyFail = await auditIntentAlignment(page, designMutedDoc, 'BASELINE', {
        strictWcagAA: false,
        copyCheckMode: 'strict-all',
      });
      expect(strictCopyFail.passed).toBe(false);
      expect(
        strictCopyFail.violations.some(
          (v) =>
            v.intentNodeId === 'amount-text' &&
            v.severity === 'blocker' &&
            v.measuredValue.includes('9,999.00')
        )
      ).toBe(true);

      // strictWcagAA=true still hard-blocks #999999 (2.85:1 < 4.5:1)!
      const strictWcagFail = await auditIntentAlignment(page, designMutedDoc, 'BASELINE', {
        strictWcagAA: true,
      });
      expect(strictWcagFail.passed).toBe(false);
      expect(
        strictWcagFail.violations.some(
          (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN' && v.severity === 'blocker'
        )
      ).toBe(true);

      // 3. Static-labels catches mutated static heading while ignoring hidden children & SVG <title>,
      //    and exempts dynamic date/currency text on non-price-metric text-body nodes;
      //    meanwhile borderSubtle palette keys, #FFFFFF button text, and <2.2:1 colors NEVER excuse bad contrast!
      const negContrastDoc: DesignIntentDocument = {
        ...baseDoc,
        designLanguage: {
          ...baseDoc.designLanguage,
          palette: {
            ...baseDoc.designLanguage.palette,
            borderSubtle: '#999999', // non-text palette key MUST NOT leak into designAuthoredTextHexes
            textUnreadable: '#CCCCCC', // < 2.2:1 MUST STILL BLOCK
          },
        },
        rootNode: {
          ...baseDoc.rootNode,
          children: [
            {
              ...baseDoc.rootNode.children[0]!,
              children: [
                baseDoc.rootNode.children[0]!.children[0]!,
                {
                  ...baseDoc.rootNode.children[0]!.children[1]!,
                  semanticRole: 'text-body',
                  style: {
                    ...baseDoc.rootNode.children[0]!.children[1]!.style,
                    typography: {
                      ...baseDoc.rootNode.children[0]!.children[1]!.style.typography!,
                      sampleText: '到期日 2026.08.31',
                    },
                  },
                },
              ],
            },
            baseDoc.rootNode.children[1]!,
          ],
        },
      };

      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  main { background: #F7F8FA; padding: 16px; min-height: 100vh; }
  .card { background: #FFFFFF; border-radius: 12px; padding: 16px; }
  .title { color: #1F2329; font-size: 18px; font-weight: 600; }
  .date-body { color: #1677FF; font-size: 16px; font-weight: 700; }
  .leaked-border-gray { color: #999999; font-size: 13px; }
  .white-on-midgray { background: #9E9E9E; color: #FFFFFF; font-size: 13px; padding: 4px; }
  .dark-on-brandblue { background: #0F5CD9; color: #1F2329; font-size: 13px; padding: 4px; }
  .unreadable-gray { color: #CCCCCC; font-size: 13px; }
  .cta { width: 100%; height: 44px; border: none; border-radius: 22px; background: #0F5CD9; color: #FFFFFF; font-size: 16px; font-weight: 700; }
</style></head>
<body>
  <main data-sturdy-id="page-root">
    <section class="card" data-sturdy-id="order-card">
      <h2 class="title" data-sturdy-id="card-title">错误标题文案<span style="display:none">隐藏</span><svg width="20" height="20"><title>svg-title</title><text x="2" y="14">¥</text></svg></h2>
      <div class="date-body" data-sturdy-id="amount-text">到期日 2026.12.24</div>
      <div class="leaked-border-gray">误用边框色做文字</div>
      <div class="white-on-midgray">灰底白字低对比度</div>
      <div class="dark-on-brandblue">深蓝底深黑字低对比度</div>
      <div class="unreadable-gray">不可读浅灰文字</div>
    </section>
    <button class="cta" data-sturdy-id="pay-cta">立即还款</button>
  </main>
</body></html>`);

      const negRes = await auditIntentAlignment(page, negContrastDoc, 'BASELINE', {
        strictWcagAA: false,
        copyCheckMode: 'static-labels',
      });
      expect(negRes.passed).toBe(false);
      // Static heading typo caught (and measuredValue excludes hidden span & svg title!)
      const titleTypo = negRes.violations.find(
        (v) => v.intentNodeId === 'card-title' && v.measuredValue.includes('textContent=')
      );
      expect(titleTypo?.severity).toBe('blocker');
      expect(titleTypo?.measuredValue).toBe('textContent="错误标题文案"');
      // Dynamic date on text-body exempted under static-labels
      expect(
        negRes.violations.some(
          (v) => v.intentNodeId === 'amount-text' && v.measuredValue.includes('textContent=')
        )
      ).toBe(false);
      // All 4 bad contrast texts MUST be blockers (neither borderSubtle, #FFFFFF button text, near-black #1F2329 primary text, nor <2.2:1 #CCCCCC may excuse them!)
      const contrastBlockers = negRes.violations.filter(
        (v) => v.ruleId === 'CONTRAST_OR_SCALE_BROKEN' && v.severity === 'blocker'
      );
      expect(contrastBlockers.some((v) => v.measuredValue.includes('误用边框色做文字'))).toBe(true);
      expect(contrastBlockers.some((v) => v.measuredValue.includes('灰底白字低对比度'))).toBe(true);
      expect(contrastBlockers.some((v) => v.measuredValue.includes('深蓝底深黑字低对比度'))).toBe(true);
      expect(contrastBlockers.some((v) => v.measuredValue.includes('不可读浅灰文字'))).toBe(true);
    } finally {
      await context.close();
    }
  });

  it('catches unintentional small-icon / aspectFit clipping (per-axis ratio) while sparing object-fit:cover and Taro directional crop modes', async () => {
    const context = await browser.newContext({
      viewport: { width: 393, height: 852 },
    });
    const page = await context.newPage();
    const hygiene = attachRuntimeHygieneMonitor(page);

    try {
      await page.setContent(`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { padding: 16px; }
  /* Simulates Taro H5 <image mode="aspectFit"> shifted right inside a centered <button> (40% clipped -> blocker) */
  .clipped-wrap { position: relative; width: 18px; height: 18px; overflow: hidden; }
  .clipped-wrap img { position: absolute; left: 9px; top: 1px; width: 15px; height: 15px; object-fit: contain; }
  /* Wide 200x16 logo with minor 2.5px X overflow (1.25% of width -> warning only, NOT blocker!) */
  .wide-wrap { position: relative; width: 198px; height: 16px; overflow: hidden; margin-top: 8px; }
  .wide-wrap img { position: absolute; left: 0.5px; top: 0; width: 200px; height: 16px; object-fit: contain; }
  /* Clean contain icon */
  .clean-wrap { position: relative; width: 18px; height: 18px; overflow: hidden; }
  .clean-wrap img { display: block; width: 100%; height: 100%; object-fit: contain; }
  /* Intentional cover banner crop & Taro directional crop mode should NOT trigger false positives */
  .cover-wrap { position: relative; width: 120px; height: 60px; overflow: hidden; }
  .cover-wrap img { position: absolute; left: -20px; top: 0; width: 160px; height: 60px; object-fit: cover; }
  taro-image-core.dir-crop { display: block; position: relative; width: 40px; height: 40px; overflow: hidden; }
  taro-image-core.dir-crop img { position: absolute; left: 0; top: 0; width: 120px; height: 120px; }
</style></head>
<body>
  <div class="clipped-wrap">
    <img class="taro-img__mode-aspectfit" data-sturdy-id="copy-icon" src="${VALID_PNG_DATA_URI}" alt="copy" />
  </div>
  <div class="wide-wrap">
    <img class="wide-logo" data-sturdy-id="wide-logo" src="${VALID_PNG_DATA_URI}" alt="logo" />
  </div>
  <div class="clean-wrap">
    <img class="clean-icon" src="${VALID_PNG_DATA_URI}" alt="ok" />
  </div>
  <div class="cover-wrap">
    <img class="hero-cover" src="${VALID_PNG_DATA_URI}" alt="banner" />
  </div>
  <taro-image-core class="dir-crop">
    <img class="taro-img__mode-top" src="${VALID_PNG_DATA_URI}" alt="crop" />
  </taro-image-core>
</body></html>`);

      const { summary, violations } = await hygiene.collect('BASELINE');
      expect(summary.passed).toBe(false);
      expect(summary.clippedImageCount).toBe(2);
      const clipViolations = violations.filter((v) => v.ruleId === 'IMAGE_CONTAINER_CLIP');
      expect(clipViolations).toHaveLength(2);
      const copyClip = clipViolations.find((v) => v.intentNodeId === 'copy-icon');
      expect(copyClip?.severity).toBe('blocker');
      const wideClip = clipViolations.find((v) => v.intentNodeId === 'wide-logo');
      expect(wideClip?.severity).toBe('warning');
    } finally {
      hygiene.dispose();
      await context.close();
    }
  });
});
