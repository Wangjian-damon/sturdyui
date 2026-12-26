import { posix } from 'node:path';
import * as babel from '@babel/core';
import * as t from '@babel/types';
import {
  InvariantViolationSchema,
  TaroStaticAuditSummarySchema,
  type InvariantViolation,
  type ProjectTokenMap,
  type TaroStaticAuditSummary,
} from '@sturdyui/protocol';
import { snapColorToToken } from './token-snapper';

export interface TaroAuditFile {
  relativePath: string;
  content: string;
}

export interface TaroStaticAuditOptions {
  tokenMap?: ProjectTokenMap;
  checkVirtualHost?: boolean;
  maxColorDeltaE?: number;
}

export interface TaroStaticAuditResult {
  summary: TaroStaticAuditSummary;
  violations: InvariantViolation[];
}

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
  parentBlockIndex?: number;
  declarations: ParsedCssDeclaration[];
}

function isStylesheetPath(relPath: string): boolean {
  return /\.(css|less|scss|sass|wxss)$/i.test(relPath);
}

function isMarkupPath(relPath: string): boolean {
  return /\.(tsx|jsx|ts|js|vue)$/i.test(relPath);
}

function normalizePosixPath(relPath: string): string {
  return posix.normalize(relPath.replace(/\\/g, '/')).replace(/^\.\//, '');
}

/**
 * Strips CSS / LESS / SCSS comments while preserving line breaks so line numbers stay exact.
 */
function stripCommentsPreserveLines(content: string, allowLineComments: boolean): string {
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

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      const end = content.indexOf('*/', i + 2);
      const stop = end === -1 ? content.length : end + 2;
      for (let k = i; k < stop; k++) {
        out += content[k] === '\n' ? '\n' : ' ';
      }
      i = stop;
      continue;
    }

    // Line comment // ... (outside strings and url(...) parens)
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

function resolveNestedSelector(parentSelector: string, childSelector: string): string {
  if (!parentSelector || parentSelector.startsWith('@')) {
    return childSelector;
  }
  const parents = splitSelectorList(parentSelector);
  const children = splitSelectorList(childSelector);
  const resolved: string[] = [];
  for (const p of parents) {
    for (const c of children) {
      if (c.includes('&')) {
        resolved.push(c.replace(/&/g, p));
      } else {
        resolved.push(`${p} ${c}`);
      }
    }
  }
  return resolved.join(', ');
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let current = '';
  let bracketDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]!;
    if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === ',' && bracketDepth === 0 && parenDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }
  const trimmed = current.trim();
  if (trimmed) parts.push(trimmed);
  return parts;
}

function stripAttributeSelectors(selector: string): string {
  return selector.replace(/\[[^\]]*\]/g, '');
}

/**
 * Brace-aware CSS / LESS / SCSS block and direct-declaration parser with exact 1-based lines.
 */
function parseStylesheetBlocks(content: string, isPreproc: boolean): ParsedCssBlock[] {
  const cleaned = stripCommentsPreserveLines(content, isPreproc);
  const blocks: ParsedCssBlock[] = [];
  const stack: number[] = [];

  let tokenStartLine = 1;
  let line = 1;
  let buf = '';
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  const flushDeclaration = () => {
    const trimmed = buf.trim();
    if (!trimmed) {
      buf = '';
      return;
    }
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0 && stack.length > 0) {
      const prop = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();
      if (prop && val && !prop.startsWith('@import') && !prop.startsWith('@charset')) {
        const currentBlock = blocks[stack[stack.length - 1]!]!;
        currentBlock.declarations.push({
          property: prop.toLowerCase(),
          value: val,
          line: tokenStartLine,
        });
      }
    }
    buf = '';
  };

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!;

    if (ch === '\n') {
      line += 1;
      buf += ch;
      continue;
    }

    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < cleaned.length) {
        i += 1;
        if (cleaned[i] === '\n') line += 1;
        buf += cleaned[i]!;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (buf.trim().length === 0) tokenStartLine = line;
      quote = ch;
      buf += ch;
      continue;
    }

    if (ch === '(') {
      if (buf.trim().length === 0) tokenStartLine = line;
      parenDepth += 1;
      buf += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      buf += ch;
      continue;
    }

    if (
      isPreproc &&
      parenDepth === 0 &&
      (ch === '@' || ch === '#') &&
      cleaned[i + 1] === '{'
    ) {
      if (buf.trim().length === 0) tokenStartLine = line;
      // Skip LESS @{var} and SCSS #{$var} interpolation braces inside selectors/values
      let depth = 1;
      let j = i + 2;
      while (j < cleaned.length && depth > 0) {
        if (cleaned[j] === '\n') line += 1;
        else if (cleaned[j] === '{') depth += 1;
        else if (cleaned[j] === '}') depth -= 1;
        j += 1;
      }
      buf += cleaned.slice(i, j);
      i = j - 1;
      continue;
    }

    if (parenDepth === 0 && ch === '{') {
      const rawSelector = buf.trim().replace(/\s+/g, ' ');
      const parentBlockIndex = stack.length > 0 ? stack[stack.length - 1] : undefined;
      const parentBlock = parentBlockIndex !== undefined ? blocks[parentBlockIndex] : undefined;
      const isAtRule = rawSelector.startsWith('@');
      const resolvedSelector = isAtRule
        ? rawSelector
        : parentBlock && !parentBlock.isAtRule
          ? resolveNestedSelector(parentBlock.resolvedSelector, rawSelector)
          : rawSelector;

      const idx = blocks.length;
      blocks.push({
        selector: rawSelector,
        resolvedSelector,
        selectorLine: tokenStartLine,
        isAtRule,
        ...(parentBlockIndex !== undefined ? { parentBlockIndex } : {}),
        declarations: [],
      });
      stack.push(idx);
      buf = '';
      tokenStartLine = line;
      continue;
    }

    if (parenDepth === 0 && ch === ';') {
      flushDeclaration();
      tokenStartLine = line;
      continue;
    }

    if (parenDepth === 0 && ch === '}') {
      flushDeclaration();
      stack.pop();
      tokenStartLine = line;
      continue;
    }

    if (buf.trim().length === 0 && !/\s/.test(ch)) {
      tokenStartLine = line;
    }
    buf += ch;
  }

  return blocks;
}

function isBorderResetDeclaration(decl: ParsedCssDeclaration): boolean {
  if (decl.property === 'border' || decl.property === 'border-width') {
    const cleanVal = decl.value.replace(/!important/gi, '').trim().toLowerCase();
    return cleanVal === 'none' || /^0(?:px|rpx|pt|em|rem)?$/.test(cleanVal);
  }
  if (decl.property === 'display') {
    return decl.value.replace(/!important/gi, '').trim().toLowerCase() === 'none';
  }
  return false;
}

function isFlexRowBlock(block: ParsedCssBlock): boolean {
  let hasFlexDisplay = false;
  let hasExplicitColumn = false;

  for (const d of block.declarations) {
    const val = d.value.replace(/!important/gi, '').trim().toLowerCase();
    if (d.property === 'flex-direction') {
      if (val === 'row' || val === 'row-reverse') return true;
      if (val === 'column' || val === 'column-reverse') hasExplicitColumn = true;
    } else if (d.property === 'flex-flow') {
      if (/\brow(?:-reverse)?\b/.test(val)) return true;
      if (/\bcolumn(?:-reverse)?\b/.test(val)) hasExplicitColumn = true;
    } else if (d.property === 'display') {
      if (val === 'flex' || val === 'inline-flex') hasFlexDisplay = true;
    }
  }

  // CSS/WXSS `display: flex` defaults to `flex-direction: row` unless column is explicitly declared
  return hasFlexDisplay && !hasExplicitColumn;
}

function hasFlexGrowOne(block: ParsedCssBlock): boolean {
  return block.declarations.some((d) => {
    const val = d.value.replace(/!important/gi, '').trim().toLowerCase();
    if (d.property === 'flex') {
      return /^[1-9]\d*(?:\.\d+)?(?:\s|$)/.test(val);
    }
    if (d.property === 'flex-grow') {
      const n = Number(val);
      return Number.isFinite(n) && n >= 1;
    }
    return false;
  });
}

function hasMinWidthZero(block: ParsedCssBlock): boolean {
  return block.declarations.some((d) => {
    if (d.property !== 'min-width') return false;
    const val = d.value.replace(/!important/gi, '').trim().toLowerCase();
    return /^0(?:px|rpx|pt|em|rem|%)?$/.test(val);
  });
}

function extractClassNamesFromSelector(selector: string): string[] {
  const classes: string[] = [];
  const clean = stripAttributeSelectors(selector);
  const regex = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(clean)) !== null) {
    classes.push(m[1]!);
  }
  return classes;
}

interface ExtractedButtonUsage {
  line: number;
  classes: string[];
}

interface ExtractedMarkupInfo {
  parentChildClassPairs: Array<{ parentClasses: string[]; childClasses: string[] }>;
  buttons: ExtractedButtonUsage[];
}

function collectClassNamesFromExpression(
  expr: t.Expression | t.JSXEmptyExpression | t.SpreadElement | t.ArgumentPlaceholder,
  acc: Set<string>
): void {
  if (t.isStringLiteral(expr)) {
    for (const token of expr.value.trim().split(/\s+/)) {
      if (token) acc.add(token);
    }
    return;
  }
  if (t.isTemplateLiteral(expr)) {
    for (const quasi of expr.quasis) {
      for (const token of quasi.value.raw.trim().split(/\s+/)) {
        if (token) acc.add(token);
      }
    }
    for (const sub of expr.expressions) {
      if (t.isExpression(sub)) {
        collectClassNamesFromExpression(sub, acc);
      }
    }
    return;
  }
  if (t.isMemberExpression(expr)) {
    if (!expr.computed && t.isIdentifier(expr.property)) {
      acc.add(expr.property.name);
    } else if (expr.computed && t.isStringLiteral(expr.property)) {
      acc.add(expr.property.value);
    }
    return;
  }
  if (t.isConditionalExpression(expr)) {
    collectClassNamesFromExpression(expr.consequent, acc);
    collectClassNamesFromExpression(expr.alternate, acc);
    return;
  }
  if (t.isLogicalExpression(expr)) {
    // For `cond && cls`, skip the boolean guard on the left so props/flags aren't extracted as CSS classes
    if (expr.operator !== '&&') {
      collectClassNamesFromExpression(expr.left, acc);
    }
    collectClassNamesFromExpression(expr.right, acc);
    return;
  }
  if (t.isArrayExpression(expr)) {
    for (const el of expr.elements) {
      if (el) collectClassNamesFromExpression(el, acc);
    }
    return;
  }
  if (t.isObjectExpression(expr)) {
    for (const prop of expr.properties) {
      if (t.isObjectProperty(prop)) {
        if (!prop.computed && t.isIdentifier(prop.key)) {
          acc.add(prop.key.name);
        } else if (t.isStringLiteral(prop.key)) {
          acc.add(prop.key.value);
        } else if (prop.computed && t.isExpression(prop.key)) {
          collectClassNamesFromExpression(prop.key, acc);
        }
      }
    }
    return;
  }
  if (t.isCallExpression(expr)) {
    for (const arg of expr.arguments) {
      collectClassNamesFromExpression(arg, acc);
    }
    return;
  }
  if (t.isBinaryExpression(expr) && expr.operator === '+') {
    if (t.isExpression(expr.left)) collectClassNamesFromExpression(expr.left, acc);
    collectClassNamesFromExpression(expr.right, acc);
  }
}

function extractClassesFromJsxOpening(opening: t.JSXOpeningElement): string[] {
  const classes = new Set<string>();

  for (const attr of opening.attributes) {
    if (!t.isJSXAttribute(attr) || !t.isJSXIdentifier(attr.name)) continue;
    if (attr.name.name !== 'className' && attr.name.name !== 'class') continue;
    if (t.isStringLiteral(attr.value)) {
      for (const token of attr.value.value.trim().split(/\s+/)) {
        if (token) classes.add(token);
      }
    } else if (t.isJSXExpressionContainer(attr.value)) {
      collectClassNamesFromExpression(attr.value.expression, classes);
    }
  }

  return [...classes];
}

function getJsxTagName(nameNode: t.JSXOpeningElement['name']): string {
  if (t.isJSXIdentifier(nameNode)) return nameNode.name;
  if (t.isJSXMemberExpression(nameNode)) {
    return `${getJsxTagName(nameNode.object)}.${nameNode.property.name}`;
  }
  return '';
}

function extractMarkupInfoViaAst(file: TaroAuditFile): ExtractedMarkupInfo {
  const parentChildClassPairs: Array<{ parentClasses: string[]; childClasses: string[] }> = [];
  const buttons: ExtractedButtonUsage[] = [];

  let ast: t.File | null = null;
  if (!file.relativePath.toLowerCase().endsWith('.vue')) {
    try {
      ast = babel.parseSync(file.content, {
        filename: file.relativePath,
        babelrc: false,
        configFile: false,
        sourceType: 'unambiguous',
        parserOpts: {
          plugins: ['jsx', 'typescript'],
          errorRecovery: true,
        },
      });
    } catch {
      ast = null;
    }
  }

  if (ast) {
    const classStack: string[][] = [];

    const visitNode = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) visitNode(item);
        return;
      }

      const candidate = node as { type?: string };
      if (candidate.type === 'JSXElement') {
        const jsxEl = node as t.JSXElement;
        const tagName = getJsxTagName(jsxEl.openingElement.name);
        const classes = extractClassesFromJsxOpening(jsxEl.openingElement);

        const parentClasses = classStack[classStack.length - 1];
        if (parentClasses && parentClasses.length > 0 && classes.length > 0) {
          parentChildClassPairs.push({ parentClasses, childClasses: classes });
        }

        if (tagName === 'Button' || tagName.endsWith('.Button')) {
          buttons.push({
            line: jsxEl.openingElement.loc?.start.line ?? 1,
            classes,
          });
        }

        classStack.push(classes);
        for (const attr of jsxEl.openingElement.attributes) {
          visitNode(attr);
        }
        for (const child of jsxEl.children) {
          visitNode(child);
        }
        classStack.pop();
        return;
      }

      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        if (key === 'loc' || key === 'start' || key === 'end' || key === 'tokens' || key === 'comments') {
          continue;
        }
        if (val && typeof val === 'object') {
          visitNode(val);
        }
      }
    };

    visitNode(ast.program);
    return { parentChildClassPairs, buttons };
  }

  // Lightweight fallback for .vue SFC <template> blocks or non-JS markup
  const isVueFile = file.relativePath.toLowerCase().endsWith('.vue');
  let templateContent = file.content;
  let templateBaseOffset = 0;
  if (isVueFile) {
    const openMatch = /<template\b[^>]*>/i.exec(file.content);
    if (!openMatch) {
      return { parentChildClassPairs, buttons };
    }
    templateBaseOffset = openMatch.index + openMatch[0].length;
    let depth = 1;
    let closeIdx = -1;
    const tplScanner = /<!--[\s\S]*?-->|<(\/?)template\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
    tplScanner.lastIndex = templateBaseOffset;
    let tm: RegExpExecArray | null;
    while ((tm = tplScanner.exec(file.content)) !== null) {
      if (tm[0].startsWith('<!--')) continue;
      if (tm[1] === '/') {
        depth -= 1;
        if (depth === 0) {
          closeIdx = tm.index;
          break;
        }
      } else if (!/\/\s*>$/.test(tm[0])) {
        depth += 1;
      }
    }
    if (closeIdx === -1) {
      return { parentChildClassPairs, buttons };
    }
    templateContent = file.content.slice(templateBaseOffset, closeIdx);
  }

  // Blank HTML comments while preserving newlines so commented-out tags are ignored and line offsets stay exact
  templateContent = templateContent.replace(/<!--[\s\S]*?-->/g, (comment) =>
    comment.replace(/[^\n]/g, ' ')
  );

  const voidHtmlTags = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'param',
    'source',
    'track',
    'wbr',
  ]);
  const stack: Array<{ tag: string; classes: string[] }> = [];
  const tagRegex = /<(\/?)([A-Za-z][A-Za-z0-9_.-]*)((?:"[^"]*"|'[^']*'|[^>"'/]|\/(?!>))*)(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(templateContent)) !== null) {
    const isClosing = m[1] === '/';
    const tagName = m[2]!;
    const attrs = m[3] ?? '';
    const isSelfClosing = m[4] === '/' || voidHtmlTags.has(tagName.toLowerCase());

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]!.tag === tagName) {
          stack.splice(i);
          break;
        }
      }
      continue;
    }

    const classSet = new Set<string>();
    const staticClassMatch = /(?:^|\s)(?:className|class)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
    const rawStatic = (staticClassMatch?.[1] ?? staticClassMatch?.[2] ?? '').trim();
    for (const token of rawStatic.split(/\s+/)) {
      if (token) classSet.add(token);
    }

    // Parse Vue dynamic `:class="..."` / `v-bind:class="..."` expressions via Babel
    const dynClassMatch = /(?:^|\s)(?::class|v-bind:class)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
    const rawDyn = (dynClassMatch?.[1] ?? dynClassMatch?.[2] ?? '').trim();
    if (rawDyn) {
      try {
        const parsedExpr = babel.parseSync(`(${rawDyn})`, {
          filename: 'vue-class-expr.ts',
          babelrc: false,
          configFile: false,
          sourceType: 'script',
          parserOpts: { plugins: ['typescript'] },
        });
        const stmt = parsedExpr?.program.body[0];
        if (stmt && t.isExpressionStatement(stmt)) {
          collectClassNamesFromExpression(stmt.expression, classSet);
        }
      } catch {
        // Ignore unparseable template binding expressions
      }
    }

    const classes = [...classSet];
    const parent = stack[stack.length - 1];
    if (parent && parent.classes.length > 0 && classes.length > 0) {
      parentChildClassPairs.push({ parentClasses: parent.classes, childClasses: classes });
    }
    if (tagName === 'Button' || (isVueFile && tagName === 'button')) {
      buttons.push({
        line: countLineAtOffset(file.content, templateBaseOffset + m.index),
        classes,
      });
    }
    if (!isSelfClosing) {
      stack.push({ tag: tagName, classes });
    }
  }

  return { parentChildClassPairs, buttons };
}

function extractVueEmbeddedStyleBlocks(file: TaroAuditFile): ParsedCssBlock[] {
  if (!file.relativePath.toLowerCase().endsWith('.vue')) return [];
  const allBlocks: ParsedCssBlock[] = [];
  const styleRegex = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
  let m: RegExpExecArray | null;

  while ((m = styleRegex.exec(file.content)) !== null) {
    const attrs = m[1] ?? '';
    const body = m[2] ?? '';
    const openEnd = m[0].indexOf('>');
    if (openEnd === -1) continue;
    const bodyOffset = m.index + openEnd + 1;
    const lineOffset = countLineAtOffset(file.content, bodyOffset) - 1;
    const isPreproc = /\blang\s*=\s*['"]?(scss|less|sass)['"]?/i.test(attrs);

    const parsed = parseStylesheetBlocks(body, isPreproc);
    const baseBlockIndex = allBlocks.length;
    for (const block of parsed) {
      allBlocks.push({
        ...block,
        selectorLine: block.selectorLine + lineOffset,
        ...(block.parentBlockIndex !== undefined
          ? { parentBlockIndex: block.parentBlockIndex + baseBlockIndex }
          : {}),
        declarations: block.declarations.map((d) => ({
          ...d,
          line: d.line + lineOffset,
        })),
      });
    }
  }

  return allBlocks;
}

function resolveCompanionStylesheets(
  markupFile: TaroAuditFile,
  stylesheetFiles: ReadonlyArray<TaroAuditFile>
): TaroAuditFile[] {
  const normMarkup = normalizePosixPath(markupFile.relativePath);
  const markupDir = posix.dirname(normMarkup);
  const byNormPath = new Map(
    stylesheetFiles.map((sf) => [normalizePosixPath(sf.relativePath), sf])
  );

  const matched: TaroAuditFile[] = [];
  const seen = new Set<string>();

  const importRegex = /import\s+(?:[^'"]+\s+from\s+)?['"]([^'"]+\.(?:css|less|scss|sass|wxss))['"]/gi;
  let m: RegExpExecArray | null;
  while ((m = importRegex.exec(markupFile.content)) !== null) {
    const importTarget = m[1]!;
    const resolved = normalizePosixPath(
      importTarget.startsWith('.')
        ? posix.join(markupDir === '.' ? '' : markupDir, importTarget)
        : importTarget
    );
    const found = byNormPath.get(resolved);
    if (found && !seen.has(resolved)) {
      seen.add(resolved);
      matched.push(found);
    }
  }

  if (matched.length > 0) {
    return matched;
  }

  // Fallback: stylesheets in the same directory
  for (const sf of stylesheetFiles) {
    const normSf = normalizePosixPath(sf.relativePath);
    if (posix.dirname(normSf) === markupDir && !seen.has(normSf)) {
      seen.add(normSf);
      matched.push(sf);
    }
  }

  return matched;
}

function countLineAtOffset(content: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < content.length; i++) {
    if (content[i] === '\n') line += 1;
  }
  return line;
}

function hasComponentExport(content: string): boolean {
  if (/export\s+(?:default\s+)?(?:function|const|class)\s+[A-Z][a-zA-Z0-9_]*/.test(content)) {
    return true;
  }
  if (/export\s+default\b/.test(content) && /<(?:View|Text|Button|Image|ScrollView)\b/.test(content)) {
    return true;
  }
  return false;
}

/**
 * Audits Taro / WeApp Mini Program stylesheets and component TSX/JSX sources for real
 * production compatibility traps (CSS selectors, Button::after border reset, safe-area
 * inset, flex-row min-width overflow, unsnapped hex tokens, and virtualHost hints).
 */
export function auditTaroCompatibility(
  files: ReadonlyArray<TaroAuditFile>,
  options: TaroStaticAuditOptions = {}
): TaroStaticAuditResult {
  const violations: InvariantViolation[] = [];
  const stylesheetFiles = files.filter((f) => isStylesheetPath(f.relativePath));
  const markupFiles = files.filter((f) => isMarkupPath(f.relativePath));
  const maxDeltaE = options.maxColorDeltaE ?? 3.5;

  // Pre-parse all markup files via Babel AST, standalone stylesheets, and Vue SFC <style> blocks
  const parsedByPath = new Map<string, ParsedCssBlock[]>();
  const vueEmbeddedStylesByPath = new Map<string, ParsedCssBlock[]>();
  const styleAuditTargets: Array<{ relativePath: string; blocks: ParsedCssBlock[] }> = [];
  const markupInfoByPath = new Map<string, ExtractedMarkupInfo>();
  const rowContainerClassesGlobal = new Set<string>();
  const jsxParentChildPairs: Array<{ parentClasses: string[]; childClasses: string[] }> = [];

  for (const mf of markupFiles) {
    const normPath = normalizePosixPath(mf.relativePath);
    const info = extractMarkupInfoViaAst(mf);
    markupInfoByPath.set(normPath, info);
    jsxParentChildPairs.push(...info.parentChildClassPairs);

    if (mf.relativePath.toLowerCase().endsWith('.vue')) {
      const vueBlocks = extractVueEmbeddedStyleBlocks(mf);
      if (vueBlocks.length > 0) {
        vueEmbeddedStylesByPath.set(normPath, vueBlocks);
        styleAuditTargets.push({ relativePath: mf.relativePath, blocks: vueBlocks });
        for (const block of vueBlocks) {
          if (!block.isAtRule && isFlexRowBlock(block)) {
            for (const cls of extractClassNamesFromSelector(block.resolvedSelector)) {
              rowContainerClassesGlobal.add(cls);
            }
          }
        }
      }
    }
  }

  for (const sf of stylesheetFiles) {
    const isPreproc = /\.(less|scss|sass)$/i.test(sf.relativePath);
    const blocks = parseStylesheetBlocks(sf.content, isPreproc);
    parsedByPath.set(normalizePosixPath(sf.relativePath), blocks);
    styleAuditTargets.push({ relativePath: sf.relativePath, blocks });
    for (const block of blocks) {
      if (!block.isAtRule && isFlexRowBlock(block)) {
        for (const cls of extractClassNamesFromSelector(block.resolvedSelector)) {
          rowContainerClassesGlobal.add(cls);
        }
      }
    }
  }

  // Child classes inside JSX/Vue flex-direction: row containers
  const jsxRowChildClasses = new Set<string>();
  for (const pair of jsxParentChildPairs) {
    if (pair.parentClasses.some((c) => rowContainerClassesGlobal.has(c))) {
      for (const childCls of pair.childClasses) {
        jsxRowChildClasses.add(childCls);
      }
    }
  }

  // 1. Audit stylesheets & Vue SFC <style> blocks (rules a, c, d, e)
  for (const sf of styleAuditTargets) {
    const blocks = sf.blocks;

    // Pre-collect selectors that declare safe-area-inset-bottom anywhere in this stylesheet
    const selectorsWithSafeArea = new Set<string>();
    const rowSelectorsInFile = new Set<string>();
    for (const block of blocks) {
      if (block.isAtRule) continue;
      if (isFlexRowBlock(block)) {
        for (const part of splitSelectorList(block.resolvedSelector)) {
          rowSelectorsInFile.add(part);
        }
      }
      const hasSafeArea = block.declarations.some((d) =>
        /\b(?:env|constant)\(\s*safe-area-inset-bottom\s*\)/i.test(d.value)
      );
      if (hasSafeArea) {
        for (const part of splitSelectorList(block.resolvedSelector)) {
          selectorsWithSafeArea.add(part);
        }
      }
    }

    for (const block of blocks) {
      if (block.isAtRule) continue;

      const selectorParts = splitSelectorList(block.resolvedSelector);

      // Rule (a): Unsupported wildcard selector (*) or general sibling combinator (~)
      for (const sel of selectorParts) {
        const withoutAttrs = stripAttributeSelectors(sel);
        if (/(?:^|[\s,+>~:(])\*(?=$|[\s,+>~:.\[#)])/.test(withoutAttrs)) {
          violations.push({
            ruleId: 'TARO_STATIC_INCOMPATIBLE',
            severity: 'blocker',
            scenario: 'BASELINE',
            sourceLoc: `${sf.relativePath}:${block.selectorLine}`,
            selector: sel,
            measuredValue: `Unsupported WXSS wildcard selector "${sel}"`,
            expectedConstraint:
              'WeApp/Taro WXSS does not support universal wildcard (*) selectors',
            suggestedFixHint:
              'Replace wildcard (*) with explicit class selectors on target View/Text nodes.',
          });
        }
        if (withoutAttrs.includes('~')) {
          violations.push({
            ruleId: 'TARO_STATIC_INCOMPATIBLE',
            severity: 'blocker',
            scenario: 'BASELINE',
            sourceLoc: `${sf.relativePath}:${block.selectorLine}`,
            selector: sel,
            measuredValue: `Unsupported WXSS general sibling combinator (~) in "${sel}"`,
            expectedConstraint:
              'WeApp/Taro WXSS / Skyline has inconsistent or unsupported general sibling (~) combinators',
            suggestedFixHint:
              'Use explicit modifier classes or flex gap instead of the general sibling (~) combinator.',
          });
        }
      }

      // Rule (c): Fixed bottom bar missing env(safe-area-inset-bottom)
      const hasFixedPos = block.declarations.some(
        (d) =>
          d.property === 'position' &&
          d.value.replace(/!important/gi, '').trim().toLowerCase() === 'fixed'
      );
      const hasBottomZero = block.declarations.some(
        (d) =>
          d.property === 'bottom' &&
          /^0(?:px|rpx|pt|em|rem|%)?$/i.test(d.value.replace(/!important/gi, '').trim())
      );
      if (hasFixedPos && hasBottomZero) {
        const covered = selectorParts.some((p) => selectorsWithSafeArea.has(p));
        if (!covered) {
          violations.push({
            ruleId: 'TARO_STATIC_INCOMPATIBLE',
            severity: 'blocker',
            scenario: 'BASELINE',
            sourceLoc: `${sf.relativePath}:${block.selectorLine}`,
            selector: block.resolvedSelector,
            measuredValue: 'position: fixed with bottom: 0 missing env(safe-area-inset-bottom)',
            expectedConstraint:
              'Fixed bottom bars must include env(safe-area-inset-bottom) for mobile safe-area clearance',
            suggestedFixHint:
              'Add padding-bottom: calc(<base> + env(safe-area-inset-bottom)); to the fixed bottom rule.',
          });
        }
      }

      // Rule (d): flex-direction: row with flex: 1 missing min-width: 0
      if (hasFlexGrowOne(block) && !hasMinWidthZero(block)) {
        const parentBlock =
          block.parentBlockIndex !== undefined ? blocks[block.parentBlockIndex] : undefined;
        const selfIsFlexRow = isFlexRowBlock(block);
        const parentIsFlexRow = parentBlock !== undefined && !parentBlock.isAtRule && isFlexRowBlock(parentBlock);
        const ancestorSelectorIsFlexRow = selectorParts.some((sel) => {
          for (const rowSel of rowSelectorsInFile) {
            if (sel !== rowSel && (sel.startsWith(`${rowSel} `) || sel.startsWith(`${rowSel}>`) || sel.startsWith(`${rowSel} >`))) {
              return true;
            }
          }
          return false;
        });
        const jsxParentIsFlexRow = extractClassNamesFromSelector(block.resolvedSelector).some(
          (cls) => jsxRowChildClasses.has(cls)
        );

        if (selfIsFlexRow || parentIsFlexRow || ancestorSelectorIsFlexRow || jsxParentIsFlexRow) {
          violations.push({
            ruleId: 'TARO_STATIC_INCOMPATIBLE',
            severity: 'warning',
            scenario: 'BASELINE',
            sourceLoc: `${sf.relativePath}:${block.selectorLine}`,
            selector: block.resolvedSelector,
            measuredValue: 'flex: 1 inside flex-direction: row without min-width: 0',
            expectedConstraint:
              'Flex-growing elements in row containers must specify min-width: 0 to prevent text squeeze/overflow',
            suggestedFixHint: 'Add min-width: 0; alongside flex: 1 in this rule.',
          });
        }
      }

      // Rule (e): Unsnapped hardcoded hex colors matching tokenMap within CIEDE2000 <= 3.5
      if (options.tokenMap && options.tokenMap.tokens.length > 0) {
        const hexRegex = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
        for (const decl of block.declarations) {
          // Skip variable definitions (--var, @var, $var) and alpha-only mask-image declarations
          if (
            decl.property.startsWith('--') ||
            decl.property.startsWith('@') ||
            decl.property.startsWith('$') ||
            decl.property === 'mask-image' ||
            decl.property === '-webkit-mask-image'
          ) {
            continue;
          }
          let hexMatch: RegExpExecArray | null;
          hexRegex.lastIndex = 0;
          while ((hexMatch = hexRegex.exec(decl.value)) !== null) {
            const rawHex = hexMatch[0]!;
            const snap = snapColorToToken(rawHex, options.tokenMap, maxDeltaE);
            if (snap.matched) {
              const recommendedRef =
                options.tokenMap.syntaxKind === 'css-var' && snap.mappedToken.startsWith('--')
                  ? `var(${snap.mappedToken})`
                  : snap.mappedToken;
              violations.push({
                ruleId: 'TARO_STATIC_INCOMPATIBLE',
                severity: 'warning',
                scenario: 'BASELINE',
                sourceLoc: `${sf.relativePath}:${decl.line}`,
                selector: block.resolvedSelector,
                measuredValue: `Hardcoded color ${rawHex} in "${decl.property}" (ΔE00=${snap.delta} to ${snap.mappedToken})`,
                expectedConstraint: `Hardcoded hex colors within CIEDE2000 <= ${maxDeltaE} of a design token must snap to the token`,
                suggestedFixHint: `Replace ${rawHex} with ${recommendedRef}.`,
              });
            }
          }
        }
      }
    }
  }

  // 2. Audit markup / component files (rules b and f)
  for (const mf of markupFiles) {
    const normMfPath = normalizePosixPath(mf.relativePath);
    const markupInfo =
      markupInfoByPath.get(normMfPath) ?? {
        parentChildClassPairs: [],
        buttons: [],
      };
    const companionSheets = resolveCompanionStylesheets(mf, stylesheetFiles);
    const companionBlocks = [
      ...(vueEmbeddedStylesByPath.get(normMfPath) ?? []),
      ...companionSheets.flatMap(
        (cs) => parsedByPath.get(normalizePosixPath(cs.relativePath)) ?? []
      ),
    ];

    const hasGlobalButtonAfterReset = companionBlocks.some((b) => {
      if (b.isAtRule) return false;
      const targetsButtonAfter = splitSelectorList(b.resolvedSelector).some((s) =>
        /(?:^|[\s,+>])(?:button|taro-button-core)\s*::?after\b/i.test(s)
      );
      return targetsButtonAfter && b.declarations.some(isBorderResetDeclaration);
    });

    const warnedButtonKeys = new Set<string>();
    for (const btn of markupInfo.buttons) {
      let hasReset = hasGlobalButtonAfterReset;
      if (!hasReset && btn.classes.length > 0) {
        hasReset = companionBlocks.some((b) => {
          if (b.isAtRule) return false;
          if (!b.declarations.some(isBorderResetDeclaration)) return false;
          return splitSelectorList(b.resolvedSelector).some((sel) => {
            if (!/::?after\b/i.test(sel)) return false;
            const selClasses = extractClassNamesFromSelector(sel);
            return btn.classes.some((cls) => selClasses.includes(cls));
          });
        });
      }

      if (!hasReset) {
        const dedupKey = btn.classes.length > 0 ? btn.classes.join('.') : '__anonymous_button__';
        if (warnedButtonKeys.has(dedupKey)) continue;
        warnedButtonKeys.add(dedupKey);

        const targetHint = btn.classes[0] ? `.${btn.classes[0]}::after` : 'button::after';
        violations.push({
          ruleId: 'TARO_STATIC_INCOMPATIBLE',
          severity: 'warning',
          scenario: 'BASELINE',
          sourceLoc: `${mf.relativePath}:${btn.line}`,
          selector: btn.classes[0] ? `.${btn.classes[0]}` : 'Button',
          measuredValue: 'Taro <Button> used without companion ::after border reset',
          expectedConstraint:
            'WeApp/Taro <Button> renders a default 1px ::after border unless explicitly reset',
          suggestedFixHint: `Add ${targetHint} { border: none; } in the companion stylesheet.`,
        });
      }
    }

    // Rule (f): Custom Taro component missing virtualHost: true hint (opt-in via checkVirtualHost)
    if (options.checkVirtualHost === true && hasComponentExport(mf.content)) {
      if (!/virtualHost\s*:\s*true/.test(mf.content)) {
        violations.push({
          ruleId: 'TARO_STATIC_INCOMPATIBLE',
          severity: 'warning',
          scenario: 'BASELINE',
          sourceLoc: `${mf.relativePath}:1`,
          measuredValue: 'Exported Taro custom component missing virtualHost: true option',
          expectedConstraint:
            'Custom Taro components nested in flex containers should configure options = { virtualHost: true }',
          suggestedFixHint:
            'Add Component.options = { virtualHost: true }; (or static options = { virtualHost: true }) so the custom component host node does not break flex layout.',
        });
      }
    }
  }

  const validatedViolations = violations.map((v) => InvariantViolationSchema.parse(v));
  const blockerCount = validatedViolations.filter((v) => v.severity === 'blocker').length;

  const summary = TaroStaticAuditSummarySchema.parse({
    filesScanned: files.length,
    issueCount: validatedViolations.length,
    blockerCount,
    passed: blockerCount === 0,
  });

  return {
    summary,
    violations: validatedViolations,
  };
}
