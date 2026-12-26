import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import { launchHeadlessChromium, runFastLoopVerification } from '../src/index';

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/verifiers-fast Gate L1.5 runtime MOTION.md auditor', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await launchHeadlessChromium();
  });

  afterAll(async () => {
    await browser?.close();
  });

  it('passes cleanly on a MOTION.md compliant page with prefers-reduced-motion fallback', async () => {
    const dir = createTempDir('sturdyui-motion-pass-');
    const htmlPath = join(dir, 'pass.html');
    writeFileSync(
      htmlPath,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { padding: 16px; background: #F7F8FA; font-family: sans-serif; }
        .phone-input { width: 100%; min-height: 44px; padding: 10px 12px; font-size: 16px; margin-bottom: 12px; }
        .cta {
          width: 100%; min-height: 48px; border: none; border-radius: 8px;
          background: #1677FF; color: #FFFFFF; font-size: 16px;
          transition: transform 75ms cubic-bezier(0.2, 0, 0, 1), opacity 140ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes shimmer { from { opacity: 0.6; } to { opacity: 1; } }
        .frozen-badge { animation: shimmer 1s infinite alternate; }
        @media (prefers-reduced-motion: reduce) {
          .cta { transition-duration: 0.01ms !important; }
          .frozen-badge { animation-play-state: paused !important; }
        }
      </style></head><body>
        <input class="phone-input" type="tel" value="13800138000" />
        <input type="range" style="font-size: 12px;" />
        <div class="frozen-badge">状态徽章</div>
        <button class="cta" data-sturdy-id="pay-btn">确认支付</button>
      </body></html>`,
      'utf8'
    );

    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      enableMotionCraftRuntime: true,
      freezeMotionForStaticGates: true,
      browser,
    });

    expect(report.passed).toBe(true);
    expect(report.productionGate?.motionCraft?.passed).toBe(true);
    expect(report.productionGate?.motionCraft?.craftScore).toBe(100);
    expect(report.productionGate?.motionCraft?.issueCount).toBe(0);
  });

  it('catches layout transitions, transition: all, excessive duration, <16px mobile input, and missing reduced-motion collapse', async () => {
    const dir = createTempDir('sturdyui-motion-fail-');
    const htmlPath = join(dir, 'fail.html');
    writeFileSync(
      htmlPath,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { padding: 16px; background: #F7F8FA; font-family: sans-serif; }
        .tiny-input { width: 100%; min-height: 44px; font-size: 13px; margin-bottom: 12px; }
        .bad-drawer {
          width: 100%; min-height: 48px; background: #FFFFFF; margin-bottom: 12px;
          transition: height 600ms ease-in;
        }
        .bad-btn {
          width: 100%; min-height: 48px; border: none; background: #1677FF; color: #FFFFFF;
          transition: all 500ms linear;
        }
      </style></head><body>
        <input class="tiny-input" type="text" value="demo" />
        <div class="bad-drawer" data-sturdy-id="drawer">抽屉区域</div>
        <button class="bad-btn" data-sturdy-id="bad-btn">提交</button>
      </body></html>`,
      'utf8'
    );

    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      enableMotionCraftRuntime: true,
      browser,
    });

    expect(report.passed).toBe(false);
    expect(report.productionGate?.motionCraft?.passed).toBe(false);
    const rules = new Set(report.productionGate?.motionCraft?.rulesTriggered ?? []);
    expect(rules.has('runtime-layout-transition')).toBe(true);
    expect(rules.has('runtime-transition-all')).toBe(true);
    expect(rules.has('runtime-max-ui-duration')).toBe(true);
    expect(rules.has('mobile-input-font-under-16px')).toBe(true);
    expect(rules.has('runtime-unreduced-motion')).toBe(true);
  });

  it('verifies interactive overlay transitions via motionInteractionProbes: catches 0ms hard cuts & background jumps while passing smooth overlays', async () => {
    const dir = createTempDir('sturdyui-motion-probe-');

    // 1. Stiff 0ms hard-cut overlay that also jumps background padding on open
    const stiffPath = join(dir, 'stiff.html');
    writeFileSync(
      stiffPath,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: sans-serif; background: #F8F8F8; }
        .page.open { padding-top: 120px; }
        .summary { padding: 16px; background: #FFF; }
        .trigger { width: 100%; min-height: 44px; margin-top: 8px; }
        .sheet { display: none; position: fixed; left: 0; right: 0; bottom: 0; height: 180px; background: #FFF; }
        .sheet.open { display: block; }
      </style></head><body>
        <div class="page" id="page">
          <div class="summary">汇总区</div>
          <button class="trigger" id="btn">选时间</button>
        </div>
        <div class="sheet" id="sheet">筛选抽屉</div>
        <script>
          document.getElementById('btn').addEventListener('click', () => {
            document.getElementById('page').classList.add('open');
            document.getElementById('sheet').classList.add('open');
          });
        </script>
      </body></html>`,
      'utf8'
    );

    const stiffReport = await runFastLoopVerification({
      targetUrlOrFilePath: stiffPath,
      scenarios: ['BASELINE'],
      enableMotionCraftRuntime: true,
      browser,
      motionInteractionProbes: [
        {
          name: 'time-filter-stiff',
          triggerSelector: '#btn',
          targetSelector: '#sheet',
          backgroundAnchorSelector: '.summary',
        },
      ],
    });
    expect(stiffReport.passed).toBe(false);
    const stiffRules = new Set(stiffReport.productionGate?.motionCraft?.rulesTriggered ?? []);
    expect(stiffRules.has('runtime-hard-cut-interaction')).toBe(true);
    expect(stiffRules.has('runtime-interaction-layout-jump')).toBe(true);

    // 2. Smooth compositor-only overlay (240ms enter / 130ms exit, 0px background jump)
    const smoothPath = join(dir, 'smooth.html');
    writeFileSync(
      smoothPath,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: sans-serif; background: #F8F8F8; }
        .summary { padding: 16px; background: #FFF; overflow-wrap: anywhere; }
        .trigger, .close-btn { width: 100%; min-height: 44px; margin-top: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .sheet {
          position: fixed; left: 0; right: 0; bottom: 0; height: 180px; background: #FFF;
          opacity: 0; visibility: hidden; transform: translate3d(0, 100%, 0);
          transition: transform 130ms cubic-bezier(0.4, 0, 1, 1), opacity 130ms cubic-bezier(0.4, 0, 1, 1), visibility 0s cubic-bezier(0.4, 0, 1, 1) 130ms;
        }
        .sheet.open {
          opacity: 1; visibility: visible; transform: translate3d(0, 0, 0);
          transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s cubic-bezier(0.22, 1, 0.36, 1) 0s;
        }
        @media (prefers-reduced-motion: reduce) {
          .sheet { transition-duration: 0.01ms !important; transition-delay: 0s !important; }
        }
      </style></head><body>
        <div class="summary">汇总区</div>
        <button class="trigger" id="btn">选时间</button>
        <div class="sheet" id="sheet">
          <button class="close-btn" id="close">关闭</button>
        </div>
        <script>
          document.getElementById('btn').addEventListener('click', () => {
            document.getElementById('sheet').classList.add('open');
          });
          document.getElementById('close').addEventListener('click', () => {
            document.getElementById('sheet').classList.remove('open');
          });
        </script>
      </body></html>`,
      'utf8'
    );

    const smoothReport = await runFastLoopVerification({
      targetUrlOrFilePath: smoothPath,
      scenarios: ['BASELINE', 'LONG_3X_STRESS', 'NARROW_320PT'],
      enableMotionCraftRuntime: true,
      browser,
      motionInteractionProbes: [
        {
          name: 'time-filter-smooth',
          triggerSelector: '#btn',
          targetSelector: '#sheet',
          backgroundAnchorSelector: '.summary',
          dismissSelector: '#close',
        },
      ],
    });
    expect(smoothReport.passed).toBe(true);
    expect(smoothReport.productionGate?.motionCraft?.passed).toBe(true);
    expect(smoothReport.productionGate?.motionCraft?.craftScore).toBe(100);
    expect(smoothReport.productionGate?.motionCraft?.issueCount).toBe(0);

    // 3. Edge cases: transition-property:none with 200ms duration + transition:all on opened overlay
    const edgePath = join(dir, 'edge-probe.html');
    writeFileSync(
      edgePath,
      `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .trigger { width: 100%; min-height: 44px; }
        .none-sheet { display: none; position: fixed; inset: auto 0 0 0; height: 120px; background: #fff; transition-property: none; transition-duration: 200ms; }
        .none-sheet.open { display: block; }
        .all-sheet { position: fixed; inset: auto 0 0 0; height: 120px; background: #fff; opacity: 0; visibility: hidden; transition: all 200ms ease-out; }
        .all-sheet.open { opacity: 1; visibility: visible; }
        @media (prefers-reduced-motion: reduce) { .all-sheet { transition-duration: 0.01ms !important; } }
      </style></head><body>
        <button class="trigger" id="b1">Open None</button>
        <button class="trigger" id="b2">Open All</button>
        <div class="none-sheet" id="s1">None</div>
        <div class="all-sheet" id="s2">All</div>
        <script>
          document.getElementById('b1').onclick = () => document.getElementById('s1').classList.add('open');
          document.getElementById('b2').onclick = () => document.getElementById('s2').classList.add('open');
        </script>
      </body></html>`,
      'utf8'
    );
    const edgeReport = await runFastLoopVerification({
      targetUrlOrFilePath: edgePath,
      scenarios: ['BASELINE'],
      enableMotionCraftRuntime: true,
      browser,
      motionInteractionProbes: [
        { name: 'prop-none', triggerSelector: '#b1', targetSelector: '#s1' },
        { name: 'prop-all', triggerSelector: '#b2', targetSelector: '#s2' },
      ],
    });
    const edgeRules = new Set(edgeReport.productionGate?.motionCraft?.rulesTriggered ?? []);
    expect(edgeRules.has('runtime-hard-cut-interaction')).toBe(true);
    expect(edgeRules.has('runtime-transition-all')).toBe(true);
  });
});
