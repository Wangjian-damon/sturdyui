import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import {
  compareChoreographyParity,
  extractMoodboardVisualSeed,
  isWebpageMoodboardUrl,
} from '../src/index';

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

  const startChoreographyFixtureServer = async () => {
    const server = http.createServer((req, res) => {
      if (req.url === '/motion.css') {
        res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
        res.end(`
          @property --accent { syntax: '<color>'; inherits: true; initial-value: #0f9d6e; }
          @property --t { syntax: '<number>'; inherits: true; initial-value: 0; }
          :root { color-scheme: light dark; --bg: light-dark(#f6f8f7, #0e1211); }
          .distract { transition: opacity 200ms, transform 200ms linear(0.5 25% 75%); }
          .spring-btn { transition: transform 420ms linear(0, 0.25 12%, 1.06 32%, 0.99 68%, 1); corner-shape: superellipse(1.5); }
          @keyframes soft-orbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          .hero-track { height: 220vh; position: relative; }
          .hero-sticky { position: sticky; top: 0; height: 100vh; overflow: hidden; }
          .portal { position: absolute; inset: 0; background: #0f9d6e; clip-path: circle(0% at 70% 45%); }
          .core-track { height: 260vh; position: relative; }
          .core-sticky { position: sticky; top: 0; height: 100vh; perspective: 1800px; }
          .stack-3d { transform-style: preserve-3d; width: 240px; height: 180px; }
          .rail { position: fixed; left: 0; right: 0; bottom: 0; height: 48px; backdrop-filter: blur(12px); }
        `);
        return;
      }
      if (req.url === '/bare') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><body style="margin:0;padding:24px;">
          <h1>Static Bare Target</h1><p>No scroll choreography, no canvas, no 3D.</p>
        </body></html>`);
        return;
      }
      if (req.url === '/choreo.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(`
          const FRAG_SHADER = "precision highp float; uniform float u_time; void main() { gl_FragColor = vec4(0.1, 0.7, 0.5, 1.0); }";
          const portal = document.getElementById('portal');
          const canvas = document.getElementById('stage-canvas');
          const ctx = canvas.getContext('2d');
          const stack = document.getElementById('stack');
          const heroSvg = document.getElementById('hero-svg');
          let smooth = 0;
          function tick() {
            const y = window.scrollY;
            const vh = window.innerHeight || 900;
            const hp = Math.min(1, Math.max(0, y / Math.max(1, vh * 1.2)));
            smooth += (hp - smooth) * (1 - Math.exp(-16 / 120));
            portal.style.clipPath = 'circle(' + (hp * 120).toFixed(1) + '% at 70% 45%)';
            if (heroSvg) heroSvg.style.setProperty('--svg-scrub', hp.toFixed(3));
            const cp = Math.min(1, Math.max(0, (y - vh * 2.2) / Math.max(1, vh * 1.6)));
            stack.style.setProperty('--t', cp.toFixed(3));
            stack.style.transform = 'rotateX(' + (cp * 42).toFixed(1) + 'deg)';
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#0f9d6e';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(10, 40);
            ctx.bezierCurveTo(60, 10, 120, 90, 20 + cp * 240, 80);
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 8;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
            ctx.fillRect(20 + cp * 200, 20, 64, 64);
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        `);
        return;
      }
      const noisySvgPaths = Array.from(
        { length: 110 },
        (_, idx) => `<path d="M0 ${idx} L10 ${idx}" />`
      ).join('');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head>
        <link rel="stylesheet" href="/motion.css">
      </head><body style="margin:0;font-family:'Google Sans Flex',sans-serif;">
        <section id="hero" class="hero-track">
          <div class="hero-sticky">
            <h1 style="font-size:48px;font-variation-settings:'ROND' 60;">Choreography Test</h1>
            <svg id="hero-svg" width="24" height="24" style="--svg-scrub:0"><circle cx="12" cy="12" r="8"/></svg>
            <button class="spring-btn">Start</button>
            <div id="portal" class="portal"></div>
          </div>
        </section>
        <section id="core" class="core-track">
          <div class="core-sticky">
            <svg width="20" height="20">${noisySvgPaths}</svg>
            <canvas id="stage-canvas" width="320" height="160"></canvas>
            <div id="stack" class="stack-3d">3D Stack</div>
          </div>
        </section>
        <nav class="rail"><svg width="100" height="20"></svg></nav>
        <script src="/choreo.js"></script>
      </body></html>`);
    });
    await new Promise<void>((resolveListen) =>
      server.listen(0, '127.0.0.1', () => resolveListen())
    );
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      throw new Error('Failed to bind choreography test server');
    }
    return {
      url: `http://127.0.0.1:${addr.port}/`,
      close: async () => {
        server.closeAllConnections?.();
        await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
      },
    };
  };

  it('extracts multi-depth Scroll Choreography DNA and CSS/JS motion resource fingerprints offline', async () => {
    const fixture = await startChoreographyFixtureServer();
    try {
      const seed = await extractMoodboardVisualSeed(fixture.url, { device: 'web' });
      const choreo = seed.webpageLayoutDna?.choreographyDna;
      expect(choreo).toBeDefined();
      expect(choreo!.scrollHeightRatio).toBeGreaterThan(4);
      expect(choreo!.stickyTracks.length).toBe(2);

      const heroTrack = choreo!.stickyTracks.find((t) => t.id === 'hero');
      const coreTrack = choreo!.stickyTracks.find((t) => t.id === 'core');
      expect(heroTrack?.detectedPatterns).toContain('portal-clip-handoff');
      expect(heroTrack?.detectedPatterns).toContain('css-var-scrub');
      expect(coreTrack?.hasCanvas).toBe(true);
      expect(coreTrack?.detectedPatterns).toContain('canvas-continuous-scrub');
      expect(coreTrack?.detectedPatterns).toContain('3d-exploded-stack');
      expect(coreTrack?.detectedPatterns).toContain('css-var-scrub');

      const fp = choreo!.resourceFingerprint;
      expect(fp.cssRegisteredProperties).toEqual(expect.arrayContaining(['--accent', '--t']));
      expect(fp.springLinearCurves.length).toBeGreaterThanOrEqual(1);
      expect(fp.keyframeNames).toContain('soft-orbit');
      expect(fp.usesLightDark).toBe(true);
      expect(fp.usesCornerShapeSuperellipse).toBe(true);
      expect(fp.variableFontAxes).toContain('ROND');
      expect(fp.detectedEngines).toContain('vanilla-raf');
      expect(fp.renderingPrimitives).toEqual(
        expect.arrayContaining(['canvas-bezier', 'canvas-dashed-flow', 'preserve-3d-stack', 'clip-path-portal'])
      );
      expect(fp.webglAnd3dSignals).toEqual(
        expect.arrayContaining(['css-perspective', 'css-preserve-3d', 'glsl-shader'])
      );
      expect(fp.implementationSnippets?.some((s) => s.kind === 'keyframes')).toBe(true);
      expect(fp.implementationSnippets?.some((s) => s.kind === 'css-3d-scene')).toBe(true);
      const springSnippet = fp.implementationSnippets?.find((s) => s.kind === 'spring-easing');
      expect(springSnippet).toBeDefined();
      expect(springSnippet?.codeExcerpt).toContain('1.06 32%');
      expect(fp.implementationSnippets?.some((s) => s.kind === 'property')).toBe(true);
      expect(fp.implementationSnippets?.some((s) => s.kind === 'webgl-shader')).toBe(true);
      expect(fp.implementationSnippets?.some((s) => s.kind === 'canvas-2d-routine')).toBe(true);
      expect(fp.fixedNavigationRails.some((r) => r.startsWith('fixed-bottom:'))).toBe(true);
    } finally {
      await fixture.close();
    }
  });

  it('compares choreography parity across PASS self-parity, FAIL bare target, and NaN telemetry fallback', async () => {
    const fixture = await startChoreographyFixtureServer();
    try {
      // Self-parity should hit 100% primitives & patterns with filmstrip frames
      const parity = await compareChoreographyParity(fixture.url, fixture.url, {
        device: 'web',
        telemetryFrames: 24,
        includeFilmstrip: true,
        filmstripStopsPct: [0, 50, 100],
      });
      expect(parity.primitiveCoverage.coveragePct).toBe(100);
      expect(parity.trackParity.patternCoveragePct).toBe(100);
      expect(parity.filmstripFrames).toHaveLength(3);
      expect(parity.continuityTelemetry.framesSampled).toBe(24);
      expect(parity.continuityTelemetry.cls).toBeLessThanOrEqual(0.05);
      expect(parity.continuityTelemetry.hardJumpCount).toBe(0);
      expect(parity.overallCoverageScore).toBeGreaterThanOrEqual(85);
      // Software-rendered CI runners (SwiftShader) may report occasional >33ms frames;
      // assert zero structural/continuity gaps and non-FAIL status.
      const nonStutterGaps = parity.gaps.filter(
        (g) => !g.includes('scroll frames exceeded 33ms')
      );
      expect(nonStutterGaps).toEqual([]);
      expect(['PASS', 'PASS_WITH_GAPS']).toContain(parity.status);

      // Bare target stripping choreography & primitives MUST FAIL cleanly (and NaN frames fall back to 96)
      const bareParity = await compareChoreographyParity(fixture.url, `${fixture.url}bare`, {
        device: 'web',
        telemetryFrames: Number.NaN,
        includeFilmstrip: false,
      });
      expect(bareParity.status).toBe('FAIL');
      expect(bareParity.primitiveCoverage.missing.length).toBeGreaterThan(0);
      expect(bareParity.trackParity.missingPatterns.length).toBeGreaterThan(0);
      expect(bareParity.gaps.some((g) => g.includes('@property'))).toBe(true);
      expect(bareParity.continuityTelemetry.framesSampled).toBe(96);
    } finally {
      await fixture.close();
    }
  });

  it('infers 6-axis WebpageLayoutDna.inferredAesthetic preserving 0px sharp corners and deduplicating nested chromatic blocks', async () => {
    const dir = makeTmpDir();
    const htmlPath = join(dir, 'swiss-sharp.html');
    writeFileSync(
      htmlPath,
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: -apple-system, sans-serif; font-size: 15px; background: #faf9f6; color: #09090b; padding: 32px; }
        h1 { font-size: 44px; font-weight: 700; letter-spacing: -0.03em; margin-bottom: 16px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
        .box { background: #ffffff; border: 2px solid #09090b; border-radius: 0px; padding: 20px; }
        .accent-outer { margin-top: 16px; background: #ea580c; width: 160px; height: 60px; padding: 10px; border-radius: 0px; }
        .accent-inner { background: #ea580c; width: 100%; height: 100%; color: #fff; }
      </style></head><body>
        <h1>Swiss Ink Monograph</h1>
        <div class="grid">
          <div class="box"><p>Sharp architectural zero-radius box A.</p></div>
          <div class="box"><p>Sharp architectural zero-radius box B.</p></div>
          <div class="box"><p>Sharp architectural zero-radius box C.</p></div>
        </div>
        <div class="accent-outer"><div class="accent-inner"><span>Signal</span></div></div>
      </body></html>`,
      'utf8'
    );

    const seed = await extractMoodboardVisualSeed(`file://${htmlPath}`, {
      device: 'web',
    });
    const inferred = seed.webpageLayoutDna?.inferredAesthetic;
    expect(inferred).toBeDefined();
    expect(inferred?.geometryGrammar).toBe('sharp-swiss');
    expect(inferred?.maxRadiusPt).toBeLessThanOrEqual(2);
    expect(inferred?.surfaceCraft).toBe('brutalist-ink');
    expect(inferred?.maxAccentAreaPct).toBeLessThanOrEqual(16);
  });

  it('rejects missing moodboard image paths clearly', async () => {
    await expect(
      extractMoodboardVisualSeed('/nonexistent/sturdyui-missing-moodboard.png')
    ).rejects.toThrow(/Moodboard image not found/);
  });
});
