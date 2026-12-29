import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';
import {
  MoodboardVisualSeedSchema,
  WebpageLayoutDnaSchema,
  type MoodboardVisualSeed,
  type WebpageLayoutDna,
} from '@sturdyui/protocol';
import { launchIngestorChromium } from './lanhu/index';

export interface MoodboardExtractOptions {
  /** Viewport preset used when capturing a live webpage URL ('web' = 1440x900, 'mobile' = 375x812) */
  device?: 'web' | 'mobile';
  /** Explicit viewport override when capturing a live webpage URL */
  viewport?: { width: number; height: number };
  /** Navigation timeout in milliseconds for live webpage capture (default: 20000) */
  timeoutMs?: number;
  /** Optional path where the captured webpage screenshot PNG is saved */
  capturePath?: string;
}

export function isWebpageMoodboardUrl(input: string): boolean {
  const trimmed = input.trim();
  return (
    /^https?:\/\//i.test(trimmed) ||
    /^file:\/\/.+\.html?(?:[?#].*)?$/i.test(trimmed)
  );
}

async function captureWebpageReference(
  url: string,
  options?: MoodboardExtractOptions
): Promise<{ pngBuffer: Buffer; webpageLayoutDna: WebpageLayoutDna }> {
  const viewport =
    options?.viewport ??
    (options?.device === 'mobile'
      ? { width: 375, height: 812 }
      : { width: 1440, height: 900 });
  const timeoutMs = options?.timeoutMs ?? 20_000;
  const browser = await launchIngestorChromium();
  try {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
    });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
      // Best-effort settle for async web fonts / imagery without stalling 20s on streaming analytics
      await page
        .waitForLoadState('networkidle', {
          timeout: Math.min(3_000, timeoutMs),
        })
        .catch(() => undefined);

      const rawDna = await page.evaluate((vp) => {
        if (!document.body) {
          return {
            viewportPt: { width: vp.width, height: vp.height },
            layoutArchetype: vp.width <= 540 ? 'mobile-tab-app' : 'card-feed',
            hasSidebar: false,
            hasTopNav: false,
            hasBottomTabBar: false,
            maxGridColumns: 1,
            surfaceStyle: 'flat-minimal',
            sectionSummary: [
              `Single-column flat-minimal flow (${vp.width}x${vp.height})`,
            ],
          };
        }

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
          return (
            r.width > 0 &&
            r.height > 0 &&
            r.right > 0 &&
            r.left < vp.width &&
            r.bottom > 0 &&
            r.top < vp.height
          );
        };

        const median = (nums: number[]): number | undefined => {
          if (nums.length === 0) return undefined;
          const sorted = [...nums].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          return sorted.length % 2 === 0
            ? Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 10) / 10
            : Math.round(sorted[mid]! * 10) / 10;
        };

        const allEls = Array.from(document.body.querySelectorAll('*')).filter(
          (el) => el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' && isVisible(el)
        );

        let hasSidebar = false;
        let sidebarWidthPx = 0;
        let hasTopNav = false;
        let hasBottomTabBar = false;
        let maxGridColumns = 1;

        for (const el of allEls) {
          const r = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);

          if (
            !hasSidebar &&
            vp.width >= 768 &&
            r.left >= -8 &&
            r.width >= 56 &&
            r.width <= vp.width * 0.34 &&
            ((el.matches('aside, nav, [class*="sidebar" i], [class*="rail" i]') &&
              r.height >= vp.height * 0.48) ||
              (r.left <= 24 && r.top >= -8 && r.top <= 96 && r.height >= vp.height * 0.65))
          ) {
            hasSidebar = true;
            sidebarWidthPx = Math.round(r.width);
          }

          if (
            !hasTopNav &&
            el.matches('header, nav, [role="banner"], [class*="navbar" i], [class*="topbar" i]') &&
            r.top >= -8 &&
            r.top <= 48 &&
            r.height >= 32 &&
            r.height <= 128 &&
            r.width >= vp.width * 0.5
          ) {
            hasTopNav = true;
          }

          if (
            !hasBottomTabBar &&
            cs.position === 'fixed' &&
            r.top >= vp.height * 0.65 &&
            r.bottom <= vp.height + 16 &&
            r.height >= 40 &&
            r.height <= 120 &&
            r.width >= vp.width * 0.5
          ) {
            hasBottomTabBar = true;
          }

          if (cs.display === 'grid' || cs.display === 'inline-grid') {
            const cols = cs.gridTemplateColumns
              .split(/\s+/)
              .filter((tok) => tok && tok !== 'none').length;
            if (cols >= 2 && cols <= 12) {
              maxGridColumns = Math.max(maxGridColumns, cols);
            }
          } else if (
            (cs.display === 'flex' || cs.display === 'inline-flex') &&
            cs.flexDirection.startsWith('row')
          ) {
            const flowKids = Array.from(el.children).filter((ch) => {
              if (!isVisible(ch)) return false;
              const kr = ch.getBoundingClientRect();
              return kr.width >= 100 && kr.height >= 60;
            });
            if (flowKids.length >= 2 && flowKids.length <= 6) {
              const firstTop = flowKids[0]!.getBoundingClientRect().top;
              const sameRow = flowKids.filter(
                (ch) => Math.abs(ch.getBoundingClientRect().top - firstTop) <= 24
              ).length;
              if (sameRow >= 2) {
                maxGridColumns = Math.max(maxGridColumns, sameRow);
              }
            }
          }
        }

        // Typography sampling
        const bodyCs = window.getComputedStyle(document.body);
        const bodyFontFamily = bodyCs.fontFamily?.trim() || undefined;
        let bodySizePx = parseFloat(bodyCs.fontSize) || undefined;
        const firstP = allEls.find((el) => el.matches('p') && (el.textContent ?? '').trim().length >= 16);
        if (firstP) {
          const pSize = parseFloat(window.getComputedStyle(firstP).fontSize);
          if (Number.isFinite(pSize) && pSize >= 10 && pSize <= 32) {
            bodySizePx = Math.round(pSize * 10) / 10;
          }
        }

        let headingFontFamily: string | undefined;
        let headingSizePx: number | undefined;
        const headings = allEls.filter(
          (el) => el.matches('h1, h2') && (el.textContent ?? '').trim().length > 0
        );
        for (const h of headings) {
          const hcs = window.getComputedStyle(h);
          const sz = parseFloat(hcs.fontSize);
          if (Number.isFinite(sz) && sz > (headingSizePx ?? 0)) {
            headingSizePx = Math.round(sz * 10) / 10;
            headingFontFamily = hcs.fontFamily?.trim() || headingFontFamily;
          }
        }

        // Radius & surface style sampling
        const cardRadii: number[] = [];
        const buttonRadii: number[] = [];
        let borderCount = 0;
        let shadowCount = 0;

        for (const el of allEls) {
          const cs = window.getComputedStyle(el);
          const rad = parseFloat(cs.borderTopLeftRadius);
          if (el.matches('button, a[class*="btn" i], a[class*="cta" i], [role="button"]')) {
            if (Number.isFinite(rad) && rad >= 0) {
              buttonRadii.push(Math.min(rad, 999));
            }
            continue;
          }
          const r = el.getBoundingClientRect();
          const isCardLike =
            el.matches('article, section, [class*="card" i], [class*="panel" i], [class*="tile" i]') &&
            r.width >= 120 &&
            r.height >= 64 &&
            r.width <= vp.width * 0.96;
          if (isCardLike) {
            if (Number.isFinite(rad) && rad >= 0 && rad <= 64) {
              cardRadii.push(rad);
            }
            const bw = parseFloat(cs.borderTopWidth) || 0;
            if (bw >= 0.5 && cs.borderTopStyle !== 'none' && cs.borderTopColor !== 'rgba(0, 0, 0, 0)') {
              borderCount += 1;
            }
            if (cs.boxShadow && cs.boxShadow !== 'none') {
              shadowCount += 1;
            }
          }
        }

        const medianCardRadiusPx = median(cardRadii);
        const medianButtonRadiusPx = median(buttonRadii);
        const surfaceStyle: 'crisp-borders' | 'soft-shadows' | 'flat-minimal' =
          shadowCount > borderCount && shadowCount > 0
            ? 'soft-shadows'
            : borderCount > 0
              ? 'crisp-borders'
              : 'flat-minimal';

        let layoutArchetype:
          | 'sidebar-dashboard'
          | 'landing-sections'
          | 'mobile-tab-app'
          | 'split-workspace'
          | 'card-feed';
        if (vp.width <= 540 || hasBottomTabBar) {
          layoutArchetype = 'mobile-tab-app';
        } else if (hasSidebar) {
          layoutArchetype = 'sidebar-dashboard';
        } else if (maxGridColumns === 2 && !hasTopNav) {
          layoutArchetype = 'split-workspace';
        } else if ((headingSizePx ?? 0) >= 34 && vp.width >= 960) {
          layoutArchetype = 'landing-sections';
        } else {
          layoutArchetype = 'card-feed';
        }

        const sectionSummary: string[] = [];
        if (hasSidebar) {
          sectionSummary.push(`Sidebar navigation (~${sidebarWidthPx}px wide)`);
        }
        if (hasTopNav) {
          sectionSummary.push('Top header / navigation bar');
        }
        if (hasBottomTabBar) {
          sectionSummary.push('Fixed bottom tab / action bar');
        }
        if (maxGridColumns >= 2) {
          sectionSummary.push(`Up to ${maxGridColumns}-column responsive grid`);
        }
        if (headingSizePx && bodySizePx) {
          sectionSummary.push(`Typography scale: H1 ~${headingSizePx}px / body ~${bodySizePx}px`);
        }
        if (medianCardRadiusPx !== undefined) {
          sectionSummary.push(`Surface craft: ${surfaceStyle}, median card radius ~${medianCardRadiusPx}px`);
        }
        if (sectionSummary.length === 0) {
          sectionSummary.push(`Single-column ${surfaceStyle} flow (${vp.width}x${vp.height})`);
        }

        return {
          viewportPt: { width: vp.width, height: vp.height },
          layoutArchetype,
          hasSidebar,
          hasTopNav,
          hasBottomTabBar,
          maxGridColumns,
          ...(headingFontFamily ? { headingFontFamily } : {}),
          ...(bodyFontFamily ? { bodyFontFamily } : {}),
          ...(headingSizePx ? { headingSizePx } : {}),
          ...(bodySizePx ? { bodySizePx } : {}),
          ...(medianCardRadiusPx !== undefined ? { medianCardRadiusPx } : {}),
          ...(medianButtonRadiusPx !== undefined ? { medianButtonRadiusPx } : {}),
          surfaceStyle,
          sectionSummary,
        };
      }, viewport);

      const webpageLayoutDna = WebpageLayoutDnaSchema.parse(rawDna);
      const pngBuffer = await page.screenshot({ type: 'png', fullPage: false });
      if (options?.capturePath) {
        const absCapture = resolve(options.capturePath);
        mkdirSync(dirname(absCapture), { recursive: true });
        writeFileSync(absCapture, pngBuffer);
      }
      return { pngBuffer, webpageLayoutDna };
    } finally {
      await context.close().catch(() => undefined);
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
}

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
 * screenshot (`PNG`/`JPG`/`WEBP`) OR a live webpage URL (`https://...` / `http://...`,
 * captured above-the-fold in headless Chromium) via `sharp` to extract surface polarity,
 * canvas/card/ink balance, primary & secondary accent swatches, colorfulness score, and
 * recommended archetype/motion presets — zero external LLM API keys required.
 */
export async function extractMoodboardVisualSeed(
  imagePathOrUrl: string,
  options?: MoodboardExtractOptions
): Promise<MoodboardVisualSeed> {
  const trimmed = imagePathOrUrl.trim();
  let sharpInput: string | Buffer;
  let sourceLabel: string;
  let webpageLayoutDna: WebpageLayoutDna | undefined;

  if (isWebpageMoodboardUrl(trimmed)) {
    const captured = await captureWebpageReference(trimmed, options);
    sharpInput = captured.pngBuffer;
    webpageLayoutDna = captured.webpageLayoutDna;
    sourceLabel = options?.capturePath ? resolve(options.capturePath) : trimmed;
  } else {
    const absPath = resolve(trimmed);
    if (!existsSync(absPath)) {
      throw new Error(`Moodboard image not found: ${absPath}`);
    }
    sharpInput = absPath;
    sourceLabel = absPath;
  }

  const { data, info } = await sharp(sharpInput)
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
    sourceImagePath: sourceLabel,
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
    ...(webpageLayoutDna ? { webpageLayoutDna } : {}),
  });
}
