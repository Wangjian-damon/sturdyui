import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import {
  AestheticPackSchema,
  AestheticProfileSchema,
  type AestheticPack,
  type AestheticProfile,
} from '@sturdyui/protocol';

const MAX_AESTHETIC_PACK_BYTES = 256 * 1024;

export const BUILTIN_AESTHETIC_PACK_IDS = [
  'linear-monochrome',
  'apple-ceramic',
  'swiss-editorial',
  'stripe-luminous',
  'wechat-utility',
  'brutalist-studio',
] as const;

export type BuiltinAestheticPackId = (typeof BUILTIN_AESTHETIC_PACK_IDS)[number];

export function isBuiltinAestheticPackId(
  value: string
): value is BuiltinAestheticPackId {
  return (BUILTIN_AESTHETIC_PACK_IDS as readonly string[]).includes(value);
}

const BUILTIN_AESTHETIC_PACKS: Record<BuiltinAestheticPackId, AestheticPack> = {
  'linear-monochrome': {
    schemaVersion: '1.0',
    id: 'linear-monochrome',
    name: 'Linear Monochrome Precision',
    description:
      'Restrained dark neutral workstation with 1px structural hairlines, crisp top highlights, tabular metrics, and strict 90/9/1 color discipline.',
    surfacePolarity: 'dark',
    accentHex: '#E4E4E7',
    fontFamilies: {
      display: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    profile: {
      presetId: 'linear-monochrome',
      density: 'compact',
      surfaceCraft: 'hairline-precision',
      colorStrategy: 'monochrome-90-9-1',
      geometryGrammar: 'precision-crisp',
      maxAccentAreaPct: 8,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 1.65,
      displayTrackingEm: -0.025,
      requireTabularNums: true,
      maxRadiusPt: 12,
      forbidUniformCardWall: false,
      bannedPatterns: [
        'gradient-glow-blobs',
        'emoji-as-ui-icon',
        'nested-bordered-cards',
        'neon-drop-shadow',
      ],
      notes: [
        'Reserve chromatic hues strictly for semantic status dots and single primary focal actions.',
        'Separate regions via subtle neutral luminance steps and 1px hairlines (with subtle top inset highlight on dark surfaces).',
      ],
    },
  },
  'apple-ceramic': {
    schemaVersion: '1.0',
    id: 'apple-ceramic',
    name: 'Apple Ceramic Tactile',
    description:
      'Warm ceramic light surfaces with generous padding, dual-layer soft ambient elevation, tactile pill controls, and disciplined single accent.',
    surfacePolarity: 'light',
    accentHex: '#18181B',
    fontFamilies: {
      display: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', sans-serif",
      body: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', sans-serif",
      mono: "'SF Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    profile: {
      presetId: 'apple-ceramic',
      density: 'balanced',
      surfaceCraft: 'tactile-layered',
      colorStrategy: 'monochrome-90-9-1',
      geometryGrammar: 'tactile-soft',
      maxAccentAreaPct: 12,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 1.75,
      displayTrackingEm: -0.02,
      requireTabularNums: true,
      maxRadiusPt: 24,
      forbidUniformCardWall: true,
      bannedPatterns: [
        'gradient-glow-blobs',
        'emoji-as-ui-icon',
        'nested-bordered-cards',
        'heavy-drop-shadow',
      ],
      notes: [
        'Favor single-layer grouped cards over neutral canvas; avoid nesting bordered cards inside cards.',
        'Pair optical-size tight display tracking with tabular-nums on financial and time metrics.',
      ],
    },
  },
  'swiss-editorial': {
    schemaVersion: '1.0',
    id: 'swiss-editorial',
    name: 'Swiss Editorial Paper',
    description:
      'High typographic tension, crisp editorial hierarchy, warm paper canvas, hairline rules instead of boxes, and sharp architectural geometry.',
    surfacePolarity: 'light',
    accentHex: '#B91C1C',
    fontFamilies: {
      display: "'Instrument Serif', 'Georgia', 'Songti SC', 'Noto Serif SC', serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    profile: {
      presetId: 'swiss-editorial',
      density: 'editorial',
      surfaceCraft: 'borderless-tonal',
      colorStrategy: 'warm-paper',
      geometryGrammar: 'sharp-swiss',
      maxAccentAreaPct: 8,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 2.2,
      displayTrackingEm: -0.03,
      requireTabularNums: true,
      maxRadiusPt: 6,
      forbidUniformCardWall: true,
      bannedPatterns: [
        'gradient-glow-blobs',
        'emoji-as-ui-icon',
        'nested-bordered-cards',
        'heavy-drop-shadow',
      ],
      notes: [
        'Establish hierarchy via dramatic typographic scale (>= 2.2x display-to-body) and whitespace rather than rounded boxes.',
        'Use crisp horizontal hairline rules and sharp 0-6pt corners.',
      ],
    },
  },
  'stripe-luminous': {
    schemaVersion: '1.0',
    id: 'stripe-luminous',
    name: 'Stripe Luminous Craft',
    description:
      'Airy commercial clarity with layered micro-elevation shadows, refined chromatic accent discipline, and clean focal asymmetry.',
    surfacePolarity: 'light',
    accentHex: '#4F46E5',
    fontFamilies: {
      display: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    profile: {
      presetId: 'stripe-luminous',
      density: 'airy',
      surfaceCraft: 'tactile-layered',
      colorStrategy: 'chromatic-accent',
      geometryGrammar: 'precision-crisp',
      maxAccentAreaPct: 16,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 2.0,
      displayTrackingEm: -0.03,
      requireTabularNums: true,
      maxRadiusPt: 16,
      forbidUniformCardWall: true,
      bannedPatterns: [
        'emoji-as-ui-icon',
        'nested-bordered-cards',
      ],
      notes: [
        'Use multi-layered low-opacity ambient shadows (e.g. 0 1px 2px + 0 8px 24px rgba) instead of heavy blurry gray shadows.',
      ],
    },
  },
  'wechat-utility': {
    schemaVersion: '1.0',
    id: 'wechat-utility',
    name: 'WeChat Calm Utility',
    description:
      'Clean mobile-first utility surfaces with high-legibility typography, 1px inset separators, and restrained single semantic accent.',
    surfacePolarity: 'light',
    accentHex: '#07C160',
    fontFamilies: {
      display: "'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif",
      body: "'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif",
      mono: 'SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    profile: {
      presetId: 'wechat-utility',
      density: 'balanced',
      surfaceCraft: 'hairline-precision',
      colorStrategy: 'monochrome-90-9-1',
      geometryGrammar: 'precision-crisp',
      maxAccentAreaPct: 12,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 1.5,
      displayTrackingEm: -0.01,
      requireTabularNums: true,
      maxRadiusPt: 14,
      forbidUniformCardWall: false,
      bannedPatterns: [
        'gradient-glow-blobs',
        'emoji-as-ui-icon',
        'nested-bordered-cards',
      ],
      notes: [
        'Keep mobile financial and utility lists scannable with crisp 1px inset dividers and zero decorative clutter.',
      ],
    },
  },
  'brutalist-studio': {
    schemaVersion: '1.0',
    id: 'brutalist-studio',
    name: 'Brutalist Studio Ink',
    description:
      'Unapologetic stark contrast, 0-2pt razor corners, bold display scale, visible structural ink rules, and disciplined signal color.',
    surfacePolarity: 'light',
    accentHex: '#EA580C',
    fontFamilies: {
      display: "'Space Grotesk', 'Helvetica Neue', 'PingFang SC', sans-serif",
      body: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      mono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    profile: {
      presetId: 'brutalist-studio',
      density: 'editorial',
      surfaceCraft: 'brutalist-ink',
      colorStrategy: 'high-contrast-swiss',
      geometryGrammar: 'sharp-swiss',
      maxAccentAreaPct: 18,
      maxCardNestingDepth: 1,
      minDisplayToBodyRatio: 2.3,
      displayTrackingEm: -0.04,
      requireTabularNums: true,
      maxRadiusPt: 2,
      forbidUniformCardWall: true,
      bannedPatterns: [
        'gradient-glow-blobs',
        'emoji-as-ui-icon',
        'soft-blur-glass',
      ],
      notes: [
        'Keep all structural corners sharp (0-2pt) with crisp dark ink dividers and bold display contrast.',
      ],
    },
  },
};

export function getBuiltinAestheticPack(id: BuiltinAestheticPackId): AestheticPack {
  const pack = BUILTIN_AESTHETIC_PACKS[id];
  return AestheticPackSchema.parse({
    ...pack,
    profile: {
      ...pack.profile,
      bannedPatterns: [...pack.profile.bannedPatterns],
      ...(pack.profile.notes ? { notes: [...pack.profile.notes] } : {}),
    },
  });
}

export function listBuiltinAestheticPacks(): AestheticPack[] {
  return BUILTIN_AESTHETIC_PACK_IDS.map((id) => getBuiltinAestheticPack(id));
}

export interface AestheticPackLoadOptions {
  /** Optional workspace boundary directory; when set, custom pack JSON files must reside canonically inside baseDir. */
  baseDir?: string;
}

export function loadAestheticPackFile(
  filePath: string,
  options?: AestheticPackLoadOptions
): AestheticPack {
  if (!filePath || filePath.includes('\0')) {
    throw new Error('Invalid aesthetic pack file path.');
  }
  if (options?.baseDir && options.baseDir.includes('\0')) {
    throw new Error('Invalid aesthetic pack base directory.');
  }
  const absPath = options?.baseDir
    ? resolve(options.baseDir, filePath)
    : resolve(filePath);
  if (extname(absPath).toLowerCase() !== '.json') {
    throw new Error('Invalid aesthetic pack file: expected a .json file.');
  }
  if (options?.baseDir) {
    const absBase = resolve(options.baseDir);
    if (absPath !== absBase && !absPath.startsWith(`${absBase}${sep}`)) {
      throw new Error(
        'Aesthetic pack file is outside the allowed workspace directory.'
      );
    }
  }
  if (!existsSync(absPath)) {
    throw new Error('Aesthetic pack file not found.');
  }

  let canonicalPath: string;
  try {
    canonicalPath = realpathSync(absPath);
  } catch {
    throw new Error('Aesthetic pack file could not be resolved.');
  }

  if (extname(canonicalPath).toLowerCase() !== '.json') {
    throw new Error('Invalid aesthetic pack file: expected a .json file.');
  }

  if (options?.baseDir) {
    const absBase = resolve(options.baseDir);
    const canonicalBase = existsSync(absBase) ? realpathSync(absBase) : absBase;
    if (
      canonicalPath !== canonicalBase &&
      !canonicalPath.startsWith(`${canonicalBase}${sep}`)
    ) {
      throw new Error(
        'Aesthetic pack file is outside the allowed workspace directory.'
      );
    }
  }

  const stat = statSync(canonicalPath);
  if (!stat.isFile()) {
    throw new Error('Invalid aesthetic pack path: expected a regular .json file.');
  }
  if (stat.size > MAX_AESTHETIC_PACK_BYTES) {
    throw new Error(
      `Aesthetic pack file exceeds maximum size limit (${MAX_AESTHETIC_PACK_BYTES} bytes).`
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(canonicalPath, 'utf8')) as unknown;
  } catch {
    throw new Error('Invalid JSON in aesthetic pack file.');
  }
  return AestheticPackSchema.parse(raw);
}

export function resolveAestheticPackInput(
  presetOrFilePath: string,
  options?: AestheticPackLoadOptions
): AestheticPack {
  const trimmed = presetOrFilePath.trim();
  if (!trimmed) {
    throw new Error(
      `Aesthetic preset cannot be empty. Built-in presets: ${BUILTIN_AESTHETIC_PACK_IDS.join(', ')}.`
    );
  }
  if (isBuiltinAestheticPackId(trimmed)) {
    return getBuiltinAestheticPack(trimmed);
  }
  const looksLikePath =
    trimmed.toLowerCase().endsWith('.json') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.startsWith('.');
  if (!looksLikePath) {
    throw new Error(
      `Unknown aesthetic preset "${trimmed}". Built-in presets: ${BUILTIN_AESTHETIC_PACK_IDS.join(', ')}, or pass a .json AestheticPack file path.`
    );
  }
  return loadAestheticPackFile(trimmed, options);
}

export function defaultAestheticPackIdForArchetype(
  archetype?: 'wechat-utility' | 'apple-tactile' | 'linear-craft' | 'editorial-warm'
): BuiltinAestheticPackId {
  switch (archetype) {
    case 'linear-craft':
      return 'linear-monochrome';
    case 'apple-tactile':
      return 'apple-ceramic';
    case 'editorial-warm':
      return 'swiss-editorial';
    case 'wechat-utility':
    default:
      return 'wechat-utility';
  }
}

export type AestheticProfileOverrides = Partial<
  Omit<AestheticProfile, 'bannedPatterns' | 'notes'>
> & {
  bannedPatterns?: string[];
  notes?: string[];
};

/**
 * Composes a validated 6-axis AestheticProfile by layering:
 *   1) Built-in or user-loaded custom pack baseline
 *   2) Optional reference-webpage inferred aesthetic DNA (when no explicit pack was locked)
 *   3) Explicit per-axis user overrides (highest priority — full single-axis mix-and-match)
 */
export function composeAestheticProfile(options: {
  presetId?: BuiltinAestheticPackId;
  customPack?: AestheticPack;
  inferredFromReference?: AestheticProfile;
  explicitPackSelected?: boolean;
  overrides?: AestheticProfileOverrides;
}): AestheticProfile {
  const basePack =
    options.customPack ??
    getBuiltinAestheticPack(options.presetId ?? 'apple-ceramic');

  const baseProfile: AestheticProfile =
    options.inferredFromReference && !options.explicitPackSelected
      ? {
          ...basePack.profile,
          ...options.inferredFromReference,
          presetId:
            options.inferredFromReference.presetId ??
            basePack.profile.presetId ??
            'reference-inferred',
          bannedPatterns:
            options.inferredFromReference.bannedPatterns.length > 0
              ? [...options.inferredFromReference.bannedPatterns]
              : [...basePack.profile.bannedPatterns],
        }
      : {
          ...basePack.profile,
          bannedPatterns: [...basePack.profile.bannedPatterns],
          ...(basePack.profile.notes ? { notes: [...basePack.profile.notes] } : {}),
        };

  const ov = options.overrides ?? {};
  const hasAxisOverride = Object.entries(ov).some(
    ([key, val]) => key !== 'presetId' && val !== undefined
  );

  const merged: AestheticProfile = {
    ...baseProfile,
    ...(ov.presetId !== undefined
      ? { presetId: ov.presetId }
      : hasAxisOverride
        ? { presetId: `${baseProfile.presetId ?? 'custom'}+custom` }
        : {}),
    ...(ov.density !== undefined ? { density: ov.density } : {}),
    ...(ov.surfaceCraft !== undefined ? { surfaceCraft: ov.surfaceCraft } : {}),
    ...(ov.colorStrategy !== undefined ? { colorStrategy: ov.colorStrategy } : {}),
    ...(ov.geometryGrammar !== undefined
      ? { geometryGrammar: ov.geometryGrammar }
      : {}),
    ...(ov.maxAccentAreaPct !== undefined
      ? { maxAccentAreaPct: ov.maxAccentAreaPct }
      : {}),
    ...(ov.maxCardNestingDepth !== undefined
      ? { maxCardNestingDepth: ov.maxCardNestingDepth }
      : {}),
    ...(ov.minDisplayToBodyRatio !== undefined
      ? { minDisplayToBodyRatio: ov.minDisplayToBodyRatio }
      : {}),
    ...(ov.displayTrackingEm !== undefined
      ? { displayTrackingEm: ov.displayTrackingEm }
      : {}),
    ...(ov.requireTabularNums !== undefined
      ? { requireTabularNums: ov.requireTabularNums }
      : {}),
    ...(ov.maxRadiusPt !== undefined ? { maxRadiusPt: ov.maxRadiusPt } : {}),
    ...(ov.forbidUniformCardWall !== undefined
      ? { forbidUniformCardWall: ov.forbidUniformCardWall }
      : {}),
    ...(ov.bannedPatterns !== undefined
      ? { bannedPatterns: [...ov.bannedPatterns] }
      : {}),
    ...(ov.notes !== undefined ? { notes: [...ov.notes] } : {}),
  };

  return AestheticProfileSchema.parse(merged);
}
