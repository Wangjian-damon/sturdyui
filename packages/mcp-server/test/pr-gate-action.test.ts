import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PR_GATE_COMMENT_MARKER,
  formatPrGateMarkdown,
  runCli,
  type CheckSummary,
} from '../src/index';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function resolveRepoRoot(): string {
  const fromPkg = resolve(process.cwd(), '../..');
  if (existsSync(join(fromPkg, 'action.yml'))) return fromPkg;
  return process.cwd();
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('PR Gate GitHub Action & Markdown formatter', () => {
  it('formats idempotent PR Markdown for PASS and FAIL gates with escaped cells and blocker-first sorting', () => {
    const failingSummary: CheckSummary = {
      projectName: 'Checkout | App',
      target: './dist',
      device: 'both',
      viewportPt: { width: 1440, height: 900 },
      minScore: 95,
      strictWarnings: false,
      overallPassed: false,
      staticMotionAudit: {
        filesScanned: 4,
        craftScore: 88,
        issueCount: 1,
        blockerCount: 1,
        warningCount: 0,
        passed: false,
        rulesTriggered: ['no-transition-all'],
      },
      staticMotionViolations: [
        {
          severity: 'blocker',
          ruleId: 'MOTION_CRAFT_VIOLATION',
          sourceLoc: 'src/Card.css:12',
          measuredValue: 'transition: all 200ms',
          expectedConstraint: 'compositor properties only',
          suggestedFixHint: 'Use transform, opacity',
        },
      ],
      scenes: [
        {
          id: 'HOME@mobile',
          name: 'Home | Mobile',
          routePath: '/',
          geometryScore: 76,
          blockers: 1,
          warnings: 1,
          overallPassed: false,
          clippedImages: 0,
          clsScore: 0.012,
          motionScore: 100,
          probesRun: 1,
          elapsedMs: 650,
          violations: [
            {
              severity: 'warning',
              ruleId: 'TOUCH_TARGET_UNDERSIZED',
              scenario: 'BASELINE',
              sourceLoc: 'src/Nav.tsx:8:2',
              measuredValue: '28x28pt',
              expectedConstraint: '>= 44x44pt',
              suggestedFixHint: 'Add min-height: 44px',
            },
            {
              severity: 'blocker',
              ruleId: 'AABB_SIBLING_COLLISION',
              scenario: 'LONG_3X_STRESS',
              selector: 'div[lang|="en"]',
              measuredValue: 'overlap 14px | <script>',
              expectedConstraint: '0px overlap',
              suggestedFixHint: 'Add flex: 1; min-width: 0',
            },
          ],
        },
      ],
    };

    const md = formatPrGateMarkdown(failingSummary, {
      artifactName: 'sturdyui-signoff-report',
      commitSha: '1b80dc899999',
      workflowRunUrl: 'https://github.com/Wangjian-damon/sturdyui/actions/runs/123',
    });

    expect(md.startsWith(PR_GATE_COMMENT_MARKER)).toBe(true);
    expect(md).toContain('Sturdy UI PR Gate — FAIL (0/1 scenes)');
    expect(md).toContain('**Findings**: `2` blocker(s) · `1` warning(s)');
    expect(md).toContain('`1b80dc8`');
    expect(md).toContain('Home \\| Mobile');
    expect(md).toContain('`div[lang\\|="en"]`');
    expect(md).toContain('overlap 14px \\| &lt;script&gt;');
    expect(md).toContain('<details open>');
    expect(md).toContain('Static Motion Craft Audit');
    expect(md).toContain('`sturdyui-signoff-report`');
    expect(md).toContain('Verified by <a href="https://github.com/Wangjian-damon/sturdyui">Sturdy UI</a>');
    // Blockers must appear before warnings
    expect(md.indexOf('AABB_SIBLING_COLLISION')).toBeLessThan(
      md.indexOf('TOUCH_TARGET_UNDERSIZED')
    );

    // Malicious workflowRunUrl with markdown breakout chars is omitted
    const unsafeMd = formatPrGateMarkdown(failingSummary, {
      workflowRunUrl: 'https://github.com/a/b)[evil](https://evil.test',
    });
    expect(unsafeMd).not.toContain('evil.test');
    expect(unsafeMd).not.toContain('[View workflow run]');
  });

  it('writes PR Markdown via `sturdyui check --pr-comment` end-to-end', async () => {
    const workDir = createTempDir('sturdyui-pr-cli-');
    const distDir = join(workDir, 'dist');
    mkdirSync(distDir, { recursive: true });
    writeFileSync(
      join(distDir, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: -apple-system, sans-serif; font-size: 16px; line-height: 1.5; padding: 16px; background: #f8fafc; color: #0f172a; }
        .card { padding: 16px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; overflow-wrap: anywhere; }
        h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; overflow-wrap: anywhere; }
        p { font-size: 14px; color: #334155; overflow-wrap: anywhere; }
      </style></head><body><main class="card"><h1>PR Gate Smoke</h1><p>Clean elastic layout.</p></main></body></html>`,
      'utf8'
    );

    const prMdPath = join(workDir, 'out', 'pr-comment.md');
    const res = await runCli([
      'check',
      distDir,
      '--device',
      'mobile',
      '--pr-comment',
      prMdPath,
      '--artifact-name',
      'demo-signoff',
      '--commit-sha',
      'abcdef123456',
    ]);
    expect(res.exitCode).toBe(0);
    expect(existsSync(prMdPath)).toBe(true);
    const md = readFileSync(prMdPath, 'utf8');
    expect(md).toContain(PR_GATE_COMMENT_MARKER);
    expect(md).toContain('Sturdy UI PR Gate — PASS (1/1 scenes)');
    expect(md).toContain('`abcdef1`');
    expect(md).toContain('`demo-signoff`');

    // Bare valueless --pr-comment must fail fast instead of writing ./true
    const valuelessRes = await runCli(['check', distDir, '--pr-comment']);
    expect(valuelessRes.exitCode).toBe(1);
    expect(valuelessRes.stderr).toContain('--pr-comment requires a value');
  });

  it('validates root action.yml avoids direct ${{ inputs.* }} interpolation inside run: shell blocks', () => {
    const actionPath = join(resolveRepoRoot(), 'action.yml');
    expect(existsSync(actionPath)).toBe(true);
    const yaml = readFileSync(actionPath, 'utf8');

    expect(yaml).toContain("using: 'composite'");
    expect(yaml).toContain('actions/upload-artifact@v4');
    expect(yaml).toContain('actions/github-script@v7');
    expect(yaml).toContain(PR_GATE_COMMENT_MARKER);

    // Ensure no raw `${{ inputs.* }}` appears inside any `run: |` block (prevents command injection)
    const runBlocks = [...yaml.matchAll(/run:\s*\|\n((?:[ \t]+.*\n?)*)/g)].map(
      (m) => m[1] ?? ''
    );
    expect(runBlocks.length).toBeGreaterThanOrEqual(2);
    for (const block of runBlocks) {
      expect(block).not.toMatch(/\$\{\{\s*inputs\./);
    }
  });
});
