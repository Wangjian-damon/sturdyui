import type { Page } from 'playwright';
import {
  GeometryBaselineNodeSchema,
  InvariantViolationSchema,
  type ChaosScenario,
  type GeometryBaselineNode,
  type InvariantViolation,
} from '@sturdyui/protocol';

export interface PaddingSnapshot {
  key: string;
  paddingTop: number;
  paddingBottom: number;
}

export interface GeometryAuditResult {
  scenario: ChaosScenario;
  violations: InvariantViolation[];
  paddingSnapshots: PaddingSnapshot[];
}

/**
 * Captures bounding boxes of all keyed DOM nodes (`data-sturdy-id` or `data-sturdy-loc`)
 * for pre-edit legacy baseline diffing.
 */
export async function capturePageGeometryNodes(
  page: Page
): Promise<GeometryBaselineNode[]> {
  const rawNodes = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll('[data-sturdy-id], [data-sturdy-loc]')
    );
    const results: Array<{
      nodeKey: string;
      sourceLoc?: string;
      boxPt: { x: number; y: number; width: number; height: number };
    }> = [];

    els.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return;
      const sturdyId = el.getAttribute('data-sturdy-id');
      const sourceLoc = el.getAttribute('data-sturdy-loc') ?? undefined;
      const nodeKey = sturdyId ?? sourceLoc ?? `node-${idx}`;
      results.push({
        nodeKey,
        sourceLoc,
        boxPt: {
          x: Math.round((rect.left + window.scrollX) * 100) / 100,
          y: Math.round((rect.top + window.scrollY) * 100) / 100,
          width: Math.max(0, Math.round(rect.width * 100) / 100),
          height: Math.max(0, Math.round(rect.height * 100) / 100),
        },
      });
    });
    return results;
  });

  return rawNodes.map((n) => GeometryBaselineNodeSchema.parse(n));
}

/**
 * Executes all 7 deterministic geometric & computed-style invariant checks inside Playwright Chromium:
 * 1. HORIZONTAL_VIEWPORT_BLEED (blocker)
 * 2. UNHANDLED_TEXT_CLIP (blocker)
 * 3. AABB_SIBLING_COLLISION (blocker)
 * 4. COLLINEARITY_DRIFT (warning, sigma > 1.5px)
 * 5. RHYTHM_HIERARCHY_INVERTED (warning)
 * 6. FIXED_FOOTER_OCCLUSION (blocker)
 * 7. TOUCH_TARGET_UNDERSIZED (warning, < 44x44pt)
 */
export async function auditPageGeometry(
  page: Page,
  scenario: ChaosScenario,
  baselinePaddings: readonly PaddingSnapshot[] = []
): Promise<GeometryAuditResult> {
  const rawResult = await page.evaluate(
    ({ activeScenario, basePads }) => {
      type RawViolation = {
        ruleId:
          | 'HORIZONTAL_VIEWPORT_BLEED'
          | 'UNHANDLED_TEXT_CLIP'
          | 'AABB_SIBLING_COLLISION'
          | 'COLLINEARITY_DRIFT'
          | 'RHYTHM_HIERARCHY_INVERTED'
          | 'FIXED_FOOTER_OCCLUSION'
          | 'TOUCH_TARGET_UNDERSIZED';
        severity: 'blocker' | 'warning';
        scenario: string;
        intentNodeId?: string;
        sourceLoc?: string;
        selector?: string;
        boxPt?: { x: number; y: number; width: number; height: number };
        measuredValue: string;
        expectedConstraint: string;
        suggestedFixHint: string;
      };

      const violations: RawViolation[] = [];
      const paddingSnapshots: Array<{
        key: string;
        paddingTop: number;
        paddingBottom: number;
      }> = [];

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
        return cls ? `${el.tagName.toLowerCase()}.${cls}` : el.tagName.toLowerCase();
      };

      const getMeta = (el: Element | null) => {
        if (!el) return {};
        const closestId = el.getAttribute('data-sturdy-id')
          ? el
          : el.closest('[data-sturdy-id]');
        const closestLoc = el.getAttribute('data-sturdy-loc')
          ? el
          : el.closest('[data-sturdy-loc]');
        const r = el.getBoundingClientRect();
        const boxPt =
          r.width > 0 && r.height > 0
            ? {
                x: Math.round((r.left + window.scrollX) * 10) / 10,
                y: Math.round((r.top + window.scrollY) * 10) / 10,
                width: Math.round(r.width * 10) / 10,
                height: Math.round(r.height * 10) / 10,
              }
            : undefined;
        return {
          intentNodeId: closestId?.getAttribute('data-sturdy-id') ?? undefined,
          sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
          selector: getSelector(el),
          ...(boxPt ? { boxPt } : {}),
        };
      };

      const isVisible = (el: Element): boolean => {
        const cs = window.getComputedStyle(el);
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          parseFloat(cs.opacity) === 0
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };

      const allElements = Array.from(document.body.querySelectorAll('*')).filter(
        (el) =>
          el.tagName !== 'SCRIPT' &&
          el.tagName !== 'STYLE' &&
          isVisible(el)
      );

      // ------------------------------------------------------------------
      // Rule 1: HORIZONTAL_VIEWPORT_BLEED (blocker)
      // ------------------------------------------------------------------
      const docScrollW = document.documentElement.scrollWidth;
      const docClientW = document.documentElement.clientWidth;
      if (docScrollW > docClientW + 1) {
        // Locate the rightmost overflowing leaf/element for precise data-sturdy-loc attribution
        let worstEl: Element = document.body;
        let worstRight = docClientW;
        for (const el of allElements) {
          const r = el.getBoundingClientRect();
          const effRight = Math.max(r.right, r.left + el.scrollWidth);
          if (effRight > worstRight + 1) {
            worstRight = effRight;
            worstEl = el;
          }
        }
        violations.push({
          ruleId: 'HORIZONTAL_VIEWPORT_BLEED',
          severity: 'blocker',
          scenario: activeScenario,
          ...getMeta(worstEl),
          measuredValue: `scrollWidth=${Math.round(docScrollW)}px > clientWidth=${Math.round(docClientW)}px`,
          expectedConstraint: 'documentElement.scrollWidth <= clientWidth + 1',
          suggestedFixHint:
            'Add min-width: 0, overflow-wrap: anywhere, or ellipsis truncation to prevent horizontal viewport overflow.',
        });
      }

      // ------------------------------------------------------------------
      // Rule 2: UNHANDLED_TEXT_CLIP (blocker)
      // ------------------------------------------------------------------
      for (const el of allElements) {
        const hasDirectText = Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? '').trim().length > 0
        );
        if (!hasDirectText) continue;

        const cs = window.getComputedStyle(el);
        const isScrollable = cs.overflowX === 'auto' || cs.overflowX === 'scroll';
        const lineClamp = cs.getPropertyValue('-webkit-line-clamp').trim();
        const hasEllipsis =
          cs.textOverflow === 'ellipsis' ||
          (lineClamp !== '' && lineClamp !== 'none' && lineClamp !== '0');

        if (!isScrollable && !hasEllipsis) {
          if (el.scrollWidth > el.clientWidth + 2) {
            violations.push({
              ruleId: 'UNHANDLED_TEXT_CLIP',
              severity: 'blocker',
              scenario: activeScenario,
              ...getMeta(el),
              measuredValue: `scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px`,
              expectedConstraint:
                'el.scrollWidth <= el.clientWidth + 2 (or configure text-overflow: ellipsis / -webkit-line-clamp)',
              suggestedFixHint:
                'Enable multi-line wrapping (white-space: normal; overflow-wrap: anywhere) or explicit ellipsis/line-clamp.',
            });
          }
        }
      }

      // ------------------------------------------------------------------
      // Rule 3: AABB_SIBLING_COLLISION (blocker)
      // ------------------------------------------------------------------
      const parents = [document.body, ...allElements];
      const reportedCollisionPairs = new Set<string>();

      for (const parent of parents) {
        // SVG vector primitives (<rect>, <circle>, <path>, <g>) are graphic shapes, not DOM layout siblings
        if (parent instanceof SVGElement) continue;
        const flowChildren = Array.from(parent.children).filter((ch) => {
          if (!isVisible(ch)) return false;
          const pos = window.getComputedStyle(ch).position;
          return pos !== 'absolute' && pos !== 'fixed';
        });

        for (let i = 0; i < flowChildren.length; i += 1) {
          for (let j = i + 1; j < flowChildren.length; j += 1) {
            const a = flowChildren[i]!;
            const b = flowChildren[j]!;
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const xOverlap = Math.max(
              0,
              Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
            );
            const yOverlap = Math.max(
              0,
              Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
            );
            const area = xOverlap * yOverlap;
            if (area > 1) {
              const pairKey = `${getSelector(a)}::${getSelector(b)}`;
              if (!reportedCollisionPairs.has(pairKey)) {
                reportedCollisionPairs.add(pairKey);
                violations.push({
                  ruleId: 'AABB_SIBLING_COLLISION',
                  severity: 'blocker',
                  scenario: activeScenario,
                  ...getMeta(b),
                  measuredValue: `overlapArea=${Math.round(area)}px^2 (${getSelector(a)} vs ${getSelector(b)})`,
                  expectedConstraint: 'sibling AABB intersection area <= 1px^2',
                  suggestedFixHint:
                    'Remove negative margins or fixed overlapping widths; use flex gap with min-width: 0 on fluid text and flex-shrink: 0 on rigid sibling.',
                });
              }
            }
          }
        }
      }

      // ------------------------------------------------------------------
      // Rule 4: COLLINEARITY_DRIFT (warning, sigma_L > 1.5px)
      // ------------------------------------------------------------------
      for (const parent of parents) {
        if (parent instanceof SVGElement) continue;
        const kids = Array.from(parent.children).filter((ch) => {
          if (!isVisible(ch)) return false;
          const cs = window.getComputedStyle(ch);
          if (cs.position === 'absolute' || cs.position === 'fixed') return false;
          const isCardLike =
            ch.matches('section, article, li, .card, [data-sturdy-role="card"], [data-sturdy-role="list-row"]') ||
            (ch.children.length > 0 && ch.getBoundingClientRect().width >= parent.getBoundingClientRect().width * 0.5);
          return isCardLike;
        });

        // Verify they form a vertical stack (non-overlapping in Y)
        if (kids.length >= 2) {
          const rects = kids.map((el) => ({ el, r: el.getBoundingClientRect() }));
          rects.sort((a, b) => a.r.top - b.r.top);
          let strictlyVertical = true;
          for (let i = 1; i < rects.length; i += 1) {
            if (rects[i]!.r.top < rects[i - 1]!.r.bottom - 2) {
              strictlyVertical = false;
              break;
            }
          }
          if (strictlyVertical) {
            const lefts = rects.map((x) => x.r.left);
            const mean = lefts.reduce((s, v) => s + v, 0) / lefts.length;
            const variance =
              lefts.reduce((s, v) => s + (v - mean) ** 2, 0) / lefts.length;
            const sigma = Math.sqrt(variance);
            if (sigma > 1.5) {
              let worst = rects[0]!;
              let worstDiff = -1;
              for (const item of rects) {
                const diff = Math.abs(item.r.left - mean);
                if (diff > worstDiff) {
                  worstDiff = diff;
                  worst = item;
                }
              }
              violations.push({
                ruleId: 'COLLINEARITY_DRIFT',
                severity: 'warning',
                scenario: activeScenario,
                ...getMeta(worst.el),
                measuredValue: `sigma_L=${sigma.toFixed(2)}px (outlier left=${worst.r.left.toFixed(1)}px vs mean=${mean.toFixed(1)}px)`,
                expectedConstraint: 'collinearity std-dev sigma_L <= 1.5px',
                suggestedFixHint:
                  'Align horizontal margins/padding of stacked sibling cards to a consistent spacing token.',
              });
            }
          }
        }
      }

      // ------------------------------------------------------------------
      // Rule 5: RHYTHM_HIERARCHY_INVERTED (warning)
      // ------------------------------------------------------------------
      const cardNodes = allElements.filter((el) =>
        el.matches('section, article, .card, [data-sturdy-role="card"]')
      );
      for (const card of cardNodes) {
        const cs = window.getComputedStyle(card);
        const key =
          card.getAttribute('data-sturdy-id') ??
          card.getAttribute('data-sturdy-loc') ??
          getSelector(card);
        const pTop = parseFloat(cs.paddingTop) || 0;
        const pBottom = parseFloat(cs.paddingBottom) || 0;
        paddingSnapshots.push({ key, paddingTop: pTop, paddingBottom: pBottom });

        // Check vertical padding retention (>= 85% of baseline)
        const base = basePads.find((b) => b.key === key);
        if (base) {
          if (
            (base.paddingTop > 0 && pTop < base.paddingTop * 0.85) ||
            (base.paddingBottom > 0 && pBottom < base.paddingBottom * 0.85)
          ) {
            violations.push({
              ruleId: 'RHYTHM_HIERARCHY_INVERTED',
              severity: 'warning',
              scenario: activeScenario,
              ...getMeta(card),
              measuredValue: `paddingTop=${pTop}px, paddingBottom=${pBottom}px (baseline ${base.paddingTop}px/${base.paddingBottom}px)`,
              expectedConstraint: 'vertical padding >= 85% of baseline under stress',
              suggestedFixHint:
                'Avoid fixed heights on containers that compress vertical padding when text wraps.',
            });
          }
        }
      }

      // Check g_inner <= g_outer + 1 across stacked sibling cards sharing the same parent
      if (cardNodes.length >= 2) {
        const byParent = new Map<Element, Element[]>();
        for (const card of cardNodes) {
          if (!card.parentElement) continue;
          const list = byParent.get(card.parentElement) ?? [];
          list.push(card);
          byParent.set(card.parentElement, list);
        }
        for (const siblings of byParent.values()) {
          if (siblings.length < 2) continue;
          const sorted = [...siblings].sort(
            (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
          );
          const outerGaps: number[] = [];
          for (let i = 1; i < sorted.length; i += 1) {
            const gap =
              sorted[i]!.getBoundingClientRect().top -
              sorted[i - 1]!.getBoundingClientRect().bottom;
            if (gap >= 0) outerGaps.push(gap);
          }
          if (outerGaps.length === 0) continue;
          const minOuterGap = Math.min(...outerGaps);

          for (const card of sorted) {
            const innerKids = Array.from(card.children)
              .filter(isVisible)
              .sort(
                (a, b) =>
                  a.getBoundingClientRect().top - b.getBoundingClientRect().top
              );
            for (let i = 1; i < innerKids.length; i += 1) {
              const gInner =
                innerKids[i]!.getBoundingClientRect().top -
                innerKids[i - 1]!.getBoundingClientRect().bottom;
              if (gInner > minOuterGap + 1) {
                violations.push({
                  ruleId: 'RHYTHM_HIERARCHY_INVERTED',
                  severity: 'warning',
                  scenario: activeScenario,
                  ...getMeta(card),
                  measuredValue: `g_inner=${gInner.toFixed(1)}px > g_outer=${minOuterGap.toFixed(1)}px`,
                  expectedConstraint: 'g_inner <= g_outer + 1px',
                  suggestedFixHint:
                    'Reduce inner gap inside card or increase outer separation between cards to maintain visual grouping hierarchy.',
                });
                break;
              }
            }
          }
        }
      }

      // ------------------------------------------------------------------
      // Rule 6: FIXED_FOOTER_OCCLUSION (blocker)
      // ------------------------------------------------------------------
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const fixedFooters = allElements.filter((el) => {
        const cs = window.getComputedStyle(el);
        if (cs.position !== 'fixed') return false;
        if (el.closest('[role="dialog"], [aria-modal="true"]')) {
          return false;
        }
        const r = el.getBoundingClientRect();
        // Exclude fullscreen modal backdrops, tall bottom sheets, and offscreen-below
        // hidden drawers (e.g. translateY(100%)). Real fixed footers/tabbars sit visibly
        // in the bottom band (<= 200px and <= 35% viewport height).
        return (
          r.top < viewportH &&
          r.bottom <= viewportH + 16 &&
          viewportH - r.bottom <= 48 &&
          r.height >= 24 &&
          r.height <= Math.min(200, viewportH * 0.35) &&
          r.top >= viewportH * 0.5 &&
          r.width >= viewportW * 0.5
        );
      });

      if (fixedFooters.length > 0) {
        window.scrollTo(0, document.documentElement.scrollHeight);
        let footerRect = fixedFooters[0]!.getBoundingClientRect();
        for (let i = 1; i < fixedFooters.length; i += 1) {
          const rect = fixedFooters[i]!.getBoundingClientRect();
          if (rect.top < footerRect.top) footerRect = rect;
        }

        // Find the bottom-most visible interactive, media, or text-bearing flow element outside fixed footers
        let lowestFlowEl: Element | null = null;
        let lowestBottom = -Infinity;

        for (const el of allElements) {
          if (fixedFooters.some((f) => f === el || f.contains(el))) continue;
          const cs = window.getComputedStyle(el);
          if (cs.position === 'fixed') continue;

          const isInteractive = el.matches('button, a, input, [role="button"]');
          const hasDirectText = Array.from(el.childNodes).some(
            (n) =>
              n.nodeType === Node.TEXT_NODE &&
              (n.nodeValue ?? '').trim().length > 0
          );
          const isContentMedia =
            el.matches('img, video, canvas, svg') &&
            cs.position !== 'absolute' &&
            cs.pointerEvents !== 'none' &&
            !el.closest('[aria-hidden="true"]');
          if (!isInteractive && !hasDirectText && !isContentMedia) continue;

          const r = el.getBoundingClientRect();
          if (r.height <= 0 || r.width <= 0) continue;
          if (
            isContentMedia &&
            !isInteractive &&
            !hasDirectText &&
            (r.width < 16 || r.height < 16)
          ) {
            continue;
          }

          let effectiveBottom = r.bottom;
          if (isContentMedia && !isInteractive && !hasDirectText) {
            let skipMedia = false;
            let visibleTop = r.top;
            let visibleBottom = r.bottom;
            let anc: Element | null = el.parentElement;
            while (anc && anc !== document.documentElement) {
              const ancCs = window.getComputedStyle(anc);
              if (
                ancCs.position === 'absolute' ||
                ancCs.position === 'fixed' ||
                ancCs.pointerEvents === 'none' ||
                parseFloat(ancCs.opacity) <= 0
              ) {
                skipMedia = true;
                break;
              }
              if (
                anc !== document.body &&
                (ancCs.overflowY === 'hidden' ||
                  ancCs.overflowY === 'clip' ||
                  ancCs.overflowY === 'auto' ||
                  ancCs.overflowY === 'scroll')
              ) {
                const ancRect = anc.getBoundingClientRect();
                visibleTop = Math.max(visibleTop, ancRect.top);
                visibleBottom = Math.min(visibleBottom, ancRect.bottom);
              }
              anc = anc.parentElement;
            }
            if (skipMedia || visibleBottom <= visibleTop) continue;
            effectiveBottom = visibleBottom;
          }

          if (effectiveBottom > lowestBottom) {
            lowestBottom = effectiveBottom;
            lowestFlowEl = el;
          }
        }

        if (lowestFlowEl && lowestBottom > footerRect.top + 1) {
          violations.push({
            ruleId: 'FIXED_FOOTER_OCCLUSION',
            severity: 'blocker',
            scenario: activeScenario,
            ...getMeta(lowestFlowEl),
            measuredValue: `lastFlowBottom=${lowestBottom.toFixed(1)}px > footerTop=${footerRect.top.toFixed(1)}px`,
            expectedConstraint: 'M_bottom <= Footer_top + 1px after scrolling to page bottom',
            suggestedFixHint: `Increase root container bottom padding to at least ${Math.ceil(footerRect.height + 16)}px + env(safe-area-inset-bottom).`,
          });
        }
        window.scrollTo(0, 0);
      }

      // ------------------------------------------------------------------
      // Rule 7: TOUCH_TARGET_UNDERSIZED (warning)
      // ------------------------------------------------------------------
      const interactiveEls = allElements.filter((el) =>
        el.matches('button, a, input, [role="button"]')
      );
      for (const el of interactiveEls) {
        const cs = window.getComputedStyle(el);
        // Exempt compact inline text anchors (not icon buttons)
        if (
          el.tagName === 'A' &&
          cs.display === 'inline' &&
          !el.querySelector('svg, img')
        ) {
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width < 44 && r.height < 44) {
          violations.push({
            ruleId: 'TOUCH_TARGET_UNDERSIZED',
            severity: 'warning',
            scenario: activeScenario,
            ...getMeta(el),
            measuredValue: `${Math.round(r.width)}x${Math.round(r.height)}pt`,
            expectedConstraint: 'min touch target >= 44x44pt',
            suggestedFixHint:
              'Expand interactive hit-area to at least 44x44pt via min-width/min-height or invisible padding.',
          });
        }
      }

      return { violations, paddingSnapshots };
    },
    { activeScenario: scenario, basePads: [...baselinePaddings] }
  );

  return {
    scenario,
    violations: rawResult.violations.map((v) => InvariantViolationSchema.parse(v)),
    paddingSnapshots: rawResult.paddingSnapshots,
  };
}
