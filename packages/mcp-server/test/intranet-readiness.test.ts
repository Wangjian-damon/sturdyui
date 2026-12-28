import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatDoctorReport,
  getSturdyUiCapabilitiesSummary,
  runCli,
  runDoctor,
} from '../src/index';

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

describe('Sturdy UI intranet readiness: doctor fallback & init-skill', () => {
  it('reports READY in doctor when Playwright Chromium is absent but system Chrome is available', async () => {
    const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const report = await runDoctor({
      chromiumResolveOptions: {
        env: {},
        platform: 'darwin',
        homeDir: '/Users/intranet',
        playwrightDefaultPath: null,
        exists: (p) => p === sysChrome,
        isFile: (p) => p === sysChrome,
        readDir: () => [],
      },
    });

    expect(report.ok).toBe(true);
    const chromiumCheck = report.checks.find(
      (c) => c.id === 'playwright-chromium'
    );
    expect(chromiumCheck?.status).toBe('pass');
    expect(chromiumCheck?.detail).toContain('Google Chrome');
    expect(chromiumCheck?.detail).toContain('system');
  });

  it('reports PASS via STURDYUI_CHROMIUM_PATH when env override points to a valid executable file', async () => {
    const workDir = createTempDir('sturdyui-doctor-env-');
    const fakeBin = join(workDir, 'chrome');
    writeFileSync(fakeBin, '#!/bin/sh\n', 'utf8');
    chmodSync(fakeBin, 0o755);

    const report = await runDoctor({
      chromiumResolveOptions: {
        env: { STURDYUI_CHROMIUM_PATH: fakeBin },
        playwrightDefaultPath: null,
      },
    });

    expect(report.ok).toBe(true);
    const chromiumCheck = report.checks.find(
      (c) => c.id === 'playwright-chromium'
    );
    expect(chromiumCheck?.status).toBe('pass');
    expect(chromiumCheck?.detail).toContain('STURDYUI_CHROMIUM_PATH');
  });

  it('reports FAIL in doctor when STURDYUI_CHROMIUM_PATH points to a missing or non-executable path', async () => {
    const missingBin = '/does/not/exist/chrome';
    const report = await runDoctor({
      chromiumResolveOptions: {
        env: { STURDYUI_CHROMIUM_PATH: missingBin },
        playwrightDefaultPath: null,
      },
    });

    expect(report.ok).toBe(false);
    const chromiumCheck = report.checks.find(
      (c) => c.id === 'playwright-chromium'
    );
    expect(chromiumCheck?.status).toBe('fail');
    expect(chromiumCheck?.detail).toContain('STURDYUI_CHROMIUM_PATH');
    expect(formatDoctorReport(report)).toContain('NOT READY');

    if (process.platform !== 'win32') {
      const workDir = createTempDir('sturdyui-doctor-nonexec-');
      const nonExec = join(workDir, 'not-a-bin.txt');
      writeFileSync(nonExec, 'plain text', 'utf8');
      chmodSync(nonExec, 0o644);
      const nonExecReport = await runDoctor({
        chromiumResolveOptions: {
          env: { STURDYUI_CHROMIUM_PATH: nonExec },
          playwrightDefaultPath: null,
        },
      });
      expect(nonExecReport.ok).toBe(false);
      expect(
        nonExecReport.checks.find((c) => c.id === 'playwright-chromium')?.detail
      ).toContain('execute permission');
    }
  });

  it('reports FAIL with both playwright install and STURDYUI_CHROMIUM_PATH guidance when no Chromium exists', async () => {
    const report = await runDoctor({
      chromiumResolveOptions: {
        env: { PATH: '/usr/bin' },
        platform: 'linux',
        homeDir: '/home/intranet',
        playwrightDefaultPath: null,
        exists: () => false,
        isFile: () => false,
        readDir: () => [],
      },
    });

    expect(report.ok).toBe(false);
    const chromiumCheck = report.checks.find(
      (c) => c.id === 'playwright-chromium'
    );
    expect(chromiumCheck?.status).toBe('fail');
    expect(chromiumCheck?.fixCommand).toContain('npx playwright install chromium');
    expect(chromiumCheck?.fixCommand).toContain('STURDYUI_CHROMIUM_PATH');
  });

  it('supports sturdyui init-skill CLI (--print, host targets, positional dir, --out, overwrite/dir/missing-value guards)', async () => {
    const summary = getSturdyUiCapabilitiesSummary();
    expect(summary.cliCommands).toContain('init-skill');

    const helpRes = await runCli(['--help']);
    expect(helpRes.exitCode).toBe(0);
    expect(helpRes.stdout).toContain('sturdyui init-skill');

    const printRes = await runCli(['init-skill', '--print']);
    expect(printRes.exitCode).toBe(0);
    expect(printRes.stdout).toContain('name: sturdyui');
    expect(printRes.stdout).toContain('STURDYUI_CHROMIUM_PATH');

    const workDir = createTempDir('sturdyui-init-skill-');

    // Default target: .agents/skills/sturdyui/SKILL.md
    const defaultRes = await runCli(['init-skill', '--dir', workDir]);
    expect(defaultRes.exitCode).toBe(0);
    const defaultJson = JSON.parse(defaultRes.stdout) as {
      targetPath: string;
      written: boolean;
    };
    const expectedDefaultPath = join(
      workDir,
      '.agents',
      'skills',
      'sturdyui',
      'SKILL.md'
    );
    expect(defaultJson.written).toBe(true);
    expect(defaultJson.targetPath).toBe(expectedDefaultPath);
    expect(existsSync(expectedDefaultPath)).toBe(true);
    expect(readFileSync(expectedDefaultPath, 'utf8')).toContain('name: sturdyui');

    // Positional project dir + antigravity target
    const agyDir = join(workDir, 'agy-proj');
    const agyRes = await runCli([
      'init-skill',
      agyDir,
      '--target',
      'antigravity',
    ]);
    expect(agyRes.exitCode).toBe(0);
    expect(
      existsSync(join(agyDir, '.agents', 'skills', 'sturdyui', 'SKILL.md'))
    ).toBe(true);

    // Cursor target
    const cursorRes = await runCli([
      'init-skill',
      '--dir',
      workDir,
      '--target',
      'cursor',
    ]);
    expect(cursorRes.exitCode).toBe(0);
    expect(
      existsSync(join(workDir, '.cursor', 'skills', 'sturdyui', 'SKILL.md'))
    ).toBe(true);

    // Claude target
    const claudeRes = await runCli([
      'init-skill',
      '--dir',
      workDir,
      '--target',
      'claude',
    ]);
    expect(claudeRes.exitCode).toBe(0);
    expect(
      existsSync(join(workDir, '.claude', 'skills', 'sturdyui', 'SKILL.md'))
    ).toBe(true);

    // Custom --out + overwrite protection + --force
    const customOut = join(workDir, 'custom', 'SKILL.md');
    const customRes = await runCli(['init-skill', '--out', customOut]);
    expect(customRes.exitCode).toBe(0);
    writeFileSync(customOut, 'custom-user-rule', 'utf8');

    const conflictRes = await runCli(['init-skill', '--out', customOut]);
    expect(conflictRes.exitCode).toBe(1);
    expect(conflictRes.stderr).toContain('--force');
    expect(readFileSync(customOut, 'utf8')).toBe('custom-user-rule');

    const forceRes = await runCli([
      'init-skill',
      '--out',
      customOut,
      '--force',
    ]);
    expect(forceRes.exitCode).toBe(0);
    expect(readFileSync(customOut, 'utf8')).toContain('name: sturdyui');

    // Reject directory passed to --out (even with --force)
    const existingDir = join(workDir, 'existing-dir');
    mkdirSync(existingDir, { recursive: true });
    const dirOutRes = await runCli([
      'init-skill',
      '--out',
      existingDir,
      '--force',
    ]);
    expect(dirOutRes.exitCode).toBe(1);
    expect(dirOutRes.stderr).toContain('is a directory');

    // Reject omitted / empty flag values (never silently write to "./true")
    const missingDirVal = await runCli(['init-skill', '--dir', '--force']);
    expect(missingDirVal.exitCode).toBe(1);
    expect(missingDirVal.stderr).toContain('--dir requires a value');

    const missingOutVal = await runCli(['init-skill', '--out']);
    expect(missingOutVal.exitCode).toBe(1);
    expect(missingOutVal.stderr).toContain('--out requires a value');

    const emptyOutVal = await runCli(['init-skill', '--out=']);
    expect(emptyOutVal.exitCode).toBe(1);
    expect(emptyOutVal.stderr).toContain('Invalid --out');

    const emptyDirVal = await runCli(['init-skill', '--dir=']);
    expect(emptyDirVal.exitCode).toBe(1);
    expect(emptyDirVal.stderr).toContain('Invalid --dir');

    const missingTargetVal = await runCli(['init-skill', '--target']);
    expect(missingTargetVal.exitCode).toBe(1);
    expect(missingTargetVal.stderr).toContain('--target requires a value');

    // Invalid target
    const badTargetRes = await runCli([
      'init-skill',
      '--dir',
      workDir,
      '--target',
      'unknown-host',
    ]);
    expect(badTargetRes.exitCode).toBe(1);
    expect(badTargetRes.stderr).toContain('Invalid --target');
  });
});
