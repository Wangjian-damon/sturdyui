import {
  ProjectTokenMapSchema,
  type ProjectTokenMap,
  type StyleTokenEntry,
} from '@sturdyui/protocol';

export interface ParseW3cDtcgOptions {
  syntaxKind?: ProjectTokenMap['syntaxKind'];
  sourceFile?: string;
}

interface CollectedDtcgToken {
  path: string[];
  dotPath: string;
  dtcgType?: string;
  rawValue: unknown;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function toKebabSegment(seg: string): string {
  return seg
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function formatDtcgTokenName(
  path: readonly string[],
  syntaxKind: ProjectTokenMap['syntaxKind']
): string {
  const slug = path.map(toKebabSegment).filter(Boolean).join('-') || 'token';
  switch (syntaxKind) {
    case 'css-var':
      return `--${slug}`;
    case 'less-var':
      return `@${slug}`;
    case 'scss-var':
      return `$${slug}`;
    case 'tailwind-class':
    case 'swift-token':
      return slug;
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function linearSrgbToGamma(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function oklchToSrgbHex(l: number, c: number, hDeg: number): string {
  const hRad = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  const toHexByte = (v: number) =>
    Math.max(0, Math.min(255, Math.round(linearSrgbToGamma(v) * 255)))
      .toString(16)
      .padStart(2, '0');

  return `#${toHexByte(rLin)}${toHexByte(gLin)}${toHexByte(bLin)}`.toUpperCase();
}

function normalizeDtcgColor(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const hex3 = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
    if (hex3) {
      const [r, g, b] = hex3[1]!.split('');
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    const hex6or8 = /^#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/.exec(trimmed);
    if (hex6or8) {
      return `#${hex6or8[1]}`.toUpperCase();
    }
    const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(trimmed);
    if (rgbMatch) {
      const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
      const r = clamp(Number(rgbMatch[1])).toString(16).padStart(2, '0');
      const g = clamp(Number(rgbMatch[2])).toString(16).padStart(2, '0');
      const b = clamp(Number(rgbMatch[3])).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`.toUpperCase();
    }
    return undefined;
  }

  // W3C DTCG v2025.10 Color Object: { colorSpace, components, alpha?, hex? }
  if (isPlainRecord(value)) {
    if (typeof value.hex === 'string') {
      const fromHex = normalizeDtcgColor(value.hex);
      if (fromHex) return fromHex;
    }
    const colorSpace =
      typeof value.colorSpace === 'string'
        ? value.colorSpace.trim().toLowerCase()
        : 'srgb';
    if (Array.isArray(value.components) && value.components.length >= 3) {
      // W3C DTCG v2025.10 permits the literal "none" for powerless color channels (e.g. achromatic OKLCH hue)
      const nums = value.components.slice(0, 3).map((c) =>
        typeof c === 'string' && c.trim().toLowerCase() === 'none' ? 0 : Number(c)
      );
      if (!nums.every((n) => Number.isFinite(n))) {
        return undefined;
      }
      if (colorSpace === 'srgb' || colorSpace === 'srgb-linear') {
        const isUnitRange = nums.every((n) => n >= 0 && n <= 1);
        const toHexByte = (n: number) => {
          const unit = isUnitRange ? n : n / 255;
          const gamma = colorSpace === 'srgb-linear' ? linearSrgbToGamma(unit) : clamp01(unit);
          return Math.max(0, Math.min(255, Math.round(gamma * 255)))
            .toString(16)
            .padStart(2, '0');
        };
        return `#${toHexByte(nums[0]!)}${toHexByte(nums[1]!)}${toHexByte(nums[2]!)}`.toUpperCase();
      }
      if (colorSpace === 'oklch') {
        return oklchToSrgbHex(nums[0]!, nums[1]!, nums[2]!);
      }
      // Unsupported wide-gamut space without hex fallback: avoid corrupting RGB channels
      return undefined;
    }
  }
  return undefined;
}

function normalizeDtcgDimension(
  value: unknown
): { rawValue: string; numericPtValue: number } | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { rawValue: `${value}px`, numericPtValue: value };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = /^(-?\d+(?:\.\d+)?)\s*(px|pt|rem|rpx)?$/i.exec(trimmed);
    if (!match) return undefined;
    const num = Number(match[1]);
    const unit = (match[2] ?? 'px').toLowerCase();
    const numericPtValue = unit === 'rem' ? num * 16 : unit === 'rpx' ? num / 2 : num;
    return { rawValue: `${num}${unit}`, numericPtValue };
  }
  if (isPlainRecord(value) && typeof value.value === 'number' && Number.isFinite(value.value)) {
    const unit = typeof value.unit === 'string' ? value.unit.toLowerCase() : 'px';
    const numericPtValue =
      unit === 'rem' ? value.value * 16 : unit === 'rpx' ? value.value / 2 : value.value;
    return { rawValue: `${value.value}${unit}`, numericPtValue };
  }
  return undefined;
}

function inferDimensionCategory(
  dtcgType: string | undefined,
  dotPath: string
): 'spacing' | 'font-size' | 'radius' {
  const lowerType = (dtcgType ?? '').toLowerCase();
  if (lowerType === 'fontsize' || lowerType === 'font-size') return 'font-size';
  if (lowerType === 'borderradius' || lowerType === 'border-radius') return 'radius';
  if (lowerType === 'spacing') return 'spacing';

  const lowerPath = dotPath.toLowerCase();
  if (/radius|rounded|corner/.test(lowerPath)) return 'radius';
  if (/font[-_.]?size|text[-_.]?size|typography|(^|\.)fs([-_.]|$)/.test(lowerPath)) {
    return 'font-size';
  }
  return 'spacing';
}

function collectDtcgTokens(
  node: Record<string, unknown>,
  path: string[],
  inheritedType: string | undefined,
  acc: CollectedDtcgToken[]
): void {
  const currentType = typeof node.$type === 'string' ? node.$type : inheritedType;

  if (Object.prototype.hasOwnProperty.call(node, '$value')) {
    acc.push({
      path,
      dotPath: path.join('.'),
      dtcgType: currentType,
      rawValue: node.$value,
    });
    return;
  }

  for (const [key, child] of Object.entries(node)) {
    if (!isPlainRecord(child)) continue;
    if (key === '$root' && Object.prototype.hasOwnProperty.call(child, '$value')) {
      acc.push({
        path,
        dotPath: path.join('.'),
        dtcgType: typeof child.$type === 'string' ? child.$type : currentType,
        rawValue: child.$value,
      });
      continue;
    }
    if (key.startsWith('$')) continue;
    collectDtcgTokens(child, [...path, key], currentType, acc);
  }
}

/**
 * Parses W3C Design Tokens Format Module (v2025.10) JSON exported from Figma Variables
 * into a validated `@sturdyui/protocol` ProjectTokenMap.
 * Supports nested `$type` inheritance, `{group.token}` alias references, sRGB/OKLCH
 * structured `color` objects, and `dimension` / `fontSize` / `borderRadius` / `shadow`.
 */
export function parseW3cDtcgTokens(
  dtcgJson: Record<string, unknown>,
  options: ParseW3cDtcgOptions = {}
): ProjectTokenMap {
  const syntaxKind: ProjectTokenMap['syntaxKind'] = options.syntaxKind ?? 'css-var';
  const collected: CollectedDtcgToken[] = [];
  collectDtcgTokens(dtcgJson, [], undefined, collected);

  const byDotPath = new Map<string, CollectedDtcgToken>(
    collected.map((item) => [item.dotPath, item])
  );

  const resolveValue = (
    rawValue: unknown,
    dtcgType: string | undefined,
    visited: Set<string>
  ): { value: unknown; dtcgType?: string } => {
    if (typeof rawValue === 'string') {
      const aliasMatch = /^\{([^{}]+)\}$/.exec(rawValue.trim());
      if (aliasMatch) {
        const refPath = aliasMatch[1]!.trim();
        if (!visited.has(refPath)) {
          const target = byDotPath.get(refPath);
          if (target) {
            visited.add(refPath);
            return resolveValue(target.rawValue, dtcgType ?? target.dtcgType, visited);
          }
        }
      }
    }
    return { value: rawValue, dtcgType };
  };

  const tokens: StyleTokenEntry[] = [];

  for (const item of collected) {
    const resolved = resolveValue(item.rawValue, item.dtcgType, new Set([item.dotPath]));
    const lowerType = (resolved.dtcgType ?? '').toLowerCase();
    const tokenName = formatDtcgTokenName(item.path, syntaxKind);

    if (lowerType === 'color' || (!lowerType && normalizeDtcgColor(resolved.value) !== undefined)) {
      const normalizedHex = normalizeDtcgColor(resolved.value);
      if (normalizedHex) {
        tokens.push({
          tokenName,
          rawValue: normalizedHex,
          category: 'color',
          normalizedHex,
          ...(options.sourceFile ? { sourceFile: options.sourceFile } : {}),
        });
      }
      continue;
    }

    if (
      lowerType === 'dimension' ||
      lowerType === 'fontsize' ||
      lowerType === 'font-size' ||
      lowerType === 'borderradius' ||
      lowerType === 'border-radius' ||
      lowerType === 'spacing' ||
      !lowerType
    ) {
      const dim = normalizeDtcgDimension(resolved.value);
      if (dim) {
        tokens.push({
          tokenName,
          rawValue: dim.rawValue,
          category: inferDimensionCategory(resolved.dtcgType, item.dotPath),
          numericPtValue: dim.numericPtValue,
          ...(options.sourceFile ? { sourceFile: options.sourceFile } : {}),
        });
      }
      continue;
    }

    if (lowerType === 'shadow') {
      let shadowRaw: string | undefined;
      if (typeof resolved.value === 'string' && resolved.value.trim().length > 0) {
        shadowRaw = resolved.value.trim();
      } else if (isPlainRecord(resolved.value)) {
        const ox = normalizeDtcgDimension(resolved.value.offsetX)?.rawValue ?? '0px';
        const oy = normalizeDtcgDimension(resolved.value.offsetY)?.rawValue ?? '0px';
        const blur = normalizeDtcgDimension(resolved.value.blur)?.rawValue ?? '0px';
        const spread = normalizeDtcgDimension(resolved.value.spread)?.rawValue ?? '0px';
        const color = normalizeDtcgColor(resolved.value.color) ?? '#000000';
        shadowRaw = `${ox} ${oy} ${blur} ${spread} ${color}`;
      }
      if (shadowRaw) {
        tokens.push({
          tokenName,
          rawValue: shadowRaw,
          category: 'shadow',
          ...(options.sourceFile ? { sourceFile: options.sourceFile } : {}),
        });
      }
    }
  }

  return ProjectTokenMapSchema.parse({
    syntaxKind,
    tokens,
  });
}
