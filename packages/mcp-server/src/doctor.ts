import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import {
  resolveChromiumExecutable,
  type ResolveChromiumOptions,
} from '@sturdyui/verifiers-fast';
import {
  isNodeSqliteVersionSupported,
  isNodeVersionSupported,
} from './node-version';

export interface DoctorOptions {
  chromiumResolveOptions?: ResolveChromiumOptions;
}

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

function parseWebKitRevision(entryName: string): number {
  const match = /^webkit-(\d+)$/.exec(entryName);
  return match ? Number.parseInt(match[1]!, 10) : -1;
}

function findCachedWebKitExecutable(): string | undefined {
  const cacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH?.trim(),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
    process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'ms-playwright')
      : undefined,
  ].filter((d): d is string => typeof d === 'string' && d.length > 0 && existsSync(d));

  for (const cacheDir of cacheDirs) {
    let entries: string[];
    try {
      entries = readdirSync(cacheDir)
        .filter((name) => /^webkit-\d+$/.test(name))
        .sort((a, b) => parseWebKitRevision(b) - parseWebKitRevision(a));
    } catch {
      continue;
    }

    for (const entry of entries) {
      const candidates = [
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
  const sqliteNodeOk = isNodeSqliteVersionSupported(process.versions.node);
  const hasExperimentalFlag = process.execArgv.includes('--experimental-sqlite');
  if (!sqliteNodeOk && hasExperimentalFlag) {
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: false,
      status: 'warn',
      detail:
        'node:sqlite relies on --experimental-sqlite on Node <22.13.0 (core setup/export-contracts/check/MCP work without it)',
      fixCommand:
        'Upgrade to Node.js >=22.13.0 for optional icon dHash DB & legacy baseline diff',
    };
  }

  try {
    const nodeRequire = createRequire(import.meta.url);
    const sqliteMod = nodeRequire('node:sqlite') as typeof import('node:sqlite');
    if (typeof sqliteMod.DatabaseSync !== 'function') {
      return {
        id: 'node-sqlite',
        label: 'Built-in node:sqlite',
        required: false,
        status: 'warn',
        detail:
          'Optional: node:sqlite unavailable (core setup/export-contracts/check/MCP work without it)',
        fixCommand:
          'Upgrade to Node.js >=22.13.0 for optional icon dHash DB & legacy baseline diff',
      };
    }
    const db = new sqliteMod.DatabaseSync(':memory:');
    db.close();
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: false,
      status: 'pass',
      detail: 'DatabaseSync available without --experimental-sqlite',
    };
  } catch {
    return {
      id: 'node-sqlite',
      label: 'Built-in node:sqlite',
      required: false,
      status: 'warn',
      detail:
        'Optional: unavailable on Node <22.13.0 (core setup/export-contracts/check/MCP still work)',
      fixCommand:
        'Upgrade to Node.js >=22.13.0 for optional icon dHash DB & legacy baseline diff',
    };
  }
}

async function checkPlaywrightBrowsers(
  chromiumResolveOptions?: ResolveChromiumOptions
): Promise<{
  chromiumCheck: DoctorCheckItem;
  webkitCheck: DoctorCheckItem;
}> {
  const chromiumResolution = resolveChromiumExecutable(chromiumResolveOptions);
  let webkitPath: string | undefined;

  try {
    const pw = await import('playwright');
    const defaultWebkit = pw.webkit.executablePath();
    if (defaultWebkit && existsSync(defaultWebkit)) {
      webkitPath = defaultWebkit;
    }
  } catch {
    // Ignore webkit lookup failure; fallback cache check below handles it
  }

  if (!webkitPath) {
    webkitPath = findCachedWebKitExecutable();
  }

  const chromiumMissing =
    chromiumResolution.source === 'missing' &&
    !chromiumResolution.envOverrideError;
  const bothMissing = chromiumMissing && !webkitPath;
  const webkitFix = bothMissing
    ? 'npx playwright install chromium webkit'
    : 'npx playwright install webkit';

  let chromiumCheck: DoctorCheckItem;
  if (chromiumResolution.envOverrideError) {
    chromiumCheck = {
      id: 'playwright-chromium',
      label: 'Playwright Chromium',
      required: true,
      status: 'fail',
      detail: chromiumResolution.envOverrideError,
      fixCommand:
        'Unset STURDYUI_CHROMIUM_PATH or point it to a valid Chrome/Edge/Chromium executable',
    };
  } else if (chromiumResolution.executablePath) {
    const shortPath = shortenHomePath(chromiumResolution.executablePath);
    const detail =
      chromiumResolution.source === 'env'
        ? `${shortPath} (via STURDYUI_CHROMIUM_PATH)`
        : chromiumResolution.source === 'system-browser'
          ? `${shortPath} (system ${chromiumResolution.browserName ?? 'Chromium'} fallback; offline/intranet ready)`
          : shortPath;
    chromiumCheck = {
      id: 'playwright-chromium',
      label: 'Playwright Chromium',
      required: true,
      status: 'pass',
      detail,
    };
  } else {
    chromiumCheck = {
      id: 'playwright-chromium',
      label: 'Playwright Chromium',
      required: true,
      status: 'fail',
      detail:
        'Chromium executable not found (required for sturdyui check & fast-loop gates)',
      fixCommand:
        'npx playwright install chromium (or set STURDYUI_CHROMIUM_PATH=/path/to/chrome in offline/intranet environments)',
    };
  }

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

export async function runDoctor(
  options: DoctorOptions = {}
): Promise<DoctorReport> {
  const nodeVersion = process.versions.node;
  const nodeOk = isNodeVersionSupported(nodeVersion);

  const nodeCheck: DoctorCheckItem = nodeOk
    ? {
        id: 'node',
        label: 'Node.js >=20.0.0',
        required: true,
        status: 'pass',
        detail: `v${nodeVersion}`,
      }
    : {
        id: 'node',
        label: 'Node.js >=20.0.0',
        required: true,
        status: 'fail',
        detail: `Found v${nodeVersion}, expected >=20.0.0`,
        fixCommand: 'Install Node.js >=20.0.0 (recommended >=22.13.0 for full SQLite persistence)',
      };

  const sqliteCheck = await checkNodeSqlite();
  const { chromiumCheck, webkitCheck } = await checkPlaywrightBrowsers(
    options.chromiumResolveOptions
  );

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
