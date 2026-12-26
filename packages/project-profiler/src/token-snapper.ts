import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, relative, resolve } from 'node:path';
import { differenceCiede2000, formatHex, parse } from 'culori';
import {
  ProjectTokenMapSchema,
  type ProjectTokenMap,
  type StyleTokenEntry,
} from '@sturdyui/protocol';

const deltaE2000 = differenceCiede2000();

export interface TokenSnapMatch {
  matched: boolean;
  originalValue: string;
  mappedToken: string;
  delta: number;
}

export interface HarvestTokensOptions {
  repoRoot: string;
  styleFiles?: string[];
  styleGlobs?: string[];
}

function normalizeHex(raw: string): string | undefined {
  const parsed = parse(raw.trim());
  if (!parsed) return undefined;
  const hex = formatHex(parsed);
  return hex ? hex.toUpperCase() : undefined;
}

function parseNumericPt(raw: string): number | undefined {
  const trimmed = raw.trim();
  const pxMatch = /^(-?\d+(?:\.\d+)?)\s*(px|pt|rpx)?$/i.exec(trimmed);
  if (pxMatch) {
    const val = Number(pxMatch[1]);
    const unit = (pxMatch[2] ?? 'px').toLowerCase();
    return unit === 'rpx' ? val / 2 : val;
  }
  const remMatch = /^(-?\d+(?:\.\d+)?)\s*rem$/i.exec(trimmed);
  if (remMatch) {
    return Number(remMatch[1]) * 16;
  }
  return undefined;
}

function classifyToken(
  tokenName: string,
  rawValue: string,
  sourceFile: string
): StyleTokenEntry | undefined {
  const cleanValue = rawValue.replace(/!default|!important/gi, '').trim();
  if (!cleanValue) return undefined;

  const normalizedHex = normalizeHex(cleanValue);
  if (normalizedHex) {
    return {
      tokenName,
      rawValue: cleanValue,
      category: 'color',
      normalizedHex,
      sourceFile,
    };
  }

  const numericPtValue = parseNumericPt(cleanValue);
  if (numericPtValue !== undefined) {
    const lowerName = tokenName.toLowerCase();
    let category: StyleTokenEntry['category'] = 'spacing';
    if (/radius|rounded/.test(lowerName)) {
      category = 'radius';
    } else if (/font|text-size|fs-/.test(lowerName)) {
      category = 'font-size';
    }
    return {
      tokenName,
      rawValue: cleanValue,
      category,
      numericPtValue,
      sourceFile,
    };
  }

  if (/shadow/i.test(tokenName)) {
    return {
      tokenName,
      rawValue: cleanValue,
      category: 'shadow',
      sourceFile,
    };
  }

  return undefined;
}

function parseCssLikeVariables(
  content: string,
  ext: string,
  relFile: string
): { syntaxKind: ProjectTokenMap['syntaxKind']; tokens: StyleTokenEntry[] } {
  const stripped = content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

  const tokens: StyleTokenEntry[] = [];
  let syntaxKind: ProjectTokenMap['syntaxKind'] = 'css-var';
  let regex: RegExp;

  if (ext === '.less') {
    syntaxKind = 'less-var';
    regex = /(@[a-zA-Z0-9_-]+)\s*:\s*([^;\n]+);/g;
  } else if (ext === '.scss' || ext === '.sass') {
    syntaxKind = 'scss-var';
    regex = /(\$[a-zA-Z0-9_-]+)\s*:\s*([^;\n]+);/g;
  } else {
    syntaxKind = 'css-var';
    regex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;\n]+);/g;
  }

  let match: RegExpExecArray | null;
  while ((match = regex.exec(stripped)) !== null) {
    const tokenName = match[1]!.trim();
    const rawValue = match[2]!.trim();
    const entry = classifyToken(tokenName, rawValue, relFile);
    if (entry) {
      tokens.push(entry);
    }
  }

  return { syntaxKind, tokens };
}

function parseTailwindConfig(content: string, relFile: string): StyleTokenEntry[] {
  const tokens: StyleTokenEntry[] = [];
  const sections: Array<{ key: string; prefix: string; forcedCategory?: StyleTokenEntry['category'] }> = [
    { key: 'colors', prefix: 'color-', forcedCategory: 'color' },
    { key: 'spacing', prefix: 'space-', forcedCategory: 'spacing' },
    { key: 'borderRadius', prefix: 'rounded-', forcedCategory: 'radius' },
    { key: 'fontSize', prefix: 'text-', forcedCategory: 'font-size' },
  ];

  for (const sec of sections) {
    const secRegex = new RegExp(`${sec.key}\\s*:\\s*\\{([\\s\\S]*?)\\}`, 'm');
    const secMatch = secRegex.exec(content);
    if (!secMatch) continue;
    const body = secMatch[1]!;
    const pairRegex = /['"]?([a-zA-Z0-9_-]+)['"]?\s*:\s*['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(body)) !== null) {
      const tokenName = `${sec.prefix}${m[1]}`;
      const rawValue = m[2]!;
      const entry = classifyToken(tokenName, rawValue, relFile);
      if (entry) {
        if (sec.forcedCategory) entry.category = sec.forcedCategory;
        tokens.push(entry);
      }
    }
  }
  return tokens;
}

function walkStyleFiles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const full = resolve(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walkStyleFiles(full, acc);
    } else if (
      /\.(css|less|scss)$/i.test(name) ||
      /^tailwind\.config\.(js|ts|cjs|mjs)$/i.test(name)
    ) {
      acc.push(full);
    }
  }
  return acc;
}

function globPatternToRegex(pattern: string): RegExp {
  const normalized = pattern.split('\\').join('/').replace(/^\.\//, '');
  let regexStr = '^';
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i]!;
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          regexStr += '(?:.*/)?';
          i += 3;
        } else {
          regexStr += '.*';
          i += 2;
        }
      } else {
        regexStr += '[^/]*';
        i += 1;
      }
    } else if (ch === '?') {
      regexStr += '[^/]';
      i += 1;
    } else if (ch === '{') {
      const closeIdx = normalized.indexOf('}', i + 1);
      if (closeIdx !== -1) {
        const alts = normalized
          .slice(i + 1, closeIdx)
          .split(',')
          .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        regexStr += `(?:${alts.join('|')})`;
        i = closeIdx + 1;
      } else {
        regexStr += '\\{';
        i += 1;
      }
    } else {
      regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr);
}

function resolveStyleInputs(absRoot: string, patterns?: string[]): string[] {
  if (!patterns || patterns.length === 0) {
    return walkStyleFiles(absRoot);
  }
  const matched = new Set<string>();
  const allCandidates = walkStyleFiles(absRoot);

  for (const pat of patterns) {
    const hasGlobMeta = /[*?{}]/.test(pat);
    if (!hasGlobMeta) {
      const absFile = resolve(absRoot, pat);
      if (existsSync(absFile)) {
        matched.add(absFile);
      }
      continue;
    }
    const regex = globPatternToRegex(pat);
    for (const candidate of allCandidates) {
      const rel = relative(absRoot, candidate).split('\\').join('/');
      if (regex.test(rel)) {
        matched.add(candidate);
      }
    }
  }
  return [...matched].sort();
}

export function harvestProjectTokens(
  options: HarvestTokensOptions
): ProjectTokenMap {
  const absRoot = resolve(options.repoRoot);
  const patterns = options.styleGlobs ?? options.styleFiles;
  const files = resolveStyleInputs(absRoot, patterns);

  const tokens: StyleTokenEntry[] = [];
  const syntaxCounts = new Map<ProjectTokenMap['syntaxKind'], number>();

  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const relFile = relative(absRoot, file).split('\\').join('/');
    const ext = extname(file).toLowerCase();

    if (/tailwind\.config\./i.test(file)) {
      const twTokens = parseTailwindConfig(content, relFile);
      tokens.push(...twTokens);
      if (twTokens.length > 0) {
        syntaxCounts.set(
          'tailwind-class',
          (syntaxCounts.get('tailwind-class') ?? 0) + twTokens.length
        );
      }
    } else {
      const parsed = parseCssLikeVariables(content, ext, relFile);
      tokens.push(...parsed.tokens);
      if (parsed.tokens.length > 0) {
        syntaxCounts.set(
          parsed.syntaxKind,
          (syntaxCounts.get(parsed.syntaxKind) ?? 0) + parsed.tokens.length
        );
      }
    }
  }

  let dominantSyntax: ProjectTokenMap['syntaxKind'] = 'css-var';
  let maxCount = 0;
  for (const [kind, count] of syntaxCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantSyntax = kind;
    }
  }

  return ProjectTokenMapSchema.parse({
    syntaxKind: dominantSyntax,
    tokens,
  });
}

/**
 * Snaps a raw hex color to the nearest project token in CIELAB space using CIEDE2000 (default <= 3.5).
 */
export function snapColorToToken(
  rawHex: string,
  tokenMap: ProjectTokenMap,
  maxDeltaE = 3.5
): TokenSnapMatch {
  const normalized = normalizeHex(rawHex);
  if (!normalized) {
    return {
      matched: false,
      originalValue: rawHex,
      mappedToken: rawHex,
      delta: Number.POSITIVE_INFINITY,
    };
  }

  let bestToken: StyleTokenEntry | undefined;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const token of tokenMap.tokens) {
    if (token.category !== 'color' || !token.normalizedHex) continue;
    const d = deltaE2000(normalized, token.normalizedHex);
    if (d <= maxDeltaE && d < bestDelta) {
      bestDelta = d;
      bestToken = token;
    }
  }

  if (bestToken) {
    return {
      matched: true,
      originalValue: normalized,
      mappedToken: bestToken.tokenName,
      delta: Math.round(bestDelta * 1000) / 1000,
    };
  }

  return {
    matched: false,
    originalValue: normalized,
    mappedToken: normalized,
    delta: Number.POSITIVE_INFINITY,
  };
}

/**
 * Snaps a numeric pt value (spacing, font-size, or radius) to a project token within `maxDeltaPt` (default 1px).
 */
export function snapNumericToToken(
  valuePt: number,
  category: 'spacing' | 'font-size' | 'radius',
  tokenMap: ProjectTokenMap,
  maxDeltaPt = 1
): TokenSnapMatch {
  let bestToken: StyleTokenEntry | undefined;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const token of tokenMap.tokens) {
    if (token.category !== category || token.numericPtValue === undefined) continue;
    const d = Math.abs(token.numericPtValue - valuePt);
    if (d <= maxDeltaPt && d < bestDelta) {
      bestDelta = d;
      bestToken = token;
    }
  }

  if (bestToken) {
    return {
      matched: true,
      originalValue: `${valuePt}px`,
      mappedToken: bestToken.tokenName,
      delta: Math.round(bestDelta * 1000) / 1000,
    };
  }

  return {
    matched: false,
    originalValue: `${valuePt}px`,
    mappedToken: `${valuePt}px`,
    delta: Number.POSITIVE_INFINITY,
  };
}
