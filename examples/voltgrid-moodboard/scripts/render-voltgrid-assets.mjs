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
  const ctx = await browser.newContext({
    viewport: { width: 380, height: 140 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();

  // 1. Bespoke architectural EV Solar Fast-Charging Canopy (canopy-grid.png — 380x140 @2x)
  await page.setContent(`
    <!DOCTYPE html><html><head><style>
      html, body { margin:0; padding:0; overflow:hidden; }
      canvas { display:block; width:380px; height:140px; }
    </style></head><body><canvas id="c" width="760" height="280"></canvas></body></html>
  `);

  await page.evaluate(() => {
    const c = document.getElementById('c');
    const g = c.getContext('2d');
    g.scale(2, 2);

    // Editorial atmospheric sky canvas
    const sky = g.createLinearGradient(0, 0, 0, 140);
    sky.addColorStop(0, '#DCEEFF');
    sky.addColorStop(0.68, '#EEF6FF');
    sky.addColorStop(1, '#F5F8FC');
    g.fillStyle = sky;
    g.fillRect(0, 0, 380, 140);

    // Subtle geometric solar rays / clean atmospheric arcs
    g.fillStyle = 'rgba(255, 255, 255, 0.52)';
    g.beginPath();
    g.arc(330, 26, 36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.beginPath();
    g.arc(330, 26, 20, 0, Math.PI * 2);
    g.fill();

    // Soft minimalist horizon ridge
    g.fillStyle = '#D5E4F4';
    g.beginPath();
    g.moveTo(0, 108);
    g.quadraticCurveTo(86, 84, 178, 98);
    g.quadraticCurveTo(278, 112, 380, 90);
    g.lineTo(380, 140);
    g.lineTo(0, 140);
    g.closePath();
    g.fill();

    // Clean concrete charging apron
    g.fillStyle = '#E6ECF3';
    g.fillRect(0, 110, 380, 30);
    g.fillStyle = '#D6DFEA';
    g.fillRect(0, 110, 380, 2);

    // Subtle ground glow reflection beneath canopy
    const floorGlow = g.createLinearGradient(58, 112, 322, 112);
    floorGlow.addColorStop(0, 'rgba(37, 99, 235, 0)');
    floorGlow.addColorStop(0.5, 'rgba(37, 99, 235, 0.1)');
    floorGlow.addColorStop(1, 'rgba(37, 99, 235, 0)');
    g.fillStyle = floorGlow;
    g.fillRect(58, 112, 264, 14);

    // Cantilevered Solar Canopy Roof
    // Rear shadow fascia
    g.fillStyle = '#35312E';
    g.beginPath();
    g.moveTo(46, 38);
    g.lineTo(324, 24);
    g.lineTo(334, 34);
    g.lineTo(54, 46);
    g.closePath();
    g.fill();

    // Main charcoal canopy wing
    g.fillStyle = '#23201E';
    g.beginPath();
    g.moveTo(38, 34);
    g.lineTo(332, 20);
    g.lineTo(336, 32);
    g.lineTo(42, 44);
    g.closePath();
    g.fill();

    // Solar photovoltaic panel ribs along upper slope
    g.strokeStyle = 'rgba(220, 238, 255, 0.24)';
    g.lineWidth = 1.2;
    for (let x = 72; x <= 306; x += 26) {
      const yTop = 34 - ((x - 38) / 294) * 14;
      g.beginPath();
      g.moveTo(x, yTop + 1);
      g.lineTo(x + 4, yTop + 9);
      g.stroke();
    }

    // Crisp electric-blue architectural underside strip
    g.strokeStyle = '#2563EB';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(52, 44);
    g.lineTo(324, 32.5);
    g.stroke();

    // Structural V-angled support columns
    g.fillStyle = '#2E2B29';
    g.beginPath();
    g.roundRect(78, 42, 10, 70, 2);
    g.roundRect(284, 33, 10, 79, 2);
    g.fill();
    g.fillStyle = '#474B56';
    g.fillRect(80, 42, 3, 68);
    g.fillRect(286, 33, 3, 77);

    // Column bases
    g.fillStyle = '#94A3B8';
    g.beginPath();
    g.roundRect(72, 107, 22, 6, 2);
    g.roundRect(278, 107, 22, 6, 2);
    g.fill();

    // Helper: draw minimalist ultra-fast DC charger dispenser
    function drawDispenser(x, y, active) {
      // Base pedestal
      g.fillStyle = '#CBD5E1';
      g.beginPath();
      g.roundRect(x - 2, y + 40, 24, 5, 2);
      g.fill();

      // Matte white architectural enclosure
      g.fillStyle = '#FFFFFF';
      g.beginPath();
      g.roundRect(x, y, 20, 42, 5);
      g.fill();
      g.strokeStyle = '#CBD5E1';
      g.lineWidth = 1;
      g.stroke();

      // Charcoal screen bezel
      g.fillStyle = '#23201E';
      g.beginPath();
      g.roundRect(x + 4, y + 7, 12, 14, 2.5);
      g.fill();

      // Screen UI bar indicator
      g.fillStyle = active ? '#60A5FA' : '#94A3B8';
      g.fillRect(x + 6, y + 11, 8, 2.2);
      g.fillStyle = active ? '#93C5FD' : '#64748B';
      g.fillRect(x + 6, y + 15.5, 5, 1.8);

      // Vertical electric LED status strip
      g.fillStyle = active ? '#2563EB' : '#15803D';
      g.beginPath();
      g.roundRect(x + 8.5, y + 25, 3, 11, 1.5);
      g.fill();
    }

    drawDispenser(112, 68, false);
    drawDispenser(176, 68, true);
    drawDispenser(244, 68, false);

    // Charging cable curving from active center dispenser into EV rear port
    g.strokeStyle = '#23201E';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(196, 84);
    g.bezierCurveTo(210, 92, 206, 108, 184, 104);
    g.stroke();

    // Modern Electric Crossover Silhouette (positioned front-center-left)
    g.save();
    g.translate(116, 80);

    // Soft contact shadow
    g.fillStyle = 'rgba(23, 22, 21, 0.16)';
    g.beginPath();
    g.ellipse(54, 34, 52, 5.5, 0, 0, Math.PI * 2);
    g.fill();

    // Sleek frost-silver body
    const bodyGrad = g.createLinearGradient(0, 4, 0, 32);
    bodyGrad.addColorStop(0, '#FFFFFF');
    bodyGrad.addColorStop(0.55, '#E2E8F0');
    bodyGrad.addColorStop(1, '#CBD5E1');
    g.fillStyle = bodyGrad;
    g.beginPath();
    g.moveTo(10, 17);
    g.quadraticCurveTo(26, 2, 54, 2);
    g.lineTo(80, 3);
    g.quadraticCurveTo(96, 6, 104, 16);
    g.lineTo(108, 22);
    g.quadraticCurveTo(109, 29, 102, 30);
    g.lineTo(8, 30);
    g.quadraticCurveTo(2, 29, 4, 21);
    g.closePath();
    g.fill();
    g.strokeStyle = '#94A3B8';
    g.lineWidth = 0.8;
    g.stroke();

    // Panoramic dark glass cabin
    g.fillStyle = '#1E293B';
    g.beginPath();
    g.moveTo(24, 15);
    g.quadraticCurveTo(36, 5, 56, 5);
    g.lineTo(78, 6);
    g.quadraticCurveTo(88, 8, 93, 15);
    g.closePath();
    g.fill();

    // Subtle glass reflection streak
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(35, 9);
    g.lineTo(66, 9);
    g.stroke();

    // Signature electric-blue front LED light bar & charge port glow
    g.fillStyle = '#2563EB';
    g.beginPath();
    g.roundRect(5, 19, 10, 2.8, 1.4);
    g.fill();
    g.fillStyle = '#3B82F6';
    g.beginPath();
    g.arc(92, 19, 2.6, 0, Math.PI * 2);
    g.fill();

    // Lower matte rocker cladding
    g.fillStyle = '#23201E';
    g.fillRect(28, 27, 52, 3);

    // Aero EV wheels
    for (const wx of [24, 84]) {
      g.fillStyle = '#171615';
      g.beginPath();
      g.arc(wx, 30, 9.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#E2E8F0';
      g.beginPath();
      g.arc(wx, 30, 5.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#23201E';
      g.beginPath();
      g.arc(wx, 30, 2.1, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // Minimalist architectural foliage accents on flanks
    for (const [tx, ty, r, col] of [
      [26, 96, 13, '#86B89A'],
      [352, 94, 14, '#7BAE90'],
    ]) {
      g.fillStyle = '#64748B';
      g.fillRect(tx - 1.5, ty, 3, 16);
      g.fillStyle = col;
      g.beginPath();
      g.arc(tx, ty - 4, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.arc(tx - 3, ty - 7, r * 0.48, 0, Math.PI * 2);
      g.fill();
    }
  });

  await page.locator('#c').screenshot({ path: join(assetsDir, 'canopy-grid.png') });

  // 2. Editorial EV Vehicle Profile Card Art (vehicle-r2.png — 130x80 @2x)
  await page.setViewportSize({ width: 130, height: 80 });
  await page.setContent(`
    <!DOCTYPE html><html><head><style>
      html, body { margin:0; padding:0; overflow:hidden; }
      canvas { display:block; width:130px; height:80px; }
    </style></head><body><canvas id="v" width="260" height="160"></canvas></body></html>
  `);

  await page.evaluate(() => {
    const c = document.getElementById('v');
    const g = c.getContext('2d');
    g.scale(2, 2);

    // Soft pastel blue-fog tile background
    const bg = g.createLinearGradient(0, 0, 130, 80);
    bg.addColorStop(0, '#DCEEFF');
    bg.addColorStop(1, '#EEF5FF');
    g.fillStyle = bg;
    g.fillRect(0, 0, 130, 80);

    // Subtle ground horizon line
    g.fillStyle = '#D5E3F3';
    g.fillRect(0, 61, 130, 19);

    // Ground shadow
    g.fillStyle = 'rgba(23, 22, 21, 0.16)';
    g.beginPath();
    g.ellipse(65, 62, 46, 5, 0, 0, Math.PI * 2);
    g.fill();

    // Compact Adventure EV SUV Profile (Rivian R2 inspired clean geometry)
    g.save();
    g.translate(16, 20);

    // Upper silver body
    const body = g.createLinearGradient(0, 4, 0, 38);
    body.addColorStop(0, '#FFFFFF');
    body.addColorStop(0.55, '#E2E8F0');
    body.addColorStop(1, '#CBD5E1');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(8, 22);
    g.lineTo(14, 16);
    g.lineTo(24, 6);
    g.lineTo(74, 5);
    g.quadraticCurveTo(84, 5, 89, 14);
    g.lineTo(94, 22);
    g.quadraticCurveTo(96, 35, 90, 38);
    g.lineTo(8, 38);
    g.quadraticCurveTo(3, 36, 4, 26);
    g.closePath();
    g.fill();
    g.strokeStyle = '#94A3B8';
    g.lineWidth = 0.8;
    g.stroke();

    // Floating charcoal roof line
    g.fillStyle = '#23201E';
    g.beginPath();
    g.roundRect(24, 4, 52, 3.5, 1.8);
    g.fill();

    // Crisp side greenhouse glass
    g.fillStyle = '#1E293B';
    g.beginPath();
    g.moveTo(24, 18);
    g.lineTo(30, 9);
    g.lineTo(75, 9);
    g.lineTo(82, 18);
    g.closePath();
    g.fill();

    // Pillar dividers
    g.fillStyle = '#334155';
    g.fillRect(50, 9, 2.5, 9);
    g.fillRect(68, 9, 2.5, 9);

    // Electric-blue LED front light bar (facing left) & red tail accent (right)
    g.fillStyle = '#2563EB';
    g.beginPath();
    g.roundRect(4, 23, 8, 3.2, 1.6);
    g.fill();
    g.fillStyle = '#DC2626';
    g.beginPath();
    g.roundRect(88, 23, 6, 3, 1.5);
    g.fill();

    // Matte charcoal lower cladding
    g.fillStyle = '#23201E';
    g.fillRect(10, 34, 78, 4);

    // Wheels
    for (const wx of [24, 74]) {
      g.fillStyle = '#171615';
      g.beginPath();
      g.arc(wx, 38, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#E2E8F0';
      g.beginPath();
      g.arc(wx, 38, 5.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#23201E';
      g.beginPath();
      g.arc(wx, 38, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  });

  await page.locator('#v').screenshot({ path: join(assetsDir, 'vehicle-r2.png') });

  await ctx.close();
  console.log('Rendered 2 VoltGrid editorial PNG assets into src/assets/');
} finally {
  await browser.close();
}
