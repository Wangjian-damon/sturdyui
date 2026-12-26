import type { Page } from 'playwright';
import {
  InvariantViolationSchema,
  MotionCraftAuditSummarySchema,
  type ChaosScenario,
  type InvariantViolation,
  type MotionContract,
  type MotionCraftAuditSummary,
} from '@sturdyui/protocol';

export interface MotionInteractionProbe {
  /** Human-readable probe label for diagnostics (e.g. 'time-filter-dropdown') */
  name: string;
  /** CSS selector of the button/control clicked to open the overlay or disclosure */
  triggerSelector: string;
  /** CSS selector of the overlay/panel expected to animate smoothly via compositor transitions */
  targetSelector: string;
  /** Optional background anchor selector verified not to shift vertically (> 2px) on open */
  backgroundAnchorSelector?: string;
  /** Optional selector clicked to dismiss the overlay and verify crisp exit transition */
  dismissSelector?: string;
  /** Delay after click before sampling computed transition state (default: 40ms) */
  sampleDelayMs?: number;
}

export interface MotionRuntimeAuditOptions {
  motionContract?: MotionContract;
  maxTransitionDurationMs?: number;
  viewportWidthPt?: number;
}

export interface MotionRuntimeAuditResult {
  summary: MotionCraftAuditSummary;
  violations: InvariantViolation[];
}

interface RuntimeMotionFinding {
  code: string;
  severity: 'blocker' | 'warning';
  selector: string;
  intentNodeId?: string;
  sourceLoc?: string;
  measuredValue: string;
  expectedConstraint: string;
  suggestedFixHint: string;
}

/**
 * Runtime Playwright Chromium auditor for MOTION.md physical & ergonomic invariants:
 * - Detects computed `transition-property: all` or layout-property transitions on visible elements
 * - Detects routine `transition-duration` exceeding the contract ceiling (default 450ms)
 * - Detects mobile (< 480pt) text/number `<input>` / `<textarea>` with `font-size < 16px` (iOS Safari zoom trap)
 * - Emulates `prefers-reduced-motion: reduce` and verifies active transitions/animations actually collapse
 */
export async function auditMotionCraftRuntime(
  page: Page,
  scenario: ChaosScenario = 'BASELINE',
  options: MotionRuntimeAuditOptions = {}
): Promise<MotionRuntimeAuditResult> {
  const maxDurationMs =
    options.maxTransitionDurationMs ?? options.motionContract?.tempoMs.max ?? 450;
  const viewportWidthPt = options.viewportWidthPt ?? 375;

  const normalFindings = await page.evaluate(
    ({ maxDurMs, isMobileViewport }) => {
      const findings: RuntimeMotionFinding[] = [];
      const layoutProps = new Set([
        'width',
        'height',
        'top',
        'left',
        'right',
        'bottom',
        'margin',
        'margin-top',
        'margin-right',
        'margin-bottom',
        'margin-left',
        'padding',
        'padding-top',
        'padding-right',
        'padding-bottom',
        'padding-left',
      ]);

      const parseDurationListMs = (raw: string): number[] =>
        raw
          .split(',')
          .map((part) => {
            const t = part.trim().toLowerCase();
            if (t.endsWith('ms')) return Number.parseFloat(t.slice(0, -2));
            if (t.endsWith('s')) return Number.parseFloat(t.slice(0, -1)) * 1000;
            return 0;
          })
          .filter((n) => Number.isFinite(n) && n > 0);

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

      const elements = Array.from(document.querySelectorAll('body *'));
      let hasAnyMotionElement = false;

      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;

        const selector = getSelector(el);
        const intentNodeId = el.getAttribute('data-sturdy-id') ?? undefined;
        const sourceLoc = el.getAttribute('data-sturdy-loc') ?? undefined;

        const durations = parseDurationListMs(cs.transitionDuration || '0s');
        const maxDur = durations.length > 0 ? Math.max(...durations) : 0;
        const props = (cs.transitionProperty || 'none')
          .split(',')
          .map((p) => p.trim().toLowerCase())
          .filter((p) => p && p !== 'none');

        if (maxDur > 0 && props.length > 0) {
          hasAnyMotionElement = true;
          if (props.includes('all')) {
            findings.push({
              code: 'runtime-transition-all',
              severity: 'warning',
              selector,
              intentNodeId,
              sourceLoc,
              measuredValue: `[runtime-transition-all] transition-property=all (${Math.round(maxDur)}ms) on ${selector}`,
              expectedConstraint:
                'Transition explicit compositor properties (transform, opacity) instead of all',
              suggestedFixHint:
                'Replace `transition: all` with explicit compositor properties.',
            });
          }
          const badLayoutProp = props.find((p) => layoutProps.has(p));
          if (badLayoutProp) {
            findings.push({
              code: 'runtime-layout-transition',
              severity: 'blocker',
              selector,
              intentNodeId,
              sourceLoc,
              measuredValue: `[runtime-layout-transition] transition-property="${badLayoutProp}" (${Math.round(maxDur)}ms) on ${selector}`,
              expectedConstraint:
                'Never animate layout properties (width/height/top/left/margin/padding) on UI elements',
              suggestedFixHint:
                'Switch layout transition to transform or CSS `grid-template-rows: 0fr -> 1fr`.',
            });
          }
          if (maxDur > maxDurMs) {
            findings.push({
              code: 'runtime-max-ui-duration',
              severity: 'warning',
              selector,
              intentNodeId,
              sourceLoc,
              measuredValue: `[runtime-max-ui-duration] transition-duration=${Math.round(maxDur)}ms on ${selector}`,
              expectedConstraint: `Routine UI transitions must stay <= ${maxDurMs}ms`,
              suggestedFixHint: `Tighten transition duration on ${selector} to <= ${maxDurMs}ms.`,
            });
          }
        }

        const animDur = parseDurationListMs(cs.animationDuration || '0s');
        if (
          cs.animationName &&
          cs.animationName !== 'none' &&
          animDur.some((d) => d > 0)
        ) {
          hasAnyMotionElement = true;
        }

        // Mobile Web iOS Safari input auto-zoom prevention (>= 16px)
        if (
          isMobileViewport &&
          el.matches(
            'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]):not([type="file"]):not([type="color"]):not([type="reset"]):not([type="image"]), textarea, select'
          )
        ) {
          const fsPx = Number.parseFloat(cs.fontSize || '16');
          if (Number.isFinite(fsPx) && fsPx < 16) {
            findings.push({
              code: 'mobile-input-font-under-16px',
              severity: 'warning',
              selector,
              intentNodeId,
              sourceLoc,
              measuredValue: `[mobile-input-font-under-16px] input font-size=${fsPx}px on ${selector}`,
              expectedConstraint:
                'Mobile inputs should use font-size >= 16px to prevent automatic iOS Safari viewport zoom',
              suggestedFixHint: `Increase font-size on ${selector} to at least 16px on mobile Web/H5.`,
            });
          }
        }
      }

      return { findings, hasAnyMotionElement };
    },
    { maxDurMs: maxDurationMs, isMobileViewport: viewportWidthPt <= 480 }
  );

  // Verify prefers-reduced-motion: reduce actually collapses transitions/animations at runtime
  const reducedMotionFindings: RuntimeMotionFinding[] = [];
  if (normalFindings.hasAnyMotionElement) {
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const unreduced = await page.evaluate(() => {
        const parseDurationListMs = (raw: string): number[] =>
          raw
            .split(',')
            .map((part) => {
              const t = part.trim().toLowerCase();
              if (t.endsWith('ms')) return Number.parseFloat(t.slice(0, -2));
              if (t.endsWith('s')) return Number.parseFloat(t.slice(0, -1)) * 1000;
              return 0;
            })
            .filter((n) => Number.isFinite(n) && n > 0);

        const getSelector = (el: Element): string => {
          const sturdyId = el.getAttribute('data-sturdy-id');
          if (sturdyId) return `[data-sturdy-id="${sturdyId}"]`;
          if (el.id) return `#${el.id}`;
          return el.tagName.toLowerCase();
        };

        const issues: RuntimeMotionFinding[] = [];
        for (const el of Array.from(document.querySelectorAll('body *'))) {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;

          const tDurs = parseDurationListMs(cs.transitionDuration || '0s');
          const aDurs = parseDurationListMs(cs.animationDuration || '0s');
          const tProps = (cs.transitionProperty || 'none')
            .split(',')
            .map((p) => p.trim().toLowerCase())
            .filter((p) => p && p !== 'none');
          const aNames = (cs.animationName || 'none')
            .split(',')
            .map((p) => p.trim().toLowerCase())
            .filter((p) => p && p !== 'none');
          const isAnimationFrozen = (cs.animationPlayState || 'running')
            .split(',')
            .every((s) => s.trim().toLowerCase() === 'paused');
          const activeTransition =
            tProps.length > 0 && tDurs.some((d) => d > 50);
          const activeAnimation =
            aNames.length > 0 && !isAnimationFrozen && aDurs.some((d) => d > 50);

          if (activeTransition || activeAnimation) {
            const sel = getSelector(el);
            const maxMs = Math.max(
              ...(activeTransition ? tDurs : [0]),
              ...(activeAnimation ? aDurs : [0])
            );
            issues.push({
              code: 'runtime-unreduced-motion',
              severity: 'blocker',
              selector: sel,
              intentNodeId: el.getAttribute('data-sturdy-id') ?? undefined,
              sourceLoc: el.getAttribute('data-sturdy-loc') ?? undefined,
              measuredValue: `[runtime-unreduced-motion] Element ${sel} retains ${Math.round(maxMs)}ms motion under prefers-reduced-motion: reduce`,
              expectedConstraint:
                'All transitions and animations must collapse to <= 50ms (0.01ms recommended) under prefers-reduced-motion: reduce',
              suggestedFixHint:
                'Add `@media (prefers-reduced-motion: reduce)` rule collapsing transition-duration & animation-duration to 0.01ms.',
            });
            // Cap per-page duplicate reduced-motion blockers to top 5 elements for concise reporting
            if (issues.length >= 5) break;
          }
        }
        return issues;
      });
      reducedMotionFindings.push(...unreduced);
    } finally {
      await page.emulateMedia({ reducedMotion: null });
    }
  }

  const allFindings = [...normalFindings.findings, ...reducedMotionFindings];
  const violations: InvariantViolation[] = allFindings.map((f) =>
    InvariantViolationSchema.parse({
      ruleId: 'MOTION_CRAFT_VIOLATION',
      severity: f.severity,
      scenario,
      intentNodeId: f.intentNodeId,
      sourceLoc: f.sourceLoc,
      selector: f.selector,
      measuredValue: f.measuredValue,
      expectedConstraint: f.expectedConstraint,
      suggestedFixHint: f.suggestedFixHint,
    })
  );

  const blockerCount = violations.filter((v) => v.severity === 'blocker').length;
  const warningCount = violations.length - blockerCount;
  const craftScore = Math.max(0, 100 - blockerCount * 20 - warningCount * 5);
  const rulesTriggered = [...new Set(allFindings.map((f) => f.code))].sort();

  const summary = MotionCraftAuditSummarySchema.parse({
    filesScanned: 1,
    craftScore,
    issueCount: violations.length,
    blockerCount,
    warningCount,
    passed: blockerCount === 0,
    rulesTriggered,
  });

  return { summary, violations };
}

/**
 * Lightweight interactive motion probe runner for Playwright Chromium.
 * Clicks configured triggers (e.g. filter dropdowns, bottom sheets, modals) and verifies:
 * 1) Target panel opens visibly with a non-zero compositor-only transition (catches 0ms v-if hard cuts)
 * 2) Background anchor does not jump vertically (> 2px) when the overlay opens
 * 3) Optional dismiss transition duration is crisp (<= enter duration when animated)
 */
export async function runMotionInteractionProbes(
  page: Page,
  probes: readonly MotionInteractionProbe[],
  scenario: ChaosScenario = 'BASELINE',
  options: MotionRuntimeAuditOptions = {}
): Promise<MotionRuntimeAuditResult> {
  const maxDurationMs =
    options.maxTransitionDurationMs ?? options.motionContract?.tempoMs.max ?? 450;
  const findings: RuntimeMotionFinding[] = [];

  const inspectElementMotion = async (selector: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const durations = (cs.transitionDuration || '0s')
        .split(',')
        .map((part) => {
          const t = part.trim().toLowerCase();
          if (t.endsWith('ms')) return Number.parseFloat(t.slice(0, -2));
          if (t.endsWith('s')) return Number.parseFloat(t.slice(0, -1)) * 1000;
          return 0;
        })
        .filter((n) => Number.isFinite(n) && n > 0);
      const props = (cs.transitionProperty || 'none')
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter((p) => p && p !== 'none');
      const animDurs = (cs.animationDuration || '0s')
        .split(',')
        .map((part) => {
          const t = part.trim().toLowerCase();
          if (t.endsWith('ms')) return Number.parseFloat(t.slice(0, -2));
          if (t.endsWith('s')) return Number.parseFloat(t.slice(0, -1)) * 1000;
          return 0;
        })
        .filter((n) => Number.isFinite(n) && n > 0);
      const hasAnimation =
        Boolean(cs.animationName && cs.animationName !== 'none') && animDurs.length > 0;
      const activeTransitionDur =
        props.length > 0 && durations.length > 0 ? Math.max(...durations) : 0;
      const maxDurMs = Math.max(
        activeTransitionDur,
        hasAnimation ? Math.max(...animDurs) : 0
      );
      return {
        visible:
          cs.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          Number.parseFloat(cs.opacity || '1') > 0 &&
          rect.width > 0 &&
          rect.height > 0,
        maxDurMs,
        props,
        hasAnimation,
      };
    }, selector);

  const layoutProps = new Set([
    'width',
    'height',
    'top',
    'left',
    'right',
    'bottom',
    'margin',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
  ]);

  for (const probe of probes) {
    const sampleDelayMs = probe.sampleDelayMs ?? 40;
    const beforeAnchorDocTop = probe.backgroundAnchorSelector
      ? await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          return el ? el.getBoundingClientRect().top + window.scrollY : null;
        }, probe.backgroundAnchorSelector)
      : null;

    const triggerExists = (await page.locator(probe.triggerSelector).count()) > 0;
    if (!triggerExists) {
      findings.push({
        code: 'runtime-probe-trigger-missing',
        severity: 'warning',
        selector: probe.triggerSelector,
        measuredValue: `[runtime-probe-trigger-missing] Probe "${probe.name}" trigger "${probe.triggerSelector}" not found`,
        expectedConstraint: 'Interactive probe trigger element must exist on the page',
        suggestedFixHint: `Verify triggerSelector "${probe.triggerSelector}" matches the rendered control.`,
      });
      continue;
    }

    try {
      await page.locator(probe.triggerSelector).first().click({ timeout: 3000 });
    } catch (err) {
      findings.push({
        code: 'runtime-probe-action-failed',
        severity: 'blocker',
        selector: probe.triggerSelector,
        measuredValue: `[runtime-probe-action-failed] Probe "${probe.name}" failed clicking trigger "${probe.triggerSelector}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`,
        expectedConstraint: 'Interactive trigger must be visible, enabled, and unobstructed for click',
        suggestedFixHint: `Ensure "${probe.triggerSelector}" is clickable (not covered by an active scrim or disabled).`,
      });
      continue;
    }
    await page.waitForTimeout(sampleDelayMs);

    // Wait up to 2 animation frames / 140ms so framework event bridges (e.g. Taro @tap)
    // and CSS opacity: 0 -> 1 transitions advance past frame 0 before judging visibility.
    let targetState = await inspectElementMotion(probe.targetSelector);
    if (!targetState || !targetState.visible) {
      const deadline = Date.now() + 140;
      while (Date.now() < deadline) {
        await page.waitForTimeout(25);
        targetState = await inspectElementMotion(probe.targetSelector);
        if (targetState?.visible) break;
      }
    }
    if (!targetState || !targetState.visible) {
      findings.push({
        code: 'runtime-probe-target-not-opened',
        severity: 'blocker',
        selector: probe.targetSelector,
        measuredValue: `[runtime-probe-target-not-opened] Probe "${probe.name}" target "${probe.targetSelector}" did not become visible after clicking "${probe.triggerSelector}"`,
        expectedConstraint: 'Clicking the trigger must open the target overlay visibly',
        suggestedFixHint: `Check click handler on "${probe.triggerSelector}" and visibility/display/opacity rules on "${probe.targetSelector}".`,
      });
      continue;
    }

    if (targetState.maxDurMs <= 0) {
      findings.push({
        code: 'runtime-hard-cut-interaction',
        severity: 'warning',
        selector: probe.targetSelector,
        measuredValue: `[runtime-hard-cut-interaction] Probe "${probe.name}" opened "${probe.targetSelector}" with 0ms hard cut (no active CSS transition or animation)`,
        expectedConstraint:
          'Interactive overlays/drawers should animate smoothly via compositor-only transform/opacity (120-320ms)',
        suggestedFixHint:
          'Keep overlay mounted with a `--open` modifier transitioning `transform` + `opacity` (180-260ms enter / 130ms exit) instead of hard-toggling display/v-if.',
      });
    } else if (targetState.maxDurMs > maxDurationMs) {
      findings.push({
        code: 'runtime-max-ui-duration',
        severity: 'warning',
        selector: probe.targetSelector,
        measuredValue: `[runtime-max-ui-duration] Probe "${probe.name}" enter duration=${Math.round(targetState.maxDurMs)}ms on ${probe.targetSelector}`,
        expectedConstraint: `Interactive overlay entrance must stay <= ${maxDurationMs}ms`,
        suggestedFixHint: `Tighten entrance duration on ${probe.targetSelector} to <= ${maxDurationMs}ms.`,
      });
    }

    if (targetState.maxDurMs > 0 && targetState.props.includes('all')) {
      findings.push({
        code: 'runtime-transition-all',
        severity: 'warning',
        selector: probe.targetSelector,
        measuredValue: `[runtime-transition-all] Probe "${probe.name}" uses transition-property=all (${Math.round(targetState.maxDurMs)}ms) on ${probe.targetSelector}`,
        expectedConstraint:
          'Transition explicit compositor properties (transform, opacity) instead of all on interactive overlays',
        suggestedFixHint: `Replace \`transition: all\` on ${probe.targetSelector} with explicit transform/opacity properties.`,
      });
    }

    const badLayout = targetState.props.find((p) => layoutProps.has(p));
    if (badLayout) {
      findings.push({
        code: 'runtime-layout-transition',
        severity: 'blocker',
        selector: probe.targetSelector,
        measuredValue: `[runtime-layout-transition] Probe "${probe.name}" animates layout property "${badLayout}" on ${probe.targetSelector}`,
        expectedConstraint:
          'Animate compositor-only properties (transform, opacity, grid-template-rows) on interactive overlays',
        suggestedFixHint: `Replace "${badLayout}" transition on ${probe.targetSelector} with transform/opacity.`,
      });
    }

    if (probe.backgroundAnchorSelector && beforeAnchorDocTop !== null) {
      const afterAnchorDocTop = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return el ? el.getBoundingClientRect().top + window.scrollY : null;
      }, probe.backgroundAnchorSelector);
      if (afterAnchorDocTop !== null && Math.abs(afterAnchorDocTop - beforeAnchorDocTop) > 2) {
        const delta = Math.round((afterAnchorDocTop - beforeAnchorDocTop) * 10) / 10;
        findings.push({
          code: 'runtime-interaction-layout-jump',
          severity: 'blocker',
          selector: probe.backgroundAnchorSelector,
          measuredValue: `[runtime-interaction-layout-jump] Probe "${probe.name}" shifted background "${probe.backgroundAnchorSelector}" by ${delta}px on open`,
          expectedConstraint:
            'Opening a fixed overlay/dropdown must not cause > 2px layout jump in underlying content',
          suggestedFixHint:
            'Keep underlying page content mounted without toggling top padding or v-if headers when opening fixed overlays.',
        });
      }
    }

    if (probe.dismissSelector) {
      await page.waitForTimeout(Math.min(Math.max(targetState.maxDurMs, 160), maxDurationMs));
      const dismissLoc = page.locator(probe.dismissSelector).first();
      if ((await dismissLoc.count()) > 0) {
        try {
          await dismissLoc.click({ timeout: 3000 });
          await page.waitForTimeout(20);
          const exitState = await inspectElementMotion(probe.targetSelector);
          if (
            exitState &&
            targetState.maxDurMs > 0 &&
            exitState.maxDurMs > targetState.maxDurMs + 10
          ) {
            findings.push({
              code: 'runtime-exit-slower-than-enter',
              severity: 'warning',
              selector: probe.targetSelector,
              measuredValue: `[runtime-exit-slower-than-enter] Probe "${probe.name}" exit=${Math.round(exitState.maxDurMs)}ms > enter=${Math.round(targetState.maxDurMs)}ms`,
              expectedConstraint:
                'Overlay dismissal should be faster than or equal to entrance (MOTION.md Law 1)',
              suggestedFixHint: `Set exit transition duration on ${probe.targetSelector} shorter than ${Math.round(targetState.maxDurMs)}ms (e.g. 130ms).`,
            });
          }
          await page.waitForTimeout(
            Math.min(Math.max(exitState?.maxDurMs ?? 150, 150), maxDurationMs)
          );
        } catch (err) {
          findings.push({
            code: 'runtime-probe-dismiss-failed',
            severity: 'warning',
            selector: probe.dismissSelector,
            measuredValue: `[runtime-probe-dismiss-failed] Probe "${probe.name}" failed clicking dismiss "${probe.dismissSelector}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`,
            expectedConstraint: 'Configured dismiss control must be clickable once overlay opens',
            suggestedFixHint: `Verify dismissSelector "${probe.dismissSelector}" is unobstructed while the overlay is open.`,
          });
        }
      }
    }
  }

  const violations: InvariantViolation[] = findings.map((f) =>
    InvariantViolationSchema.parse({
      ruleId: 'MOTION_CRAFT_VIOLATION',
      severity: f.severity,
      scenario,
      intentNodeId: f.intentNodeId,
      sourceLoc: f.sourceLoc,
      selector: f.selector,
      measuredValue: f.measuredValue,
      expectedConstraint: f.expectedConstraint,
      suggestedFixHint: f.suggestedFixHint,
    })
  );

  const blockerCount = violations.filter((v) => v.severity === 'blocker').length;
  const warningCount = violations.length - blockerCount;
  const craftScore = Math.max(0, 100 - blockerCount * 20 - warningCount * 5);
  const rulesTriggered = [...new Set(findings.map((f) => f.code))].sort();

  const summary = MotionCraftAuditSummarySchema.parse({
    filesScanned: probes.length,
    craftScore,
    issueCount: violations.length,
    blockerCount,
    warningCount,
    passed: blockerCount === 0,
    rulesTriggered,
  });

  return { summary, violations };
}
