import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, resolve } from 'node:path';
import type { DatabaseSync as NodeDatabaseSync } from 'node:sqlite';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import {
  listBuiltinLucideIcons,
  renderBuiltinLucideSvg,
} from './builtin-icon-pack';

const nodeRequire = createRequire(import.meta.url);
let cachedDatabaseSync: (typeof import('node:sqlite'))['DatabaseSync'] | undefined;

function loadDatabaseSync(): (typeof import('node:sqlite'))['DatabaseSync'] {
  if (cachedDatabaseSync) return cachedDatabaseSync;
  try {
    const mod = nodeRequire('node:sqlite') as typeof import('node:sqlite');
    if (typeof mod.DatabaseSync !== 'function') {
      throw new Error('node:sqlite loaded without DatabaseSync export');
    }
    cachedDatabaseSync = mod.DatabaseSync;
    return cachedDatabaseSync;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Built-in node:sqlite requires Node.js >= 22.13.0 (detected v${process.versions.node}). Core Sturdy UI workflows (setup, export-contracts, check, MCP) work on Node 20+, while optional local SQLite icon indexing requires Node >= 22.13.0. (${detail})`
    );
  }
}

export interface IndexedIconRecord {
  id: string;
  name: string;
  svgPath: string;
  dhashHex: string;
  aspectRatio: number;
}

export interface IconMatchResult {
  icon: IndexedIconRecord;
  hammingDistance: number;
  confidence: number;
}

/**
 * Computes a 64-bit difference perceptual hash (dHash) from an arbitrary image buffer.
 * Transparent areas are flattened onto pure white so transparent SVGs and white-card
 * screenshot crops produce consistent luminance gradients.
 */
export async function computeImageDHashHex(imageBuffer: Buffer): Promise<{
  dhashHex: string;
  width: number;
  height: number;
}> {
  const metadata = await sharp(imageBuffer).metadata();
  const width = Math.max(1, metadata.width ?? 24);
  const height = Math.max(1, metadata.height ?? 24);

  // Flatten alpha onto pure white, trim uniform surrounding margin so matching is
  // invariant to crop padding/scale, then center-fit into a 48x48 square before 9x8 dHash.
  const flattened = await sharp(imageBuffer)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png()
    .toBuffer();

  let normalizedBuf = flattened;
  try {
    const trimmed = await sharp(flattened)
      .trim({ threshold: 20 })
      .png()
      .toBuffer();
    const trimmedMeta = await sharp(trimmed).metadata();
    if ((trimmedMeta.width ?? 0) >= 2 && (trimmedMeta.height ?? 0) >= 2) {
      normalizedBuf = trimmed;
    }
  } catch {
    // Uniform single-color image cannot be trimmed; keep original flattened buffer
  }

  const { data } = await sharp(normalizedBuf)
    .resize(48, 48, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .greyscale()
    .resize(9, 8, { fit: 'fill', kernel: 'cubic' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = 0n;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const leftPx = data[row * 9 + col] ?? 0;
      const rightPx = data[row * 9 + col + 1] ?? 0;
      bits = (bits << 1n) | (leftPx > rightPx ? 1n : 0n);
    }
  }

  return {
    dhashHex: bits.toString(16).padStart(16, '0'),
    width,
    height,
  };
}

/**
 * Rasterizes an SVG string with @resvg/resvg-js on a transparent canvas,
 * then computes its 64-bit dHash via sharp (9x8 grayscale matrix).
 */
export async function computeSvgDHashHex(svgContent: string): Promise<{
  dhashHex: string;
  width: number;
  height: number;
  aspectRatio: number;
}> {
  const resvg = new Resvg(svgContent, {
    fitTo: { mode: 'width', value: 64 },
  });
  const rendered = resvg.render();
  const pngBuffer = Buffer.from(rendered.asPng());
  const { dhashHex } = await computeImageDHashHex(pngBuffer);
  const width = Math.max(1, rendered.width);
  const height = Math.max(1, rendered.height);
  return {
    dhashHex,
    width,
    height,
    aspectRatio: width / height,
  };
}

/**
 * Computes Hamming distance between two 16-char hexadecimal 64-bit dHash strings.
 */
export function computeHammingDistance(hexA: string, hexB: string): number {
  const a = BigInt(`0x${hexA}`);
  const b = BigInt(`0x${hexB}`);
  let xor = a ^ b;
  let dist = 0;
  while (xor > 0n) {
    xor &= xor - 1n;
    dist += 1;
  }
  return dist;
}

function toPascalName(filePath: string): string {
  const stem = basename(filePath, extname(filePath));
  return stem
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/**
 * Node 22+ native SQLite (`node:sqlite`) perceptual icon registry.
 * Stores standard SVG icons with their 64-bit dHash fingerprints for deterministic lookup.
 */
export class AssetRegistry {
  private readonly db: NodeDatabaseSync;

  constructor(dbPath: string) {
    const DatabaseSync = loadDatabaseSync();
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS icons (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        svg_path TEXT NOT NULL,
        dhash_hex TEXT NOT NULL,
        aspect_ratio REAL NOT NULL
      );
    `);
  }

  async indexSvgFile(
    svgPath: string,
    customName?: string
  ): Promise<IndexedIconRecord> {
    const absPath = resolve(svgPath);
    const svgContent = readFileSync(absPath, 'utf8');
    const { dhashHex, aspectRatio } = await computeSvgDHashHex(svgContent);
    const name = customName ?? toPascalName(absPath);
    const id = basename(absPath, extname(absPath)).toLowerCase();

    const stmt = this.db.prepare(`
      INSERT INTO icons (id, name, svg_path, dhash_hex, aspect_ratio)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        svg_path = excluded.svg_path,
        dhash_hex = excluded.dhash_hex,
        aspect_ratio = excluded.aspect_ratio
    `);
    stmt.run(id, name, absPath, dhashHex, aspectRatio);

    return {
      id,
      name,
      svgPath: absPath,
      dhashHex,
      aspectRatio,
    };
  }

  async indexDirectory(dirPath: string): Promise<IndexedIconRecord[]> {
    const absDir = resolve(dirPath);
    const entries = readdirSync(absDir).sort();
    const indexed: IndexedIconRecord[] = [];
    for (const entry of entries) {
      const fullPath = resolve(absDir, entry);
      if (statSync(fullPath).isFile() && extname(entry).toLowerCase() === '.svg') {
        indexed.push(await this.indexSvgFile(fullPath));
      }
    }
    return indexed;
  }

  /**
   * Bulk-seeds the built-in ISC-licensed Lucide 64-bit dHash icon pack into SQLite
   * without overwriting any previously indexed project/brand icons (`ON CONFLICT DO NOTHING`).
   */
  seedBuiltinLucidePack(svgOutputDir: string): IndexedIconRecord[] {
    const absDir = resolve(svgOutputDir);
    mkdirSync(absDir, { recursive: true });
    const icons = listBuiltinLucideIcons();
    const stmt = this.db.prepare(`
      INSERT INTO icons (id, name, svg_path, dhash_hex, aspect_ratio)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    const seeded: IndexedIconRecord[] = [];
    this.db.exec('BEGIN');
    try {
      for (const icon of icons) {
        const svgPath = resolve(absDir, `${icon.id}.svg`);
        if (!existsSync(svgPath)) {
          writeFileSync(svgPath, renderBuiltinLucideSvg(icon), 'utf8');
        }
        stmt.run(
          `lucide-${icon.id}`,
          icon.name,
          svgPath,
          icon.dhashHex,
          icon.aspectRatio
        );
        seeded.push({
          id: `lucide-${icon.id}`,
          name: icon.name,
          svgPath,
          dhashHex: icon.dhashHex,
          aspectRatio: icon.aspectRatio,
        });
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return seeded;
  }

  listIcons(): IndexedIconRecord[] {
    const rows = this.db
      .prepare('SELECT id, name, svg_path, dhash_hex, aspect_ratio FROM icons ORDER BY id ASC')
      .all() as Array<{
      id: string;
      name: string;
      svg_path: string;
      dhash_hex: string;
      aspect_ratio: number;
    }>;

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      svgPath: row.svg_path,
      dhashHex: row.dhash_hex,
      aspectRatio: row.aspect_ratio,
    }));
  }

  async matchImageBuffer(
    imageBuffer: Buffer,
    options: { maxHammingDistance?: number } = {}
  ): Promise<IconMatchResult | null> {
    const maxDistance = options.maxHammingDistance ?? 10;
    const { dhashHex } = await computeImageDHashHex(imageBuffer);
    const icons = this.listIcons();

    let best: IconMatchResult | null = null;
    for (const icon of icons) {
      const hammingDistance = computeHammingDistance(dhashHex, icon.dhashHex);
      if (hammingDistance <= maxDistance) {
        const confidence = Math.max(0, Math.min(1, (64 - hammingDistance) / 64));
        const isBetter =
          !best ||
          hammingDistance < best.hammingDistance ||
          (hammingDistance === best.hammingDistance &&
            best.icon.id.startsWith('lucide-') &&
            !icon.id.startsWith('lucide-'));
        if (isBetter) {
          best = { icon, hammingDistance, confidence };
        }
      }
    }
    return best;
  }

  close(): void {
    this.db.close();
  }
}
