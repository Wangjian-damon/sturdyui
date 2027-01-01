import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { converter, differenceCiede2000, formatHex, parse as parseCssColor } from 'culori';
import {
  AestheticProfileSchema,
  DesignSystemContractSchema,
  MoodboardVisualSeedSchema,
  MotionContractSchema,
  MotionImplementationSnippetKindSchema,
  type AestheticPack,
  type AestheticProfile,
  type DesignContractColorToken,
  type DesignContractComponentSummary,
  type DesignContractControlSpec,
  type DesignContractTypographyRole,
  type DesignIntentDocument,
  type DesignSystemContract,
  type IntentNode,
  type MoodboardVisualSeed,
  type MotionContract,
  type MotionImplementationSnippet,
  type ProjectProfile,
  type ProjectTokenMap,
  type ScrollChoreographyDna,
  type StyleTokenEntry,
} from '@sturdyui/protocol';
import {
  composeAestheticProfile,
  defaultAestheticPackIdForArchetype,
  resolveAestheticPackInput,
  type AestheticProfileOverrides,
  type BuiltinAestheticPackId,
} from './aesthetic-packs';

export type MotionPresetId = 'standard' | 'wechat' | 'linear' | 'apple';

export type DesignArchetypeId =
  | 'wechat-utility'
  | 'apple-tactile'
  | 'linear-craft'
  | 'editorial-warm';

export const DESIGN_ARCHETYPE_IDS: readonly DesignArchetypeId[] = [
  'wechat-utility',
  'apple-tactile',
  'linear-craft',
  'editorial-warm',
];

interface DesignArchetypeSeed {
  id: DesignArchetypeId;
  genre: string;
  surfacePolarity: 'light' | 'dark';
  motionPreset: MotionPresetId;
  spacingGridUnitPt: 4 | 8;
  spacingScalePt: number[];
  cornerRadiusScalePt: number[];
  cardRadiusPt: number;
  buttonRadiusPt: number;
  inputRadiusPt: number;
  fontFamilies: { display: string; body: string; mono: string };
  colors: Array<{ role: string; tokenName: string; hex: string; usage: string }>;
  typography: Array<{
    role: string;
    fontSizePt: number;
    fontWeight: number;
    lineHeightRatio: number;
    usage: string;
  }>;
  extraLayoutRules: string[];
  extraDoNotRules: string[];
}

const DESIGN_ARCHETYPE_SEEDS: Record<DesignArchetypeId, DesignArchetypeSeed> = {
  'wechat-utility': {
    id: 'wechat-utility',
    genre: 'mobile-utility',
    surfacePolarity: 'light',
    motionPreset: 'wechat',
    spacingGridUnitPt: 4,
    spacingScalePt: [4, 8, 12, 16, 20, 24, 32],
    cornerRadiusScalePt: [4, 8, 12, 16, 999],
    cardRadiusPt: 12,
    buttonRadiusPt: 999,
    inputRadiusPt: 10,
    fontFamilies: {
      display: "'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif",
      body: "'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif",
      mono: 'SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    colors: [
      { role: 'brandAccent', tokenName: '--color-brand-primary', hex: '#254382', usage: 'Primary CTA, active indicator & focus accent (single accent per screen)' },
      { role: 'brandSoft', tokenName: '--color-brand-soft', hex: '#EDF3FF', usage: 'Soft brand tint, subtle pill & active chip fill' },
      { role: 'bgPrimary', tokenName: '--color-bg-page', hex: '#F8F8F8', usage: 'Page canvas background' },
      { role: 'surfaceCard', tokenName: '--color-surface-card', hex: '#FFFFFF', usage: 'Elevated card & container surface' },
      { role: 'surfaceSubtle', tokenName: '--color-surface-subtle', hex: '#F4F6F8', usage: 'Grouped input & nested list inset surface' },
      { role: 'textPrimary', tokenName: '--color-text-primary', hex: '#1D2129', usage: 'Tier-1 headings & key values' },
      { role: 'textSecondary', tokenName: '--color-text-secondary', hex: '#4E5969', usage: 'Tier-2 body copy & descriptions' },
      { role: 'textMuted', tokenName: '--color-text-muted', hex: '#86909C', usage: 'Tier-3 metadata, footnotes & timestamps' },
      { role: 'borderSubtle', tokenName: '--color-border-subtle', hex: '#E5E7EB', usage: 'Hairline borders & section dividers' },
      { role: 'semanticSuccess', tokenName: '--color-semantic-success', hex: '#16A34A', usage: 'Success states & settled badges' },
      { role: 'semanticWarning', tokenName: '--color-semantic-warning', hex: '#D97706', usage: 'Pending, renewal & caution indicators' },
      { role: 'semanticDanger', tokenName: '--color-semantic-danger', hex: '#DC2626', usage: 'Overdue, destructive & error states' },
    ],
    typography: [
      { role: 'hero-metric', fontSizePt: 30, fontWeight: 700, lineHeightRatio: 1.2, usage: 'Primary monetary or KPI figure (tabular-nums)' },
      { role: 'page-title', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.35, usage: 'Navigation & page headings' },
      { role: 'section', fontSizePt: 16, fontWeight: 600, lineHeightRatio: 1.4, usage: 'Card & group titles' },
      { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.5, usage: 'Primary UI copy & form values' },
      { role: 'caption', fontSizePt: 12, fontWeight: 400, lineHeightRatio: 1.4, usage: 'Metadata, hints & cycle labels' },
    ],
    extraLayoutRules: [
      'Adopt calm utility density: pure white cards separated by 12pt rhythm over #F8F8F8 canvas with crisp 1px hairlines instead of heavy drop shadows.',
    ],
    extraDoNotRules: [
      'Do NOT stack decorative gradients, floating blur blobs, or emoji icons inside structured financial/utility cards.',
    ],
  },
  'apple-tactile': {
    id: 'apple-tactile',
    genre: 'consumer-mobile-tactile',
    surfacePolarity: 'light',
    motionPreset: 'apple',
    spacingGridUnitPt: 4,
    spacingScalePt: [4, 8, 12, 16, 20, 24, 32],
    cornerRadiusScalePt: [8, 12, 16, 22, 999],
    cardRadiusPt: 16,
    buttonRadiusPt: 999,
    inputRadiusPt: 12,
    fontFamilies: {
      display: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', sans-serif",
      body: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', sans-serif",
      mono: "'SF Mono', SFMono-Regular, Menlo, Monaco, monospace",
    },
    colors: [
      { role: 'brandAccent', tokenName: '--color-brand-primary', hex: '#0E7490', usage: 'Single tactile brand accent for primary CTA, active filter & focus ring' },
      { role: 'brandSoft', tokenName: '--color-brand-soft', hex: '#ECFEFF', usage: 'Soft tinted pill, active chip & icon badge background' },
      { role: 'brandInk', tokenName: '--color-brand-ink', hex: '#155E75', usage: 'High-contrast accent foreground on soft brand tint' },
      { role: 'bgPrimary', tokenName: '--color-bg-page', hex: '#F2F2F7', usage: 'iOS-inspired grouped light neutral canvas' },
      { role: 'surfaceCard', tokenName: '--color-surface-card', hex: '#FFFFFF', usage: 'Clean elevated card & bottom-sheet surface' },
      { role: 'surfaceSubtle', tokenName: '--color-surface-subtle', hex: '#F8FAFC', usage: 'Subtle inset field & segmented-control track' },
      { role: 'textPrimary', tokenName: '--color-text-primary', hex: '#0F172A', usage: 'Tier-1 primary headings, subscription names & hero totals' },
      { role: 'textSecondary', tokenName: '--color-text-secondary', hex: '#475569', usage: 'Tier-2 descriptions, billing notes & secondary labels' },
      { role: 'textMuted', tokenName: '--color-text-muted', hex: '#64748B', usage: 'Tier-3 dates, billing cycles & helper captions (WCAG AA readable)' },
      { role: 'borderSubtle', tokenName: '--color-border-subtle', hex: '#E2E8F0', usage: 'Restrained hairline dividers & control borders' },
      { role: 'semanticSuccess', tokenName: '--color-semantic-success', hex: '#15803D', usage: 'Paid, active & savings positive status' },
      { role: 'semanticSuccessSoft', tokenName: '--color-semantic-success-soft', hex: '#DCFCE7', usage: 'Success status pill background' },
      { role: 'semanticWarning', tokenName: '--color-semantic-warning', hex: '#B45309', usage: 'Renewing soon & cycle reminder badges' },
      { role: 'semanticWarningSoft', tokenName: '--color-semantic-warning-soft', hex: '#FEF3C7', usage: 'Warning status pill background' },
      { role: 'semanticDanger', tokenName: '--color-semantic-danger', hex: '#DC2626', usage: 'Paused/overdue alerts & destructive delete actions' },
      { role: 'semanticDangerSoft', tokenName: '--color-semantic-danger-soft', hex: '#FEE2E2', usage: 'Danger badge & inline alert background' },
    ],
    typography: [
      { role: 'hero-metric', fontSizePt: 34, fontWeight: 700, lineHeightRatio: 1.15, usage: 'Primary monthly/annual total with tabular-nums & tight tracking (-0.02em)' },
      { role: 'page-title', fontSizePt: 22, fontWeight: 700, lineHeightRatio: 1.25, usage: 'Top large navigation title' },
      { role: 'section', fontSizePt: 16, fontWeight: 600, lineHeightRatio: 1.35, usage: 'Group & sheet headings' },
      { role: 'body', fontSizePt: 15, fontWeight: 400, lineHeightRatio: 1.45, usage: 'Item titles & primary interactive labels' },
      { role: 'caption', fontSizePt: 13, fontWeight: 400, lineHeightRatio: 1.4, usage: 'Renewal countdown, cycle tags & helper metadata' },
    ],
    extraLayoutRules: [
      'Group related controls inside generous 16pt-radius white cards with 16-20pt inner padding over #F2F2F7 canvas; use single hairline row separators inset cleanly from leading icons.',
      'Use persistent safe-area bottom sheets (22pt top corners, 240-340ms tactile enter / 160ms exit) for creation forms & pickers instead of jarring full-page modal jumps.',
    ],
    extraDoNotRules: [
      'Do NOT invent purple-to-blue gradients, heavy dark drop shadows, or nested cards-inside-cards on consumer utility views.',
      'Do NOT copy third-party app logos or trademarked iconography — use crisp geometric custom SVG monograms/icons aligned with the palette.',
    ],
  },
  'linear-craft': {
    id: 'linear-craft',
    genre: 'productivity-precision',
    surfacePolarity: 'dark',
    motionPreset: 'linear',
    spacingGridUnitPt: 4,
    spacingScalePt: [4, 8, 12, 16, 20, 24],
    cornerRadiusScalePt: [6, 8, 10, 14, 999],
    cardRadiusPt: 10,
    buttonRadiusPt: 8,
    inputRadiusPt: 8,
    fontFamilies: {
      display: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
      mono: "'JetBrains Mono', SFMono-Regular, Menlo, monospace",
    },
    colors: [
      { role: 'brandAccent', tokenName: '--color-brand-primary', hex: '#3B82F6', usage: 'Focused single action accent & active indicator' },
      { role: 'brandSoft', tokenName: '--color-brand-soft', hex: '#172554', usage: 'Subtle dark accent badge & selection tint' },
      { role: 'bgPrimary', tokenName: '--color-bg-page', hex: '#0B0D12', usage: 'Deep precision dark canvas' },
      { role: 'surfaceCard', tokenName: '--color-surface-card', hex: '#12151E', usage: 'Elevated panel & card surface' },
      { role: 'surfaceSubtle', tokenName: '--color-surface-subtle', hex: '#1A1F2E', usage: 'Interactive hover/input surface step' },
      { role: 'textPrimary', tokenName: '--color-text-primary', hex: '#F3F4F6', usage: 'Tier-1 headings & key values' },
      { role: 'textSecondary', tokenName: '--color-text-secondary', hex: '#9CA3AF', usage: 'Tier-2 body copy & labels' },
      { role: 'textMuted', tokenName: '--color-text-muted', hex: '#6B7280', usage: 'Tier-3 timestamps & secondary shortcuts' },
      { role: 'borderSubtle', tokenName: '--color-border-subtle', hex: '#232838', usage: '1px structural borders & dividers' },
      { role: 'semanticSuccess', tokenName: '--color-semantic-success', hex: '#22C55E', usage: 'Completed & healthy states' },
      { role: 'semanticWarning', tokenName: '--color-semantic-warning', hex: '#F59E0B', usage: 'In-progress & attention indicators' },
      { role: 'semanticDanger', tokenName: '--color-semantic-danger', hex: '#EF4444', usage: 'Blocked & destructive states' },
    ],
    typography: [
      { role: 'hero-metric', fontSizePt: 28, fontWeight: 600, lineHeightRatio: 1.2, usage: 'Compact KPI display (tabular-nums)' },
      { role: 'page-title', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.3, usage: 'Workspace header' },
      { role: 'section', fontSizePt: 15, fontWeight: 600, lineHeightRatio: 1.35, usage: 'Group headers' },
      { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.45, usage: 'Primary dense list items & controls' },
      { role: 'caption', fontSizePt: 12, fontWeight: 400, lineHeightRatio: 1.4, usage: 'Metadata & keyboard hints' },
    ],
    extraLayoutRules: [
      'Maintain razor-sharp 1px borders (#232838) and compact 12-16pt rhythm; keep keyboard shortcuts, tabs, and filter toggles strictly 0ms.',
    ],
    extraDoNotRules: [
      'Do NOT use neon glows, diffuse background orbs, or sluggish >260ms transitions on precision productivity surfaces.',
    ],
  },
  'editorial-warm': {
    id: 'editorial-warm',
    genre: 'editorial-content',
    surfacePolarity: 'light',
    motionPreset: 'standard',
    spacingGridUnitPt: 4,
    spacingScalePt: [4, 8, 12, 16, 24, 32, 40],
    cornerRadiusScalePt: [4, 8, 12, 16, 999],
    cardRadiusPt: 12,
    buttonRadiusPt: 999,
    inputRadiusPt: 8,
    fontFamilies: {
      display: "'Georgia', 'Songti SC', 'Noto Serif SC', serif",
      body: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Inter', sans-serif",
      mono: 'SFMono-Regular, Menlo, Monaco, monospace',
    },
    colors: [
      { role: 'brandAccent', tokenName: '--color-brand-primary', hex: '#C2410C', usage: 'Warm editorial terracotta accent for primary action & active indicator' },
      { role: 'brandSoft', tokenName: '--color-brand-soft', hex: '#FFEDD5', usage: 'Warm tint badge & active tag fill' },
      { role: 'bgPrimary', tokenName: '--color-bg-page', hex: '#FAF8F5', usage: 'Warm paper reading canvas' },
      { role: 'surfaceCard', tokenName: '--color-surface-card', hex: '#FFFFFF', usage: 'Clean elevated article & player surface' },
      { role: 'surfaceSubtle', tokenName: '--color-surface-subtle', hex: '#F3EFE8', usage: 'Subtle paper band & input container' },
      { role: 'textPrimary', tokenName: '--color-text-primary', hex: '#1C1917', usage: 'Tier-1 warm ink headings & titles' },
      { role: 'textSecondary', tokenName: '--color-text-secondary', hex: '#57534E', usage: 'Tier-2 reading summaries & body prose' },
      { role: 'textMuted', tokenName: '--color-text-muted', hex: '#78716C', usage: 'Tier-3 author, duration & date metadata' },
      { role: 'borderSubtle', tokenName: '--color-border-subtle', hex: '#E7E2D8', usage: 'Warm hairline rules & card dividers' },
      { role: 'semanticSuccess', tokenName: '--color-semantic-success', hex: '#15803D', usage: 'Saved & completed reading states' },
      { role: 'semanticWarning', tokenName: '--color-semantic-warning', hex: '#B45309', usage: 'Queued & reminder states' },
      { role: 'semanticDanger', tokenName: '--color-semantic-danger', hex: '#B91C1C', usage: 'Destructive removal & errors' },
    ],
    typography: [
      { role: 'hero-metric', fontSizePt: 28, fontWeight: 700, lineHeightRatio: 1.25, usage: 'Featured editorial headline' },
      { role: 'page-title', fontSizePt: 22, fontWeight: 700, lineHeightRatio: 1.3, usage: 'Masthead & section display title' },
      { role: 'section', fontSizePt: 17, fontWeight: 600, lineHeightRatio: 1.4, usage: 'Story & episode titles' },
      { role: 'body', fontSizePt: 15, fontWeight: 400, lineHeightRatio: 1.6, usage: 'Comfortable reading prose' },
      { role: 'caption', fontSizePt: 13, fontWeight: 400, lineHeightRatio: 1.45, usage: 'Byline, duration & publication dates' },
    ],
    extraLayoutRules: [
      'Generous reading rhythm: keep comfortable 1.6 body line-height and 20-24pt breathing room between content blocks.',
    ],
    extraDoNotRules: [
      'Do NOT use cold sterile gray/purple SaaS clichés or dense multi-badge clutter on editorial reading surfaces.',
    ],
  },
};

export function getDefaultMotionPresetForArchetype(
  archetype: DesignArchetypeId
): MotionPresetId {
  return DESIGN_ARCHETYPE_SEEDS[archetype].motionPreset;
}

/**
 * Deterministic offline archetype classifier from a natural-language product brief
 * (enables zero-Figma indie-app contract synthesis without external LLM calls).
 */
export function inferDesignArchetypeFromBrief(
  brief: string,
  targetDialect?: string
): DesignArchetypeId {
  const lower = brief.toLowerCase();
  if (
    /\b(?:linear|dark|saas|ide|devtool|devtools|admin|dashboard)\b|(?:暗色|黑夜|极客|工作台|键盘|仪表盘)/.test(
      lower
    )
  ) {
    return 'linear-craft';
  }
  if (
    /\b(?:editorial|podcast|reader|blog|newsletter)\b|(?:暖纸|播客|阅读|杂志|文章|书摘|笔记)/.test(
      lower
    )
  ) {
    return 'editorial-warm';
  }
  if (
    /\b(?:wechat|taro|miniprogram)\b|(?:微信|小程序|政务|信贷|还款|催收)/.test(
      lower
    )
  ) {
    return 'wechat-utility';
  }
  if (
    /\b(?:apple|ios|fitness|health|subscription|habit|bill|consumer)\b|(?:健康|记账|订阅|账单|打卡|习惯)/.test(
      lower
    )
  ) {
    return 'apple-tactile';
  }
  if (targetDialect === 'weapp-taro' || targetDialect === 'weapp-native') {
    return 'wechat-utility';
  }
  return 'apple-tactile';
}

const DEFAULT_VARIANTS_PLACEHOLDER_CORE =
  '_Record intentional page-level exceptions or campaign overrides here instead of silently breaking tokens._';

const toRgb = converter('rgb');
const deltaE2000 = differenceCiede2000();

function normalizeHexColor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const parsed = parseCssColor(raw.trim());
  if (!parsed) return undefined;
  const hex = formatHex(parsed);
  return hex ? hex.toUpperCase() : undefined;
}

function relativeLuminance(hex: string): number {
  const rgb = toRgb(hex);
  if (!rgb) return 1;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const r = typeof rgb.r === 'number' ? rgb.r : 1;
  const g = typeof rgb.g === 'number' ? rgb.g : 1;
  const b = typeof rgb.b === 'number' ? rgb.b : 1;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function parseMsValue(raw: string | number | undefined, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s)?$/i.exec(trimmed);
  if (!m) return fallback;
  const val = Number(m[1]);
  if (!Number.isFinite(val)) return fallback;
  return (m[2] ?? 'ms').toLowerCase() === 's' ? Math.round(val * 1000) : Math.round(val);
}

function parseNumberValue(raw: string | number | undefined, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return fallback;
  const n = Number(raw.trim());
  return Number.isFinite(n) ? n : fallback;
}

function escapeYamlDoubleQuoted(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function stripYamlQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

/**
 * Line-based Markdown H2 section extractor (`## <Heading>` ... next `## ` or EOF).
 * Avoids regex `/m` `$` pitfalls so multi-line sections and blank lines are always preserved intact.
 */
function extractMarkdownH2Section(
  markdown: string,
  headingPredicate: (headingTitle: string) => boolean
): string | undefined {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let capturing = false;
  const captured: string[] = [];

  for (const line of lines) {
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) {
      if (capturing) break;
      if (headingPredicate(h2[1]!)) {
        capturing = true;
      }
      continue;
    }
    if (capturing) {
      captured.push(line);
    }
  }

  if (!capturing) return undefined;
  const body = captured.join('\n').trim();
  return body.length > 0 ? body : undefined;
}

function extractBulletsFromSection(sectionBody: string | undefined): string[] {
  if (!sectionBody) return [];
  return sectionBody
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).trim())
    .filter(Boolean);
}

function isDefaultVariantsPlaceholder(text: string): boolean {
  const stripped = text.trim().replace(/^-\s+/, '').trim();
  return stripped === DEFAULT_VARIANTS_PLACEHOLDER_CORE;
}

function buildDefaultPrimitives(pressMs: number, maxMs: number): string[] {
  return [
    `instant-first: 0ms typing/sort/tabs, ${pressMs}ms tactile press, <=${maxMs}ms ceiling, exit faster than enter`,
    'zero-layout-thrash: compositor-only transform/opacity, 0fr->1fr + inert disclosures, grid-area 1/1 width-locked buttons, tabular-nums',
    'web-mobile-parity: @media (hover: hover) on desktop; >=44pt touch target, >=16px inputs, safe-area Bottom Sheet, pointercancel rollback on mobile/miniprogram',
    'reduced-motion-safe: prefers-reduced-motion collapses displacement & 3D to 0.01ms fade while keeping focus rings intact',
  ];
}

export function buildChoreographySummaryLines(
  choreo?: ScrollChoreographyDna
): string[] | undefined {
  if (!choreo || choreo.choreographySummary.length === 0) return undefined;
  const lines = [...choreo.choreographySummary];
  const gpu = choreo.resourceFingerprint.runtimeGpuCapture;
  if (
    gpu &&
    (gpu.shaderCount > 0 || gpu.contextKinds.length > 0) &&
    !lines.some((l) => l.startsWith('Runtime GPU pipeline:'))
  ) {
    const uniformNote =
      gpu.uniformNames.length > 0
        ? `, uniforms: ${gpu.uniformNames.slice(0, 8).join(', ')}`
        : '';
    lines.push(
      `Runtime GPU pipeline: ${gpu.contextKinds.join('/') || 'gpu'} (${gpu.shaderCount} shaders: ${gpu.vertexShadersCaptured} vert / ${gpu.fragmentShadersCaptured} frag${uniformNote})`
    );
  }
  if (
    gpu &&
    gpu.external3dAssets.length > 0 &&
    !lines.some((l) => l.startsWith('External 3D / runtime assets:'))
  ) {
    lines.push(`External 3D / runtime assets: ${gpu.external3dAssets.slice(0, 8).join(', ')}`);
  }
  if (
    choreo.interactiveStates &&
    choreo.interactiveStates.length > 0 &&
    !lines.some((l) => l.startsWith('Interactive state transitions'))
  ) {
    const stateSummary = choreo.interactiveStates
      .slice(0, 5)
      .map((s) => {
        const animPart = s.waapiAnimations.length > 0 ? ` [${s.waapiAnimations[0]}]` : '';
        return `${s.kind} (${s.triggerSelector})${animPart}`;
      })
      .join('; ');
    lines.push(
      `Interactive state transitions (${choreo.interactiveStates.length}): ${stateSummary}`
    );
  }
  const mc = choreo.resourceFingerprint.microCraftDna;
  if (mc && !lines.some((l) => l.startsWith('Micro-Craft DNA:'))) {
    const mcParts: string[] = [];
    if (mc.headingFontWeight !== undefined) {
      const lsPart =
        mc.headingLetterSpacingEm !== undefined
          ? `, tracking ${mc.headingLetterSpacingEm}em`
          : '';
      mcParts.push(`H1 weight ${mc.headingFontWeight}${lsPart}`);
    }
    if (mc.globalCornerShape || mc.superellipseValues.length > 0) {
      const compPart = mc.radiusCompensationFactor
        ? ` (${mc.radiusCompensationFactor}x radius comp)`
        : '';
      mcParts.push(
        `corners ${mc.globalCornerShape ?? mc.superellipseValues.slice(0, 2).join('/')}${compPart}`
      );
    }
    if (mc.dampingTimeConstantsMs.length > 0) {
      mcParts.push(`inertia tau=${mc.dampingTimeConstantsMs.join('/')}ms`);
    }
    if (mc.usesShapeMorphTransition) mcParts.push('M3 border-radius spring morph');
    if (mc.usesGaussianProximity) mcParts.push('Gaussian proximity falloff');
    if (mc.themeTransitionMs) mcParts.push(`tonal dissolve ${mc.themeTransitionMs}ms`);
    if (mcParts.length > 0) {
      lines.push(`Micro-Craft DNA: ${mcParts.join(' · ')}`);
    }
  }
  const amb = choreo.ambientMotionDensity;
  if (
    amb &&
    amb.densityScore >= 20 &&
    !lines.some((l) => l.startsWith('Background choreography density'))
  ) {
    lines.push(
      `Background choreography density (${amb.densityScore}/100): ${amb.animatedSvgPathCount} animated SVG paths, ${amb.scrollMutatingElementCount} mutating scroll layers, ${amb.organicClipPathTransitions} organic clip-path wavefronts, ${amb.crossChapterAccentShifts} cross-chapter accent shifts, ${amb.staggeredLetterParallaxCount} staggered letter spans`
    );
  }
  const webglSignals = choreo.resourceFingerprint.webglAnd3dSignals;
  return [
    ...lines,
    ...(webglSignals && webglSignals.length > 0
      ? [`3D & WebGL signals: ${webglSignals.join(', ')}`]
      : []),
    'Scrubbing Law: Drive sticky multi-stage choreography continuously via normalized scroll progress [0..1] + frame-rate-independent exponential damping (1 - Math.exp(-lambda * dt)); NEVER hard-cut sticky chapters with boolean opacity toggles or Math.floor card snaps.',
    'Zero-Jank rAF Law: Cache DOM geometry outside requestAnimationFrame (via ResizeObserver/resize), animate compositor-only transform/opacity/clip-path/Canvas, and NEVER mutate style.width/height or read getBoundingClientRect() per frame.',
  ];
}

export function mergeChoreographyIntoMotionContract(
  contract: MotionContract,
  choreo?: ScrollChoreographyDna
): MotionContract {
  const choreographySummary = buildChoreographySummaryLines(choreo);
  const snippets = choreo?.resourceFingerprint.implementationSnippets;
  if (!choreographySummary && (!snippets || snippets.length === 0)) return contract;
  const elevateShowcase = Boolean(choreo && choreo.stickyTracks.length >= 2);
  return MotionContractSchema.parse({
    ...contract,
    ...(elevateShowcase ? { tone: 'showcase' as const } : {}),
    ...(choreographySummary ? { choreographySummary } : {}),
    ...(snippets && snippets.length > 0 ? { implementationSnippets: snippets } : {}),
  });
}

export interface CreateMotionContractOptions {
  /** Optional scroll & asset choreography DNA extracted from a live reference URL */
  choreographyDna?: ScrollChoreographyDna;
}

/**
 * Built-in MOTION.md SPEC v2.0 presets aligned with Universal Motion Open Standard.
 */
export function createDefaultMotionContract(
  preset: MotionPresetId = 'standard',
  options?: CreateMotionContractOptions
): MotionContract {
  const baseTempo = {
    press: 75,
    micro: 140,
    enter: 200,
    panel: 280,
    exit: 140,
    max: 380,
  };

  const attachChoreo = (contract: MotionContract): MotionContract =>
    mergeChoreographyIntoMotionContract(
      MotionContractSchema.parse(contract),
      options?.choreographyDna
    );

  const base: MotionContract = {
    version: '2.0',
    id: 'standard',
    name: 'MOTION.md Open Standard',
    inherits: './DESIGN.md',
    personality: 'universal-baseline',
    tone: 'balanced',
    platforms: ['web', 'desktop', 'ios', 'android', 'miniprogram'],
    tempoMs: baseTempo,
    easing: {
      enter: 'cubic-bezier(0.22, 1, 0.36, 1)',
      move: 'cubic-bezier(0.25, 1, 0.5, 1)',
      exit: 'cubic-bezier(0.4, 0, 1, 1)',
      press: 'cubic-bezier(0.2, 0, 0, 1)',
    },
    scale: {
      press: 0.975,
      popoverEnter: 0.94,
      modalEnter: 0.95,
    },
    mechanics: {
      press: 'flat-detent',
      popover: 'snap-sharp',
      state_button: 'crisp-swap',
      error: 'border-flash',
      toast: 'compact-bottom',
      accordion: 'crisp-snap',
    },
    nativeMapping: {
      ios: 'UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.24, extraBounce: 0) + UIImpactFeedbackGenerator',
      android: 'Jetpack Compose tween(200ms, FastOutSlowInEasing) + windowInsetsPadding',
      miniprogram:
        'WXSS transform/opacity + WXS / Skyline Worklet (0 bridge setData inside touchmove) + safe-area-inset-bottom',
    },
    reducedMotion: {
      core: 'reduce-to-fade',
      decorative: 'off',
      material: 'freeze',
    },
    doNotAnimate: [
      'Never write `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).',
      'Never start modals/popovers from `scale(0)` or write bare `:hover` outside `@media (hover: hover)`.',
      'Keep keystrokes, search filters, table sorting, and main tab body swaps strictly `0ms`.',
      'Never add 3D tilt, idle pulse loops, or scroll hijacking to productive forms/lists, and never call `setData` inside Mini Program `touchmove`.',
    ],
    primitives: buildDefaultPrimitives(baseTempo.press, baseTempo.max),
  };

  if (preset === 'wechat') {
    const tempoMs = { press: 70, micro: 120, enter: 180, panel: 260, exit: 130, max: 320 };
    return attachChoreo({
      ...base,
      id: 'wechat',
      name: 'MOTION.md WeChat & Mobile Native Feel',
      personality: 'wechat-native-crisp',
      tone: 'restrained',
      platforms: ['miniprogram', 'h5', 'ios', 'android'],
      tempoMs,
      scale: { press: 0.97, popoverEnter: 0.95, modalEnter: 0.96 },
      primitives: buildDefaultPrimitives(tempoMs.press, tempoMs.max),
    });
  }

  if (preset === 'linear') {
    const tempoMs = { press: 60, micro: 120, enter: 160, panel: 220, exit: 120, max: 260 };
    return attachChoreo({
      ...base,
      id: 'linear',
      name: 'MOTION.md Linear Precision Feel',
      personality: 'surgical-keyboard-first',
      tone: 'restrained',
      tempoMs,
      scale: { press: 0.98, popoverEnter: 0.96, modalEnter: 0.97 },
      primitives: buildDefaultPrimitives(tempoMs.press, tempoMs.max),
    });
  }

  if (preset === 'apple') {
    const tempoMs = { press: 80, micro: 150, enter: 240, panel: 340, exit: 160, max: 420 };
    return attachChoreo({
      ...base,
      id: 'apple',
      name: 'MOTION.md Apple Tactile Spring Feel',
      personality: 'tactile-velocity-continuity',
      tone: 'balanced',
      tempoMs,
      scale: { press: 0.97, popoverEnter: 0.93, modalEnter: 0.94 },
      primitives: buildDefaultPrimitives(tempoMs.press, tempoMs.max),
    });
  }

  return attachChoreo(base);
}

interface ParsedFrontmatter {
  scalars: Record<string, string>;
  nested: Record<string, Record<string, string>>;
  lists: Record<string, string[]>;
  body: string;
}

function stripInlineYamlComment(line: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < line.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]!))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

function parseSimpleFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const scalars: Record<string, string> = {};
  const nested: Record<string, Record<string, string>> = {};
  const lists: Record<string, string[]> = {};

  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  if (!match) {
    return { scalars, nested, lists, body: normalized };
  }

  const yamlLines = match[1]!.split('\n');
  const body = match[2] ?? '';

  let currentSection: string | null = null;
  for (const rawLine of yamlLines) {
    const lineWithoutComment = stripInlineYamlComment(rawLine);
    if (!lineWithoutComment.trim()) continue;

    const indent = lineWithoutComment.length - lineWithoutComment.trimStart().length;
    const trimmed = lineWithoutComment.trim();

    if (indent === 0) {
      const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/.exec(trimmed);
      if (!kv) continue;
      const key = kv[1]!;
      const rest = kv[2]!.trim();
      if (rest === '') {
        currentSection = key;
      } else if (rest.startsWith('[') && rest.endsWith(']')) {
        lists[key] = rest
          .slice(1, -1)
          .split(',')
          .map((s) => stripYamlQuotes(s))
          .filter(Boolean);
        currentSection = null;
      } else {
        scalars[key] = stripYamlQuotes(rest);
        currentSection = null;
      }
    } else if (currentSection) {
      if (trimmed.startsWith('- ')) {
        const arr = lists[currentSection] ?? [];
        arr.push(stripYamlQuotes(trimmed.slice(2)));
        lists[currentSection] = arr;
      } else {
        const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/.exec(trimmed);
        if (kv) {
          const obj = nested[currentSection] ?? {};
          obj[kv[1]!] = stripYamlQuotes(kv[2]!);
          nested[currentSection] = obj;
        }
      }
    }
  }

  return { scalars, nested, lists, body };
}

/**
 * Parses a `MOTION.md` file (SPEC v2.0 YAML frontmatter + markdown body) into a validated MotionContract.
 */
export function parseMotionMarkdown(
  markdown: string,
  sourcePath?: string
): MotionContract {
  const fallback = createDefaultMotionContract('standard');
  const fm = parseSimpleFrontmatter(markdown);

  const tempo = fm.nested.tempo ?? {};
  const easing = fm.nested.easing ?? {};
  const scale = fm.nested.scale ?? {};
  const mechanics = fm.nested.mechanics ?? {};
  const nativeMap = fm.nested.native_mapping ?? {};
  const reduced = fm.nested.reduced_motion ?? {};

  const toneRaw = fm.scalars.tone;
  const tone: MotionContract['tone'] =
    toneRaw === 'restrained' || toneRaw === 'balanced' || toneRaw === 'showcase'
      ? toneRaw
      : fallback.tone;

  const coreReduced =
    reduced.core === 'instant' || reduced.core === 'reduce-to-fade'
      ? reduced.core
      : fallback.reducedMotion.core;

  const enterMs = Math.min(380, Math.max(0, parseMsValue(tempo.enter, fallback.tempoMs.enter)));
  const exitMs = Math.min(
    300,
    Math.max(
      0,
      parseMsValue(
        tempo.exit,
        Math.min(fallback.tempoMs.exit, Math.max(80, Math.round(enterMs * 0.7)))
      )
    )
  );
  const panelMs = Math.min(450, Math.max(0, parseMsValue(tempo.panel, fallback.tempoMs.panel)));
  const maxMs = Math.max(
    1,
    Math.min(450, Math.max(panelMs, parseMsValue(tempo.max, fallback.tempoMs.max)))
  );

  // Read primitives & doNot from YAML frontmatter first, falling back to Markdown body sections 4 & 5
  const bodyPrimitives = extractBulletsFromSection(
    extractMarkdownH2Section(fm.body, (h) => /signature\s+feel/i.test(h))
  );
  const bodyDoNot = extractBulletsFromSection(
    extractMarkdownH2Section(fm.body, (h) => /do\s+not\s+animate/i.test(h))
  ).filter(
    (item) =>
      !/^\*\*`?prefers-reduced-motion/i.test(item) &&
      !/^\*\*Verification Gate\*\*/i.test(item)
  );

  const choreoSectionBody =
    extractMarkdownH2Section(fm.body, (h) => /choreography/i.test(h)) ?? '';
  const choreoTopHalf = choreoSectionBody.split(/(?:^|\n)###\s+/)[0] ?? '';
  const bodyChoreography = extractBulletsFromSection(choreoTopHalf);

  // Round-trip parse `### Reference Motion & 3D Implementation Blueprints` fenced excerpts
  const bodySnippets: MotionImplementationSnippet[] = [];
  const snippetRe =
    /^-\s+\*\*\[([a-z0-9-]+)\]\s+([^\n]+?)\*\*(?:\s+—\s+([^\n]+))?\n```[a-z0-9-]*\n([\s\S]*?)\n```/gim;
  let sm: RegExpExecArray | null;
  while ((sm = snippetRe.exec(choreoSectionBody)) !== null) {
    const parsedKind = MotionImplementationSnippetKindSchema.safeParse(sm[1]?.trim());
    const label = sm[2]?.trim();
    const summary = sm[3]?.trim() || 'Extracted reference blueprint';
    const codeExcerpt = sm[4]?.trim();
    if (parsedKind.success && label && codeExcerpt) {
      bodySnippets.push({
        kind: parsedKind.data,
        label,
        summary,
        codeExcerpt,
      });
    }
  }

  const doNotList =
    (fm.lists.do_not_zh && fm.lists.do_not_zh.length > 0 ? fm.lists.do_not_zh : undefined) ??
    (fm.lists.do_not && fm.lists.do_not.length > 0 ? fm.lists.do_not : undefined) ??
    (bodyDoNot.length > 0 ? bodyDoNot : fallback.doNotAnimate);

  const primitivesList =
    (fm.lists.primitives_zh && fm.lists.primitives_zh.length > 0
      ? fm.lists.primitives_zh
      : undefined) ??
    (fm.lists.primitives && fm.lists.primitives.length > 0
      ? fm.lists.primitives
      : undefined) ??
    (bodyPrimitives.length > 0 ? bodyPrimitives : fallback.primitives);

  return MotionContractSchema.parse({
    version: '2.0',
    id: fm.scalars.id || fallback.id,
    name: fm.scalars.name || fallback.name,
    ...(sourcePath ? { sourcePath } : {}),
    inherits: fm.scalars.inherits || fallback.inherits,
    personality: fm.scalars.personality || fallback.personality,
    tone,
    platforms:
      fm.lists.platforms && fm.lists.platforms.length > 0
        ? fm.lists.platforms
        : fallback.platforms,
    tempoMs: {
      press: Math.min(200, Math.max(0, parseMsValue(tempo.press, fallback.tempoMs.press))),
      micro: Math.min(250, Math.max(0, parseMsValue(tempo.micro, fallback.tempoMs.micro))),
      enter: enterMs,
      panel: panelMs,
      exit: exitMs,
      max: maxMs,
    },
    easing: {
      enter: easing.enter || fallback.easing.enter,
      move: easing.move || fallback.easing.move,
      exit: easing.exit || fallback.easing.exit,
      press: easing.press || fallback.easing.press,
    },
    scale: {
      press: Math.min(1, Math.max(0.9, parseNumberValue(scale.press, fallback.scale.press))),
      popoverEnter: Math.min(
        1,
        Math.max(0.84, parseNumberValue(scale.popover_enter, fallback.scale.popoverEnter))
      ),
      modalEnter: Math.min(
        1,
        Math.max(0.84, parseNumberValue(scale.modal_enter, fallback.scale.modalEnter))
      ),
    },
    mechanics: Object.keys(mechanics).length > 0 ? mechanics : fallback.mechanics,
    nativeMapping: {
      ios: nativeMap.ios || fallback.nativeMapping.ios,
      android: nativeMap.android || fallback.nativeMapping.android,
      miniprogram: nativeMap.miniprogram || fallback.nativeMapping.miniprogram,
    },
    reducedMotion: {
      core: coreReduced,
      decorative: 'off',
      material: 'freeze',
    },
    doNotAnimate: doNotList,
    primitives: primitivesList,
    ...(bodyChoreography.length > 0 ? { choreographySummary: bodyChoreography } : {}),
    ...(bodySnippets.length > 0 ? { implementationSnippets: bodySnippets } : {}),
  });
}

/**
 * Renders a concise (~100-line) SPEC v2.0 `MOTION.md` ready to commit at any repo root.
 */
export function renderMotionMarkdown(contractInput: MotionContract): string {
  const c = MotionContractSchema.parse(contractInput);
  const mechanicsLines = Object.entries(c.mechanics)
    .map(([k, v]) => `  ${k}: ${v}`)
    .join('\n');

  return `---
version: "2.0"
id: ${c.id}
name: "${escapeYamlDoubleQuoted(c.name)}"
inherits: ${c.inherits}
personality: ${c.personality}
tone: ${c.tone}
platforms:
${c.platforms.map((p) => `  - ${p}`).join('\n')}
tempo:
  press: ${c.tempoMs.press}ms
  micro: ${c.tempoMs.micro}ms
  enter: ${c.tempoMs.enter}ms
  panel: ${c.tempoMs.panel}ms
  exit: ${c.tempoMs.exit}ms
  max: ${c.tempoMs.max}ms
easing:
  enter: ${c.easing.enter}
  move: ${c.easing.move}
  exit: ${c.easing.exit}
  press: ${c.easing.press}
scale:
  press: ${c.scale.press}
  popover_enter: ${c.scale.popoverEnter}
  modal_enter: ${c.scale.modalEnter}
mechanics:
${mechanicsLines}
native_mapping:
  ios: "${escapeYamlDoubleQuoted(c.nativeMapping.ios)}"
  android: "${escapeYamlDoubleQuoted(c.nativeMapping.android)}"
  miniprogram: "${escapeYamlDoubleQuoted(c.nativeMapping.miniprogram)}"
reduced_motion:
  core: ${c.reducedMotion.core}
  decorative: ${c.reducedMotion.decorative}
  material: ${c.reducedMotion.material}
---

# ${c.name}

> Drop this file next to \`${c.inherits}\`. It leaves all static colors, typography, and layout geometry untouched and governs **how every control, form, overlay, and mobile view feels**.

## 1. Motion Philosophy & Tempo

Motion is **feedback and spatial clarity, never decoration**. High-frequency actions (typing, search filters, table sorting, main tab content swaps) stay strictly **\`0ms\`**.

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | \`${c.tempoMs.press}ms\` | \`${c.easing.press}\` | \`transform\` (\`scale(${c.scale.press})\`) |
| Micro state (hover, switch, focus) | \`${c.tempoMs.micro}ms\` | \`${c.easing.enter}\` | \`transform\`, \`opacity\`, \`color\`, \`border-color\` |
| Overlay enter (popover, dropdown, modal) | \`${c.tempoMs.enter}ms\` | \`${c.easing.enter}\` | \`transform\` (\`>= ${c.scale.popoverEnter}\`), \`opacity\` |
| Panel / disclosure (ceiling \`${c.tempoMs.max}ms\`) | \`${c.tempoMs.panel}ms\` | \`${c.easing.move}\` | \`transform\`, \`opacity\`, \`grid-template-rows\` |
| Exit / dismiss (faster than enter) | \`${c.tempoMs.exit}ms\` | \`${c.easing.exit}\` | \`transform\`, \`opacity\` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY \`transform\`, \`opacity\`, CSS \`grid-template-rows\`, and SVG \`stroke-dashoffset\`. NEVER write \`transition: all\` or animate \`width\`, \`height\`, \`top\`, \`left\`, \`margin\`, or \`padding\`.
- **Origin-Anchored Overlays**: Anchor \`transform-origin\` to the trigger and start at \`scale >= ${c.scale.popoverEnter}\` (NEVER \`scale(0)\` or \`ease-in\` on entrances).
- **Zero-Shift Continuity**: Expand inline errors & accordions via \`grid-template-rows: 0fr -> 1fr\` + \`inert\`; lock async submit buttons in \`grid-area: 1 / 1\` (\`0px\` width jump); format live numbers with \`font-variant-numeric: tabular-nums\`.

## 3. Web, Mobile & Native Parity

- **Web Desktop**: Wrap every \`:hover\` inside \`@media (hover: hover)\`; keep \`:focus-visible\` rings crisp.
- **Mobile H5 / Mini Program**: Zero sticky \`:hover\`; enforce \`>= 44x44pt\` touch targets and \`>= 16px\` input font size; convert complex pickers to safe-area Bottom ActionSheets (\`env(safe-area-inset-bottom)\`); bind both \`pointerup\` and \`pointercancel\`.
- **iOS**: ${c.nativeMapping.ios}
- **Android**: ${c.nativeMapping.android}
- **Mini Program**: ${c.nativeMapping.miniprogram}

## 4. Signature Feel

${c.primitives.map((p) => `- ${p}`).join('\n')}

## 5. Do NOT Animate & Reduced Motion

${c.doNotAnimate.map((d) => `- ${d}`).join('\n')}
- **\`prefers-reduced-motion: reduce\`**: \`core\` = \`${c.reducedMotion.core}\` (\`0.01ms\`, zero displacement); \`decorative\` = \`${c.reducedMotion.decorative}\`; \`material\` = \`${c.reducedMotion.material}\`.
- **Verification Gate**: Run \`sturdyui audit-motion --dir ./src\` before shipping.${
    (c.choreographySummary && c.choreographySummary.length > 0) ||
    (c.implementationSnippets && c.implementationSnippets.length > 0)
      ? `

## 6. Continuous Scroll & Asset Choreography Blueprint

${(c.choreographySummary ?? []).map((line) => `- ${line}`).join('\n')}${
          c.implementationSnippets && c.implementationSnippets.length > 0
            ? `

### Reference Motion & 3D Implementation Blueprints

${c.implementationSnippets
  .map((s) => {
    const lang =
      s.kind === 'webgl-shader'
        ? /@(?:fragment|vertex|compute)\b|\bvar<uniform>|\bfn\s+main\b/.test(s.codeExcerpt)
          ? 'wgsl'
          : /\b(?:gl_FragColor|gl_Position|uniform|precision)\b/.test(s.codeExcerpt)
            ? 'glsl'
            : 'js'
        : s.kind === 'canvas-2d-routine'
          ? 'js'
          : 'css';
    return `- **[${s.kind}] ${s.label}** — ${s.summary}\n\`\`\`${lang}\n${s.codeExcerpt}\n\`\`\``;
  })
  .join('\n\n')}`
            : ''
        }`
      : ''
  }
`;
}

export interface SynthesizeDesignContractOptions {
  projectName: string;
  profile?: ProjectProfile;
  intentDocs?: readonly DesignIntentDocument[];
  /** Optional zero-Figma design archetype seed ('wechat-utility' | 'apple-tactile' | 'linear-craft' | 'editorial-warm') */
  archetype?: DesignArchetypeId;
  /** Optional natural-language product brief; auto-selects an archetype when no Figma/repo tokens exist */
  brief?: string;
  /** Optional Mode-3 visual DNA seed extracted from a reference moodboard image via `@sturdyui/ingestors` */
  moodboardSeed?: MoodboardVisualSeed;
  /** Optional custom primary brand hex color overriding the archetype or moodboard default accent */
  accentHex?: string;
  /** Optional customizable aesthetic preset ID ('linear-monochrome' | 'apple-ceramic' | 'swiss-editorial' | 'stripe-luminous' | 'wechat-utility' | 'brutalist-studio') or path to a custom AestheticPack JSON file */
  aestheticPresetOrPath?: string;
  /** Optional workspace boundary directory confining custom aesthetic pack file paths */
  aestheticPackBaseDir?: string;
  /** Optional pre-loaded custom AestheticPack object */
  aestheticPack?: AestheticPack;
  /** Optional single-axis aesthetic overrides layered on top of preset/pack/inferred axes */
  aestheticOverrides?: AestheticProfileOverrides;
  /** Optional target platform list when synthesizing without an existing repo profile */
  targetPlatforms?: string[];
  authorityRule?: DesignSystemContract['authorityRule'];
  genre?: string;
  surfacePolarity?: 'light' | 'dark';
  fontFamilies?: DesignSystemContract['fontFamilies'];
  variantsMarkdown?: string;
}

function collectNodes(root: IntentNode, out: IntentNode[] = []): IntentNode[] {
  out.push(root);
  for (const child of root.children) {
    collectNodes(child, out);
  }
  return out;
}

function defaultTokenNameForRole(
  role: string,
  syntaxKind?: ProjectTokenMap['syntaxKind']
): string {
  const kebab = role
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase();
  if (syntaxKind === 'less-var') return `@${kebab}`;
  if (syntaxKind === 'scss-var') return `$${kebab}`;
  return `--color-${kebab}`;
}

function usageForColorRole(role: string, tokenName = ''): string {
  const combined = `${role} ${tokenName}`.toLowerCase();
  if (/(scrim|toast|overlay|backdrop)/.test(combined))
    return 'Overlay, scrim & toast dark surface';
  if (/input-?bg/.test(combined)) return 'Input field surface background';
  if (/disabled/.test(combined)) return 'Disabled control fill & state';
  if (/(danger|error|reduction).*bg/.test(combined))
    return 'Error / alert tinted background';
  if (/(success|green).*bg/.test(combined))
    return 'Success feedback tinted background';
  if (/gradient/.test(combined)) return 'Hero / header decorative gradient stop';
  if (/header-soft|brand-soft/.test(combined)) return 'Soft brand tint / banner surface';
  if (/header/.test(combined) && /brand/.test(combined)) return 'Brand header surface accent';
  if (/link/.test(combined)) return 'Interactive text link color';
  if (/danger|error|reduction/.test(combined)) return 'Destructive actions, overdue & error states';
  if (/warn|processing|benefit|orange|amber/.test(combined))
    return 'Warning, processing & highlight badges';
  if (/success|green/.test(combined)) return 'Success states & completion badges';
  if (/border|divider|rule|line/.test(combined)) return 'Hairline borders & section dividers';
  if (/text-on-primary|on-primary/.test(combined)) return 'Inverse foreground text on brand CTA';
  if (/text-?secondary|secondary-text|body/.test(combined))
    return 'Tier-2 body copy & descriptions';
  if (/text-?muted|footnote|caption|hint|placeholder/.test(combined))
    return 'Tier-3 metadata, footnotes & timestamps';
  if (/text-?primary|ink$|heading/.test(combined)) return 'Tier-1 headings & key values';
  if (/surface|card|panel|option|subtle/.test(combined))
    return 'Elevated card, option & container surface';
  if (/bg|page|paper|canvas/.test(combined)) return 'Page canvas background';
  if (/^accent\d+$/i.test(role.trim())) return 'Secondary palette accent observed in designs';
  if (/brand-?primary|brand-?accent|^primary$/.test(combined))
    return 'Primary CTA, active indicator & focus accent (single accent per screen)';
  return 'Semantic design token';
}

/**
 * Role-aware color token snapping so `#FFFFFF` card surface prefers `$bg-card` / `--surface`
 * over `$text-on-primary`, and primary CTA prefers `$brand-primary` over `$danger`.
 */
function snapColorForSemanticRole(
  role: string,
  hex: string,
  tokenMap: ProjectTokenMap | undefined,
  maxDeltaE = 3.5
): StyleTokenEntry | undefined {
  if (!tokenMap) return undefined;
  const roleLower = role.toLowerCase();

  let best: StyleTokenEntry | undefined;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const tok of tokenMap.tokens) {
    if (tok.category !== 'color' || !tok.normalizedHex) continue;
    const d = deltaE2000(hex, tok.normalizedHex);
    if (d > maxDeltaE) continue;

    const name = tok.tokenName.toLowerCase();
    let penalty = 0;

    if (/surface|card|bg|page/.test(roleLower)) {
      if (/text|ink|on-primary/.test(name)) penalty += 20;
      if (/card|surface|bg|page/.test(name)) penalty -= 1.5;
    } else if (/text|ink/.test(roleLower)) {
      if (/bg|page|card|surface/.test(name)) penalty += 15;
      if (/text|ink/.test(name)) penalty -= 1.5;
    } else if (/brand|accent/.test(roleLower)) {
      if (/danger|error|warn|success|text/.test(name)) penalty += 10;
      if (/brand|primary|accent/.test(name)) penalty -= 1.5;
    }

    const score = d + penalty;
    if (score < bestScore) {
      bestScore = score;
      best = tok;
    }
  }

  return best;
}

/**
 * Synthesizes a locked, project-level `DesignSystemContract` (for `DESIGN.md`) by distilling
 * verified `DesignIntentDocument`s and/or a brownfield `ProjectProfile` (tokens + reusable components).
 * Once committed to a repo, new features without Figma designs inherit this locked system directly.
 */
export function synthesizeDesignContract(
  options: SynthesizeDesignContractOptions
): DesignSystemContract {
  const intentDocs = options.intentDocs ?? [];
  const profile = options.profile;
  const tokenMap = profile?.tokenMap;
  const hasExistingRepoColors = Boolean(
    tokenMap?.tokens.some((t) => t.category === 'color' && t.normalizedHex)
  );
  const moodboardSeed = options.moodboardSeed
    ? MoodboardVisualSeedSchema.parse(options.moodboardSeed)
    : undefined;
  const resolvedExplicitAestheticPack: AestheticPack | undefined =
    options.aestheticPack ??
    (options.aestheticPresetOrPath?.trim()
      ? resolveAestheticPackInput(
          options.aestheticPresetOrPath.trim(),
          options.aestheticPackBaseDir
            ? { baseDir: options.aestheticPackBaseDir }
            : undefined
        )
      : undefined);

  const resolvedArchetypeId: DesignArchetypeId | undefined =
    options.archetype ??
    (intentDocs.length === 0 && !hasExistingRepoColors
      ? resolvedExplicitAestheticPack
        ? resolvedExplicitAestheticPack.surfacePolarity === 'dark'
          ? 'linear-craft'
          : resolvedExplicitAestheticPack.profile.geometryGrammar === 'sharp-swiss'
            ? 'editorial-warm'
            : 'apple-tactile'
        : moodboardSeed
          ? moodboardSeed.recommendedArchetype
          : options.brief
            ? inferDesignArchetypeFromBrief(
                options.brief,
                profile?.targetDialect ?? options.targetPlatforms?.[0]
              )
            : undefined
      : undefined);
  const archetypeSeed = resolvedArchetypeId
    ? DESIGN_ARCHETYPE_SEEDS[resolvedArchetypeId]
    : undefined;
  let customAccentHex: string | undefined;
  const effectiveAccentInput =
    options.accentHex !== undefined && options.accentHex.trim() !== ''
      ? options.accentHex
      : resolvedExplicitAestheticPack?.accentHex;
  if (effectiveAccentInput !== undefined && effectiveAccentInput.trim() !== '') {
    customAccentHex = normalizeHexColor(effectiveAccentInput);
    if (!customAccentHex) {
      throw new Error(
        `Invalid accentHex="${effectiveAccentInput}": expected a valid CSS or hex color (e.g. #0F766E).`
      );
    }
  }

  // 1. Consolidate Color Tokens (repo tokens & design palettes, deduplicated by tokenName)
  const colorMap = new Map<string, DesignContractColorToken>();
  const seenTokenNames = new Set<string>();
  const seenHex = new Set<string>();

  const registerColor = (
    role: string,
    rawHex: string,
    preferredTokenName?: string,
    rawValueNote?: string
  ) => {
    const hex = normalizeHexColor(rawHex);
    if (!hex) return;

    let tokenName = preferredTokenName;
    let canonicalHex = hex;

    if (!tokenName && tokenMap && tokenMap.tokens.length > 0) {
      const snapped = snapColorForSemanticRole(role, hex, tokenMap, 3.5);
      if (snapped) {
        tokenName = snapped.tokenName;
        // Prefer the repo's exact canonical hex value when snapped to an existing token
        canonicalHex = snapped.normalizedHex?.toUpperCase() ?? hex;
      }
    }
    tokenName = tokenName ?? defaultTokenNameForRole(role, tokenMap?.syntaxKind);

    if (colorMap.has(role) || seenTokenNames.has(tokenName)) return;
    const baseUsage = usageForColorRole(role, tokenName);
    const usage =
      rawValueNote && /(?:rgba|hsla)\s*\(/i.test(rawValueNote)
        ? `${baseUsage} (${rawValueNote.trim()})`
        : baseUsage;
    colorMap.set(role, {
      role,
      tokenName,
      hex: canonicalHex,
      usage,
    });
    seenTokenNames.add(tokenName);
    seenHex.add(canonicalHex);
  };

  // Seed authoritative primary brand token from repo tokenMap first so single-screen danger accents
  // (e.g. an overdue red banner) never hijack the repo's true brand primary token.
  const explicitRepoBrand = tokenMap?.tokens.find(
    (t) =>
      t.category === 'color' &&
      t.normalizedHex &&
      /(?:brand[-_]?primary|^[@$-]*primary$)/i.test(t.tokenName) &&
      !/(?:text|on-primary|soft|bg|header|gradient|danger|error)/i.test(t.tokenName)
  );
  if (explicitRepoBrand?.normalizedHex) {
    registerColor(
      'brandAccent',
      explicitRepoBrand.normalizedHex,
      explicitRepoBrand.tokenName
    );
  }

  for (const doc of intentDocs) {
    for (const [role, hex] of Object.entries(doc.designLanguage.palette)) {
      if (role === 'brandAccent' && explicitRepoBrand) continue;
      registerColor(role, hex);
    }
  }

  if (tokenMap) {
    for (const tok of tokenMap.tokens) {
      if (tok.category !== 'color' || !tok.normalizedHex) continue;
      const upperHex = tok.normalizedHex.toUpperCase();
      // Preserve distinct semantic tokens (e.g. $color-neutral-surface vs $color-neutral-text-on-primary,
      // or $color-neutral-scrim rgba(...) vs $color-neutral-text-primary); only deduplicate by token name.
      if (seenTokenNames.has(tok.tokenName)) continue;
      const role = tok.tokenName.replace(/^[@$-]+/, '');
      registerColor(role, upperHex, tok.tokenName, tok.rawValue);
    }
  }

  if (colorMap.size === 0 && archetypeSeed) {
    const allowMoodboardSurfaceHex =
      Boolean(moodboardSeed) &&
      (!resolvedExplicitAestheticPack?.surfacePolarity ||
        resolvedExplicitAestheticPack.surfacePolarity ===
          moodboardSeed!.surfacePolarity);
    for (const c of archetypeSeed.colors) {
      let effectiveHex = c.hex;
      if (c.role === 'brandAccent') {
        effectiveHex =
          customAccentHex ?? moodboardSeed?.suggestedAccentHex ?? c.hex;
      } else if (c.role === 'bgPrimary' && allowMoodboardSurfaceHex) {
        effectiveHex = moodboardSeed!.suggestedCanvasHex;
      } else if (c.role === 'surfaceCard' && allowMoodboardSurfaceHex) {
        effectiveHex = moodboardSeed!.suggestedCardHex;
      } else if (c.role === 'textPrimary' && allowMoodboardSurfaceHex) {
        effectiveHex = moodboardSeed!.suggestedInkHex;
      }
      colorMap.set(c.role, {
        role: c.role,
        tokenName: c.tokenName,
        hex: effectiveHex,
        usage: c.usage,
      });
      seenTokenNames.add(c.tokenName);
      seenHex.add(effectiveHex);
    }
    if (
      moodboardSeed?.suggestedSecondaryAccentHex &&
      !seenTokenNames.has('--color-accent-secondary')
    ) {
      colorMap.set('accentSecondary', {
        role: 'accentSecondary',
        tokenName: '--color-accent-secondary',
        hex: moodboardSeed.suggestedSecondaryAccentHex,
        usage: 'Secondary chromatic accent extracted from reference moodboard for expressive color blocking',
      });
      seenTokenNames.add('--color-accent-secondary');
      seenHex.add(moodboardSeed.suggestedSecondaryAccentHex);
    }
  } else if (customAccentHex && colorMap.has('brandAccent')) {
    const existing = colorMap.get('brandAccent')!;
    colorMap.set('brandAccent', { ...existing, hex: customAccentHex });
  }

  if (colorMap.size === 0) {
    registerColor('bgPrimary', '#F7F8FA');
    registerColor('surfaceCard', '#FFFFFF');
    registerColor('brandAccent', customAccentHex ?? '#1677FF');
    registerColor('textPrimary', '#1F2329');
    registerColor('textSecondary', '#5C6270');
    registerColor('textMuted', '#8C92A4');
    registerColor('borderSubtle', '#E5E7EB');
  }

  const bgCandidate =
    colorMap.get('bgPrimary')?.hex ??
    colorMap.get('bg-primary')?.hex ??
    colorMap.get('surfaceCard')?.hex ??
    '#FFFFFF';
  const surfacePolarity: 'light' | 'dark' =
    options.surfacePolarity ??
    moodboardSeed?.surfacePolarity ??
    archetypeSeed?.surfacePolarity ??
    (relativeLuminance(bgCandidate) < 0.22 ? 'dark' : 'light');

  // 2. Consolidate Spacing Grid, Spacing Scale (clean <= 48pt rhythm scale) & Corner Radius Scale
  const spacingGridUnitPt: 4 | 8 =
    intentDocs[0]?.designLanguage.spacingGridUnitPt ??
    archetypeSeed?.spacingGridUnitPt ??
    4;
  const spacingSet = new Set<number>(
    archetypeSeed ? archetypeSeed.spacingScalePt : [4, 8, 12, 16, 24]
  );
  const radiusSet = new Set<number>(
    archetypeSeed ? archetypeSeed.cornerRadiusScalePt : []
  );

  const allNodes: IntentNode[] = [];
  for (const doc of intentDocs) {
    for (const r of doc.designLanguage.cornerRadiusScalePt) {
      if (r >= 0) radiusSet.add(Math.round(r));
    }
    const nodes = collectNodes(doc.rootNode);
    allNodes.push(...nodes);
    for (const node of nodes) {
      if (node.layout.gapPt > 0 && node.layout.gapPt <= 48) {
        spacingSet.add(Math.round(node.layout.gapPt));
      }
      for (const p of node.layout.paddingPt) {
        // Exclude large sticky-footer scroll-clearance paddings (> 48pt) from routine spacing scale
        if (p > 0 && p <= 48) spacingSet.add(Math.round(p));
      }
      if (node.style.cornerRadiusPt && node.style.cornerRadiusPt[0] > 0) {
        radiusSet.add(Math.round(node.style.cornerRadiusPt[0]));
      }
    }
  }

  // Detect 750rpx/750px 2x Mini Program design grids so raw 2x Sass/Less scales convert cleanly to logical pt.
  const isMiniProgram2xGrid =
    profile?.targetDialect === 'weapp-taro' &&
    Boolean(
      tokenMap?.tokens.some(
        (t) =>
          (t.category === 'font-size' && (t.numericPtValue ?? 0) >= 26) ||
          (t.category === 'radius' &&
            /card|sheet/i.test(t.tokenName) &&
            (t.numericPtValue ?? 0) >= 20 &&
            (t.numericPtValue ?? 0) < 900)
      )
    );
  const toLogicalTokenPt = (tok: StyleTokenEntry): number | undefined => {
    if (tok.numericPtValue === undefined) return undefined;
    if (tok.numericPtValue >= 900) return Math.round(tok.numericPtValue);
    if (isMiniProgram2xGrid && /(?:px|rpx)\s*$/i.test(tok.rawValue)) {
      return Math.round((tok.numericPtValue / 2) * 10) / 10;
    }
    return Math.round(tok.numericPtValue * 10) / 10;
  };

  if (tokenMap) {
    for (const tok of tokenMap.tokens) {
      const ptVal = toLogicalTokenPt(tok);
      if (ptVal === undefined) continue;
      if (tok.category === 'spacing' && ptVal >= 0 && ptVal <= 48) {
        spacingSet.add(Math.round(ptVal));
      } else if (tok.category === 'radius' && ptVal >= 0 && ptVal <= 999) {
        radiusSet.add(Math.round(ptVal));
      }
    }
  }

  if (radiusSet.size === 0) {
    radiusSet.add(4);
    radiusSet.add(8);
    radiusSet.add(12);
  }

  const spacingScalePt = [...spacingSet].sort((a, b) => a - b).slice(0, 10);
  const cornerRadiusScalePt = [...radiusSet].sort((a, b) => a - b).slice(0, 8);

  // 3. Consolidate Typography Scale
  const typoByRole = new Map<string, DesignContractTypographyRole>();
  for (const doc of intentDocs) {
    for (const t of doc.designLanguage.typographyScale) {
      if (!typoByRole.has(t.role)) {
        typoByRole.set(t.role, {
          role: t.role,
          fontSizePt: t.fontSizePt,
          fontWeight: t.fontWeight,
          lineHeightRatio: Math.round(t.lineHeightRatio * 100) / 100,
        });
      }
    }
  }
  if (typoByRole.size === 0 && tokenMap) {
    const fontTokens = tokenMap.tokens
      .filter((t) => t.category === 'font-size' && t.numericPtValue !== undefined)
      .map((t) => ({ tok: t, sizePt: toLogicalTokenPt(t) }))
      .filter((x): x is { tok: StyleTokenEntry; sizePt: number } => x.sizePt !== undefined && x.sizePt >= 8 && x.sizePt <= 64)
      .sort((a, b) => b.sizePt - a.sizePt);
    for (const { tok, sizePt } of fontTokens.slice(0, 8)) {
      const role = tok.tokenName.replace(/^[@$-]+(?:font[-_]?)?/, '');
      const isHeading = /hero|amount|title|section|head/i.test(role);
      typoByRole.set(role, {
        role,
        fontSizePt: sizePt,
        fontWeight: /hero|amount/i.test(role) ? 700 : isHeading ? 600 : 400,
        lineHeightRatio: isHeading ? 1.3 : 1.45,
        usage: `Token ${tok.tokenName} (${tok.rawValue.trim()})`,
      });
    }
  }
  if (typoByRole.size === 0 && archetypeSeed) {
    for (const t of archetypeSeed.typography) {
      typoByRole.set(t.role, { ...t });
    }
  }
  if (typoByRole.size === 0) {
    typoByRole.set('heading', {
      role: 'heading',
      fontSizePt: 18,
      fontWeight: 600,
      lineHeightRatio: 1.4,
      usage: 'Page & section titles',
    });
    typoByRole.set('body', {
      role: 'body',
      fontSizePt: 14,
      fontWeight: 400,
      lineHeightRatio: 1.5,
      usage: 'Default UI copy & descriptions',
    });
    typoByRole.set('caption', {
      role: 'caption',
      fontSizePt: 12,
      fontWeight: 400,
      lineHeightRatio: 1.4,
      usage: 'Metadata & helper labels',
    });
  }

  // 4. Distill Controls from realistic button/card/input nodes + authoritative brand/surface tokens
  const realisticButton = allNodes.find(
    (n) =>
      n.semanticRole === 'action-button' &&
      n.referenceBoxPt.height >= 32 &&
      n.referenceBoxPt.height <= 64
  );
  const sectionCard = allNodes.find((n) => n.semanticRole === 'section-card');
  const inputNode = allNodes.find(
    (n) =>
      n.semanticRole === 'input-field' &&
      n.referenceBoxPt.height >= 32 &&
      n.referenceBoxPt.height <= 64
  );

  const brandToken =
    explicitRepoBrand?.tokenName ??
    colorMap.get('brandAccent')?.tokenName ??
    [...colorMap.values()].find(
      (c) =>
        /brand|primary|accent/i.test(c.role) &&
        !/danger|error|soft|bg|text/i.test(c.tokenName)
    )?.tokenName ??
    '#1677FF';

  const surfaceToken =
    [...colorMap.values()].find(
      (c) =>
        /card|surface/i.test(c.tokenName) && !/text|on-primary/i.test(c.tokenName)
    )?.tokenName ??
    colorMap.get('surfaceCard')?.tokenName ??
    '#FFFFFF';

  const gradientStartToken = tokenMap?.tokens.find(
    (t) => t.category === 'color' && /brand.*gradient.*start/i.test(t.tokenName)
  )?.tokenName;
  const gradientEndToken = tokenMap?.tokens.find(
    (t) => t.category === 'color' && /brand.*gradient.*end/i.test(t.tokenName)
  )?.tokenName;

  const explicitCardRadiusTok = tokenMap?.tokens.find(
    (t) => t.category === 'radius' && /(?:card|panel|box)/i.test(t.tokenName)
  );
  const explicitButtonRadiusTok = tokenMap?.tokens.find(
    (t) => t.category === 'radius' && /(?:btn|button|pill)/i.test(t.tokenName)
  );
  const webDna = moodboardSeed?.webpageLayoutDna;
  const allowWebDnaOverrides =
    Boolean(webDna) && intentDocs.length === 0 && !hasExistingRepoColors;
  const webDnaCardRadius =
    allowWebDnaOverrides && webDna?.medianCardRadiusPx !== undefined
      ? Math.max(4, Math.min(32, Math.round(webDna.medianCardRadiusPx)))
      : undefined;
  const webDnaButtonRadius =
    allowWebDnaOverrides && webDna?.medianButtonRadiusPx !== undefined
      ? webDna.medianButtonRadiusPx >= 100
        ? 999
        : Math.max(4, Math.min(32, Math.round(webDna.medianButtonRadiusPx)))
      : undefined;

  if (webDnaCardRadius !== undefined && !cornerRadiusScalePt.includes(webDnaCardRadius)) {
    cornerRadiusScalePt.push(webDnaCardRadius);
    cornerRadiusScalePt.sort((a, b) => a - b);
  }
  if (
    webDnaButtonRadius !== undefined &&
    !cornerRadiusScalePt.includes(webDnaButtonRadius)
  ) {
    cornerRadiusScalePt.push(webDnaButtonRadius);
    cornerRadiusScalePt.sort((a, b) => a - b);
  }

  const nonPillRadii = cornerRadiusScalePt.filter((r) => r > 0 && r <= 32);

  const primaryRadius =
    realisticButton?.style.cornerRadiusPt?.[0] ??
    (explicitButtonRadiusTok ? Math.round(toLogicalTokenPt(explicitButtonRadiusTok) ?? 8) : undefined) ??
    webDnaButtonRadius ??
    archetypeSeed?.buttonRadiusPt ??
    nonPillRadii.find((r) => r >= 6 && r <= 16) ??
    cornerRadiusScalePt[0] ??
    8;
  const primaryHeight = Math.min(
    56,
    Math.max(44, Math.round(realisticButton?.referenceBoxPt.height ?? 44))
  );
  const cardRadius =
    sectionCard?.style.cornerRadiusPt?.[0] ??
    (explicitCardRadiusTok ? Math.round(toLogicalTokenPt(explicitCardRadiusTok) ?? 12) : undefined) ??
    webDnaCardRadius ??
    archetypeSeed?.cardRadiusPt ??
    nonPillRadii[nonPillRadii.length - 1] ??
    12;
  const inputHeight = Math.min(
    56,
    Math.max(44, Math.round(inputNode?.referenceBoxPt.height ?? 44))
  );
  const inputRadius =
    inputNode?.style.cornerRadiusPt?.[0] ?? archetypeSeed?.inputRadiusPt ?? 8;

  const primaryFillDesc =
    gradientStartToken && gradientEndToken
      ? `Gradient (${gradientStartToken} -> ${gradientEndToken}) / ${brandToken}`
      : `Solid ${brandToken}`;
  const radiusLabel = (r: number) => (r >= 999 ? '999pt (pill)' : `${r}pt`);

  const controls: DesignContractControlSpec[] = [
    {
      variant: 'primary',
      summary: `${primaryFillDesc} CTA, radius ${radiusLabel(primaryRadius)}, min-height ${primaryHeight}pt; at most ONE primary CTA per viewport/dialog`,
      fill: brandToken,
      textColor: '#FFFFFF',
      radiusPt: primaryRadius,
      minHeightPt: primaryHeight,
    },
    {
      variant: 'secondary',
      summary: `Outline / ghost surface matching primary radius (${radiusLabel(primaryRadius)}) and min-height (${primaryHeight}pt)`,
      fill: 'transparent',
      border: `1px solid ${colorMap.get('borderSubtle')?.tokenName ?? 'rgba(0,0,0,0.12)'}`,
      radiusPt: primaryRadius,
      minHeightPt: primaryHeight,
    },
    {
      variant: 'destructive',
      summary:
        'Visually separated from primary confirm button (never flush with equal weight); requires inline confirmation for irreversible actions',
      radiusPt: primaryRadius,
      minHeightPt: primaryHeight,
    },
    {
      variant: 'card',
      summary: `Surface ${surfaceToken}, radius ${cardRadius}pt, generous inner padding (>=16pt), avoid nested cards-inside-cards`,
      fill: surfaceToken,
      radiusPt: cardRadius,
    },
    {
      variant: 'input',
      summary: `Persistent left-aligned label above field, radius ${inputRadius}pt, min-height ${inputHeight}pt, font-size >=16px on mobile Web/H5 to prevent iOS zoom`,
      radiusPt: inputRadius,
      minHeightPt: inputHeight,
    },
  ];

  // 5. Distill Reusable Components from brownfield AST ComponentManifest
  const reusableComponents: DesignContractComponentSummary[] = [];
  if (profile) {
    const sorted = Object.values(profile.componentManifest.entries).sort(
      (a, b) => b.usageCountInRepo - a.usageCountInRepo
    );
    for (const comp of sorted.slice(0, 12)) {
      const propNames = Object.entries(comp.props)
        .map(([k, spec]) => `${k}${spec.required ? '' : '?'}: ${spec.typeText}`)
        .join(', ');
      reusableComponents.push({
        componentName: comp.componentName,
        importPath: comp.importPath,
        usageCount: comp.usageCountInRepo,
        propsSummary: propNames || 'none',
        ...(comp.realWorldSnippets[0]
          ? { exampleSnippet: comp.realWorldSnippets[0] }
          : {}),
      });
    }
  }

  // 6. Platforms, Layout Rules & Do NOT Guardrails
  const targetPlatforms =
    options.targetPlatforms && options.targetPlatforms.length > 0
      ? options.targetPlatforms
      : profile
        ? [profile.targetDialect]
        : ['h5-react', 'weapp-taro'];

  const hasStickyFooter = allNodes.some(
    (n) => n.semanticRole === 'sticky-footer' || n.elasticUX.pinning === 'fixed-bottom'
  );
  const topNavReserved = profile?.hostWrapper?.reservedTopNavHeightPt ?? 0;

  const layoutRules: string[] = [
    `Spacing follows a strict ${spacingGridUnitPt}pt grid (${spacingScalePt.join(' / ')}pt); keep inner-group spacing strictly tighter than inter-section spacing.`,
    'Left-Fluid / Right-Rigid rows: text/title side uses `flex: 1; min-width: 0` with `line-clamp` or `ellipsis`, while prices/tags/buttons keep `flex-shrink: 0; white-space: nowrap`.',
    'Numeric & currency values MUST use `font-variant-numeric: tabular-nums` (SwiftUI `.monospacedDigit()`) to eliminate horizontal jitter.',
    'All interactive controls & small icon buttons enforce `>= 44x44pt` touch hit area and four states (`loading / empty / error / ready`) plus visible `:focus-visible`.',
  ];
  if (hasStickyFooter) {
    layoutRules.push(
      'Sticky bottom bars must pad with `env(safe-area-inset-bottom)` and add matching bottom scroll clearance to the page root so the last item is never occluded.'
    );
  }
  if (topNavReserved > 0) {
    layoutRules.push(
      `Host wrapper reserves ${topNavReserved}pt top navigation inset — do not draw duplicate top headers inside page content.`
    );
  }

  if (archetypeSeed) {
    layoutRules.push(...archetypeSeed.extraLayoutRules);
  }
  if (moodboardSeed) {
    let sourceLabel = basename(moodboardSeed.sourceImagePath);
    if (/^https?:\/\//i.test(moodboardSeed.sourceImagePath)) {
      try {
        const parsedUrl = new URL(moodboardSeed.sourceImagePath);
        sourceLabel = `${parsedUrl.host}${parsedUrl.pathname === '/' ? '' : parsedUrl.pathname}`;
      } catch {
        sourceLabel = moodboardSeed.sourceImagePath;
      }
    }
    const secondaryNote = moodboardSeed.suggestedSecondaryAccentHex
      ? `, secondary=${moodboardSeed.suggestedSecondaryAccentHex}`
      : '';
    layoutRules.push(
      `Moodboard Visual DNA (${sourceLabel}): polarity=${moodboardSeed.surfacePolarity}, canvas=${moodboardSeed.suggestedCanvasHex}, primary=${customAccentHex ?? moodboardSeed.suggestedAccentHex}${secondaryNote}, colorfulness=${moodboardSeed.colorfulnessScore}. Use extracted swatches as original design grammar without copying third-party brands or artwork.`
    );
    if (webDna) {
      layoutRules.push(
        `Webpage Structural DNA (${webDna.layoutArchetype} · ${webDna.viewportPt.width}x${webDna.viewportPt.height}): ${webDna.sectionSummary.join('; ')}. Mirror this layout skeleton and surface craft (${webDna.surfaceStyle}) while keeping all branding, copy, and assets 100% original.`
      );
      if (webDna.hasBottomTabBar) {
        layoutRules.push(
          'Reserve bottom scroll clearance (`padding-bottom` >= tab-bar height + `env(safe-area-inset-bottom)`) so the fixed bottom bar never covers page content.'
        );
      }
    }
  }
  if (options.brief?.trim()) {
    layoutRules.push(
      `Product Brief Direction (${resolvedArchetypeId ?? 'custom'}): ${options.brief.trim()}`
    );
  }

  const doNotRules: string[] = [
    'Do NOT invent off-palette hex colors, ad-hoc radii, or cliché purple-blue gradients when building new features without Figma specs.',
    'Do NOT re-implement existing components listed in `Reusable Components` — import and extend them instead.',
    'Do NOT place two equal-weight primary CTAs side-by-side or rely solely on disappearing input placeholders without labels.',
    'Do NOT override an explicit Figma/Lanhu design spec with generic defaults — when a design spec exists, follow the design spec and log intentional deviations under `## Variants`.',
    ...(archetypeSeed?.extraDoNotRules ?? []),
  ];

  const defaultFontDisplay =
    targetPlatforms.some((p) => p.includes('ios') || p.includes('weapp'))
      ? 'PingFang SC, -apple-system, BlinkMacSystemFont, sans-serif'
      : 'Inter, PingFang SC, -apple-system, BlinkMacSystemFont, sans-serif';

  const defaultAuthority: DesignSystemContract['authorityRule'] =
    intentDocs.length > 0
      ? 'design-file-overrides-contract'
      : (archetypeSeed || moodboardSeed) && !hasExistingRepoColors
        ? 'contract-is-source-of-truth'
        : 'design-file-overrides-contract';

  const isGenericBrowserDefaultFont = (fontFamily: string | undefined): boolean => {
    if (!fontFamily) return true;
    const genericNames = new Set([
      'times',
      'times new roman',
      'dejavu serif',
      'liberation serif',
      'serif',
      'sans-serif',
      'monospace',
      'cursive',
      'fantasy',
      'system-ui',
    ]);
    const parts = fontFamily
      .split(',')
      .map((p) => p.trim().replace(/^["']|["']$/g, '').toLowerCase())
      .filter(Boolean);
    return parts.length === 0 || parts.every((p) => genericNames.has(p));
  };

  const meaningfulHeadingFont = isGenericBrowserDefaultFont(
    webDna?.headingFontFamily
  )
    ? undefined
    : webDna?.headingFontFamily;
  const meaningfulBodyFont = isGenericBrowserDefaultFont(webDna?.bodyFontFamily)
    ? undefined
    : webDna?.bodyFontFamily;

  const webDnaFonts =
    allowWebDnaOverrides && (meaningfulHeadingFont || meaningfulBodyFont)
      ? {
          display:
            meaningfulHeadingFont ?? meaningfulBodyFont ?? defaultFontDisplay,
          body:
            meaningfulBodyFont ?? meaningfulHeadingFont ?? defaultFontDisplay,
          mono: 'SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        }
      : undefined;

  const effectivePolarity: 'light' | 'dark' =
    options.surfacePolarity ??
    resolvedExplicitAestheticPack?.surfacePolarity ??
    surfacePolarity;

  const fallbackPackId: BuiltinAestheticPackId = resolvedArchetypeId
    ? defaultAestheticPackIdForArchetype(resolvedArchetypeId)
    : effectivePolarity === 'dark'
      ? 'linear-monochrome'
      : 'apple-ceramic';

  const aestheticProfile: AestheticProfile = composeAestheticProfile({
    presetId: fallbackPackId,
    customPack: resolvedExplicitAestheticPack,
    inferredFromReference: webDna?.inferredAesthetic,
    explicitPackSelected: Boolean(resolvedExplicitAestheticPack),
    overrides: options.aestheticOverrides,
  });

  if (aestheticProfile.notes && aestheticProfile.notes.length > 0) {
    for (const note of aestheticProfile.notes) {
      if (!layoutRules.includes(note)) layoutRules.push(note);
    }
  }

  return DesignSystemContractSchema.parse({
    version: '1.0',
    projectName: options.projectName,
    generatedAtIso: new Date().toISOString(),
    authorityRule: options.authorityRule ?? defaultAuthority,
    surfacePolarity: effectivePolarity,
    genre: options.genre?.trim() || archetypeSeed?.genre || 'product-utility',
    targetPlatforms,
    spacingGridUnitPt,
    spacingScalePt,
    cornerRadiusScalePt,
    fontFamilies: options.fontFamilies ??
      resolvedExplicitAestheticPack?.fontFamilies ??
      webDnaFonts ??
      archetypeSeed?.fontFamilies ?? {
        display: defaultFontDisplay,
        body: defaultFontDisplay,
        mono: 'SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      },
    colorTokens: [...colorMap.values()],
    typographyScale: [...typoByRole.values()],
    controls,
    reusableComponents,
    layoutRules,
    doNotRules,
    aestheticProfile,
    ...(options.variantsMarkdown ? { variantsMarkdown: options.variantsMarkdown } : {}),
  });
}

/**
 * Renders a concise, human- & AI-readable locked `DESIGN.md` that allows subsequent features
 * to be designed and implemented directly in-system without needing fresh Figma mockups.
 */
export function renderDesignMarkdown(contractInput: DesignSystemContract): string {
  const c = DesignSystemContractSchema.parse(contractInput);

  const colorRows = c.colorTokens
    .map(
      (t) =>
        `| \`${t.role}\` | \`${t.tokenName}\` | \`${t.hex}\` | ${t.usage ?? 'Semantic token'} |`
    )
    .join('\n');

  const typoRows = c.typographyScale
    .map(
      (t) =>
        `| \`${t.role}\` | \`${t.fontSizePt}pt\` | \`${t.fontWeight}\` | \`${t.lineHeightRatio}\` | ${t.usage ?? '—'} |`
    )
    .join('\n');

  const controlLines = c.controls
    .map((ctrl) => `- **${ctrl.variant}**: ${ctrl.summary}`)
    .join('\n');

  const componentSection =
    c.reusableComponents.length > 0
      ? c.reusableComponents
          .map((comp) => {
            const snippet = comp.exampleSnippet
              ? `\n  - Example: \`${comp.exampleSnippet.replace(/\s+/g, ' ').trim()}\``
              : '';
            return `- **\`${comp.componentName}\`** (\`${comp.importPath}\`, used ${comp.usageCount}x)\n  - Props: \`${comp.propsSummary}\`${snippet}`;
          })
          .join('\n')
      : '- _No brownfield components indexed yet. Add shared primitives here as the project grows._';

  const variantsBody =
    c.variantsMarkdown?.trim() || `- ${DEFAULT_VARIANTS_PLACEHOLDER_CORE}`;

  const aestheticSection = c.aestheticProfile
    ? `\n## 7. Aesthetic Profile (Gate L1.6 Contract)\n\n` +
      `- **Preset**: \`${c.aestheticProfile.presetId ?? 'custom'}\`\n` +
      `- **Density**: \`${c.aestheticProfile.density}\` · **Surface Craft**: \`${c.aestheticProfile.surfaceCraft}\` · **Color Strategy**: \`${c.aestheticProfile.colorStrategy}\` · **Geometry**: \`${c.aestheticProfile.geometryGrammar}\`\n` +
      `- **Accent Area Budget**: \`<= ${c.aestheticProfile.maxAccentAreaPct}%\` · **Max Card Nesting**: \`${c.aestheticProfile.maxCardNestingDepth}\` · **Max Non-Pill Radius**: \`${c.aestheticProfile.maxRadiusPt}pt\`\n` +
      `- **Display / Body Scale**: \`>= ${c.aestheticProfile.minDisplayToBodyRatio}x\` · **Display Tracking**: \`${c.aestheticProfile.displayTrackingEm}em\` · **Tabular Nums**: \`${c.aestheticProfile.requireTabularNums}\` · **Forbid Uniform Card Wall**: \`${c.aestheticProfile.forbidUniformCardWall}\`\n` +
      `- **Banned Patterns**: ${c.aestheticProfile.bannedPatterns.length > 0 ? c.aestheticProfile.bannedPatterns.map((p) => `\`${p}\``).join(', ') : '`none`'}\n` +
      (c.aestheticProfile.notes && c.aestheticProfile.notes.length > 0
        ? c.aestheticProfile.notes.map((n) => `- **Note**: ${n}`).join('\n') + '\n'
        : '')
    : '';

  return `---
sturdyui_contract: design
version: "${c.version}"
project: "${escapeYamlDoubleQuoted(c.projectName)}"
authority: ${c.authorityRule}
surface_polarity: ${c.surfacePolarity}
genre: ${c.genre}
spacing_grid_pt: ${c.spacingGridUnitPt}
platforms: [${c.targetPlatforms.join(', ')}]
motion_contract: ./MOTION.md
---

# DESIGN.md — ${c.projectName}

> The locked design system for **${c.projectName}**. Read this file together with \`./MOTION.md\` before building any new page, dialog, empty/error state, or incremental feature.
> - **When an explicit Figma/Lanhu design exists**: follow the design spec (this file guards cross-page drift).
> - **When adding a new feature WITHOUT a dedicated design mockup**: treat this file as the **authoritative design specification** — reuse the tokens, typography, controls, and components below so new pages look natively designed by the same team.

## 1. System
- **Genre**: ${c.genre}
- **Surface Polarity**: ${c.surfacePolarity}
- **Target Platforms**: ${c.targetPlatforms.join(', ')}
- **Grid Unit**: ${c.spacingGridUnitPt}pt
- **Fonts**: Display \`${c.fontFamilies.display}\` · Body \`${c.fontFamilies.body}\`${c.fontFamilies.mono ? ` · Mono \`${c.fontFamilies.mono}\`` : ''}

## 2. Color & Surface Tokens

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
${colorRows}

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
${typoRows}

- **Spacing Scale (pt)**: \`${c.spacingScalePt.join(' / ')}\`
- **Corner Radius Scale (pt)**: \`${c.cornerRadiusScalePt.join(' / ')}\`

## 4. Controls & Reusable Components

### Controls
${controlLines}

### Reusable Components (Import Before Rebuilding)
${componentSection}

## 5. New Feature Growth Rules (No-Figma Playbook)

${c.layoutRules.map((r) => `- ${r}`).join('\n')}

## 6. Do NOT

${c.doNotRules.map((r) => `- ${r}`).join('\n')}
${aestheticSection}
## Variants

${variantsBody}
`;
}

/**
 * Extracts an existing `## Variants` markdown body (all lines until the next H2 or EOF)
 * so refreshing `DESIGN.md` never destroys multi-line hand-written exceptions.
 */
export function extractVariantsSection(markdown: string): string | undefined {
  return extractMarkdownH2Section(markdown, (h) => /^variants$/i.test(h));
}

/**
 * Parses either a Sturdy UI-generated `DESIGN.md` or a Hallmark/Stitch-style `DESIGN.md`
 * into a validated `DesignSystemContract`.
 */
export function parseDesignMarkdown(
  markdown: string,
  sourcePath?: string
): DesignSystemContract {
  const fm = parseSimpleFrontmatter(markdown);
  const body = fm.body;

  const headingMatch = /^#\s+(?:DESIGN\.md\s*[—–-]\s*|Design:\s*)?(.+)$/m.exec(body);
  const projectName =
    fm.scalars.project || headingMatch?.[1]?.trim() || 'unnamed-project';

  const systemSec =
    extractMarkdownH2Section(body, (h) => /^(?:\d+\.\s*)?system$/i.test(h)) ?? body;
  const tokensSec =
    extractMarkdownH2Section(body, (h) =>
      /^(?:\d+\.\s*)?(?:color|tokens)/i.test(h)
    ) ?? '';
  const typoSec =
    extractMarkdownH2Section(body, (h) =>
      /^(?:\d+\.\s*)?typography/i.test(h)
    ) ?? body;
  const controlsSec =
    extractMarkdownH2Section(body, (h) =>
      /^(?:\d+\.\s*)?controls/i.test(h)
    ) ?? '';
  const growthSec = extractMarkdownH2Section(body, (h) =>
    /^(?:\d+\.\s*)?new\s+feature\s+growth/i.test(h)
  );
  const doNotSec = extractMarkdownH2Section(body, (h) =>
    /^(?:\d+\.\s*)?do\s+not$/i.test(h)
  );
  const aestheticSec = extractMarkdownH2Section(body, (h) =>
    /^(?:\d+\.\s*)?aesthetic\s+profile/i.test(h)
  );
  const variantsMarkdown = extractVariantsSection(body);

  const genreMatch = /[-*]\s*\*?\*?Genre\*?\*?\s*:\s*(.+)/i.exec(systemSec);
  const polarityMatch = /[-*]\s*\*?\*?Surface Polarity\*?\*?\s*:\s*(light|dark)/i.exec(
    systemSec
  );
  const gridMatch = /[-*]\s*\*?\*?Grid Unit\*?\*?\s*:\s*(4|8)\s*pt/i.exec(systemSec);

  const displayFontMatch = /Display\s+`([^`]+)`/i.exec(systemSec);
  const bodyFontMatch = /Body\s+`([^`]+)`/i.exec(systemSec);
  const monoFontMatch = /Mono\s+`([^`]+)`/i.exec(systemSec);

  const colorTokens: DesignContractColorToken[] = [];
  const seenRoles = new Set<string>();
  const tokenScanScope = tokensSec || body;

  // Format A: Markdown table rows `| `role` | `token` | `#HEX` | usage |`
  const tableRowRe =
    /^\|\s*`?([^|`]+?)`?\s*\|\s*`?([^|`]+?)`?\s*\|\s*`?(#[0-9a-fA-F]{3,8})`?\s*\|\s*([^|]*?)\s*\|$/gm;
  let tm: RegExpExecArray | null;
  while ((tm = tableRowRe.exec(tokenScanScope)) !== null) {
    const role = tm[1]!.trim();
    const tokenName = tm[2]!.trim();
    const hex = normalizeHexColor(tm[3]!);
    const usage = tm[4]!.trim();
    if (!hex || /^role$/i.test(role) || seenRoles.has(role)) continue;
    seenRoles.add(role);
    colorTokens.push({
      role,
      tokenName,
      hex,
      ...(usage ? { usage } : {}),
    });
  }

  // Format B: CSS / LESS / SCSS variable definitions scoped inside Tokens section (Hallmark/Stitch style)
  const cssVarRe = /(--[a-zA-Z0-9_-]+|@[a-zA-Z0-9_-]+|\$[a-zA-Z0-9_-]+)\s*:\s*([^;\n]+)/g;
  let cm: RegExpExecArray | null;
  while ((cm = cssVarRe.exec(tokenScanScope)) !== null) {
    const tokenName = cm[1]!.trim();
    const val = cm[2]!.trim();
    const hex = normalizeHexColor(val);
    if (!hex) continue;
    const role = tokenName.replace(/^(--color-|--|@|\$)/, '');
    if (seenRoles.has(role)) continue;
    seenRoles.add(role);
    colorTokens.push({
      role,
      tokenName,
      hex,
      usage: usageForColorRole(role, tokenName),
    });
  }

  // Typography rows
  const typographyScale: DesignContractTypographyRole[] = [];
  const typoRowRe =
    /^\|\s*`?([^|`]+?)`?\s*\|\s*`?(\d+(?:\.\d+)?)pt`?\s*\|\s*`?(\d+)`?\s*\|\s*`?(\d+(?:\.\d+)?)`?\s*\|\s*([^|]*?)\s*\|$/gm;
  let tym: RegExpExecArray | null;
  while ((tym = typoRowRe.exec(typoSec)) !== null) {
    const role = tym[1]!.trim();
    const fontSizePt = Number(tym[2]);
    const fontWeight = Number(tym[3]);
    const lineHeightRatio = Number(tym[4]);
    const usage = tym[5]!.trim();
    if (Number.isFinite(fontSizePt) && Number.isFinite(fontWeight)) {
      typographyScale.push({
        role,
        fontSizePt,
        fontWeight,
        lineHeightRatio: Number.isFinite(lineHeightRatio) ? lineHeightRatio : 1.4,
        ...(usage && usage !== '—' ? { usage } : {}),
      });
    }
  }

  const parseScaleNumbers = (labelRe: RegExp, fallback: number[]): number[] => {
    const m = labelRe.exec(typoSec);
    if (!m) return fallback;
    const nums = m[1]!
      .split(/[/,\s]+/)
      .map((s) => Number(s.replace(/[^\d.]/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 0);
    return nums.length > 0 ? nums : fallback;
  };

  const spacingScalePt = parseScaleNumbers(
    /Spacing Scale(?:\s*\(pt\))?\*?\*?\s*:\s*`?([^`\n]+)`?/i,
    [4, 8, 12, 16, 24]
  );
  const cornerRadiusScalePt = parseScaleNumbers(
    /Corner Radius Scale(?:\s*\(pt\))?\*?\*?\s*:\s*`?([^`\n]+)`?/i,
    [4, 8, 12]
  );

  // Scope Controls & Reusable Components parsing strictly inside the Controls section (never Variants)
  const controls: DesignContractControlSpec[] = [];
  const ctrlRe =
    /^-\s*\*?\*?(primary|secondary|destructive|ghost|input|card)\*?\*?\s*:\s*(.+)$/gim;
  let ctrlm: RegExpExecArray | null;
  while ((ctrlm = ctrlRe.exec(controlsSec)) !== null) {
    const variant = ctrlm[1]!.toLowerCase() as DesignContractControlSpec['variant'];
    controls.push({ variant, summary: ctrlm[2]!.trim() });
  }

  const reusableComponents: DesignContractComponentSummary[] = [];
  const compRe =
    /^-\s*\*\*`([^`]+)`\*\*\s*\(`([^`]+)`,\s*used\s+(\d+)x\)(?:\n\s+-\s*Props:\s*`([^`]*)`)?(?:\n\s+-\s*Example:\s*`([^`]*)`)?/gm;
  let compm: RegExpExecArray | null;
  while ((compm = compRe.exec(controlsSec)) !== null) {
    reusableComponents.push({
      componentName: compm[1]!,
      importPath: compm[2]!,
      usageCount: Number(compm[3] ?? 0),
      propsSummary: compm[4] ?? 'none',
      ...(compm[5] ? { exampleSnippet: compm[5] } : {}),
    });
  }

  const layoutRules = extractBulletsFromSection(growthSec);
  const doNotRules = extractBulletsFromSection(doNotSec);

  let aestheticProfile: AestheticProfile | undefined;
  if (aestheticSec) {
    const presetM = /\*\*Preset\*\*\s*:\s*`([^`]+)`/i.exec(aestheticSec);
    const densityM = /\*\*Density\*\*\s*:\s*`([^`]+)`/i.exec(aestheticSec);
    const surfaceM = /\*\*Surface Craft\*\*\s*:\s*`([^`]+)`/i.exec(aestheticSec);
    const colorStratM = /\*\*Color Strategy\*\*\s*:\s*`([^`]+)`/i.exec(aestheticSec);
    const geomM = /\*\*Geometry\*\*\s*:\s*`([^`]+)`/i.exec(aestheticSec);
    const accentPctM = /\*\*Accent Area Budget\*\*\s*:\s*`<=?\s*([\d.]+)%`/i.exec(aestheticSec);
    const nestingM = /\*\*Max Card Nesting\*\*\s*:\s*`(\d+)`/i.exec(aestheticSec);
    const maxRadiusM = /\*\*Max Non-Pill Radius\*\*\s*:\s*`([\d.]+)pt`/i.exec(aestheticSec);
    const ratioM = /\*\*Display \/ Body Scale\*\*\s*:\s*`>=?\s*([\d.]+)x`/i.exec(aestheticSec);
    const trackM = /\*\*Display Tracking\*\*\s*:\s*`(-?[\d.]+)em`/i.exec(aestheticSec);
    const tabM = /\*\*Tabular Nums\*\*\s*:\s*`(true|false)`/i.exec(aestheticSec);
    const wallM = /\*\*Forbid Uniform Card Wall\*\*\s*:\s*`(true|false)`/i.exec(aestheticSec);
    const bannedLineM = /\*\*Banned Patterns\*\*\s*:\s*(.+)/i.exec(aestheticSec);
    const bannedPatterns = bannedLineM
      ? [...bannedLineM[1]!.matchAll(/`([^`]+)`/g)]
          .map((m) => m[1]!.trim())
          .filter((v) => v.length > 0 && v !== 'none')
      : [];
    const notes = [...aestheticSec.matchAll(/[-*]\s*\*\*Note\*\*\s*:\s*(.+)/gi)]
      .map((m) => m[1]!.trim())
      .filter(Boolean);

    const parsedProfile = AestheticProfileSchema.safeParse({
      ...(presetM?.[1] ? { presetId: presetM[1].trim() } : {}),
      density: densityM?.[1]?.trim(),
      surfaceCraft: surfaceM?.[1]?.trim(),
      colorStrategy: colorStratM?.[1]?.trim(),
      geometryGrammar: geomM?.[1]?.trim(),
      maxAccentAreaPct: accentPctM ? Number(accentPctM[1]) : undefined,
      maxCardNestingDepth: nestingM ? Number(nestingM[1]) : undefined,
      minDisplayToBodyRatio: ratioM ? Number(ratioM[1]) : undefined,
      displayTrackingEm: trackM ? Number(trackM[1]) : undefined,
      requireTabularNums: tabM ? tabM[1]!.toLowerCase() === 'true' : undefined,
      maxRadiusPt: maxRadiusM ? Number(maxRadiusM[1]) : undefined,
      forbidUniformCardWall: wallM ? wallM[1]!.toLowerCase() === 'true' : undefined,
      bannedPatterns,
      ...(notes.length > 0 ? { notes } : {}),
    });
    if (parsedProfile.success) {
      aestheticProfile = parsedProfile.data;
    }
  }

  const gridNum = Number(fm.scalars.spacing_grid_pt || gridMatch?.[1] || 4);
  const spacingGridUnitPt: 4 | 8 = gridNum === 8 ? 8 : 4;
  const surfacePolarity: 'light' | 'dark' =
    fm.scalars.surface_polarity === 'dark' ||
    polarityMatch?.[1]?.toLowerCase() === 'dark'
      ? 'dark'
      : 'light';
  const authorityRule: DesignSystemContract['authorityRule'] =
    fm.scalars.authority === 'contract-is-source-of-truth'
      ? 'contract-is-source-of-truth'
      : 'design-file-overrides-contract';

  return DesignSystemContractSchema.parse({
    version: '1.0',
    projectName,
    ...(sourcePath ? { sourcePath } : {}),
    authorityRule,
    surfacePolarity,
    genre: fm.scalars.genre || genreMatch?.[1]?.trim() || 'product-utility',
    targetPlatforms:
      fm.lists.platforms && fm.lists.platforms.length > 0
        ? fm.lists.platforms
        : ['h5-react'],
    spacingGridUnitPt,
    spacingScalePt,
    cornerRadiusScalePt,
    fontFamilies: {
      display:
        displayFontMatch?.[1]?.trim() ||
        'PingFang SC, -apple-system, BlinkMacSystemFont, sans-serif',
      body:
        bodyFontMatch?.[1]?.trim() ||
        'PingFang SC, -apple-system, BlinkMacSystemFont, sans-serif',
      ...(monoFontMatch?.[1]?.trim() ? { mono: monoFontMatch[1].trim() } : {}),
    },
    colorTokens,
    typographyScale,
    controls,
    reusableComponents,
    layoutRules,
    doNotRules,
    ...(aestheticProfile ? { aestheticProfile } : {}),
    ...(variantsMarkdown && !isDefaultVariantsPlaceholder(variantsMarkdown)
      ? { variantsMarkdown }
      : {}),
  });
}

/**
 * Converts a locked `DesignSystemContract`'s tokens into `StyleTokenEntry[]` so token snapping
 * works seamlessly even on greenfield repos without pre-existing LESS/SCSS variable files.
 */
export function designContractToStyleTokens(
  contract: DesignSystemContract
): StyleTokenEntry[] {
  const entries: StyleTokenEntry[] = [];
  for (const c of contract.colorTokens) {
    const hex = normalizeHexColor(c.hex);
    if (!hex) continue;
    entries.push({
      tokenName: c.tokenName,
      rawValue: hex,
      category: 'color',
      normalizedHex: hex,
      sourceFile: contract.sourcePath ?? 'DESIGN.md',
    });
  }
  return entries;
}

/**
 * Auto-discovers root-level `DESIGN.md` / `design.md` and `MOTION.md` / `motion.md`
 * inside a target repository.
 */
export function discoverProjectContracts(repoRoot: string): {
  designContract?: DesignSystemContract;
  motionContract?: MotionContract;
} {
  const absRoot = resolve(repoRoot);
  const findFirst = (candidates: string[]): string | undefined =>
    candidates.map((c) => join(absRoot, c)).find((p) => existsSync(p));

  const designPath = findFirst(['DESIGN.md', 'design.md', 'docs/DESIGN.md']);
  const motionPath = findFirst(['MOTION.md', 'motion.md', 'docs/MOTION.md']);

  const designContract = designPath
    ? parseDesignMarkdown(readFileSync(designPath, 'utf8'), designPath)
    : undefined;
  const motionContract = motionPath
    ? parseMotionMarkdown(readFileSync(motionPath, 'utf8'), motionPath)
    : undefined;

  return { designContract, motionContract };
}

export interface WriteProjectContractsOptions {
  outputDir: string;
  designContract: DesignSystemContract;
  motionContract: MotionContract;
  /** Preserve hand-written `## Variants` section if DESIGN.md already exists (default: true). */
  preserveExistingVariants?: boolean;
}

export interface WriteProjectContractsResult {
  designMdPath: string;
  motionMdPath: string;
  preservedVariants: boolean;
  designContract: DesignSystemContract;
}

/**
 * Writes locked `DESIGN.md` and `MOTION.md` side-by-side to the target directory.
 * Preserves multi-line hand-written `## Variants` in an existing `DESIGN.md` by default.
 */
export function writeProjectDesignContracts(
  options: WriteProjectContractsOptions
): WriteProjectContractsResult {
  const outAbs = resolve(options.outputDir);
  mkdirSync(outAbs, { recursive: true });

  const designMdPath = join(outAbs, 'DESIGN.md');
  const motionMdPath = join(outAbs, 'MOTION.md');

  let finalDesign = options.designContract;
  let preservedVariants = false;

  if ((options.preserveExistingVariants ?? true) && existsSync(designMdPath)) {
    const existing = readFileSync(designMdPath, 'utf8');
    const existingVariants = extractVariantsSection(existing);
    if (existingVariants && !isDefaultVariantsPlaceholder(existingVariants)) {
      finalDesign = { ...finalDesign, variantsMarkdown: existingVariants };
      preservedVariants = true;
    }
  }

  mkdirSync(dirname(designMdPath), { recursive: true });
  writeFileSync(designMdPath, renderDesignMarkdown(finalDesign), 'utf8');
  writeFileSync(motionMdPath, renderMotionMarkdown(options.motionContract), 'utf8');

  return {
    designMdPath,
    motionMdPath,
    preservedVariants,
    designContract: finalDesign,
  };
}
