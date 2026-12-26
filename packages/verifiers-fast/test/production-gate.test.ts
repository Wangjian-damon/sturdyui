import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  FastLoopReportSchema,
  PixelPerceptualSummarySchema,
  type DesignIntentDocument,
} from '@sturdyui/protocol';
import {
  collectMediaRegionBoxes,
  compareScreenshotsPerceptually,
  launchHeadlessChromium,
  runFastLoopVerification,
} from '../src/index';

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

async function writeSvgAsPng(
  svgMarkup: string,
  outputPath: string
): Promise<string> {
  await sharp(Buffer.from(svgMarkup, 'utf8')).png().toFile(outputPath);
  return outputPath;
}

function buildOrderIntentFixture(): DesignIntentDocument {
  return DesignIntentDocumentSchema.parse({
    irVersion: '1.0.0',
    sourceMeta: {
      sourceType: 'figma',
      rawReferenceImagePath: 'ref.png',
      referenceViewportPt: { width: 375, height: 640 },
      quantizeMode: 'strict-system',
    },
    designLanguage: {
      spacingGridUnitPt: 4,
      palette: {
        bgPrimary: '#F6F7F9',
        surfaceCard: '#FFFFFF',
        brandAccent: '#1677FF',
        textPrimary: '#1F2329',
      },
      cornerRadiusScalePt: [8, 12],
      typographyScale: [
        { role: 'heading', fontSizePt: 16, fontWeight: 700, lineHeightRatio: 1.4 },
      ],
    },
    assets: {},
    rootNode: {
      id: 'page-root',
      name: 'OrderPage',
      semanticRole: 'page-root',
      referenceBoxPt: { x: 0, y: 0, width: 375, height: 640 },
      layout: {
        mode: 'flex-col',
        gapPt: 12,
        paddingPt: [16, 16, 96, 16],
        justify: 'start',
        align: 'stretch',
      },
      style: { fillTokenOrHex: '#F6F7F9' },
      elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
      children: [
        {
          id: 'order-card',
          name: 'OrderCard',
          semanticRole: 'section-card',
          referenceBoxPt: { x: 16, y: 16, width: 343, height: 100 },
          layout: {
            mode: 'flex-row',
            gapPt: 12,
            paddingPt: [16, 16, 16, 16],
            justify: 'space-between',
            align: 'center',
          },
          style: {
            fillTokenOrHex: '#FFFFFF',
            cornerRadiusPt: [12, 12, 12, 12],
          },
          elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
          children: [
            {
              id: 'order-title',
              name: 'OrderTitle',
              semanticRole: 'text-heading',
              referenceBoxPt: { x: 32, y: 32, width: 180, height: 22 },
              layout: {
                mode: 'flex-col',
                gapPt: 0,
                paddingPt: [0, 0, 0, 0],
                justify: 'start',
                align: 'stretch',
              },
              style: {
                textColorTokenOrHex: '#1F2329',
                typography: {
                  fontSizePt: 15,
                  fontWeight: 600,
                  lineHeightPt: 22,
                  textAlign: 'left',
                  sampleText: '优选分期账单',
                },
              },
              elasticUX: createDefaultElasticUX({
                widthPolicy: 'fill-available',
                shrinkPriority: 2,
              }),
              children: [],
            },
            {
              id: 'order-amount',
              name: 'OrderAmount',
              semanticRole: 'price-metric',
              referenceBoxPt: { x: 250, y: 32, width: 90, height: 22 },
              layout: {
                mode: 'flex-col',
                gapPt: 0,
                paddingPt: [0, 0, 0, 0],
                justify: 'start',
                align: 'stretch',
              },
              style: {
                textColorTokenOrHex: '#1677FF',
                typography: {
                  fontSizePt: 16,
                  fontWeight: 700,
                  lineHeightPt: 22,
                  textAlign: 'right',
                  sampleText: '¥ 1,280.00',
                },
              },
              elasticUX: createDefaultElasticUX({
                widthPolicy: 'hug-content',
                shrinkPriority: 0,
              }),
              children: [],
            },
          ],
        },
        {
          id: 'pay-cta',
          name: 'PayButton',
          semanticRole: 'action-button',
          referenceBoxPt: { x: 16, y: 580, width: 343, height: 44 },
          layout: {
            mode: 'flex-row',
            gapPt: 0,
            paddingPt: [0, 16, 0, 16],
            justify: 'center',
            align: 'center',
          },
          style: {
            fillTokenOrHex: '#1677FF',
            cornerRadiusPt: [8, 8, 8, 8],
          },
          elasticUX: createDefaultElasticUX({
            widthPolicy: 'fill-available',
            heightPolicy: 'fixed-pt',
            minTouchTargetPt: { width: 44, height: 44 },
          }),
          children: [],
        },
      ],
    },
  });
}

describe('@sturdyui/verifiers-fast M7 4-Tier Production Quality Gate', () => {
  it('computes SSIM, text-masked structural SSIM, RGB histogram similarity, and diff heatmap PNG cleanly', async () => {
    const dir = createTempDir('sturdyui-m7-pixel-');

    const refSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFFFFF"/>
      <rect x="24" y="28" width="64" height="16" fill="#1F2329"/>
      <rect x="16" y="104" width="128" height="40" rx="8" fill="#1677FF"/>
    </svg>`;

    // Simulated font fallback: ONLY pixels inside the text box (x=24, y=28, w=64, h=16) changed!
    const textOnlyChangedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFFFFF"/>
      <rect x="26" y="30" width="56" height="12" fill="#4E5969"/>
      <rect x="16" y="104" width="128" height="40" rx="8" fill="#1677FF"/>
    </svg>`;

    // Real structural + theme drift OUTSIDE text box (button moved & turned bright orange!)
    const structuralDriftSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#FFF7ED"/>
      <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFEDD5"/>
      <rect x="24" y="28" width="64" height="16" fill="#1F2329"/>
      <rect x="40" y="96" width="104" height="48" rx="0" fill="#EA580C"/>
    </svg>`;

    const refPath = await writeSvgAsPng(refSvg, join(dir, 'ref.png'));
    const textChangedPath = await writeSvgAsPng(
      textOnlyChangedSvg,
      join(dir, 'text-changed.png')
    );
    const driftedPath = await writeSvgAsPng(
      structuralDriftSvg,
      join(dir, 'drifted.png')
    );

    const textMaskBoxesPt = [{ x: 24, y: 28, width: 64, height: 16 }];

    // 1. Text-only change is forgiven by masked SSIM (no false positives!)
    const maskedHeatmapPath = join(dir, 'masked-heatmap.png');
    const maskedRes = await compareScreenshotsPerceptually({
      referenceImagePath: refPath,
      actualScreenshotPath: textChangedPath,
      diffHeatmapOutputPath: maskedHeatmapPath,
      mode: 'design-reference-masked',
      textMaskBoxesPt,
      dpr: 1,
    });

    expect(() => PixelPerceptualSummarySchema.parse(maskedRes.summary)).not.toThrow();
    expect(existsSync(maskedHeatmapPath)).toBe(true);
    expect(maskedRes.summary.maskedSsimScore).toBeDefined();
    expect(maskedRes.summary.maskedSsimScore!).toBeGreaterThan(
      maskedRes.summary.ssimScore
    );
    expect(maskedRes.summary.maskedSsimScore!).toBeGreaterThanOrEqual(0.99);
    expect(maskedRes.summary.passed).toBe(true);
    expect(maskedRes.violations).toHaveLength(0);

    // 2. Real layout/color shift outside text masks IS caught as blocker PIXEL_PERCEPTUAL_DRIFT
    const driftHeatmapPath = join(dir, 'drift-heatmap.png');
    const driftRes = await compareScreenshotsPerceptually({
      referenceImagePath: refPath,
      actualScreenshotPath: driftedPath,
      diffHeatmapOutputPath: driftHeatmapPath,
      mode: 'design-reference-masked',
      textMaskBoxesPt,
      dpr: 1,
    });

    expect(existsSync(driftHeatmapPath)).toBe(true);
    expect(driftRes.summary.passed).toBe(false);
    expect(driftRes.summary.colorSimilarity).toBeLessThan(0.8);
    expect(driftRes.summary.pixelDiffRatio).toBeGreaterThan(0.3);
    expect(driftRes.violations).toHaveLength(1);
    expect(driftRes.violations[0]?.ruleId).toBe('PIXEL_PERCEPTUAL_DRIFT');
    expect(driftRes.violations[0]?.severity).toBe('blocker');

    // 3. Multi-DPR Figma reference alignment: native 1x (160x160) and 3x (480x480) vector refs vs 2x (320x320) actual
    const actual2xSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFFFFF"/>
      <rect x="26" y="30" width="56" height="12" fill="#4E5969"/>
      <rect x="16" y="104" width="128" height="40" rx="8" fill="#1677FF"/>
    </svg>`;
    const ref3xSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFFFFF"/>
      <rect x="24" y="28" width="64" height="16" fill="#1F2329"/>
      <rect x="16" y="104" width="128" height="40" rx="8" fill="#1677FF"/>
    </svg>`;

    const actual2xPath = await writeSvgAsPng(actual2xSvg, join(dir, 'actual-2x.png'));
    const ref3xPath = await writeSvgAsPng(ref3xSvg, join(dir, 'ref-3x.png'));

    const res1x = await compareScreenshotsPerceptually({
      referenceImagePath: refPath, // 1x (160x160)
      actualScreenshotPath: actual2xPath, // 2x (320x320)
      mode: 'design-reference-masked',
      textMaskBoxesPt,
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
    });
    expect(res1x.summary.passed).toBe(true);
    expect(res1x.summary.maskedSsimScore!).toBeGreaterThan(
      res1x.summary.ssimScore + 0.02
    );
    expect(res1x.summary.maskedSsimScore!).toBeGreaterThanOrEqual(0.97);

    // Without viewportPt, fallback maskScale = dpr * scaleFromActualToRef must match identically
    const res1xFallback = await compareScreenshotsPerceptually({
      referenceImagePath: refPath,
      actualScreenshotPath: actual2xPath,
      mode: 'design-reference-masked',
      textMaskBoxesPt,
      dpr: 2,
    });
    expect(res1xFallback.summary.maskedSsimScore).toBe(res1x.summary.maskedSsimScore);

    const res3x = await compareScreenshotsPerceptually({
      referenceImagePath: ref3xPath, // 3x (480x480)
      actualScreenshotPath: actual2xPath, // 2x (320x320)
      mode: 'design-reference-masked',
      textMaskBoxesPt,
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
    });
    expect(res3x.summary.passed).toBe(true);
    expect(res3x.summary.maskedSsimScore!).toBeGreaterThan(
      res3x.summary.ssimScore + 0.02
    );
    expect(res3x.summary.maskedSsimScore!).toBeGreaterThanOrEqual(0.96);

    // 4. Shift-tolerant localized media-region SSIM defeats whole-page area dilution:
    //    A small 32x32 media icon swapped (~4% area) keeps global SSIM high (>0.92),
    //    yet localized mediaRegionBoxesPt catches the swapped icon while tolerating a 2px shift!
    const iconBaseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="12" y="12" width="136" height="136" rx="8" fill="#FFFFFF"/>
      <rect x="20" y="20" width="32" height="32" rx="6" fill="#EDF3FF"/>
      <circle cx="36" cy="36" r="10" fill="#1677FF"/>
      <rect x="30" y="34" width="12" height="4" fill="#FFFFFF"/>
    </svg>`;
    const iconShifted2pxSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="12" y="12" width="136" height="136" rx="8" fill="#FFFFFF"/>
      <rect x="22" y="21" width="32" height="32" rx="6" fill="#EDF3FF"/>
      <circle cx="38" cy="37" r="10" fill="#1677FF"/>
      <rect x="32" y="35" width="12" height="4" fill="#FFFFFF"/>
    </svg>`;
    const iconSwappedWrongSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="12" y="12" width="136" height="136" rx="8" fill="#FFFFFF"/>
      <rect x="20" y="20" width="32" height="32" rx="6" fill="#1F2329"/>
      <rect x="22" y="22" width="28" height="12" fill="#FFFFFF"/>
      <rect x="22" y="38" width="28" height="10" fill="#DF3020"/>
    </svg>`;

    const iconRefPath = await writeSvgAsPng(iconBaseSvg, join(dir, 'icon-ref.png'));
    const iconShiftPath = await writeSvgAsPng(iconShifted2pxSvg, join(dir, 'icon-shift.png'));
    const iconWrongPath = await writeSvgAsPng(iconSwappedWrongSvg, join(dir, 'icon-wrong.png'));

    const mediaRegions = [
      {
        selector: 'img.entry-tile',
        sourceLoc: 'src/Home.vue:106',
        label: '借据详情',
        boxPt: { x: 20, y: 20, width: 32, height: 32 },
      },
    ];

    const shiftedOk = await compareScreenshotsPerceptually({
      referenceImagePath: iconRefPath,
      actualScreenshotPath: iconShiftPath,
      mode: 'design-reference-masked',
      mediaRegionBoxesPt: mediaRegions,
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
    });
    expect(shiftedOk.summary.passed).toBe(true);
    expect(shiftedOk.summary.worstRegionSsimScore!).toBeGreaterThanOrEqual(0.85);

    const swappedCaught = await compareScreenshotsPerceptually({
      referenceImagePath: iconRefPath,
      actualScreenshotPath: iconWrongPath,
      mode: 'design-reference-masked',
      mediaRegionBoxesPt: mediaRegions,
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
    });
    // Even though whole-page SSIM stays high due to small icon area, localized region SSIM blocks it!
    expect(swappedCaught.summary.ssimScore).toBeGreaterThan(0.9);
    expect(swappedCaught.summary.passed).toBe(false);
    expect(swappedCaught.summary.worstRegionSsimScore!).toBeLessThan(0.65);
    expect(
      swappedCaught.violations.some(
        (v) =>
          v.ruleId === 'PIXEL_PERCEPTUAL_DRIFT' &&
          v.severity === 'blocker' &&
          v.selector === 'img.entry-tile'
      )
    ).toBe(true);

    // 5. Odd maxShiftPx (e.g. 414pt viewport vs 750px ref -> maskScale=1.8116 -> maxShiftPx=7)
    //    MUST probe (0, 0) cleanly so a pixel-identical crisp 1px-stroke icon scores 1.0000,
    //    AND ±1pt shift at 2x DPR (maxShiftPx=8) must be refined accurately!
    const crispIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="750" height="750" viewBox="0 0 414 414">
      <rect width="414" height="414" fill="#FFFFFF"/>
      <rect x="40" y="40" width="32" height="32" fill="none" stroke="#1F2329" stroke-width="1"/>
      <line x1="44" y1="50" x2="68" y2="50" stroke="#1677FF" stroke-width="1"/>
      <line x1="44" y1="60" x2="64" y2="60" stroke="#1677FF" stroke-width="1"/>
    </svg>`;
    const crispIconPath = await writeSvgAsPng(crispIconSvg, join(dir, 'crisp-750.png'));
    const oddShiftZeroOk = await compareScreenshotsPerceptually({
      referenceImagePath: crispIconPath,
      actualScreenshotPath: crispIconPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 414, height: 414 }, // maskScale=750/414=1.8116 -> maxShiftPx=7 (odd!)
      mediaRegionBoxesPt: [
        { selector: 'img.crisp', boxPt: { x: 40, y: 40, width: 32, height: 32 } },
      ],
    });
    expect(oddShiftZeroOk.summary.passed).toBe(true);
    expect(oddShiftZeroOk.summary.worstRegionSsimScore).toBe(1);

    // ±1pt (2px at 2x DPR, maxShiftPx=8) shift on crisp icon must still be tolerated cleanly
    const iconShift1ptSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#F6F7F9"/>
      <rect x="12" y="12" width="136" height="136" rx="8" fill="#FFFFFF"/>
      <rect x="21" y="21" width="32" height="32" rx="6" fill="#EDF3FF"/>
      <circle cx="37" cy="37" r="10" fill="#1677FF"/>
      <rect x="31" y="35" width="12" height="4" fill="#FFFFFF"/>
    </svg>`;
    const iconShift1ptPath = await writeSvgAsPng(iconShift1ptSvg, join(dir, 'icon-shift-1pt.png'));
    const shift1ptOk = await compareScreenshotsPerceptually({
      referenceImagePath: iconRefPath,
      actualScreenshotPath: iconShift1ptPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 160, height: 160 }, // maskScale=2 -> maxShiftPx=8
      dpr: 2,
      mediaRegionBoxesPt: mediaRegions,
    });
    expect(shift1ptOk.summary.passed).toBe(true);
    expect(shift1ptOk.summary.worstRegionSsimScore!).toBeGreaterThanOrEqual(0.95);

    // Odd-pixel shift (1px in physical 2x space = 0.5pt at maxShiftPx=8, NOT on coarse step-2 grid)
    // proves the ±1px local refinement loop recovers near-1.0 SSIM cleanly!
    const crisp1pxBaseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">
      <rect width="320" height="320" fill="#FFFFFF"/>
      <rect x="40" y="40" width="64" height="64" fill="none" stroke="#1F2329" stroke-width="2"/>
      <rect x="52" y="54" width="40" height="2" fill="#1677FF"/>
      <rect x="52" y="66" width="32" height="2" fill="#1677FF"/>
      <rect x="52" y="78" width="24" height="2" fill="#1677FF"/>
    </svg>`;
    const crisp1pxShiftedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">
      <rect width="320" height="320" fill="#FFFFFF"/>
      <rect x="41" y="41" width="64" height="64" fill="none" stroke="#1F2329" stroke-width="2"/>
      <rect x="53" y="55" width="40" height="2" fill="#1677FF"/>
      <rect x="53" y="67" width="32" height="2" fill="#1677FF"/>
      <rect x="53" y="79" width="24" height="2" fill="#1677FF"/>
    </svg>`;
    const oddRefPath = await writeSvgAsPng(crisp1pxBaseSvg, join(dir, 'crisp-odd-ref.png'));
    const oddShiftPath = await writeSvgAsPng(crisp1pxShiftedSvg, join(dir, 'crisp-odd-shift.png'));
    const oddPixelShiftOk = await compareScreenshotsPerceptually({
      referenceImagePath: oddRefPath,
      actualScreenshotPath: oddShiftPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 160, height: 160 }, // maskScale=2 -> maxShiftPx=8, coarseStep=2 -> +1px requires refinement!
      dpr: 2,
      mediaRegionBoxesPt: [
        { selector: 'img.crisp-odd', boxPt: { x: 20, y: 20, width: 32, height: 32 } },
      ],
    });
    expect(oddPixelShiftOk.summary.passed).toBe(true);
    expect(oddPixelShiftOk.summary.worstRegionSsimScore!).toBeGreaterThanOrEqual(0.96);

    // 6. Direct Playwright test for collectMediaRegionBoxes edge cases:
    //    negative-edge clamping, opacity:0 ancestor skip, scrolled fullPage:false viewport coords,
    //    AND wide/short brand wordmarks (140x18pt >= 576pt²) vs tiny inline glyphs (20x20pt) / hairlines (100x6pt)
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const mediaBrowser = await launchHeadlessChromium();
    try {
      const mCtx = await mediaBrowser.newContext({ viewport: { width: 320, height: 200 } });
      const mPage = await mCtx.newPage();
      await mPage.setContent(`<!DOCTYPE html><html><head><style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { height: 600px; position: relative; }
        .above { position: absolute; top: 10px; left: 10px; width: 40px; height: 40px; }
        .edge-bleed { position: absolute; top: 230px; left: -10px; width: 44px; height: 40px; }
        .brand-logo { position: absolute; top: 290px; left: 40px; width: 140px; height: 18px; }
        .tiny-glyph { position: absolute; top: 320px; left: 40px; width: 20px; height: 20px; }
        .thin-divider { position: absolute; top: 350px; left: 40px; width: 120px; height: 6px; }
        .hidden-wrap { opacity: 0; position: absolute; top: 230px; left: 100px; }
        .hidden-wrap img { width: 40px; height: 40px; }
      </style></head><body>
        <img class="above" src="${tinyPng}" alt="above-fold" />
        <img class="edge-bleed" src="${tinyPng}" alt="bleed" />
        <img class="brand-logo" src="${tinyPng}" alt="brand-wordmark" />
        <img class="tiny-glyph" src="${tinyPng}" alt="copy-glyph" />
        <img class="thin-divider" src="${tinyPng}" alt="hairline" />
        <div class="hidden-wrap"><img class="in-hidden" src="${tinyPng}" alt="hidden" /></div>
      </body></html>`);

      await mPage.evaluate(() => window.scrollTo(0, 200));
      const vpBoxes = await collectMediaRegionBoxes(mPage, { fullPage: false });
      expect(vpBoxes.map((b) => b.label)).toEqual(['bleed', 'brand-wordmark']);
      // Negative left (-10) clamped to 0 AND width reduced from 44 -> 34; viewport y = 230 - 200 = 30
      expect(vpBoxes[0]?.boxPt).toEqual({ x: 0, y: 30, width: 34, height: 40 });
      expect(vpBoxes[1]?.boxPt).toEqual({ x: 40, y: 90, width: 140, height: 18 });
    } finally {
      await mediaBrowser.close();
    }

    // 7. Wide brand logo rendered with an opaque #F8F8F8 white-box sticker over #C2DDFF sky
    //    MUST be caught as blocker PIXEL_PERCEPTUAL_DRIFT via shift-aligned meanRgbDelta
    //    even when luminance SSIM stays artificially high, while transparent logo passes cleanly!
    const logoTransparentSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#C2DDFF"/>
      <circle cx="24" cy="39" r="7" fill="#D9001B"/>
      <rect x="36" y="34" width="110" height="4" fill="#111111"/>
      <rect x="36" y="41" width="96" height="3" fill="#111111"/>
    </svg>`;
    const logoWhiteStickerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
      <rect width="160" height="160" fill="#C2DDFF"/>
      <rect x="10" y="30" width="140" height="18" fill="#F8F8F8"/>
      <circle cx="24" cy="39" r="7" fill="#D9001B"/>
      <rect x="36" y="34" width="110" height="4" fill="#111111"/>
      <rect x="36" y="41" width="96" height="3" fill="#111111"/>
    </svg>`;
    const logoRefPath = await writeSvgAsPng(logoTransparentSvg, join(dir, 'logo-ref.png'));
    const logoStickerPath = await writeSvgAsPng(logoWhiteStickerSvg, join(dir, 'logo-sticker.png'));
    const logoRegions = [
      {
        selector: 'img.c01-hero__logo',
        label: 'brand-wordmark',
        boxPt: { x: 10, y: 30, width: 140, height: 18 },
      },
    ];

    const transparentLogoOk = await compareScreenshotsPerceptually({
      referenceImagePath: logoRefPath,
      actualScreenshotPath: logoRefPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
      mediaRegionBoxesPt: logoRegions,
    });
    expect(transparentLogoOk.summary.passed).toBe(true);
    expect(transparentLogoOk.violations).toHaveLength(0);

    const stickerLogoCaught = await compareScreenshotsPerceptually({
      referenceImagePath: logoRefPath,
      actualScreenshotPath: logoStickerPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 160, height: 160 },
      dpr: 2,
      mediaRegionBoxesPt: logoRegions,
    });
    expect(stickerLogoCaught.summary.passed).toBe(false);
    // Luminance SSIM stays high (>= 0.65) on white-over-sky-blue, proving meanRgbDelta caught the opaque sticker!
    expect(stickerLogoCaught.summary.worstRegionSsimScore!).toBeGreaterThanOrEqual(0.65);
    expect(
      stickerLogoCaught.violations.some(
        (v) =>
          v.ruleId === 'PIXEL_PERCEPTUAL_DRIFT' &&
          v.severity === 'blocker' &&
          v.selector === 'img.c01-hero__logo' &&
          v.measuredValue.includes('meanRgbDelta=') &&
          v.suggestedFixHint.includes('transparent background')
      )
    ).toBe(true);

    // 8. Reference chrome crop (`referenceCropPt`) + actual crop (`actualCropPt`):
    //    Simulates a 375x812pt @2x (750x1624) Figma screenshot carrying an 88pt native top nav bar
    //    and 34pt bottom home indicator compared against a 375x690pt @2x (750x1380) H5 screenshot.
    const fullPhoneRefSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 160 200">
      <rect x="0" y="0" width="160" height="30" fill="#000000"/>
      <rect x="0" y="30" width="160" height="150" fill="#F6F7F9"/>
      <rect x="16" y="46" width="128" height="60" rx="8" fill="#FFFFFF"/>
      <rect x="28" y="62" width="40" height="28" fill="#1677FF"/>
      <rect x="0" y="180" width="160" height="20" fill="#111111"/>
    </svg>`;
    const h5ContentOnlySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="300" viewBox="0 0 160 150">
      <rect x="0" y="0" width="160" height="150" fill="#F6F7F9"/>
      <rect x="16" y="16" width="128" height="60" rx="8" fill="#FFFFFF"/>
      <rect x="28" y="32" width="40" height="28" fill="#1677FF"/>
    </svg>`;
    const phoneRefPath = await writeSvgAsPng(fullPhoneRefSvg, join(dir, 'phone-ref.png'));
    const h5OnlyPath = await writeSvgAsPng(h5ContentOnlySvg, join(dir, 'h5-only.png'));

    const croppedPass = await compareScreenshotsPerceptually({
      referenceImagePath: phoneRefPath,
      actualScreenshotPath: h5OnlyPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 160, height: 150 },
      referenceCropPt: { top: 30, bottom: 20 },
      mediaRegionBoxesPt: [
        { selector: 'img.hero-card', boxPt: { x: 28, y: 32, width: 40, height: 28 } },
      ],
      dpr: 2,
    });
    expect(croppedPass.summary.passed).toBe(true);
    expect(croppedPass.summary.ssimScore).toBeGreaterThanOrEqual(0.99);
    expect(croppedPass.summary.worstRegionSsimScore).toBeGreaterThanOrEqual(0.99);

    // Invalid crop exceeding image dimensions throws descriptive error
    await expect(
      compareScreenshotsPerceptually({
        referenceImagePath: phoneRefPath,
        actualScreenshotPath: h5OnlyPath,
        mode: 'design-reference-masked',
        viewportPt: { width: 160, height: 150 },
        referenceCropPt: { top: 150, bottom: 100 },
        dpr: 2,
      })
    ).rejects.toThrow(/Invalid referenceCropPt/);

    // 9. Combined `actualCropPt` + `referenceCropPt` (including horizontal insets & shifted DOM boxes):
    //    Actual screenshot is 180x180pt @2x (360x360px) with 10pt left/right + 15pt top/bottom chrome,
    //    compared against a 160x150pt content region cropped from a 200x200pt @2x (400x400px) reference
    //    with 20pt left/right + 25pt top/bottom chrome.
    const combinedRefSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 200 200">
      <rect width="200" height="200" fill="#111111"/>
      <rect x="20" y="25" width="160" height="150" fill="#F6F7F9"/>
      <rect x="36" y="45" width="48" height="32" fill="#1677FF"/>
      <rect x="36" y="95" width="60" height="16" fill="#1F2329"/>
    </svg>`;
    const combinedActSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 180 180">
      <rect width="180" height="180" fill="#DF3020"/>
      <rect x="10" y="15" width="160" height="150" fill="#F6F7F9"/>
      <rect x="26" y="35" width="48" height="32" fill="#1677FF"/>
      <rect x="26" y="85" width="56" height="12" fill="#64748B"/>
    </svg>`;
    const combinedRefPath = await writeSvgAsPng(combinedRefSvg, join(dir, 'combined-ref.png'));
    const combinedActPath = await writeSvgAsPng(combinedActSvg, join(dir, 'combined-act.png'));

    const combinedCropOk = await compareScreenshotsPerceptually({
      referenceImagePath: combinedRefPath,
      actualScreenshotPath: combinedActPath,
      mode: 'design-reference-masked',
      viewportPt: { width: 180, height: 180 },
      referenceCropPt: { left: 20, right: 20, top: 25, bottom: 25 },
      actualCropPt: { left: 10, right: 10, top: 15, bottom: 15 },
      // Uncropped DOM coordinates in 180x180 viewport -> shifted by (-10, -15) cleanly
      textMaskBoxesPt: [{ x: 26, y: 85, width: 60, height: 16 }],
      mediaRegionBoxesPt: [
        { selector: 'img.shifted-card', boxPt: { x: 26, y: 35, width: 48, height: 32 } },
      ],
      dpr: 2,
    });
    expect(combinedCropOk.summary.passed).toBe(true);
    expect(combinedCropOk.summary.maskedSsimScore!).toBeGreaterThanOrEqual(0.99);
    expect(combinedCropOk.summary.worstRegionSsimScore!).toBeGreaterThanOrEqual(0.99);

    // Invalid actualCropPt exceeding viewport width throws descriptive error
    await expect(
      compareScreenshotsPerceptually({
        referenceImagePath: combinedRefPath,
        actualScreenshotPath: combinedActPath,
        mode: 'design-reference-masked',
        viewportPt: { width: 180, height: 180 },
        actualCropPt: { left: 100, right: 100 },
        dpr: 2,
      })
    ).rejects.toThrow(/Invalid actualCropPt/);

    // 10. SPA redirect wait (`waitForUrlIncludes` + `settleWaitMs`) in runFastLoopVerification
    const spaRedirectHtml = join(dir, 'spa-redirect.html');
    writeFileSync(
      spaRedirectHtml,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #FFFFFF; color: #111111; padding: 16px; }
      </style></head><body>
        <div id="app">Loading...</div>
        <script>
          setTimeout(() => {
            window.location.hash = '#/ready-view';
            setTimeout(() => {
              document.getElementById('app').innerHTML = '<main style="padding:12px;">SPA Mounted OK</main>';
            }, 60);
          }, 80);
        </script>
      </body></html>`,
      'utf8'
    );
    const spaReport = await runFastLoopVerification({
      targetUrlOrFilePath: spaRedirectHtml,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      waitForUrlIncludes: '#/ready-view',
      settleWaitMs: 180,
    });
    expect(spaReport.passed).toBe(true);
    expect(spaReport.finalGeometryScore).toBe(100);

    // 11. Fast headless gate mode: shared `browser` reuse + `emitDiffHeatmap: false`
    //     Must run full L3 pixel math identically, leave caller browser open, and emit NO heatmap PNG!
    const sharedBrowser = await launchHeadlessChromium();
    try {
      const fastNoHeatmapDir = join(dir, 'fast-no-heatmap');
      const fastRefSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 160 160">
        <rect width="160" height="160" fill="#F6F7F9"/>
        <rect x="16" y="16" width="128" height="72" rx="8" fill="#FFFFFF"/>
        <rect x="16" y="104" width="128" height="40" rx="8" fill="#1677FF"/>
      </svg>`;
      const fastRefPath = await writeSvgAsPng(fastRefSvg, join(dir, 'fast-ref.png'));
      const fastHtmlPath = join(dir, 'fast-match.html');
      writeFileSync(
        fastHtmlPath,
        `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { width: 160px; height: 160px; background: #F6F7F9; position: relative; }
          .card { position: absolute; left: 16px; top: 16px; width: 128px; height: 72px; border-radius: 8px; background: #FFFFFF; }
          .cta { position: absolute; left: 16px; top: 104px; width: 128px; height: 40px; border-radius: 8px; background: #1677FF; }
        </style></head><body><div class="card"></div><div class="cta"></div></body></html>`,
        'utf8'
      );

      const r1 = await runFastLoopVerification({
        targetUrlOrFilePath: fastHtmlPath,
        scenarios: ['BASELINE'],
        viewportPt: { width: 160, height: 160 },
        browser: sharedBrowser,
        referenceImagePath: fastRefPath,
        pixelDiffOutputDir: fastNoHeatmapDir,
        emitDiffHeatmap: false,
      });
      expect(r1.passed).toBe(true);
      expect(r1.productionGate?.pixelPerceptual?.ssimScore).toBeGreaterThanOrEqual(0.98);
      expect(r1.productionGate?.pixelPerceptual?.diffHeatmapPath).toBeUndefined();
      expect(existsSync(join(fastNoHeatmapDir, 'diff-heatmap.png'))).toBe(false);
      // Shared browser remains connected for subsequent scenes (not closed by runFastLoopVerification)
      expect(sharedBrowser.isConnected()).toBe(true);

      // Ephemeral zero-disk-artifact mode (no pixelDiffOutputDir + emitDiffHeatmap: false):
      // MUST omit deleted temp actualScreenshotPath and leave zero sturdyui-pixel-diff-* leftovers in tmpdir()
      const beforeTmpDirs = new Set(
        readdirSync(tmpdir()).filter((n) => n.startsWith('sturdyui-pixel-diff-'))
      );
      const r2 = await runFastLoopVerification({
        targetUrlOrFilePath: fastHtmlPath,
        scenarios: ['BASELINE'],
        viewportPt: { width: 160, height: 160 },
        browser: sharedBrowser,
        referenceImagePath: fastRefPath,
        emitDiffHeatmap: false,
      });
      expect(r2.passed).toBe(true);
      expect(r2.productionGate?.pixelPerceptual?.diffHeatmapPath).toBeUndefined();
      expect(r2.productionGate?.pixelPerceptual?.actualScreenshotPath).toBeUndefined();
      const afterTmpDirs = readdirSync(tmpdir()).filter(
        (n) => n.startsWith('sturdyui-pixel-diff-') && !beforeTmpDirs.has(n)
      );
      expect(afterTmpDirs).toHaveLength(0);
    } finally {
      await sharedBrowser.close();
    }
  });

  it('passes unified Gate L1 + L2 + L3 on compliant elastic page and blocks broken page with L1/L2/L3 diagnostics', async () => {
    const dir = createTempDir('sturdyui-m7-gate-e2e-');
    const intentDoc = buildOrderIntentFixture();

    const passHtmlPath = join(dir, 'pass.html');
    writeFileSync(
      passHtmlPath,
      `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #F6F7F9; font-family: -apple-system, sans-serif; }
    .root { min-height: 640px; padding: 16px 16px 96px 16px; background: #F6F7F9; display: flex; flex-direction: column; gap: 12px; }
    .card { background: #FFFFFF; border-radius: 12px; padding: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .title { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 600; color: #1F2329; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .amount { flex-shrink: 0; white-space: nowrap; font-size: 16px; font-weight: 700; color: #1677FF; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; height: 68px; background: #FFFFFF; padding: 12px 16px; }
    .cta { width: 100%; height: 44px; background: #1677FF; border: none; border-radius: 8px; color: #FFFFFF; font-size: 16px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="root" data-sturdy-id="page-root" data-sturdy-loc="src/Order.tsx:10:4">
    <section class="card" data-sturdy-id="order-card" data-sturdy-loc="src/Order.tsx:12:6">
      <div class="title" data-sturdy-id="order-title" data-sturdy-loc="src/Order.tsx:13:8">优选分期账单</div>
      <div class="amount" data-sturdy-id="order-amount" data-sturdy-loc="src/Order.tsx:14:8">¥ 1,280.00</div>
    </section>
    <footer class="footer">
      <button type="button" class="cta" data-sturdy-id="pay-cta" data-sturdy-loc="src/Order.tsx:18:6">立即还款</button>
    </footer>
  </div>
</body>
</html>`,
      'utf8'
    );

    // Render clean reference screenshot matching the PASS page
    const refPngPath = join(dir, 'reference.png');
    const browser = await launchHeadlessChromium();
    try {
      const ctx = await browser.newContext({
        viewport: { width: 375, height: 640 },
        deviceScaleFactor: 2,
      });
      const page = await ctx.newPage();
      await page.goto(`file://${passHtmlPath}`, { waitUntil: 'load' });
      await page.screenshot({ path: refPngPath, fullPage: false });
    } finally {
      await browser.close();
    }

    // 1. PASS verdict across all 3 runtime gates
    const passReport = await runFastLoopVerification({
      targetUrlOrFilePath: passHtmlPath,
      intentDoc,
      viewportPt: { width: 375, height: 640 },
      referenceImagePath: refPngPath,
      pixelDiffOutputDir: join(dir, 'diff-pass'),
      pixelMode: 'design-reference-masked',
    });

    expect(() => FastLoopReportSchema.parse(passReport)).not.toThrow();
    expect(passReport.passed).toBe(true);
    expect(passReport.finalGeometryScore).toBe(100);
    expect(passReport.violations).toHaveLength(0);
    expect(passReport.productionGate?.overallPassed).toBe(true);
    expect(passReport.productionGate?.intentAlignmentPassed).toBe(true);
    expect(passReport.productionGate?.geometryPassed).toBe(true);
    expect(passReport.productionGate?.runtimeHygiene?.passed).toBe(true);
    expect(passReport.productionGate?.pixelPerceptual?.passed).toBe(true);
    expect(
      existsSync(passReport.productionGate?.pixelPerceptual?.diffHeatmapPath ?? '')
    ).toBe(true);

    // 2. FAIL verdict catching L1 (missing node, color drift, WCAG contrast, console error, broken img),
    //    L2 (collision + footer occlusion), and L3 (pixel drift heatmap) simultaneously!
    const failHtmlPath = join(dir, 'fail.html');
    writeFileSync(
      failHtmlPath,
      `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #FFF7ED; font-family: -apple-system, sans-serif; }
    .root { min-height: 760px; padding: 16px 16px 0 16px; background: #FFF7ED; }
    .card { background: #FFEDD5; border-radius: 0; padding: 16px; display: flex; }
    .title { width: 220px; font-size: 20px; font-weight: 600; color: #1F2329; }
    .collide { margin-left: -40px; background: #F97316; color: #FFFFFF; padding: 4px 8px; }
    .low-contrast { background: #FFFFFF; color: #D8DCE3; font-size: 13px; padding: 12px; margin-top: 12px; }
    .tall-block { height: 560px; display: flex; flex-direction: column; justify-content: flex-end; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; height: 68px; background: #FFFFFF; padding: 12px 16px; }
    .cta { width: 100%; height: 44px; background: #EA580C; border: none; border-radius: 0; color: #FFFFFF; font-size: 16px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="root" data-sturdy-id="page-root" data-sturdy-loc="src/Broken.tsx:8:4">
    <section class="card" data-sturdy-id="order-card" data-sturdy-loc="src/Broken.tsx:10:6">
      <div class="title" data-sturdy-id="order-title" data-sturdy-loc="src/Broken.tsx:11:8">优选分期账单</div>
      <div class="collide" data-sturdy-loc="src/Broken.tsx:12:8">重叠标签</div>
    </section>
    <!-- Missing data-sturdy-id="order-amount" -->
    <div class="low-contrast" data-sturdy-loc="src/Broken.tsx:16:6">低对比度不可读提示文本</div>
    <img src="./missing-logo.png" alt="missing" width="24" height="24" data-sturdy-loc="src/Broken.tsx:17:6" />
    <div class="tall-block">
      <button type="button" data-sturdy-id="occluded-btn" data-sturdy-loc="src/Broken.tsx:20:8" style="height:44px;">被遮挡按钮</button>
    </div>
    <footer class="footer">
      <button type="button" class="cta" data-sturdy-id="pay-cta" data-sturdy-loc="src/Broken.tsx:24:6">立即还款</button>
    </footer>
  </div>
  <script>console.error('Broken order runtime failure');</script>
</body>
</html>`,
      'utf8'
    );

    const failReport = await runFastLoopVerification({
      targetUrlOrFilePath: failHtmlPath,
      intentDoc,
      scenarios: ['BASELINE', 'LONG_3X_STRESS'],
      viewportPt: { width: 375, height: 640 },
      referenceImagePath: refPngPath,
      pixelDiffOutputDir: join(dir, 'diff-fail'),
      pixelMode: 'design-reference-masked',
    });

    expect(() => FastLoopReportSchema.parse(failReport)).not.toThrow();
    expect(failReport.passed).toBe(false);
    expect(failReport.productionGate?.overallPassed).toBe(false);
    expect(failReport.productionGate?.intentAlignmentPassed).toBe(false);
    expect(failReport.productionGate?.geometryPassed).toBe(false);
    expect(failReport.productionGate?.runtimeHygiene?.passed).toBe(false);
    expect(failReport.productionGate?.pixelPerceptual?.passed).toBe(false);

    const ruleIds = new Set(failReport.violations.map((v) => v.ruleId));
    expect(ruleIds.has('INTENT_NODE_MISSING')).toBe(true);
    expect(ruleIds.has('INTENT_STYLE_DRIFT')).toBe(true);
    expect(ruleIds.has('CONTRAST_OR_SCALE_BROKEN')).toBe(true);
    expect(ruleIds.has('RUNTIME_CONSOLE_OR_PAGE_ERROR')).toBe(true);
    expect(ruleIds.has('BROKEN_MEDIA_OR_NETWORK_ASSET')).toBe(true);
    expect(ruleIds.has('AABB_SIBLING_COLLISION')).toBe(true);
    expect(ruleIds.has('FIXED_FOOTER_OCCLUSION')).toBe(true);
    expect(ruleIds.has('PIXEL_PERCEPTUAL_DRIFT')).toBe(true);
    expect(
      existsSync(failReport.productionGate?.pixelPerceptual?.diffHeatmapPath ?? '')
    ).toBe(true);
  });

  it('keeps Gate L1/L3 snapshots and PNG artifacts locked 1:1 with winning ratchet outcome across VLM accept, VLM rollback, and degraded max-rounds-exit', async () => {
    const dir = createTempDir('sturdyui-m7-ratchet-consistency-');
    const intentDoc = buildOrderIntentFixture();

    const makePage = (opts: {
      bg: string;
      cardBg: string;
      ctaBg: string;
      undersizedIconBtns?: boolean;
      collide?: boolean;
      consoleErr?: boolean;
    }) => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: ${opts.bg}; font-family: -apple-system, sans-serif; }
    .root { min-height: 640px; padding: 16px 16px 96px 16px; background: ${opts.bg}; display: flex; flex-direction: column; gap: 12px; }
    .card { background: ${opts.cardBg}; border-radius: 12px; padding: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .title { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 600; color: #1F2329; }
    .amount { flex-shrink: 0; white-space: nowrap; font-size: 16px; font-weight: 700; color: #1677FF; ${opts.collide ? 'margin-left: -120px;' : ''} }
    .tiny-btn { width: 20px; height: 20px; border: none; background: transparent; padding: 0; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; height: 68px; background: #FFFFFF; padding: 12px 16px; }
    .cta { width: 100%; height: 44px; background: ${opts.ctaBg}; border: none; border-radius: 8px; color: #FFFFFF; font-size: 16px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="root" data-sturdy-id="page-root">
    <section class="card" data-sturdy-id="order-card">
      <div class="title" data-sturdy-id="order-title">优选分期账单</div>
      <div class="amount" data-sturdy-id="order-amount">¥ 1,280.00</div>
      ${opts.undersizedIconBtns ? '<button type="button" class="tiny-btn" aria-label="help-1"></button><button type="button" class="tiny-btn" aria-label="help-2"></button>' : ''}
    </section>
    <footer class="footer">
      <button type="button" class="cta" data-sturdy-id="pay-cta">立即还款</button>
    </footer>
  </div>
  ${opts.consoleErr ? "<script>console.error('regressed-candidate-console-error');</script>" : ''}
</body>
</html>`;

    // Clean compliant page matching canonical reference
    const perfectPage = join(dir, 'perfect.html');
    writeFileSync(
      perfectPage,
      makePage({ bg: '#F6F7F9', cardBg: '#FFFFFF', ctaBg: '#1677FF' }),
      'utf8'
    );
    // Clean geometry (G=100) but wrong CTA/bg palette (drifts in Gate L1 & L3)
    const driftedCleanGeoPage = join(dir, 'drifted-clean-geo.html');
    writeFileSync(
      driftedCleanGeoPage,
      makePage({ bg: '#FFF7ED', cardBg: '#FFEDD5', ctaBg: '#EA580C' }),
      'utf8'
    );
    // Regressed geometry (collision blocker) + visual drift + console error
    const regressedPage = join(dir, 'regressed.html');
    writeFileSync(
      regressedPage,
      makePage({
        bg: '#FFF7ED',
        cardBg: '#FFEDD5',
        ctaBg: '#EA580C',
        collide: true,
        consoleErr: true,
      }),
      'utf8'
    );
    // Two undersized 20x20 buttons -> 2 warnings (G=90 < 95 triggers applyGeometryFix) while keeping L1/L3 clean
    const minorWarnPage = join(dir, 'minor-warn.html');
    writeFileSync(
      minorWarnPage,
      makePage({
        bg: '#F6F7F9',
        cardBg: '#FFFFFF',
        ctaBg: '#1677FF',
        undersizedIconBtns: true,
      }),
      'utf8'
    );

    // Render reference PNG from perfectPage
    const refPngPath = join(dir, 'ref-perfect.png');
    const browser = await launchHeadlessChromium();
    try {
      const ctx = await browser.newContext({
        viewport: { width: 375, height: 640 },
        deviceScaleFactor: 2,
      });
      const p = await ctx.newPage();
      await p.goto(`file://${perfectPage}`, { waitUntil: 'load' });
      await p.screenshot({ path: refPngPath, fullPage: false });
    } finally {
      await browser.close();
    }

    // Case A: VLM polish accepted within round 1 (eval 1 pre-polish drifted -> eval 2 post-polish perfect)
    // Must pick eval 2's post-polish L1/L3 snapshot, NOT stale eval 1!
    const acceptDiffDir = join(dir, 'diff-accept');
    const acceptReport = await runFastLoopVerification({
      targetUrlOrFilePath: driftedCleanGeoPage,
      intentDoc,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      referenceImagePath: refPngPath,
      pixelDiffOutputDir: acceptDiffDir,
      maxRatchetRounds: 2,
      applyVlmVisualPolish: async () => perfectPage,
    });
    expect(acceptReport.passed).toBe(true);
    expect(acceptReport.productionGate?.overallPassed).toBe(true);
    expect(acceptReport.productionGate?.intentAlignmentPassed).toBe(true);
    expect(acceptReport.productionGate?.pixelPerceptual?.passed).toBe(true);
    expect(acceptReport.productionGate?.pixelPerceptual?.ssimScore).toBeGreaterThanOrEqual(0.99);
    expect(acceptReport.productionGate?.pixelPerceptual?.diffHeatmapPath).toBe(
      join(acceptDiffDir, 'diff-heatmap.png')
    );
    expect(acceptReport.violations).toHaveLength(0);

    // Case B: VLM polish regresses geometry & rolls back (eval 1 perfect -> eval 2 regressed & rolled back)
    // Must lock eval 1's clean L1/L3 snapshot AND preserve eval 1's actual-baseline.png on disk!
    const rollbackDiffDir = join(dir, 'diff-rollback');
    const rollbackReport = await runFastLoopVerification({
      targetUrlOrFilePath: perfectPage,
      intentDoc,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      referenceImagePath: refPngPath,
      pixelDiffOutputDir: rollbackDiffDir,
      maxRatchetRounds: 2,
      applyVlmVisualPolish: async () => regressedPage,
    });
    expect(rollbackReport.passed).toBe(true);
    expect(rollbackReport.ratchetHistory[0]?.actionTaken).toBe('rolled-back');
    expect(rollbackReport.productionGate?.overallPassed).toBe(true);
    expect(rollbackReport.productionGate?.runtimeHygiene?.consoleErrorCount).toBe(0);
    expect(rollbackReport.productionGate?.pixelPerceptual?.passed).toBe(true);
    expect(rollbackReport.violations).toHaveLength(0);
    // Verify canonical actual-baseline.png on disk matches refPngPath (NOT clobbered by regressedPage!)
    const persistedCheck = await compareScreenshotsPerceptually({
      referenceImagePath: refPngPath,
      actualScreenshotPath: join(rollbackDiffDir, 'actual-baseline.png'),
      mode: 'baseline-regression',
      dpr: 2,
    });
    expect(persistedCheck.summary.ssimScore).toBeGreaterThanOrEqual(0.99);

    // Case C: Degraded max-rounds-exit (round 1 two warnings G=90 -> round 2 regressedPage G=75 blocker)
    // Must retain round 1's clean hygiene/pixel snapshot instead of round 2's console errors & pixel drift!
    const maxRoundsDiffDir = join(dir, 'diff-max-rounds');
    let geometryFixCalls = 0;
    const maxRoundsReport = await runFastLoopVerification({
      targetUrlOrFilePath: minorWarnPage,
      intentDoc,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 640 },
      referenceImagePath: refPngPath,
      pixelDiffOutputDir: maxRoundsDiffDir,
      maxRatchetRounds: 2,
      applyGeometryFix: async () => {
        geometryFixCalls += 1;
        return regressedPage;
      },
    });
    expect(geometryFixCalls).toBe(1);
    expect(maxRoundsReport.ratchetHistory).toHaveLength(2);
    expect(maxRoundsReport.ratchetHistory[1]?.actionTaken).toBe('max-rounds-exit');
    expect(maxRoundsReport.finalGeometryScore).toBe(90);
    expect(maxRoundsReport.productionGate?.runtimeHygiene?.consoleErrorCount).toBe(0);
    expect(maxRoundsReport.productionGate?.pixelPerceptual?.passed).toBe(true);
    expect(
      maxRoundsReport.violations.some((v) => v.ruleId === 'RUNTIME_CONSOLE_OR_PAGE_ERROR')
    ).toBe(false);
    expect(
      maxRoundsReport.violations.some((v) => v.ruleId === 'PIXEL_PERCEPTUAL_DRIFT')
    ).toBe(false);
  });
});
