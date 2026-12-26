import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Page } from 'playwright';
import sharp from 'sharp';
import {
  BoundingBoxPtSchema,
  InvariantViolationSchema,
  PixelPerceptualSummarySchema,
  type BoundingBoxPt,
  type ChaosScenario,
  type InvariantViolation,
  type PixelPerceptualSummary,
} from '@sturdyui/protocol';

export interface MediaRegionBox {
  selector: string;
  intentNodeId?: string;
  sourceLoc?: string;
  label?: string;
  boxPt: BoundingBoxPt;
}

export interface ImageCropInsetPt {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface CompareScreenshotsPerceptuallyOptions {
  referenceImagePath: string;
  actualScreenshotPath: string;
  diffHeatmapOutputPath?: string;
  mode: 'design-reference-masked' | 'baseline-regression';
  textMaskBoxesPt?: BoundingBoxPt[];
  /** Optional visible content media/image regions for shift-tolerant localized SSIM & color-matte verification (defeats whole-page area dilution) */
  mediaRegionBoxesPt?: MediaRegionBox[];
  /** Minimum shift-tolerant local SSIM required for each media region (default: 0.65 for design-reference-masked, 0.78 for baseline-regression) */
  minMediaRegionSsim?: number;
  /** Maximum shift-aligned mean RGB color delta allowed per media region (catches opaque white-box stickers & palette drift even when luminance SSIM is high; default: 24 for design-reference-masked, 16 for baseline-regression) */
  maxMediaRegionColorDelta?: number;
  /** Logical viewport in CSS pt used when capturing actualScreenshotPath; ensures 1x/2x/3x Figma refs align text masks accurately */
  viewportPt?: { width: number; height: number };
  /** Optional inset crop (in logical CSS pt) trimmed from the reference image before comparison (e.g., native Mini Program top 88pt nav + bottom 34pt home indicator when comparing against H5) */
  referenceCropPt?: ImageCropInsetPt;
  /** Optional inset crop (in logical CSS pt) trimmed from the actual screenshot before comparison */
  actualCropPt?: ImageCropInsetPt;
  dpr?: number;
  minSsim?: number;
  maxPixelDiffRatio?: number;
  scenario?: ChaosScenario;
}

export interface PixelPerceptualAuditResult {
  summary: PixelPerceptualSummary;
  violations: InvariantViolation[];
}

const SSIM_BLOCK_SIZE = 8;
const SSIM_C1 = (0.01 * 255) ** 2; // 6.5025
const SSIM_C2 = (0.03 * 255) ** 2; // 58.5225

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round4(value: number): number {
  return Math.round(clamp01(value) * 10000) / 10000;
}

function compositeChannelOnWhite(channel: number, alpha: number): number {
  const a = alpha / 255;
  return channel * a + 255 * (1 - a);
}

function hasOppositeGradientNeighbor(
  luma: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number
): boolean {
  const center = luma[y * width + x]!;
  let minDelta = 0;
  let maxDelta = 0;

  const y0 = Math.max(0, y - 1);
  const y1 = Math.min(height - 1, y + 1);
  const x0 = Math.max(0, x - 1);
  const x1 = Math.min(width - 1, x + 1);

  for (let ny = y0; ny <= y1; ny += 1) {
    const rowOff = ny * width;
    for (let nx = x0; nx <= x1; nx += 1) {
      if (nx === x && ny === y) continue;
      const delta = luma[rowOff + nx]! - center;
      if (delta < minDelta) minDelta = delta;
      if (delta > maxDelta) maxDelta = delta;
    }
  }
  return minDelta < -12 && maxDelta > 12;
}

function computeBlockSsim(
  refLuma: Float32Array,
  actLuma: Float32Array,
  indices: Int32Array,
  count: number
): number {
  if (count === 0) return 1;

  let sumX = 0;
  let sumY = 0;
  for (let k = 0; k < count; k += 1) {
    const idx = indices[k]!;
    sumX += refLuma[idx]!;
    sumY += actLuma[idx]!;
  }
  const muX = sumX / count;
  const muY = sumY / count;

  let varX = 0;
  let varY = 0;
  let covXY = 0;
  for (let k = 0; k < count; k += 1) {
    const idx = indices[k]!;
    const dx = refLuma[idx]! - muX;
    const dy = actLuma[idx]! - muY;
    varX += dx * dx;
    varY += dy * dy;
    covXY += dx * dy;
  }
  varX /= count;
  varY /= count;
  covXY /= count;

  const numerator = (2 * muX * muY + SSIM_C1) * (2 * covXY + SSIM_C2);
  const denominator =
    (muX * muX + muY * muY + SSIM_C1) * (varX + varY + SSIM_C2);
  if (denominator <= 0) return 1;
  return clamp01(numerator / denominator);
}

function computeCropExtractRegion(
  imgWidth: number,
  imgHeight: number,
  cropPt: ImageCropInsetPt | undefined,
  pxPerPt: number,
  label: string
): { left: number; top: number; width: number; height: number } | null {
  if (!cropPt) return null;
  const topPt = cropPt.top ?? 0;
  const bottomPt = cropPt.bottom ?? 0;
  const leftPt = cropPt.left ?? 0;
  const rightPt = cropPt.right ?? 0;
  if (
    !Number.isFinite(topPt) ||
    !Number.isFinite(bottomPt) ||
    !Number.isFinite(leftPt) ||
    !Number.isFinite(rightPt) ||
    topPt < 0 ||
    bottomPt < 0 ||
    leftPt < 0 ||
    rightPt < 0
  ) {
    throw new Error(`Invalid ${label}: crop insets must be finite non-negative numbers.`);
  }
  if (topPt === 0 && bottomPt === 0 && leftPt === 0 && rightPt === 0) return null;

  const left = Math.round(leftPt * pxPerPt);
  const top = Math.round(topPt * pxPerPt);
  const right = Math.round(rightPt * pxPerPt);
  const bottom = Math.round(bottomPt * pxPerPt);
  const width = imgWidth - left - right;
  const height = imgHeight - top - bottom;
  if (width < 1 || height < 1) {
    throw new Error(
      `Invalid ${label}: crop (${left},${top},${right},${bottom}px) leaves empty region on ${imgWidth}x${imgHeight}px image.`
    );
  }
  return { left, top, width, height };
}

async function loadNormalizedActualRgba(
  actualAbsPath: string,
  targetWidth: number,
  targetHeight: number,
  actualCropPt?: ImageCropInsetPt,
  actualPxPerPt = 1
): Promise<{ data: Buffer; scaleFromActualToRef: number }> {
  const meta = await sharp(actualAbsPath).metadata();
  const rawActW = Math.max(1, meta.width ?? targetWidth);
  const rawActH = Math.max(1, meta.height ?? targetHeight);
  const actExtract = computeCropExtractRegion(
    rawActW,
    rawActH,
    actualCropPt,
    actualPxPerPt,
    'actualCropPt'
  );
  const sourceInput: string | Buffer = actExtract
    ? await sharp(actualAbsPath).extract(actExtract).png().toBuffer()
    : actualAbsPath;
  const actW = actExtract ? actExtract.width : rawActW;
  const actH = actExtract ? actExtract.height : rawActH;

  if (actW === targetWidth && actH === targetHeight) {
    const { data } = await sharp(sourceInput)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, scaleFromActualToRef: 1 };
  }

  // Same width, taller screenshot (e.g. fullPage capture): top-left crop preserves 1:1 scale
  if (actW === targetWidth && actH > targetHeight) {
    const { data } = await sharp(sourceInput)
      .extract({ left: 0, top: 0, width: targetWidth, height: targetHeight })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, scaleFromActualToRef: 1 };
  }

  // Same width, shorter screenshot: top-left pad on white preserves 1:1 alignment
  if (actW === targetWidth && actH < targetHeight) {
    const { data } = await sharp(sourceInput)
      .extend({
        top: 0,
        left: 0,
        right: 0,
        bottom: targetHeight - actH,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, scaleFromActualToRef: 1 };
  }

  // Different DPR / width (e.g. 1x or 3x Figma reference vs 2x Playwright render):
  // Scale uniformly by width so logical CSS pt coordinates map cleanly via `targetWidth / actW`,
  // then top-left crop or bottom-pad height to exact targetHeight.
  const scale = targetWidth / actW;
  const scaledHeight = Math.max(1, Math.round(actH * scale));
  const resizedPng = await sharp(sourceInput)
    .resize(targetWidth, scaledHeight, { fit: 'fill' })
    .png()
    .toBuffer();

  let pipeline = sharp(resizedPng);
  if (scaledHeight > targetHeight) {
    pipeline = pipeline.extract({
      left: 0,
      top: 0,
      width: targetWidth,
      height: targetHeight,
    });
  } else if (scaledHeight < targetHeight) {
    pipeline = pipeline.extend({
      top: 0,
      left: 0,
      right: 0,
      bottom: targetHeight - scaledHeight,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    });
  }

  const { data } = await pipeline
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, scaleFromActualToRef: scale };
}

/**
 * Queries all visible text-bearing DOM nodes in Playwright and returns tight glyph
 * bounding boxes (in logical CSS pt) for text-masked structural SSIM comparison.
 */
export async function collectTextMaskBoxes(page: Page): Promise<BoundingBoxPt[]> {
  const rawBoxes = await page.evaluate(() => {
    const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();

    while (node) {
      const textNode = node as Text;
      const parent = textNode.parentElement;
      if (
        parent &&
        parent.tagName !== 'SCRIPT' &&
        parent.tagName !== 'STYLE' &&
        parent.tagName !== 'NOSCRIPT' &&
        (textNode.nodeValue ?? '').trim().length > 0
      ) {
        const cs = window.getComputedStyle(parent);
        if (
          cs.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          parseFloat(cs.opacity) > 0
        ) {
          const range = document.createRange();
          range.selectNodeContents(textNode);
          const rects = Array.from(range.getClientRects());
          for (const rect of rects) {
            if (rect.width <= 0.5 || rect.height <= 0.5) continue;
            // Expand by 1pt for subpixel anti-aliasing and font descender overhang
            const x = Math.max(0, rect.left + window.scrollX - 1);
            const y = Math.max(0, rect.top + window.scrollY - 1);
            boxes.push({
              x: Math.round(x * 100) / 100,
              y: Math.round(y * 100) / 100,
              width: Math.round((rect.width + 2) * 100) / 100,
              height: Math.round((rect.height + 2) * 100) / 100,
            });
          }
        }
      }
      node = walker.nextNode();
    }

    return boxes;
  });

  return rawBoxes.map((b) => BoundingBoxPtSchema.parse(b));
}

/**
 * Queries visible, loaded, non-decorative content <img> elements in Playwright for
 * shift-tolerant localized region SSIM & color-matte auditing (catches wrong/swapped
 * images and opaque white-box logo stickers diluted by whole-page SSIM).
 * Includes square >=24x24pt media and wide/short brand wordmarks (>=14pt tall & >=576pt² area),
 * while skipping thin divider hairlines (<14pt) and tiny <=22x22pt inline button glyphs.
 */
export async function collectMediaRegionBoxes(
  page: Page,
  options: { fullPage?: boolean } = {}
): Promise<MediaRegionBox[]> {
  const rawRegions = await page.evaluate((includeFullPage: boolean) => {
    const regions: Array<{
      selector: string;
      intentNodeId?: string;
      sourceLoc?: string;
      label?: string;
      boxPt: { x: number; y: number; width: number; height: number };
    }> = [];
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const getSelector = (el: Element): string => {
      const sturdyId = el.getAttribute('data-sturdy-id');
      if (sturdyId) return `[data-sturdy-id="${sturdyId}"]`;
      if (el.id) return `#${el.id}`;
      const cls =
        typeof el.className === 'string'
          ? el.className
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .join('.')
          : '';
      return cls ? `img.${cls}` : 'img';
    };

    const isVisibleWithAncestors = (el: Element): boolean => {
      let cur: Element | null = el;
      while (cur) {
        if (cur.getAttribute('aria-hidden') === 'true') return false;
        const cs = window.getComputedStyle(cur);
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          parseFloat(cs.opacity) <= 0
        ) {
          return false;
        }
        cur = cur.parentElement;
      }
      return true;
    };

    const docMaxW = includeFullPage
      ? Math.max(viewportW, document.documentElement.scrollWidth)
      : viewportW;
    const docMaxH = includeFullPage
      ? Math.max(viewportH, document.documentElement.scrollHeight)
      : viewportH;

    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      if (!img.complete || img.naturalWidth === 0) continue;
      if (!isVisibleWithAncestors(img)) continue;
      const cs = window.getComputedStyle(img);
      if (cs.pointerEvents === 'none') continue;

      const rect = img.getBoundingClientRect();
      const rawX = includeFullPage ? rect.left + window.scrollX : rect.left;
      const rawY = includeFullPage ? rect.top + window.scrollY : rect.top;

      const x0 = Math.max(0, rawX);
      const y0 = Math.max(0, rawY);
      const x1 = Math.min(docMaxW, rawX + rect.width);
      const y1 = Math.min(docMaxH, rawY + rect.height);
      const clampedW = x1 - x0;
      const clampedH = y1 - y0;
      if (clampedW < 14 || clampedH < 14 || clampedW * clampedH < 576) continue;

      const closestId = img.getAttribute('data-sturdy-id')
        ? img
        : img.closest('[data-sturdy-id]');
      const closestLoc = img.getAttribute('data-sturdy-loc')
        ? img
        : img.closest('[data-sturdy-loc]');

      regions.push({
        selector: getSelector(img),
        intentNodeId: closestId?.getAttribute('data-sturdy-id') ?? undefined,
        sourceLoc: closestLoc?.getAttribute('data-sturdy-loc') ?? undefined,
        label: img.alt?.trim() || undefined,
        boxPt: {
          x: Math.round(x0 * 100) / 100,
          y: Math.round(y0 * 100) / 100,
          width: Math.round(clampedW * 100) / 100,
          height: Math.round(clampedH * 100) / 100,
        },
      });
    }

    return regions;
  }, options.fullPage ?? false);

  return rawRegions.map((r) => ({
    ...r,
    boxPt: BoundingBoxPtSchema.parse(r.boxPt),
  }));
}

/**
 * Computes shift-tolerant localized Wang-Bovik SSIM and shift-aligned mean RGB color delta
 * for a rectangular media region, using a zero-anchored symmetric coarse grid followed by
 * ±1px local refinement so (0, 0) and every integer pixel shift up to ±maxShiftPx are
 * accurately covered at bounded latency.
 */
function computeShiftTolerantRegionMetrics(
  refLuma: Float32Array,
  actLuma: Float32Array,
  refRgb: Float32Array,
  actRgb: Float32Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  maxShiftPx: number
): { ssim: number; meanRgbDelta: number } | null {
  const sampleStep = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 64));

  const evalShift = (dx: number, dy: number): number | null => {
    const yStart = Math.max(y0, -dy);
    const yEnd = Math.min(y1, height - dy);
    const xStart = Math.max(x0, -dx);
    const xEnd = Math.min(x1, width - dx);
    if (yEnd <= yStart || xEnd <= xStart) return null;

    let sumX = 0;
    let sumY = 0;
    let n = 0;
    for (let y = yStart; y < yEnd; y += sampleStep) {
      const rRow = (y + dy) * width;
      const aRow = y * width;
      for (let x = xStart; x < xEnd; x += sampleStep) {
        sumX += refLuma[rRow + x + dx]!;
        sumY += actLuma[aRow + x]!;
        n += 1;
      }
    }
    if (n < 16) return null;

    const muX = sumX / n;
    const muY = sumY / n;
    let varX = 0;
    let varY = 0;
    let covXY = 0;
    for (let y = yStart; y < yEnd; y += sampleStep) {
      const rRow = (y + dy) * width;
      const aRow = y * width;
      for (let x = xStart; x < xEnd; x += sampleStep) {
        const a = refLuma[rRow + x + dx]! - muX;
        const b = actLuma[aRow + x]! - muY;
        varX += a * a;
        varY += b * b;
        covXY += a * b;
      }
    }
    varX /= n;
    varY /= n;
    covXY /= n;

    const num = (2 * muX * muY + SSIM_C1) * (2 * covXY + SSIM_C2);
    const den =
      (muX * muX + muY * muY + SSIM_C1) * (varX + varY + SSIM_C2);
    return den > 0 ? clamp01(num / den) : 1;
  };

  // Zero-anchored symmetric coarse grid (always probes (0, 0) first!)
  const coarseStep = maxShiftPx <= 4 ? 1 : 2;
  const offsets: number[] = [0];
  for (let d = coarseStep; d <= maxShiftPx; d += coarseStep) {
    offsets.push(-d, d);
  }

  let best = -1;
  let bestDx = 0;
  let bestDy = 0;
  for (const dy of offsets) {
    for (const dx of offsets) {
      const score = evalShift(dx, dy);
      if (score !== null && score > best) {
        best = score;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Local ±1px refinement around best coarse shift so odd offsets (e.g. ±1, ±3, ±7) are exact
  if (best >= 0 && coarseStep > 1) {
    const baseDx = bestDx;
    const baseDy = bestDy;
    for (let oy = -1; oy <= 1; oy += 1) {
      const dy = baseDy + oy;
      if (dy < -maxShiftPx || dy > maxShiftPx) continue;
      for (let ox = -1; ox <= 1; ox += 1) {
        if (ox === 0 && oy === 0) continue;
        const dx = baseDx + ox;
        if (dx < -maxShiftPx || dx > maxShiftPx) continue;
        const score = evalShift(dx, dy);
        if (score !== null && score > best) {
          best = score;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }
  }

  if (best < 0) return null;

  // Evaluate shift-aligned mean RGB color delta at (bestDx, bestDy) so opaque white-box
  // stickers or tinted assets cannot hide behind high luminance SSIM.
  const yStart = Math.max(y0, -bestDy);
  const yEnd = Math.min(y1, height - bestDy);
  const xStart = Math.max(x0, -bestDx);
  const xEnd = Math.min(x1, width - bestDx);
  let sumRefR = 0;
  let sumRefG = 0;
  let sumRefB = 0;
  let sumActR = 0;
  let sumActG = 0;
  let sumActB = 0;
  let n = 0;
  for (let y = yStart; y < yEnd; y += sampleStep) {
    const rRow = (y + bestDy) * width;
    const aRow = y * width;
    for (let x = xStart; x < xEnd; x += sampleStep) {
      const rOff = (rRow + x + bestDx) * 3;
      const aOff = (aRow + x) * 3;
      sumRefR += refRgb[rOff]!;
      sumRefG += refRgb[rOff + 1]!;
      sumRefB += refRgb[rOff + 2]!;
      sumActR += actRgb[aOff]!;
      sumActG += actRgb[aOff + 1]!;
      sumActB += actRgb[aOff + 2]!;
      n += 1;
    }
  }
  const meanRgbDelta =
    n > 0
      ? Math.hypot(
          sumRefR / n - sumActR / n,
          sumRefG / n - sumActG / n,
          sumRefB / n - sumActB / n
        )
      : 0;

  return {
    ssim: round4(best),
    meanRgbDelta: Math.round(meanRgbDelta * 100) / 100,
  };
}

/**
 * Gate L3 Perceptual Visual Auditor (zero extra native deps beyond `sharp`):
 * Computes anti-aliasing tolerant Raw Pixel Diff Ratio + Red/Magenta Diff Heatmap PNG,
 * 8x8 block-wise Wang-Bovik SSIM, Text-Masked Structural SSIM, and 8x8x8 RGB Histogram
 * Cosine Similarity.
 */
export async function compareScreenshotsPerceptually(
  options: CompareScreenshotsPerceptuallyOptions
): Promise<PixelPerceptualAuditResult> {
  const refAbs = resolve(options.referenceImagePath);
  const actAbs = resolve(options.actualScreenshotPath);

  const actCropLeftPt = options.actualCropPt?.left ?? 0;
  const actCropTopPt = options.actualCropPt?.top ?? 0;
  const actCropRightPt = options.actualCropPt?.right ?? 0;
  const actCropBottomPt = options.actualCropPt?.bottom ?? 0;
  if (
    options.actualCropPt &&
    (!Number.isFinite(actCropLeftPt) ||
      !Number.isFinite(actCropTopPt) ||
      !Number.isFinite(actCropRightPt) ||
      !Number.isFinite(actCropBottomPt) ||
      actCropLeftPt < 0 ||
      actCropTopPt < 0 ||
      actCropRightPt < 0 ||
      actCropBottomPt < 0)
  ) {
    throw new Error('Invalid actualCropPt: crop insets must be finite non-negative numbers.');
  }

  const croppedViewportW =
    options.viewportPt && options.viewportPt.width > 0
      ? options.viewportPt.width - actCropLeftPt - actCropRightPt
      : 0;
  if (options.viewportPt && options.viewportPt.width > 0 && croppedViewportW <= 0) {
    throw new Error(
      `Invalid actualCropPt: horizontal crop (${actCropLeftPt}+${actCropRightPt}pt) leaves non-positive width on ${options.viewportPt.width}pt viewport.`
    );
  }

  const refMeta = await sharp(refAbs).metadata();
  const rawRefW = Math.max(1, refMeta.width ?? 1);
  const rawRefH = Math.max(1, refMeta.height ?? 1);
  const refLogicalW =
    croppedViewportW > 0
      ? croppedViewportW +
        (options.referenceCropPt?.left ?? 0) +
        (options.referenceCropPt?.right ?? 0)
      : 0;
  const refPxPerPt =
    refLogicalW > 0 ? rawRefW / refLogicalW : options.dpr ?? 1;
  const refExtract = computeCropExtractRegion(
    rawRefW,
    rawRefH,
    options.referenceCropPt,
    refPxPerPt,
    'referenceCropPt'
  );
  const refPipeline = refExtract ? sharp(refAbs).extract(refExtract) : sharp(refAbs);
  const refRaw = await refPipeline
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = refRaw.info.width;
  const height = refRaw.info.height;
  const pixelCount = width * height;
  const refBuf = refRaw.data;
  const actualMeta = await sharp(actAbs).metadata();
  const actPxPerPt =
    options.viewportPt && options.viewportPt.width > 0 && actualMeta.width
      ? actualMeta.width / options.viewportPt.width
      : options.dpr ?? 1;
  const normalizedActual = await loadNormalizedActualRgba(
    actAbs,
    width,
    height,
    options.actualCropPt,
    actPxPerPt
  );
  const actBuf = normalizedActual.data;

  // Build text mask bitmap scaled to the reference image's effective px-per-pt scale
  // (works identically for 1x, 2x, and 3x Figma reference exports against any Playwright DPR).
  const textMask = new Uint8Array(pixelCount);
  const validatedMaskBoxes = (options.textMaskBoxesPt ?? []).map((b) =>
    BoundingBoxPtSchema.parse(b)
  );
  const hasTextMask = validatedMaskBoxes.length > 0;
  const maskScale =
    croppedViewportW > 0
      ? width / croppedViewportW
      : (options.dpr ?? 1) * normalizedActual.scaleFromActualToRef;

  if (hasTextMask) {
    for (const box of validatedMaskBoxes) {
      const x0 = Math.max(0, Math.floor((box.x - actCropLeftPt) * maskScale));
      const y0 = Math.max(0, Math.floor((box.y - actCropTopPt) * maskScale));
      const x1 = Math.min(
        width,
        Math.ceil((box.x - actCropLeftPt + box.width) * maskScale)
      );
      const y1 = Math.min(
        height,
        Math.ceil((box.y - actCropTopPt + box.height) * maskScale)
      );
      for (let y = y0; y < y1; y += 1) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x += 1) {
          textMask[rowOff + x] = 1;
        }
      }
    }
  }

  // Single-pass alpha compositing onto white, Rec.709 luminance, and 8x8x8 RGB histograms
  const refRgb = new Float32Array(pixelCount * 3);
  const actRgb = new Float32Array(pixelCount * 3);
  const refLuma = new Float32Array(pixelCount);
  const actLuma = new Float32Array(pixelCount);
  const refHist = new Float64Array(512);
  const actHist = new Float64Array(512);

  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4;
    const rgbOff = i * 3;
    const rr = compositeChannelOnWhite(refBuf[off]!, refBuf[off + 3]!);
    const rg = compositeChannelOnWhite(refBuf[off + 1]!, refBuf[off + 3]!);
    const rb = compositeChannelOnWhite(refBuf[off + 2]!, refBuf[off + 3]!);

    const ar = compositeChannelOnWhite(actBuf[off]!, actBuf[off + 3]!);
    const ag = compositeChannelOnWhite(actBuf[off + 1]!, actBuf[off + 3]!);
    const ab = compositeChannelOnWhite(actBuf[off + 2]!, actBuf[off + 3]!);

    refRgb[rgbOff] = rr;
    refRgb[rgbOff + 1] = rg;
    refRgb[rgbOff + 2] = rb;
    actRgb[rgbOff] = ar;
    actRgb[rgbOff + 1] = ag;
    actRgb[rgbOff + 2] = ab;

    refLuma[i] = 0.2126 * rr + 0.7152 * rg + 0.0722 * rb;
    actLuma[i] = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab;

    const rBin = (Math.min(255, Math.round(rr)) >> 5) & 7;
    const gBin = (Math.min(255, Math.round(rg)) >> 5) & 7;
    const bBin = (Math.min(255, Math.round(rb)) >> 5) & 7;
    refHist[(rBin << 6) | (gBin << 3) | bBin]! += 1;

    const arBin = (Math.min(255, Math.round(ar)) >> 5) & 7;
    const agBin = (Math.min(255, Math.round(ag)) >> 5) & 7;
    const abBin = (Math.min(255, Math.round(ab)) >> 5) & 7;
    actHist[(arBin << 6) | (agBin << 3) | abBin]! += 1;
  }

  // 1. Coarse 8x8x8 RGB Histogram Cosine Similarity
  let dot = 0;
  let normRef = 0;
  let normAct = 0;
  for (let b = 0; b < 512; b += 1) {
    const rv = refHist[b]!;
    const av = actHist[b]!;
    dot += rv * av;
    normRef += rv * rv;
    normAct += av * av;
  }
  const colorSimilarity =
    normRef > 0 && normAct > 0
      ? round4(dot / (Math.sqrt(normRef) * Math.sqrt(normAct)))
      : 1;

  // 2. Anti-aliasing tolerant Raw Pixel Diff Ratio + Heatmap Buffer
  const heatmapBuf = options.diffHeatmapOutputPath
    ? Buffer.alloc(pixelCount * 4)
    : null;
  let rawDiffCount = 0;
  let unmaskedTotalCount = 0;
  let unmaskedDiffCount = 0;

  for (let y = 0; y < height; y += 1) {
    const rowOff = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = rowOff + x;
      const off = i * 4;
      const rgbOff = i * 3;

      const dr = Math.abs(refRgb[rgbOff]! - actRgb[rgbOff]!);
      const dg = Math.abs(refRgb[rgbOff + 1]! - actRgb[rgbOff + 1]!);
      const db = Math.abs(refRgb[rgbOff + 2]! - actRgb[rgbOff + 2]!);
      const da = Math.abs(refBuf[off + 3]! - actBuf[off + 3]!);
      const rgbDist = Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);

      let isDiff = false;
      if (rgbDist > 14 || da > 14) {
        const isSoftAaEdge =
          rgbDist <= 30 &&
          da <= 14 &&
          (hasOppositeGradientNeighbor(refLuma, width, height, x, y) ||
            hasOppositeGradientNeighbor(actLuma, width, height, x, y));
        if (!isSoftAaEdge) {
          isDiff = true;
        }
      }

      const isMaskedPixel = textMask[i] === 1;
      if (!isMaskedPixel) {
        unmaskedTotalCount += 1;
      }

      if (isDiff) {
        rawDiffCount += 1;
        if (!isMaskedPixel) {
          unmaskedDiffCount += 1;
        }
      }

      if (heatmapBuf) {
        if (!isDiff) {
          // Desaturated light-washed ghost of the actual render so diff hotspots pop
          const ghost = Math.round(240 - (255 - actLuma[i]!) * 0.28);
          heatmapBuf[off] = ghost;
          heatmapBuf[off + 1] = ghost;
          heatmapBuf[off + 2] = Math.min(255, ghost + 6);
          heatmapBuf[off + 3] = 255;
        } else if (isMaskedPixel && options.mode === 'design-reference-masked') {
          // Subtle cyan highlight marks ignored text anti-aliasing / font-fallback regions
          heatmapBuf[off] = 96;
          heatmapBuf[off + 1] = 185;
          heatmapBuf[off + 2] = 245;
          heatmapBuf[off + 3] = 255;
        } else {
          // Vivid red/magenta hotspot scaled by perceptual color delta
          const t = Math.min(1, rgbDist / 110);
          heatmapBuf[off] = 244;
          heatmapBuf[off + 1] = Math.round(68 * (1 - t * 0.85));
          heatmapBuf[off + 2] = Math.round(94 + 66 * t);
          heatmapBuf[off + 3] = 255;
        }
      }
    }
  }

  let diffHeatmapPath: string | undefined;
  if (heatmapBuf && options.diffHeatmapOutputPath) {
    const outAbs = resolve(options.diffHeatmapOutputPath);
    mkdirSync(dirname(outAbs), { recursive: true });
    await sharp(heatmapBuf, {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toFile(outAbs);
    diffHeatmapPath = outAbs;
  }

  // 3. 8x8 Block-wise Wang-Bovik SSIM & Text-Masked Structural SSIM (fixed typed-array buffers)
  let ssimSum = 0;
  let ssimBlocks = 0;
  let maskedSsimSum = 0;
  let maskedSsimBlocks = 0;

  const allIndices = new Int32Array(SSIM_BLOCK_SIZE * SSIM_BLOCK_SIZE);
  const unmaskedIndices = new Int32Array(SSIM_BLOCK_SIZE * SSIM_BLOCK_SIZE);

  for (let by = 0; by < height; by += SSIM_BLOCK_SIZE) {
    const byEnd = Math.min(height, by + SSIM_BLOCK_SIZE);
    for (let bx = 0; bx < width; bx += SSIM_BLOCK_SIZE) {
      const bxEnd = Math.min(width, bx + SSIM_BLOCK_SIZE);
      let allCount = 0;
      let unmaskedCount = 0;

      for (let y = by; y < byEnd; y += 1) {
        const rowOff = y * width;
        for (let x = bx; x < bxEnd; x += 1) {
          const idx = rowOff + x;
          allIndices[allCount++] = idx;
          if (textMask[idx] === 0) {
            unmaskedIndices[unmaskedCount++] = idx;
          }
        }
      }

      if (allCount > 0) {
        ssimSum += computeBlockSsim(refLuma, actLuma, allIndices, allCount);
        ssimBlocks += 1;
      }

      if (hasTextMask && unmaskedCount > 0) {
        maskedSsimSum += computeBlockSsim(
          refLuma,
          actLuma,
          unmaskedIndices,
          unmaskedCount
        );
        maskedSsimBlocks += 1;
      }
    }
  }

  const ssimScore = round4(ssimBlocks > 0 ? ssimSum / ssimBlocks : 1);
  const maskedSsimScore = hasTextMask
    ? round4(maskedSsimBlocks > 0 ? maskedSsimSum / maskedSsimBlocks : ssimScore)
    : undefined;
  const pixelDiffRatio = round4(pixelCount > 0 ? rawDiffCount / pixelCount : 0);
  const unmaskedDiffRatio =
    hasTextMask && unmaskedTotalCount > 0
      ? round4(unmaskedDiffCount / unmaskedTotalCount)
      : pixelDiffRatio;

  // 3b. Shift-tolerant localized media-region SSIM + color-matte delta
  //     (catches swapped images AND opaque white-box logo stickers diluted by whole-page SSIM)
  const minMediaRegionSsim =
    options.minMediaRegionSsim ??
    (options.mode === 'baseline-regression' ? 0.78 : 0.65);
  const maxMediaRegionColorDelta =
    options.maxMediaRegionColorDelta ??
    (options.mode === 'baseline-regression' ? 16 : 24);
  const mediaViolations: InvariantViolation[] = [];
  let worstRegionSsimScore: number | undefined;
  const maxShiftPx = Math.max(2, Math.min(8, Math.round(4 * maskScale)));

  if (options.mediaRegionBoxesPt && options.mediaRegionBoxesPt.length > 0) {
    for (const region of options.mediaRegionBoxesPt) {
      const box = BoundingBoxPtSchema.parse(region.boxPt);
      const x0 = Math.max(0, Math.floor((box.x - actCropLeftPt) * maskScale));
      const y0 = Math.max(0, Math.floor((box.y - actCropTopPt) * maskScale));
      const x1 = Math.min(
        width,
        Math.ceil((box.x - actCropLeftPt + box.width) * maskScale)
      );
      const y1 = Math.min(
        height,
        Math.ceil((box.y - actCropTopPt + box.height) * maskScale)
      );
      if (x1 - x0 < 8 || y1 - y0 < 8) continue;

      const metrics = computeShiftTolerantRegionMetrics(
        refLuma,
        actLuma,
        refRgb,
        actRgb,
        width,
        height,
        x0,
        y0,
        x1,
        y1,
        maxShiftPx
      );
      if (metrics === null) continue;
      const { ssim: regionSsim, meanRgbDelta } = metrics;
      if (
        worstRegionSsimScore === undefined ||
        regionSsim < worstRegionSsimScore
      ) {
        worstRegionSsimScore = regionSsim;
      }

      const ssimFailed = regionSsim < minMediaRegionSsim;
      const colorFailed = meanRgbDelta > maxMediaRegionColorDelta;
      if (ssimFailed || colorFailed) {
        const isSevereRegionDrift =
          regionSsim < minMediaRegionSsim - 0.12 ||
          meanRgbDelta > maxMediaRegionColorDelta + 8;
        const labelSuffix = region.label ? ` ("${region.label}")` : '';
        const fixHint =
          colorFailed && !ssimFailed
            ? `Verify image asset on ${region.selector}${labelSuffix} has transparent background (no opaque white/solid sticker box needing alpha matting) and matches the design reference color palette.`
            : `Verify image asset on ${region.selector}${labelSuffix} matches the design reference (not swapped, misaligned, or rendered with an opaque non-transparent sticker background needing alpha matting).`;
        mediaViolations.push(
          InvariantViolationSchema.parse({
            ruleId: 'PIXEL_PERCEPTUAL_DRIFT',
            severity: isSevereRegionDrift ? 'blocker' : 'warning',
            scenario: options.scenario ?? 'BASELINE',
            intentNodeId: region.intentNodeId,
            sourceLoc: region.sourceLoc,
            selector: region.selector,
            measuredValue: `mediaRegionSSIM=${regionSsim.toFixed(4)}, meanRgbDelta=${meanRgbDelta.toFixed(1)} on ${region.selector}${labelSuffix} (${Math.round(box.width)}x${Math.round(box.height)}pt)`,
            expectedConstraint: `localized media region SSIM >= ${minMediaRegionSsim.toFixed(2)} and meanRgbDelta <= ${maxMediaRegionColorDelta}`,
            suggestedFixHint: fixHint,
          })
        );
      }
    }
  }

  // 4. Threshold evaluation & PIXEL_PERCEPTUAL_DRIFT violation emission
  const minSsim =
    options.minSsim ?? (options.mode === 'baseline-regression' ? 0.96 : 0.88);
  const maxPixelDiffRatio =
    options.maxPixelDiffRatio ??
    (options.mode === 'baseline-regression' ? 0.03 : 0.12);
  const minColorSimilarity =
    options.mode === 'baseline-regression' ? 0.95 : 0.85;

  const effectiveSsim =
    options.mode === 'design-reference-masked' && maskedSsimScore !== undefined
      ? maskedSsimScore
      : ssimScore;
  const effectiveDiffRatio =
    options.mode === 'design-reference-masked' && hasTextMask
      ? unmaskedDiffRatio
      : pixelDiffRatio;

  const globalPassed =
    effectiveSsim >= minSsim &&
    effectiveDiffRatio <= maxPixelDiffRatio &&
    colorSimilarity >= minColorSimilarity;
  const passed = globalPassed && mediaViolations.length === 0;

  const violations: InvariantViolation[] = [...mediaViolations];
  if (!globalPassed) {
    const severeSsimMargin = options.mode === 'baseline-regression' ? 0.04 : 0.08;
    const isSevere =
      effectiveSsim < minSsim - severeSsimMargin ||
      effectiveDiffRatio > maxPixelDiffRatio * 2 ||
      colorSimilarity < minColorSimilarity - 0.15;

    const ssimLabel =
      options.mode === 'design-reference-masked' && maskedSsimScore !== undefined
        ? `maskedSSIM=${maskedSsimScore.toFixed(4)} (rawSSIM=${ssimScore.toFixed(4)})`
        : `SSIM=${ssimScore.toFixed(4)}`;

    violations.push(
      InvariantViolationSchema.parse({
        ruleId: 'PIXEL_PERCEPTUAL_DRIFT',
        severity: isSevere ? 'blocker' : 'warning',
        scenario: options.scenario ?? 'BASELINE',
        measuredValue: `${ssimLabel}, pixelDiff=${(effectiveDiffRatio * 100).toFixed(2)}% (raw=${(pixelDiffRatio * 100).toFixed(2)}%), colorSim=${colorSimilarity.toFixed(4)}`,
        expectedConstraint: `SSIM >= ${minSsim.toFixed(2)}, pixelDiff <= ${(maxPixelDiffRatio * 100).toFixed(1)}%, colorSim >= ${minColorSimilarity.toFixed(2)}`,
        suggestedFixHint: diffHeatmapPath
          ? `Inspect red/magenta hotspots in diff heatmap (${diffHeatmapPath}) and align shifted layout blocks, palette tokens, or missing components against the design reference.`
          : 'Align shifted layout blocks, palette tokens, or missing components against the design reference.',
      })
    );
  }

  const summary = PixelPerceptualSummarySchema.parse({
    mode: options.mode,
    referenceImagePath: refAbs,
    actualScreenshotPath: actAbs,
    ...(diffHeatmapPath ? { diffHeatmapPath } : {}),
    ssimScore,
    ...(maskedSsimScore !== undefined ? { maskedSsimScore } : {}),
    ...(worstRegionSsimScore !== undefined ? { worstRegionSsimScore } : {}),
    pixelDiffRatio,
    colorSimilarity,
    passed,
  });

  return { summary, violations };
}
