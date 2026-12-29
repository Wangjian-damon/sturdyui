import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import {
  extractMoodboardVisualSeed,
  isWebpageMoodboardUrl,
} from '../src/moodboard';

const tempDirs: string[] = [];
function makeTmpDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'sturdyui-moodboard-'));
  tempDirs.push(d);
  return d;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/ingestors extractMoodboardVisualSeed (Mode 3)', () => {
  it('extracts light polarity, periwinkle/amber chromatic accents, and apple-tactile recommendation from an expressive light moodboard', async () => {
    const dir = makeTmpDir();
    const imgPath = join(dir, 'light-expressive.png');

    // Synthesize a 160x160 moodboard PNG: light #F6F7FB canvas + periwinkle #AEB9FF hero + warm amber #EE9F42 card
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#F6F7FB"/>
      <rect x="12" y="16" width="136" height="58" rx="14" fill="#AEB9FF"/>
      <rect x="12" y="88" width="64" height="56" rx="12" fill="#EE9F42"/>
      <rect x="84" y="88" width="64" height="56" rx="12" fill="#111215"/>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(imgPath);

    const seed = await extractMoodboardVisualSeed(imgPath);
    expect(seed.surfacePolarity).toBe('light');
    expect(seed.suggestedCardHex).toBe('#FFFFFF');
    expect(seed.suggestedInkHex).toBe('#111215');
    expect(seed.colorfulnessScore).toBeGreaterThan(0.25);
    expect(seed.recommendedArchetype).toBe('apple-tactile');
    expect(seed.recommendedMotionPreset).toBe('apple');
    expect(seed.suggestedSecondaryAccentHex).toBeDefined();
    expect(seed.extractedPaletteHexes.length).toBeGreaterThanOrEqual(3);
  });

  it('extracts dark polarity and linear-craft recommendation from a dark productivity moodboard', async () => {
    const dir = makeTmpDir();
    const imgPath = join(dir, 'dark-linear.png');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#0B0D12"/>
      <rect x="14" y="14" width="132" height="60" rx="8" fill="#161B26"/>
      <rect x="14" y="88" width="84" height="36" rx="8" fill="#3B82F6"/>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(imgPath);

    const seed = await extractMoodboardVisualSeed(imgPath);
    expect(seed.surfacePolarity).toBe('dark');
    expect(seed.suggestedInkHex).toBe('#F3F4F6');
    expect(seed.recommendedArchetype).toBe('linear-craft');
    expect(seed.recommendedMotionPreset).toBe('linear');
  });

  it('captures an existing live webpage URL via headless Chromium and extracts visual + structural layout DNA offline', async () => {
    expect(isWebpageMoodboardUrl('https://example.com')).toBe(true);
    expect(isWebpageMoodboardUrl('http://127.0.0.1:4173/demo')).toBe(true);
    expect(isWebpageMoodboardUrl('file:///tmp/demo/index.html?view=overview')).toBe(true);
    expect(isWebpageMoodboardUrl('./ref.png')).toBe(false);

    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      if (req.url === '/pill-drawer') {
        res.end(`<!doctype html><html><head><style>
          body { margin: 0; background: #FFFFFF; color: #0F172A; font-family: "Plus Jakarta Sans", sans-serif; padding: 32px; }
          aside.offscreen-drawer { position: fixed; left: 0; top: 0; width: 240px; height: 900px; transform: translateX(-100%); background: #1E293B; }
          h1 { font-size: 40px; margin: 0 0 16px; }
          .pill-cta { height: 48px; padding: 0 24px; border-radius: 9999px; border: 0; background: #2563EB; color: #FFFFFF; font-size: 16px; }
        </style></head><body>
          <aside class="offscreen-drawer">Hidden Drawer</aside>
          <main><h1>Ship Faster</h1><p>Calm studio billing workflow.</p><button class="pill-cta">Start Free</button></main>
        </body></html>`);
        return;
      }
      res.end(`<!doctype html><html><head><style>
        body { margin: 0; background: #0B0D12; color: #F8FAFC; font-family: "Inter", sans-serif; font-size: 15px; display: flex; min-height: 900px; }
        aside.sidebar { width: 220px; min-height: 900px; background: #10141D; border-right: 1px solid #1E293B; padding: 20px; }
        main { flex: 1; padding: 24px; }
        header.topbar { height: 56px; display: flex; align-items: center; border-bottom: 1px solid #1E293B; margin-bottom: 20px; }
        h1 { font-size: 28px; margin: 0; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
        article.card { background: #161B26; border: 1px solid #263144; border-radius: 14px; padding: 20px; min-height: 120px; }
        .cta { margin-top: 16px; width: 180px; height: 44px; border-radius: 10px; border: 0; background: #10B981; color: #04120D; }
      </style></head><body>
        <aside class="sidebar">Nav</aside>
        <main>
          <header class="topbar"><h1>Studio Treasury</h1></header>
          <div class="grid">
            <article class="card"><p>Tax reserve and automated routing summary copy.</p><button class="cta">Split</button></article>
            <article class="card"><p>Runway vault balance and upcoming payouts.</p></article>
            <article class="card"><p>Operating card spending and cash-flow cadence.</p></article>
          </div>
        </main>
      </body></html>`);
    });

    await new Promise<void>((resolveListen) =>
      server.listen(0, '127.0.0.1', () => resolveListen())
    );
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      throw new Error('Failed to bind local test server');
    }
    const url = `http://127.0.0.1:${addr.port}/`;
    const dir = makeTmpDir();
    const capturePath = join(dir, 'captured-webpage.png');

    try {
      const seed = await extractMoodboardVisualSeed(url, {
        device: 'web',
        capturePath,
      });
      expect(existsSync(capturePath)).toBe(true);
      expect(seed.sourceImagePath).toBe(capturePath);
      expect(seed.surfacePolarity).toBe('dark');
      expect(seed.recommendedArchetype).toBe('linear-craft');
      expect(seed.recommendedMotionPreset).toBe('linear');
      expect(seed.extractedPaletteHexes.length).toBeGreaterThanOrEqual(2);
      expect(seed.webpageLayoutDna).toBeDefined();
      expect(seed.webpageLayoutDna?.layoutArchetype).toBe('sidebar-dashboard');
      expect(seed.webpageLayoutDna?.hasSidebar).toBe(true);
      expect(seed.webpageLayoutDna?.hasTopNav).toBe(true);
      expect(seed.webpageLayoutDna?.maxGridColumns).toBe(3);
      expect(seed.webpageLayoutDna?.surfaceStyle).toBe('crisp-borders');
      expect(seed.webpageLayoutDna?.headingSizePx).toBe(28);
      expect(seed.webpageLayoutDna?.medianCardRadiusPx).toBe(14);

      const mobileSeed = await extractMoodboardVisualSeed(url, {
        device: 'mobile',
      });
      expect(mobileSeed.webpageLayoutDna?.viewportPt).toEqual({
        width: 375,
        height: 812,
      });
      expect(mobileSeed.webpageLayoutDna?.layoutArchetype).toBe('mobile-tab-app');

      // Tailwind rounded-full (border-radius: 9999px) must clamp to 999 instead of being dropped,
      // and an off-canvas translated drawer must NOT false-trigger hasSidebar.
      const pillSeed = await extractMoodboardVisualSeed(`${url}pill-drawer`, {
        device: 'web',
      });
      expect(pillSeed.webpageLayoutDna?.hasSidebar).toBe(false);
      expect(pillSeed.webpageLayoutDna?.medianButtonRadiusPx).toBe(999);
      expect(pillSeed.webpageLayoutDna?.layoutArchetype).toBe('landing-sections');
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  it('rejects missing moodboard image paths clearly', async () => {
    await expect(
      extractMoodboardVisualSeed('/nonexistent/sturdyui-missing-moodboard.png')
    ).rejects.toThrow(/Moodboard image not found/);
  });
});
