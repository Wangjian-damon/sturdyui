import type { Page } from 'playwright';
import {
  AestheticCraftAuditSummarySchema,
  AestheticProfileSchema,
  type AestheticCraftAuditSummary,
  type AestheticProfile,
  type InvariantViolation,
} from '@sturdyui/protocol';

export interface AestheticAuditOptions {
  profile: AestheticProfile;
  /** Escalate aesthetic craft warnings to blockers when true (default: false; severe breaches still warn/block proportionally) */
  strictMode?: boolean;
}

export interface AestheticAuditResult {
  summary: AestheticCraftAuditSummary;
  violations: InvariantViolation[];
}

interface RawAestheticEvalResult {
  accentAreaPct: number;
  maxObservedCardNesting: number;
  observedDisplayToBodyRatio?: number;
  maxObservedNonPillRadiusPt: number;
  nonTabularNumericCount: number;
  emojiIconCount: number;
  findings: Array<{
    ruleKey: string;
    severity: 'blocker' | 'warning';
    selector?: string;
    sourceLoc?: string;
    boxPt?: { x: number; y: number; width: number; height: number };
    measuredValue: string;
    expectedConstraint: string;
    suggestedFixHint: string;
  }>;
}

/**
 * Gate L1.6 — Contract-Driven Aesthetic Craft Auditor.
 * Never enforces a hardcoded personal house style: every deterministic DOM/CSS check
 * measures the live rendered page strictly against the project's own 6-axis `AestheticProfile`.
 */
export async function auditAestheticCraftRuntime(
  page: Page,
  options: AestheticAuditOptions
): Promise<AestheticAuditResult> {
  const profile = AestheticProfileSchema.parse(options.profile);
  const strictMode = options.strictMode ?? false;

  const evalRes = await page.evaluate(
    ({ prof, strict }) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const viewportArea = vw * vh;
      const scrollX = window.scrollX || 0;
      const scrollY = window.scrollY || 0;

      let colorCtx: CanvasRenderingContext2D | null = null;
      const parseRgba = (
        raw: string | null | undefined
      ): { r: number; g: number; b: number; a: number } | null => {
        if (!raw || raw === 'transparent') return null;
        const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(
          raw
        );
        if (m) {
          return {
            r: Number(m[1]),
            g: Number(m[2]),
            b: Number(m[3]),
            a: m[4] !== undefined ? Number(m[4]) : 1,
          };
        }
        // CSS Color 4 fallback (e.g. oklch(...), color(srgb ...)) via 1x1 canvas
        try {
          if (!colorCtx) {
            const c = document.createElement('canvas');
            c.width = 1;
            c.height = 1;
            colorCtx = c.getContext('2d', { willReadFrequently: true });
          }
          if (!colorCtx) return null;
          colorCtx.clearRect(0, 0, 1, 1);
          colorCtx.fillStyle = 'rgba(0, 0, 0, 0)';
          colorCtx.fillStyle = raw;
          colorCtx.fillRect(0, 0, 1, 1);
          const d = colorCtx.getImageData(0, 0, 1, 1).data;
          return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 };
        } catch {
          return null;
        }
      };

      const rgbSat = (c: { r: number; g: number; b: number }): number => {
        const rn = c.r / 255;
        const gn = c.g / 255;
        const bn = c.b / 255;
        const mx = Math.max(rn, gn, bn);
        const mn = Math.min(rn, gn, bn);
        return mx === 0 ? 0 : (mx - mn) / mx;
      };

      const rgbDist = (
        a: { r: number; g: number; b: number },
        b: { r: number; g: number; b: number }
      ): number => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

      const getEffectiveBg = (
        el: Element | null
      ): { r: number; g: number; b: number; a: number } => {
        let cur: Element | null = el;
        while (cur) {
          const c = parseRgba(getComputedStyle(cur).backgroundColor);
          if (c && c.a >= 0.25) return c;
          cur = cur.parentElement;
        }
        return { r: 255, g: 255, b: 255, a: 1 };
      };

      const getMeta = (el: Element) => {
        const rect = el.getBoundingClientRect();
        const tag = el.tagName.toLowerCase();
        const id = el.getAttribute('id');
        const cls =
          typeof (el as HTMLElement).className === 'string'
            ? (el as HTMLElement).className
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .join('.')
            : '';
        const selector = id ? `${tag}#${id}` : cls ? `${tag}.${cls}` : tag;
        let loc: string | undefined;
        let cur: Element | null = el;
        while (cur && !loc) {
          loc = cur.getAttribute('data-sturdy-loc') ?? undefined;
          cur = cur.parentElement;
        }
        const boxPt =
          rect.width > 0 && rect.height > 0
            ? {
                x: Number((rect.left + scrollX).toFixed(2)),
                y: Number((rect.top + scrollY).toFixed(2)),
                width: Number(rect.width.toFixed(2)),
                height: Number(rect.height.toFixed(2)),
              }
            : undefined;
        return { selector, sourceLoc: loc, boxPt };
      };

      const isVisible = (el: Element, cs: CSSStyleDeclaration, r: DOMRect): boolean => {
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          Number.parseFloat(cs.opacity) <= 0.05
        ) {
          return false;
        }
        return r.width >= 2 && r.height >= 2;
      };

      const allElements = Array.from(document.querySelectorAll('body *')).slice(0, 800);

      // 1. Detect explicit card-like containers & compute nesting depth
      const isCardContainer = (el: Element, cs: CSSStyleDeclaration, r: DOMRect): boolean => {
        const tag = el.tagName.toLowerCase();
        if (
          tag === 'main' ||
          tag === 'header' ||
          tag === 'footer' ||
          tag === 'nav' ||
          tag === 'button' ||
          tag === 'a' ||
          tag === 'input' ||
          tag === 'select' ||
          tag === 'textarea' ||
          tag === 'svg' ||
          tag === 'img' ||
          tag === 'canvas' ||
          tag === 'video' ||
          Boolean(el.closest('svg'))
        ) {
          return false;
        }
        if (r.width < 110 || r.height < 48 || r.width >= vw * 0.99) return false;
        const hasEdge = (wStr: string, style: string, colStr: string): boolean => {
          const w = Number.parseFloat(wStr) || 0;
          if (w < 0.5 || style === 'none') return false;
          const col = parseRgba(colStr);
          return Boolean(col && col.a >= 0.05);
        };
        const hasHBorder =
          hasEdge(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor) ||
          hasEdge(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor);
        const hasVBorder =
          hasEdge(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor) ||
          hasEdge(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor);
        // Require BOTH horizontal and vertical visible edges so single-side hairline row dividers are never flagged as nested cards
        const hasVisibleBorder = hasHBorder && hasVBorder;
        const hasShadow = Boolean(cs.boxShadow && cs.boxShadow !== 'none');
        const bg = parseRgba(cs.backgroundColor);
        const parentBg = getEffectiveBg(el.parentElement);
        const hasDistinctBg = Boolean(bg && bg.a >= 0.35 && rgbDist(bg, parentBg) >= 12);
        const hasRadius = (Number.parseFloat(cs.borderTopLeftRadius) || 0) >= 2;
        return hasVisibleBorder || hasShadow || (hasDistinctBg && hasRadius);
      };

      const cardSet = new Set<Element>();
      const visibleEntries: Array<{ el: Element; cs: CSSStyleDeclaration; r: DOMRect }> = [];
      for (const el of allElements) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (!isVisible(el, cs, r)) continue;
        visibleEntries.push({ el, cs, r });
        if (isCardContainer(el, cs, r)) {
          cardSet.add(el);
        }
      }

      let maxObservedCardNesting = 0;
      let deepestCardEl: Element | undefined;
      for (const cardEl of cardSet) {
        let depth = 1;
        let p = cardEl.parentElement;
        while (p) {
          if (cardSet.has(p)) depth += 1;
          p = p.parentElement;
        }
        if (depth > maxObservedCardNesting) {
          maxObservedCardNesting = depth;
          deepestCardEl = cardEl;
        }
      }

      // 2. Measure chromatic accent painted area within viewport
      const paintedAccentEls = new Set<Element>();
      let accentPaintedArea = 0;
      let largestAccentEl: Element | undefined;
      let largestAccentArea = 0;

      for (const { el, cs, r } of visibleEntries) {
        const tag = el.tagName.toLowerCase();
        if (tag === 'img' || tag === 'svg' || tag === 'video' || tag === 'canvas') continue;
        // Skip descendants of an already-counted chromatic surface to avoid double counting
        let ancestorCounted = false;
        let p = el.parentElement;
        while (p) {
          if (paintedAccentEls.has(p)) {
            ancestorCounted = true;
            break;
          }
          p = p.parentElement;
        }
        if (ancestorCounted) continue;

        const bg = parseRgba(cs.backgroundColor);
        if (!bg || bg.a < 0.35) continue;
        const sat = rgbSat(bg);
        if (sat < 0.34) continue;

        // Compute visible intersection with viewport
        const ix1 = Math.max(0, r.left);
        const iy1 = Math.max(0, r.top);
        const ix2 = Math.min(vw, r.right);
        const iy2 = Math.min(vh, r.bottom);
        if (ix2 <= ix1 || iy2 <= iy1) continue;
        const visArea = (ix2 - ix1) * (iy2 - iy1);
        if (visArea < 64) continue;

        paintedAccentEls.add(el);
        accentPaintedArea += visArea;
        if (visArea > largestAccentArea) {
          largestAccentArea = visArea;
          largestAccentEl = el;
        }
      }
      const accentAreaPct = Number(
        Math.min(100, (accentPaintedArea / viewportArea) * 100).toFixed(1)
      );

      // 3. Measure Display / Body typography ratio
      let largestHeadingPx = 0;
      let primaryHeadingEl: Element | undefined;
      const bodySizes: number[] = [];

      for (const { el, cs } of visibleEntries) {
        const text = (el.textContent ?? '').trim();
        if (!text) continue;
        const fs = Number.parseFloat(cs.fontSize);
        if (!Number.isFinite(fs) || fs <= 0) continue;

        if (el.matches('h1, h2, [role="heading"]')) {
          if (fs > largestHeadingPx) {
            largestHeadingPx = fs;
            primaryHeadingEl = el;
          }
        } else if (
          el.children.length === 0 &&
          text.length >= 12 &&
          !el.matches('button, code, pre, script, style')
        ) {
          bodySizes.push(fs);
        }
      }

      bodySizes.sort((a, b) => a - b);
      const medianBodyPx =
        bodySizes.length > 0 ? bodySizes[Math.floor(bodySizes.length / 2)] : undefined;
      const observedDisplayToBodyRatio =
        largestHeadingPx > 0 && medianBodyPx && medianBodyPx > 0
          ? Number((largestHeadingPx / medianBodyPx).toFixed(2))
          : undefined;

      // 4. Measure non-pill corner radius grammar compliance
      let maxObservedNonPillRadiusPt = 0;
      let radiusOffenderEl: Element | undefined;
      const strictSharp = prof.geometryGrammar === 'sharp-swiss' && prof.maxRadiusPt <= 4;

      for (const { el, cs, r } of visibleEntries) {
        if (r.width < 28 || r.height < 24) continue;
        const rad = Number.parseFloat(cs.borderTopLeftRadius);
        if (!Number.isFinite(rad) || rad <= 0) continue;
        const halfMin = Math.min(r.width, r.height) * 0.45;
        const isPillOrCircle = rad >= halfMin;
        if (isPillOrCircle && !strictSharp) continue;

        if (rad > maxObservedNonPillRadiusPt) {
          maxObservedNonPillRadiusPt = Number(rad.toFixed(1));
          radiusOffenderEl = el;
        }
      }

      // 5. Tabular numbers check on formatted KPI / currency figures
      let nonTabularNumericCount = 0;
      let firstNonTabularEl: Element | undefined;
      const numericMetricRe =
        /^(?:[$€£¥]\s*[+-]?\d[\d,.]*(?:\/[a-z]+)?|[+-]?\d[\d,.]*\s*(?:%|ms|px|pt|kW|kWh|GB|MB))$/i;

      if (prof.requireTabularNums) {
        for (const { el, cs } of visibleEntries) {
          if (el.children.length > 0) continue;
          const text = (el.textContent ?? '').trim();
          if (!text || text.length > 24 || !numericMetricRe.test(text)) continue;
          const fvn = (cs.fontVariantNumeric ?? '').toLowerCase();
          const ffs = (cs.fontFeatureSettings ?? '').toLowerCase();
          const ff = (cs.fontFamily ?? '').toLowerCase();
          const hasTabular =
            fvn.includes('tabular-nums') ||
            ffs.includes('tnum') ||
            ff.includes('mono') ||
            ff.includes('menlo') ||
            ff.includes('consolas');
          if (!hasTabular) {
            nonTabularNumericCount += 1;
            if (!firstNonTabularEl) firstNonTabularEl = el;
          }
        }
      }

      // 6. Banned decorative emoji in UI chrome
      let emojiIconCount = 0;
      let firstEmojiEl: Element | undefined;
      const banEmoji = prof.bannedPatterns.includes('emoji-as-ui-icon');
      // Matches true color emoji presentation & VS16 emoji sequences while excluding plain UI arrows/symbols (↗, ©, ®, ™, ▶, ★)
      const emojiRe = /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u;

      if (banEmoji) {
        for (const { el } of visibleEntries) {
          if (
            !el.matches(
              'button, a, h1, h2, h3, nav, [role="tab"], [class*="badge" i], [class*="pill" i]'
            )
          ) {
            continue;
          }
          const directText = Array.from(el.childNodes)
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent ?? '')
            .join('');
          if (emojiRe.test(directText)) {
            emojiIconCount += 1;
            if (!firstEmojiEl) firstEmojiEl = el;
          }
        }
      }

      const findings: RawAestheticEvalResult['findings'] = [];

      if (maxObservedCardNesting > prof.maxCardNestingDepth && deepestCardEl) {
        const meta = getMeta(deepestCardEl);
        findings.push({
          ruleKey: 'card-nesting-overflow',
          severity:
            strict || maxObservedCardNesting >= prof.maxCardNestingDepth + 2
              ? 'blocker'
              : 'warning',
          ...meta,
          measuredValue: `card-nesting-overflow: nested container depth=${maxObservedCardNesting}`,
          expectedConstraint: `maxCardNestingDepth <= ${prof.maxCardNestingDepth} (${prof.surfaceCraft})`,
          suggestedFixHint:
            'Flatten nested bordered/shadowed cards; group inner rows using spacing and hairline dividers instead of card-inside-card boxes.',
        });
      }

      if (accentAreaPct > prof.maxAccentAreaPct && largestAccentEl) {
        const meta = getMeta(largestAccentEl);
        findings.push({
          ruleKey: 'accent-area-overbudget',
          severity:
            strict || accentAreaPct > prof.maxAccentAreaPct * 2
              ? 'blocker'
              : 'warning',
          ...meta,
          measuredValue: `accent-area-overbudget: chromatic accent covers ${accentAreaPct}% of viewport`,
          expectedConstraint: `maxAccentAreaPct <= ${prof.maxAccentAreaPct}% (${prof.colorStrategy})`,
          suggestedFixHint:
            'Reserve chromatic accent fills for primary CTAs and focal highlights; switch secondary surfaces to neutral canvas/hairline tokens.',
        });
      }

      if (
        observedDisplayToBodyRatio !== undefined &&
        observedDisplayToBodyRatio < prof.minDisplayToBodyRatio - 0.05 &&
        primaryHeadingEl
      ) {
        const meta = getMeta(primaryHeadingEl);
        findings.push({
          ruleKey: 'timid-display-scale',
          severity: strict ? 'blocker' : 'warning',
          ...meta,
          measuredValue: `timid-display-scale: heading/body ratio=${observedDisplayToBodyRatio}x (${largestHeadingPx}px / ${medianBodyPx}px)`,
          expectedConstraint: `minDisplayToBodyRatio >= ${prof.minDisplayToBodyRatio}x`,
          suggestedFixHint: `Increase primary display heading size (with tight tracking ${prof.displayTrackingEm}em) to establish clear typographic hierarchy.`,
        });
      }

      if (maxObservedNonPillRadiusPt > prof.maxRadiusPt + 2 && radiusOffenderEl) {
        const meta = getMeta(radiusOffenderEl);
        findings.push({
          ruleKey: 'radius-grammar-mismatch',
          severity: strict ? 'blocker' : 'warning',
          ...meta,
          measuredValue: `radius-grammar-mismatch: non-pill border-radius=${maxObservedNonPillRadiusPt}pt`,
          expectedConstraint: `maxRadiusPt <= ${prof.maxRadiusPt}pt (${prof.geometryGrammar})`,
          suggestedFixHint: `Align container/control border-radius to <= ${prof.maxRadiusPt}pt to match the locked ${prof.geometryGrammar} geometry grammar.`,
        });
      }

      if (nonTabularNumericCount > 0 && firstNonTabularEl) {
        const meta = getMeta(firstNonTabularEl);
        findings.push({
          ruleKey: 'missing-tabular-nums',
          severity: 'warning',
          ...meta,
          measuredValue: `missing-tabular-nums: ${nonTabularNumericCount} metric figure(s) lack tabular-nums`,
          expectedConstraint: 'font-variant-numeric: tabular-nums on KPI/currency numbers',
          suggestedFixHint:
            'Add `font-variant-numeric: tabular-nums;` (or use the mono font token) on KPI and price displays so digits align cleanly.',
        });
      }

      if (emojiIconCount > 0 && firstEmojiEl) {
        const meta = getMeta(firstEmojiEl);
        findings.push({
          ruleKey: 'banned-emoji-icon',
          severity: strict ? 'blocker' : 'warning',
          ...meta,
          measuredValue: `banned-emoji-icon: ${emojiIconCount} UI chrome element(s) use raw emoji`,
          expectedConstraint: 'bannedPatterns forbids emoji-as-ui-icon',
          suggestedFixHint:
            'Replace raw Unicode emoji in buttons/headings/tabs with crisp Lucide or system geometric SVG icons.',
        });
      }

      return {
        accentAreaPct,
        maxObservedCardNesting,
        ...(observedDisplayToBodyRatio !== undefined
          ? { observedDisplayToBodyRatio }
          : {}),
        maxObservedNonPillRadiusPt,
        nonTabularNumericCount,
        emojiIconCount,
        findings,
      } satisfies RawAestheticEvalResult;
    },
    { prof: profile, strict: strictMode }
  );

  const violations: InvariantViolation[] = evalRes.findings.map((f) => ({
    ruleId: 'AESTHETIC_CRAFT_VIOLATION',
    severity: f.severity,
    scenario: 'BASELINE',
    ...(f.selector ? { selector: f.selector } : {}),
    ...(f.sourceLoc ? { sourceLoc: f.sourceLoc } : {}),
    ...(f.boxPt ? { boxPt: f.boxPt } : {}),
    measuredValue: f.measuredValue,
    expectedConstraint: f.expectedConstraint,
    suggestedFixHint: f.suggestedFixHint,
  }));

  const blockerCount = violations.filter((v) => v.severity === 'blocker').length;
  const warningCount = violations.filter((v) => v.severity === 'warning').length;
  const craftScore = Math.max(0, 100 - blockerCount * 20 - warningCount * 8);
  const passed = blockerCount === 0 && (!strictMode || warningCount === 0);

  const summary = AestheticCraftAuditSummarySchema.parse({
    enabled: true,
    ...(profile.presetId ? { presetId: profile.presetId } : {}),
    craftScore,
    passed,
    violationCount: violations.length,
    blockerCount,
    warningCount,
    metrics: {
      accentAreaPct: evalRes.accentAreaPct,
      maxObservedCardNesting: evalRes.maxObservedCardNesting,
      ...(evalRes.observedDisplayToBodyRatio !== undefined
        ? { observedDisplayToBodyRatio: evalRes.observedDisplayToBodyRatio }
        : {}),
      maxObservedNonPillRadiusPt: evalRes.maxObservedNonPillRadiusPt,
      nonTabularNumericCount: evalRes.nonTabularNumericCount,
      emojiIconCount: evalRes.emojiIconCount,
    },
    rulesTriggered: [...new Set(evalRes.findings.map((f) => f.ruleKey))],
  });

  return { summary, violations };
}
