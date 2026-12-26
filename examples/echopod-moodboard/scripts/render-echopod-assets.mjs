import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const sturdyuiRoot = process.env.STURDYUI_ROOT
  ? resolve(process.env.STURDYUI_ROOT)
  : resolve(projectRoot, '../..');
const assetsDir = join(projectRoot, 'src/assets');
mkdirSync(assetsDir, { recursive: true });

const verifiers = await import(
  pathToFileURL(join(sturdyuiRoot, 'packages/verifiers-fast/dist/index.js')).href
);

const browser = await verifiers.launchHeadlessChromium();

const COVER_SPECS = [
  {
    file: 'cover-compilers.png',
    kind: 'compilers',
  },
  {
    file: 'cover-craft.png',
    kind: 'craft',
  },
  {
    file: 'cover-signal.png',
    kind: 'signal',
  },
  {
    file: 'cover-fieldnotes.png',
    kind: 'fieldnotes',
  },
];

try {
  const ctx = await browser.newContext({
    viewport: { width: 256, height: 256 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => console.error('CANVAS_PAGE_ERROR:', err));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('CANVAS_CONSOLE_ERROR:', msg.text());
  });

  for (const spec of COVER_SPECS) {
    await page.setContent(`
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            html, body { margin: 0; padding: 0; overflow: hidden; background: #111215; }
            canvas { display: block; width: 256px; height: 256px; }
          </style>
        </head>
        <body>
          <canvas id="cover" width="512" height="512"></canvas>
        </body>
      </html>
    `);

    await page.evaluate((kind) => {
      const canvas = document.getElementById('cover');
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2); // 256x256 logical editorial cover space

      const INK = '#111215';
      const CHARCOAL = '#1E212B';
      const WHITE = '#FFFFFF';
      const CREAM = '#FFF8EE';
      const AMBER = '#EE9F42';
      const AMBER_SOFT = '#FFD59E';
      const PERIWINKLE = '#AEB9FF';
      const PERIWINKLE_DEEP = '#7E8FFF';
      const LILAC = '#E1BAFF';

      if (kind === 'compilers') {
        // Compilers at Scale: Swiss obsidian vinyl & stepped warm marigold soundwave
        ctx.fillStyle = INK;
        ctx.fillRect(0, 0, 256, 256);

        // Subtle technical Swiss 4-quadrant hairline grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        for (const p of [64, 128, 192]) {
          ctx.beginPath();
          ctx.moveTo(p, 14);
          ctx.lineTo(p, 242);
          ctx.moveTo(14, p);
          ctx.lineTo(242, p);
          ctx.stroke();
        }

        // Offset matte vinyl record disc
        const vx = 148;
        const vy = 104;
        ctx.fillStyle = CHARCOAL;
        ctx.beginPath();
        ctx.arc(vx, vy, 86, 0, Math.PI * 2);
        ctx.fill();

        // Concentric acoustic grooves in warm marigold & ivory
        const grooveRadii = [78, 68, 58, 48];
        grooveRadii.forEach((r, idx) => {
          ctx.strokeStyle =
            idx % 2 === 0 ? 'rgba(238, 159, 66, 0.55)' : 'rgba(255, 248, 238, 0.16)';
          ctx.lineWidth = idx === 0 ? 2.2 : 1.3;
          ctx.beginPath();
          ctx.arc(vx, vy, r, -Math.PI * 0.72, Math.PI * 0.88);
          ctx.stroke();
        });

        // Solid marigold center label + crisp spindle hole
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(vx, vy, 30, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = CREAM;
        ctx.beginPath();
        ctx.arc(vx, vy, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Foreground stepped soundwave bars (lower-left Swiss composition)
        const bars = [26, 48, 72, 54, 88, 62, 40, 28];
        const barW = 11;
        const gap = 6;
        const startX = 24;
        const baseY = 232;
        bars.forEach((h, i) => {
          ctx.fillStyle = i === 4 ? CREAM : i % 2 === 0 ? AMBER : AMBER_SOFT;
          ctx.beginPath();
          ctx.roundRect(startX + i * (barW + gap), baseY - h, barW, h, 5.5);
          ctx.fill();
        });

        // Precision registration mark top-left
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(34, 34, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(34, 34, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'craft') {
        // Craft & Constraint: Architectural nested sound arches + obsidian/periwinkle geometry
        ctx.fillStyle = INK;
        ctx.fillRect(0, 0, 256, 256);

        // Soft periwinkle geometric monolith on left
        ctx.fillStyle = PERIWINKLE;
        ctx.beginPath();
        ctx.roundRect(22, 22, 102, 212, 24);
        ctx.fill();

        // Layered acoustic semicircle arches spanning across the split
        const archSpecs = [
          { r: 88, color: 'rgba(174, 185, 255, 0.25)', w: 2 },
          { r: 68, color: WHITE, w: 3 },
          { r: 48, color: PERIWINKLE_DEEP, w: 3 },
          { r: 28, color: AMBER, w: 3.5 },
        ];
        for (const a of archSpecs) {
          ctx.strokeStyle = a.color;
          ctx.lineWidth = a.w;
          ctx.beginPath();
          ctx.arc(124, 128, a.r, -Math.PI * 0.5, Math.PI * 0.5);
          ctx.stroke();
        }

        // Crisp dark modular bars inside the periwinkle monolith
        ctx.fillStyle = INK;
        for (let i = 0; i < 4; i += 1) {
          const y = 52 + i * 38;
          const w = i % 2 === 0 ? 58 : 42;
          ctx.beginPath();
          ctx.roundRect(42, y, w, 16, 8);
          ctx.fill();
        }

        // Warm marigold focal dot & crisp diagonal hairline
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(182, 62, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = LILAC;
        ctx.beginPath();
        ctx.roundRect(156, 178, 66, 36, 18);
        ctx.fill();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(174, 196, 6, 0, Math.PI * 2);
        ctx.arc(204, 196, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'signal') {
        // Signal & Surface (Hero Player Cover): Sculptural studio vinyl + harmonic bands
        const bgGrad = ctx.createLinearGradient(0, 0, 256, 256);
        bgGrad.addColorStop(0, '#14161D');
        bgGrad.addColorStop(1, '#232635');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, 256, 256);

        // Corner acoustic registration ticks
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(22, 34);
        ctx.lineTo(22, 22);
        ctx.lineTo(34, 22);
        ctx.moveTo(222, 234);
        ctx.lineTo(234, 234);
        ctx.lineTo(234, 222);
        ctx.stroke();

        // Outer luminous lilac & periwinkle vinyl ring
        const cx = 122;
        const cy = 126;
        const ringGrad = ctx.createLinearGradient(34, 34, 214, 214);
        ringGrad.addColorStop(0, PERIWINKLE);
        ringGrad.addColorStop(0.55, LILAC);
        ringGrad.addColorStop(1, AMBER);
        ctx.strokeStyle = ringGrad;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 86, 0, Math.PI * 2);
        ctx.stroke();

        // Inner dark vinyl body
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(cx, cy, 78, 0, Math.PI * 2);
        ctx.fill();

        // Concentric harmonic groove arcs
        const grooves = [
          { r: 66, c: 'rgba(174, 185, 255, 0.42)', a0: -0.3, a1: 2.3 },
          { r: 54, c: 'rgba(225, 186, 255, 0.52)', a0: 0.9, a1: 3.9 },
          { r: 42, c: 'rgba(238, 159, 66, 0.68)', a0: -1.6, a1: 1.1 },
        ];
        for (const g of grooves) {
          ctx.strokeStyle = g.c;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, g.r, g.a0, g.a1);
          ctx.stroke();
        }

        // Studio label center with subtle waveform bars
        ctx.fillStyle = LILAC;
        ctx.beginPath();
        ctx.arc(cx, cy, 28, 0, Math.PI * 2);
        ctx.fill();

        const waveHeights = [10, 22, 16, 26, 14];
        waveHeights.forEach((h, i) => {
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.roundRect(cx - 17 + i * 7.5, cy - h / 2, 4.5, h, 2.25);
          ctx.fill();
        });

        // Precision minimalist tonearm (top-right pivoting down)
        ctx.save();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(212, 44);
        ctx.lineTo(206, 132);
        ctx.lineTo(176, 166);
        ctx.stroke();

        // Tonearm pivot base
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(212, 44, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(212, 44, 5, 0, Math.PI * 2);
        ctx.fill();

        // Stylus head capsule
        ctx.translate(174, 168);
        ctx.rotate(0.75);
        ctx.fillStyle = WHITE;
        ctx.beginPath();
        ctx.roundRect(-7, -11, 14, 22, 5);
        ctx.fill();
        ctx.restore();
      } else {
        // Field Notes FM: Lilac & Obsidian studio wave contours + frequency pills
        ctx.fillStyle = LILAC;
        ctx.fillRect(0, 0, 256, 256);

        // Concentric dark contour waves
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        for (const r of [34, 58, 82, 106, 130]) {
          ctx.beginPath();
          ctx.arc(128, 152, r, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
        }

        // Bold obsidian pill block at bottom
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.roundRect(24, 154, 208, 78, 22);
        ctx.fill();

        // Periwinkle + Amber + White frequency pills inside dark band
        const pills = [
          { x: 42, w: 54, c: PERIWINKLE },
          { x: 106, w: 38, c: AMBER },
          { x: 154, w: 60, c: WHITE },
        ];
        for (const p of pills) {
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.roundRect(p.x, 181, p.w, 24, 12);
          ctx.fill();
        }

        // Top focal orb
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(128, 126, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = WHITE;
        ctx.beginPath();
        ctx.arc(128, 126, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }, spec.kind);

    await page.locator('#cover').screenshot({
      path: join(assetsDir, spec.file),
    });
  }

  await ctx.close();
  console.log(`Rendered ${COVER_SPECS.length} EchoPod cover PNGs into src/assets/`);
} finally {
  await browser.close();
}
