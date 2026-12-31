import {
  computeHammingDistance,
  computeImageDHashHex,
} from './asset-registry';
import lucidePackJson from './data/lucide-dhash-pack.json';

interface RawLucidePackItem {
  i: string;
  n: string;
  h: string;
  b: string;
}

interface RawLucidePack {
  pack: string;
  sourcePackage: string;
  sourceVersion: string;
  license: string;
  viewBox: string;
  count: number;
  icons: RawLucidePackItem[];
}

export interface BuiltinIconEntry {
  id: string;
  name: string;
  dhashHex: string;
  svgBody: string;
  aspectRatio: number;
  pack: string;
  license: string;
  sourceVersion: string;
}

export interface BuiltinIconPackInfo {
  pack: string;
  sourcePackage: string;
  sourceVersion: string;
  license: string;
  count: number;
}

export interface BuiltinIconMatchResult {
  icon: BuiltinIconEntry;
  hammingDistance: number;
  confidence: number;
}

const SAFE_STROKE_COLOR_RE =
  /^(?:currentColor|#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}))$/;

const RAW_PACK = lucidePackJson as RawLucidePack;

const BUILTIN_LUCIDE_ICONS: readonly BuiltinIconEntry[] = RAW_PACK.icons.map(
  (item) => ({
    id: item.i,
    name: item.n,
    dhashHex: item.h,
    svgBody: item.b,
    aspectRatio: 1,
    pack: RAW_PACK.pack,
    license: RAW_PACK.license,
    sourceVersion: RAW_PACK.sourceVersion,
  })
);

const ICON_BY_ID = new Map<string, BuiltinIconEntry>(
  BUILTIN_LUCIDE_ICONS.map((icon) => [icon.id, icon])
);

export function getBuiltinLucidePackInfo(): BuiltinIconPackInfo {
  return {
    pack: RAW_PACK.pack,
    sourcePackage: RAW_PACK.sourcePackage,
    sourceVersion: RAW_PACK.sourceVersion,
    license: RAW_PACK.license,
    count: BUILTIN_LUCIDE_ICONS.length,
  };
}

export function listBuiltinLucideIcons(): BuiltinIconEntry[] {
  return [...BUILTIN_LUCIDE_ICONS];
}

export function getBuiltinLucideIconById(
  id: string
): BuiltinIconEntry | undefined {
  return ICON_BY_ID.get(id.trim().toLowerCase());
}

/**
 * Renders a standalone, clean Lucide SVG string from a precomputed built-in icon entry.
 * All icon geometries originate deterministically from ISC-licensed `lucide-static` (never LLM-generated).
 */
export function renderBuiltinLucideSvg(
  icon: Pick<BuiltinIconEntry, 'svgBody'>,
  options?: { strokeColor?: string; size?: number; strokeWidth?: number }
): string {
  const stroke =
    options?.strokeColor && SAFE_STROKE_COLOR_RE.test(options.strokeColor)
      ? options.strokeColor
      : 'currentColor';
  const size =
    typeof options?.size === 'number' &&
    Number.isFinite(options.size) &&
    options.size >= 8 &&
    options.size <= 512
      ? Math.round(options.size)
      : 24;
  const strokeWidth =
    typeof options?.strokeWidth === 'number' &&
    Number.isFinite(options.strokeWidth) &&
    options.strokeWidth >= 0.5 &&
    options.strokeWidth <= 4
      ? options.strokeWidth
      : 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${icon.svgBody}</svg>\n`;
}

/**
 * Matches a cropped icon raster buffer against the precomputed built-in Lucide 64-bit dHash pack.
 * Runs purely in memory (works on Node 20 LTS and Node 22+ without requiring `node:sqlite`).
 */
export async function matchBuiltinLucideIcon(
  imageBuffer: Buffer,
  options: { maxHammingDistance?: number } = {}
): Promise<BuiltinIconMatchResult | null> {
  const maxDistance = options.maxHammingDistance ?? 7;
  const { dhashHex } = await computeImageDHashHex(imageBuffer);

  let best: BuiltinIconMatchResult | null = null;
  for (const icon of BUILTIN_LUCIDE_ICONS) {
    const hammingDistance = computeHammingDistance(dhashHex, icon.dhashHex);
    if (hammingDistance <= maxDistance) {
      const confidence = Math.max(0, Math.min(1, (64 - hammingDistance) / 64));
      if (!best || hammingDistance < best.hammingDistance) {
        best = { icon, hammingDistance, confidence };
      }
    }
  }
  return best;
}
