import {
  converter,
  differenceCiede2000,
  formatHex,
  parse as parseCssColor,
  wcagContrast,
} from 'culori';
import type { Page } from 'playwright';
import {
  DesignIntentDocumentSchema,
  InvariantViolationSchema,
  type ChaosScenario,
  type DesignIntentDocument,
  type IntentNode,
  type InvariantViolation,
} from '@sturdyui/protocol';

const toRgb = converter('rgb');
const deltaE2000 = differenceCiede2000();

export interface IntentAlignmentAuditOptions {
  /** CIEDE2000 threshold for emitting a style drift warning (default: 3.5) */
  colorDriftWarningDeltaE?: number;
  /** CIEDE2000 threshold for escalating style drift to blocker (default: 12) */
  colorDriftBlockerDeltaE?: number;
  /** Max allowed font size drift in px before warning (default: 1.5) */
  maxFontSizeDriftPx?: number;
  /** Font size drift in px (or >= 30% relative shrink/expansion) that escalates to blocker (default: 6) */
  fontSizeBlockerDriftPx?: number;
  /** Max allowed corner radius drift in px before warning (default: 3) */
  maxCornerRadiusDriftPx?: number;
  /** Corner radius drift in px that escalates to blocker (complete collapse >=6px -> 0px also blocks; default: 12) */
  cornerRadiusBlockerDriftPx?: number;
  /**
   * Static copy fidelity check against `intentNode.style.typography.sampleText`:
   * - 'off' (default): skip copy comparison (safe for arbitrary live dynamic business data)
   * - 'static-labels': verify static headings/buttons/labels while exempting dynamic price-metric & badge-tag slots
   * - 'strict-all': verify every text node including numeric/amount mockups (for exact design QA)
   */
  copyCheckMode?: 'off' | 'static-labels' | 'strict-all';
  /** Intent node IDs to skip during missing-node and style-drift checks */
  ignoredNodeIds?: ReadonlySet<string>;
  /**
   * Intent node IDs representing encapsulated/reused brownfield components (e.g. ActionCard).
   * Outer node presence/style is audited, while encapsulated internal children are skipped
   * so legacy component reuse never triggers false-positive INTENT_NODE_MISSING blockers.
   * DOM elements with `data-sturdy-opaque="true"` are treated identically automatically.
   */
  opaqueNodeIds?: ReadonlySet<string>;
  /** Whether to run WCAG 2.1 contrast auditing on all visible text elements (default: true) */
  checkWcagContrast?: boolean;
  /**
   * When true, escalates normal-text WCAG 2.1 AA contrast failures (3.0..4.49) from warning
   * to blocker so strict production gates block any WCAG AA failure (default: false).
   */
  strictWcagAA?: boolean;
  /**
   * When true (default when strictWcagAA is false), readable muted colors (contrast >= 2.2:1)
   * that explicitly match the design intent palette/node color (e.g. Figma #999999 captions at 2.85:1)
   * emit an advisory warning instead of hard-blocking. Unreadable colors (< 2.2:1) or drifted colors still block.
   */
  respectDesignIntentContrast?: boolean;
}

export interface IntentAlignmentAuditResult {
  scenario: ChaosScenario;
  totalIntentNodes: number;
  matchedIntentNodes: number;
  missingNodeIds: string[];
  passed: boolean;
  violations: InvariantViolation[];
}

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface AncestorBgLayer {
  backgroundColor: string;
  opacity: number;
}

interface CapturedSturdyNode {
  intentNodeId: string;
  sourceLoc?: string;
  selector: string;
  visible: boolean;
  opaque: boolean;
  textContent: string;
  width: number;
  height: number;
  ancestorBackgrounds: AncestorBgLayer[];
  color: string;
  effectiveOpacity: number;
  fontSizePx: number;
  fontWeight: number;
  borderRadiiPx: [number, number, number, number];
}

interface CapturedTextNode {
  intentNodeId?: string;
  sourceLoc?: string;
  selector: string;
  textSample: string;
  color: string;
  effectiveOpacity: number;
  ancestorBackgrounds: AncestorBgLayer[];
  fontSizePx: number;
  fontWeight: number;
}

interface CapturedDomSnapshot {
  sturdyNodes: CapturedSturdyNode[];
  visibleTextNodes: CapturedTextNode[];
}

const WHITE_BG: RgbaColor = { r: 1, g: 1, b: 1, a: 1 };

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function parseToRgba(cssColor: string | undefined): RgbaColor | undefined {
  if (!cssColor) return undefined;
  const trimmed = cssColor.trim();
  if (!trimmed || trimmed === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const parsed = parseCssColor(trimmed);
  if (!parsed) return undefined;
  const rgb = toRgb(parsed);
  const r = typeof rgb.r === 'number' ? clamp01(rgb.r) : 0;
  const g = typeof rgb.g === 'number' ? clamp01(rgb.g) : 0;
  const b = typeof rgb.b === 'number' ? clamp01(rgb.b) : 0;
  const a = typeof rgb.alpha === 'number' ? clamp01(rgb.alpha) : 1;
  return { r, g, b, a };
}

function compositeOver(
  fg: RgbaColor,
  bg: RgbaColor,
  layerOpacity = 1
): RgbaColor {
  const alpha = clamp01(fg.a * clamp01(layerOpacity));
  if (alpha <= 0) return bg;
  if (alpha >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
    a: 1,
  };
}

function resolveEffectiveBackground(
  layers: readonly AncestorBgLayer[]
): RgbaColor {
  let current: RgbaColor = WHITE_BG;
  for (const layer of layers) {
    const parsed = parseToRgba(layer.backgroundColor);
    if (parsed && parsed.a > 0) {
      current = compositeOver(parsed, current, layer.opacity);
    }
  }
  return current;
}

function rgbaToHex(color: RgbaColor): string {
  const hex = formatHex({
    mode: 'rgb',
    r: clamp01(color.r),
    g: clamp01(color.g),
    b: clamp01(color.b),
  });
  return (hex ?? '#000000').toUpperCase();
}

function resolveExpectedColorHex(
  tokenOrHex: string | undefined,
  palette: Readonly<Record<string, string>>
): string | undefined {
  if (!tokenOrHex) return undefined;
  const trimmed = tokenOrHex.trim();
  if (!trimmed) return undefined;

  const candidate = palette[trimmed] ?? trimmed;
  const parsed = parseCssColor(candidate);
  if (!parsed) return undefined;
  const hex = formatHex(parsed);
  return hex ? hex.toUpperCase() : undefined;
}

async function captureDomSnapshot(page: Page): Promise<CapturedDomSnapshot> {
  return page.evaluate(() => {
    const parseFontWeight = (raw: string): number => {
      const normalized = raw.trim().toLowerCase();
      if (normalized === 'normal') return 400;
      if (normalized === 'bold') return 700;
      const numeric = Number.parseInt(normalized, 10);
      return Number.isFinite(numeric) ? numeric : 400;
    };

    const parseRadiusPx = (raw: string, refDim: number): number => {
      const firstToken = raw.trim().split(/\s+/)[0] ?? '0';
      if (firstToken.endsWith('%')) {
        const pct = Number.parseFloat(firstToken);
        return Number.isFinite(pct) ? (pct / 100) * refDim : 0;
      }
      const px = Number.parseFloat(firstToken);
      return Number.isFinite(px) ? px : 0;
    };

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

    const collectAncestorChain = (el: Element) => {
      const chain: Array<{ backgroundColor: string; opacity: number }> = [];
      let cur: Element | null = el;
      let cumulativeOpacity = 1;
      while (cur) {
        const cs = window.getComputedStyle(cur);
        const op = Number.parseFloat(cs.opacity);
        const safeOp = Number.isFinite(op) ? op : 1;
        cumulativeOpacity *= safeOp;
        chain.push({
          backgroundColor: cs.backgroundColor,
          opacity: safeOp,
        });
        cur = cur.parentElement;
      }
      chain.reverse();
      return {
        ancestorBackgrounds: chain,
        effectiveOpacity: cumulativeOpacity,
      };
    };

    const isElementVisible = (el: Element): boolean => {
      let cur: Element | null = el;
      while (cur) {
        const cs = window.getComputedStyle(cur);
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          Number.parseFloat(cs.opacity) === 0
        ) {
          return false;
        }
        cur = cur.parentElement;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const skipTags = new Set([
      'SCRIPT',
      'STYLE',
      'NOSCRIPT',
      'TEMPLATE',
      'SVG',
      'TITLE',
    ]);

    const extractVisibleOwnText = (rootEl: Element): string => {
      const parts: string[] = [];
      const walk = (node: Node): void => {
        if (node.nodeType === Node.TEXT_NODE) {
          const t = (node.nodeValue ?? '').trim();
          if (t) parts.push(t);
          return;
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
          const childEl = node as Element;
          if (
            childEl instanceof SVGElement ||
            skipTags.has(childEl.tagName.toUpperCase())
          ) {
            return;
          }
          if (childEl !== rootEl && childEl.hasAttribute('data-sturdy-id')) return;
          if (!isElementVisible(childEl)) return;
          for (const grand of Array.from(childEl.childNodes)) {
            walk(grand);
          }
        }
      };
      walk(rootEl);
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    };

    const sturdyNodes: CapturedSturdyNode[] = [];
    const taggedEls = Array.from(document.querySelectorAll('[data-sturdy-id]'));
    for (const el of taggedEls) {
      const intentNodeId = el.getAttribute('data-sturdy-id');
      if (!intentNodeId) continue;

      const cs = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const refDim = Math.min(rect.width, rect.height);
      const closestLoc = el.getAttribute('data-sturdy-loc')
        ? el
        : el.closest('[data-sturdy-loc]');
      const { ancestorBackgrounds, effectiveOpacity } =
        collectAncestorChain(el);

      sturdyNodes.push({
        intentNodeId,
        sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
        selector: `[data-sturdy-id="${intentNodeId}"]`,
        visible: isElementVisible(el),
        opaque: el.getAttribute('data-sturdy-opaque') === 'true',
        textContent: extractVisibleOwnText(el),
        width: rect.width,
        height: rect.height,
        ancestorBackgrounds,
        color: cs.color,
        effectiveOpacity,
        fontSizePx: Number.parseFloat(cs.fontSize) || 0,
        fontWeight: parseFontWeight(cs.fontWeight),
        borderRadiiPx: [
          parseRadiusPx(cs.borderTopLeftRadius, refDim),
          parseRadiusPx(cs.borderTopRightRadius, refDim),
          parseRadiusPx(cs.borderBottomRightRadius, refDim),
          parseRadiusPx(cs.borderBottomLeftRadius, refDim),
        ],
      });
    }

    const visibleTextNodes: CapturedTextNode[] = [];
    const bodyEls = Array.from(document.body.querySelectorAll('*'));
    for (const el of bodyEls) {
      if (el instanceof SVGElement || skipTags.has(el.tagName.toUpperCase())) {
        continue;
      }
      if (!isElementVisible(el)) continue;

      const directText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => (n.nodeValue ?? '').trim())
        .filter(Boolean)
        .join(' ')
        .trim();
      if (!directText) continue;

      const cs = window.getComputedStyle(el);
      const closestId = el.getAttribute('data-sturdy-id')
        ? el
        : el.closest('[data-sturdy-id]');
      const closestLoc = el.getAttribute('data-sturdy-loc')
        ? el
        : el.closest('[data-sturdy-loc]');
      const { ancestorBackgrounds, effectiveOpacity } =
        collectAncestorChain(el);

      visibleTextNodes.push({
        intentNodeId: closestId?.getAttribute('data-sturdy-id') ?? undefined,
        sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
        selector: getSelector(el),
        textSample:
          directText.length > 40 ? `${directText.slice(0, 37)}...` : directText,
        color: cs.color,
        effectiveOpacity,
        ancestorBackgrounds,
        fontSizePx: Number.parseFloat(cs.fontSize) || 0,
        fontWeight: parseFontWeight(cs.fontWeight),
      });
    }

    return { sturdyNodes, visibleTextNodes };
  });
}

function relativeLuminance(color: RgbaColor): number {
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}

function evaluateWcagViolations(
  visibleTextNodes: readonly CapturedTextNode[],
  scenario: ChaosScenario,
  options: {
    strictWcagAA: boolean;
    respectDesignIntentContrast: boolean;
    expectedTextHexByNodeId: ReadonlyMap<string, string>;
    globalMutedDesignHexes: readonly string[];
    colorDriftWarningDeltaE: number;
  }
): InvariantViolation[] {
  const violations: InvariantViolation[] = [];

  for (const node of visibleTextNodes) {
    if (!Number.isFinite(node.fontSizePx) || node.fontSizePx <= 0) continue;

    const effectiveBg = resolveEffectiveBackground(node.ancestorBackgrounds);
    const parsedFg = parseToRgba(node.color);
    if (!parsedFg) continue;

    const compositedFg = compositeOver(
      parsedFg,
      effectiveBg,
      node.effectiveOpacity
    );
    const fgHex = rgbaToHex(compositedFg);
    const bgHex = rgbaToHex(effectiveBg);
    const ratio = wcagContrast(fgHex, bgHex);
    if (!Number.isFinite(ratio)) continue;

    const isLargeOrBold =
      node.fontSizePx >= 18 ||
      (node.fontSizePx >= 14 && node.fontWeight >= 700);
    const requiredRatio = isLargeOrBold ? 3.0 : 4.5;

    if (ratio < requiredRatio) {
      let matchesDesignAuthoredColor = false;
      if (
        !options.strictWcagAA &&
        options.respectDesignIntentContrast &&
        ratio >= 2.2
      ) {
        const nodeSpecificExpected = node.intentNodeId
          ? options.expectedTextHexByNodeId.get(node.intentNodeId)
          : undefined;
        if (nodeSpecificExpected) {
          // When this intent node explicitly specifies a text color, match ONLY against its own expected color
          const de = deltaE2000(fgHex, nodeSpecificExpected);
          matchesDesignAuthoredColor =
            Number.isFinite(de) && de <= options.colorDriftWarningDeltaE;
        } else {
          // For untagged child captions, match only against non-white design-authored muted text colors
          matchesDesignAuthoredColor = options.globalMutedDesignHexes.some(
            (designHex) => {
              const de = deltaE2000(fgHex, designHex);
              return (
                Number.isFinite(de) && de <= options.colorDriftWarningDeltaE
              );
            }
          );
        }
      }

      const severity: 'blocker' | 'warning' =
        options.strictWcagAA || (ratio < 3.0 && !matchesDesignAuthoredColor)
          ? 'blocker'
          : 'warning';
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'CONTRAST_OR_SCALE_BROKEN',
          severity,
          scenario,
          intentNodeId: node.intentNodeId,
          sourceLoc: node.sourceLoc,
          selector: node.selector,
          measuredValue: `contrast=${ratio.toFixed(2)}:1 (fg=${fgHex}, bg=${bgHex}, font=${node.fontSizePx.toFixed(1)}px/${node.fontWeight}, text="${node.textSample}")`,
          expectedConstraint: `WCAG 2.1 contrast >= ${requiredRatio.toFixed(1)}:1 (${isLargeOrBold ? 'large/bold text >=18pt or >=14pt bold' : 'normal text <18pt'})`,
          suggestedFixHint: `Increase foreground/background color contrast on ${node.selector} to at least ${requiredRatio.toFixed(1)}:1.`,
        })
      );
    }
  }

  return violations;
}

/**
 * Gate L1 Intent Alignment & WCAG 2.1 Contrast Auditor.
 * Compares rendered DOM nodes tagged with `data-sturdy-id` against the DesignIntentDocument IR tree,
 * verifying node presence, CIELAB CIEDE2000 color fidelity, font size & corner radius fidelity,
 * and WCAG 2.1 text contrast across all visible text nodes.
 */
export async function auditIntentAlignment(
  page: Page,
  intentDocInput: DesignIntentDocument,
  scenario: ChaosScenario = 'BASELINE',
  options: IntentAlignmentAuditOptions = {}
): Promise<IntentAlignmentAuditResult> {
  const intentDoc = DesignIntentDocumentSchema.parse(intentDocInput);
  const colorDriftWarningDeltaE = options.colorDriftWarningDeltaE ?? 3.5;
  const colorDriftBlockerDeltaE = options.colorDriftBlockerDeltaE ?? 12;
  const maxFontSizeDriftPx = options.maxFontSizeDriftPx ?? 1.5;
  const fontSizeBlockerDriftPx = options.fontSizeBlockerDriftPx ?? 6;
  const maxCornerRadiusDriftPx = options.maxCornerRadiusDriftPx ?? 3;
  const cornerRadiusBlockerDriftPx = options.cornerRadiusBlockerDriftPx ?? 12;
  const copyCheckMode = options.copyCheckMode ?? 'off';
  const checkWcagContrast = options.checkWcagContrast ?? true;
  const strictWcagAA = options.strictWcagAA ?? false;
  const respectDesignIntentContrast =
    options.respectDesignIntentContrast ?? !strictWcagAA;

  const snapshot = await captureDomSnapshot(page);
  const domNodesById = new Map<string, CapturedSturdyNode[]>();
  for (const domNode of snapshot.sturdyNodes) {
    const existing = domNodesById.get(domNode.intentNodeId) ?? [];
    existing.push(domNode);
    domNodesById.set(domNode.intentNodeId, existing);
  }

  // Traverse intent tree respecting opaque reused-component boundaries (data-sturdy-opaque="true"
  // or options.opaqueNodeIds): inspect the outer reused component while skipping encapsulated descendants.
  const intentNodes: IntentNode[] = [];
  const collectAuditableNodes = (node: IntentNode): void => {
    if (options.ignoredNodeIds?.has(node.id)) {
      return;
    }
    intentNodes.push(node);
    const domCandidates = domNodesById.get(node.id) ?? [];
    const isOpaque =
      Boolean(options.opaqueNodeIds?.has(node.id)) ||
      domCandidates.some((c) => c.visible && c.opaque);
    if (isOpaque) {
      return;
    }
    for (const child of node.children) {
      collectAuditableNodes(child);
    }
  };
  collectAuditableNodes(intentDoc.rootNode);

  const violations: InvariantViolation[] = [];
  const missingNodeIds: string[] = [];
  let matchedIntentNodes = 0;

  for (const intentNode of intentNodes) {
    const candidates = domNodesById.get(intentNode.id) ?? [];
    const visibleMatch = candidates.find((c) => c.visible);

    if (!visibleMatch) {
      const hiddenMatch = candidates[0];
      missingNodeIds.push(intentNode.id);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'INTENT_NODE_MISSING',
          severity: 'blocker',
          scenario,
          intentNodeId: intentNode.id,
          sourceLoc: hiddenMatch?.sourceLoc,
          selector: `[data-sturdy-id="${intentNode.id}"]`,
          measuredValue: hiddenMatch
            ? 'element exists in DOM but is hidden or zero-sized'
            : 'missing from rendered DOM',
          expectedConstraint: `required intent node "${intentNode.name}" (${intentNode.semanticRole}) must be visibly rendered`,
          suggestedFixHint: `Render visible element with data-sturdy-id="${intentNode.id}" matching semanticRole "${intentNode.semanticRole}".`,
        })
      );
      continue;
    }

    matchedIntentNodes += 1;
    const effectiveBg = resolveEffectiveBackground(
      visibleMatch.ancestorBackgrounds
    );
    const actualBgHex = rgbaToHex(effectiveBg);

    // 1. Background fill CIEDE2000 drift
    const expectedFillHex = resolveExpectedColorHex(
      intentNode.style.fillTokenOrHex,
      intentDoc.designLanguage.palette
    );
    if (expectedFillHex) {
      const deltaE = deltaE2000(actualBgHex, expectedFillHex);
      if (Number.isFinite(deltaE) && deltaE > colorDriftWarningDeltaE) {
        const severity: 'blocker' | 'warning' =
          deltaE > colorDriftBlockerDeltaE ? 'blocker' : 'warning';
        violations.push(
          InvariantViolationSchema.parse({
            ruleId: 'INTENT_STYLE_DRIFT',
            severity,
            scenario,
            intentNodeId: intentNode.id,
            sourceLoc: visibleMatch.sourceLoc,
            selector: visibleMatch.selector,
            measuredValue: `backgroundColor=${actualBgHex} (CIEDE2000 ΔE=${deltaE.toFixed(2)})`,
            expectedConstraint: `backgroundColor=${expectedFillHex} (ΔE <= ${colorDriftWarningDeltaE})`,
            suggestedFixHint: `Update background-color on ${visibleMatch.selector} to match intent fill ${expectedFillHex}.`,
          })
        );
      }
    }

    // 2. Text color CIEDE2000 drift
    const expectedTextHex = resolveExpectedColorHex(
      intentNode.style.textColorTokenOrHex,
      intentDoc.designLanguage.palette
    );
    if (expectedTextHex) {
      const parsedFg = parseToRgba(visibleMatch.color);
      if (parsedFg) {
        const compositedFg = compositeOver(
          parsedFg,
          effectiveBg,
          visibleMatch.effectiveOpacity
        );
        const actualTextHex = rgbaToHex(compositedFg);
        const deltaE = deltaE2000(actualTextHex, expectedTextHex);
        if (Number.isFinite(deltaE) && deltaE > colorDriftWarningDeltaE) {
          const severity: 'blocker' | 'warning' =
            deltaE > colorDriftBlockerDeltaE ? 'blocker' : 'warning';
          violations.push(
            InvariantViolationSchema.parse({
              ruleId: 'INTENT_STYLE_DRIFT',
              severity,
              scenario,
              intentNodeId: intentNode.id,
              sourceLoc: visibleMatch.sourceLoc,
              selector: visibleMatch.selector,
              measuredValue: `textColor=${actualTextHex} (CIEDE2000 ΔE=${deltaE.toFixed(2)})`,
              expectedConstraint: `textColor=${expectedTextHex} (ΔE <= ${colorDriftWarningDeltaE})`,
              suggestedFixHint: `Update color on ${visibleMatch.selector} to match intent text color ${expectedTextHex}.`,
            })
          );
        }
      }
    }

    // 3. Font size drift (> 1.5px -> warning; >= 6px or >= 30% relative drift -> blocker)
    if (
      intentNode.style.typography?.fontSizePt !== undefined &&
      visibleMatch.fontSizePx > 0
    ) {
      const expectedFontSize = intentNode.style.typography.fontSizePt;
      const driftPx = Math.abs(visibleMatch.fontSizePx - expectedFontSize);
      if (driftPx > maxFontSizeDriftPx) {
        const relativeDrift =
          expectedFontSize > 0 ? driftPx / expectedFontSize : 0;
        const severity: 'blocker' | 'warning' =
          driftPx >= fontSizeBlockerDriftPx || relativeDrift >= 0.3
            ? 'blocker'
            : 'warning';
        violations.push(
          InvariantViolationSchema.parse({
            ruleId: 'INTENT_STYLE_DRIFT',
            severity,
            scenario,
            intentNodeId: intentNode.id,
            sourceLoc: visibleMatch.sourceLoc,
            selector: visibleMatch.selector,
            measuredValue: `fontSize=${visibleMatch.fontSizePx.toFixed(1)}px (drift=${driftPx.toFixed(1)}px)`,
            expectedConstraint: `fontSize=${expectedFontSize}px ± ${maxFontSizeDriftPx}px`,
            suggestedFixHint: `Set font-size on ${visibleMatch.selector} to ${expectedFontSize}px.`,
          })
        );
      }
    }

    // 4. Corner radius drift (> 3px -> warning; >= 12px or full shape collapse >=6px -> 0px -> blocker)
    if (intentNode.style.cornerRadiusPt) {
      const maxPossibleRadius =
        Math.min(visibleMatch.width, visibleMatch.height) / 2;
      let maxCornerDrift = 0;
      let collapsedToSquare = false;
      for (let i = 0; i < 4; i += 1) {
        const rawExpected = intentNode.style.cornerRadiusPt[i] ?? 0;
        const rawActual = visibleMatch.borderRadiiPx[i] ?? 0;
        const effectiveExpected =
          maxPossibleRadius > 0
            ? Math.min(rawExpected, maxPossibleRadius)
            : rawExpected;
        const effectiveActual =
          maxPossibleRadius > 0
            ? Math.min(rawActual, maxPossibleRadius)
            : rawActual;
        const drift = Math.abs(effectiveActual - effectiveExpected);
        if (drift > maxCornerDrift) {
          maxCornerDrift = drift;
        }
        if (effectiveExpected >= 6 && effectiveActual <= 0.5) {
          collapsedToSquare = true;
        }
      }
      if (maxCornerDrift > maxCornerRadiusDriftPx) {
        const severity: 'blocker' | 'warning' =
          collapsedToSquare || maxCornerDrift >= cornerRadiusBlockerDriftPx
            ? 'blocker'
            : 'warning';
        violations.push(
          InvariantViolationSchema.parse({
            ruleId: 'INTENT_STYLE_DRIFT',
            severity,
            scenario,
            intentNodeId: intentNode.id,
            sourceLoc: visibleMatch.sourceLoc,
            selector: visibleMatch.selector,
            measuredValue: `borderRadius=[${visibleMatch.borderRadiiPx.map((r) => Math.round(r * 10) / 10).join(',')}]px (maxDrift=${maxCornerDrift.toFixed(1)}px)`,
            expectedConstraint: `cornerRadius=[${intentNode.style.cornerRadiusPt.join(',')}]px (±${maxCornerRadiusDriftPx}px)`,
            suggestedFixHint: `Adjust border-radius on ${visibleMatch.selector} to match [${intentNode.style.cornerRadiusPt.join(', ')}]px.`,
          })
        );
      }
    }

    // 4b. Optional static copy fidelity check (static-labels vs strict-all)
    const expectedCopy = intentNode.style.typography?.sampleText
      ?.replace(/\s+/g, ' ')
      .trim();
    if (copyCheckMode !== 'off' && expectedCopy) {
      const isDynamicDataRole =
        intentNode.semanticRole === 'price-metric' ||
        intentNode.semanticRole === 'tag-pill';
      const looksLikeDynamicMetric =
        /\d{4}[./-]\d{1,2}[./-]\d{1,2}|[¥$€£￥]\s*\d|\d[\d,]*\.\d{2}|\d+\s*(?:笔|条|个|天|期|元|%)/.test(
          expectedCopy
        );
      const shouldCheckCopy =
        copyCheckMode === 'strict-all' ||
        (!isDynamicDataRole && !looksLikeDynamicMetric);

      if (shouldCheckCopy && visibleMatch.textContent !== expectedCopy) {
        violations.push(
          InvariantViolationSchema.parse({
            ruleId: 'INTENT_STYLE_DRIFT',
            severity: 'blocker',
            scenario,
            intentNodeId: intentNode.id,
            sourceLoc: visibleMatch.sourceLoc,
            selector: visibleMatch.selector,
            measuredValue: `textContent="${visibleMatch.textContent}"`,
            expectedConstraint: `textContent="${expectedCopy}"`,
            suggestedFixHint: `Update rendered copy on ${visibleMatch.selector} to match expected design text "${expectedCopy}".`,
          })
        );
      }
    }
  }

  // 5. WCAG 2.1 contrast check across all visible text nodes
  if (checkWcagContrast) {
    const expectedTextHexByNodeId = new Map<string, string>();
    const globalMutedHexSet = new Set<string>();
    const addIfMidLuminanceMutedHex = (hex: string) => {
      const parsed = parseToRgba(hex);
      if (!parsed) return;
      const lum = relativeLuminance(parsed);
      // Exclude both near-black primary text (L < 0.05) and near-white text (L > 0.85) from global muted fallback
      if (lum >= 0.05 && lum <= 0.85) {
        globalMutedHexSet.add(hex);
      }
    };

    for (const intentNode of intentNodes) {
      const hex = resolveExpectedColorHex(
        intentNode.style.textColorTokenOrHex,
        intentDoc.designLanguage.palette
      );
      if (hex) {
        expectedTextHexByNodeId.set(intentNode.id, hex);
        addIfMidLuminanceMutedHex(hex);
      }
    }
    for (const [tokenKey, paletteVal] of Object.entries(
      intentDoc.designLanguage.palette
    )) {
      const isTextKey =
        /(?:text|muted|caption|hint|subtitle|subtext|footnote|placeholder|label)/i.test(
          tokenKey
        ) &&
        !/(?:bg|background|surface|border|fill|divider|shadow|stroke|ring|outline|submit)/i.test(
          tokenKey
        );
      if (isTextKey) {
        const hex = resolveExpectedColorHex(
          paletteVal,
          intentDoc.designLanguage.palette
        );
        if (hex) addIfMidLuminanceMutedHex(hex);
      }
    }

    violations.push(
      ...evaluateWcagViolations(snapshot.visibleTextNodes, scenario, {
        strictWcagAA,
        respectDesignIntentContrast,
        expectedTextHexByNodeId,
        globalMutedDesignHexes: [...globalMutedHexSet],
        colorDriftWarningDeltaE,
      })
    );
  }

  const passed = violations.every((v) => v.severity !== 'blocker');

  return {
    scenario,
    totalIntentNodes: intentNodes.length,
    matchedIntentNodes,
    missingNodeIds,
    passed,
    violations,
  };
}
