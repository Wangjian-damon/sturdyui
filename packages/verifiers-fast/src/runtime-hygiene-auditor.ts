import type { ConsoleMessage, Page, Request, Response } from 'playwright';
import {
  InvariantViolationSchema,
  RuntimeHygieneSummarySchema,
  type ChaosScenario,
  type InvariantViolation,
  type RuntimeHygieneSummary,
} from '@sturdyui/protocol';

export interface RuntimeHygieneMonitorOptions {
  /** Maximum acceptable Cumulative Layout Shift score (default: 0.05) */
  maxClsScore?: number;
  /** Ignore automatic browser 404 requests for /favicon.ico (default: true) */
  ignoreFavicon404?: boolean;
}

export interface RuntimeHygieneCollectResult {
  summary: RuntimeHygieneSummary;
  violations: InvariantViolation[];
}

export interface RuntimeHygieneMonitor {
  /** Resolves once the CLS init script has been registered on the Playwright Page. Await before page.goto(). */
  readonly ready: Promise<void>;
  collect(scenario?: ChaosScenario): Promise<RuntimeHygieneCollectResult>;
  dispose(): void;
}

interface CapturedConsoleError {
  text: string;
  url?: string;
  lineNumber?: number;
}

interface CapturedFailedRequest {
  url: string;
  reason: string;
  resourceType: string;
}

interface BrokenImageEntry {
  src: string;
  selector: string;
  intentNodeId?: string;
  sourceLoc?: string;
}

interface ClippedImageEntry {
  src: string;
  selector: string;
  parentSelector: string;
  intentNodeId?: string;
  sourceLoc?: string;
  maxOverflowPx: number;
  clippedRatio: number;
  imgWidth: number;
  imgHeight: number;
  parentWidth: number;
  parentHeight: number;
}

const CLS_OBSERVER_INIT_SCRIPT = `(() => {
  if (typeof window === 'undefined' || window.__sturdyClsObserverInstalled) return;
  window.__sturdyClsObserverInstalled = true;
  window.__sturdyClsScore = 0;
  if (typeof PerformanceObserver === 'undefined') return;
  try {
    const observer = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries()) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          window.__sturdyClsScore += entry.value;
        }
      }
    });
    observer.observe({ type: 'layout-shift', buffered: true });
    window.__sturdyClsObserver = observer;
  } catch {
    // Browser context does not support layout-shift PerformanceObserver
  }
})();`;

function isFaviconUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.pathname === '/favicon.ico';
  } catch {
    return rawUrl.endsWith('/favicon.ico');
  }
}

/**
 * Gate L1 Runtime Hygiene Monitor.
 * Attaches listeners to a Playwright Page to capture console.error, uncaught pageerror,
 * HTTP >= 400 / failed network requests, broken <img> assets, and Cumulative Layout Shift (CLS).
 */
export function attachRuntimeHygieneMonitor(
  page: Page,
  options: RuntimeHygieneMonitorOptions = {}
): RuntimeHygieneMonitor {
  const maxClsScore = options.maxClsScore ?? 0.05;
  const ignoreFavicon404 = options.ignoreFavicon404 ?? true;

  const consoleErrors: CapturedConsoleError[] = [];
  const pageErrors: string[] = [];
  const failedRequests: CapturedFailedRequest[] = [];
  const failedRequestKeys = new Set<string>();
  let disposed = false;

  // Register CLS observer for all future navigations on this page.
  const initScriptReady: Promise<void> = page
    .addInitScript(CLS_OBSERVER_INIT_SCRIPT)
    .then(
      () => undefined,
      () => undefined
    );

  const onConsole = (msg: ConsoleMessage): void => {
    if (msg.type() !== 'error') return;
    const loc = msg.location();
    consoleErrors.push({
      text: msg.text(),
      url: loc.url || undefined,
      lineNumber: typeof loc.lineNumber === 'number' ? loc.lineNumber : undefined,
    });
  };

  const onPageError = (err: Error): void => {
    pageErrors.push(err.message || String(err));
  };

  const onResponse = (response: Response): void => {
    const status = response.status();
    if (status < 400) return;
    const url = response.url();
    if (ignoreFavicon404 && status === 404 && isFaviconUrl(url)) return;

    const key = `http:${status}:${url}`;
    if (failedRequestKeys.has(key)) return;
    failedRequestKeys.add(key);

    failedRequests.push({
      url,
      reason: `HTTP ${status}`,
      resourceType: response.request().resourceType(),
    });
  };

  const onRequestFailed = (request: Request): void => {
    const failureText = request.failure()?.errorText ?? 'request failed';
    // Ignore benign navigation/cancellation aborts
    if (failureText === 'net::ERR_ABORTED') return;
    const url = request.url();
    if (ignoreFavicon404 && isFaviconUrl(url)) return;

    const key = `net:${url}:${failureText}`;
    if (failedRequestKeys.has(key)) return;
    failedRequestKeys.add(key);

    failedRequests.push({
      url,
      reason: failureText,
      resourceType: request.resourceType(),
    });
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  page.on('requestfailed', onRequestFailed);

  const collect = async (
    scenario: ChaosScenario = 'BASELINE'
  ): Promise<RuntimeHygieneCollectResult> => {
    await initScriptReady;

    const domAudit = await page.evaluate(async () => {
      interface WindowWithCls extends Window {
        __sturdyClsObserverInstalled?: boolean;
        __sturdyClsScore?: number;
        __sturdyClsObserver?: PerformanceObserver;
      }
      interface LayoutShiftEntry extends PerformanceEntry {
        value: number;
        hadRecentInput: boolean;
      }

      const win = window as unknown as WindowWithCls;

      // Fallback: if monitor was attached after navigation (e.g. page.setContent),
      // install a buffered PerformanceObserver now and flush one animation frame.
      if (!win.__sturdyClsObserverInstalled && typeof PerformanceObserver !== 'undefined') {
        win.__sturdyClsObserverInstalled = true;
        win.__sturdyClsScore = 0;
        try {
          const observer = new PerformanceObserver((entryList) => {
            for (const entry of entryList.getEntries()) {
              const ls = entry as LayoutShiftEntry;
              if (!ls.hadRecentInput && typeof ls.value === 'number') {
                win.__sturdyClsScore = (win.__sturdyClsScore ?? 0) + ls.value;
              }
            }
          });
          observer.observe({ type: 'layout-shift', buffered: true });
          win.__sturdyClsObserver = observer;
        } catch {
          // Ignore unsupported observer
        }
      }

      // Flush pending observer entries via one microtask + animation frame
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
      });

      if (win.__sturdyClsObserver) {
        for (const entry of win.__sturdyClsObserver.takeRecords()) {
          const ls = entry as LayoutShiftEntry;
          if (!ls.hadRecentInput && typeof ls.value === 'number') {
            win.__sturdyClsScore = (win.__sturdyClsScore ?? 0) + ls.value;
          }
        }
      }

      const getSelector = (el: Element): string => {
        const sturdyId = el.getAttribute('data-sturdy-id');
        if (sturdyId) return `[data-sturdy-id="${sturdyId}"]`;
        if (el.id) return `#${el.id}`;
        const cls =
          typeof el.className === 'string'
            ? el.className
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .join('.')
            : '';
        return cls
          ? `${el.tagName.toLowerCase()}.${cls}`
          : el.tagName.toLowerCase();
      };

      const brokenImages: BrokenImageEntry[] = [];
      const clippedImages: ClippedImageEntry[] = [];
      for (const img of Array.from(document.images)) {
        const closestId = img.getAttribute('data-sturdy-id')
          ? img
          : img.closest('[data-sturdy-id]');
        const closestLoc = img.getAttribute('data-sturdy-loc')
          ? img
          : img.closest('[data-sturdy-loc]');
        if (!img.complete || img.naturalWidth === 0) {
          brokenImages.push({
            src: img.getAttribute('src') || img.currentSrc || '(empty src)',
            selector: getSelector(img),
            intentNodeId: closestId?.getAttribute('data-sturdy-id') ?? undefined,
            sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
          });
          continue;
        }

        // Detect unintentional small-icon / contain-image clipping inside an overflow:hidden/clip parent
        // (e.g. Taro H5 <image mode="aspectFit"> inside text-align:center <button> shifting 50% right).
        const isElementVisibleTree = (node: Element): boolean => {
          let cur: Element | null = node;
          while (cur && cur !== document.documentElement) {
            if (cur.getAttribute('aria-hidden') === 'true') return false;
            const c = window.getComputedStyle(cur);
            if (
              c.display === 'none' ||
              c.visibility === 'hidden' ||
              Number.parseFloat(c.opacity || '1') <= 0
            ) {
              return false;
            }
            cur = cur.parentElement;
          }
          return true;
        };
        if (!isElementVisibleTree(img)) continue;
        const imgCs = window.getComputedStyle(img);
        const parent = img.parentElement;
        if (!parent || parent === document.body || parent === document.documentElement) {
          continue;
        }
        const parentCs = window.getComputedStyle(parent);
        const clipsX = parentCs.overflowX === 'hidden' || parentCs.overflowX === 'clip';
        const clipsY = parentCs.overflowY === 'hidden' || parentCs.overflowY === 'clip';
        if (!clipsX && !clipsY) continue;

        const imgCls = typeof img.className === 'string' ? img.className.toLowerCase() : '';
        const isTaroDirectionalCrop =
          /\btaro-img__mode-(?:aspectfill|top|bottom|center|left|right|topleft|topright|bottomleft|bottomright)\b/.test(
            imgCls
          );
        const isIntentionalCrop =
          imgCs.objectFit === 'cover' ||
          imgCs.objectFit === 'none' ||
          isTaroDirectionalCrop;
        if (isIntentionalCrop) continue;

        const isContainOrTaroImage =
          (parent.tagName === 'TARO-IMAGE-CORE' && !isTaroDirectionalCrop) ||
          imgCs.objectFit === 'contain' ||
          imgCls.includes('aspectfit');
        if (!isContainOrTaroImage) continue;

        const ir = img.getBoundingClientRect();
        const pr = parent.getBoundingClientRect();
        if (ir.width < 4 || ir.height < 4 || pr.width < 4 || pr.height < 4) continue;

        const overLeft = clipsX ? Math.max(0, pr.left - ir.left) : 0;
        const overRight = clipsX ? Math.max(0, ir.right - pr.right) : 0;
        const overTop = clipsY ? Math.max(0, pr.top - ir.top) : 0;
        const overBottom = clipsY ? Math.max(0, ir.bottom - pr.bottom) : 0;
        const maxOverflowX = Math.max(overLeft, overRight);
        const maxOverflowY = Math.max(overTop, overBottom);
        const maxOverflowPx = Math.max(maxOverflowX, maxOverflowY);

        if (maxOverflowPx > 1.5) {
          // Compute clipped ratio along each image's own axis (prevents 2.5px X overflow on a 200x16 banner from escalating)
          const clippedRatio = Math.max(
            maxOverflowX / Math.max(1, ir.width),
            maxOverflowY / Math.max(1, ir.height)
          );
          clippedImages.push({
            src: img.getAttribute('src') || img.currentSrc || '(inline image)',
            selector: getSelector(img),
            parentSelector: getSelector(parent),
            intentNodeId: closestId?.getAttribute('data-sturdy-id') ?? undefined,
            sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
            maxOverflowPx: Math.round(maxOverflowPx * 10) / 10,
            clippedRatio: Math.round(clippedRatio * 1000) / 1000,
            imgWidth: Math.round(ir.width * 10) / 10,
            imgHeight: Math.round(ir.height * 10) / 10,
            parentWidth: Math.round(pr.width * 10) / 10,
            parentHeight: Math.round(pr.height * 10) / 10,
          });
        }
      }

      const rawCls =
        typeof win.__sturdyClsScore === 'number' && Number.isFinite(win.__sturdyClsScore)
          ? Math.max(0, win.__sturdyClsScore)
          : 0;

      return {
        brokenImages,
        clippedImages,
        clsScore: Math.round(rawCls * 10000) / 10000,
      };
    });

    const violations: InvariantViolation[] = [];
    const details: string[] = [];

    for (const err of consoleErrors) {
      const locSuffix = err.url
        ? ` (${err.url}${err.lineNumber !== undefined ? `:${err.lineNumber}` : ''})`
        : '';
      details.push(`console.error: ${err.text}${locSuffix}`);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'RUNTIME_CONSOLE_OR_PAGE_ERROR',
          severity: 'blocker',
          scenario,
          measuredValue: `console.error: ${err.text}${locSuffix}`,
          expectedConstraint: 'zero runtime console.error events',
          suggestedFixHint:
            'Inspect and resolve the runtime console error before sign-off.',
        })
      );
    }

    for (const msg of pageErrors) {
      details.push(`pageerror: ${msg}`);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'RUNTIME_CONSOLE_OR_PAGE_ERROR',
          severity: 'blocker',
          scenario,
          measuredValue: `uncaught pageerror: ${msg}`,
          expectedConstraint: 'zero uncaught pageerror exceptions',
          suggestedFixHint:
            'Fix the uncaught runtime exception thrown during page load/interaction.',
        })
      );
    }

    for (const img of domAudit.brokenImages) {
      details.push(`broken image: ${img.src} (${img.selector})`);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'BROKEN_MEDIA_OR_NETWORK_ASSET',
          severity: 'blocker',
          scenario,
          intentNodeId: img.intentNodeId,
          sourceLoc: img.sourceLoc,
          selector: img.selector,
          measuredValue: `broken <img> src="${img.src}" (complete=false or naturalWidth=0)`,
          expectedConstraint:
            'every <img> must finish loading with naturalWidth > 0',
          suggestedFixHint: `Verify image asset path "${img.src}" exists and is bundled/served properly.`,
        })
      );
    }

    let clippedImageBlockerCount = 0;
    for (const clip of domAudit.clippedImages) {
      const isBlocker = clip.maxOverflowPx > 2 && clip.clippedRatio >= 0.12;
      if (isBlocker) clippedImageBlockerCount += 1;
      const pct = Math.round(clip.clippedRatio * 100);
      details.push(
        `clipped image (${clip.selector} inside ${clip.parentSelector}): overflow=${clip.maxOverflowPx}px (~${pct}%)`
      );
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'IMAGE_CONTAINER_CLIP',
          severity: isBlocker ? 'blocker' : 'warning',
          scenario,
          intentNodeId: clip.intentNodeId,
          sourceLoc: clip.sourceLoc,
          selector: clip.selector,
          measuredValue: `${clip.selector} (${clip.imgWidth}x${clip.imgHeight}px) overflows clipping parent ${clip.parentSelector} (${clip.parentWidth}x${clip.parentHeight}px) by ${clip.maxOverflowPx}px (~${pct}%)`,
          expectedConstraint:
            'contain/aspectFit <img> must stay wholly inside its overflow:hidden/clip parent (<= 1.5px tolerance)',
          suggestedFixHint:
            'Reset text-align:left on the image wrapper and use `position: static; width: 100%; height: 100%; object-fit: contain` (or remove conflicting absolute left/top offset inside centered <button> containers).',
        })
      );
    }

    for (const req of failedRequests) {
      details.push(`failed request [${req.resourceType}]: ${req.reason} ${req.url}`);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'BROKEN_MEDIA_OR_NETWORK_ASSET',
          severity: 'blocker',
          scenario,
          measuredValue: `${req.reason} loading ${req.resourceType} ${req.url}`,
          expectedConstraint: 'all network asset requests must return HTTP < 400',
          suggestedFixHint: `Fix missing or failing ${req.resourceType} asset at ${req.url}.`,
        })
      );
    }

    if (domAudit.clsScore > maxClsScore) {
      const clsMessage = `CLS=${domAudit.clsScore.toFixed(4)} exceeds threshold ${maxClsScore}`;
      details.push(clsMessage);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'RUNTIME_CLS_EXCEEDED',
          severity: 'blocker',
          scenario,
          measuredValue: clsMessage,
          expectedConstraint: `Cumulative Layout Shift (CLS) <= ${maxClsScore}`,
          suggestedFixHint:
            'Reserve explicit width/height or aspect-ratio on async banners, cards, and media to eliminate unexpected post-paint layout shifts.',
        })
      );
    }

    const passed =
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      domAudit.brokenImages.length === 0 &&
      clippedImageBlockerCount === 0 &&
      failedRequests.length === 0 &&
      domAudit.clsScore <= maxClsScore;

    const summary = RuntimeHygieneSummarySchema.parse({
      consoleErrorCount: consoleErrors.length,
      pageErrorCount: pageErrors.length,
      brokenImageCount: domAudit.brokenImages.length,
      clippedImageCount: domAudit.clippedImages.length,
      failedRequestCount: failedRequests.length,
      clsScore: domAudit.clsScore,
      passed,
      details,
    });

    return { summary, violations };
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    page.off('response', onResponse);
    page.off('requestfailed', onRequestFailed);
  };

  return { ready: initScriptReady, collect, dispose };
}
