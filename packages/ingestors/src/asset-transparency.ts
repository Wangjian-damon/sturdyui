import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import sharp from 'sharp';
import {
  AssetTransparencyAuditResultSchema,
  type AssetTransparencyAuditResult,
  type AssetTransparencyItem,
  type AssetTransparencyRisk,
} from '@sturdyui/protocol';

export type {
  AssetTransparencyAuditResult,
  AssetTransparencyItem,
  AssetTransparencyRisk,
};

export interface AuditAssetTransparencyOptions {
  maxFiles?: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function collectAssetFiles(rootDir: string, maxFiles: number): string[] {
  const results: string[] = [];
  const visitedDirs = new Set<string>();

  const walk = (dir: string): void => {
    let realDir: string;
    try {
      realDir = realpathSync(dir);
    } catch {
      return;
    }
    if (visitedDirs.has(realDir)) return;
    visitedDirs.add(realDir);

    const entries = readdirSync(dir).sort();
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
      const fullPath = join(dir, entry);
      let lstat;
      try {
        lstat = lstatSync(fullPath);
      } catch {
        continue;
      }
      if (lstat.isSymbolicLink()) {
        try {
          const targetStat = statSync(fullPath);
          if (targetStat.isDirectory()) {
            walk(fullPath);
            continue;
          }
        } catch {
          continue;
        }
      }
      if (lstat.isDirectory()) {
        walk(fullPath);
      } else if (/\.(png|webp|jpg|jpeg|svg)$/i.test(entry)) {
        results.push(fullPath);
        if (results.length > maxFiles) {
          throw new Error(
            `Asset transparency scan exceeded maxFiles limit (${maxFiles}) under ${rootDir}`
          );
        }
      }
    }
  };

  walk(rootDir);
  return results;
}

/**
 * Deterministic pre-flight audit of raster/vector assets under a project's asset folder.
 * Detects opaque solid-background PNG/WebP icons, logos, badges, and avatars that risk
 * rendering as visible white/tinted sticker boxes over gradient or colored UI surfaces.
 */
export async function auditAssetTransparency(
  assetsDir: string,
  options: AuditAssetTransparencyOptions = {}
): Promise<AssetTransparencyAuditResult> {
  const absRoot = resolve(assetsDir);
  if (!existsSync(absRoot)) {
    throw new Error(`Assets directory does not exist: ${absRoot}`);
  }
  const maxFiles = options.maxFiles ?? 500;
  const files = collectAssetFiles(absRoot, maxFiles);
  const items: AssetTransparencyItem[] = [];

  let rasterPngOrWebpCount = 0;
  let opaquePngOrWebpCount = 0;
  let highRiskStickerCount = 0;
  let svgCount = 0;

  for (const filePath of files) {
    const relPath = relative(absRoot, filePath).replace(/\\/g, '/');
    const ext = extname(filePath).toLowerCase();

    if (ext === '.svg') {
      svgCount += 1;
      items.push({
        relativePath: relPath,
        format: 'svg',
        width: 0,
        height: 0,
        transparentPct: 100,
        cornerHex: 'TRANSPARENT',
        cornerUniformityMaxDist: 0,
        hasCompanionSvg: true,
        risk: 'transparent-ok',
        recommendation: 'Vector SVG asset — inherently transparent.',
      });
      continue;
    }

    const { data, info } = await sharp(filePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const w = Math.max(1, info.width);
    const h = Math.max(1, info.height);
    let transparentPx = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 250) transparentPx += 1;
    }
    const transparentPct = Math.round((transparentPx * 1000) / (w * h)) / 10;

    const sampleCorner = (x: number, y: number) => {
      const off = (y * w + x) * 4;
      return { r: data[off]!, g: data[off + 1]!, b: data[off + 2]!, a: data[off + 3]! };
    };
    const corners = [
      sampleCorner(0, 0),
      sampleCorner(w - 1, 0),
      sampleCorner(0, h - 1),
      sampleCorner(w - 1, h - 1),
    ];
    const avgR = corners.reduce((s, c) => s + c.r, 0) / 4;
    const avgG = corners.reduce((s, c) => s + c.g, 0) / 4;
    const avgB = corners.reduce((s, c) => s + c.b, 0) / 4;
    const maxCornerDist = Math.round(
      Math.max(
        ...corners.map((c) => Math.hypot(c.r - avgR, c.g - avgG, c.b - avgB))
      ) * 10
    ) / 10;
    const cornerHex =
      corners.every((c) => c.a <= 12) ? 'TRANSPARENT' : rgbToHex(avgR, avgG, avgB);

    const rawExt = extname(filePath);
    const stem = basename(filePath, rawExt);
    const hasCompanionSvg = existsSync(join(dirname(filePath), `${stem}.svg`));
    const isPngOrWebp = ext === '.png' || ext === '.webp';
    const formatUpper = ext.slice(1).toUpperCase();

    let risk: AssetTransparencyRisk = 'transparent-ok';
    let recommendation = 'Alpha channel present — safe over non-matching backdrops.';

    if (isPngOrWebp) {
      rasterPngOrWebpCount += 1;
      if (transparentPct === 0) {
        opaquePngOrWebpCount += 1;
        if (maxCornerDist <= 18) {
          risk = 'high-risk-opaque-sticker';
          highRiskStickerCount += 1;
          recommendation = hasCompanionSvg
            ? `Opaque ${cornerHex} ${formatUpper} has a sibling .svg — switch reference to ${stem}.svg or run extractTransparentIconPng({ decontaminate: true }).`
            : `Opaque ${cornerHex} canvas (0% alpha) — run extractTransparentIconPng({ decontaminate: true }) or re-export transparent ${formatUpper} from Figma to avoid sticker boxes over colored backdrops.`;
        } else {
          risk = 'opaque-backdrop';
          recommendation = 'Full-bleed opaque raster image (non-uniform corners).';
        }
      }
    } else {
      risk = 'opaque-backdrop';
      recommendation = 'JPEG photographic/scenic backdrop (no alpha channel by format).';
    }

    items.push({
      relativePath: relPath,
      format: ext.slice(1),
      width: w,
      height: h,
      transparentPct,
      cornerHex,
      cornerUniformityMaxDist: maxCornerDist,
      hasCompanionSvg,
      risk,
      recommendation,
    });
  }

  return AssetTransparencyAuditResultSchema.parse({
    assetsRoot: absRoot,
    totalAssets: items.length,
    rasterPngOrWebpCount,
    opaquePngOrWebpCount,
    highRiskStickerCount,
    svgCount,
    items,
  });
}
