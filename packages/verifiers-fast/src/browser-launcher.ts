import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { chromium, type Browser } from 'playwright';

export type ChromiumExecutableSource =
  | 'env'
  | 'playwright-default'
  | 'playwright-cache'
  | 'system-browser'
  | 'missing';

export interface ChromiumExecutableResolution {
  executablePath?: string;
  source: ChromiumExecutableSource;
  /** Human-readable browser name when resolved from a system-installed browser */
  browserName?: string;
  /** Populated when STURDYUI_CHROMIUM_PATH is explicitly set but invalid */
  envOverrideError?: string;
}

export interface ResolveChromiumOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDir?: string;
  playwrightDefaultPath?: string | null;
  exists?: (filePath: string) => boolean;
  isFile?: (filePath: string) => boolean;
  isExecutable?: (filePath: string) => boolean;
  readDir?: (dirPath: string) => string[];
}

interface SystemBrowserCandidate {
  browserName: string;
  path: string;
}

function defaultIsFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function defaultIsExecutable(
  filePath: string,
  platform: NodeJS.Platform
): boolean {
  if (!defaultIsFile(filePath)) return false;
  if (platform === 'win32') return true;
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function safeReadDir(
  dirPath: string,
  readDirFn: (p: string) => string[]
): string[] {
  try {
    return readDirFn(dirPath);
  } catch {
    return [];
  }
}

function parseChromiumRevision(entryName: string): number {
  const match = /^chromium-(\d+)$/.exec(entryName);
  return match ? Number.parseInt(match[1]!, 10) : -1;
}

function findCachedChromiumExecutable(params: {
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  homeDir: string;
  exists: (filePath: string) => boolean;
  isUsableExecutable: (filePath: string) => boolean;
  readDir: (dirPath: string) => string[];
}): string | undefined {
  const { env, platform, homeDir, exists, isUsableExecutable, readDir } = params;
  const pathLib = platform === 'win32' ? win32 : posix;
  const customBrowsersPath = env.PLAYWRIGHT_BROWSERS_PATH?.trim();

  const rawCacheDirs =
    platform === 'win32'
      ? [
          customBrowsersPath,
          env.LOCALAPPDATA
            ? pathLib.join(env.LOCALAPPDATA, 'ms-playwright')
            : undefined,
          homeDir
            ? pathLib.join(homeDir, 'AppData', 'Local', 'ms-playwright')
            : undefined,
        ]
      : platform === 'darwin'
        ? [
            customBrowsersPath,
            homeDir
              ? pathLib.join(homeDir, 'Library', 'Caches', 'ms-playwright')
              : undefined,
            homeDir ? pathLib.join(homeDir, '.cache', 'ms-playwright') : undefined,
          ]
        : [
            customBrowsersPath,
            homeDir ? pathLib.join(homeDir, '.cache', 'ms-playwright') : undefined,
          ];

  const cacheDirs = [
    ...new Set(
      rawCacheDirs
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => d.length > 0 && exists(d))
    ),
  ];

  for (const cacheDir of cacheDirs) {
    const entries = safeReadDir(cacheDir, readDir)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => parseChromiumRevision(b) - parseChromiumRevision(a));

    for (const entry of entries) {
      const candidates =
        platform === 'darwin'
          ? [
              pathLib.join(
                cacheDir,
                entry,
                'chrome-mac-arm64',
                'Google Chrome for Testing.app',
                'Contents',
                'MacOS',
                'Google Chrome for Testing'
              ),
              pathLib.join(
                cacheDir,
                entry,
                'chrome-mac-x64',
                'Google Chrome for Testing.app',
                'Contents',
                'MacOS',
                'Google Chrome for Testing'
              ),
              pathLib.join(
                cacheDir,
                entry,
                'chrome-mac',
                'Chromium.app',
                'Contents',
                'MacOS',
                'Chromium'
              ),
            ]
          : platform === 'win32'
            ? [
                pathLib.join(cacheDir, entry, 'chrome-win64', 'chrome.exe'),
                pathLib.join(cacheDir, entry, 'chrome-win', 'chrome.exe'),
              ]
            : [
                pathLib.join(cacheDir, entry, 'chrome-linux64', 'chrome'),
                pathLib.join(cacheDir, entry, 'chrome-linux-arm64', 'chrome'),
                pathLib.join(cacheDir, entry, 'chrome-linux', 'chrome'),
              ];

      for (const candidate of candidates) {
        if (isUsableExecutable(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

function getSystemBrowserCandidates(params: {
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  homeDir: string;
}): SystemBrowserCandidate[] {
  const { env, platform, homeDir } = params;
  const candidates: SystemBrowserCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (browserName: string, candidatePath: string) => {
    if (!candidatePath || seen.has(candidatePath)) return;
    seen.add(candidatePath);
    candidates.push({ browserName, path: candidatePath });
  };

  if (platform === 'darwin') {
    pushCandidate(
      'Google Chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    );
    if (homeDir) {
      pushCandidate(
        'Google Chrome',
        posix.join(
          homeDir,
          'Applications',
          'Google Chrome.app',
          'Contents',
          'MacOS',
          'Google Chrome'
        )
      );
    }
    pushCandidate(
      'Microsoft Edge',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    );
    if (homeDir) {
      pushCandidate(
        'Microsoft Edge',
        posix.join(
          homeDir,
          'Applications',
          'Microsoft Edge.app',
          'Contents',
          'MacOS',
          'Microsoft Edge'
        )
      );
    }
    pushCandidate(
      'Chromium',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
    pushCandidate(
      'Google Chrome Canary',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'
    );
    pushCandidate(
      'Brave Browser',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
    );
    return candidates;
  }

  if (platform === 'win32') {
    const roots = [
      ...new Set(
        [
          env.PROGRAMFILES,
          env['PROGRAMFILES(X86)'],
          env.LOCALAPPDATA,
          homeDir ? win32.join(homeDir, 'AppData', 'Local') : undefined,
        ].filter((r): r is string => typeof r === 'string' && r.length > 0)
      ),
    ];

    for (const root of roots) {
      pushCandidate(
        'Google Chrome',
        win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')
      );
    }
    for (const root of roots) {
      pushCandidate(
        'Microsoft Edge',
        win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      );
    }
    for (const root of roots) {
      pushCandidate(
        'Chromium',
        win32.join(root, 'Chromium', 'Application', 'chrome.exe')
      );
    }
    for (const root of roots) {
      pushCandidate(
        'Brave Browser',
        win32.join(
          root,
          'BraveSoftware',
          'Brave-Browser',
          'Application',
          'brave.exe'
        )
      );
    }

    const pathDirs = (env.PATH ?? env.Path ?? '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean);
    const winBins: Array<{ browserName: string; bin: string }> = [
      { browserName: 'Google Chrome', bin: 'chrome.exe' },
      { browserName: 'Microsoft Edge', bin: 'msedge.exe' },
      { browserName: 'Chromium', bin: 'chromium.exe' },
    ];
    for (const { browserName, bin } of winBins) {
      for (const dir of pathDirs) {
        pushCandidate(browserName, win32.join(dir, bin));
      }
    }
    return candidates;
  }

  // Linux / other POSIX systems
  const pathDirs = (env.PATH ?? '')
    .split(':')
    .map((d) => d.trim())
    .filter(Boolean);
  const posixBins: Array<{ browserName: string; bin: string }> = [
    { browserName: 'Google Chrome', bin: 'google-chrome' },
    { browserName: 'Google Chrome', bin: 'google-chrome-stable' },
    { browserName: 'Chromium', bin: 'chromium' },
    { browserName: 'Chromium', bin: 'chromium-browser' },
    { browserName: 'Microsoft Edge', bin: 'microsoft-edge' },
    { browserName: 'Microsoft Edge', bin: 'microsoft-edge-stable' },
    { browserName: 'Brave Browser', bin: 'brave-browser' },
  ];
  for (const { browserName, bin } of posixBins) {
    for (const dir of pathDirs) {
      pushCandidate(browserName, posix.join(dir, bin));
    }
  }

  const standardPaths: SystemBrowserCandidate[] = [
    { browserName: 'Google Chrome', path: '/usr/bin/google-chrome' },
    { browserName: 'Google Chrome', path: '/usr/bin/google-chrome-stable' },
    { browserName: 'Google Chrome', path: '/opt/google/chrome/chrome' },
    { browserName: 'Chromium', path: '/usr/bin/chromium' },
    { browserName: 'Chromium', path: '/usr/bin/chromium-browser' },
    { browserName: 'Chromium', path: '/snap/bin/chromium' },
    { browserName: 'Microsoft Edge', path: '/usr/bin/microsoft-edge' },
    { browserName: 'Microsoft Edge', path: '/usr/bin/microsoft-edge-stable' },
    { browserName: 'Microsoft Edge', path: '/opt/microsoft/msedge/msedge' },
    { browserName: 'Brave Browser', path: '/usr/bin/brave-browser' },
  ];
  for (const entry of standardPaths) {
    pushCandidate(entry.browserName, entry.path);
  }
  return candidates;
}

export function resolveChromiumExecutable(
  options: ResolveChromiumOptions = {}
): ChromiumExecutableResolution {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homedir();
  const exists = options.exists ?? existsSync;
  const isFile = options.isFile ?? defaultIsFile;
  const isExecutable =
    options.isExecutable ??
    (options.isFile
      ? options.isFile
      : (filePath: string) => defaultIsExecutable(filePath, platform));
  const readDir = options.readDir ?? ((dir) => readdirSync(dir));
  const isUsableExecutable = (filePath: string): boolean =>
    exists(filePath) && isFile(filePath) && isExecutable(filePath);

  // 1. Explicit environment override (fail fast if explicitly set but invalid)
  const rawEnvPath = env.STURDYUI_CHROMIUM_PATH?.trim();
  if (rawEnvPath) {
    if (!exists(rawEnvPath)) {
      return {
        source: 'missing',
        envOverrideError: `STURDYUI_CHROMIUM_PATH is set to "${rawEnvPath}", but the path does not exist.`,
      };
    }
    if (!isFile(rawEnvPath)) {
      return {
        source: 'missing',
        envOverrideError: `STURDYUI_CHROMIUM_PATH is set to "${rawEnvPath}", which is not an executable file (on macOS, point to the binary inside Contents/MacOS/...).`,
      };
    }
    if (!isExecutable(rawEnvPath)) {
      return {
        source: 'missing',
        envOverrideError: `STURDYUI_CHROMIUM_PATH is set to "${rawEnvPath}", which lacks execute permission (run chmod +x or point to a valid browser binary).`,
      };
    }
    return {
      executablePath: rawEnvPath,
      source: 'env',
    };
  }

  // 2. Playwright managed default Chromium
  let playwrightDefault: string | undefined;
  if (options.playwrightDefaultPath !== undefined) {
    playwrightDefault = options.playwrightDefaultPath ?? undefined;
  } else {
    try {
      playwrightDefault = chromium.executablePath();
    } catch {
      playwrightDefault = undefined;
    }
  }
  if (playwrightDefault && isUsableExecutable(playwrightDefault)) {
    return {
      executablePath: playwrightDefault,
      source: 'playwright-default',
    };
  }

  // 3. Cached Playwright Chromium binary (including PLAYWRIGHT_BROWSERS_PATH)
  const cachedExecutable = findCachedChromiumExecutable({
    env,
    platform,
    homeDir,
    exists,
    isUsableExecutable,
    readDir,
  });
  if (cachedExecutable) {
    return {
      executablePath: cachedExecutable,
      source: 'playwright-cache',
    };
  }

  // 4. Offline / intranet fallback: system-installed Chrome / Edge / Chromium / Brave
  const systemCandidates = getSystemBrowserCandidates({
    env,
    platform,
    homeDir,
  });
  for (const candidate of systemCandidates) {
    if (isUsableExecutable(candidate.path)) {
      return {
        executablePath: candidate.path,
        source: 'system-browser',
        browserName: candidate.browserName,
      };
    }
  }

  return { source: 'missing' };
}

function isMissingBrowserBinaryError(message: string): boolean {
  return /executable doesn't exist|no such file or directory|cannot find|ENOENT|failed to launch.*browser|browser.*not found|please run the following command to download new browsers/i.test(
    message
  );
}

const MISSING_CHROMIUM_GUIDANCE =
  'Playwright Chromium binary is missing and no system Chrome/Edge/Chromium was found. Run `npx playwright install chromium`, or in offline/intranet environments set `STURDYUI_CHROMIUM_PATH=/path/to/chrome` (or install Google Chrome / Microsoft Edge).';

async function launchChromiumOrExplain(executablePath?: string): Promise<Browser> {
  try {
    return await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isMissingBrowserBinaryError(message)) {
      throw new Error(
        `${MISSING_CHROMIUM_GUIDANCE}\nOriginal error: ${message}`,
        { cause: error }
      );
    }
    throw error;
  }
}

export async function launchHeadlessChromium(
  options?: ResolveChromiumOptions
): Promise<Browser> {
  const resolution = resolveChromiumExecutable(options);
  if (resolution.envOverrideError) {
    throw new Error(resolution.envOverrideError);
  }
  if (resolution.source === 'playwright-default') {
    try {
      return await launchChromiumOrExplain();
    } catch (error) {
      // Playwright 1.50+/1.66+ defaults headless mode to chromium-headless-shell;
      // if an air-gapped cache only copied full chromium-<rev>, retry with its explicit binary.
      const message = error instanceof Error ? error.message : String(error);
      if (resolution.executablePath && isMissingBrowserBinaryError(message)) {
        return launchChromiumOrExplain(resolution.executablePath);
      }
      throw error;
    }
  }
  if (resolution.executablePath) {
    return launchChromiumOrExplain(resolution.executablePath);
  }
  throw new Error(MISSING_CHROMIUM_GUIDANCE);
}
