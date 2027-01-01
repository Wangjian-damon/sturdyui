import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AestheticProfile } from '@sturdyui/protocol';
import { runFastLoopVerification } from '../src/index';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

const SHARP_SWISS_PROFILE: AestheticProfile = {
  presetId: 'swiss-editorial',
  density: 'editorial',
  surfaceCraft: 'borderless-tonal',
  colorStrategy: 'monochrome-90-9-1',
  geometryGrammar: 'sharp-swiss',
  maxAccentAreaPct: 8,
  maxCardNestingDepth: 1,
  minDisplayToBodyRatio: 2.0,
  displayTrackingEm: -0.03,
  requireTabularNums: true,
  maxRadiusPt: 4,
  forbidUniformCardWall: true,
  bannedPatterns: ['emoji-as-ui-icon', 'nested-bordered-cards'],
};

const SOFT_CERAMIC_PROFILE: AestheticProfile = {
  presetId: 'apple-ceramic',
  density: 'balanced',
  surfaceCraft: 'tactile-layered',
  colorStrategy: 'monochrome-90-9-1',
  geometryGrammar: 'tactile-soft',
  maxAccentAreaPct: 12,
  maxCardNestingDepth: 1,
  minDisplayToBodyRatio: 1.75,
  displayTrackingEm: -0.02,
  requireTabularNums: true,
  maxRadiusPt: 22,
  forbidUniformCardWall: false,
  bannedPatterns: ['emoji-as-ui-icon'],
};

describe('Gate L1.6 Contract-Driven Aesthetic Craft Auditor', () => {
  it('flags AI-slop boxiness, accent over-saturation, timid scale, radius mismatch, missing tabular-nums, and raw chrome emoji with exact boxPt & sourceLoc', async () => {
    const dir = createTempDir('sturdyui-l16-slop-');
    const htmlPath = join(dir, 'slop.html');
    writeFileSync(
      htmlPath,
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: -apple-system, sans-serif; font-size: 16px; padding: 16px; background: #f8fafc; color: #0f172a; }
        .outer { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 20px; padding: 14px; }
        .mid { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 16px; padding: 12px; margin-top: 10px; }
        .inner { background: #10b981; border: 1px solid #059669; border-radius: 14px; padding: 24px; min-height: 220px; color: #052e16; }
        h1 { font-size: 18px; font-weight: 600; }
        p { font-size: 16px; margin-top: 6px; }
        .kpi { font-size: 18px; font-weight: 700; margin-top: 8px; }
        .btn { margin-top: 12px; min-height: 44px; padding: 10px 16px; border: 0; border-radius: 12px; background: #18181b; color: #fff; font-size: 14px; }
      </style></head><body>
        <section class="outer" data-sturdy-loc="src/Slop.tsx:10:2">
          <h1 data-sturdy-loc="src/Slop.tsx:11:4">Overview Title</h1>
          <p>Regular description paragraph text for checking ratio.</p>
          <div class="mid" data-sturdy-loc="src/Slop.tsx:13:4">
            <div class="inner" data-sturdy-loc="src/Slop.tsx:14:6">
              <div class="kpi" data-sturdy-loc="src/Slop.tsx:15:8">$12,800</div>
              <button class="btn" type="button" data-sturdy-loc="src/Slop.tsx:16:8">🚀 Launch Now</button>
            </div>
          </div>
        </section>
      </body></html>`,
      'utf8'
    );

    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 812 },
      aestheticProfile: SHARP_SWISS_PROFILE,
      strictAestheticGate: true,
    });

    const l16 = report.productionGate?.aestheticCraft;
    expect(l16).toBeDefined();
    expect(l16?.passed).toBe(false);
    expect(l16?.rulesTriggered).toEqual(
      expect.arrayContaining([
        'card-nesting-overflow',
        'accent-area-overbudget',
        'timid-display-scale',
        'radius-grammar-mismatch',
        'missing-tabular-nums',
        'banned-emoji-icon',
      ])
    );
    const l16Violations = report.violations.filter(
      (v) => v.ruleId === 'AESTHETIC_CRAFT_VIOLATION'
    );
    expect(l16Violations.length).toBe(6);
    expect(l16Violations.every((v) => v.sourceLoc?.startsWith('src/Slop.tsx:'))).toBe(true);
    expect(l16Violations.every((v) => v.boxPt && v.boxPt.width > 0)).toBe(true);
  });

  it('proves contract-driven freedom: the same soft 18pt card passes apple-ceramic (100/100) but flags radius mismatch under sharp-swiss', async () => {
    const dir = createTempDir('sturdyui-l16-freedom-');
    const htmlPath = join(dir, 'ceramic-card.html');
    writeFileSync(
      htmlPath,
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: -apple-system, sans-serif; font-size: 15px; padding: 20px; background: #f5f4f0; color: #18181b; }
        .card { background: #ffffff; border: 1px solid rgba(24,24,27,0.08); border-radius: 18px; padding: 20px; box-shadow: 0 4px 16px rgba(24,24,27,0.04); }
        h1 { font-size: 32px; font-weight: 700; letter-spacing: -0.025em; margin-bottom: 8px; }
        p { font-size: 15px; color: #52525b; line-height: 1.5; }
        .metric { margin-top: 12px; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
        .cta { margin-top: 16px; min-height: 44px; padding: 10px 18px; border-radius: 999px; border: 0; background: #18181b; color: #fafafa; font-size: 14px; font-weight: 600; }
      </style></head><body>
        <section class="card" data-sturdy-loc="src/Card.tsx:4:2">
          <h1>Calm Treasury</h1>
          <p>Monochrome restraint with generous ceramic spacing and aligned digits.</p>
          <div class="metric">$48,200</div>
          <button class="cta" type="button">Approve Transfer</button>
        </section>
      </body></html>`,
      'utf8'
    );

    const ceramicReport = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 812 },
      aestheticProfile: SOFT_CERAMIC_PROFILE,
      strictAestheticGate: true,
    });
    expect(ceramicReport.productionGate?.aestheticCraft?.passed).toBe(true);
    expect(ceramicReport.productionGate?.aestheticCraft?.craftScore).toBe(100);

    const swissReport = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 812 },
      aestheticProfile: SHARP_SWISS_PROFILE,
      strictAestheticGate: true,
    });
    expect(swissReport.productionGate?.aestheticCraft?.passed).toBe(false);
    expect(swissReport.productionGate?.aestheticCraft?.rulesTriggered).toEqual([
      'radius-grammar-mismatch',
    ]);
  });

  it('does not false-positive on 1px border-top hairline row dividers, plain UI arrows/symbols (↗ © ★), or empty pages without headings', async () => {
    const dir = createTempDir('sturdyui-l16-nofp-');
    const htmlPath = join(dir, 'hairline-list.html');
    writeFileSync(
      htmlPath,
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: -apple-system, sans-serif; font-size: 15px; padding: 20px; background: #f8f8fa; color: #18181b; }
        .card { background: #ffffff; border: 1px solid #e4e4e7; border-radius: 4px; padding: 16px; }
        h1 { font-size: 32px; font-weight: 700; margin-bottom: 10px; }
        .row { border-top: 1px solid #e4e4e7; padding: 10px 0; display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
        .action { min-height: 44px; padding: 8px 14px; border: 1px solid #d4d4d8; border-radius: 4px; background: #fff; color: #18181b; font-size: 14px; }
      </style></head><body>
        <section class="card" data-sturdy-loc="src/List.tsx:10:2">
          <h1>Ledger</h1>
          <div class="row"><span>Invoice #01</span><span>$1,250</span></div>
          <div class="row"><span>Invoice #02</span><span>$2,400</span></div>
          <button class="action" type="button">View Docs ↗ ★ ©</button>
        </section>
      </body></html>`,
      'utf8'
    );

    const report = await runFastLoopVerification({
      targetUrlOrFilePath: htmlPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 812 },
      aestheticProfile: SHARP_SWISS_PROFILE,
      strictAestheticGate: true,
    });
    expect(report.productionGate?.aestheticCraft?.passed).toBe(true);
    expect(report.productionGate?.aestheticCraft?.rulesTriggered).toEqual([]);

    // Empty / minimal page without headings should pass cleanly without throwing
    const emptyPath = join(dir, 'empty.html');
    writeFileSync(
      emptyPath,
      '<!doctype html><html lang="en"><body><p>Minimal body copy only.</p></body></html>',
      'utf8'
    );
    const emptyReport = await runFastLoopVerification({
      targetUrlOrFilePath: emptyPath,
      scenarios: ['BASELINE'],
      viewportPt: { width: 375, height: 812 },
      aestheticProfile: SHARP_SWISS_PROFILE,
      strictAestheticGate: true,
    });
    expect(emptyReport.productionGate?.aestheticCraft?.passed).toBe(true);
    expect(emptyReport.productionGate?.aestheticCraft?.rulesTriggered).toEqual([]);
  });
});
