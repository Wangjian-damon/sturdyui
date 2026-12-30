import { posix } from 'node:path';
import * as babel from '@babel/core';
import * as t from '@babel/types';
import {
  InvariantViolationSchema,
  MotionCraftAuditSummarySchema,
  type InvariantViolation,
  type MotionContract,
  type MotionCraftAuditSummary,
} from '@sturdyui/protocol';

export interface MotionAuditFile {
  relativePath: string;
  content: string;
}

export interface MotionCraftAuditOptions {
  /** Optional parsed MOTION.md contract; overrides max duration threshold (default 450ms). */
  motionContract?: MotionContract;
  /** Explicit max allowed routine UI transition duration in ms (overrides motionContract.tempoMs.max). */
  maxTransitionDurationMs?: number;
  /** Whether to check unscoped `:hover` outside `@media (hover: hover)` (default: true). */
  checkUnscopedHover?: boolean;
}

export interface MotionCraftAuditResult {
  summary: MotionCraftAuditSummary;
  violations: InvariantViolation[];
}

type MotionRuleCode =
  | 'no-transition-all'
  | 'no-layout-transition'
  | 'no-scale-zero'
  | 'no-ease-in-enter'
  | 'no-linear-ui-motion'
  | 'no-unscoped-hover'
  | 'no-outline-none'
  | 'require-reduced-motion'
  | 'max-ui-duration'
  | 'truncate-needs-min-w-0'
  | 'no-touchmove-setdata'
  | 'no-will-change-abuse'
  | 'no-hard-cut-overlay'
  | 'no-raf-layout-thrash'
  | 'no-raf-layout-write';

interface ParsedCssDeclaration {
  property: string;
  value: string;
  line: number;
}

interface ParsedCssBlock {
  selector: string;
  resolvedSelector: string;
  selectorLine: number;
  isAtRule: boolean;
  inHoverMedia: boolean;
  inReducedMotionMedia: boolean;
  inNoPreferenceMedia: boolean;
  inKeyframes: boolean;
  declarations: ParsedCssDeclaration[];
}

const STYLESHEET_RE = /\.(css|less|scss|sass|wxss|acss)$/i;
const MARKUP_RE = /\.(tsx|jsx|ts|js|vue|html|htm)$/i;
const JS_TS_RE = /\.(tsx|jsx|ts|js)$/i;

const LAYOUT_PROP_NAMES = new Set([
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

const CAMEL_LAYOUT_PROP_RE =
  /\b(width|height|top|left|right|bottom|margin|marginTop|marginRight|marginBottom|marginLeft|padding|paddingTop|paddingRight|paddingBottom|paddingLeft)\s*:/;

function normalizePosixPath(relPath: string): string {
  return posix.normalize(relPath.replace(/\\/g, '/')).replace(/^\.\//, '');
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text[i] === '\n') line += 1;
  }
  return line;
}

/**
 * Strips CSS/LESS/SCSS comments while preserving newline count so reported lines stay exact.
 */
function stripCssCommentsPreserveLines(
  content: string,
  allowLineComments: boolean
): string {
  let out = '';
  let i = 0;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  while (i < content.length) {
    const ch = content[i]!;
    const next = content[i + 1];

    if (quote) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '(') {
      parenDepth += 1;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      const end = content.indexOf('*/', i + 2);
      const stop = end === -1 ? content.length : end + 2;
      for (let k = i; k < stop; k += 1) {
        out += content[k] === '\n' ? '\n' : ' ';
      }
      i = stop;
      continue;
    }

    if (allowLineComments && parenDepth === 0 && ch === '/' && next === '/') {
      let end = content.indexOf('\n', i + 2);
      if (end === -1) end = content.length;
      out += ' '.repeat(end - i);
      i = end;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Strips HTML comments (`<!-- ... -->`) and JSX/block comments (`{/* ... *\/}`, `/* ... *\/`)
 * without letting English apostrophes inside JSX text (`Don't`) corrupt quote state.
 */
function stripMarkupCommentsPreserveLines(content: string): string {
  return content
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i]!;
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function resolveNestedSelector(parent: string, child: string): string {
  if (!parent || parent.startsWith('@')) return child;
  const parentParts = splitSelectorList(parent);
  const childParts = splitSelectorList(child);
  const combined: string[] = [];
  for (const p of parentParts) {
    for (const c of childParts) {
      combined.push(c.includes('&') ? c.replace(/&/g, p) : `${p} ${c}`);
    }
  }
  return combined.join(', ');
}

/**
 * Brace-aware CSS / LESS / SCSS block and multi-line declaration parser with exact 1-based lines
 * and accurate nested `@media` / `@keyframes` / parent-selector context.
 */
function parseStylesheetBlocks(
  rawCss: string,
  allowLineComments: boolean
): ParsedCssBlock[] {
  const css = stripCssCommentsPreserveLines(rawCss, allowLineComments);
  const blocks: ParsedCssBlock[] = [];
  const stack: ParsedCssBlock[] = [];

  let line = 1;
  let tokenBuf = '';
  let tokenStartLine = 1;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  const flushDeclaration = () => {
    const raw = tokenBuf.trim();
    const startLine = tokenStartLine;
    tokenBuf = '';
    if (!raw || stack.length === 0) return;
    const colonIdx = raw.indexOf(':');
    if (colonIdx <= 0) return;
    const property = raw.slice(0, colonIdx).trim();
    const value = raw.slice(colonIdx + 1).trim();
    // Ignore CSS custom property declarations (`--foo: ...`) and preprocessor vars (`@foo:`, `$foo:`)
    if (
      !property ||
      !value ||
      property.startsWith('--') ||
      property.startsWith('@') ||
      property.startsWith('$')
    ) {
      return;
    }
    stack[stack.length - 1]!.declarations.push({
      property: property.toLowerCase(),
      value,
      line: startLine,
    });
  };

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i]!;
    const next = css[i + 1];

    if (ch === '\n') {
      line += 1;
      if (tokenBuf.length > 0) tokenBuf += '\n';
      continue;
    }

    if (quote) {
      tokenBuf += ch;
      if (ch === '\\' && next !== undefined) {
        tokenBuf += next;
        i += 1;
        if (next === '\n') line += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (tokenBuf.trim().length === 0) tokenStartLine = line;
      quote = ch;
      tokenBuf += ch;
      continue;
    }

    if (ch === '(') {
      if (tokenBuf.trim().length === 0) tokenStartLine = line;
      parenDepth += 1;
      tokenBuf += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      tokenBuf += ch;
      continue;
    }

    // Skip LESS `@{var}` / SCSS `#{$var}` interpolation braces
    if (
      (ch === '@' || ch === '#') &&
      next === '{' &&
      parenDepth === 0
    ) {
      if (tokenBuf.trim().length === 0) tokenStartLine = line;
      const closeIdx = css.indexOf('}', i + 2);
      if (closeIdx !== -1) {
        const segment = css.slice(i, closeIdx + 1);
        for (const sc of segment) {
          if (sc === '\n') line += 1;
        }
        tokenBuf += segment;
        i = closeIdx;
        continue;
      }
    }

    if (ch === '{' && parenDepth === 0) {
      const selector = tokenBuf.trim().replace(/\s+/g, ' ');
      const selLine = tokenStartLine;
      tokenBuf = '';

      const parent = stack[stack.length - 1];
      const isAtRule = selector.startsWith('@');
      const isHoverMedia =
        isAtRule && /^@media\b/i.test(selector) && /hover\s*:\s*hover/i.test(selector);
      const isReducedMedia =
        isAtRule &&
        /^@media\b/i.test(selector) &&
        /prefers-reduced-motion\s*:\s*reduce/i.test(selector);
      const isNoPrefMedia =
        isAtRule &&
        /^@media\b/i.test(selector) &&
        /prefers-reduced-motion\s*:\s*no-preference/i.test(selector);
      const isKeyframes = isAtRule && /^@(?:-[a-z]+-)?keyframes\b/i.test(selector);

      const resolvedSelector = isAtRule
        ? selector
        : resolveNestedSelector(parent?.resolvedSelector ?? '', selector);

      const block: ParsedCssBlock = {
        selector,
        resolvedSelector,
        selectorLine: selLine,
        isAtRule,
        inHoverMedia: Boolean(parent?.inHoverMedia) || isHoverMedia,
        inReducedMotionMedia: Boolean(parent?.inReducedMotionMedia) || isReducedMedia,
        inNoPreferenceMedia: Boolean(parent?.inNoPreferenceMedia) || isNoPrefMedia,
        inKeyframes: Boolean(parent?.inKeyframes) || isKeyframes,
        declarations: [],
      };
      blocks.push(block);
      stack.push(block);
      continue;
    }

    if (ch === ';' && parenDepth === 0) {
      flushDeclaration();
      continue;
    }

    if (ch === '}' && parenDepth === 0) {
      flushDeclaration();
      stack.pop();
      continue;
    }

    if (tokenBuf.trim().length === 0 && !/\s/.test(ch)) {
      tokenStartLine = line;
    }
    tokenBuf += ch;
  }

  return blocks;
}

function splitTopLevelCommas(value: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let parenDepth = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]!;
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    if (ch === ',' && parenDepth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function extractDurationsMs(value: string): number[] {
  const results: number[] = [];
  const re = /(?:^|[\s,])(\d+(?:\.\d+)?)(ms|s)(?=[\s,;!]|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    const num = Number(m[1]);
    const unit = m[2]!.toLowerCase();
    if (Number.isFinite(num)) {
      results.push(unit === 's' ? num * 1000 : num);
    }
  }
  return results;
}

function extractStyleBlocksFromMarkup(
  content: string
): Array<{ css: string; startLineOffset: number; startIdx: number; endIdx: number }> {
  const blocks: Array<{
    css: string;
    startLineOffset: number;
    startIdx: number;
    endIdx: number;
  }> = [];
  const styleTagRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = styleTagRe.exec(content)) !== null) {
    const body = match[1] ?? '';
    const tagOpenEnd = match.index + match[0].indexOf('>') + 1;
    blocks.push({
      css: body,
      startLineOffset: lineNumberAt(content, tagOpenEnd) - 1,
      startIdx: match.index,
      endIdx: match.index + match[0].length,
    });
  }
  return blocks;
}

function extractScriptBlocksFromVue(
  content: string
): Array<{ code: string; startLineOffset: number }> {
  const blocks: Array<{ code: string; startLineOffset: number }> = [];
  const scriptTagRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptTagRe.exec(content)) !== null) {
    const body = match[1] ?? '';
    const tagOpenEnd = match.index + match[0].indexOf('>') + 1;
    blocks.push({
      code: body,
      startLineOffset: lineNumberAt(content, tagOpenEnd) - 1,
    });
  }
  return blocks;
}

interface AuditRecorder {
  add(params: {
    code: MotionRuleCode;
    severity: 'blocker' | 'warning';
    sourceLoc: string;
    selector?: string;
    measuredValue: string;
    expectedConstraint: string;
    suggestedFixHint: string;
  }): void;
}

/**
 * Detects whether a parsed stylesheet batch includes a genuine universal
 * `@media (prefers-reduced-motion: reduce)` rule targeting `*` (not an unrelated `*` elsewhere).
 */
function hasUniversalReducedMotionInBlocks(blocks: readonly ParsedCssBlock[]): boolean {
  return blocks.some((b) => {
    if (b.isAtRule || !b.inReducedMotionMedia) return false;
    const targetsUniversal = splitSelectorList(b.resolvedSelector).some((sel) =>
      /^\*(?:::(?:before|after))?$/i.test(sel.trim())
    );
    if (!targetsUniversal) return false;
    return b.declarations.some(
      (d) =>
        d.property === 'transition-duration' ||
        d.property === 'animation-duration' ||
        d.property === 'transition' ||
        d.property === 'animation'
    );
  });
}

function auditStylesheetBlocks(
  blocks: readonly ParsedCssBlock[],
  relPath: string,
  lineOffset: number,
  options: {
    maxDurationMs: number;
    checkUnscopedHover: boolean;
    hasBatchGlobalReducedMotion: boolean;
  },
  recorder: AuditRecorder
): void {
  let hasActiveMotionOutsideNoPref = false;
  const hasLocalReducedMotion = blocks.some(
    (b) =>
      b.isAtRule &&
      /^@media\b/i.test(b.selector) &&
      /prefers-reduced-motion\s*:\s*reduce/i.test(b.selector)
  );
  const hasReducedMotion = options.hasBatchGlobalReducedMotion || hasLocalReducedMotion;
  const hasFocusVisible = blocks.some(
    (b) => !b.isAtRule && /:focus-visible\b/i.test(b.resolvedSelector)
  );

  for (const block of blocks) {
    const blockLine = lineOffset + block.selectorLine;

    // 1. Keyframes counts as motion only if outside reduced-motion & no-preference guards
    if (block.inKeyframes && block.isAtRule && !block.inReducedMotionMedia && !block.inNoPreferenceMedia) {
      hasActiveMotionOutsideNoPref = true;
    }

    if (block.isAtRule) continue;

    // 2. Unscoped :hover check (skip inside @media (hover: hover) or reduced-motion)
    if (
      options.checkUnscopedHover &&
      !block.inHoverMedia &&
      !block.inReducedMotionMedia &&
      !block.inKeyframes &&
      /:hover\b/i.test(block.resolvedSelector)
    ) {
      recorder.add({
        code: 'no-unscoped-hover',
        severity: 'warning',
        sourceLoc: `${relPath}:${blockLine}`,
        selector: block.resolvedSelector,
        measuredValue: `[no-unscoped-hover] Bare :hover selector "${block.resolvedSelector.slice(0, 80)}"`,
        expectedConstraint:
          'Wrap :hover rules inside @media (hover: hover) to prevent iOS/touch sticky hover states',
        suggestedFixHint:
          'Move the :hover block inside `@media (hover: hover) { ... }` (MOTION.md Law 3).',
      });
    }

    const isExitSelector = /(?:exit|leave|close|closing|dismiss|out)\b/i.test(
      block.resolvedSelector
    );

    for (const decl of block.declarations) {
      const loc = `${relPath}:${lineOffset + decl.line}`;
      const val = decl.value;

      // 3. transition / transition-property / transition-duration
      if (
        (decl.property === 'transition' || decl.property === 'transition-property') &&
        !block.inReducedMotionMedia
      ) {
        const isNone = /^none(?:\s+!important)?$/i.test(val);
        if (!isNone) {
          const segments = splitTopLevelCommas(val);
          const allDurations =
            decl.property === 'transition' ? extractDurationsMs(val) : [];
          const isExplicitZeroOnly =
            decl.property === 'transition' &&
            allDurations.length > 0 &&
            allDurations.every((d) => d === 0);

          if (!isExplicitZeroOnly && !block.inNoPreferenceMedia) {
            hasActiveMotionOutsideNoPref = true;
          }

          for (const seg of segments) {
            const tokens = seg
              .split(/\s+/)
              .map((tok) => tok.replace(/!important$/i, '').toLowerCase())
              .filter(Boolean);
            if (tokens.includes('all')) {
              recorder.add({
                code: 'no-transition-all',
                severity: 'warning',
                sourceLoc: loc,
                selector: block.resolvedSelector,
                measuredValue: `[no-transition-all] ${decl.property}: ${seg.slice(0, 80)}`,
                expectedConstraint:
                  'Explicitly transition compositor properties (transform, opacity) or color tokens',
                suggestedFixHint:
                  'Replace `transition: all` with explicit properties like `transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out`.',
              });
            }

            const matchedLayoutProp = tokens.find((tok) => LAYOUT_PROP_NAMES.has(tok));
            if (matchedLayoutProp) {
              recorder.add({
                code: 'no-layout-transition',
                severity: 'blocker',
                sourceLoc: loc,
                selector: block.resolvedSelector,
                measuredValue: `[no-layout-transition] Transitioning layout property "${matchedLayoutProp}" in "${decl.property}: ${seg.slice(0, 80)}"`,
                expectedConstraint:
                  'Animate compositor-only properties (transform, opacity, grid-template-rows, stroke-dashoffset)',
                suggestedFixHint:
                  'Replace width/height/top/left/margin/padding transitions with transform or `grid-template-rows: 0fr -> 1fr` (MOTION.md Law 2).',
              });
            }

            if (
              decl.property === 'transition' &&
              !isExitSelector &&
              /(?:^|[\s,])ease-in(?!-out)(?=[\s,;!]|$)/i.test(seg)
            ) {
              recorder.add({
                code: 'no-ease-in-enter',
                severity: 'warning',
                sourceLoc: loc,
                selector: block.resolvedSelector,
                measuredValue: `[no-ease-in-enter] transition: ${seg.slice(0, 80)}`,
                expectedConstraint:
                  'Use ease-out (e.g. cubic-bezier(0.22, 1, 0.36, 1)) for entrances and interactive controls',
                suggestedFixHint:
                  'Switch `ease-in` to `cubic-bezier(0.22, 1, 0.36, 1)` (reserve `ease-in` for exits only).',
              });
            }

            // Exclude CSS `linear(...)` spring easing function
            if (
              decl.property === 'transition' &&
              /(?:^|[\s,])linear(?!\s*\()(?![a-zA-Z0-9_-])/i.test(seg)
            ) {
              recorder.add({
                code: 'no-linear-ui-motion',
                severity: 'warning',
                sourceLoc: loc,
                selector: block.resolvedSelector,
                measuredValue: `[no-linear-ui-motion] transition: ${seg.slice(0, 80)}`,
                expectedConstraint:
                  'Avoid bare `linear` easing on discrete UI transitions (only valid for continuous loaders or CSS linear(...) springs)',
                suggestedFixHint:
                  'Use `cubic-bezier(0.22, 1, 0.36, 1)` for entrances or `cubic-bezier(0.25, 1, 0.5, 1)` for moves.',
              });
            }
          }

          if (decl.property === 'transition' && allDurations.length > 0) {
            const maxFound = Math.max(...allDurations);
            if (maxFound > options.maxDurationMs) {
              recorder.add({
                code: 'max-ui-duration',
                severity: 'warning',
                sourceLoc: loc,
                selector: block.resolvedSelector,
                measuredValue: `[max-ui-duration] transition duration=${Math.round(maxFound)}ms`,
                expectedConstraint: `Routine UI transitions must stay <= ${options.maxDurationMs}ms`,
                suggestedFixHint: `Tighten transition duration to <= ${options.maxDurationMs}ms (press 75ms, micro 140ms, popover 200ms, panel <= 280ms).`,
              });
            }
          }
        }
      }

      if (decl.property === 'transition-duration' && !block.inReducedMotionMedia) {
        const durations = extractDurationsMs(val);
        const maxFound = durations.length > 0 ? Math.max(...durations) : 0;
        if (maxFound > 0 && !block.inNoPreferenceMedia) {
          hasActiveMotionOutsideNoPref = true;
        }
        if (maxFound > options.maxDurationMs) {
          recorder.add({
            code: 'max-ui-duration',
            severity: 'warning',
            sourceLoc: loc,
            selector: block.resolvedSelector,
            measuredValue: `[max-ui-duration] transition-duration=${Math.round(maxFound)}ms`,
            expectedConstraint: `Routine UI transitions must stay <= ${options.maxDurationMs}ms`,
            suggestedFixHint: `Reduce transition-duration to <= ${options.maxDurationMs}ms.`,
          });
        }
      }

      // 4. CSS animation
      if (
        (decl.property === 'animation' || decl.property === 'animation-name') &&
        !block.inReducedMotionMedia
      ) {
        if (!/^none(?:\s+!important)?$/i.test(val)) {
          if (!block.inNoPreferenceMedia) {
            hasActiveMotionOutsideNoPref = true;
          }
          if (
            decl.property === 'animation' &&
            !isExitSelector &&
            /(?:^|[\s,])ease-in(?!-out)(?=[\s,;!]|$)/i.test(val)
          ) {
            recorder.add({
              code: 'no-ease-in-enter',
              severity: 'warning',
              sourceLoc: loc,
              selector: block.resolvedSelector,
              measuredValue: `[no-ease-in-enter] animation: ${val.slice(0, 80)}`,
              expectedConstraint:
                'Entrances must decelerate with ease-out rather than accelerating with ease-in',
              suggestedFixHint:
                'Use `cubic-bezier(0.22, 1, 0.36, 1)` for entrance animations.',
            });
          }
        }
      }

      // 5. scale(0) check (allow scaleX(0) / scaleY(0) progress bars)
      if (decl.property === 'transform' && !block.inReducedMotionMedia) {
        const scaleZeroMatch =
          /(?<![a-zA-Z0-9_-])scale(?:3d)?\(\s*0(?:\.0+)?(?:\s*,\s*0(?:\.0+)?){0,2}\s*\)/i.exec(
            val
          );
        if (scaleZeroMatch) {
          recorder.add({
            code: 'no-scale-zero',
            severity: 'blocker',
            sourceLoc: loc,
            selector: block.resolvedSelector,
            measuredValue: `[no-scale-zero] ${scaleZeroMatch[0]}`,
            expectedConstraint:
              'Overlays and modals must start from scale >= 0.94 anchored to trigger (never scale(0))',
            suggestedFixHint:
              'Replace `scale(0)` with `scale(0.95)` + `opacity: 0` and align `transform-origin` to trigger (MOTION.md Law 2).',
          });
        }
      }

      // 6. outline: none without :focus-visible
      if (
        decl.property === 'outline' &&
        /^(?:none|0)(?:\s+!important)?$/i.test(val) &&
        !hasFocusVisible
      ) {
        recorder.add({
          code: 'no-outline-none',
          severity: 'warning',
          sourceLoc: loc,
          selector: block.resolvedSelector,
          measuredValue: `[no-outline-none] outline: ${val}`,
          expectedConstraint:
            'Never suppress focus outline without providing an explicit :focus-visible ring',
          suggestedFixHint:
            'Add `:focus-visible { outline: 2px solid var(--color-focus, #1677ff); outline-offset: 2px; }`.',
        });
      }

      // 7. will-change abuse
      if (decl.property === 'will-change') {
        const props = val
          .split(',')
          .map((p) => p.trim().toLowerCase())
          .filter(Boolean);
        const hasAll = props.includes('all');
        const hasLayout = props.some((p) => LAYOUT_PROP_NAMES.has(p));
        if (hasAll || hasLayout || props.length >= 4) {
          recorder.add({
            code: 'no-will-change-abuse',
            severity: 'warning',
            sourceLoc: loc,
            selector: block.resolvedSelector,
            measuredValue: `[no-will-change-abuse] will-change: ${val.slice(0, 80)}`,
            expectedConstraint:
              'Restrict will-change to transform/opacity only (never all, layout properties, or >=4 properties)',
            suggestedFixHint:
              'Remove excessive `will-change` or scope strictly to `will-change: transform, opacity` while animating.',
          });
        }
      }
    }
  }

  if (hasActiveMotionOutsideNoPref && !hasReducedMotion) {
    recorder.add({
      code: 'require-reduced-motion',
      severity: 'blocker',
      sourceLoc: `${relPath}:${lineOffset + 1}`,
      measuredValue:
        '[require-reduced-motion] Stylesheet defines CSS transition/animation without prefers-reduced-motion fallback',
      expectedConstraint:
        'Provide `@media (prefers-reduced-motion: reduce)` or wrap motion in `@media (prefers-reduced-motion: no-preference)`',
      suggestedFixHint:
        'Add `@media (prefers-reduced-motion: reduce)` collapsing transition/animation durations to `0.01ms` (MOTION.md Law 5).',
    });
  }
}

/**
 * AST-based Mini Program `touchmove` -> `setData(...)` detector using @babel/core.
 * Accurately scopes to actual touchmove handler bodies (destructured params, multi-line bodies,
 * expression arrows, and adjacent onTouchEnd / onClick handlers never misfire).
 */
function auditTouchMoveSetDataAst(
  code: string,
  relPath: string,
  lineOffset: number,
  recorder: AuditRecorder
): void {
  const TOUCHMOVE_NAME_RE = /^(?:onTouchMove|handleTouchMove|bindtouchmove|catchtouchmove)$/i;

  let ast: t.File | null = null;
  try {
    ast = babel.parseSync(code, {
      filename: relPath.endsWith('.vue') ? `${relPath}.ts` : relPath,
      babelrc: false,
      configFile: false,
      sourceType: 'unambiguous',
      parserOpts: {
        plugins: ['jsx', 'typescript'],
        errorRecovery: true,
      },
    }) as t.File | null;
  } catch {
    return;
  }
  if (!ast) return;

  const isSetDataCallee = (callee: t.Node): boolean => {
    if (t.isIdentifier(callee) && callee.name === 'setData') return true;
    if (
      t.isMemberExpression(callee) &&
      !callee.computed &&
      t.isIdentifier(callee.property) &&
      callee.property.name === 'setData'
    ) {
      return true;
    }
    return false;
  };

  const scanNodeForSetData = (node: t.Node | null | undefined, insideNestedFn = false): void => {
    if (!node) return;
    if (
      insideNestedFn &&
      (t.isFunctionDeclaration(node) ||
        t.isFunctionExpression(node) ||
        t.isArrowFunctionExpression(node))
    ) {
      // Do not descend into unrelated nested callbacks unless directly inside touchmove
      return;
    }
    if (t.isCallExpression(node) && isSetDataCallee(node.callee)) {
      const line = (node.loc?.start.line ?? 1) + lineOffset;
      recorder.add({
        code: 'no-touchmove-setdata',
        severity: 'blocker',
        sourceLoc: `${relPath}:${line}`,
        measuredValue: '[no-touchmove-setdata] `setData(...)` called inside touchmove handler',
        expectedConstraint:
          'Never invoke Mini Program `setData` per-frame inside touchmove; use WXS or Skyline Worklet',
        suggestedFixHint:
          'Move gesture frame updates into WXS (`change:prop`) or Skyline `worklet` and only sync final state on touchend/touchcancel (MOTION.md Law 3).',
      });
    }
    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item === 'object' && 'type' in item) {
            scanNodeForSetData(item as t.Node, true);
          }
        }
      } else if (child && typeof child === 'object' && 'type' in child) {
        scanNodeForSetData(child as t.Node, true);
      }
    }
  };

  const walk = (node: t.Node | null | undefined): void => {
    if (!node) return;

    if (
      t.isVariableDeclarator(node) &&
      t.isIdentifier(node.id) &&
      TOUCHMOVE_NAME_RE.test(node.id.name) &&
      (t.isArrowFunctionExpression(node.init) || t.isFunctionExpression(node.init))
    ) {
      scanNodeForSetData(node.init.body, false);
    } else if (
      t.isFunctionDeclaration(node) &&
      node.id &&
      TOUCHMOVE_NAME_RE.test(node.id.name)
    ) {
      scanNodeForSetData(node.body, false);
    } else if (
      (t.isObjectMethod(node) || t.isClassMethod(node)) &&
      t.isIdentifier(node.key) &&
      TOUCHMOVE_NAME_RE.test(node.key.name)
    ) {
      scanNodeForSetData(node.body, false);
    } else if (
      (t.isObjectProperty(node) || t.isClassProperty(node)) &&
      t.isIdentifier(node.key) &&
      TOUCHMOVE_NAME_RE.test(node.key.name) &&
      (t.isArrowFunctionExpression(node.value) || t.isFunctionExpression(node.value))
    ) {
      scanNodeForSetData(node.value.body, false);
    } else if (
      t.isJSXAttribute(node) &&
      t.isJSXIdentifier(node.name) &&
      TOUCHMOVE_NAME_RE.test(node.name.name) &&
      t.isJSXExpressionContainer(node.value) &&
      (t.isArrowFunctionExpression(node.value.expression) ||
        t.isFunctionExpression(node.value.expression))
    ) {
      scanNodeForSetData(node.value.expression.body, false);
    }

    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item === 'object' && 'type' in item) {
            walk(item as t.Node);
          }
        }
      } else if (child && typeof child === 'object' && 'type' in child) {
        walk(child as t.Node);
      }
    }
  };

  walk(ast);
}

const RAF_LAYOUT_READ_METHODS = new Set(['getBoundingClientRect', 'getClientRects']);
const RAF_LAYOUT_READ_PROPS = new Set([
  'offsetTop',
  'offsetLeft',
  'offsetWidth',
  'offsetHeight',
  'clientWidth',
  'clientHeight',
  'scrollHeight',
  'scrollWidth',
]);
const RAF_LAYOUT_STYLE_PROPS = new Set([
  'width',
  'height',
  'top',
  'left',
  'right',
  'bottom',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
]);

function auditRafLayoutPerformanceAst(
  code: string,
  relPath: string,
  lineOffset: number,
  recorder: AuditRecorder
): void {
  if (!/\brequestAnimationFrame\b/.test(code)) return;

  let ast: t.File | null = null;
  try {
    ast = babel.parseSync(code, {
      filename: relPath.endsWith('.vue') ? `${relPath}.ts` : relPath,
      babelrc: false,
      configFile: false,
      sourceType: 'unambiguous',
      parserOpts: {
        plugins: ['jsx', 'typescript'],
        errorRecovery: true,
      },
    }) as t.File | null;
  } catch {
    return;
  }
  if (!ast) return;

  const namedFnBodies = new Map<string, t.Node>();
  const rafTargets: t.Node[] = [];

  const isRafCall = (callee: t.Node): boolean => {
    if (t.isIdentifier(callee) && callee.name === 'requestAnimationFrame') return true;
    if (
      t.isMemberExpression(callee) &&
      !callee.computed &&
      t.isIdentifier(callee.property) &&
      callee.property.name === 'requestAnimationFrame'
    ) {
      return true;
    }
    return false;
  };

  const collectDecls = (node: t.Node | null | undefined): void => {
    if (!node) return;
    if (t.isFunctionDeclaration(node) && node.id) {
      namedFnBodies.set(node.id.name, node.body);
    } else if (
      t.isVariableDeclarator(node) &&
      t.isIdentifier(node.id) &&
      (t.isArrowFunctionExpression(node.init) || t.isFunctionExpression(node.init))
    ) {
      namedFnBodies.set(node.id.name, node.init.body);
    }
    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item === 'object' && 'type' in item) {
            collectDecls(item as t.Node);
          }
        }
      } else if (child && typeof child === 'object' && 'type' in child) {
        collectDecls(child as t.Node);
      }
    }
  };

  const collect = (node: t.Node | null | undefined): void => {
    if (!node) return;
    if (t.isCallExpression(node) && isRafCall(node.callee) && node.arguments.length > 0) {
      const arg0 = node.arguments[0];
      if (t.isArrowFunctionExpression(arg0) || t.isFunctionExpression(arg0)) {
        rafTargets.push(arg0.body);
      } else if (t.isIdentifier(arg0)) {
        const body = namedFnBodies.get(arg0.name);
        if (body) rafTargets.push(body);
      }
    }
    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item === 'object' && 'type' in item) {
            collect(item as t.Node);
          }
        }
      } else if (child && typeof child === 'object' && 'type' in child) {
        collect(child as t.Node);
      }
    }
  };

  collectDecls(ast.program);
  collect(ast.program);

  const visitedBodies = new Set<t.Node>();

  const SYNC_ITERATOR_METHODS = new Set([
    'forEach',
    'map',
    'filter',
    'reduce',
    'reduceRight',
    'some',
    'every',
    'find',
    'flatMap',
  ]);

  const isSyncIteratorCall = (node: t.CallExpression): boolean =>
    t.isMemberExpression(node.callee) &&
    !node.callee.computed &&
    t.isIdentifier(node.callee.property) &&
    SYNC_ITERATOR_METHODS.has(node.callee.property.name);

  const scanRafBody = (node: t.Node | null | undefined, insideNestedFn = false): void => {
    if (!node) return;
    if (
      insideNestedFn &&
      (t.isFunctionDeclaration(node) ||
        t.isFunctionExpression(node) ||
        t.isArrowFunctionExpression(node))
    ) {
      return;
    }

    // Recurse into synchronous array iterator callbacks (.forEach / .map / .filter etc.)
    if (t.isCallExpression(node) && isSyncIteratorCall(node)) {
      for (const arg of node.arguments) {
        if (t.isArrowFunctionExpression(arg) || t.isFunctionExpression(arg)) {
          scanRafBody(arg.body, false);
        }
      }
    }

    if (
      t.isAssignmentExpression(node) &&
      t.isMemberExpression(node.left) &&
      !node.left.computed &&
      t.isIdentifier(node.left.property) &&
      RAF_LAYOUT_STYLE_PROPS.has(node.left.property.name) &&
      t.isMemberExpression(node.left.object) &&
      !node.left.object.computed &&
      t.isIdentifier(node.left.object.property) &&
      node.left.object.property.name === 'style'
    ) {
      const prop = node.left.property.name;
      const line = (node.loc?.start.line ?? 1) + lineOffset;
      recorder.add({
        code: 'no-raf-layout-write',
        severity: 'blocker',
        sourceLoc: `${relPath}:${line}`,
        measuredValue: `[no-raf-layout-write] Mutating \`style.${prop}\` per-frame inside requestAnimationFrame`,
        expectedConstraint:
          'Never mutate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`) inside a requestAnimationFrame loop',
        suggestedFixHint:
          'Use compositor-only `transform` (`translate3d`/`scale`), `opacity`, `clipPath`, or Canvas 2D drawing instead of per-frame layout reflow.',
      });
    }

    if (
      t.isCallExpression(node) &&
      t.isMemberExpression(node.callee) &&
      !node.callee.computed &&
      t.isIdentifier(node.callee.property) &&
      RAF_LAYOUT_READ_METHODS.has(node.callee.property.name)
    ) {
      const method = node.callee.property.name;
      const line = (node.loc?.start.line ?? 1) + lineOffset;
      recorder.add({
        code: 'no-raf-layout-thrash',
        severity: 'warning',
        sourceLoc: `${relPath}:${line}`,
        measuredValue: `[no-raf-layout-thrash] Calling \`.${method}()\` per-frame inside requestAnimationFrame`,
        expectedConstraint:
          'Cache DOM bounding rects outside requestAnimationFrame (via ResizeObserver/resize) to avoid forced synchronous layout reflow',
        suggestedFixHint:
          'Measure and cache element coordinates in a `resize` / `ResizeObserver` handler, then read only cached numbers inside `requestAnimationFrame`.',
      });
    }

    if (
      t.isMemberExpression(node) &&
      !node.computed &&
      t.isIdentifier(node.property) &&
      RAF_LAYOUT_READ_PROPS.has(node.property.name)
    ) {
      const prop = node.property.name;
      const line = (node.loc?.start.line ?? 1) + lineOffset;
      recorder.add({
        code: 'no-raf-layout-thrash',
        severity: 'warning',
        sourceLoc: `${relPath}:${line}`,
        measuredValue: `[no-raf-layout-thrash] Reading \`.${prop}\` per-frame inside requestAnimationFrame`,
        expectedConstraint:
          'Cache layout metrics outside requestAnimationFrame to prevent 60/120fps dropped frames from forced reflow',
        suggestedFixHint:
          'Cache `.offsetTop`/`.offsetHeight`/`.scrollHeight` inside a resize/ResizeObserver callback instead of polling them inside `rAF`.',
      });
    }

    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item === 'object' && 'type' in item) {
            scanRafBody(item as t.Node, true);
          }
        }
      } else if (child && typeof child === 'object' && 'type' in child) {
        scanRafBody(child as t.Node, true);
      }
    }
  };

  for (const target of rafTargets) {
    if (visitedBodies.has(target)) continue;
    visitedBodies.add(target);
    scanRafBody(target, false);
  }
}

function auditMarkupContent(
  rawSource: string,
  relPath: string,
  options: {
    maxDurationMs: number;
    checkUnscopedHover: boolean;
    hasBatchGlobalReducedMotion: boolean;
  },
  recorder: AuditRecorder
): void {
  // 1. Inspect embedded <style> blocks via the brace-aware CSS parser, and blank them out before markup scans
  const embeddedStyles = extractStyleBlocksFromMarkup(rawSource);
  let markupWithoutStyles = rawSource;
  for (const block of embeddedStyles) {
    const parsedBlocks = parseStylesheetBlocks(block.css, true);
    auditStylesheetBlocks(
      parsedBlocks,
      relPath,
      block.startLineOffset,
      {
        maxDurationMs: options.maxDurationMs,
        checkUnscopedHover: options.checkUnscopedHover,
        hasBatchGlobalReducedMotion: options.hasBatchGlobalReducedMotion,
      },
      recorder
    );
  }
  markupWithoutStyles = markupWithoutStyles.replace(
    /<style\b[^>]*>[\s\S]*?<\/style>/gi,
    (m) => m.replace(/[^\n]/g, ' ')
  );

  const source = stripMarkupCommentsPreserveLines(markupWithoutStyles);
  const lines = source.split('\n');
  const hasFocusVisibleClass = /\bfocus-visible:/.test(source);
  const hasMotionReduceClass =
    options.hasBatchGlobalReducedMotion ||
    /\bmotion-reduce:/.test(source) ||
    /prefers-reduced-motion/i.test(source);
  let hasTailwindMotion = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const line = lines[idx]!;
    const loc = `${relPath}:${lineNum}`;

    if (/\btransition-all\b/.test(line)) {
      hasTailwindMotion = true;
      recorder.add({
        code: 'no-transition-all',
        severity: 'warning',
        sourceLoc: loc,
        measuredValue: '[no-transition-all] Tailwind `transition-all` utility',
        expectedConstraint:
          'Use compositor-focused utilities (`transition-transform`, `transition-opacity`, `transition-colors`)',
        suggestedFixHint:
          'Replace `transition-all` with `transition-transform` or `transition-colors`.',
      });
    }

    // Match Tailwind motion utilities while excluding `animate-none` and `transition-none`
    if (
      /\btransition-(?:transform|opacity|colors)\b/.test(line) ||
      /\banimate-(?!none\b)[a-z0-9-]+\b/.test(line)
    ) {
      hasTailwindMotion = true;
    }

    if (/\bscale-0\b/.test(line)) {
      recorder.add({
        code: 'no-scale-zero',
        severity: 'blocker',
        sourceLoc: loc,
        measuredValue: '[no-scale-zero] Tailwind `scale-0` utility',
        expectedConstraint: 'Start overlays from `scale-95 opacity-0` (never `scale-0`)',
        suggestedFixHint: 'Replace `scale-0` with `scale-95 opacity-0`.',
      });
    }

    if (/\bease-linear\b/.test(line) && /\btransition\b|\btransition-/.test(line)) {
      recorder.add({
        code: 'no-linear-ui-motion',
        severity: 'warning',
        sourceLoc: loc,
        measuredValue: '[no-linear-ui-motion] Tailwind `ease-linear` on UI transition',
        expectedConstraint: 'Use `ease-out` for entrances/controls instead of `ease-linear`',
        suggestedFixHint: 'Replace `ease-linear` with `ease-out`.',
      });
    }

    // Check ALL duration-<ms> utilities on the same line (e.g. `duration-150 sm:duration-700`)
    for (const twDurMatch of line.matchAll(/\bduration-(\d+)\b/g)) {
      const ms = Number(twDurMatch[1]);
      if (Number.isFinite(ms) && ms > options.maxDurationMs) {
        recorder.add({
          code: 'max-ui-duration',
          severity: 'warning',
          sourceLoc: loc,
          measuredValue: `[max-ui-duration] Tailwind duration-${ms} (${ms}ms)`,
          expectedConstraint: `Routine UI transitions must stay <= ${options.maxDurationMs}ms`,
          suggestedFixHint: `Reduce to duration-150 / duration-200 / duration-300 (<= ${options.maxDurationMs}ms).`,
        });
      }
    }

    if (/\boutline-none\b/.test(line) && !hasFocusVisibleClass) {
      recorder.add({
        code: 'no-outline-none',
        severity: 'warning',
        sourceLoc: loc,
        measuredValue: '[no-outline-none] `outline-none` without `focus-visible:` ring',
        expectedConstraint: 'Pair `outline-none` with a visible `focus-visible:ring-2` indicator',
        suggestedFixHint: 'Add `focus-visible:ring-2 focus-visible:ring-offset-2`.',
      });
    }

    // Flex/grid child truncate without min-w-0
    const classAttrRe = /(?:class|className)\s*=\s*["'`]([^"'`]+)["'`]/g;
    let classMatch: RegExpExecArray | null;
    while ((classMatch = classAttrRe.exec(line)) !== null) {
      const classes = classMatch[1]!;
      const hasFlexChild = /\b(?:flex-1|flex-auto|grow)\b/.test(classes);
      const hasTruncate = /\b(?:truncate|text-ellipsis)\b/.test(classes);
      const hasMinW0 = /\bmin-w-0\b/.test(classes);
      if (hasFlexChild && hasTruncate && !hasMinW0) {
        recorder.add({
          code: 'truncate-needs-min-w-0',
          severity: 'warning',
          sourceLoc: loc,
          measuredValue: `[truncate-needs-min-w-0] class="${classes.slice(0, 80)}"`,
          expectedConstraint:
            'Flex/grid children using truncate/text-ellipsis must include `min-w-0`',
          suggestedFixHint: 'Add `min-w-0` alongside `flex-1 truncate` so ellipsis does not silently fail.',
        });
      }
    }
  }

  // Multi-line Framer Motion layout property animation check (supports camelCase like marginTop/paddingLeft)
  const motionPropRe =
    /\b(?:animate|whileHover|whileTap|initial|exit)\s*=\s*\{\s*\{([\s\S]*?)\}\s*\}/g;
  let mpMatch: RegExpExecArray | null;
  while ((mpMatch = motionPropRe.exec(source)) !== null) {
    const propsBody = mpMatch[1]!;
    const layoutProp = CAMEL_LAYOUT_PROP_RE.exec(propsBody);
    if (layoutProp) {
      const lineNum = lineNumberAt(source, mpMatch.index + layoutProp.index);
      recorder.add({
        code: 'no-layout-transition',
        severity: 'blocker',
        sourceLoc: `${relPath}:${lineNum}`,
        measuredValue: `[no-layout-transition] Motion prop animates layout property "${layoutProp[1]}"`,
        expectedConstraint:
          'Animate compositor properties (x, y, scale, opacity) instead of layout properties',
        suggestedFixHint:
          'Replace layout animation in Motion props with `x` / `y` / `scale` / `opacity` (MOTION.md Law 2).',
      });
    }
  }

  // Vue / Taro SFC hard-cut overlay check: interactive modal/sheet/drawer/scrim/toast/dropdown using bare v-if
  // without an enclosing <Transition>/<TransitionGroup> destroys/creates the node in 1 frame so CSS enter/exit never plays.
  if (/\.(vue|html|htm)$/i.test(relPath)) {
    const templateMatch = /<template\b[^>]*>([\s\S]*)<\/template>/i.exec(source);
    const tplBody = templateMatch ? templateMatch[1]! : source;
    const tplOffset = templateMatch
      ? templateMatch.index + templateMatch[0].indexOf('>') + 1
      : 0;
    const overlayTokenRe =
      /^(?:[a-z0-9_-]*[-_])?(?:modal|sheet|drawer|scrim|backdrop|overlay|toast|popover|dropdown)$/i;
    // Quote-aware attribute scanner so `>` inside expressions like `v-if="step > 1"` or `@tap="() => close()"` never truncates the tag.
    const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
    let transitionDepth = 0;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = tagRe.exec(tplBody)) !== null) {
      const fullTag = tagMatch[0]!;
      const tagName = tagMatch[1]!.toLowerCase();
      const attrs = tagMatch[2] ?? '';
      const isClosing = fullTag.startsWith('</');
      const isSelfClosing = fullTag.endsWith('/>');

      if (
        tagName === 'transition' ||
        tagName === 'transition-group' ||
        tagName === 'transitiongroup'
      ) {
        if (isClosing) {
          transitionDepth = Math.max(0, transitionDepth - 1);
        } else if (!isSelfClosing) {
          transitionDepth += 1;
        }
        continue;
      }

      if (isClosing || transitionDepth > 0) continue;
      if (!/(?<![:\w-])v-(?:else-)?if\s*=/.test(attrs)) continue;

      const isDialogRole =
        /(?<![:\w-])role\s*=\s*["'](?:dialog|alertdialog)["']/i.test(attrs) ||
        /(?<![:\w-])aria-modal\s*=\s*["']true["']/i.test(attrs);
      // Match static `class="..."` only (never let dynamic `:class="..."` shadow the static class attribute)
      const staticClassAttr = /(?<![:\w-])class\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const matchedOverlayClass = staticClassAttr
        ? staticClassAttr[1]!
            .trim()
            .split(/\s+/)
            .find((tok) => overlayTokenRe.test(tok))
        : undefined;

      if (isDialogRole || matchedOverlayClass) {
        const lineNum = lineNumberAt(source, tplOffset + tagMatch.index);
        const label = matchedOverlayClass ? `.${matchedOverlayClass}` : `<${tagName}>`;
        recorder.add({
          code: 'no-hard-cut-overlay',
          severity: 'warning',
          sourceLoc: `${relPath}:${lineNum}`,
          selector: label,
          measuredValue: `[no-hard-cut-overlay] Bare v-if on overlay ${label} without <Transition>`,
          expectedConstraint:
            'Overlays (modal/sheet/drawer/scrim/toast/dropdown) should animate enter/exit via persistent --open class transitions or <Transition> instead of 0ms v-if hard cuts',
          suggestedFixHint:
            'Keep the overlay mounted with a `--open` modifier toggling opacity/transform/visibility (compositor-only, 180-260ms enter / 130ms exit), or wrap in <Transition>.',
        });
      }
    }
  }

  // AST-based Mini Program touchmove -> setData check & rAF 60/120fps layout-thrash check
  if (JS_TS_RE.test(relPath)) {
    auditTouchMoveSetDataAst(rawSource, relPath, 0, recorder);
    auditRafLayoutPerformanceAst(rawSource, relPath, 0, recorder);
  } else if (/\.vue$/i.test(relPath)) {
    for (const sb of extractScriptBlocksFromVue(rawSource)) {
      auditTouchMoveSetDataAst(sb.code, relPath, sb.startLineOffset, recorder);
      auditRafLayoutPerformanceAst(sb.code, relPath, sb.startLineOffset, recorder);
    }
  }

  if (hasTailwindMotion && !hasMotionReduceClass) {
    recorder.add({
      code: 'require-reduced-motion',
      severity: 'blocker',
      sourceLoc: `${relPath}:1`,
      measuredValue:
        '[require-reduced-motion] Component uses Tailwind motion utilities without `motion-reduce:` fallback',
      expectedConstraint:
        'Provide `motion-reduce:transition-none` / `motion-reduce:animate-none` or global `prefers-reduced-motion` rule',
      suggestedFixHint:
        'Add `motion-reduce:transition-none` / `motion-reduce:animate-none` or a global `@media (prefers-reduced-motion: reduce)` rule.',
    });
  }
}

/**
 * Static UI Craft & Motion Engineering auditor aligned with MOTION.md Open Standard (v2.0)
 * and MotionKit lint guardrails. Uses brace-aware CSS block parsing & Babel AST touchmove
 * scoping across CSS/LESS/SCSS/WXSS, React/TSX, Vue SFC, HTML, Tailwind, and Mini Program sources.
 */
export function auditMotionCraft(
  files: readonly MotionAuditFile[],
  options: MotionCraftAuditOptions = {}
): MotionCraftAuditResult {
  const maxDurationMs =
    options.maxTransitionDurationMs ?? options.motionContract?.tempoMs.max ?? 450;
  const checkUnscopedHover = options.checkUnscopedHover ?? true;

  // Pre-parse stylesheets once so global reduced-motion detection uses real parsed CSS blocks
  const parsedStylesheets = new Map<string, ParsedCssBlock[]>();
  let hasBatchGlobalReducedMotion = false;

  for (const file of files) {
    const relPath = normalizePosixPath(file.relativePath);
    if (STYLESHEET_RE.test(relPath)) {
      const blocks = parseStylesheetBlocks(
        file.content,
        /\.(less|scss|sass)$/i.test(relPath)
      );
      parsedStylesheets.set(relPath, blocks);
      if (hasUniversalReducedMotionInBlocks(blocks)) {
        hasBatchGlobalReducedMotion = true;
      }
    }
  }

  const violations: InvariantViolation[] = [];
  const rulesTriggered = new Set<string>();
  const dedupKeys = new Set<string>();

  const recorder: AuditRecorder = {
    add(params) {
      const key = `${params.code}|${params.sourceLoc}|${params.measuredValue}`;
      if (dedupKeys.has(key)) return;
      dedupKeys.add(key);
      rulesTriggered.add(params.code);
      violations.push(
        InvariantViolationSchema.parse({
          ruleId: 'MOTION_CRAFT_VIOLATION',
          severity: params.severity,
          scenario: 'BASELINE',
          sourceLoc: params.sourceLoc,
          selector: params.selector,
          measuredValue: params.measuredValue,
          expectedConstraint: params.expectedConstraint,
          suggestedFixHint: params.suggestedFixHint,
        })
      );
    },
  };

  let filesScanned = 0;

  for (const file of files) {
    const relPath = normalizePosixPath(file.relativePath);
    if (STYLESHEET_RE.test(relPath)) {
      filesScanned += 1;
      auditStylesheetBlocks(
        parsedStylesheets.get(relPath) ?? [],
        relPath,
        0,
        {
          maxDurationMs,
          checkUnscopedHover,
          hasBatchGlobalReducedMotion,
        },
        recorder
      );
    } else if (MARKUP_RE.test(relPath)) {
      filesScanned += 1;
      auditMarkupContent(
        file.content,
        relPath,
        {
          maxDurationMs,
          checkUnscopedHover,
          hasBatchGlobalReducedMotion,
        },
        recorder
      );
    }
  }

  let blockerCount = 0;
  let warningCount = 0;
  for (const v of violations) {
    if (v.severity === 'blocker') blockerCount += 1;
    else warningCount += 1;
  }

  const craftScore = Math.max(0, 100 - blockerCount * 20 - warningCount * 5);

  const summary = MotionCraftAuditSummarySchema.parse({
    filesScanned,
    craftScore,
    issueCount: violations.length,
    blockerCount,
    warningCount,
    passed: blockerCount === 0,
    rulesTriggered: [...rulesTriggered].sort(),
  });

  return { summary, violations };
}
