import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import {
  MoodboardVisualSeedSchema,
  type MoodboardVisualSeed,
} from '@sturdyui/protocol';

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  count: number;
  hex: string;
  saturation: number;
  luminance: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbSaturation(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  if (max === 0) return 0;
  return (max - min) / max;
}

function rgbLuminance(r: number, g: number, b: number): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function rgbDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Mode 3 Core Extractor: Deterministically inspects a reference moodboard/inspiration
 * screenshot (`PNG`/`JPG`/`WEBP`) via `sharp` to extract surface polarity, canvas/card/ink
 * balance, primary & secondary accent swatches, colorfulness score, and recommended
 * archetype/motion presets — completely offline without external LLM API keys.
 */
export async function extractMoodboardVisualSeed(
  imagePath: string
): Promise<MoodboardVisualSeed> {
  const absPath = resolve(imagePath);
  if (!existsSync(absPath)) {
    throw new Error(`Moodboard image not found: ${absPath}`);
  }

  const { data, info } = await sharp(absPath)
    .resize(96, 96, { fit: 'inside', withoutEnlargement: false })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const totalPixels = Math.max(1, info.width * info.height);
  const buckets = new Map<
    number,
    { sumR: number; sumG: number; sumB: number; count: number }
  >();

  let colorfulPixels = 0;

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    if (rgbSaturation(r, g, b) >= 0.22) {
      colorfulPixels += 1;
    }

    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.sumR += r;
      bucket.sumG += g;
      bucket.sumB += b;
      bucket.count += 1;
    } else {
      buckets.set(key, { sumR: r, sumG: g, sumB: b, count: 1 });
    }
  }

  const rawClusters: ColorCluster[] = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((b) => {
      const r = b.sumR / b.count;
      const g = b.sumG / b.count;
      const bl = b.sumB / b.count;
      return {
        r,
        g,
        b: bl,
        count: b.count,
        hex: rgbToHex(r, g, bl),
        saturation: rgbSaturation(r, g, bl),
        luminance: rgbLuminance(r, g, bl),
      };
    });

  // Merge perceptually adjacent buckets (RGB distance < 28) into crisp theme swatches
  const merged: ColorCluster[] = [];
  for (const cluster of rawClusters) {
    const existing = merged.find((m) => rgbDistance(m, cluster) < 28);
    if (existing) {
      const total = existing.count + cluster.count;
      existing.r = (existing.r * existing.count + cluster.r * cluster.count) / total;
      existing.g = (existing.g * existing.count + cluster.g * cluster.count) / total;
      existing.b = (existing.b * existing.count + cluster.b * cluster.count) / total;
      existing.count = total;
      existing.hex = rgbToHex(existing.r, existing.g, existing.b);
      existing.saturation = rgbSaturation(existing.r, existing.g, existing.b);
      existing.luminance = rgbLuminance(existing.r, existing.g, existing.b);
    } else if (merged.length < 24) {
      merged.push({ ...cluster });
    }
  }

  merged.sort((a, b) => b.count - a.count);

  const neutralClusters = merged.filter((c) => c.saturation < 0.22);
  const neutralWeight = neutralClusters.reduce((s, c) => s + c.count, 0);
  const weightedNeutralLum =
    neutralWeight > 0
      ? neutralClusters.reduce((s, c) => s + c.luminance * c.count, 0) / neutralWeight
      : merged.reduce((s, c) => s + c.luminance * c.count, 0) / totalPixels;

  const surfacePolarity: 'light' | 'dark' =
    weightedNeutralLum < 0.26 ? 'dark' : 'light';

  const lightCanvasCandidate = neutralClusters.find(
    (c) => c.luminance >= 0.72 && c.luminance <= 0.96
  );
  const darkCanvasCandidate = neutralClusters.find((c) => c.luminance <= 0.14);

  const suggestedCanvasHex =
    surfacePolarity === 'dark'
      ? (darkCanvasCandidate?.hex ?? '#0B0D12')
      : (lightCanvasCandidate?.hex ?? '#F3F5F8');

  const suggestedCardHex =
    surfacePolarity === 'dark'
      ? (neutralClusters.find(
          (c) =>
            c.luminance > 0.04 &&
            c.luminance <= 0.22 &&
            c.hex !== suggestedCanvasHex
        )?.hex ?? '#151923')
      : '#FFFFFF';

  const suggestedInkHex = surfacePolarity === 'dark' ? '#F3F4F6' : '#111215';

  // Pick chromatic accents ranked by saturation * sqrt(pixelShare)
  const accentCandidates = merged
    .filter(
      (c) =>
        c.saturation >= 0.2 &&
        c.luminance >= 0.08 &&
        c.luminance <= 0.86 &&
        c.count / totalPixels >= 0.004
    )
    .sort(
      (a, b) =>
        b.saturation * Math.sqrt(b.count) - a.saturation * Math.sqrt(a.count)
    );

  const primaryAccent = accentCandidates[0];
  const secondaryAccent = accentCandidates.find(
    (c) => primaryAccent && rgbDistance(c, primaryAccent) >= 55
  );

  const suggestedAccentHex =
    primaryAccent?.hex ??
    (surfacePolarity === 'dark' ? '#3B82F6' : '#0E7490');

  const extractedPaletteHexes = merged
    .slice(0, 8)
    .map((c) => c.hex)
    .filter((hex, idx, arr) => arr.indexOf(hex) === idx);
  if (extractedPaletteHexes.length === 0) {
    extractedPaletteHexes.push(suggestedCanvasHex, suggestedAccentHex);
  }

  const colorfulnessScore =
    Math.round(Math.min(1, Math.max(0, colorfulPixels / totalPixels)) * 1000) / 1000;

  // Recommend archetype & motion preset from extracted polarity & chromatic warmth
  const isWarmLight =
    surfacePolarity === 'light' &&
    lightCanvasCandidate !== undefined &&
    lightCanvasCandidate.r - lightCanvasCandidate.b >= 10 &&
    primaryAccent !== undefined &&
    primaryAccent.r > primaryAccent.b + 25;

  const recommendedArchetype: MoodboardVisualSeed['recommendedArchetype'] =
    surfacePolarity === 'dark'
      ? 'linear-craft'
      : isWarmLight
        ? 'editorial-warm'
        : 'apple-tactile';

  const recommendedMotionPreset: MoodboardVisualSeed['recommendedMotionPreset'] =
    recommendedArchetype === 'linear-craft'
      ? 'linear'
      : recommendedArchetype === 'editorial-warm'
        ? 'standard'
        : 'apple';

  return MoodboardVisualSeedSchema.parse({
    sourceImagePath: absPath,
    surfacePolarity,
    suggestedCanvasHex,
    suggestedCardHex,
    suggestedAccentHex,
    ...(secondaryAccent ? { suggestedSecondaryAccentHex: secondaryAccent.hex } : {}),
    suggestedInkHex,
    extractedPaletteHexes,
    colorfulnessScore,
    recommendedArchetype,
    recommendedMotionPreset,
  });
}
