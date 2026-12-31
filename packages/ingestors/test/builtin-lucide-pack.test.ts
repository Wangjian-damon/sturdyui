import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { RawVisualDocumentSchema } from '@sturdyui/protocol';
import {
  AssetRegistry,
  getBuiltinLucideIconById,
  getBuiltinLucidePackInfo,
  ingestScreenshot,
  listBuiltinLucideIcons,
  matchBuiltinLucideIcon,
  renderBuiltinLucideSvg,
} from '../src/index';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Built-in ISC-licensed Lucide 64-bit dHash icon pack', () => {
  it('ships >= 250 visually distinct precomputed Lucide icons and sanitizes stroke color', () => {
    const info = getBuiltinLucidePackInfo();
    expect(info.pack).toBe('lucide');
    expect(info.license).toBe('ISC');
    expect(info.count).toBeGreaterThanOrEqual(250);

    const icons = listBuiltinLucideIcons();
    expect(icons).toHaveLength(info.count);
    expect(icons.every((icon) => /^[0-9a-f]{16}$/.test(icon.dhashHex))).toBe(true);

    const search = getBuiltinLucideIconById('search');
    expect(search).toBeDefined();
    const safeSvg = renderBuiltinLucideSvg(search!, { strokeColor: '#0F172A', size: 20 });
    expect(safeSvg).toContain('stroke="#0F172A"');
    expect(safeSvg).toContain('width="20"');

    // Malicious strokeColor falls back cleanly to currentColor
    const injectedSvg = renderBuiltinLucideSvg(search!, {
      strokeColor: '" onload="alert(1)',
    });
    expect(injectedSvg).toContain('stroke="currentColor"');
    expect(injectedSvg).not.toContain('onload');
  });

  it('matches rasterized colored Lucide icons in memory without requiring SQLite', async () => {
    for (const iconId of ['search', 'bell', 'shopping-cart', 'settings', 'heart']) {
      const icon = getBuiltinLucideIconById(iconId);
      expect(icon, `Expected built-in icon ${iconId}`).toBeDefined();
      const svg = renderBuiltinLucideSvg(icon!, { strokeColor: '#1E293B', size: 32 });
      const renderedPng = Buffer.from(
        new Resvg(svg, { fitTo: { mode: 'width', value: 32 } }).render().asPng()
      );
      const cardCrop = await sharp({
        create: {
          width: 40,
          height: 40,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        },
      })
        .composite([{ input: renderedPng, left: 4, top: 4 }])
        .png()
        .toBuffer();

      const match = await matchBuiltinLucideIcon(cardCrop);
      expect(match, `Expected dHash match for ${iconId}`).not.toBeNull();
      expect(match?.icon.id).toBe(iconId);
      expect(match?.hammingDistance).toBeLessThanOrEqual(4);
      expect(match?.confidence).toBeGreaterThanOrEqual(0.93);
    }
  });

  it('seeds node:sqlite AssetRegistry cleanly and auto-matches Lucide icons during zero-config screenshot ingestion', async () => {
    const workDir = createTempDir('sturdyui-lucide-pack-');
    const dbPath = join(workDir, 'icons.sqlite');
    const seededSvgDir = join(workDir, 'lucide-svgs');

    const registry = new AssetRegistry(dbPath);
    try {
      const seeded = registry.seedBuiltinLucidePack(seededSvgDir);
      expect(seeded.length).toBe(getBuiltinLucidePackInfo().count);
      expect(registry.listIcons().length).toBe(seeded.length);
      expect(existsSync(join(seededSvgDir, 'bell.svg'))).toBe(true);
    } finally {
      registry.close();
    }

    // Zero-config ingestScreenshot (NO iconRegistryDbPath) must auto-match Lucide Bell to crisp SVG
    const bellIcon = getBuiltinLucideIconById('bell')!;
    const bellPng = Buffer.from(
      new Resvg(renderBuiltinLucideSvg(bellIcon, { strokeColor: '#0F172A', size: 28 }), {
        fitTo: { mode: 'width', value: 28 },
      })
        .render()
        .asPng()
    );
    const screenshotPath = join(workDir, 'lucide-ui.png');
    await sharp({
      create: {
        width: 320,
        height: 160,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: bellPng, left: 24, top: 24 }])
      .png()
      .toFile(screenshotPath);

    const outDir = join(workDir, 'assets');
    const doc = await ingestScreenshot({
      imagePath: screenshotPath,
      assetOutputDir: outDir,
      candidateBoxes: [
        {
          id: 'notif-bell',
          name: 'NotificationBell',
          kind: 'icon',
          boxPt: { x: 24, y: 24, width: 28, height: 28 },
        },
      ],
    });
    expect(() => RawVisualDocumentSchema.parse(doc)).not.toThrow();
    const bellAsset = doc.assets['icon-notif-bell'];
    expect(bellAsset?.kind).toBe('matched-library-svg');
    expect(bellAsset?.matchedIconName).toBe('Bell');
    expect(bellAsset?.localPath.endsWith('-lucide-bell.svg')).toBe(true);
    expect(readFileSync(bellAsset!.localPath, 'utf8')).toContain('<svg ');

    // Custom project icon takes precedence over seeded Lucide icon on tied Hamming distance
    const customSvgPath = join(workDir, 'brand-bell.svg');
    writeFileSync(
      customSvgPath,
      renderBuiltinLucideSvg(bellIcon, { strokeColor: '#0F172A', size: 28 }),
      'utf8'
    );
    const customReg = new AssetRegistry(dbPath);
    try {
      await customReg.indexSvgFile(customSvgPath, 'BrandBell');
      const tiedMatch = await customReg.matchImageBuffer(bellPng, { maxHammingDistance: 10 });
      expect(tiedMatch?.icon.id).toBe('brand-bell');
      expect(tiedMatch?.icon.name).toBe('BrandBell');
    } finally {
      customReg.close();
    }

    // Disabling useBuiltinIconPack skips built-in Lucide matching and falls back cleanly
    const disabledDoc = await ingestScreenshot({
      imagePath: screenshotPath,
      assetOutputDir: join(workDir, 'assets-disabled'),
      useBuiltinIconPack: false,
      candidateBoxes: [
        {
          id: 'notif-bell',
          name: 'NotificationBell',
          kind: 'icon',
          boxPt: { x: 24, y: 24, width: 28, height: 28 },
        },
      ],
    });
    expect(['matting-png', 'extracted-svg']).toContain(
      disabledDoc.assets['icon-notif-bell']?.kind
    );
  });
});
