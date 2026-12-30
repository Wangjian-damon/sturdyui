#!/usr/bin/env node
/**
 * Renders 18-second, 1080p (1920x1080 @ 30fps) X/Twitter-ready native H.264 MP4
 * launch videos directly from the live Sturdy UI official website (`examples/sturdyui-motion-site/`).
 *
 * Outputs (ignored by git under .sturdyui-out/launch/):
 *   - .sturdyui-out/launch/sturdyui-launch-en.mp4
 *   - .sturdyui-out/launch/sturdyui-launch-zh.mp4
 *
 * Usage:
 *   node scripts/render-launch-video.mjs            # renders both EN and ZH
 *   node scripts/render-launch-video.mjs --lang en  # renders EN only
 *   node scripts/render-launch-video.mjs --lang zh  # renders ZH only
 */
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchHeadlessChromium } from '../packages/verifiers-fast/dist/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SITE_DIR = join(REPO_ROOT, 'examples', 'sturdyui-motion-site');
const OUT_DIR = join(REPO_ROOT, '.sturdyui-out', 'launch');

const FPS = 30;
const VIEWPORT = { width: 1280, height: 720 };
const DEVICE_SCALE_FACTOR = 1.5; // 1280x720 @ 1.5x = exact native 1920x1080 Retina

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const BRAND_MARK_SVG = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
  <path d="M16 2.5 C18.2 2.5 19.4 4.8 21.4 5.6 C23.4 6.4 25.9 5.5 27.3 7.1 C28.7 8.7 27.6 11.1 28.4 13.1 C29.2 15.1 31.2 16.5 30.8 18.7 C30.4 20.9 28 21.6 27.2 23.6 C26.4 25.6 27.2 28.1 25.4 29.3 C23.6 30.5 21.4 29.1 19.4 29.7 C17.4 30.3 15.9 32 13.8 31.4 C11.7 30.8 11.1 28.4 9.1 27.6 C7.1 26.8 4.6 27.7 3.4 26 C2.2 24.3 3.4 22 2.7 20 C2 18 0.3 16.4 0.8 14.3 C1.3 12.2 3.7 11.6 4.6 9.6 C5.5 7.6 4.8 5.1 6.5 3.9 C8.2 2.7 10.4 4 12.4 3.4 C14.2 2.8 14.7 2.5 16 2.5 Z" fill="currentColor" opacity="0.18"/>
  <rect x="6.5" y="6.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" stroke-width="2.2"/>
  <path d="M11.5 16.3 L14.7 19.5 L20.8 13" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function startStaticServer(rootDir) {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let filePath = join(rootDir, cleanUrl === '/' ? 'index.html' : cleanUrl);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html');
      }
      if (!existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.on('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function spawnFfmpegPipe(outPath) {
  const proc = spawn(
    'ffmpeg',
    [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(FPS),
      '-i', '-',
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '17',
      '-pix_fmt', 'yuv420p',
      '-color_range', 'tv',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-r', String(FPS),
      outPath,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );

  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const done = new Promise((resolveDone, rejectDone) => {
    proc.on('error', rejectDone);
    proc.on('close', (code) => {
      if (code === 0) resolveDone();
      else rejectDone(new Error(`ffmpeg exited ${code}: ${stderr.slice(-600)}`));
    });
  });

  return {
    async writeFrame(buf) {
      if (!proc.stdin.write(buf)) {
        await new Promise((r) => proc.stdin.once('drain', r));
      }
    },
    async finish() {
      proc.stdin.end();
      await done;
    },
    abort() {
      try {
        proc.kill('SIGKILL');
      } catch {
        /* ignore */
      }
    },
  };
}

async function installCaptionOverlay(page) {
  await page.evaluate(() => {
    if (document.getElementById('launch-caption-pill')) return;
    const pill = document.createElement('div');
    pill.id = 'launch-caption-pill';
    Object.assign(pill.style, {
      position: 'fixed',
      top: '14px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '99999',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '9px',
      padding: '7px 16px',
      borderRadius: '999px',
      background: 'rgba(10, 22, 18, 0.86)',
      border: '1px solid rgba(52, 211, 153, 0.34)',
      boxShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
      backdropFilter: 'blur(12px)',
      color: '#ecfdf5',
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Inter", sans-serif',
      fontSize: '13px',
      fontWeight: '680',
      letterSpacing: '-0.01em',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 220ms ease',
    });
    pill.innerHTML = `<span style="width:7px;height:7px;border-radius:999px;background:#34d399;box-shadow:0 0 8px #34d399;flex-shrink:0;"></span><span id="launch-caption-text"></span>`;
    document.body.appendChild(pill);
  });
}

async function setCaption(page, text, visible = true) {
  await page.evaluate(
    ({ t, vis }) => {
      const pill = document.getElementById('launch-caption-pill');
      const el = document.getElementById('launch-caption-text');
      if (el && el.textContent !== t) el.textContent = t;
      if (pill) pill.style.opacity = vis ? '1' : '0';
    },
    { t: text, vis: visible }
  );
}

async function tickAnimation(page, rAFCount = 2) {
  await page.evaluate(
    (n) =>
      new Promise((resolveTick) => {
        let left = n;
        const step = () => {
          if (--left <= 0) resolveTick();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    rAFCount
  );
}

function buildOutroHtml(lang) {
  const isZh = lang === 'zh';
  const copy = isZh
    ? {
        badge: 'v0.3.0 · MIT 开源 · MCP + CLI',
        h1Top: 'AI 生成的界面，',
        h1Acc: '经得起',
        h1End: '真实内容考验。',
        sub: '30 秒一行命令接入 Claude Code、Cursor 与 Antigravity · 100% 本地运行',
        chips: ['设计稿 / 截图 / 网页 URL / 一句话', '5 态混沌几何 G = 100', '15 条动效与 rAF AST'],
      }
    : {
        badge: 'v0.3.0 · Open Source MIT · MCP + CLI',
        h1Top: 'AI-generated UI that',
        h1Acc: 'survives',
        h1End: ' real content.',
        sub: 'One command wires Claude Code, Cursor & Antigravity in 30s · 100% Local',
        chips: ['Figma · Webpage URL · Screenshot · 1 Sentence', '5-State Chaos G = 100', '15 Motion & rAF AST'],
      };

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1280px;
    height: 720px;
    overflow: hidden;
    background: #09110f;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Inter", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    position: relative;
    width: 1280px;
    height: 720px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
    padding: 48px 64px;
    background:
      radial-gradient(760px 500px at 50% 24%, rgba(16, 185, 129, 0.24), transparent 68%),
      radial-gradient(520px 380px at 20% 88%, rgba(8, 145, 178, 0.14), transparent 64%),
      linear-gradient(160deg, #091310 0%, #0d1117 60%, #08120f 100%);
  }
  .grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(52, 211, 153, 0.055) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(52, 211, 153, 0.055) 1px, transparent 1px);
    background-size: 40px 40px;
    mask-image: radial-gradient(ellipse 78% 78% at 50% 50%, #000 40%, transparent 100%);
  }
  .brand-row {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(52, 211, 153, 0.3);
    color: #f0fdf7;
    font-size: 19px;
    font-weight: 750;
  }
  .brand-pill svg { color: #34d399; }
  .ver-pill {
    padding: 9px 16px;
    border-radius: 999px;
    background: rgba(52, 211, 153, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.28);
    color: #34d399;
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 14px;
    font-weight: 700;
  }
  h1 {
    position: relative;
    z-index: 2;
    text-align: center;
    font-size: ${isZh ? 56 : 60}px;
    line-height: ${isZh ? 1.16 : 1.08};
    font-weight: 820;
    letter-spacing: ${isZh ? '-0.025em' : '-0.04em'};
    color: #f0fdf7;
  }
  h1 .acc { color: #34d399; }
  .sub {
    position: relative;
    z-index: 2;
    font-size: 19px;
    color: #a6c4b8;
    font-weight: 450;
    text-align: center;
  }
  .cmd-box {
    position: relative;
    z-index: 2;
    margin-top: 6px;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    padding: 18px 34px;
    border-radius: 18px;
    background: #050a08;
    border: 1.5px solid rgba(52, 211, 153, 0.55);
    box-shadow: 0 20px 54px rgba(16, 185, 129, 0.22), 0 0 0 4px rgba(52, 211, 153, 0.08);
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 28px;
    font-weight: 750;
    color: #f0fdf7;
  }
  .cmd-box .p { color: #34d399; }
  .chips {
    position: relative;
    z-index: 2;
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 7px 15px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(52, 211, 153, 0.2);
    color: #c5e3d6;
    font-size: 13.5px;
    font-weight: 600;
  }
  .chip i { width: 7px; height: 7px; border-radius: 50%; background: #34d399; display: block; }
  .urls {
    position: relative;
    z-index: 2;
    margin-top: 6px;
    display: flex;
    gap: 24px;
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 14.5px;
    font-weight: 650;
    color: #6ee7b7;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="grid"></div>
    <div class="brand-row">
      <span class="brand-pill">${BRAND_MARK_SVG} Sturdy UI</span>
      <span class="ver-pill">${copy.badge}</span>
    </div>
    <h1>${copy.h1Top}<br><span class="acc">${copy.h1Acc}</span>${copy.h1End}</h1>
    <p class="sub">${copy.sub}</p>
    <div class="cmd-box"><span class="p">$</span> npx sturdyui setup</div>
    <div class="chips">
      ${copy.chips.map((c) => `<span class="chip"><i></i>${c}</span>`).join('')}
    </div>
    <div class="urls">
      <span>wangjian-damon.github.io/sturdyui</span>
      <span>&middot;</span>
      <span>github.com/Wangjian-damon/sturdyui</span>
    </div>
  </div>
</body>
</html>`;
}

async function renderLanguageVideo(browser, baseUrl, lang, workDir) {
  const isZh = lang === 'zh';
  const captions = isZh
    ? {
        hero: '--url 网页参考实时反解析 · 120fps 一镜到底官网',
        core: '4 层自动化门禁 · 6 轴精密六边形雷达 HUD',
        craft: '5 态混沌压测爆版 → 定位 file:line 自动自愈 (G = 100)',
        showcase: '设计参考 · 截图 · 高密度图 · 一句话 → 迅速还原 4 套真应用',
      }
    : {
        hero: 'Live --url Webpage Extraction · 120fps One-Take Site',
        core: '4-Tier Automated Gate · 6-Axis Hexagonal Radar HUD',
        craft: '5-State Chaos Failure → Exact file:line Self-Heal (G = 100)',
        showcase: 'Design Ref · Screenshot · Dense UI · 1 Sentence → 4 Real Apps',
      };

  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });

  await page.goto(`${baseUrl}/?lang=${lang}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  await installCaptionOverlay(page);

  const metrics = await page.evaluate(() => {
    const core = document.getElementById('core');
    const craft = document.getElementById('craft');
    const showcase = document.getElementById('showcase');
    const vh = window.innerHeight;
    return {
      vh,
      coreTop: core.offsetTop,
      coreSpan: Math.max(1, core.offsetHeight - vh),
      craftTop: craft.offsetTop,
      craftSpan: Math.max(1, craft.offsetHeight - vh),
      showcaseTop: showcase.offsetTop,
    };
  });

  // -------------------------------------------------------------------------
  // Clip 1 (6.2s = 186 frames): Hero -> Portal -> Flow Map -> Hex Radar HUD
  // -------------------------------------------------------------------------
  const clip1Path = join(workDir, `clip1-${lang}.mp4`);
  const clip1Pipe = spawnFfmpegPipe(clip1Path);
  const clip1Frames = Math.round(6.2 * FPS);

  // Keep caption hidden on Hero (0..1.35s) so the live top navbar stays 100% unobstructed
  try {
    await setCaption(page, captions.hero, false);
    for (let f = 0; f < clip1Frames; f++) {
      const t = f / FPS;

      // Click Hero Gate Pulse orb at 0.55s
      if (f === Math.round(0.55 * FPS)) {
        await page.click('#gate-orb');
      }

      // Continuous eased one-take scroll from Hero (0) -> Core Stage C (90%)
      if (t >= 1.15 && t <= 4.75) {
        const u = (t - 1.15) / (4.75 - 1.15);
        const targetY = Math.round(
          easeInOutCubic(u) * (metrics.coreTop + metrics.coreSpan * 0.90)
        );
        await page.evaluate((y) => window.scrollTo(0, y), targetY);
      }

      if (f === Math.round(1.55 * FPS)) {
        await setCaption(page, captions.hero, true);
      }
      if (f === Math.round(2.85 * FPS)) {
        await setCaption(page, captions.core, true);
      }

      // Click Hex Radar metric pill ("4 Live Demos") at 5.05s to animate radar live
      if (f === Math.round(5.05 * FPS)) {
        await page.click('[data-perf-metric="demos"]');
      }

      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clip1Pipe.writeFrame(frameBuf);
    }
    await clip1Pipe.finish();
  } catch (err) {
    clip1Pipe.abort();
    throw err;
  }

  // -------------------------------------------------------------------------
  // Clip 2 (4.2s = 126 frames): #craft Phase 3 Before -> After Chaos Self-Heal
  // -------------------------------------------------------------------------
  const clip2Path = join(workDir, `clip2-${lang}.mp4`);
  const clip2Pipe = spawnFfmpegPipe(clip2Path);
  const clip2Frames = Math.round(4.2 * FPS);

  try {
    const craftPhase3Y = Math.round(metrics.craftTop + metrics.craftSpan * 0.88);
    await page.evaluate((y) => window.scrollTo(0, y), craftPhase3Y);
    await page.waitForTimeout(350);
    await page.click('#heal-btn-before');
    await setCaption(page, captions.craft);
    await page.waitForTimeout(260);

    for (let f = 0; f < clip2Frames; f++) {
      if (f === Math.round(1.65 * FPS)) {
        await page.click('#heal-btn-after');
      }
      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clip2Pipe.writeFrame(frameBuf);
    }
    await clip2Pipe.finish();
  } catch (err) {
    clip2Pipe.abort();
    throw err;
  }

  // -------------------------------------------------------------------------
  // Clip 3 (5.8s = 174 frames): #showcase 4 Reference Inputs -> 4 Real Apps
  // -------------------------------------------------------------------------
  const clip3Path = join(workDir, `clip3-${lang}.mp4`);
  const clip3Pipe = spawnFfmpegPipe(clip3Path);
  const clip3Frames = Math.round(5.8 * FPS);

  try {
    await page.evaluate((y) => window.scrollTo(0, y), metrics.showcaseTop + 40);
    await setCaption(page, captions.showcase);
    await page.waitForTimeout(350);

    for (let f = 0; f < clip3Frames; f++) {
      if (f === Math.round(1.35 * FPS)) {
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="1"]');
      } else if (f === Math.round(2.85 * FPS)) {
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="2"]');
      } else if (f === Math.round(4.30 * FPS)) {
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="3"]');
      }
      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clip3Pipe.writeFrame(frameBuf);
    }
    await clip3Pipe.finish();
  } catch (err) {
    clip3Pipe.abort();
    throw err;
  }
  await page.close();

  // -------------------------------------------------------------------------
  // Clip 4 (2.8s): High-contrast CTA End-Card
  // -------------------------------------------------------------------------
  const outroPng = join(workDir, `outro-${lang}.png`);
  const outroPage = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await outroPage.setContent(buildOutroHtml(lang), { waitUntil: 'load' });
  await outroPage.waitForTimeout(100);
  await outroPage.screenshot({ path: outroPng, type: 'png' });
  await outroPage.close();

  // -------------------------------------------------------------------------
  // Assemble final X-compatible 1920x1080 H.264 MP4 with 0.35s xfade joins
  // -------------------------------------------------------------------------
  const fade = 0.35;
  const d1 = 6.2;
  const d2 = 4.2;
  const d3 = 5.8;
  const d4 = 2.8;
  const off1 = (d1 - fade).toFixed(2);
  const off2 = (d1 + d2 - 2 * fade).toFixed(2);
  const off3 = (d1 + d2 + d3 - 3 * fade).toFixed(2);

  const outMp4 = join(OUT_DIR, `sturdyui-launch-${lang}.mp4`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', clip1Path,
      '-i', clip2Path,
      '-i', clip3Path,
      '-loop', '1', '-t', String(d4), '-r', String(FPS), '-i', outroPng,
      '-filter_complex',
      `[0:v]settb=AVTB,fps=${FPS},format=yuv420p[v0];` +
      `[1:v]settb=AVTB,fps=${FPS},format=yuv420p[v1];` +
      `[2:v]settb=AVTB,fps=${FPS},format=yuv420p[v2];` +
      `[3:v]settb=AVTB,fps=${FPS},scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p[v3];` +
      `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${off1}[f01];` +
      `[f01][v2]xfade=transition=fade:duration=${fade}:offset=${off2}[f02];` +
      `[f02][v3]xfade=transition=fade:duration=${fade}:offset=${off3},setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,format=yuv420p[out]`,
      '-map', '[out]',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level', '4.1',
      '-pix_fmt', 'yuv420p',
      '-color_range', 'tv',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-preset', 'slow',
      '-crf', '19',
      '-r', String(FPS),
      '-movflags', '+faststart',
      outMp4,
    ],
    { stdio: 'pipe' }
  );

  const mb = (statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`  ✓ ${outMp4} (1920x1080 @ ${FPS}fps, ${mb} MB)`);
  return outMp4;
}

async function main() {
  const langIdx = process.argv.indexOf('--lang');
  const requestedLang = langIdx !== -1 ? process.argv[langIdx + 1] : null;
  const langs = requestedLang === 'en' || requestedLang === 'zh' ? [requestedLang] : ['en', 'zh'];

  mkdirSync(OUT_DIR, { recursive: true });
  let workDir;
  let server;
  let browser;

  try {
    workDir = mkdtempSync(join(tmpdir(), 'sturdyui-launch-video-'));
    const srv = await startStaticServer(SITE_DIR);
    server = srv.server;
    browser = await launchHeadlessChromium();
    for (const lang of langs) {
      console.log(`[render-launch-video] Recording 1080p launch video (${lang.toUpperCase()})...`);
      await renderLanguageVideo(browser, srv.baseUrl, lang, workDir);
    }
  } finally {
    await browser?.close();
    server?.close();
    if (workDir) rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[render-launch-video] FAILED:', err);
  process.exit(1);
});
