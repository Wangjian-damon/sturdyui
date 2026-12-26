import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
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

function findCachedBrowserExecutable(engine: 'webkit' | 'chromium'): string | undefined {
  const cacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
  ].filter((d): d is string => typeof d === 'string' && d.length > 0 && existsSync(d));

  const prefixRegex = engine === 'webkit' ? /^webkit-\d+$/ : /^chromium-\d+$/;

  for (const cacheDir of cacheDirs) {
    const entries = readdirSync(cacheDir)
      .filter((name) => prefixRegex.test(name))
      .sort()
      .reverse();

    for (const entry of entries) {
      const candidates =
        engine === 'webkit'
          ? [join(cacheDir, entry, 'pw_run.sh')]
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

async function launchMobileEngine(): Promise<{
  browser: Browser;
  engineLabel: 'webkit' | 'chromium-fallback';
}> {
  const defaultWk = webkit.executablePath();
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

  const defaultCr = chromium.executablePath();
  if (defaultCr && existsSync(defaultCr)) {
    return {
      browser: await chromium.launch({ headless: true }),
      engineLabel: 'chromium-fallback',
    };
  }
  const cachedCr = findCachedBrowserExecutable('chromium');
  if (cachedCr) {
    return {
      browser: await chromium.launch({ headless: true, executablePath: cachedCr }),
      engineLabel: 'chromium-fallback',
    };
  }
  return {
    browser: await chromium.launch({ headless: true }),
    engineLabel: 'chromium-fallback',
  };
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
