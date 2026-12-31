import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import {
  RawVisualDocumentSchema,
  type AssetItem,
  type BoundingBoxPt,
  type RawVisualDocument,
  type RawVisualNode,
} from '@sturdyui/protocol';
import { AssetRegistry } from '../asset-registry';
import {
  matchBuiltinLucideIcon,
  renderBuiltinLucideSvg,
} from '../builtin-icon-pack';

const execFileAsync = promisify(execFile);

export interface DetectedRegion {
  id: string;
  boxPt: BoundingBoxPt;
  dominantHex: string;
  pixelCount: number;
  fillRatio: number;
  estimatedKind: 'container' | 'icon' | 'text' | 'image';
}

export interface EdgeProjectionResult {
  width: number;
  height: number;
  backgroundHex: string;
  horizontalEdges: number[];
  verticalEdges: number[];
  regions: DetectedRegion[];
}

export interface IngestScreenshotOptions {
  imagePath: string;
  iconRegistryDbPath?: string;
  assetOutputDir: string;
  maxHammingDistance?: number;
  /** Enable automatic fallback to the bundled ISC-licensed Lucide 64-bit dHash icon pack (default true) */
  useBuiltinIconPack?: boolean;
  /** Max Hamming distance for built-in Lucide icon pack matching (default 7, stricter to prevent false positives) */
  builtinIconMaxHammingDistance?: number;
  /** Optional externally proposed candidate boxes (e.g. from VLM Stage 2) to snap to real edges */
  candidateBoxes?: Array<{
    id: string;
    name: string;
    kind: RawVisualNode['kind'];
    boxPt: BoundingBoxPt;
    textContent?: string;
  }>;
  generateGridOverlay?: boolean;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function rgbToHex(c: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(c.r).toString(16).padStart(2, '0')}${clamp(c.g).toString(16).padStart(2, '0')}${clamp(c.b).toString(16).padStart(2, '0')}`.toUpperCase();
}

function colorDist(a: RGB, b: RGB): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function samplePixel(data: Buffer, width: number, x: number, y: number): RGB {
  const idx = (y * width + x) * 4;
  return {
    r: data[idx] ?? 255,
    g: data[idx + 1] ?? 255,
    b: data[idx + 2] ?? 255,
  };
}

function estimateBorderBackground(data: Buffer, width: number, height: number): RGB {
  const samples: RGB[] = [];
  const stepX = Math.max(1, Math.floor(width / 20));
  const stepY = Math.max(1, Math.floor(height / 20));

  for (let x = 0; x < width; x += stepX) {
    samples.push(samplePixel(data, width, x, 0));
    samples.push(samplePixel(data, width, x, height - 1));
  }
  for (let y = 0; y < height; y += stepY) {
    samples.push(samplePixel(data, width, 0, y));
    samples.push(samplePixel(data, width, width - 1, y));
  }

  // Mode by coarse quantized bucket (step 8)
  const buckets = new Map<string, { sum: RGB; count: number }>();
  for (const s of samples) {
    const key = `${Math.round(s.r / 8)},${Math.round(s.g / 8)},${Math.round(s.b / 8)}`;
    const cur = buckets.get(key);
    if (cur) {
      cur.sum.r += s.r;
      cur.sum.g += s.g;
      cur.sum.b += s.b;
      cur.count += 1;
    } else {
      buckets.set(key, { sum: { ...s }, count: 1 });
    }
  }

  let best = { sum: { r: 255, g: 255, b: 255 }, count: 1 };
  for (const bucket of buckets.values()) {
    if (bucket.count > best.count) best = bucket;
  }

  return {
    r: Math.round(best.sum.r / best.count),
    g: Math.round(best.sum.g / best.count),
    b: Math.round(best.sum.b / best.count),
  };
}

function extractConnectedComponentsInRect(
  data: Buffer,
  imgWidth: number,
  rect: { x: number; y: number; width: number; height: number },
  bg: RGB,
  colorThreshold: number,
  minSizePx: number
): DetectedRegion[] {
  const rw = rect.width;
  const rh = rect.height;
  if (rw <= 2 || rh <= 2) return [];

  const mask = new Uint8Array(rw * rh);
  for (let ly = 0; ly < rh; ly += 1) {
    const gy = rect.y + ly;
    for (let lx = 0; lx < rw; lx += 1) {
      const gx = rect.x + lx;
      const px = samplePixel(data, imgWidth, gx, gy);
      if (colorDist(px, bg) > colorThreshold) {
        mask[ly * rw + lx] = 1;
      }
    }
  }

  const visited = new Uint8Array(rw * rh);
  const queue = new Int32Array(rw * rh);
  const regions: DetectedRegion[] = [];
  let seq = 0;

  for (let ly = 0; ly < rh; ly += 1) {
    for (let lx = 0; lx < rw; lx += 1) {
      const start = ly * rw + lx;
      if (!mask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = lx;
      let maxX = lx;
      let minY = ly;
      let maxY = ly;
      let pixelCount = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      while (head < tail) {
        const cur = queue[head++]!;
        const cx = cur % rw;
        const cy = (cur - cx) / rw;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        pixelCount += 1;

        const px = samplePixel(data, imgWidth, rect.x + cx, rect.y + cy);
        sumR += px.r;
        sumG += px.g;
        sumB += px.b;

        // 4-connected neighbors (plus 2px bridge to join anti-aliased strokes of an icon)
        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
          [cx - 2, cy],
          [cx + 2, cy],
          [cx, cy - 2],
          [cx, cy + 2],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx! < 0 || nx! >= rw || ny! < 0 || ny! >= rh) continue;
          const nIdx = ny! * rw + nx!;
          if (mask[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < minSizePx && bh < minSizePx) continue;
      if (bw < 6 || bh < 6) continue;

      const area = bw * bh;
      const fillRatio = pixelCount / Math.max(1, area);
      const aspectRatio = bw / Math.max(1, bh);

      let estimatedKind: DetectedRegion['estimatedKind'] = 'container';
      if (
        bw >= 12 &&
        bw <= 64 &&
        bh >= 12 &&
        bh <= 64 &&
        aspectRatio >= 0.65 &&
        aspectRatio <= 1.55 &&
        fillRatio < 0.85
      ) {
        estimatedKind = 'icon';
      } else if (bw > bh * 2.2 && bh <= 40 && fillRatio < 0.6) {
        estimatedKind = 'text';
      } else if (bw >= 48 && bh >= 48 && fillRatio < 0.95) {
        estimatedKind = 'image';
      }

      seq += 1;
      regions.push({
        id: `cc-${seq}`,
        boxPt: {
          x: rect.x + minX,
          y: rect.y + minY,
          width: bw,
          height: bh,
        },
        dominantHex: rgbToHex({
          r: sumR / pixelCount,
          g: sumG / pixelCount,
          b: sumB / pixelCount,
        }),
        pixelCount,
        fillRatio,
        estimatedKind,
      });
    }
  }

  return regions;
}

/**
 * Stage 1: Deterministic pixel edge projection + connected-component region detector.
 */
export async function detectScreenshotEdgesAndRegions(
  imagePath: string
): Promise<EdgeProjectionResult> {
  const { data, info } = await sharp(resolve(imagePath))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const bg = estimateBorderBackground(data, width, height);

  // Horizontal & vertical color-transition edges
  const horizontalEdges: number[] = [0, height];
  const verticalEdges: number[] = [0, width];

  for (let y = 1; y < height; y += 1) {
    let diffCols = 0;
    for (let x = 0; x < width; x += 2) {
      const topPx = samplePixel(data, width, x, y - 1);
      const curPx = samplePixel(data, width, x, y);
      if (colorDist(topPx, curPx) > 18) diffCols += 1;
    }
    if (diffCols >= Math.max(4, Math.floor((width / 2) * 0.12))) {
      horizontalEdges.push(y);
    }
  }

  for (let x = 1; x < width; x += 1) {
    let diffRows = 0;
    for (let y = 0; y < height; y += 2) {
      const leftPx = samplePixel(data, width, x - 1, y);
      const curPx = samplePixel(data, width, x, y);
      if (colorDist(leftPx, curPx) > 18) diffRows += 1;
    }
    if (diffRows >= Math.max(4, Math.floor((height / 2) * 0.08))) {
      verticalEdges.push(x);
    }
  }

  // Primary regions against global page background
  const primaryRegions = extractConnectedComponentsInRect(
    data,
    width,
    { x: 0, y: 0, width, height },
    bg,
    18,
    12
  );

  // Secondary pass inside large container cards (e.g. white card on gray background)
  // to uncover icons, buttons, and text blocks nested inside cards
  const nestedRegions: DetectedRegion[] = [];
  for (const reg of primaryRegions) {
    const b = reg.boxPt;
    if (b.width >= 80 && b.height >= 40 && reg.fillRatio >= 0.7) {
      // Sample card interior corner background
      const insetX = Math.min(b.x + 4, width - 1);
      const insetY = Math.min(b.y + 4, height - 1);
      const cardBg = samplePixel(data, width, insetX, insetY);
      const children = extractConnectedComponentsInRect(
        data,
        width,
        {
          x: b.x + 2,
          y: b.y + 2,
          width: Math.max(0, b.width - 4),
          height: Math.max(0, b.height - 4),
        },
        cardBg,
        24,
        10
      );
      for (const child of children) {
        // Ignore sub-regions spanning almost the entire card
        if (
          child.boxPt.width >= b.width * 0.92 &&
          child.boxPt.height >= b.height * 0.92
        ) {
          continue;
        }
        nestedRegions.push({
          ...child,
          id: `${reg.id}-sub-${nestedRegions.length + 1}`,
        });
      }
    }
  }

  // Also add detected bounding box sides to edge sets for accurate snapping
  const allRegions = [...primaryRegions, ...nestedRegions];
  for (const r of allRegions) {
    horizontalEdges.push(r.boxPt.y, r.boxPt.y + r.boxPt.height);
    verticalEdges.push(r.boxPt.x, r.boxPt.x + r.boxPt.width);
  }

  return {
    width,
    height,
    backgroundHex: rgbToHex(bg),
    horizontalEdges: [...new Set(horizontalEdges)].sort((a, b) => a - b),
    verticalEdges: [...new Set(verticalEdges)].sort((a, b) => a - b),
    regions: allRegions,
  };
}

/**
 * Snaps all 4 box boundaries to nearest detected physical edge within `radiusPx` (default 8px).
 */
export function snapBoxToPhysicalEdges(
  box: BoundingBoxPt,
  horizontalEdges: readonly number[],
  verticalEdges: readonly number[],
  radiusPx = 8
): BoundingBoxPt {
  const snapCoord = (coord: number, edges: readonly number[]): number => {
    let best = coord;
    let bestDist = radiusPx + 1;
    for (const edge of edges) {
      const dist = Math.abs(edge - coord);
      if (dist <= radiusPx && dist < bestDist) {
        bestDist = dist;
        best = edge;
      }
    }
    return best;
  };

  const left = snapCoord(box.x, verticalEdges);
  const top = snapCoord(box.y, horizontalEdges);
  const right = snapCoord(box.x + box.width, verticalEdges);
  const bottom = snapCoord(box.y + box.height, horizontalEdges);

  return {
    x: left,
    y: top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

/**
 * Stage 2 helper: renders a semi-transparent 50px coordinate ruler grid overlay
 * on top of the screenshot for grounded VLM inspection.
 */
export async function generateCoordinateGridOverlay(
  imagePath: string,
  outputPath: string,
  stepPx = 50
): Promise<string> {
  const absIn = resolve(imagePath);
  const absOut = resolve(outputPath);
  mkdirSync(resolve(absOut, '..'), { recursive: true });

  const meta = await sharp(absIn).metadata();
  const width = Math.max(1, meta.width ?? 375);
  const height = Math.max(1, meta.height ?? 812);

  const lines: string[] = [];
  for (let x = stepPx; x < width; x += stepPx) {
    lines.push(
      `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="rgba(22,119,255,0.35)" stroke-width="1"/>`
    );
    lines.push(
      `<text x="${x + 2}" y="12" font-size="10" font-family="monospace" fill="rgba(22,119,255,0.85)">${x}</text>`
    );
  }
  for (let y = stepPx; y < height; y += stepPx) {
    lines.push(
      `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="rgba(22,119,255,0.35)" stroke-width="1"/>`
    );
    lines.push(
      `<text x="2" y="${y - 2}" font-size="10" font-family="monospace" fill="rgba(22,119,255,0.85)">${y}</text>`
    );
  }

  const overlaySvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${lines.join('')}</svg>`
  );

  await sharp(absIn)
    .composite([{ input: overlaySvg, top: 0, left: 0 }])
    .png()
    .toFile(absOut);

  return absOut;
}

export interface ExtractTransparentIconOptions {
  /** Euclidean RGB distance from 4-corner background treated as 100% transparent (default: 32, or 14 when decontaminate=true) */
  tolerance?: number;
  /**
   * Un-premultiply anti-aliased fringe pixels against the 4-corner uniform background color
   * so dark/red brand logos and wordmarks composite onto colored/sky backgrounds with zero
   * white or gray halo. Automatically falls back to standard alpha-ramp matting when the 4
   * corners do not share a uniform solid background.
   */
  decontaminate?: boolean;
}

/**
 * Four-corner background sampling Alpha matting for cropped icon/logo PNGs.
 * Removes uniform card/page background around an icon deterministically, with optional
 * linear color decontamination (`decontaminate: true`) to eliminate light/gray fringe halos.
 */
export async function extractTransparentIconPng(
  cropBuffer: Buffer,
  toleranceOrOptions: number | ExtractTransparentIconOptions = 32
): Promise<{ pngBuffer: Buffer; distinctForegroundColors: number; width: number; height: number }> {
  const opts: ExtractTransparentIconOptions =
    typeof toleranceOrOptions === 'number'
      ? { tolerance: toleranceOrOptions, decontaminate: false }
      : toleranceOrOptions;
  const decontaminate = opts.decontaminate === true;
  const tolerance = opts.tolerance ?? (decontaminate ? 14 : 32);

  const { data, info } = await sharp(cropBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const sampleRgba = (x: number, y: number): RGB & { a: number } => {
    const off = (y * w + x) * 4;
    return {
      r: data[off]!,
      g: data[off + 1]!,
      b: data[off + 2]!,
      a: data[off + 3]!,
    };
  };
  const corners = [
    sampleRgba(0, 0),
    sampleRgba(w - 1, 0),
    sampleRgba(0, h - 1),
    sampleRgba(w - 1, h - 1),
  ];
  const opaqueCorners = corners.filter((c) => c.a >= 240);
  const maxCornerAlpha = Math.max(...corners.map((c) => c.a));

  const out = Buffer.from(data);
  const fgBuckets = new Set<string>();

  // If the input PNG already has transparent corners (e.g., Figma-exported transparent asset
  // or repeated idempotent call), preserve RGBA pixels intact instead of sampling transparent
  // (0,0,0,0) corners as a fake black background.
  if (maxCornerAlpha <= 12 || opaqueCorners.length < 3) {
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      if (out[idx + 3]! > 0) {
        fgBuckets.add(
          `${Math.round(out[idx]! / 32)},${Math.round(out[idx + 1]! / 32)},${Math.round(out[idx + 2]! / 32)}`
        );
      }
    }
    const pngBuffer = await sharp(out, {
      raw: { width: w, height: h, channels: 4 },
    })
      .png()
      .toBuffer();
    return {
      pngBuffer,
      distinctForegroundColors: fgBuckets.size,
      width: w,
      height: h,
    };
  }

  const bg: RGB = {
    r: Math.round(opaqueCorners.reduce((s, c) => s + c.r, 0) / opaqueCorners.length),
    g: Math.round(opaqueCorners.reduce((s, c) => s + c.g, 0) / opaqueCorners.length),
    b: Math.round(opaqueCorners.reduce((s, c) => s + c.b, 0) / opaqueCorners.length),
  };

  const maxCornerDist = Math.max(...opaqueCorners.map((c) => colorDist(c, bg)));
  const useDecontaminate =
    decontaminate && opaqueCorners.length === 4 && maxCornerDist <= 18;

  if (useDecontaminate) {
    const bgArr = [bg.r, bg.g, bg.b] as const;
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      const origA = out[idx + 3]! / 255;
      if (origA <= 0) continue;
      const r = out[idx]!;
      const g = out[idx + 1]!;
      const b = out[idx + 2]!;
      const dist = colorDist({ r, g, b }, bg);

      if (dist <= tolerance) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        continue;
      }

      // Minimum alpha required by each RGB channel assuming foreground channel in [0, 255]
      const vals = [r, g, b] as const;
      let minAlpha = 0;
      for (let c = 0; c < 3; c += 1) {
        const vc = vals[c]!;
        const bc = bgArr[c]!;
        let a = 0;
        if (vc < bc && bc > 0) a = (bc - vc) / bc;
        else if (vc > bc && bc < 255) a = (vc - bc) / (255 - bc);
        if (a > minAlpha) minAlpha = a;
      }

      // Smooth attenuation right above tolerance floor suppresses compression speckles
      if (tolerance > 0 && dist < tolerance * 2) {
        minAlpha *= (dist - tolerance) / tolerance;
      }

      const alpha = Math.max(0, Math.min(1, minAlpha));
      const finalAlpha = Math.round(alpha * origA * 255);
      if (alpha <= 0.004 || finalAlpha <= 0) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        continue;
      }

      const fr = Math.max(0, Math.min(255, Math.round((r - (1 - alpha) * bg.r) / alpha)));
      const fg = Math.max(0, Math.min(255, Math.round((g - (1 - alpha) * bg.g) / alpha)));
      const fb = Math.max(0, Math.min(255, Math.round((b - (1 - alpha) * bg.b) / alpha)));
      out[idx] = fr;
      out[idx + 1] = fg;
      out[idx + 2] = fb;
      out[idx + 3] = finalAlpha;
      fgBuckets.add(
        `${Math.round(fr / 32)},${Math.round(fg / 32)},${Math.round(fb / 32)}`
      );
    }
  } else {
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      if (out[idx + 3]! === 0) continue;
      const px: RGB = { r: out[idx]!, g: out[idx + 1]!, b: out[idx + 2]! };
      const dist = colorDist(px, bg);
      if (dist <= tolerance) {
        out[idx + 3] = 0;
      } else {
        // Smooth anti-aliased edge ramp
        if (tolerance > 0 && dist < tolerance * 1.6) {
          const ratio = (dist - tolerance) / (tolerance * 0.6);
          out[idx + 3] = Math.round(Math.min(255, out[idx + 3]! * ratio));
        }
        if (out[idx + 3]! > 0) {
          fgBuckets.add(
            `${Math.round(px.r / 32)},${Math.round(px.g / 32)},${Math.round(px.b / 32)}`
          );
        }
      }
    }
  }

  const pngBuffer = await sharp(out, {
    raw: { width: w, height: h, channels: 4 },
  })
    .png()
    .toBuffer();

  return {
    pngBuffer,
    distinctForegroundColors: fgBuckets.size,
    width: w,
    height: h,
  };
}

async function isVtracerAvailable(): Promise<boolean> {
  try {
    await execFileAsync('vtracer', ['--version']);
    return true;
  } catch {
    return false;
  }
}

async function dissociateIconAsset(params: {
  imagePath: string;
  box: BoundingBoxPt;
  assetId: string;
  assetOutputDir: string;
  registry?: AssetRegistry;
  maxHammingDistance: number;
  useBuiltinIconPack?: boolean;
  builtinIconMaxHammingDistance?: number;
  imageWidth: number;
  imageHeight: number;
}): Promise<AssetItem> {
  const left = Math.max(0, Math.min(params.imageWidth - 1, Math.floor(params.box.x)));
  const top = Math.max(0, Math.min(params.imageHeight - 1, Math.floor(params.box.y)));
  const width = Math.max(
    1,
    Math.min(params.imageWidth - left, Math.ceil(params.box.width))
  );
  const height = Math.max(
    1,
    Math.min(params.imageHeight - top, Math.ceil(params.box.height))
  );

  const croppedBuffer = await sharp(resolve(params.imagePath))
    .extract({ left, top, width, height })
    .png()
    .toBuffer();

  const matted = await extractTransparentIconPng(croppedBuffer);

  // Step 1: Try matching against dHash icon registry using both raw crop and matted buffer
  if (params.registry) {
    const rawMatch = await params.registry.matchImageBuffer(croppedBuffer, {
      maxHammingDistance: params.maxHammingDistance,
    });
    const mattedMatch = await params.registry.matchImageBuffer(matted.pngBuffer, {
      maxHammingDistance: params.maxHammingDistance,
    });
    const bestMatch =
      rawMatch && mattedMatch
        ? rawMatch.hammingDistance <= mattedMatch.hammingDistance
          ? rawMatch
          : mattedMatch
        : rawMatch ?? mattedMatch;

    if (bestMatch) {
      const targetSvgPath = resolve(
        params.assetOutputDir,
        `${params.assetId}-${basename(bestMatch.icon.svgPath)}`
      );
      copyFileSync(bestMatch.icon.svgPath, targetSvgPath);
      return {
        id: params.assetId,
        kind: 'matched-library-svg',
        localPath: targetSvgPath,
        intrinsicWidth: width,
        intrinsicHeight: height,
        matchedIconName: bestMatch.icon.name,
        confidence: bestMatch.confidence,
      };
    }
  }

  // Step 1b: Fall back to bundled ISC-licensed Lucide 64-bit dHash icon pack (zero-config, Node 20+ compatible)
  if (params.useBuiltinIconPack !== false) {
    const builtinMaxDist = params.builtinIconMaxHammingDistance ?? 7;
    const rawBuiltin = await matchBuiltinLucideIcon(croppedBuffer, {
      maxHammingDistance: builtinMaxDist,
    });
    const mattedBuiltin = await matchBuiltinLucideIcon(matted.pngBuffer, {
      maxHammingDistance: builtinMaxDist,
    });
    const bestBuiltin =
      rawBuiltin && mattedBuiltin
        ? rawBuiltin.hammingDistance <= mattedBuiltin.hammingDistance
          ? rawBuiltin
          : mattedBuiltin
        : rawBuiltin ?? mattedBuiltin;

    if (bestBuiltin) {
      const targetSvgPath = resolve(
        params.assetOutputDir,
        `${params.assetId}-lucide-${bestBuiltin.icon.id}.svg`
      );
      writeFileSync(
        targetSvgPath,
        renderBuiltinLucideSvg(bestBuiltin.icon),
        'utf8'
      );
      return {
        id: params.assetId,
        kind: 'matched-library-svg',
        localPath: targetSvgPath,
        intrinsicWidth: width,
        intrinsicHeight: height,
        matchedIconName: bestBuiltin.icon.name,
        confidence: bestBuiltin.confidence,
      };
    }
  }

  // Step 2: Unmatched icon -> save 4-corner matted transparent PNG,
  // and optionally vectorize via local `vtracer` CLI if palette is simple.
  const pngOutPath = resolve(params.assetOutputDir, `${params.assetId}.png`);
  writeFileSync(pngOutPath, matted.pngBuffer);

  if (matted.distinctForegroundColors <= 4 && (await isVtracerAvailable())) {
    const svgOutPath = resolve(params.assetOutputDir, `${params.assetId}.svg`);
    try {
      await execFileAsync('vtracer', [
        '--input',
        pngOutPath,
        '--output',
        svgOutPath,
        '--colormode',
        'color',
      ]);
      return {
        id: params.assetId,
        kind: 'extracted-svg',
        localPath: svgOutPath,
        intrinsicWidth: width,
        intrinsicHeight: height,
        confidence: 0.85,
      };
    } catch {
      // Fall back cleanly to transparent matted PNG
    }
  }

  return {
    id: params.assetId,
    kind: 'matting-png',
    localPath: pngOutPath,
    intrinsicWidth: width,
    intrinsicHeight: height,
    confidence: 0.78,
  };
}

function boxContains(outer: BoundingBoxPt, inner: BoundingBoxPt): boolean {
  return (
    inner.x >= outer.x - 2 &&
    inner.y >= outer.y - 2 &&
    inner.x + inner.width <= outer.x + outer.width + 2 &&
    inner.y + inner.height <= outer.y + outer.height + 2 &&
    outer.width * outer.height > inner.width * inner.height
  );
}

export async function ingestScreenshot(
  options: IngestScreenshotOptions
): Promise<RawVisualDocument> {
  const absImagePath = resolve(options.imagePath);
  const assetDir = resolve(options.assetOutputDir);
  mkdirSync(assetDir, { recursive: true });

  const detection = await detectScreenshotEdgesAndRegions(absImagePath);

  if (options.generateGridOverlay !== false) {
    const gridPath = resolve(assetDir, 'stage2-ruler-50px-grid.png');
    await generateCoordinateGridOverlay(absImagePath, gridPath, 50);
  }

  const registry = options.iconRegistryDbPath
    ? new AssetRegistry(options.iconRegistryDbPath)
    : undefined;

  try {
    const maxHammingDistance = options.maxHammingDistance ?? 10;
    const assets: Record<string, AssetItem> = {};
    const flatNodes: RawVisualNode[] = [];

    const sourceItems =
      options.candidateBoxes && options.candidateBoxes.length > 0
        ? options.candidateBoxes.map((cand) => ({
            id: cand.id,
            name: cand.name,
            kind: cand.kind,
            boxPt:
              cand.kind === 'icon'
                ? cand.boxPt
                : snapBoxToPhysicalEdges(
                    cand.boxPt,
                    detection.horizontalEdges,
                    detection.verticalEdges,
                    8
                  ),
            dominantHex: undefined as string | undefined,
            textContent: cand.textContent,
          }))
        : detection.regions.map((reg, index) => ({
            id: reg.id,
            name: `${reg.estimatedKind}-${index + 1}`,
            kind: reg.estimatedKind as RawVisualNode['kind'],
            boxPt: snapBoxToPhysicalEdges(
              reg.boxPt,
              detection.horizontalEdges,
              detection.verticalEdges,
              8
            ),
            dominantHex: reg.dominantHex,
            textContent: undefined as string | undefined,
          }));

    for (const item of sourceItems) {
      let assetId: string | undefined;
      if (item.kind === 'icon') {
        assetId = `icon-${item.id}`;
        assets[assetId] = await dissociateIconAsset({
          imagePath: absImagePath,
          box: item.boxPt,
          assetId,
          assetOutputDir: assetDir,
          registry,
          maxHammingDistance,
          useBuiltinIconPack: options.useBuiltinIconPack,
          builtinIconMaxHammingDistance: options.builtinIconMaxHammingDistance,
          imageWidth: detection.width,
          imageHeight: detection.height,
        });
      }

      flatNodes.push({
        id: item.id,
        name: item.name,
        kind: item.kind,
        boxPt: item.boxPt,
        ...(item.dominantHex
          ? {
              rawStyle:
                item.kind === 'text'
                  ? { textColorHex: item.dominantHex }
                  : { fillHex: item.dominantHex },
            }
          : {}),
        ...(item.kind === 'text' && item.textContent
          ? {
              textPayload: {
                content: item.textContent,
                fontSizePt: Math.max(12, Math.round(item.boxPt.height * 0.7)),
                fontWeight: 500,
              },
            }
          : {}),
        ...(assetId ? { assetId } : {}),
        children: [],
      });
    }

    const rootNode: RawVisualNode = {
      id: 'screenshot-root',
      name: 'ScreenshotPage',
      kind: 'container',
      boxPt: { x: 0, y: 0, width: detection.width, height: detection.height },
      rawStyle: { fillHex: detection.backgroundHex },
      children: [],
    };

    const sorted = [...flatNodes].sort(
      (a, b) => b.boxPt.width * b.boxPt.height - a.boxPt.width * a.boxPt.height
    );
    const placed: RawVisualNode[] = [rootNode];
    for (const node of sorted) {
      let bestParent = rootNode;
      let bestArea = Number.POSITIVE_INFINITY;
      for (const candidate of placed) {
        if (candidate.kind !== 'container') continue;
        if (boxContains(candidate.boxPt, node.boxPt)) {
          const area = candidate.boxPt.width * candidate.boxPt.height;
          if (area < bestArea) {
            bestArea = area;
            bestParent = candidate;
          }
        }
      }
      bestParent.children.push(node);
      placed.push(node);
    }

    return RawVisualDocumentSchema.parse({
      sourceType: 'screenshot',
      rawReferenceImagePath: absImagePath,
      viewportPt: { width: detection.width, height: detection.height },
      assets,
      rootNode,
    });
  } finally {
    registry?.close();
  }
}
