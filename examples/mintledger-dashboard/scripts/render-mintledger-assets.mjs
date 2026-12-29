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

try {
  // 1. Virtual Treasury Card iridescent aurora mesh backdrop (treasury-card-mesh.png — 480x280 @2x)
  const cardCtx = await browser.newContext({
    viewport: { width: 480, height: 280 },
    deviceScaleFactor: 2,
  });
  const cardPage = await cardCtx.newPage();

  await cardPage.setContent(`
    <!DOCTYPE html><html><head><style>
      html, body { margin:0; padding:0; overflow:hidden; background:#0C0C0E; }
      canvas { display:block; width:480px; height:280px; }
    </style></head><body><canvas id="c" width="960" height="560"></canvas></body></html>
  `);

  await cardPage.evaluate(() => {
    const c = document.getElementById('c');
    const g = c.getContext('2d');
    g.scale(2, 2);

    // Base deep obsidian
    g.fillStyle = '#0F1117';
    g.fillRect(0, 0, 480, 280);

    // Layered radial mesh sweeps — original MintLedger composition
    const drawOrb = (x, y, r, stops) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      for (const [offset, color] of stops) {
        grad.addColorStop(offset, color);
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, 480, 280);
    };

    // Upper-left mint-teal aurora bloom
    drawOrb(62, 34, 240, [
      [0, 'rgba(94, 234, 212, 0.88)'],
      [0.35, 'rgba(49, 203, 134, 0.56)'],
      [0.72, 'rgba(40, 107, 78, 0.16)'],
      [1, 'rgba(15, 17, 23, 0)'],
    ]);

    // Mid-left warm coral-amber prism ribbon
    drawOrb(96, 174, 210, [
      [0, 'rgba(249, 115, 82, 0.90)'],
      [0.42, 'rgba(234, 88, 12, 0.48)'],
      [0.78, 'rgba(124, 92, 255, 0.10)'],
      [1, 'rgba(15, 17, 23, 0)'],
    ]);

    // Upper-right electric violet sweep
    drawOrb(386, 56, 255, [
      [0, 'rgba(139, 92, 246, 0.92)'],
      [0.38, 'rgba(99, 102, 241, 0.62)'],
      [0.74, 'rgba(67, 45, 100, 0.22)'],
      [1, 'rgba(15, 17, 23, 0)'],
    ]);

    // Deep obsidian bottom-right vignette for guaranteed >= 9:1 text contrast on card digits & expiry
    drawOrb(400, 256, 280, [
      [0, 'rgba(10, 11, 16, 0.96)'],
      [0.52, 'rgba(12, 14, 20, 0.78)'],
      [1, 'rgba(12, 14, 20, 0)'],
    ]);

    // Subtle diagonal glass refraction lines
    g.save();
    g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    g.lineWidth = 1;
    for (let i = -80; i < 560; i += 44) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i - 120, 280);
      g.stroke();
    }
    g.restore();

    // Fine protective legibility wash on lower-left balance region
    const scrim = g.createLinearGradient(0, 84, 0, 280);
    scrim.addColorStop(0, 'rgba(12, 12, 14, 0.04)');
    scrim.addColorStop(0.55, 'rgba(12, 12, 14, 0.24)');
    scrim.addColorStop(1, 'rgba(12, 12, 14, 0.62)');
    g.fillStyle = scrim;
    g.fillRect(0, 0, 480, 280);
  });

  await cardPage.screenshot({
    path: join(assetsDir, 'treasury-card-mesh.png'),
    type: 'png',
  });
  await cardCtx.close();

  // 2. Original procedural studio operator emblem/avatar (operator-avatar.png — 96x96 @2x)
  const avatarCtx = await browser.newContext({
    viewport: { width: 96, height: 96 },
    deviceScaleFactor: 2,
  });
  const avatarPage = await avatarCtx.newPage();

  await avatarPage.setContent(`
    <!DOCTYPE html><html><head><style>
      html, body { margin:0; padding:0; overflow:hidden; background:#17191F; }
      canvas { display:block; width:96px; height:96px; }
    </style></head><body><canvas id="a" width="192" height="192"></canvas></body></html>
  `);

  await avatarPage.evaluate(() => {
    const c = document.getElementById('a');
    const g = c.getContext('2d');
    g.scale(2, 2);

    const bg = g.createLinearGradient(0, 0, 96, 96);
    bg.addColorStop(0, '#243B35');
    bg.addColorStop(0.55, '#1D2234');
    bg.addColorStop(1, '#31234D');
    g.fillStyle = bg;
    g.fillRect(0, 0, 96, 96);

    // Subtle geometric studio rings
    g.strokeStyle = 'rgba(110, 231, 183, 0.28)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(48, 48, 38, 0, Math.PI * 2);
    g.stroke();

    // Stylized minimalist portrait silhouette
    g.fillStyle = '#DCE4EF';
    g.beginPath();
    g.arc(48, 36, 14, 0, Math.PI * 2);
    g.fill();

    const shoulders = g.createLinearGradient(20, 56, 76, 96);
    shoulders.addColorStop(0, '#31CB86');
    shoulders.addColorStop(1, '#7C5CFF');
    g.fillStyle = shoulders;
    g.beginPath();
    g.moveTo(16, 96);
    g.quadraticCurveTo(22, 60, 48, 60);
    g.quadraticCurveTo(74, 60, 80, 96);
    g.closePath();
    g.fill();

    // Collar detail
    g.fillStyle = '#0F1117';
    g.beginPath();
    g.moveTo(40, 60);
    g.lineTo(48, 70);
    g.lineTo(56, 60);
    g.closePath();
    g.fill();
  });

  await avatarPage.screenshot({
    path: join(assetsDir, 'operator-avatar.png'),
    type: 'png',
  });
  await avatarCtx.close();

  console.log('Rendered procedural MintLedger assets into:', assetsDir);
} finally {
  await browser.close();
}
