import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { RawVisualDocumentSchema } from '@sturdyui/protocol';
import {
  AssetRegistry,
  auditAssetTransparency,
  computeHammingDistance,
  cssColorToHex,
  detectScreenshotEdgesAndRegions,
  extractTransparentIconPng,
  ingestDesignSource,
  ingestScreenshot,
  resolveLanhuChromiumExecutable,
  snapBoxToPhysicalEdges,
} from '../src/index';

function resolveFixturesDir(): string {
  const fromPkg = resolve(process.cwd(), '../../fixtures');
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures');
}

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('@sturdyui/ingestors M3 verification', () => {
  it('indexes fixtures/icons/*.svg into node:sqlite and matches rasterized icon via 64-bit dHash', async () => {
    const workDir = createTempDir('sturdyui-m3-registry-');
    const dbPath = join(workDir, 'icons.sqlite');
    const iconsDir = join(resolveFixturesDir(), 'icons');

    const registry = new AssetRegistry(dbPath);
    try {
      const indexed = await registry.indexDirectory(iconsDir);
      expect(indexed.length).toBeGreaterThanOrEqual(4);
      expect(indexed.every((i) => /^[0-9a-f]{16}$/.test(i.dhashHex))).toBe(true);

      // Render check-circle.svg onto a white 32x32 card patch (simulating a screenshot crop)
      const checkSvg = readFileSync(join(iconsDir, 'check-circle.svg'), 'utf8');
      const renderedPng = Buffer.from(
        new Resvg(checkSvg, { fitTo: { mode: 'width', value: 32 } }).render().asPng()
      );
      const cardCrop = await sharp({
        create: { width: 32, height: 32, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
      })
        .composite([{ input: renderedPng, left: 0, top: 0 }])
        .png()
        .toBuffer();

      const match = await registry.matchImageBuffer(cardCrop, { maxHammingDistance: 10 });
      expect(match).not.toBeNull();
      expect(match?.icon.id).toBe('check-circle');
      expect(match?.hammingDistance).toBeLessThanOrEqual(4);
      expect(match?.confidence).toBeGreaterThanOrEqual(0.9);

      // Verify Hamming distance function
      expect(computeHammingDistance('0000000000000000', '000000000000000f')).toBe(4);
    } finally {
      registry.close();
    }
  });

  it('ingests a synthetic UI screenshot with edge snapping, matched library SVG, and unmatched matted PNG', async () => {
    const workDir = createTempDir('sturdyui-m3-screenshot-');
    const dbPath = join(workDir, 'icons.sqlite');
    const assetOutDir = join(workDir, 'assets');
    const iconsDir = join(resolveFixturesDir(), 'icons');

    const registry = new AssetRegistry(dbPath);
    await registry.indexDirectory(iconsDir);
    registry.close();

    // Render known icon (search.svg) and unknown custom badge icon onto a 375x300 UI canvas
    const searchSvg = readFileSync(join(iconsDir, 'search.svg'), 'utf8');
    const searchPng = Buffer.from(
      new Resvg(searchSvg, { fitTo: { mode: 'width', value: 28 } }).render().asPng()
    );

    // Unknown custom asymmetric multi-block badge (not in fixtures/icons)
    const unknownBadgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
      <polygon points="2,24 14,2 26,24" fill="#FF4D4F"/>
      <rect x="11" y="12" width="6" height="9" fill="#FFFFFF"/>
    </svg>`;
    const unknownPng = Buffer.from(
      new Resvg(unknownBadgeSvg, { fitTo: { mode: 'width', value: 28 } }).render().asPng()
    );

    const cardBgSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="375" height="300">
        <rect x="0" y="0" width="375" height="300" fill="#F2F3F5"/>
        <rect x="16" y="20" width="343" height="120" fill="#FFFFFF"/>
        <rect x="16" y="160" width="343" height="100" fill="#FFFFFF"/>
      </svg>`
    );

    const screenshotPath = join(workDir, 'synthetic-ui.png');
    await sharp(cardBgSvg)
      .composite([
        { input: searchPng, left: 32, top: 44 },
        { input: unknownPng, left: 32, top: 184 },
      ])
      .png()
      .toFile(screenshotPath);

    // Verify Stage 1 edge detection + Stage 2 8px physical edge snapping
    const detection = await detectScreenshotEdgesAndRegions(screenshotPath);
    expect(detection.width).toBe(375);
    expect(detection.height).toBe(300);
    // Deliberately jittered candidate box (+4px/-3px) snaps back to exact card edge (16, 20, 343, 120)
    const snapped = snapBoxToPhysicalEdges(
      { x: 20, y: 23, width: 337, height: 115 },
      detection.horizontalEdges,
      detection.verticalEdges,
      8
    );
    expect(snapped.x).toBe(16);
    expect(snapped.y).toBe(20);
    expect(snapped.width).toBe(343);
    expect(snapped.height).toBe(120);

    // Run full screenshot ingest with candidate boxes (simulating Stage 2 VLM/detector boxes)
    const rawDoc = await ingestScreenshot({
      imagePath: screenshotPath,
      iconRegistryDbPath: dbPath,
      assetOutputDir: assetOutDir,
      candidateBoxes: [
        { id: 'card-top', name: 'TopCard', kind: 'container', boxPt: { x: 18, y: 21, width: 340, height: 118 } },
        { id: 'icon-known', name: 'SearchIcon', kind: 'icon', boxPt: { x: 32, y: 44, width: 28, height: 28 } },
        { id: 'card-bottom', name: 'BottomCard', kind: 'container', boxPt: { x: 16, y: 160, width: 343, height: 100 } },
        { id: 'icon-custom', name: 'AlertBadge', kind: 'icon', boxPt: { x: 32, y: 184, width: 28, height: 28 } },
      ],
    });

    expect(() => RawVisualDocumentSchema.parse(rawDoc)).not.toThrow();
    expect(existsSync(join(assetOutDir, 'stage2-ruler-50px-grid.png'))).toBe(true);

    // Known search icon matched standard SVG library via dHash
    const knownAsset = rawDoc.assets['icon-icon-known'];
    expect(knownAsset?.kind).toBe('matched-library-svg');
    expect(knownAsset?.matchedIconName).toBe('Search');
    expect(existsSync(knownAsset!.localPath)).toBe(true);

    // Unknown badge fell back to 4-corner alpha-matted transparent PNG (or vtracer SVG if installed)
    const customAsset = rawDoc.assets['icon-icon-custom'];
    expect(customAsset).toBeDefined();
    expect(['matting-png', 'extracted-svg']).toContain(customAsset?.kind);
    expect(existsSync(customAsset!.localPath)).toBe(true);
    if (customAsset?.kind === 'matting-png') {
      const meta = await sharp(customAsset.localPath).metadata();
      expect(meta.hasAlpha).toBe(true);
    }

    // Verify automatic Stage-1 screenshot ingest via ingestDesignSource (without explicit candidateBoxes)
    const autoDoc = await ingestDesignSource({
      kind: 'screenshot',
      imagePath: screenshotPath,
      iconRegistryDbPath: dbPath,
      assetOutputDir: join(workDir, 'auto-assets'),
    });
    expect(() => RawVisualDocumentSchema.parse(autoDoc)).not.toThrow();
    expect(autoDoc.rootNode.children.length).toBeGreaterThanOrEqual(2);
  });

  it('parses offline Figma REST Node JSON into validated RawVisualDocument with exported vector assets', async () => {
    const workDir = createTempDir('sturdyui-m3-figma-');
    const figmaJsonPath = join(workDir, 'figma-sample.json');
    const assetOutDir = join(workDir, 'figma-assets');

    const figmaRestSample = {
      nodes: {
        '1:2': {
          document: {
            id: '1:2',
            name: 'CheckoutScreen',
            type: 'FRAME',
            absoluteBoundingBox: { x: 100, y: 200, width: 375, height: 812 },
            layoutMode: 'VERTICAL',
            itemSpacing: 12,
            paddingTop: 16,
            paddingRight: 16,
            paddingBottom: 16,
            paddingLeft: 16,
            fills: [{ type: 'SOLID', color: { r: 0.968, g: 0.972, b: 0.98 } }],
            children: [
              {
                id: '1:3',
                name: 'HeaderRow',
                type: 'FRAME',
                absoluteBoundingBox: { x: 116, y: 216, width: 343, height: 44 },
                layoutMode: 'HORIZONTAL',
                primaryAxisAlignItems: 'SPACE_BETWEEN',
                counterAxisAlignItems: 'CENTER',
                children: [
                  {
                    id: '1:4',
                    name: 'TitleText',
                    type: 'TEXT',
                    absoluteBoundingBox: { x: 116, y: 226, width: 120, height: 24 },
                    characters: '确认支付',
                    fills: [{ type: 'SOLID', color: { r: 0.12, g: 0.14, b: 0.16 } }],
                    style: { fontSize: 18, fontWeight: 600, lineHeightPx: 24, textAlignHorizontal: 'LEFT' },
                  },
                  {
                    id: '1:5',
                    name: 'CloseIcon',
                    type: 'VECTOR',
                    absoluteBoundingBox: { x: 435, y: 226, width: 24, height: 24 },
                    strokes: [{ type: 'SOLID', color: { r: 0.12, g: 0.14, b: 0.16 } }],
                  },
                ],
              },
            ],
          },
        },
      },
    };

    writeFileSync(figmaJsonPath, JSON.stringify(figmaRestSample, null, 2), 'utf8');

    const doc = await ingestDesignSource({
      kind: 'figma-json',
      jsonPath: figmaJsonPath,
      referenceImagePath: join(workDir, 'ref.png'),
      assetOutputDir: assetOutDir,
    });

    expect(() => RawVisualDocumentSchema.parse(doc)).not.toThrow();
    expect(doc.sourceType).toBe('figma');
    expect(doc.viewportPt).toEqual({ width: 375, height: 812 });
    expect(doc.rootNode.layoutHint?.direction).toBe('col');
    expect(doc.rootNode.children[0]?.layoutHint?.justify).toBe('space-between');
    expect(doc.rootNode.children[0]?.children[0]?.textPayload?.content).toBe('确认支付');
    const iconNode = doc.rootNode.children[0]?.children[1];
    expect(iconNode?.kind).toBe('icon');
    expect(iconNode?.assetId).toBeDefined();
    expect(existsSync(doc.assets[iconNode!.assetId!]!.localPath)).toBe(true);
  });

  it('parses offline Lanhu annotation HTML snapshot into validated RawVisualDocument', async () => {
    const workDir = createTempDir('sturdyui-m3-lanhu-');
    const snapshotPath = join(workDir, 'lanhu-snapshot.html');
    const assetOutDir = join(workDir, 'lanhu-assets');

    const html = `<!DOCTYPE html>
<html><body>
  <div data-lanhu-canvas data-layer-id="canvas-1" data-layer-name="OrderSpec" style="width: 375px; height: 812px; background-color: #f7f8fa;">
    <section data-layer-id="card-1" data-layer-name="OrderCard" data-layer-kind="container" style="left: 16px; top: 24px; width: 343px; height: 120px; background-color: #ffffff; border-radius: 12px;"></section>
    <p data-layer-id="txt-1" data-layer-name="OrderTitle" data-layer-kind="text" style="left: 32px; top: 40px; width: 200px; height: 24px; color: #1f2329; font-size: 16px; font-weight: 600;">分期账单详情</p>
    <div data-layer-id="ic-1" data-layer-name="CheckIcon" data-layer-kind="icon" style="left: 315px; top: 40px; width: 24px; height: 24px;">
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>
    </div>
  </div>
</body></html>`;

    writeFileSync(snapshotPath, html, 'utf8');

    const doc = await ingestDesignSource({
      kind: 'lanhu',
      urlOrSnapshotPath: snapshotPath,
      assetOutputDir: assetOutDir,
    });

    expect(() => RawVisualDocumentSchema.parse(doc)).not.toThrow();
    expect(doc.sourceType).toBe('lanhu');
    expect(doc.rootNode.children).toHaveLength(1);
    const card = doc.rootNode.children[0]!;
    expect(card.id).toBe('card-1');
    expect(card.children).toHaveLength(2);
    expect(Object.keys(doc.assets)).toHaveLength(1);
    expect(existsSync(Object.values(doc.assets)[0]!.localPath)).toBe(true);

    // Transparent colors must return undefined rather than solid #000000
    expect(cssColorToHex('rgba(0, 0, 0, 0)')).toBeUndefined();
    expect(cssColorToHex('transparent')).toBeUndefined();
    expect(cssColorToHex('rgba(22, 119, 255, 1)')).toBe('#1677FF');
  });

  it('extracts transparent logo PNG with color-decontaminated anti-aliased fringe and safe non-uniform fallback', async () => {
    // 1. Uniform #F8F8F8 logo with solid red mark, solid black bar, and 50% anti-aliased gray fringe
    const w = 24;
    const h = 12;
    const raw = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        // Default uniform #F8F8F8 background
        let r = 248;
        let g = 248;
        let b = 248;
        if (x >= 4 && x <= 7 && y >= 3 && y <= 8) {
          // Solid CITIC red emblem
          r = 217;
          g = 0;
          b = 27;
        } else if (x === 10 && y >= 3 && y <= 8) {
          // 50% anti-aliased black stroke pre-composited onto #F8F8F8 -> (124, 124, 124)
          r = 124;
          g = 124;
          b = 124;
        } else if (x >= 11 && x <= 18 && y >= 3 && y <= 8) {
          // Solid black stroke
          r = 0;
          g = 0;
          b = 0;
        }
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
        raw[idx + 3] = 255;
      }
    }
    const opaqueLogoPng = await sharp(raw, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toBuffer();

    const matted = await extractTransparentIconPng(opaqueLogoPng, { decontaminate: true });
    const outRaw = await sharp(matted.pngBuffer).ensureAlpha().raw().toBuffer();

    // Corner pixel (0,0) -> 100% transparent
    expect(outRaw[3]).toBe(0);
    // Solid red pixel (5,5) -> 100% opaque, vivid red preserved
    const redOff = (5 * w + 5) * 4;
    expect(outRaw[redOff + 3]).toBe(255);
    expect(outRaw[redOff]!).toBeGreaterThanOrEqual(210);
    expect(outRaw[redOff + 1]!).toBeLessThanOrEqual(5);
    // 50% anti-aliased gray fringe (10,5) -> un-premultiplied to dark black with ~50% alpha (zero gray halo!)
    const fringeOff = (5 * w + 10) * 4;
    expect(outRaw[fringeOff]!).toBeLessThanOrEqual(8);
    expect(outRaw[fringeOff + 1]!).toBeLessThanOrEqual(8);
    expect(outRaw[fringeOff + 2]!).toBeLessThanOrEqual(8);
    expect(outRaw[fringeOff + 3]!).toBeGreaterThanOrEqual(120);
    expect(outRaw[fringeOff + 3]!).toBeLessThanOrEqual(136);

    // 2. Idempotency & already-transparent PNG safety: re-running extractTransparentIconPng
    //    on an already-transparent PNG (rgba(0,0,0,0) corners) MUST NOT erase black strokes!
    const secondPassDecontam = await extractTransparentIconPng(matted.pngBuffer, {
      decontaminate: true,
    });
    const secondPassDefault = await extractTransparentIconPng(matted.pngBuffer, 32);
    const secondDecontamRaw = await sharp(secondPassDecontam.pngBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const secondDefaultRaw = await sharp(secondPassDefault.pngBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const blackOff = (5 * w + 14) * 4;
    expect(secondDecontamRaw[blackOff + 3]).toBe(255);
    expect(secondDecontamRaw[redOff + 3]).toBe(255);
    expect(secondDefaultRaw[blackOff + 3]).toBe(255);
    expect(secondDefaultRaw[redOff + 3]).toBe(255);
    expect(secondDecontamRaw[3]).toBe(0);

    // 3. Partial-transparent corners (2 transparent corners, 2 opaque corners) also skip destructive matting
    const partialRaw = Buffer.from(raw);
    partialRaw[3] = 0; // (0,0) transparent
    partialRaw[(w - 1) * 4 + 3] = 0; // (w-1,0) transparent
    const partialPng = await sharp(partialRaw, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toBuffer();
    const partialRes = await extractTransparentIconPng(partialPng, { decontaminate: true });
    const partialOut = await sharp(partialRes.pngBuffer).ensureAlpha().raw().toBuffer();
    expect(partialOut[blackOff + 3]).toBe(255);
    expect(partialOut[redOff + 3]).toBe(255);

    // 4. Non-uniform corners (e.g., red top-left vs blue bottom-right photo) must NOT over-decontaminate
    const photoRaw = Buffer.alloc(16 * 16 * 4);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const idx = (y * 16 + x) * 4;
        photoRaw[idx] = x < 8 ? 220 : 20;
        photoRaw[idx + 1] = 40;
        photoRaw[idx + 2] = x < 8 ? 30 : 220;
        photoRaw[idx + 3] = 255;
      }
    }
    const photoPng = await sharp(photoRaw, { raw: { width: 16, height: 16, channels: 4 } })
      .png()
      .toBuffer();
    const safeRes = await extractTransparentIconPng(photoPng, { decontaminate: true });
    const safeOut = await sharp(safeRes.pngBuffer).ensureAlpha().raw().toBuffer();
    // Corners differ sharply (>18 dist from average), so standard matting preserves vivid foreground pixels opaque
    expect(safeOut[(4 * 16 + 2) * 4 + 3]).toBe(255);
    expect(safeOut[(4 * 16 + 12) * 4 + 3]).toBe(255);
  });

  it('audits project assets directory for opaque solid-background PNG stickers vs transparent PNGs and SVGs', async () => {
    const dir = createTempDir('sturdyui-m3-alpha-audit-');
    // 1. High-risk opaque #F8F8F8 PNG sticker
    await sharp({
      create: { width: 80, height: 20, channels: 4, background: { r: 248, g: 248, b: 248, alpha: 1 } },
    })
      .png()
      .toFile(join(dir, 'logo.png'));
    // 2. Opaque uppercase .PNG with companion .svg (verifies case-insensitive stem match)
    await sharp({
      create: { width: 40, height: 24, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
    })
      .png()
      .toFile(join(dir, 'badge.PNG'));
    writeFileSync(join(dir, 'badge.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/>', 'utf8');
    // 3. Clean transparent PNG
    await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toFile(join(dir, 'clean-icon.png'));
    // 4. Non-uniform-corner opaque PNG (classified as opaque-backdrop, not sticker)
    const gradRaw = Buffer.alloc(16 * 16 * 4);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const off = (y * 16 + x) * 4;
        gradRaw[off] = x < 8 ? 220 : 20;
        gradRaw[off + 1] = 60;
        gradRaw[off + 2] = x < 8 ? 40 : 220;
        gradRaw[off + 3] = 255;
      }
    }
    await sharp(gradRaw, { raw: { width: 16, height: 16, channels: 4 } })
      .png()
      .toFile(join(dir, 'photo-card.png'));
    // 5. Photographic JPEG backdrop
    await sharp({
      create: { width: 100, height: 60, channels: 3, background: { r: 194, g: 221, b: 255 } },
    })
      .jpeg()
      .toFile(join(dir, 'hero-bg.jpg'));
    // 6. Symlink loop & broken symlink must be safely skipped
    symlinkSync(dir, join(dir, 'loop-subdir'));
    symlinkSync(join(dir, 'missing.png'), join(dir, 'broken.png'));

    const audit = await auditAssetTransparency(dir);
    expect(audit.totalAssets).toBe(6);
    expect(audit.rasterPngOrWebpCount).toBe(4);
    expect(audit.opaquePngOrWebpCount).toBe(3);
    expect(audit.highRiskStickerCount).toBe(2);
    expect(audit.svgCount).toBe(1);

    const logoItem = audit.items.find((i) => i.relativePath === 'logo.png');
    expect(logoItem?.risk).toBe('high-risk-opaque-sticker');
    expect(logoItem?.cornerHex).toBe('#F8F8F8');
    expect(logoItem?.transparentPct).toBe(0);

    const badgeItem = audit.items.find((i) => i.relativePath === 'badge.PNG');
    expect(badgeItem?.risk).toBe('high-risk-opaque-sticker');
    expect(badgeItem?.hasCompanionSvg).toBe(true);

    const cleanItem = audit.items.find((i) => i.relativePath === 'clean-icon.png');
    expect(cleanItem?.risk).toBe('transparent-ok');
    expect(cleanItem?.transparentPct).toBe(100);

    const gradItem = audit.items.find((i) => i.relativePath === 'photo-card.png');
    expect(gradItem?.risk).toBe('opaque-backdrop');

    const bgItem = audit.items.find((i) => i.relativePath === 'hero-bg.jpg');
    expect(bgItem?.risk).toBe('opaque-backdrop');

    // Empty dir, non-existent dir, and maxFiles guard
    const emptyDir = join(dir, 'empty-sub');
    mkdirSync(emptyDir);
    const emptyAudit = await auditAssetTransparency(emptyDir);
    expect(emptyAudit.totalAssets).toBe(0);

    await expect(auditAssetTransparency(join(dir, 'does-not-exist'))).rejects.toThrow(
      /does not exist/
    );
    await expect(auditAssetTransparency(dir, { maxFiles: 2 })).rejects.toThrow(
      /maxFiles limit/
    );
  });

  it('resolves Lanhu live Chromium via STURDYUI_CHROMIUM_PATH, Linux chrome-linux64 cache, or system Chrome', () => {
    const envBin = '/opt/intranet/chrome';
    expect(
      resolveLanhuChromiumExecutable({
        env: { STURDYUI_CHROMIUM_PATH: envBin },
        platform: 'linux',
        playwrightDefaultPath: null,
        exists: (p) => p === envBin,
        isExecutable: (p) => p === envBin,
      })
    ).toEqual({ executablePath: envBin, source: 'env' });

    const badEnv = resolveLanhuChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: '/missing/chrome' },
      platform: 'linux',
      playwrightDefaultPath: null,
      exists: () => false,
      isExecutable: () => false,
    });
    expect(badEnv.source).toBe('missing');
    expect(badEnv.envOverrideError).toContain('STURDYUI_CHROMIUM_PATH');

    const cacheRoot = '/opt/pw';
    const linux64Bin = '/opt/pw/chromium-1208/chrome-linux64/chrome';
    expect(
      resolveLanhuChromiumExecutable({
        env: { PLAYWRIGHT_BROWSERS_PATH: cacheRoot },
        platform: 'linux',
        homeDir: '/home/dev',
        playwrightDefaultPath: null,
        exists: (p) => p === cacheRoot || p === linux64Bin,
        isExecutable: (p) => p === linux64Bin,
        readDir: (p) => (p === cacheRoot ? ['chromium-1208'] : []),
      })
    ).toEqual({ executablePath: linux64Bin, source: 'playwright-cache' });

    const sysChrome = '/usr/bin/google-chrome';
    expect(
      resolveLanhuChromiumExecutable({
        env: {},
        platform: 'linux',
        homeDir: '/home/dev',
        playwrightDefaultPath: null,
        exists: (p) => p === sysChrome,
        isExecutable: (p) => p === sysChrome,
        readDir: () => [],
      })
    ).toEqual({ executablePath: sysChrome, source: 'system-browser' });
  });
});
