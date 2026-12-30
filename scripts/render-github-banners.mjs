#!/usr/bin/env node
/**
 * Renders flagship, brand-unified GitHub README visual assets for Sturdy UI:
 *   1. docs/assets/readme-hero-light.png     (1440x600, EN Light GitHub theme)
 *   2. docs/assets/readme-hero-dark.png      (1440x600, EN Dark GitHub theme)
 *   3. docs/assets/readme-hero-light-zh.png  (1440x600, ZH Light GitHub theme)
 *   4. docs/assets/readme-hero-dark-zh.png   (1440x600, ZH Dark GitHub theme)
 *   5. docs/assets/official-site-strip-en.png (1440x430, 3-panel live site triptych EN)
 *   6. docs/assets/official-site-strip-zh.png (1440x430, 3-panel live site triptych ZH)
 *   7. docs/assets/social-preview.png        (1280x640, GitHub Social Preview card)
 *
 * All product previews are REAL live captures of the Sturdy UI Official Site
 * (`examples/sturdyui-motion-site/`) and verified real apps (MintLedger, EchoPod, VoltGrid).
 */
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchHeadlessChromium } from '../packages/verifiers-fast/dist/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SITE_DIR = join(REPO_ROOT, 'examples', 'sturdyui-motion-site');
const ASSETS_DIR = join(REPO_ROOT, 'docs', 'assets');
const SHOWCASE_DIR = join(ASSETS_DIR, 'showcase');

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

function toDataUri(filePath) {
  return `data:image/png;base64,${readFileSync(filePath).toString('base64')}`;
}

function bufToDataUri(buf) {
  return `data:image/png;base64,${buf.toString('base64')}`;
}

const BRAND_MARK_SVG = `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
  <path d="M16 2.5 C18.2 2.5 19.4 4.8 21.4 5.6 C23.4 6.4 25.9 5.5 27.3 7.1 C28.7 8.7 27.6 11.1 28.4 13.1 C29.2 15.1 31.2 16.5 30.8 18.7 C30.4 20.9 28 21.6 27.2 23.6 C26.4 25.6 27.2 28.1 25.4 29.3 C23.6 30.5 21.4 29.1 19.4 29.7 C17.4 30.3 15.9 32 13.8 31.4 C11.7 30.8 11.1 28.4 9.1 27.6 C7.1 26.8 4.6 27.7 3.4 26 C2.2 24.3 3.4 22 2.7 20 C2 18 0.3 16.4 0.8 14.3 C1.3 12.2 3.7 11.6 4.6 9.6 C5.5 7.6 4.8 5.1 6.5 3.9 C8.2 2.7 10.4 4 12.4 3.4 C14.2 2.8 14.7 2.5 16 2.5 Z" fill="currentColor" opacity="0.16"/>
  <rect x="6.5" y="6.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" stroke-width="2.2"/>
  <path d="M11.5 16.3 L14.7 19.5 L20.8 13" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

async function captureOfficialSitePanels(browser, baseUrl, lang) {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 880 },
    deviceScaleFactor: 1,
  });

  await page.goto(`${baseUrl}/?lang=${lang}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  // 1. Hero capture
  const heroBuf = await page.screenshot({ type: 'png' });

  // 2. #core Stage C crisp Hexagonal Radar HUD
  await page.evaluate(() => {
    const core = document.getElementById('core');
    if (core) {
      const top = core.offsetTop;
      const travel = Math.max(1, core.offsetHeight - window.innerHeight);
      window.scrollTo(0, Math.round(top + travel * 0.90));
    }
  });
  await page.waitForTimeout(550);
  const radarBuf = await page.screenshot({ type: 'png' });

  // 3. #showcase Reference-to-App Wavefront Stage
  await page.evaluate(() => {
    const sc = document.getElementById('showcase');
    if (sc) {
      window.scrollTo(0, sc.offsetTop + 40);
    }
  });
  await page.waitForTimeout(550);
  const showcaseBuf = await page.screenshot({ type: 'png' });

  await page.close();
  return {
    hero: bufToDataUri(heroBuf),
    radar: bufToDataUri(radarBuf),
    showcase: bufToDataUri(showcaseBuf),
  };
}

function buildHeroBannerHtml({ theme, lang, width, height, radarImg, mintImg, echoImg, voltImg }) {
  const isDark = theme === 'dark';
  const isZh = lang === 'zh';
  const isCompact = width <= 1280;

  const copy = isZh
    ? {
        badge: 'v0.3.0 · MIT · MCP + CLI',
        h1Top: 'AI 生成的界面，',
        h1Accent: '经得起',
        h1Rest: '真实内容考验。',
        sub: '把设计参考、截图、网页 URL 或一句话编译为锁定契约（DESIGN.md + MOTION.md），经 4 层混沌门禁与防震荡棘轮验证，稳定交付 G = 100 真应用。',
        cmdMeta: 'Claude Code · Cursor · Antigravity',
        chips: ['4 层混沌门禁 · G=100', '15 条动效/rAF AST', '100% 本地零云端'],
        topCap: '120fps 官网实证 · --url 反解析',
        topBadge: 'G: 100 · PASS',
        cardMintTag: '设计参考还原',
        cardMintTitle: 'MintLedger · 桌面 + 移动',
        cardMobileTag: '截图参考还原',
        cardMobileTitle: 'EchoPod & VoltGrid',
      }
    : {
        badge: 'v0.3.0 · MIT · MCP + CLI',
        h1Top: 'AI-generated UI that',
        h1Accent: 'survives',
        h1Rest: ' real content.',
        sub: 'Compile Figma, webpage URLs, screenshots, or 1 sentence into locked DESIGN.md + MOTION.md contracts — auto-verified through 4-tier chaos & 120fps motion gates.',
        cmdMeta: 'Claude Code · Cursor · Antigravity',
        chips: ['4-Tier Chaos Gate · G=100', '15 Motion & rAF AST', '100% Local · MIT'],
        topCap: '120fps Official Site · --url Proof',
        topBadge: 'G: 100 · PASS',
        cardMintTag: 'DESIGN REF',
        cardMintTitle: 'MintLedger · Web + H5',
        cardMobileTag: 'SCREENSHOT',
        cardMobileTitle: 'EchoPod & VoltGrid',
      };

  const bg = isDark
    ? 'radial-gradient(880px 560px at 82% 18%, rgba(16, 185, 129, 0.22), transparent 64%), radial-gradient(640px 440px at 14% 92%, rgba(8, 145, 178, 0.14), transparent 62%), linear-gradient(150deg, #0b1210 0%, #0d1117 58%, #0a1411 100%)'
    : 'radial-gradient(860px 540px at 84% 16%, rgba(15, 157, 110, 0.16), transparent 62%), radial-gradient(600px 420px at 12% 94%, rgba(8, 145, 178, 0.09), transparent 62%), linear-gradient(150deg, #f4fbf7 0%, #ffffff 55%, #eef8f3 100%)';

  const ink = isDark ? '#f0fdf7' : '#0b1c16';
  const ink2 = isDark ? '#a6c4b8' : '#355447';
  const accent = isDark ? '#2dd49c' : '#0f9d6e';
  const pillBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.92)';
  const pillBorder = isDark ? 'rgba(52, 211, 153, 0.24)' : 'rgba(15, 157, 110, 0.22)';
  const gridColor = isDark ? 'rgba(52, 211, 153, 0.055)' : 'rgba(15, 157, 110, 0.055)';
  const cardBg = isDark ? 'rgba(14, 24, 21, 0.88)' : 'rgba(255, 255, 255, 0.94)';
  const cardBorder = isDark ? 'rgba(52, 211, 153, 0.22)' : 'rgba(11, 28, 22, 0.11)';
  const cardShadow = isDark
    ? '0 22px 46px rgba(0, 0, 0, 0.52), 0 0 0 1px rgba(52, 211, 153, 0.14)'
    : '0 18px 40px rgba(11, 28, 22, 0.09), 0 2px 8px rgba(11, 28, 22, 0.05)';
  const outerBorder = isDark ? 'rgba(52, 211, 153, 0.2)' : 'rgba(15, 157, 110, 0.18)';

  const padX = isCompact ? 50 : 58;
  const padY = isCompact ? 42 : 44;
  const h1Size = isZh ? (isCompact ? 44 : 49) : (isCompact ? 46 : 52);

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${isDark ? '#0d1117' : '#ffffff'};
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Inter", "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    border-radius: ${isCompact ? 0 : 22}px;
    border: ${isCompact ? 'none' : `1px solid ${outerBorder}`};
    background: ${bg};
    overflow: hidden;
    display: grid;
    grid-template-columns: ${isCompact ? '1.02fr 0.98fr' : '1.04fr 0.96fr'};
    gap: ${isCompact ? 34 : 44}px;
    align-items: center;
    padding: ${padY}px ${padX}px;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, ${gridColor} 1px, transparent 1px),
      linear-gradient(to bottom, ${gridColor} 1px, transparent 1px);
    background-size: 40px 40px;
    mask-image: radial-gradient(ellipse 85% 85% at 52% 48%, #000 45%, transparent 100%);
    pointer-events: none;
  }
  .left {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: ${isCompact ? 18 : 20}px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border-radius: 999px;
    background: ${pillBg};
    border: 1px solid ${pillBorder};
    color: ${ink};
    font-size: 15px;
    font-weight: 700;
    letter-spacing: -0.01em;
    box-shadow: ${isDark ? '0 4px 14px rgba(0,0,0,0.3)' : '0 4px 14px rgba(15,157,110,0.08)'};
  }
  .brand-pill svg { color: ${accent}; }
  .ver-pill {
    display: inline-flex;
    align-items: center;
    padding: 7px 13px;
    border-radius: 999px;
    background: ${isDark ? 'rgba(45, 212, 156, 0.14)' : 'rgba(15, 157, 110, 0.11)'};
    border: 1px solid ${isDark ? 'rgba(45, 212, 156, 0.28)' : 'rgba(15, 157, 110, 0.2)'};
    color: ${accent};
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 12.5px;
    font-weight: 700;
  }
  h1 {
    font-size: ${h1Size}px;
    line-height: ${isZh ? 1.16 : 1.07};
    font-weight: 820;
    letter-spacing: ${isZh ? '-0.025em' : '-0.04em'};
    color: ${ink};
  }
  h1 .acc { color: ${accent}; }
  .sub {
    font-size: ${isZh ? 16 : 17.5}px;
    line-height: 1.56;
    color: ${ink2};
    max-width: ${isZh ? 610 : 580}px;
    font-weight: 450;
  }
  .cmd-pill {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    width: fit-content;
    padding: 13px 20px;
    border-radius: 15px;
    background: ${isDark ? '#060c0a' : '#0b1c16'};
    border: 1px solid ${isDark ? 'rgba(45, 212, 156, 0.34)' : 'rgba(11, 28, 22, 0.16)'};
    box-shadow: ${isDark ? '0 14px 32px rgba(0, 0, 0, 0.5)' : '0 14px 30px rgba(11, 28, 22, 0.18)'};
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
  }
  .cmd-code {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: #f0fdf7;
    font-size: 16px;
    font-weight: 700;
  }
  .cmd-code .prompt { color: #34d399; }
  .cmd-div {
    width: 1px;
    height: 18px;
    background: rgba(255, 255, 255, 0.18);
  }
  .cmd-meta {
    color: #8fd3b7;
    font-size: 12.5px;
    font-weight: 600;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
    margin-top: 2px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    background: ${pillBg};
    border: 1px solid ${cardBorder};
    color: ${ink2};
    font-size: 12.5px;
    font-weight: 650;
  }
  .chip .dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: ${accent};
  }

  /* Right Bento Proof Stack */
  .right {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: 100%;
    justify-content: center;
  }
  .bento-top {
    border-radius: 18px;
    background: ${cardBg};
    border: 1px solid ${cardBorder};
    box-shadow: ${cardShadow};
    overflow: hidden;
  }
  .win-bar {
    height: 32px;
    padding: 0 13px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid ${cardBorder};
    background: ${isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15, 157, 110, 0.04)'};
  }
  .dots { display: flex; gap: 5px; }
  .dots i { width: 8px; height: 8px; border-radius: 50%; display: block; }
  .dots i:nth-child(1) { background: #ff5f56; }
  .dots i:nth-child(2) { background: #ffbd2e; }
  .dots i:nth-child(3) { background: #27c93f; }
  .win-title {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 11px;
    font-weight: 650;
    color: ${ink2};
  }
  .win-badge {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 10.5px;
    font-weight: 750;
    color: ${accent};
    padding: 2px 8px;
    border-radius: 999px;
    background: ${isDark ? 'rgba(45, 212, 156, 0.16)' : 'rgba(15, 157, 110, 0.12)'};
  }
  .radar-wrap {
    position: relative;
    height: ${isCompact ? 276 : 264}px;
    overflow: hidden;
    background: #0d8f5f;
  }
  .radar-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center ${isCompact ? '56%' : '48%'};
    display: block;
  }

  .bento-bottom {
    display: grid;
    grid-template-columns: 1.15fr 0.85fr;
    gap: 14px;
  }
  .mini-card {
    border-radius: 16px;
    background: ${cardBg};
    border: 1px solid ${cardBorder};
    box-shadow: ${cardShadow};
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }
  .mini-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 0 2px;
  }
  .mini-tag {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 10px;
    font-weight: 750;
    color: ${accent};
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .mini-title {
    font-size: 11.5px;
    font-weight: 700;
    color: ${ink};
    white-space: nowrap;
  }
  .mini-shot {
    height: ${isCompact ? 154 : 148}px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid ${cardBorder};
    background: #0f172a;
  }
  .mini-shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .phones-shot {
    height: ${isCompact ? 154 : 148}px;
    border-radius: 10px;
    overflow: hidden;
    background: ${isDark ? 'linear-gradient(135deg, #10211b, #0c1724)' : 'linear-gradient(135deg, #eaf6f0, #eef4ff)'};
    border: 1px solid ${cardBorder};
    display: flex;
    align-items: flex-start;
    justify-content: center;
    gap: 8px;
    padding: 10px 10px 0;
  }
  .phone-frame {
    width: 47%;
    border-radius: 11px 11px 0 0;
    overflow: hidden;
    box-shadow: 0 8px 20px rgba(0,0,0,0.22);
    border: 1px solid rgba(255,255,255,0.25);
    background: #fff;
  }
  .phone-frame img {
    width: 100%;
    height: auto;
    display: block;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="grid-overlay"></div>
    <div class="left">
      <div class="brand-row">
        <span class="brand-pill">${BRAND_MARK_SVG} Sturdy UI</span>
        <span class="ver-pill">${copy.badge}</span>
      </div>
      <h1>${copy.h1Top}<br><span class="acc">${copy.h1Accent}</span>${copy.h1Rest}</h1>
      <p class="sub">${copy.sub}</p>
      <div class="cmd-pill">
        <span class="cmd-code"><span class="prompt">$</span> npx sturdyui setup</span>
        <span class="cmd-div"></span>
        <span class="cmd-meta">${copy.cmdMeta}</span>
      </div>
      <div class="chips">
        ${copy.chips.map((c) => `<span class="chip"><span class="dot"></span>${c}</span>`).join('')}
      </div>
    </div>

    <div class="right">
      <div class="bento-top">
        <div class="win-bar">
          <span class="dots"><i></i><i></i><i></i></span>
          <span class="win-title">${copy.topCap}</span>
          <span class="win-badge">${copy.topBadge}</span>
        </div>
        <div class="radar-wrap">
          <img src="${radarImg}" alt="Hexagonal Radar HUD" />
        </div>
      </div>

      <div class="bento-bottom">
        <div class="mini-card">
          <div class="mini-head">
            <span class="mini-tag">${copy.cardMintTag}</span>
            <span class="mini-title">${copy.cardMintTitle}</span>
          </div>
          <div class="mini-shot">
            <img src="${mintImg}" alt="MintLedger" />
          </div>
        </div>
        <div class="mini-card">
          <div class="mini-head">
            <span class="mini-tag">${copy.cardMobileTag}</span>
            <span class="mini-title">${copy.cardMobileTitle}</span>
          </div>
          <div class="phones-shot">
            <div class="phone-frame"><img src="${echoImg}" alt="EchoPod" /></div>
            <div class="phone-frame"><img src="${voltImg}" alt="VoltGrid" /></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildOfficialSiteStripHtml({ lang, panels }) {
  const isZh = lang === 'zh';
  const cards = isZh
    ? [
        { num: '01', title: '一镜到底首屏 · Gate Pulse 门禁球', tag: 'npx sturdyui setup', img: panels.hero },
        { num: '02', title: '6 轴精密六边形雷达 HUD', tag: '4 层门禁 · 防震荡棘轮', img: panels.radar },
        { num: '03', title: '4 套参考来源还原真应用', tag: '有机波阵面 · G = 100', img: panels.showcase },
      ]
    : [
        { num: '01', title: 'One-Take Hero · Live Gate Pulse', tag: 'npx sturdyui setup', img: panels.hero },
        { num: '02', title: '6-Axis Hexagonal Radar HUD', tag: '4-Tier Gate · Ratchet', img: panels.radar },
        { num: '03', title: '4 Reference-Restored Real Apps', tag: 'Wavefront · G = 100', img: panels.showcase },
      ];

  const footer = isZh
    ? '活样板自举证明：Sturdy UI 120fps 官网本身通过 --url 网页参考反解析构建，实测 sturdyui parity 100/100 · 点击图片直达在线体验 →'
    : 'Live --url Webpage Proof: the 120fps Sturdy UI Official Website itself was extracted via --url and verified at sturdyui parity 100/100 · Click to explore live →';

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1440px;
    height: 430px;
    overflow: hidden;
    background: #0b1411;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Inter", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap {
    width: 1440px;
    height: 430px;
    border-radius: 20px;
    background:
      radial-gradient(640px 360px at 50% 0%, rgba(16, 185, 129, 0.22), transparent 70%),
      linear-gradient(160deg, #0b1512 0%, #0d1117 100%);
    border: 1px solid rgba(52, 211, 153, 0.24);
    padding: 20px 22px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    flex: 1;
    min-height: 0;
  }
  .card {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(52, 211, 153, 0.2);
    border-radius: 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 14px 30px rgba(0, 0, 0, 0.36);
  }
  .shot {
    flex: 1;
    overflow: hidden;
    background: #0d8f5f;
  }
  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center top;
    display: block;
  }
  .meta {
    height: 46px;
    padding: 0 13px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: rgba(8, 16, 13, 0.92);
    border-top: 1px solid rgba(52, 211, 153, 0.16);
  }
  .meta-l {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .num {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 11px;
    font-weight: 800;
    color: #34d399;
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(52, 211, 153, 0.14);
  }
  .title {
    color: #ecfdf5;
    font-size: 12.5px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tag {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 10.5px;
    font-weight: 650;
    color: #8fd3b7;
    white-space: nowrap;
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 4px;
    font-size: 12.5px;
    font-weight: 600;
    color: #a7f3d0;
  }
  .url {
    font-family: "SF Mono", ui-monospace, Menlo, monospace;
    font-size: 11.5px;
    color: #34d399;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(52, 211, 153, 0.12);
    border: 1px solid rgba(52, 211, 153, 0.25);
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="grid">
      ${cards
        .map(
          (c) => `
      <div class="card">
        <div class="shot"><img src="${c.img}" alt="${c.title}" /></div>
        <div class="meta">
          <div class="meta-l">
            <span class="num">${c.num}</span>
            <span class="title">${c.title}</span>
          </div>
          <span class="tag">${c.tag}</span>
        </div>
      </div>`
        )
        .join('')}
    </div>
    <div class="foot">
      <span>${footer}</span>
      <span class="url">wangjian-damon.github.io/sturdyui/</span>
    </div>
  </div>
</body>
</html>`;
}

async function renderHtmlToPng(browser, html, outPath, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(120);
  await page.screenshot({ path: outPath, type: 'png' });
  await page.close();
}

async function main() {
  mkdirSync(ASSETS_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer(SITE_DIR);
  let browser;

  try {
    browser = await launchHeadlessChromium();
    console.log('[render-github-banners] Capturing live official site panels (EN + ZH)...');
    const panelsEn = await captureOfficialSitePanels(browser, baseUrl, 'en');
    const panelsZh = await captureOfficialSitePanels(browser, baseUrl, 'zh');

    const mintImg = toDataUri(join(SHOWCASE_DIR, 'mintledger-overview.png'));
    const echoImg = toDataUri(join(SHOWCASE_DIR, 'echopod-discover.png'));
    const voltImg = toDataUri(join(SHOWCASE_DIR, 'voltgrid-stations.png'));

    const jobs = [
      {
        name: 'readme-hero-light.png',
        w: 1440,
        h: 600,
        html: buildHeroBannerHtml({ theme: 'light', lang: 'en', width: 1440, height: 600, radarImg: panelsEn.radar, mintImg, echoImg, voltImg }),
      },
      {
        name: 'readme-hero-dark.png',
        w: 1440,
        h: 600,
        html: buildHeroBannerHtml({ theme: 'dark', lang: 'en', width: 1440, height: 600, radarImg: panelsEn.radar, mintImg, echoImg, voltImg }),
      },
      {
        name: 'readme-hero-light-zh.png',
        w: 1440,
        h: 600,
        html: buildHeroBannerHtml({ theme: 'light', lang: 'zh', width: 1440, height: 600, radarImg: panelsZh.radar, mintImg, echoImg, voltImg }),
      },
      {
        name: 'readme-hero-dark-zh.png',
        w: 1440,
        h: 600,
        html: buildHeroBannerHtml({ theme: 'dark', lang: 'zh', width: 1440, height: 600, radarImg: panelsZh.radar, mintImg, echoImg, voltImg }),
      },
      {
        name: 'social-preview.png',
        w: 1280,
        h: 640,
        html: buildHeroBannerHtml({ theme: 'dark', lang: 'en', width: 1280, height: 640, radarImg: panelsEn.radar, mintImg, echoImg, voltImg }),
      },
      {
        name: 'official-site-strip-en.png',
        w: 1440,
        h: 430,
        html: buildOfficialSiteStripHtml({ lang: 'en', panels: panelsEn }),
      },
      {
        name: 'official-site-strip-zh.png',
        w: 1440,
        h: 430,
        html: buildOfficialSiteStripHtml({ lang: 'zh', panels: panelsZh }),
      },
    ];

    for (const job of jobs) {
      const outPath = join(ASSETS_DIR, job.name);
      await renderHtmlToPng(browser, job.html, outPath, job.w, job.h);
      const kb = (statSync(outPath).size / 1024).toFixed(1);
      console.log(`  ✓ ${job.name} (${job.w}x${job.h}, ${kb} KB)`);
    }
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('[render-github-banners] FAILED:', err);
  process.exit(1);
});
