#!/usr/bin/env node
/**
 * Deterministically builds the bundled ISC-licensed Lucide 64-bit dHash icon pack
 * (`src/data/lucide-dhash-pack.json`) from `lucide-static` using the exact same
 * `@resvg/resvg-js` + `sharp` perceptual hash algorithm as `asset-registry.ts`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(__dirname, '..');
const LUCIDE_DIR = join(PKG_ROOT, 'node_modules', 'lucide-static');
const ICONS_DIR = join(LUCIDE_DIR, 'icons');
const OUT_JSON = join(PKG_ROOT, 'src', 'data', 'lucide-dhash-pack.json');

// Curated high-frequency, visually distinct canonical UI icons (268 icons built)
const CURATED_ICON_IDS = [
  // Navigation & Arrows
  'house',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-down',
  'arrow-up-right',
  'arrow-down-left',
  'arrow-left-right',
  'arrow-up-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'chevron-down',
  'chevrons-left',
  'chevrons-right',
  'chevrons-up-down',
  'menu',
  'ellipsis',
  'ellipsis-vertical',
  'panel-left',
  'panel-right',
  'compass',
  'map',
  'map-pin',
  'navigation',
  'corner-down-right',
  'external-link',
  'log-in',
  'log-out',
  'move',
  'maximize-2',
  'minimize-2',
  'expand',
  'shrink',

  // Core Actions
  'search',
  'plus',
  'minus',
  'x',
  'check',
  'check-check',
  'circle-check',
  'circle-x',
  'circle-plus',
  'circle-minus',
  'pencil',
  'square-pen',
  'trash-2',
  'copy',
  'clipboard',
  'clipboard-check',
  'share-2',
  'send',
  'download',
  'upload',
  'save',
  'refresh-cw',
  'rotate-ccw',
  'rotate-cw',
  'undo-2',
  'redo-2',
  'funnel',
  'sliders-horizontal',
  'scan',
  'qr-code',
  'printer',
  'link',
  'unlink',
  'paperclip',
  'pin',
  'bookmark',
  'flag',
  'archive',
  'inbox',
  'eye',
  'eye-off',
  'zoom-in',
  'zoom-out',

  // Account, Social & Communication
  'user',
  'users',
  'user-plus',
  'user-check',
  'circle-user',
  'contact',
  'heart',
  'star',
  'thumbs-up',
  'thumbs-down',
  'message-circle',
  'message-square',
  'mail',
  'mail-open',
  'phone',
  'phone-call',
  'video',
  'at-sign',
  'hash',
  'bell',
  'bell-off',
  'bell-ring',
  'megaphone',
  'award',
  'crown',
  'trophy',
  'gift',
  'sparkles',
  'flame',
  'smile',
  'frown',

  // Commerce, Fintech & Analytics
  'shopping-cart',
  'shopping-bag',
  'store',
  'tag',
  'tags',
  'ticket',
  'percent',
  'credit-card',
  'wallet',
  'banknote',
  'coins',
  'dollar-sign',
  'receipt',
  'package',
  'truck',
  'box',
  'calculator',
  'briefcase',
  'building-2',
  'landmark',
  'chart-bar',
  'chart-line',
  'chart-pie',
  'trending-up',
  'trending-down',
  'activity',
  'gauge',
  'piggy-bank',
  'scale',

  // Security, Time & Status
  'lock',
  'lock-open',
  'key',
  'key-round',
  'shield',
  'shield-check',
  'shield-alert',
  'fingerprint',
  'info',
  'circle-question-mark',
  'circle-alert',
  'triangle-alert',
  'ban',
  'bug',
  'loader',
  'loader-circle',
  'clock',
  'timer',
  'hourglass',
  'calendar',
  'calendar-days',
  'alarm-clock',
  'history',

  // Files, Layout, Editor & Dev
  'file',
  'file-text',
  'file-code',
  'file-image',
  'file-spreadsheet',
  'files',
  'folder',
  'folder-open',
  'folder-plus',
  'book',
  'book-open',
  'notebook',
  'newspaper',
  'layers',
  'layout-grid',
  'layout-dashboard',
  'layout-list',
  'columns-2',
  'rows-2',
  'table',
  'list',
  'list-checks',
  'list-ordered',
  'kanban',
  'align-left',
  'align-center',
  'align-right',
  'bold',
  'italic',
  'underline',
  'code',
  'code-xml',
  'terminal',
  'braces',
  'database',
  'server',
  'hard-drive',
  'cloud',
  'cloud-upload',
  'cloud-download',
  'cpu',
  'git-branch',
  'git-commit-horizontal',
  'git-pull-request',
  'workflow',
  'blocks',
  'puzzle',
  'wrench',
  'hammer',
  'cog',
  'settings',

  // Media, Devices & Lifestyle
  'image',
  'camera',
  'film',
  'music',
  'headphones',
  'mic',
  'mic-off',
  'volume-2',
  'volume-x',
  'play',
  'pause',
  'square',
  'skip-back',
  'skip-forward',
  'repeat',
  'shuffle',
  'radio',
  'tv',
  'monitor',
  'laptop',
  'smartphone',
  'tablet',
  'watch',
  'keyboard',
  'mouse',
  'wifi',
  'wifi-off',
  'bluetooth',
  'battery',
  'battery-charging',
  'plug',
  'power',
  'zap',
  'sun',
  'moon',
  'cloud-sun',
  'umbrella',
  'thermometer',
  'globe',
  'languages',
  'palette',
  'paintbrush',
  'pipette',
  'scissors',
  'crop',
  'ruler',
  'rocket',
  'plane',
  'car',
  'bike',
  'coffee',
  'utensils',
  'heart-pulse',
  'stethoscope',
  'graduation-cap',
  'lightbulb',
  'leaf',
  'trees',
  'aperture',
  'bot',
  'wand-sparkles',
];

function toPascalName(id) {
  return id
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function computeHammingDistance(hexA, hexB) {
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

async function computeSvgDHashHex(svgContent) {
  const resvg = new Resvg(svgContent, {
    fitTo: { mode: 'width', value: 64 },
  });
  const rendered = resvg.render();
  const pngBuffer = Buffer.from(rendered.asPng());

  const flattened = await sharp(pngBuffer)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png()
    .toBuffer();

  let normalizedBuf = flattened;
  try {
    const trimmed = await sharp(flattened).trim({ threshold: 20 }).png().toBuffer();
    const trimmedMeta = await sharp(trimmed).metadata();
    if ((trimmedMeta.width ?? 0) >= 2 && (trimmedMeta.height ?? 0) >= 2) {
      normalizedBuf = trimmed;
    }
  } catch {
    // Keep flattened buffer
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

  return bits.toString(16).padStart(16, '0');
}

function extractCompactSvgBody(rawSvg) {
  const stripped = rawSvg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
  return stripped;
}

async function main() {
  if (!existsSync(ICONS_DIR)) {
    throw new Error(`lucide-static icons directory not found at ${ICONS_DIR}`);
  }
  const lucidePkg = JSON.parse(
    readFileSync(join(LUCIDE_DIR, 'package.json'), 'utf8')
  );

  const seenIds = new Set();
  const icons = [];
  const missing = [];
  let dedupedCount = 0;

  for (const id of CURATED_ICON_IDS) {
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const svgPath = join(ICONS_DIR, `${id}.svg`);
    if (!existsSync(svgPath)) {
      missing.push(id);
      continue;
    }

    const rawSvg = readFileSync(svgPath, 'utf8');
    const body = extractCompactSvgBody(rawSvg);
    // Render with explicit dark stroke so transparent-to-white flattening yields crisp strokes
    const renderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    const dhashHex = await computeSvgDHashHex(renderSvg);

    // Skip near-identical hashes (Hamming < 2) to prevent cross-icon ambiguity
    const collision = icons.find(
      (existing) => computeHammingDistance(existing.h, dhashHex) < 2
    );
    if (collision) {
      dedupedCount += 1;
      continue;
    }

    icons.push({
      i: id,
      n: toPascalName(id),
      h: dhashHex,
      b: body,
    });
  }

  mkdirSync(dirname(OUT_JSON), { recursive: true });
  const payload = {
    pack: 'lucide',
    sourcePackage: 'lucide-static',
    sourceVersion: lucidePkg.version,
    license: 'ISC',
    viewBox: '0 0 24 24',
    count: icons.length,
    icons,
  };
  const json = JSON.stringify(payload);
  writeFileSync(OUT_JSON, json, 'utf8');
  console.log(
    `[build-lucide-dhash-pack] Built ${icons.length} Lucide icons (${(Buffer.byteLength(json) / 1024).toFixed(1)} KB, deduped=${dedupedCount}, missing=${missing.length}${missing.length > 0 ? `: ${missing.join(', ')}` : ''})`
  );
}

main().catch((err) => {
  console.error('[build-lucide-dhash-pack] FAILED:', err);
  process.exit(1);
});
