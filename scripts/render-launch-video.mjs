#!/usr/bin/env node
/**
 * Renders 18-second, 1080p (1920x1080 @ 30fps) outcome-first X/Twitter launch videos:
 * "Drop ANY reference (URL / design ref / screenshot / 1 sentence) -> Get a real app fast."
 *
 * Outputs (ignored by git under .sturdyui-out/launch/):
 *   - .sturdyui-out/launch/sturdyui-launch-en.mp4
 *   - .sturdyui-out/launch/sturdyui-launch-zh.mp4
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
const DEVICE_SCALE_FACTOR = 1.5; // 1280x720 @ 1.5x = native 1920x1080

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

const BRAND_MARK_SVG = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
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
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,format=yuv420p',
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
      done.catch(() => {});
      try {
        proc.kill('SIGKILL');
      } catch {
        /* ignore */
      }
    },
  };
}

async function installOutcomePill(page) {
  await page.evaluate(() => {
    if (document.getElementById('launch-outcome-pill')) return;
    const pill = document.createElement('div');
    pill.id = 'launch-outcome-pill';
    Object.assign(pill.style, {
      position: 'fixed',
      top: '12px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '99999',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '10px',
      padding: '8px 18px',
      borderRadius: '999px',
      background: 'rgba(9, 20, 17, 0.90)',
      border: '1px solid rgba(52, 211, 153, 0.42)',
      boxShadow: '0 12px 30px rgba(0, 0, 0, 0.30)',
      backdropFilter: 'blur(12px)',
      color: '#f0fdf7',
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Inter", sans-serif',
      fontSize: '13.5px',
      fontWeight: '700',
      letterSpacing: '-0.01em',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 180ms ease',
    });
    pill.innerHTML =
      `<span id="launch-pill-tag" style="padding:2px 8px;border-radius:999px;background:rgba(52,211,153,0.18);color:#34d399;font-family:'SF Mono',ui-monospace,Menlo,monospace;font-size:11.5px;font-weight:750;"></span>` +
      `<span id="launch-pill-text"></span>`;
    document.body.appendChild(pill);
  });
}

async function setOutcomePill(page, tag, text, visible = true) {
  await page.evaluate(
    ({ tg, tx, vis }) => {
      const pill = document.getElementById('launch-outcome-pill');
      const tagEl = document.getElementById('launch-pill-tag');
      const txtEl = document.getElementById('launch-pill-text');
      const topBar = document.getElementById('top-bar');
      if (tagEl && tagEl.textContent !== tg) tagEl.textContent = tg;
      if (txtEl && txtEl.textContent !== tx) txtEl.textContent = tx;
      if (pill) pill.style.opacity = vis ? '1' : '0';
      if (topBar) topBar.style.opacity = vis ? '0' : '';
    },
    { tg: tag, tx: text, vis: visible }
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

function buildIntroHookHtml(lang) {
  const isZh = lang === 'zh';
  const copy = isZh
    ? {
        eyebrow: 'Sturdy UI · Claude Code / Cursor / Antigravity 插件',
        h1Top: '丢给 AI 任意参考，',
        h1Acc: '几分钟拿到',
        h1End: '真应用。',
        sub: '不用懂前端、不吃廉价 AI 模板、也不用自己瞪眼改 CSS 错位',
        cards: [
          { tag: '1 个网页链接', out: '复刻同款 120fps 丝滑官网' },
          { tag: '1 张设计参考', out: '桌面 + 手机双端真应用' },
          { tag: '1 张随手截图', out: '高质感可点击 App' },
          { tag: '只说 1 句话', out: '零设计稿出成品并自动修好错位' },
        ],
      }
    : {
        eyebrow: 'Sturdy UI · For Claude Code, Cursor & Antigravity',
        h1Top: 'Drop any reference.',
        h1Acc: 'Get a real app',
        h1End: ' in minutes.',
        sub: 'No generic AI templates. No manual CSS bug-hunting. Real Web Apps & Mini Programs.',
        cards: [
          { tag: '1 Webpage URL', out: '120fps Interactive Website' },
          { tag: '1 Design Ref', out: 'Desktop + Mobile Web App' },
          { tag: '1 Screenshot', out: 'Polished Clickable App' },
          { tag: '1 Sentence', out: 'Zero-Figma App, Auto-Fixed' },
        ],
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
    background: #08110e;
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
    padding: 44px 72px;
    background:
      radial-gradient(840px 520px at 50% 18%, rgba(16, 185, 129, 0.24), transparent 68%),
      radial-gradient(560px 400px at 85% 90%, rgba(8, 145, 178, 0.14), transparent 64%),
      linear-gradient(160deg, #091411 0%, #0d1117 62%, #08120f 100%);
  }
  .grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(52, 211, 153, 0.055) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(52, 211, 153, 0.055) 1px, transparent 1px);
    background-size: 40px 40px;
    mask-image: radial-gradient(ellipse 80% 80% at 50% 50%, #000 42%, transparent 100%);
  }
  .eyebrow {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 18px;
    border-radius: 999px;
    background: rgba(52, 211, 153, 0.12);
    border: 1px solid rgba(52, 211, 153, 0.30);
    color: #6ee7b7;
    font-size: 15px;
    font-weight: 700;
  }
  .eyebrow svg { color: #34d399; }
  h1 {
    position: relative;
    z-index: 2;
    text-align: center;
    font-size: ${isZh ? 58 : 62}px;
    line-height: ${isZh ? 1.15 : 1.07};
    font-weight: 840;
    letter-spacing: ${isZh ? '-0.025em' : '-0.04em'};
    color: #f0fdf7;
  }
  h1 .acc { color: #34d399; }
  .sub {
    position: relative;
    z-index: 2;
    font-size: 20px;
    color: #a6c4b8;
    font-weight: 450;
    text-align: center;
  }
  .cards {
    position: relative;
    z-index: 2;
    margin-top: 10px;
    width: 100%;
    max-width: 1040px;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }
  .card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 20px 24px;
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(52, 211, 153, 0.24);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28);
  }
  .tag {
    padding: 7px 14px;
    border-radius: 10px;
    background: rgba(52, 211, 153, 0.16);
    border: 1px solid rgba(52, 211, 153, 0.30);
    color: #6ee7b7;
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 14.5px;
    font-weight: 750;
    white-space: nowrap;
  }
  .arrow {
    color: #34d399;
    font-size: 20px;
    font-weight: 800;
    flex-shrink: 0;
  }
  .out {
    flex: 1;
    color: #f0fdf7;
    font-size: 18px;
    font-weight: 700;
    text-align: right;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="grid"></div>
    <div class="eyebrow">${BRAND_MARK_SVG}<span>${copy.eyebrow}</span></div>
    <h1>${copy.h1Top}<br><span class="acc">${copy.h1Acc}</span>${copy.h1End}</h1>
    <p class="sub">${copy.sub}</p>
    <div class="cards">
      ${copy.cards
        .map(
          (c) => `
      <div class="card">
        <span class="tag">${c.tag}</span>
        <span class="arrow">&rarr;</span>
        <span class="out">${c.out}</span>
      </div>`
        )
        .join('')}
    </div>
  </div>
</body>
</html>`;
}

function buildOutroHtml(lang) {
  const isZh = lang === 'zh';
  const copy = isZh
    ? {
        badge: '30 秒装好 · 免费开源 MIT · 100% 本地',
        h1Top: '把参考图变成真应用，',
        h1Acc: '一行命令',
        h1End: '直接开用。',
        sub: '自动接入 Claude Code、Cursor 与 Antigravity · 快模型也能稳跑 G = 100',
        chips: ['无需懂前端/CSS', '后台自动修好手机端与长文案错位', '网页 + 微信小程序通用'],
      }
    : {
        badge: '30s Setup · Free Open-Source MIT · 100% Local',
        h1Top: 'Turn any reference into a real app,',
        h1Acc: 'starting in 30s.',
        h1End: '',
        sub: 'Auto-wires Claude Code, Cursor & Antigravity · Even fast models ship clean UI',
        chips: ['No Frontend Skills Needed', 'Auto-Fixes Overlaps & Clipping', 'Web Apps + Mini Programs'],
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
    gap: 22px;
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
    font-size: ${isZh ? 54 : 52}px;
    line-height: ${isZh ? 1.16 : 1.1};
    font-weight: 820;
    letter-spacing: ${isZh ? '-0.025em' : '-0.035em'};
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
    padding: 18px 36px;
    border-radius: 18px;
    background: #050a08;
    border: 1.5px solid rgba(52, 211, 153, 0.55);
    box-shadow: 0 20px 54px rgba(16, 185, 129, 0.24), 0 0 0 4px rgba(52, 211, 153, 0.08);
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 29px;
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
  const pills = isZh
    ? {
        url: { tag: '1 个网页 URL', text: '迅速复刻同款 120fps 一镜到底丝滑官网' },
        mint: { tag: '1 张设计参考', text: '产出桌面 + 手机双端真应用 · MintLedger' },
        echo: { tag: '1 张灵感截图', text: '拒绝廉价 AI 模板 · 暖色编辑风 EchoPod' },
        volt: { tag: '1 张高密度图', text: '320px 手机窄屏零溢出 · 超充站 VoltGrid' },
        pulse: { tag: '只说 1 句话', text: '零设计稿直接出成品 · 极简账单 PulseBill' },
        heal: { tag: '附赠红利', text: '不用肉眼找 CSS 错位 · 后台自动修好长文案与小屏爆版' },
      }
    : {
        url: { tag: '1 WEBPAGE URL', text: 'Replicate a 120fps smooth interactive website fast' },
        mint: { tag: '1 DESIGN REF', text: 'Real Desktop + Mobile Fintech App · MintLedger' },
        echo: { tag: '1 SCREENSHOT', text: 'No ugly AI templates · Warm editorial EchoPod' },
        volt: { tag: '1 DENSE UI REF', text: 'Zero mobile overflow down to 320px · VoltGrid' },
        pulse: { tag: '1 SENTENCE', text: 'Zero Figma needed · Minimal bill tracker PulseBill' },
        heal: { tag: 'AUTO-FIX BONUS', text: 'Zero manual CSS hunting — fixes overlaps before you see it' },
      };

  // -------------------------------------------------------------------------
  // Beat 1 (2.5s): High-impact Outcome Hook Intro Card ("Drop any ref -> Get a real app")
  // -------------------------------------------------------------------------
  const introPng = join(workDir, `intro-${lang}.png`);
  const introPage = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await introPage.setContent(buildIntroHookHtml(lang), { waitUntil: 'load' });
  await introPage.waitForTimeout(100);
  await introPage.screenshot({ path: introPng, type: 'png' });
  await introPage.close();

  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await page.goto(`${baseUrl}/?lang=${lang}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  await installOutcomePill(page);

  const metrics = await page.evaluate(() => {
    const core = document.getElementById('core');
    const craft = document.getElementById('craft');
    const showcase = document.getElementById('showcase');
    const vh = window.innerHeight;
    return {
      coreTop: core.offsetTop,
      coreSpan: Math.max(1, core.offsetHeight - vh),
      craftTop: craft.offsetTop,
      craftSpan: Math.max(1, craft.offsetHeight - vh),
      showcaseTop: showcase.offsetTop,
    };
  });

  // -------------------------------------------------------------------------
  // Beat 2 (4.2s = 126 frames): Outcome #1 — 1 Webpage URL -> 120fps Interactive Site
  // -------------------------------------------------------------------------
  const clipUrlPath = join(workDir, `clip-url-${lang}.mp4`);
  const clipUrlPipe = spawnFfmpegPipe(clipUrlPath);
  const clipUrlFrames = Math.round(4.2 * FPS);

  try {
    // Keep pill hidden on very top hero navbar for 0.85s, then fade in cleanly as scroll starts
    await setOutcomePill(page, pills.url.tag, pills.url.text, false);
    for (let f = 0; f < clipUrlFrames; f++) {
      const t = f / FPS;
      if (f === Math.round(0.35 * FPS)) {
        await page.click('#gate-orb');
      }
      if (t >= 0.75 && t <= 3.75) {
        const u = (t - 0.75) / (3.75 - 0.75);
        const targetY = Math.round(
          easeInOutCubic(u) * (metrics.coreTop + metrics.coreSpan * 0.90)
        );
        await page.evaluate((y) => window.scrollTo(0, y), targetY);
      }
      if (f === Math.round(1.15 * FPS)) {
        await setOutcomePill(page, pills.url.tag, pills.url.text, true);
      }
      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clipUrlPipe.writeFrame(frameBuf);
    }
    await clipUrlPipe.finish();
  } catch (err) {
    clipUrlPipe.abort();
    throw err;
  }

  // -------------------------------------------------------------------------
  // Beat 3 (6.8s = 204 frames): Outcomes #2-#5 — Design / Screenshot / Dense UI / 1-Sentence -> 4 Real Apps
  // -------------------------------------------------------------------------
  const clipAppsPath = join(workDir, `clip-apps-${lang}.mp4`);
  const clipAppsPipe = spawnFfmpegPipe(clipAppsPath);
  const clipAppsFrames = Math.round(6.8 * FPS);

  try {
    await page.evaluate((y) => window.scrollTo(0, y), metrics.showcaseTop + 40);
    await setOutcomePill(page, pills.mint.tag, pills.mint.text, true);
    await page.waitForTimeout(350);

    for (let f = 0; f < clipAppsFrames; f++) {
      if (f === Math.round(1.65 * FPS)) {
        await setOutcomePill(page, pills.echo.tag, pills.echo.text, true);
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="1"]');
      } else if (f === Math.round(3.35 * FPS)) {
        await setOutcomePill(page, pills.volt.tag, pills.volt.text, true);
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="2"]');
      } else if (f === Math.round(5.05 * FPS)) {
        await setOutcomePill(page, pills.pulse.tag, pills.pulse.text, true);
        await page.click('#showcase-picker .showcase-pick-btn[data-app-idx="3"]');
      }
      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clipAppsPipe.writeFrame(frameBuf);
    }
    await clipAppsPipe.finish();
  } catch (err) {
    clipAppsPipe.abort();
    throw err;
  }

  // -------------------------------------------------------------------------
  // Beat 4 (3.0s = 90 frames): Bonus Payoff — Zero Manual CSS Fixing (Before -> After Auto-Heal)
  // -------------------------------------------------------------------------
  const clipHealPath = join(workDir, `clip-heal-${lang}.mp4`);
  const clipHealPipe = spawnFfmpegPipe(clipHealPath);
  const clipHealFrames = Math.round(3.0 * FPS);

  try {
    const craftPhase3Y = Math.round(metrics.craftTop + metrics.craftSpan * 0.88);
    await page.evaluate((y) => window.scrollTo(0, y), craftPhase3Y);
    await page.waitForTimeout(350);
    await page.click('#heal-btn-before');
    await setOutcomePill(page, pills.heal.tag, pills.heal.text, true);
    await page.waitForTimeout(260);

    for (let f = 0; f < clipHealFrames; f++) {
      if (f === Math.round(1.25 * FPS)) {
        await page.click('#heal-btn-after');
      }
      await tickAnimation(page, 2);
      const frameBuf = await page.screenshot({ type: 'jpeg', quality: 93 });
      await clipHealPipe.writeFrame(frameBuf);
    }
    await clipHealPipe.finish();
  } catch (err) {
    clipHealPipe.abort();
    throw err;
  }
  await page.close();

  // -------------------------------------------------------------------------
  // Beat 5 (2.7s): Crisp 30-Second Setup CTA End-Card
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
  // Assemble final X-compatible 1920x1080 H.264 BT.709 MP4 (17.8s total)
  // -------------------------------------------------------------------------
  const fade = 0.35;
  const d0 = 2.5;
  const d1 = 4.2;
  const d2 = 6.8;
  const d3 = 3.0;
  const d4 = 2.7;
  const off1 = (d0 - fade).toFixed(2);
  const off2 = (d0 + d1 - 2 * fade).toFixed(2);
  const off3 = (d0 + d1 + d2 - 3 * fade).toFixed(2);
  const off4 = (d0 + d1 + d2 + d3 - 4 * fade).toFixed(2);

  const outMp4 = join(OUT_DIR, `sturdyui-launch-${lang}.mp4`);
  const tmpMp4 = join(workDir, `raw-${lang}.mp4`);

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loop', '1', '-t', String(d0), '-r', String(FPS), '-i', introPng,
      '-i', clipUrlPath,
      '-i', clipAppsPath,
      '-i', clipHealPath,
      '-loop', '1', '-t', String(d4), '-r', String(FPS), '-i', outroPng,
      '-filter_complex',
      `[0:v]settb=AVTB,fps=${FPS},scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p[v0];` +
      `[1:v]settb=AVTB,fps=${FPS},format=yuv420p[v1];` +
      `[2:v]settb=AVTB,fps=${FPS},format=yuv420p[v2];` +
      `[3:v]settb=AVTB,fps=${FPS},format=yuv420p[v3];` +
      `[4:v]settb=AVTB,fps=${FPS},scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p[v4];` +
      `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${off1}[f01];` +
      `[f01][v2]xfade=transition=fade:duration=${fade}:offset=${off2}[f02];` +
      `[f02][v3]xfade=transition=fade:duration=${fade}:offset=${off3}[f03];` +
      `[f03][v4]xfade=transition=fade:duration=${fade}:offset=${off4},setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,format=yuv420p[out]`,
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
      tmpMp4,
    ],
    { stdio: 'pipe' }
  );

  // Stamp explicit BT.709 VUI metadata & +faststart into H.264 SPS for strict X/Safari playback
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', tmpMp4,
      '-c', 'copy',
      '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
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
      console.log(`[render-launch-video] Recording outcome-first 1080p launch video (${lang.toUpperCase()})...`);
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
