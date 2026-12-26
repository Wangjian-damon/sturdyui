import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export type DoctorCheckStatus = 'pass' | 'warn' | 'fail';

export interface DoctorCheckItem {
  id:
    | 'node'
    | 'node-sqlite'
    | 'playwright-chromium'
    | 'playwright-webkit'
    | 'vtracer'
    | 'xcrun';
  label: string;
  required: boolean;
  status: DoctorCheckStatus;
  detail: string;
  fixCommand?: string;
}

export interface DoctorReport {
  ok: boolean;
  platform: NodeJS.Platform;
  arch: string;
  nodeVersion: string;
  checks: DoctorCheckItem[];
}

function shortenHomePath(p: string): string {
  const home = homedir();
  if (home && p.startsWith(home)) {
    return `~${p.slice(home.length)}`;
  }
  return p;
}

function isNodeVersionSupported(version: string): boolean {
  const parts = version
    .replace(/^v/, '')
    .split('.')
    .map((n) => Number.parseInt(n, 10));
  const major = parts[0] ?? 0;
  const minor = parts[1] ?? 0;
  if (major > 22) return true;
  if (major === 22 && minor >= 13) return true;
  return false;
}

function findBinaryOnPath(binaryName: string): string | undefined {
  const rawPath = process.env.PATH ?? '';
  if (!rawPath) return undefined;
  const dirs = rawPath.split(delimiter).filter(Boolean);
  const exts =
    process.platform === 'win32'
      ? (process.env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM')
          .split(';')
          .filter(Boolean)
      : [''];

  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = join(dir, `${binaryName}${ext}`);
      if (!existsSync(candidate)) continue;
      try {
        if (!statSync(candidate).isFile()) continue;
        if (process.platform !== 'win32') {
          accessSync(candidate, constants.X_OK);
        }
        return candidate;
      } catch {
        // Not executable or inaccessible; continue scanning PATH
      }
    }
  }
  return undefined;
}

function findCachedPlaywrightExecutable(
  engine: 'chromium' | 'webkit'
): string | undefined {
  const cacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
    process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'ms-playwright')
      : undefined,
  ].filter((d): d is string => typeof d === 'string' && d.length > 0 && existsSync(d));

  const prefixRegex = engine === 'webkit' ? /^webkit-\d+$/ : /^chromium-\d+$/;

  for (const cacheDir of cacheDirs) {
    let entries: string[];
    try {
      entries = readdirSync(cacheDir)
        .filter((name) => prefixRegex.test(name))
        .sort()
        .reverse();
    } catch {
      continue;
    }

    for (const entry of entries) {
      const candidates =
        engine === 'webkit'
          ? [
              join(cacheDir, entry, 'pw_run.sh'),
              join(
                cacheDir,
                entry,
                'Playwright.app',
                'Contents',
                'MacOS',
                'Playwright'
              ),
              join(cacheDir, entry, 'minibrowser-wpe', 'MiniBrowser'),
              join(cacheDir, entry, 'Playwright.exe'),
            ]
          : [
              join(
                cacheDir,
                entry,
                'chrome-mac-arm64',
                'Google Chrome for Testing.app',
                'Contents',
                'MacOS',
                'Google Chrome for Testing'
              ),
              join(
                cacheDir,
                entry,
                'chrome-mac',
                'Chromium.app',
                'Contents',
                'MacOS',
                'Chromium'
              ),
              join(cacheDir, entry, 'chrome-linux', 'chrome'),
              join(cacheDir, entry, 'chrome-win', 'chrome.exe'),
            ];
      for (const candidate of candidates) {
        if (existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

async function checkNodeSqlite(): Promise<DoctorCheckItem> {
  const hasExperimentalFlag = process.execArgv.includes('--experimental-sqlite');
  if (hasExperimentalFlag && !isNodeVersionSupported(process.versions.node)) {
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: true,
      status: 'fail',
      detail:
        'node:sqlite currently relies on --experimental-sqlite on Node <22.13.0',
      fixCommand: 'Upgrade to Node.js >=22.13.0 so node:sqlite works unflagged',
    };
  }

  try {
    const nodeRequire = createRequire(import.meta.url);
    const sqliteMod = nodeRequire('node:sqlite') as typeof import('node:sqlite');
    if (typeof sqliteMod.DatabaseSync !== 'function') {
      return {
        id: 'node-sqlite',
        label: 'Built-in node:sqlite',
        required: true,
        status: 'fail',
        detail: 'node:sqlite imported but DatabaseSync export is missing',
        fixCommand: 'Upgrade to Node.js >=22.13.0',
      };
    }
    const db = new sqliteMod.DatabaseSync(':memory:');
    db.close();
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: true,
      status: 'pass',
      detail: 'DatabaseSync available without --experimental-sqlite',
    };
  } catch (err) {
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: true,
      status: 'fail',
      detail: `Failed to import node:sqlite: ${err instanceof Error ? err.message : String(err)}`,
      fixCommand: 'Upgrade to Node.js >=22.13.0 where node:sqlite is enabled by default',
    };
  }
}

async function checkPlaywrightBrowsers(): Promise<{
  chromiumCheck: DoctorCheckItem;
  webkitCheck: DoctorCheckItem;
}> {
  let chromiumPath: string | undefined;
  let webkitPath: string | undefined;
  let playwrightImportError: string | undefined;

  try {
    const pw = await import('playwright');
    const defaultChromium = pw.chromium.executablePath();
    if (defaultChromium && existsSync(defaultChromium)) {
      chromiumPath = defaultChromium;
    }
    const defaultWebkit = pw.webkit.executablePath();
    if (defaultWebkit && existsSync(defaultWebkit)) {
      webkitPath = defaultWebkit;
    }
  } catch (err) {
    playwrightImportError = err instanceof Error ? err.message : String(err);
  }

  if (!chromiumPath) {
    chromiumPath = findCachedPlaywrightExecutable('chromium');
  }
  if (!webkitPath) {
    webkitPath = findCachedPlaywrightExecutable('webkit');
  }

  const bothMissing = !chromiumPath && !webkitPath;
  const chromiumFix = bothMissing
    ? 'npx playwright install chromium webkit'
    : 'npx playwright install chromium';
  const webkitFix = bothMissing
    ? 'npx playwright install chromium webkit'
    : 'npx playwright install webkit';

  const chromiumCheck: DoctorCheckItem = chromiumPath
    ? {
        id: 'playwright-chromium',
        label: 'Playwright Chromium',
        required: true,
        status: 'pass',
        detail: shortenHomePath(chromiumPath),
      }
    : {
        id: 'playwright-chromium',
        label: 'Playwright Chromium',
        required: true,
        status: 'fail',
        detail: playwrightImportError
          ? `Playwright unavailable (${playwrightImportError})`
          : 'Chromium executable not found (required for sturdyui check & fast-loop gates)',
        fixCommand: chromiumFix,
      };

  const webkitCheck: DoctorCheckItem = webkitPath
    ? {
        id: 'playwright-webkit',
        label: 'Playwright WebKit',
        required: false,
        status: 'pass',
        detail: shortenHomePath(webkitPath),
      }
    : {
        id: 'playwright-webkit',
        label: 'Playwright WebKit',
        required: false,
        status: 'warn',
        detail:
          'WebKit executable not found (optional for H5 WebKit slow-loop probe; falls back to Chromium)',
        fixCommand: webkitFix,
      };

  return { chromiumCheck, webkitCheck };
}

export async function runDoctor(): Promise<DoctorReport> {
  const nodeVersion = process.versions.node;
  const nodeOk = isNodeVersionSupported(nodeVersion);

  const nodeCheck: DoctorCheckItem = nodeOk
    ? {
        id: 'node',
        label: 'Node.js >=22.13.0',
        required: true,
        status: 'pass',
        detail: `v${nodeVersion}`,
      }
    : {
        id: 'node',
        label: 'Node.js >=22.13.0',
        required: true,
        status: 'fail',
        detail: `Found v${nodeVersion}, expected >=22.13.0`,
        fixCommand: 'Install Node.js >=22.13.0 (e.g. nvm install 22 && nvm use 22)',
      };

  const sqliteCheck = await checkNodeSqlite();
  const { chromiumCheck, webkitCheck } = await checkPlaywrightBrowsers();

  const vtracerPath = findBinaryOnPath('vtracer');
  const vtracerCheck: DoctorCheckItem = vtracerPath
    ? {
        id: 'vtracer',
        label: 'vtracer (optional)',
        required: false,
        status: 'pass',
        detail: shortenHomePath(vtracerPath),
      }
    : {
        id: 'vtracer',
        label: 'vtracer (optional)',
        required: false,
        status: 'warn',
        detail:
          'Not found on PATH (pure screenshot icon extraction falls back to transparent PNG)',
        fixCommand: 'cargo install vtracer',
      };

  const xcrunCheck: DoctorCheckItem =
    process.platform !== 'darwin'
      ? {
          id: 'xcrun',
          label: 'xcrun (optional, macOS)',
          required: false,
          status: 'warn',
          detail: `Skipped on ${process.platform} (only used for macOS iOS Simulator host probe)`,
        }
      : (() => {
          const xcrunPath = findBinaryOnPath('xcrun');
          if (xcrunPath) {
            return {
              id: 'xcrun',
              label: 'xcrun (optional, macOS)',
              required: false,
              status: 'pass',
              detail: shortenHomePath(xcrunPath),
            };
          }
          return {
            id: 'xcrun',
            label: 'xcrun (optional, macOS)',
            required: false,
            status: 'warn',
            detail:
              'Not found on PATH (required only for iOS Simulator host probe)',
            fixCommand: 'xcode-select --install',
          };
        })();

  const checks: DoctorCheckItem[] = [
    nodeCheck,
    sqliteCheck,
    chromiumCheck,
    webkitCheck,
    vtracerCheck,
    xcrunCheck,
  ];

  const ok = checks.filter((c) => c.required).every((c) => c.status === 'pass');

  return {
    ok,
    platform: process.platform,
    arch: process.arch,
    nodeVersion,
    checks,
  };
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines: string[] = [
    `Sturdy UI Doctor (Node v${report.nodeVersion} · ${report.platform}/${report.arch})`,
    '',
  ];

  for (const check of report.checks) {
    const tag =
      check.status === 'pass'
        ? '[PASS]'
        : check.status === 'warn'
          ? '[WARN]'
          : '[FAIL]';
    const paddedLabel = check.label.padEnd(25, ' ');
    lines.push(`${tag} ${paddedLabel} ${check.detail}`);
    if (check.fixCommand && check.status !== 'pass') {
      lines.push(`       Fix: ${check.fixCommand}`);
    }
  }

  lines.push('');
  const warnings = report.checks.filter((c) => c.status === 'warn').length;
  const failures = report.checks.filter((c) => c.status === 'fail').length;
  if (report.ok) {
    lines.push(
      warnings > 0
        ? `Result: READY (${warnings} optional warning${warnings === 1 ? '' : 's'})`
        : 'Result: READY (all checks passed)'
    );
  } else {
    lines.push(
      `Result: NOT READY (${failures} required check${failures === 1 ? '' : 's'} failed)`
    );
  }

  return lines.join('\n');
}
