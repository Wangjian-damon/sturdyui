import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  launchHeadlessChromium,
  resolveChromiumExecutable,
} from '../src/browser-launcher';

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

function createFakeFs(files: string[], dirs: Record<string, string[]> = {}) {
  const fileSet = new Set(files);
  const dirSet = new Set(Object.keys(dirs));
  return {
    exists: (p: string) => fileSet.has(p) || dirSet.has(p),
    isFile: (p: string) => fileSet.has(p),
    readDir: (p: string) => dirs[p] ?? [],
  };
}

describe('browser-launcher intranet/offline Chromium resolution', () => {
  it('prefers explicit STURDYUI_CHROMIUM_PATH over Playwright and system browsers', () => {
    const customChrome = '/opt/intranet/chrome/chrome';
    const pwDefault = '/cache/ms-playwright/chromium-1148/chrome-linux64/chrome';
    const fakeFs = createFakeFs([customChrome, pwDefault]);

    const res = resolveChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: `  ${customChrome}  ` },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: pwDefault,
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: customChrome,
      source: 'env',
    });
  });

  it('ignores whitespace-only STURDYUI_CHROMIUM_PATH and falls through normally', () => {
    const sysChrome = '/usr/bin/google-chrome';
    const fakeFs = createFakeFs([sysChrome]);

    const res = resolveChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: '   ' },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: null,
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: sysChrome,
      source: 'system-browser',
      browserName: 'Google Chrome',
    });
  });

  it('fails fast with envOverrideError when STURDYUI_CHROMIUM_PATH does not exist', async () => {
    const fakeFs = createFakeFs(['/usr/bin/google-chrome']);
    const missingPath = '/nonexistent/intranet/chrome';

    const res = resolveChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: missingPath },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: null,
      ...fakeFs,
    });

    expect(res.source).toBe('missing');
    expect(res.executablePath).toBeUndefined();
    expect(res.envOverrideError).toContain('STURDYUI_CHROMIUM_PATH');
    expect(res.envOverrideError).toContain(missingPath);

    await expect(
      launchHeadlessChromium({
        env: { STURDYUI_CHROMIUM_PATH: missingPath },
        platform: 'linux',
        homeDir: '/home/dev',
        playwrightDefaultPath: null,
        ...fakeFs,
      })
    ).rejects.toThrow(/STURDYUI_CHROMIUM_PATH/);
  });

  it('fails fast with envOverrideError when STURDYUI_CHROMIUM_PATH points to a directory', () => {
    const appDir = '/Applications/Google Chrome.app';
    const fakeFs = createFakeFs([], { [appDir]: ['Contents'] });

    const res = resolveChromiumExecutable({
      env: { STURDYUI_CHROMIUM_PATH: appDir },
      platform: 'darwin',
      homeDir: '/Users/dev',
      playwrightDefaultPath: null,
      ...fakeFs,
    });

    expect(res.source).toBe('missing');
    expect(res.envOverrideError).toContain('not an executable file');
  });

  it('rejects non-executable files for STURDYUI_CHROMIUM_PATH on POSIX', () => {
    const workDir = createTempDir('sturdyui-nonexec-');
    const nonExec = join(workDir, 'Info.plist');
    writeFileSync(nonExec, '<plist />', 'utf8');
    chmodSync(nonExec, 0o644);

    if (process.platform !== 'win32') {
      const res = resolveChromiumExecutable({
        env: { STURDYUI_CHROMIUM_PATH: nonExec },
        playwrightDefaultPath: null,
      });
      expect(res.source).toBe('missing');
      expect(res.envOverrideError).toContain('execute permission');
    }
  });

  it('prefers Playwright default binary when present and no env override is set', () => {
    const pwDefault =
      '/Users/dev/Library/Caches/ms-playwright/chromium-1148/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
    const sysChrome =
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const fakeFs = createFakeFs([pwDefault, sysChrome]);

    const res = resolveChromiumExecutable({
      env: {},
      platform: 'darwin',
      homeDir: '/Users/dev',
      playwrightDefaultPath: pwDefault,
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: pwDefault,
      source: 'playwright-default',
    });
  });

  it('resolves modern Linux Playwright cache layouts (chrome-linux64 and chrome-linux-arm64) with highest numeric revision', () => {
    const cacheRoot = '/opt/pw-cache';
    const rev999 = '/opt/pw-cache/chromium-999/chrome-linux/chrome';
    const rev1200 = '/opt/pw-cache/chromium-1200/chrome-linux64/chrome';
    const fakeFs = createFakeFs([rev999, rev1200], {
      [cacheRoot]: ['chromium-999', 'chromium-1200'],
    });

    const res = resolveChromiumExecutable({
      env: { PLAYWRIGHT_BROWSERS_PATH: `  ${cacheRoot}  ` },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: '/missing/playwright/chrome',
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: rev1200,
      source: 'playwright-cache',
    });

    const armCacheRoot = '/opt/pw-arm';
    const armBin = '/opt/pw-arm/chromium-1208/chrome-linux-arm64/chrome';
    const armFs = createFakeFs([armBin], {
      [armCacheRoot]: ['chromium-1208'],
    });
    const armRes = resolveChromiumExecutable({
      env: { PLAYWRIGHT_BROWSERS_PATH: armCacheRoot },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: null,
      ...armFs,
    });
    expect(armRes).toEqual({
      executablePath: armBin,
      source: 'playwright-cache',
    });
  });

  it('resolves Windows and macOS Playwright cache layouts cleanly', () => {
    const winCache = 'C:\\Users\\dev\\AppData\\Local\\ms-playwright';
    const winBin = `${winCache}\\chromium-1208\\chrome-win64\\chrome.exe`;
    const winRes = resolveChromiumExecutable({
      env: { LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local' },
      platform: 'win32',
      homeDir: 'C:\\Users\\dev',
      playwrightDefaultPath: null,
      ...createFakeFs([winBin], { [winCache]: ['chromium-1208'] }),
    });
    expect(winRes).toEqual({
      executablePath: winBin,
      source: 'playwright-cache',
    });

    const macCache = '/Users/dev/Library/Caches/ms-playwright';
    const macBin = `${macCache}/chromium-1208/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
    const macRes = resolveChromiumExecutable({
      env: {},
      platform: 'darwin',
      homeDir: '/Users/dev',
      playwrightDefaultPath: null,
      ...createFakeFs([macBin], { [macCache]: ['chromium-1208'] }),
    });
    expect(macRes).toEqual({
      executablePath: macBin,
      source: 'playwright-cache',
    });
  });

  it('falls back to system Google Chrome or Microsoft Edge on macOS when Playwright binaries are absent', () => {
    const edgePath =
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
    const fakeFs = createFakeFs([edgePath]);

    const res = resolveChromiumExecutable({
      env: {},
      platform: 'darwin',
      homeDir: '/Users/dev',
      playwrightDefaultPath: '/missing/pw-chromium',
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: edgePath,
      source: 'system-browser',
      browserName: 'Microsoft Edge',
    });
  });

  it('falls back to system Chrome or Edge on Windows via Program Files or PATH', () => {
    const edgeExe =
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    const res = resolveChromiumExecutable({
      env: {
        PROGRAMFILES: 'C:\\Program Files',
        'PROGRAMFILES(X86)': 'C:\\Program Files (x86)',
        LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
      },
      platform: 'win32',
      homeDir: 'C:\\Users\\dev',
      playwrightDefaultPath: 'C:\\missing\\chrome.exe',
      ...createFakeFs([edgeExe]),
    });

    expect(res).toEqual({
      executablePath: edgeExe,
      source: 'system-browser',
      browserName: 'Microsoft Edge',
    });

    const pathChrome = 'D:\\Tools\\chrome\\chrome.exe';
    const pathRes = resolveChromiumExecutable({
      env: { PATH: 'D:\\Tools\\chrome;C:\\Windows\\System32' },
      platform: 'win32',
      homeDir: 'C:\\Users\\dev',
      playwrightDefaultPath: null,
      ...createFakeFs([pathChrome]),
    });
    expect(pathRes).toEqual({
      executablePath: pathChrome,
      source: 'system-browser',
      browserName: 'Google Chrome',
    });
  });

  it('falls back to system Chrome/Chromium via PATH or /usr/bin on Linux', () => {
    const customBin = '/usr/local/bin/chromium';
    const fakeFs = createFakeFs([customBin]);

    const res = resolveChromiumExecutable({
      env: { PATH: '/usr/local/bin:/usr/bin' },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: '/missing/pw-chromium',
      ...fakeFs,
    });

    expect(res).toEqual({
      executablePath: customBin,
      source: 'system-browser',
      browserName: 'Chromium',
    });
  });

  it('returns missing when neither Playwright nor any system browser exists', async () => {
    const fakeFs = createFakeFs([]);

    const res = resolveChromiumExecutable({
      env: { PATH: '/usr/bin' },
      platform: 'linux',
      homeDir: '/home/dev',
      playwrightDefaultPath: null,
      ...fakeFs,
    });

    expect(res).toEqual({ source: 'missing' });

    await expect(
      launchHeadlessChromium({
        env: { PATH: '/usr/bin' },
        platform: 'linux',
        homeDir: '/home/dev',
        playwrightDefaultPath: null,
        ...fakeFs,
      })
    ).rejects.toThrow(/STURDYUI_CHROMIUM_PATH/);
  });
});
