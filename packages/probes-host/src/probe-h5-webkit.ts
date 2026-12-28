import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { posix, resolve, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, devices, webkit, type Browser } from 'playwright';
import {
  HostRenderSnapshotSchema,
  type ChaosScenario,
  type HostRenderSnapshot,
} from '@sturdyui/protocol';
import type { TargetRenderProbe } from './types';

export interface H5WebKitProbeOptions {
  outputDir: string;
  deviceName?: keyof typeof devices;
}

const LONG_STRESS_SUFFIX =
  '_WebKit极端超长抗压测试_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export interface ResolveProbeChromiumOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDir?: string;
  playwrightDefaultPath?: string | null;
  exists?: (filePath: string) => boolean;
  isExecutable?: (filePath: string) => boolean;
  readDir?: (dirPath: string) => string[];
}

export interface ProbeChromiumResolution {
  executablePath?: string;
  source: 'env' | 'playwright-default' | 'playwright-cache' | 'system-browser' | 'missing';
  envOverrideError?: string;
}

function defaultIsProbeExecutable(
  p: string,
  platform: NodeJS.Platform
): boolean {
  try {
    if (!existsSync(p) || !statSync(p).isFile()) return false;
    if (platform !== 'win32') {
      accessSync(p, constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

function parseRevisionNumber(entryName: string, prefix: string): number {
  const match = new RegExp(`^${prefix}-(\\d+)$`).exec(entryName);
  return match ? Number.parseInt(match[1]!, 10) : -1;
}

function findCachedBrowserExecutable(
  engine: 'webkit' | 'chromium',
  opts: {
    env?: NodeJS.ProcessEnv;
    platform?: NodeJS.Platform;
    homeDir?: string;
    exists?: (p: string) => boolean;
    isExecutable?: (p: string) => boolean;
    readDir?: (p: string) => string[];
  } = {}
): string | undefined {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const home = opts.homeDir ?? homedir();
  const exists = opts.exists ?? existsSync;
  const isExecutable =
    opts.isExecutable ?? ((p: string) => defaultIsProbeExecutable(p, platform));
  const readDir = opts.readDir ?? ((p: string) => readdirSync(p));
  const pathLib = platform === 'win32' ? win32 : posix;
  const customBrowsersPath = env.PLAYWRIGHT_BROWSERS_PATH?.trim();

  const rawCacheDirs =
    platform === 'win32'
      ? [
          customBrowsersPath,
          env.LOCALAPPDATA ? pathLib.join(env.LOCALAPPDATA, 'ms-playwright') : undefined,
          home ? pathLib.join(home, 'AppData', 'Local', 'ms-playwright') : undefined,
        ]
      : platform === 'darwin'
        ? [
            customBrowsersPath,
            home ? pathLib.join(home, 'Library', 'Caches', 'ms-playwright') : undefined,
            home ? pathLib.join(home, '.cache', 'ms-playwright') : undefined,
          ]
        : [
            customBrowsersPath,
            home ? pathLib.join(home, '.cache', 'ms-playwright') : undefined,
          ];

  const cacheDirs = [
    ...new Set(
      rawCacheDirs
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => d.length > 0 && exists(d))
    ),
  ];

  const prefixRegex = engine === 'webkit' ? /^webkit-\d+$/ : /^chromium-\d+$/;

  for (const cacheDir of cacheDirs) {
    let entries: string[];
    try {
      entries = readDir(cacheDir)
        .filter((name) => prefixRegex.test(name))
        .sort(
          (a, b) =>
            parseRevisionNumber(b, engine) - parseRevisionNumber(a, engine)
        );
    } catch {
      continue;
    }

    for (const entry of entries) {
      const candidates =
        engine === 'webkit'
          ? [
              pathLib.join(cacheDir, entry, 'pw_run.sh'),
              pathLib.join(
                cacheDir,
                entry,
                'Playwright.app',
                'Contents',
                'MacOS',
                'Playwright'
              ),
              pathLib.join(cacheDir, entry, 'minibrowser-wpe', 'MiniBrowser'),
              pathLib.join(cacheDir, entry, 'Playwright.exe'),
            ]
          : platform === 'darwin'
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
        if (exists(candidate) && isExecutable(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

function findSystemChromiumFallback(params: {
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  homeDir: string;
  exists: (p: string) => boolean;
  isExecutable: (p: string) => boolean;
}): string | undefined {
  const { env, platform, homeDir, exists, isExecutable } = params;
  const candidates: string[] = [];
  const push = (p: string) => {
    if (p && !candidates.includes(p)) candidates.push(p);
  };

  if (platform === 'darwin') {
    push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    if (homeDir) {
      push(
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
    push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    if (homeDir) {
      push(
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
    push('/Applications/Chromium.app/Contents/MacOS/Chromium');
    push('/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary');
    push('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
  } else if (platform === 'win32') {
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
      push(win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      push(win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      push(win32.join(root, 'Chromium', 'Application', 'chrome.exe'));
      push(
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
    for (const bin of ['chrome.exe', 'msedge.exe', 'chromium.exe']) {
      for (const dir of pathDirs) {
        push(win32.join(dir, bin));
      }
    }
  } else {
    const pathDirs = (env.PATH ?? '')
      .split(':')
      .map((d) => d.trim())
      .filter(Boolean);
    for (const bin of [
      'google-chrome',
      'google-chrome-stable',
      'chromium',
      'chromium-browser',
      'microsoft-edge',
      'microsoft-edge-stable',
      'brave-browser',
    ]) {
      for (const dir of pathDirs) {
        push(posix.join(dir, bin));
      }
    }
    for (const std of [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/opt/google/chrome/chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
      '/opt/microsoft/msedge/msedge',
      '/usr/bin/brave-browser',
    ]) {
      push(std);
    }
  }
  return candidates.find((p) => exists(p) && isExecutable(p));
}

export function resolveProbeChromiumExecutable(
  options: ResolveProbeChromiumOptions = {}
): ProbeChromiumResolution {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? homedir();
  const exists = options.exists ?? existsSync;
  const isExecutable =
    options.isExecutable ??
    ((p: string) => defaultIsProbeExecutable(p, platform));
  const readDir = options.readDir ?? ((p: string) => readdirSync(p));

  const envCr = env.STURDYUI_CHROMIUM_PATH?.trim();
  if (envCr) {
    if (!exists(envCr) || !isExecutable(envCr)) {
      return {
        source: 'missing',
        envOverrideError: `STURDYUI_CHROMIUM_PATH is set to "${envCr}", which is not a valid executable file.`,
      };
    }
    return { executablePath: envCr, source: 'env' };
  }

  let defaultCr: string | undefined;
  if (options.playwrightDefaultPath !== undefined) {
    defaultCr = options.playwrightDefaultPath ?? undefined;
  } else {
    try {
      defaultCr = chromium.executablePath();
    } catch {
      defaultCr = undefined;
    }
  }
  if (defaultCr && exists(defaultCr) && isExecutable(defaultCr)) {
    return { executablePath: defaultCr, source: 'playwright-default' };
  }

  const cachedCr = findCachedBrowserExecutable('chromium', {
    env,
    platform,
    homeDir,
    exists,
    isExecutable,
    readDir,
  });
  if (cachedCr) {
    return { executablePath: cachedCr, source: 'playwright-cache' };
  }

  const systemCr = findSystemChromiumFallback({
    env,
    platform,
    homeDir,
    exists,
    isExecutable,
  });
  if (systemCr) {
    return { executablePath: systemCr, source: 'system-browser' };
  }

  return { source: 'missing' };
}

async function launchMobileEngine(): Promise<{
  browser: Browser;
  engineLabel: 'webkit' | 'chromium-fallback';
}> {
  let defaultWk: string | undefined;
  try {
    defaultWk = webkit.executablePath();
  } catch {
    defaultWk = undefined;
  }
  if (defaultWk && existsSync(defaultWk)) {
    return {
      browser: await webkit.launch({ headless: true }),
      engineLabel: 'webkit',
    };
  }
  const cachedWk = findCachedBrowserExecutable('webkit');
  if (cachedWk) {
    try {
      return {
        browser: await webkit.launch({ headless: true, executablePath: cachedWk }),
        engineLabel: 'webkit',
      };
    } catch {
      // Fall back to Chromium mobile viewport with explicit diagnostic annotation
    }
  }

  const cr = resolveProbeChromiumExecutable();
  if (cr.envOverrideError) {
    throw new Error(cr.envOverrideError);
  }
  if (cr.source === 'playwright-default') {
    try {
      return {
        browser: await chromium.launch({ headless: true }),
        engineLabel: 'chromium-fallback',
      };
    } catch {
      if (cr.executablePath) {
        return {
          browser: await chromium.launch({
            headless: true,
            executablePath: cr.executablePath,
          }),
          engineLabel: 'chromium-fallback',
        };
      }
    }
  }
  if (cr.executablePath) {
    return {
      browser: await chromium.launch({
        headless: true,
        executablePath: cr.executablePath,
      }),
      engineLabel: 'chromium-fallback',
    };
  }
  throw new Error(
    'Playwright WebKit and Chromium binaries are missing and no system Chrome/Edge/Chromium was found. Run `npx playwright install chromium webkit` or set `STURDYUI_CHROMIUM_PATH=/path/to/chrome`.'
  );
}

function normalizeUrl(routeOrUrl: string): string {
  if (/^(https?|file):\/\//i.test(routeOrUrl)) {
    return routeOrUrl;
  }
  return pathToFileURL(resolve(routeOrUrl)).href;
}

export class H5WebKitProbe implements TargetRenderProbe {
  readonly platform = 'h5-webkit' as const;
  private readonly outputDir: string;
  private readonly deviceName: keyof typeof devices;

  constructor(options: H5WebKitProbeOptions) {
    this.outputDir = resolve(options.outputDir);
    this.deviceName = options.deviceName ?? 'iPhone 15 Pro';
  }

  async mountAndCapture(
    routeOrUrl: string,
    scenario: Extract<ChaosScenario, 'BASELINE' | 'LONG_3X_STRESS'>
  ): Promise<HostRenderSnapshot> {
    mkdirSync(this.outputDir, { recursive: true });
    const deviceDescriptor = devices[this.deviceName] ?? devices['iPhone 15 Pro'];
    const { browser, engineLabel } = await launchMobileEngine();

    try {
      const context = await browser.newContext({
        viewport: deviceDescriptor.viewport,
        deviceScaleFactor: deviceDescriptor.deviceScaleFactor,
        isMobile: deviceDescriptor.isMobile,
        hasTouch: deviceDescriptor.hasTouch,
        userAgent: deviceDescriptor.userAgent,
      });
      const page = await context.newPage();
      await page.goto(normalizeUrl(routeOrUrl), { waitUntil: 'load' });

      if (scenario === 'LONG_3X_STRESS') {
        await page.evaluate((suffix) => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const nodes: Text[] = [];
          let cur = walker.nextNode();
          while (cur) {
            const p = cur.parentElement;
            if (
              p &&
              p.tagName !== 'SCRIPT' &&
              p.tagName !== 'STYLE' &&
              p.tagName !== 'BUTTON' &&
              (cur.nodeValue ?? '').trim().length > 0
            ) {
              nodes.push(cur as Text);
            }
            cur = walker.nextNode();
          }
          for (const tn of nodes) {
            const trimmed = (tn.nodeValue ?? '').trim();
            if (/^[¥$€£￥]\s*[\d,.]+$/.test(trimmed)) {
              tn.nodeValue = `${trimmed[0]} 9,999,999.99`;
            } else {
              tn.nodeValue = `${trimmed} ${trimmed} ${trimmed}${suffix}`;
            }
          }
        }, LONG_STRESS_SUFFIX);
      }

      const screenshotPath = resolve(
        this.outputDir,
        `h5-webkit-${scenario.toLowerCase()}.png`
      );
      await page.screenshot({ path: screenshotPath, fullPage: true });

      const measured = await page.evaluate(() => {
        const els = Array.from(
          document.querySelectorAll(
            '[data-sturdy-id], [data-sturdy-loc], button, section, footer, header, h1, h2, h3'
          )
        );
        const seen = new Set<Element>();
        const nodes: Array<{
          intentNodeId?: string;
          sourceLoc?: string;
          framePt: { x: number; y: number; width: number; height: number };
          isClipped: boolean;
          lineCount?: number;
          fontSizePt?: number;
        }> = [];
        const diagnostics: string[] = [];

        for (const el of els) {
          if (seen.has(el)) continue;
          seen.add(el);
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          const cs = window.getComputedStyle(el);
          const fontSize = parseFloat(cs.fontSize);
          const lineHeight = parseFloat(cs.lineHeight) || (fontSize > 0 ? fontSize * 1.4 : 20);
          const lineCount = Math.max(0, Math.round(r.height / Math.max(1, lineHeight)));

          const lineClamp = cs.getPropertyValue('-webkit-line-clamp').trim();
          const hasIntentionalTruncation =
            cs.textOverflow === 'ellipsis' ||
            (lineClamp !== '' && lineClamp !== 'none' && lineClamp !== '0');
          const isClipped =
            !hasIntentionalTruncation &&
            (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2);

          nodes.push({
            intentNodeId: el.getAttribute('data-sturdy-id') ?? undefined,
            sourceLoc: el.getAttribute('data-sturdy-loc') ?? undefined,
            framePt: {
              x: Math.round(r.left * 100) / 100,
              y: Math.round(r.top * 100) / 100,
              width: Math.max(0, Math.round(r.width * 100) / 100),
              height: Math.max(0, Math.round(r.height * 100) / 100),
            },
            isClipped,
            lineCount,
            ...(fontSize > 0 ? { fontSizePt: Math.round(fontSize * 100) / 100 } : {}),
          });
        }

        if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) {
          diagnostics.push(
            `Horizontal overflow detected: scrollWidth=${document.documentElement.scrollWidth}px > clientWidth=${document.documentElement.clientWidth}px`
          );
        }

        return { nodes, diagnostics };
      });

      const diagnostics = [
        `engine=${engineLabel}`,
        `device=${String(this.deviceName)}`,
        ...measured.diagnostics,
      ];

      return HostRenderSnapshotSchema.parse({
        platform: 'h5-webkit',
        scenario,
        viewportPt: {
          width: deviceDescriptor.viewport.width,
          height: deviceDescriptor.viewport.height,
          dpr: deviceDescriptor.deviceScaleFactor,
        },
        // Standard iPhone 15 Pro portrait safe-area insets [top, right, bottom, left]
        safeAreaInsetsPt: [59, 0, 34, 0],
        screenshotPath,
        nodes: measured.nodes,
        platformDiagnostics: diagnostics,
      });
    } finally {
      await browser.close();
    }
  }
}
