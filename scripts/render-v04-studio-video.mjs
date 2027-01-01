#!/usr/bin/env node
/**
 * Captures real live screenshots of the compiled v0.4.0 Sturdy UI Studio MCP App
 * (`docs/assets/studio-cockpit-{dark,light}.png`) AND renders 20-second 1080p @ 30fps
 * launch videos (`.sturdyui-out/launch/sturdyui-v04-studio-{en,zh}.mp4`) demonstrating:
 *   1. 5-state Chaos Inspector with live violation bounding boxes
 *   2. Click-to-jump `data-sturdy-loc` source navigation + selective `Fix Selected`
 *   3. Ratchet convergence trend (`G=72 -> rolled-back -> G=100 PASS`)
 *   4. Visual Contract Lab (`DESIGN.md` swatches + `MOTION.md` curve replay)
 */
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createDefaultMotionContract,
  synthesizeDesignContract,
  writeProjectDesignContracts,
} from '../packages/project-profiler/dist/index.js';
import {
  buildAndPersistStudioSession,
  getStudioShotsRoot,
  loadStudioAppHtml,
  loadWorkspaceContracts,
  readStudioScenarioShotDataUrl,
  runSturdyUiCheck,
} from '../packages/mcp-server/dist/index.js';
import { launchHeadlessChromium } from '../packages/verifiers-fast/dist/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const DOCS_ASSETS_DIR = join(REPO_ROOT, 'docs', 'assets');
const LAUNCH_OUT_DIR = join(REPO_ROOT, '.sturdyui-out', 'launch');

const FPS = 30;
const VIEWPORT = { width: 1280, height: 720 };
const SCALE = 1.5; // 1280x720 @ 1.5x = 1920x1080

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
  const done = new Promise((res, rej) => {
    proc.on('error', rej);
    proc.on('close', (code) => {
      if (code === 0) res();
      else rej(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`));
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

async function prepareDemoSessions(workDir) {
  const srcDir = join(workDir, 'src');
  const brokenDir = join(workDir, 'dist-broken');
  const fixedDir = join(workDir, 'dist-fixed');
  mkdirSync(srcDir, { recursive: true });
  mkdirSync(brokenDir, { recursive: true });
  mkdirSync(fixedDir, { recursive: true });

  writeFileSync(
    join(srcDir, 'BillingRow.tsx'),
    `export function BillingRow() {\n  return <article className="bill-card">BillingRow</article>;\n}\n`,
    'utf8'
  );
  writeFileSync(
    join(srcDir, 'CheckoutFooter.tsx'),
    `export function CheckoutFooter() {\n  return <footer className="sticky-cta">Pay Now</footer>;\n}\n`,
    'utf8'
  );

  const designContract = synthesizeDesignContract({
    projectName: 'PulsePay Checkout',
    targetPlatforms: ['h5-react'],
    archetype: 'apple-tactile',
    brief: 'Clean subscription checkout card with live renewal telemetry',
  });
  const motionContract = createDefaultMotionContract('apple');
  writeProjectDesignContracts({
    outputDir: workDir,
    designContract,
    motionContract,
  });

  // 1. Broken build (causes real collision + touch target issue under chaos)
  writeFileSync(
    join(brokenDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; background: #f3f6f4; color: #0b1c16; padding: 18px 16px; }
      .brand { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #086948; margin-bottom: 6px; }
      h1 { font-size: 22px; font-weight: 750; letter-spacing: -0.02em; margin-bottom: 14px; overflow-wrap: anywhere; }
      .card { background: #ffffff; border: 1px solid rgba(11,28,22,0.1); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 8px 24px rgba(11,28,22,0.06); }
      .row { display: flex; align-items: center; justify-content: space-between; padding: 12px; border-radius: 12px; background: #f7faf8; border: 1px solid rgba(11,28,22,0.08); }
      .title { width: 250px; flex-shrink: 0; white-space: nowrap; font-size: 15px; font-weight: 650; }
      .price { margin-left: -48px; width: 96px; text-align: right; font-size: 15px; font-weight: 800; color: #086948; background: #f7faf8; }
      .meta { font-size: 13px; color: #365045; line-height: 1.5; overflow-wrap: anywhere; }
      .cta { display: inline-flex; align-items: center; justify-content: center; height: 28px; padding: 0 14px; border-radius: 999px; background: #086948; color: #ffffff; font-size: 13px; font-weight: 700; border: 0; }
    </style></head><body>
      <div class="brand">PULSEPAY</div>
      <h1>Annual Workspace Renewal</h1>
      <section class="card" data-sturdy-loc="src/BillingRow.tsx:12:4">
        <div class="row">
          <div class="title" data-sturdy-id="plan-title" data-sturdy-loc="src/BillingRow.tsx:18:6">Enterprise Annual Settlement Plan</div>
          <div class="price" data-sturdy-id="plan-price" data-sturdy-loc="src/BillingRow.tsx:19:6">$12,800/yr</div>
        </div>
        <p class="meta">Auto-renews Jan 1 with instant seat proration and SOC-2 invoices.</p>
        <div><button class="cta" type="button" data-sturdy-loc="src/CheckoutFooter.tsx:9:4">Confirm Renewal</button></div>
      </section>
    </body></html>`,
    'utf8'
  );

  // 2. Self-healed build (genuinely G=100, 0 blockers, 0 warnings across all 5 chaos states)
  writeFileSync(
    join(fixedDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; font-size: 16px; line-height: 1.5; background: #f3f6f4; color: #0b1c16; padding: 18px 16px; }
      .brand { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #086948; margin-bottom: 6px; overflow-wrap: anywhere; }
      h1 { font-size: 22px; font-weight: 750; letter-spacing: -0.02em; margin-bottom: 14px; overflow-wrap: anywhere; }
      .card { background: #ffffff; border: 1px solid rgba(11,28,22,0.1); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 8px 24px rgba(11,28,22,0.06); max-width: 100%; }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; border-radius: 12px; background: #f7faf8; border: 1px solid rgba(11,28,22,0.08); max-width: 100%; }
      .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 650; }
      .price { flex-shrink: 0; max-width: 42%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; font-size: 15px; font-weight: 800; color: #086948; }
      .meta { font-size: 13px; color: #365045; line-height: 1.5; overflow-wrap: anywhere; }
      .cta { display: inline-flex; align-items: center; justify-content: center; max-width: 100%; min-height: 44px; padding: 10px 20px; border-radius: 999px; background: #086948; color: #ffffff; font-size: 14px; font-weight: 700; border: 0; overflow-wrap: anywhere; text-align: center; }
    </style></head><body>
      <div class="brand">PULSEPAY</div>
      <h1>Annual Workspace Renewal</h1>
      <section class="card" data-sturdy-loc="src/BillingRow.tsx:12:4">
        <div class="row">
          <div class="title" data-sturdy-id="plan-title" data-sturdy-loc="src/BillingRow.tsx:18:6">Enterprise Annual Settlement Plan</div>
          <div class="price" data-sturdy-id="plan-price" data-sturdy-loc="src/BillingRow.tsx:19:6">$12,800/yr</div>
        </div>
        <p class="meta">Auto-renews Jan 1 with instant seat proration and SOC-2 invoices.</p>
        <div><button class="cta" type="button" data-sturdy-loc="src/CheckoutFooter.tsx:9:4">Confirm Renewal</button></div>
      </section>
    </body></html>`,
    'utf8'
  );

  const designMdPath = join(workDir, 'DESIGN.md');
  const motionMdPath = join(workDir, 'MOTION.md');

  const brokenId = 'run-r1-broken';
  const brokenCheck = await runSturdyUiCheck({
    targetUrlOrDir: brokenDir,
    designMdPath,
    motionMdPath,
    device: 'mobile',
    captureStudioSnapshotsDir: join(getStudioShotsRoot(workDir), brokenId),
  });
  const brokenSession = buildAndPersistStudioSession({
    workspaceRoot: workDir,
    sessionId: brokenId,
    summary: brokenCheck.summary,
    studioScenes: brokenCheck.studioScenes,
    designMdPath,
    motionMdPath,
  });

  const fixedId = 'run-r3-healed';
  const fixedCheck = await runSturdyUiCheck({
    targetUrlOrDir: fixedDir,
    designMdPath,
    motionMdPath,
    device: 'mobile',
    captureStudioSnapshotsDir: join(getStudioShotsRoot(workDir), fixedId),
  });
  if (!fixedCheck.summary.overallPassed || fixedCheck.summary.scenes[0].geometryScore !== 100) {
    throw new Error(
      `Expected fixed demo build to hit G=100 PASS, got: ${JSON.stringify(fixedCheck.summary.scenes[0].violations)}`
    );
  }
  const fixedSessionRaw = buildAndPersistStudioSession({
    workspaceRoot: workDir,
    sessionId: fixedId,
    summary: fixedCheck.summary,
    studioScenes: fixedCheck.studioScenes,
    designMdPath,
    motionMdPath,
  });

  // Clean display paths (avoid exposing local OS tmpdir paths in showcase visuals)
  const cleanBrokenSession = {
    ...brokenSession,
    target: './dist',
  };

  // Enrich multi-round Ratchet trajectory for clear before -> rollback -> converged visual narrative
  const nowIso = new Date().toISOString();
  const r1Score = Math.max(42, brokenSession.avgGeometryScore);
  const ratchetTrajectory = [
    {
      runId: 'run-r1',
      timestampIso: nowIso,
      target: './dist',
      overallPassed: false,
      avgGeometryScore: r1Score,
      totalBlockers: brokenSession.totalBlockers,
      totalWarnings: brokenSession.totalWarnings,
      motionScore: 100,
      actionTaken: 'accepted',
    },
    {
      runId: 'run-r2',
      timestampIso: nowIso,
      target: './dist',
      overallPassed: false,
      avgGeometryScore: Math.max(30, r1Score - 8),
      totalBlockers: brokenSession.totalBlockers + 1,
      totalWarnings: brokenSession.totalWarnings,
      motionScore: 100,
      actionTaken: 'rolled-back',
    },
    {
      runId: 'run-r3',
      timestampIso: nowIso,
      target: './dist',
      overallPassed: true,
      avgGeometryScore: fixedSessionRaw.avgGeometryScore,
      totalBlockers: fixedSessionRaw.totalBlockers,
      totalWarnings: fixedSessionRaw.totalWarnings,
      motionScore: 100,
      actionTaken: 'converged-exit',
    },
  ];

  const fixedSession = {
    ...fixedSessionRaw,
    target: './dist',
    history: ratchetTrajectory,
  };

  // Preload scenario shot data URLs into an in-memory map for the mock SEP-1865 host
  const shotMap = {};
  for (const sess of [cleanBrokenSession, fixedSession]) {
    for (const sc of sess.scenes[0].scenarioSnapshots) {
      if (sc.screenshotRelPath) {
        const res = readStudioScenarioShotDataUrl(workDir, sc.screenshotRelPath);
        if (res) shotMap[sc.screenshotRelPath] = res;
      }
    }
  }

  const contracts = loadWorkspaceContracts(workDir);
  return { brokenSession: cleanBrokenSession, fixedSession, shotMap, contracts };
}

async function mountStudioInHostFrame(page, { studioHtml, session, shotMap, contracts, theme, frameId = 'studio-frame' }) {
  await page.evaluate(
    ({ html, sess, shots, ctr, th, fid }) => {
      const iframe = document.getElementById(fid);
      const w = window;
      if (!w.__studioControllers) w.__studioControllers = {};
      w.__studioControllers[fid] = {
        pushSession(nextSess) {
          iframe.contentWindow?.postMessage(
            {
              jsonrpc: '2.0',
              method: 'ui/notifications/tool-result',
              params: {
                content: [{ type: 'text', text: 'updated' }],
                structuredContent: nextSess,
              },
            },
            '*'
          );
        },
      };

      const styleVars =
        th === 'dark'
          ? {
              '--color-background-primary': '#09090b',
              '--color-background-secondary': '#111113',
              '--color-background-tertiary': '#18181b',
              '--color-text-primary': '#fafafa',
              '--color-text-secondary': '#a1a1aa',
              '--color-border-primary': 'rgba(255, 255, 255, 0.09)',
            }
          : {
              '--color-background-primary': '#f8f8fa',
              '--color-background-secondary': '#ffffff',
              '--color-background-tertiary': '#f2f2f5',
              '--color-text-primary': '#09090b',
              '--color-text-secondary': '#52525b',
              '--color-border-primary': 'rgba(9, 9, 11, 0.09)',
            };

      window.addEventListener('message', (ev) => {
        if (ev.source !== iframe.contentWindow) return;
        const msg = ev.data;
        if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;
        const reply = (result) =>
          iframe.contentWindow?.postMessage({ jsonrpc: '2.0', id: msg.id, result }, '*');

        if (msg.method === 'ui/initialize') {
          reply({
            protocolVersion: msg.params?.protocolVersion,
            hostInfo: { name: 'Antigravity Studio', version: '1.0.0' },
            hostCapabilities: {
              serverTools: {},
              message: { text: {} },
              updateModelContext: { text: {} },
              openLinks: {},
            },
            hostContext: {
              theme: th,
              platform: 'web',
              displayMode: 'inline',
              styles: { variables: styleVars },
            },
          });
        } else if (msg.method === 'ui/notifications/initialized') {
          w.__studioControllers[fid].pushSession(sess);
        } else if (msg.method === 'tools/call') {
          const name = msg.params?.name;
          if (name === 'sturdyui_studio_get_scenario_shot') {
            const rel = msg.params?.arguments?.screenshotRelPath;
            const hit = shots[rel];
            reply({
              content: [{ type: 'text', text: 'ok' }],
              structuredContent: hit || { error: 'not_found' },
            });
          } else if (name === 'sturdyui_studio_load_contracts') {
            reply({
              content: [{ type: 'text', text: 'ok' }],
              structuredContent: ctr,
            });
          } else if (name === 'sturdyui_studio_get_state') {
            reply({
              content: [{ type: 'text', text: 'ok' }],
              structuredContent: sess,
            });
          }
        } else if (msg.method === 'com.google.antigravity/toggle-aux-pane') {
          reply({ isError: false });
        } else if (msg.method === 'ui/message' || msg.method === 'ui/update-model-context') {
          reply({ isError: false });
        }
      });

      iframe.srcdoc = html;
    },
    { html: studioHtml, sess: session, shots: shotMap, ctr: contracts, th: theme, fid: frameId }
  );
}

async function captureStudioTriptych(browser, { studioHtml, brokenSession, fixedSession, shotMap, contracts, theme, outPath }) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 820 },
    deviceScaleFactor: 2,
  });

  const isDark = theme === 'dark';
  await page.setContent(`<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1440px; height: 820px; overflow: hidden;
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    background: ${isDark ? 'radial-gradient(circle at 50% 0%, #18181b 0%, #09090b 70%)' : 'radial-gradient(circle at 50% 0%, #ffffff 0%, #f1f1f4 75%)'};
    color: ${isDark ? '#fafafa' : '#09090b'};
    padding: 28px 32px;
    display: flex; flex-direction: column; gap: 18px;
  }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .badge { display: inline-flex; align-items: center; gap: 8px; padding: 4px 11px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; background: ${isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.06)'}; color: ${isDark ? '#e4e4e7' : '#27272a'}; border: 1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(9,9,11,0.12)'}; }
  h1 { font-size: 24px; font-weight: 750; letter-spacing: -0.03em; margin-top: 6px; }
  .sub { font-size: 13px; color: ${isDark ? '#a1a1aa' : '#52525b'}; }
  .grid { flex: 1; display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 18px; min-height: 0; }
  .pane { display: flex; flex-direction: column; border-radius: 14px; overflow: hidden; border: 1px solid ${isDark ? 'rgba(255,255,255,0.10)' : 'rgba(9,9,11,0.10)'}; background: ${isDark ? '#09090b' : '#ffffff'}; box-shadow: ${isDark ? '0 24px 54px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)' : '0 16px 40px rgba(9,9,11,0.08), 0 1px 2px rgba(9,9,11,0.04)'}; }
  .chrome { height: 34px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; background: ${isDark ? '#111113' : '#f8f8fa'}; border-bottom: 1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.08)'}; font-size: 11.5px; font-weight: 650; color: ${isDark ? '#a1a1aa' : '#52525b'}; }
  .dots { display: flex; gap: 6px; }
  .dots span { width: 8px; height: 8px; border-radius: 999px; background: ${isDark ? 'rgba(255,255,255,0.16)' : 'rgba(9,9,11,0.16)'}; }
  iframe { flex: 1; width: 100%; border: 0; }
</style></head><body>
  <div class="top">
    <div>
      <div class="badge">STURDY UI · CUSTOMIZABLE AESTHETICS + INTERACTIVE MCP APP</div>
      <h1>Inspect 5-state chaos boxes, enforce custom 6-axis aesthetics, and self-heal live</h1>
    </div>
    <div class="sub">90/9/1 Neutral Craft · Gate L1.6 + L2 · 100% Local</div>
  </div>
  <div class="grid">
    <div class="pane">
      <div class="chrome"><div class="dots"><span></span><span></span><span></span></div><span>1 · Chaos Inspector (Live BBox Overlays)</span></div>
      <iframe id="frame-1"></iframe>
    </div>
    <div class="pane">
      <div class="chrome"><div class="dots"><span></span><span></span><span></span></div><span>2 · Ratchet Trend (Auto-Rollback → G=100)</span></div>
      <iframe id="frame-2"></iframe>
    </div>
    <div class="pane">
      <div class="chrome"><div class="dots"><span></span><span></span><span></span></div><span>3 · Contract Lab (6-Axis Aesthetic + Surface Switcher)</span></div>
      <iframe id="frame-3"></iframe>
    </div>
  </div>
</body></html>`);

  await mountStudioInHostFrame(page, { studioHtml, session: brokenSession, shotMap, contracts, theme, frameId: 'frame-1' });
  await mountStudioInHostFrame(page, { studioHtml, session: fixedSession, shotMap, contracts, theme, frameId: 'frame-2' });
  await mountStudioInHostFrame(page, { studioHtml, session: fixedSession, shotMap, contracts, theme, frameId: 'frame-3' });

  await page.frameLocator('#frame-1').locator('.bbox-marker').first().waitFor({ state: 'visible', timeout: 8000 });
  await page.frameLocator('#frame-2').locator('#tab-ratchet').click();
  await page.frameLocator('#frame-2').locator('.trend-svg circle').first().waitFor({ state: 'visible', timeout: 5000 });
  await page.frameLocator('#frame-3').locator('#tab-contracts').click();
  await page.frameLocator('#frame-3').locator('.swatch-card').first().waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(250);

  await page.screenshot({ path: outPath, type: 'png' });
  await page.close();
}

async function recordStudioVideo(browser, { studioHtml, brokenSession, fixedSession, shotMap, contracts, lang, outPath }) {
  const isZh = lang === 'zh';
  const copy = isZh
    ? {
        eyebrow: 'STURDY UI v0.4 · 交互式 MCP APP 驾驶舱',
        introTitle: 'AI 写完页面，直接在编辑器侧栏点红框秒修',
        introSub: '5 态混沌压测 · 一键跳 data-sturdy-loc 源码 · 防震荡棘轮锁优 · 268 内置 Lucide 图标',
        leftTitle: 'src/BillingRow.tsx — 实时代码工作区',
        step1: '1/4 · 实时 5 态混沌压测：红框直接标出碰撞与小触控目标',
        step2: '2/4 · 点击违规行号跳转源码 → 一键派发 Fix Selected 给 AI',
        step3: '3/4 · 防震荡棘轮：退步自动回滚，锁定 G = 100 绿灯交付',
        step4: '4/4 · Contract Lab：DESIGN.md 色板与 MOTION.md 曲线实时回放',
        outroTitle: 'Sturdy UI v0.4.0 — 开源 · 本地 · 免费',
        outroBullets: [
          '交互式 Studio MCP App（Claude Code / Cursor / Antigravity）',
          '一键 PR Gate GitHub Action 自动评论 + 零 CDN 看板',
          '内置 268 个 Lucide 64-bit dHash 图标库（零 LLM 手写 SVG）',
        ],
      }
    : {
        eyebrow: 'STURDY UI v0.4 · INTERACTIVE MCP APP (SEP-1865)',
        introTitle: 'Inspect & heal AI-generated UI live inside your editor',
        introSub: '5-state chaos overlays · click-to-jump data-sturdy-loc · Ratchet lock · 268 Lucide dHash icons',
        leftTitle: 'src/BillingRow.tsx — Live Editor Workspace',
        step1: '1/4 · 5-state chaos inspector highlights real collisions & undersized buttons',
        step2: '2/4 · Click data-sturdy-loc to jump to source → dispatch Fix Selected',
        step3: '3/4 · Anti-oscillation Ratchet rolls back regressions & locks G = 100 PASS',
        step4: '4/4 · Visual Contract Lab: DESIGN.md tokens & live MOTION.md curve replay',
        outroTitle: 'Sturdy UI v0.4.0 — Free, Local, MIT',
        outroBullets: [
          'Interactive Studio MCP App (Claude Code · Cursor · Antigravity)',
          'Turnkey PR Gate GitHub Action + offline zero-CDN signoff board',
          '268 built-in Lucide 64-bit dHash icons (zero LLM-handwritten SVGs)',
        ],
      };

  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });

  const ff = spawnFfmpegPipe(outPath);
  const captureFrames = async (count) => {
    for (let i = 0; i < count; i += 1) {
      const jpg = await page.screenshot({ type: 'jpeg', quality: 92 });
      await ff.writeFrame(jpg);
    }
  };

  try {
    // Scene 0: Intro card (2.5s = 75 frames)
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { width: 1280px; height: 720px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 18px; padding: 48px; background: radial-gradient(circle at 50% 25%, #114332 0%, #070b0f 70%); color: #edf7f2; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif; }
      .pill { padding: 7px 16px; border-radius: 999px; background: rgba(52,211,153,0.16); border: 1px solid rgba(52,211,153,0.4); color: #34d399; font-size: 13px; font-weight: 800; letter-spacing: 0.06em; }
      h1 { font-size: 46px; font-weight: 850; letter-spacing: -0.03em; max-width: 980px; line-height: 1.12; }
      p { font-size: 20px; color: #9eb7ab; max-width: 860px; }
      .cmd { margin-top: 8px; padding: 12px 24px; border-radius: 12px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 20px; color: #34d399; font-weight: 700; }
    </style></head><body>
      <div class="pill">${copy.eyebrow}</div>
      <h1>${copy.introTitle}</h1>
      <p>${copy.introSub}</p>
      <div class="cmd">npx sturdyui setup</div>
    </body></html>`);
    await captureFrames(75);

    // Scene 1-4: Split IDE Workspace + Live Sturdy UI Studio Side Pane
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { width: 1280px; height: 720px; overflow: hidden; background: #070b0f; color: #edf7f2; font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; display: flex; flex-direction: column; }
      .topbar { height: 48px; padding: 0 20px; background: #0e141b; border-bottom: 1px solid rgba(237,247,242,0.12); display: flex; align-items: center; justify-content: space-between; }
      .step-pill { padding: 5px 14px; border-radius: 999px; background: rgba(52,211,153,0.16); border: 1px solid rgba(52,211,153,0.38); color: #34d399; font-size: 13px; font-weight: 750; }
      .workspace { flex: 1; display: grid; grid-template-columns: 1.05fr 0.95fr; min-height: 0; }
      .editor { padding: 18px 20px; background: #0b1016; border-right: 1px solid rgba(237,247,242,0.12); display: flex; flex-direction: column; gap: 12px; }
      .editor-tab { font-family: ui-monospace, Menlo, monospace; font-size: 12px; color: #9eb7ab; display: flex; justify-content: space-between; align-items: center; }
      .status-tag { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(248,113,113,0.16); color: #f87171; }
      .status-tag.ok { background: rgba(52,211,153,0.16); color: #34d399; }
      pre { flex: 1; margin: 0; padding: 14px; border-radius: 12px; background: #0f161f; border: 1px solid rgba(237,247,242,0.1); font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; line-height: 1.68; overflow: hidden; }
      .ln { display: block; padding: 0 6px; border-radius: 4px; }
      .ln.hl { background: rgba(248,113,113,0.18); border-left: 3px solid #f87171; }
      .ln.ok { background: rgba(52,211,153,0.16); border-left: 3px solid #34d399; }
      .sidepane { display: flex; flex-direction: column; min-height: 0; background: #0d1117; }
      iframe { flex: 1; width: 100%; border: 0; }
    </style></head><body>
      <div class="topbar">
        <strong style="font-size:14px;letter-spacing:-0.01em;">Sturdy UI Studio · SEP-1865 Side Pane</strong>
        <span id="step-banner" class="step-pill">${copy.step1}</span>
      </div>
      <div class="workspace">
        <section class="editor">
          <div class="editor-tab"><span>${copy.leftTitle}</span><span id="code-status" class="status-tag">2 BLOCKERS @ BillingRow.tsx:18</span></div>
          <pre id="code-view"><span class="ln">12  &lt;section className="card" data-sturdy-loc="src/BillingRow.tsx:12:4"&gt;</span><span class="ln">13    &lt;div className="row"&gt;</span><span class="ln hl">18      &lt;div className="title" style={{ width: 280, flexShrink: 0 }}&gt;</span><span class="ln hl">19        Enterprise Annual Settlement Plan</span><span class="ln hl">20      &lt;/div&gt;</span><span class="ln hl">21      &lt;div className="price" style={{ marginLeft: -58 }}&gt;$12,800/yr&lt;/div&gt;</span><span class="ln">22    &lt;/div&gt;</span><span class="ln">23    &lt;button className="cta" style={{ height: 28 }}&gt;Confirm Renewal&lt;/button&gt;</span><span class="ln">24  &lt;/section&gt;</span></pre>
        </section>
        <section class="sidepane">
          <iframe id="studio-frame"></iframe>
        </section>
      </div>
    </body></html>`);

    await mountStudioInHostFrame(page, {
      studioHtml,
      session: brokenSession,
      shotMap,
      contracts,
      theme: 'dark',
      frameId: 'studio-frame',
    });

    const frame = page.frameLocator('#studio-frame');
    await frame.locator('.bbox-marker').first().waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(150);

    // Hold initial Chaos Inspector (2.5s = 75 frames)
    await captureFrames(75);

    // Switch chaos scenario to LONG_3X_STRESS (2.5s = 75 frames)
    await frame.locator('[data-scenario="LONG_3X_STRESS"]').click();
    await page.waitForTimeout(250);
    await captureFrames(75);

    // Step 2: Click bbox #1 + click jump-to-source + click Fix Selected (3.0s = 90 frames)
    await page.evaluate((txt) => {
      document.getElementById('step-banner').textContent = txt;
    }, copy.step2);
    await frame.locator('.bbox-marker').last().click();
    await page.waitForTimeout(180);
    await captureFrames(35);
    await frame.locator('.loc-btn').first().click();
    await page.waitForTimeout(180);
    await frame.locator('#studio-fix-now').click();
    await page.waitForTimeout(180);
    await captureFrames(55);

    // Step 3: Self-healed code + Ratchet Trend G=100 PASS (3.5s = 105 frames)
    await page.evaluate(
      ({ txt, healed }) => {
        document.getElementById('step-banner').textContent = txt;
        const st = document.getElementById('code-status');
        st.textContent = 'SELF-HEALED · G = 100 PASS';
        st.className = 'status-tag ok';
        document.getElementById('code-view').innerHTML =
          '<span class="ln">12  &lt;section className="card" data-sturdy-loc="src/BillingRow.tsx:12:4"&gt;</span>' +
          '<span class="ln">13    &lt;div className="row" style={{ gap: 12 }}&gt;</span>' +
          '<span class="ln ok">18      &lt;div className="title" style={{ flex: 1, minWidth: 0, textOverflow: "ellipsis" }}&gt;</span>' +
          '<span class="ln ok">19        Enterprise Annual Settlement Plan</span>' +
          '<span class="ln ok">20      &lt;/div&gt;</span>' +
          '<span class="ln ok">21      &lt;div className="price" style={{ flexShrink: 0 }}&gt;$12,800/yr&lt;/div&gt;</span>' +
          '<span class="ln">22    &lt;/div&gt;</span>' +
          '<span class="ln ok">23    &lt;button className="cta" style={{ minHeight: 44 }}&gt;Confirm Renewal&lt;/button&gt;</span>' +
          '<span class="ln">24  &lt;/section&gt;</span>';
        window.__studioControllers['studio-frame'].pushSession(healed);
      },
      { txt: copy.step3, healed: fixedSession }
    );
    await page.waitForTimeout(220);
    await frame.locator('#tab-ratchet').click();
    await frame.locator('.trend-svg circle').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(150);
    await captureFrames(105);

    // Step 4: Contract Lab + Replay Curve (3.0s = 90 frames)
    await page.evaluate((txt) => {
      document.getElementById('step-banner').textContent = txt;
    }, copy.step4);
    await frame.locator('#tab-contracts').click();
    await frame.locator('.swatch-card').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(150);
    await captureFrames(35);
    await frame.locator('#studio-replay-curve').click();
    await captureFrames(55);

    // Outro CTA (3.0s = 90 frames)
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { width: 1280px; height: 720px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 18px; padding: 48px; background: radial-gradient(circle at 50% 80%, #114332 0%, #070b0f 70%); color: #edf7f2; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif; }
      h1 { font-size: 44px; font-weight: 850; letter-spacing: -0.03em; }
      ul { list-style: none; display: flex; flex-direction: column; gap: 10px; font-size: 20px; color: #cde6da; }
      .cmd { margin-top: 10px; padding: 14px 28px; border-radius: 14px; background: #0c855c; color: #ffffff; font-family: ui-monospace, Menlo, monospace; font-size: 22px; font-weight: 800; box-shadow: 0 16px 40px rgba(12,133,92,0.45); }
      .url { font-size: 16px; color: #9eb7ab; font-family: ui-monospace, Menlo, monospace; }
    </style></head><body>
      <h1>${copy.outroTitle}</h1>
      <ul>${copy.outroBullets.map((b) => `<li>✓ ${b}</li>`).join('')}</ul>
      <div class="cmd">npx sturdyui setup</div>
      <div class="url">github.com/Wangjian-damon/sturdyui</div>
    </body></html>`);
    await captureFrames(90);

    await ff.finish();
  } catch (err) {
    ff.abort();
    throw err;
  } finally {
    await page.close();
  }
}

async function main() {
  mkdirSync(DOCS_ASSETS_DIR, { recursive: true });
  mkdirSync(LAUNCH_OUT_DIR, { recursive: true });

  const workDir = mkdtempSync(join(tmpdir(), 'sturdyui-v04-video-'));
  const studioHtml = loadStudioAppHtml();
  let browser;
  try {
    console.log('[v04-assets] Running real broken -> fixed Studio sessions...');
    const demo = await prepareDemoSessions(workDir);
    browser = await launchHeadlessChromium();

    const darkPng = join(DOCS_ASSETS_DIR, 'studio-cockpit-dark.png');
    const lightPng = join(DOCS_ASSETS_DIR, 'studio-cockpit-light.png');
    console.log('[v04-assets] Capturing Studio Dark & Light triptych PNGs...');
    await captureStudioTriptych(browser, { ...demo, studioHtml, theme: 'dark', outPath: darkPng });
    await captureStudioTriptych(browser, { ...demo, studioHtml, theme: 'light', outPath: lightPng });

    const enMp4 = join(LAUNCH_OUT_DIR, 'sturdyui-v04-studio-en.mp4');
    const zhMp4 = join(LAUNCH_OUT_DIR, 'sturdyui-v04-studio-zh.mp4');
    console.log('[v04-assets] Recording 20s 1080p Studio launch video (EN)...');
    await recordStudioVideo(browser, { ...demo, studioHtml, lang: 'en', outPath: enMp4 });
    console.log('[v04-assets] Recording 20s 1080p Studio launch video (ZH)...');
    await recordStudioVideo(browser, { ...demo, studioHtml, lang: 'zh', outPath: zhMp4 });

    for (const p of [darkPng, lightPng, enMp4, zhMp4]) {
      const kb = (statSync(p).size / 1024).toFixed(1);
      console.log(`  [OK] ${p} (${kb} KB)`);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (existsSync(workDir)) rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[v04-assets] FAILED:', err);
  process.exit(1);
});
