import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { posix, resolve, win32 } from 'node:path';
import { chromium, type Browser } from 'playwright';
import {
  RawVisualDocumentSchema,
  type AssetItem,
  type BoundingBoxPt,
  type RawVisualDocument,
  type RawVisualNode,
} from '@sturdyui/protocol';

export interface IngestLanhuOptions {
  urlOrSnapshotPath: string;
  storageStatePath?: string;
  assetOutputDir: string;
  referenceImagePath?: string;
}

interface ParsedLayerTag {
  id: string;
  name: string;
  tag: string;
  styles: Record<string, string>;
  attrs: Record<string, string>;
  textContent: string;
  inlineSvg?: string;
}

function parseInlineCss(styleStr: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const decl of styleStr.split(';')) {
    const idx = decl.indexOf(':');
    if (idx === -1) continue;
    const key = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim();
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

function parsePxNumber(val?: string): number | undefined {
  if (!val) return undefined;
  const match = /-?\d+(?:\.\d+)?/.exec(val);
  return match ? Number(match[0]) : undefined;
}

export function cssColorToHex(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') {
    return undefined;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1]!;
    const g = trimmed[2]!;
    const b = trimmed[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch =
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9]*\.?[0-9]+))?\s*\)$/i.exec(
      trimmed
    );
  if (rgbMatch) {
    const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (Number.isFinite(alpha) && alpha <= 0) {
      return undefined;
    }
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${toHex(rgbMatch[1]!)}${toHex(rgbMatch[2]!)}${toHex(rgbMatch[3]!)}`.toUpperCase();
  }
  return undefined;
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex =
    /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrText)) !== null) {
    attrs[match[1]!.toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return attrs;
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

function buildHierarchyFromFlatNodes(
  rootNode: RawVisualNode,
  flatNodes: RawVisualNode[]
): RawVisualNode {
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

  return rootNode;
}

/**
 * Deterministic offline parser for local Lanhu/Mockplus-style annotation HTML snapshots.
 * Extracts layer boxes (`data-lanhu-layer` / `data-layer-id` / positioned elements),
 * CSS style dictionaries, text metrics, and SVG/image assets without requiring network access.
 */
export function parseLanhuHtmlSnapshot(
  htmlContent: string,
  options: { assetOutputDir: string; referenceImagePath: string }
): RawVisualDocument {
  const assetDir = resolve(options.assetOutputDir);
  mkdirSync(assetDir, { recursive: true });

  const canvasMatch =
    /<(?:div|main|section)[^>]*data-lanhu-canvas[^>]*>/i.exec(htmlContent);
  const canvasAttrs = canvasMatch ? parseAttributes(canvasMatch[0]) : {};
  const canvasStyles = parseInlineCss(canvasAttrs.style ?? '');

  const viewportWidth =
    parsePxNumber(canvasAttrs['data-width']) ??
    parsePxNumber(canvasStyles.width) ??
    375;
  const viewportHeight =
    parsePxNumber(canvasAttrs['data-height']) ??
    parsePxNumber(canvasStyles.height) ??
    812;

  const layers: ParsedLayerTag[] = [];
  const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);
  const tokenRegex = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;

  interface OpenElement {
    tag: string;
    attrs: Record<string, string>;
    isLayer: boolean;
    contentStart: number;
  }

  const stack: OpenElement[] = [];
  let tokenMatch: RegExpExecArray | null;
  let seq = 1;

  while ((tokenMatch = tokenRegex.exec(htmlContent)) !== null) {
    const isClosing = tokenMatch[1] === '/';
    const tag = tokenMatch[2]!.toLowerCase();
    const attrRaw = tokenMatch[3] ?? '';
    const selfClosing = attrRaw.trimEnd().endsWith('/') || VOID_TAGS.has(tag);

    if (!isClosing) {
      const attrs = parseAttributes(attrRaw);
      const isCanvas = 'data-lanhu-canvas' in attrs;
      const isLayer =
        !isCanvas && ('data-layer-id' in attrs || 'data-layer-name' in attrs);

      if (selfClosing) {
        if (isLayer) {
          layers.push({
            id: attrs['data-layer-id'] ?? `lanhu-layer-${seq}`,
            name: attrs['data-layer-name'] ?? attrs['data-layer-id'] ?? `Layer${seq}`,
            tag,
            styles: parseInlineCss(attrs.style ?? ''),
            attrs,
            textContent: '',
          });
          seq += 1;
        }
      } else {
        stack.push({
          tag,
          attrs,
          isLayer,
          contentStart: tokenMatch.index + tokenMatch[0].length,
        });
      }
    } else {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i]!.tag === tag) {
          const opened = stack.splice(i)[0]!;
          if (opened.isLayer) {
            const innerHtml = htmlContent.slice(opened.contentStart, tokenMatch.index);
            const svgMatch = /<svg[\s\S]*?<\/svg>/i.exec(innerHtml);
            const textContent = innerHtml
              .replace(/<svg[\s\S]*?<\/svg>/gi, '')
              .replace(/<[^>]+>/g, '')
              .trim();
            layers.push({
              id: opened.attrs['data-layer-id'] ?? `lanhu-layer-${seq}`,
              name:
                opened.attrs['data-layer-name'] ??
                opened.attrs['data-layer-id'] ??
                `Layer${seq}`,
              tag: opened.tag,
              styles: parseInlineCss(opened.attrs.style ?? ''),
              attrs: opened.attrs,
              textContent,
              ...(svgMatch ? { inlineSvg: svgMatch[0] } : {}),
            });
            seq += 1;
          }
          break;
        }
      }
    }
  }

  const assets: Record<string, AssetItem> = {};
  const flatNodes: RawVisualNode[] = [];

  for (const layer of layers) {
    const boxPt: BoundingBoxPt = {
      x: parsePxNumber(layer.attrs['data-x']) ?? parsePxNumber(layer.styles.left) ?? 0,
      y: parsePxNumber(layer.attrs['data-y']) ?? parsePxNumber(layer.styles.top) ?? 0,
      width: Math.max(
        0,
        parsePxNumber(layer.attrs['data-width']) ?? parsePxNumber(layer.styles.width) ?? 0
      ),
      height: Math.max(
        0,
        parsePxNumber(layer.attrs['data-height']) ?? parsePxNumber(layer.styles.height) ?? 0
      ),
    };

    const explicitKind = layer.attrs['data-layer-kind'];
    let kind: RawVisualNode['kind'] = 'container';
    if (
      explicitKind === 'container' ||
      explicitKind === 'text' ||
      explicitKind === 'icon' ||
      explicitKind === 'image' ||
      explicitKind === 'input' ||
      explicitKind === 'shape'
    ) {
      kind = explicitKind;
    } else if (layer.inlineSvg) {
      kind = 'icon';
    } else if (layer.tag === 'img') {
      kind = 'image';
    } else if (layer.tag === 'input') {
      kind = 'input';
    } else if (layer.textContent.length > 0 && layer.tag !== 'div' && layer.tag !== 'section') {
      kind = 'text';
    } else if (layer.textContent.length > 0 && !layer.styles['background-color'] && !layer.styles.background) {
      kind = 'text';
    }

    let assetId: string | undefined;
    if (layer.inlineSvg) {
      assetId = `lanhu-svg-${layer.id}`;
      const svgPath = resolve(assetDir, `${assetId}.svg`);
      writeFileSync(svgPath, layer.inlineSvg, 'utf8');
      assets[assetId] = {
        id: assetId,
        kind: 'extracted-svg',
        localPath: svgPath,
        intrinsicWidth: Math.max(1, Math.round(boxPt.width || 24)),
        intrinsicHeight: Math.max(1, Math.round(boxPt.height || 24)),
        matchedIconName: layer.name,
        confidence: 0.96,
      };
    } else if (layer.attrs['data-asset-src'] || layer.attrs.src) {
      assetId = `lanhu-asset-${layer.id}`;
      const srcPath = layer.attrs['data-asset-src'] ?? layer.attrs.src ?? '';
      assets[assetId] = {
        id: assetId,
        kind: srcPath.endsWith('.svg') ? 'extracted-svg' : 'matting-png',
        localPath: srcPath,
        intrinsicWidth: Math.max(1, Math.round(boxPt.width || 24)),
        intrinsicHeight: Math.max(1, Math.round(boxPt.height || 24)),
        confidence: 0.9,
      };
    }

    const fillHex = cssColorToHex(
      layer.styles['background-color'] ?? layer.styles.background
    );
    const textColorHex = cssColorToHex(layer.styles.color);
    const radiusNum = parsePxNumber(layer.styles['border-radius']);
    const rawStyle: RawVisualNode['rawStyle'] = {};
    if (fillHex && kind !== 'text') rawStyle.fillHex = fillHex;
    if (textColorHex) rawStyle.textColorHex = textColorHex;
    if (radiusNum && radiusNum > 0) {
      rawStyle.cornerRadiusPt = [radiusNum, radiusNum, radiusNum, radiusNum];
    }

    const fontSizePt = parsePxNumber(layer.styles['font-size']) ?? 14;
    const fontWeightRaw = layer.styles['font-weight'];
    const fontWeight =
      fontWeightRaw === 'bold'
        ? 700
        : Math.max(100, Math.round(parsePxNumber(fontWeightRaw) ?? 400));
    const lineHeightPt = parsePxNumber(layer.styles['line-height']);
    const textAlignRaw = layer.styles['text-align'];
    const textAlign =
      textAlignRaw === 'center' || textAlignRaw === 'right' || textAlignRaw === 'left'
        ? textAlignRaw
        : undefined;

    const textPayload: RawVisualNode['textPayload'] =
      kind === 'text' && layer.textContent.length > 0
        ? {
            content: layer.textContent,
            fontSizePt,
            fontWeight,
            ...(lineHeightPt && lineHeightPt > 0 ? { lineHeightPt } : {}),
            ...(textAlign ? { textAlign } : {}),
          }
        : undefined;

    flatNodes.push({
      id: layer.id,
      name: layer.name,
      kind,
      boxPt,
      ...(Object.keys(rawStyle).length > 0 ? { rawStyle } : {}),
      ...(textPayload ? { textPayload } : {}),
      ...(assetId ? { assetId } : {}),
      children: [],
    });
  }

  const rootBg = cssColorToHex(
    canvasStyles['background-color'] ?? canvasStyles.background
  );
  const rootNode: RawVisualNode = {
    id: canvasAttrs['data-layer-id'] ?? 'lanhu-root',
    name: canvasAttrs['data-layer-name'] ?? 'LanhuCanvas',
    kind: 'container',
    boxPt: { x: 0, y: 0, width: viewportWidth, height: viewportHeight },
    ...(rootBg ? { rawStyle: { fillHex: rootBg } } : {}),
    children: [],
  };

  buildHierarchyFromFlatNodes(rootNode, flatNodes);

  return RawVisualDocumentSchema.parse({
    sourceType: 'lanhu',
    rawReferenceImagePath: options.referenceImagePath,
    viewportPt: { width: viewportWidth, height: viewportHeight },
    assets,
    rootNode,
  });
}

export interface ResolveLanhuChromiumOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDir?: string;
  playwrightDefaultPath?: string | null;
  exists?: (filePath: string) => boolean;
  isExecutable?: (filePath: string) => boolean;
  readDir?: (dirPath: string) => string[];
}

export interface LanhuChromiumResolution {
  executablePath?: string;
  source: 'env' | 'playwright-default' | 'playwright-cache' | 'system-browser' | 'missing';
  envOverrideError?: string;
}

function defaultIsLanhuChromiumExecutable(
  p: string,
  platform: NodeJS.Platform
): boolean {
  try {
    if (!existsSync(p) || !statSync(p).isFile()) return false;
    if (platform !== 'win32') {
      accessSync(p, constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

export function resolveLanhuChromiumExecutable(
  options: ResolveLanhuChromiumOptions = {}
): LanhuChromiumResolution {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const home = options.homeDir ?? homedir();
  const exists = options.exists ?? existsSync;
  const isExecutable =
    options.isExecutable ??
    ((p: string) => defaultIsLanhuChromiumExecutable(p, platform));
  const readDir = options.readDir ?? ((p: string) => readdirSync(p));
  const pathLib = platform === 'win32' ? win32 : posix;

  const envCr = env.STURDYUI_CHROMIUM_PATH?.trim();
  if (envCr) {
    if (!exists(envCr) || !isExecutable(envCr)) {
      return {
        source: 'missing',
        envOverrideError: `STURDYUI_CHROMIUM_PATH is set to "${envCr}", which is not a valid executable file.`,
      };
    }
    return { executablePath: envCr, source: 'env' };
  }

  let defaultCr: string | undefined;
  if (options.playwrightDefaultPath !== undefined) {
    defaultCr = options.playwrightDefaultPath ?? undefined;
  } else {
    try {
      defaultCr = chromium.executablePath();
    } catch {
      defaultCr = undefined;
    }
  }
  if (defaultCr && exists(defaultCr) && isExecutable(defaultCr)) {
    return { executablePath: defaultCr, source: 'playwright-default' };
  }

  const customBrowsersPath = env.PLAYWRIGHT_BROWSERS_PATH?.trim();
  const rawCacheDirs =
    platform === 'win32'
      ? [
          customBrowsersPath,
          env.LOCALAPPDATA ? pathLib.join(env.LOCALAPPDATA, 'ms-playwright') : undefined,
          home ? pathLib.join(home, 'AppData', 'Local', 'ms-playwright') : undefined,
        ]
      : platform === 'darwin'
        ? [
            customBrowsersPath,
            home ? pathLib.join(home, 'Library', 'Caches', 'ms-playwright') : undefined,
            home ? pathLib.join(home, '.cache', 'ms-playwright') : undefined,
          ]
        : [
            customBrowsersPath,
            home ? pathLib.join(home, '.cache', 'ms-playwright') : undefined,
          ];

  const cacheDirs = [
    ...new Set(
      rawCacheDirs
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => d.length > 0 && exists(d))
    ),
  ];

  for (const cacheDir of cacheDirs) {
    let entries: string[];
    try {
      entries = readDir(cacheDir)
        .filter((name) => /^chromium-\d+$/.test(name))
        .sort(
          (a, b) =>
            Number.parseInt(b.slice(9), 10) - Number.parseInt(a.slice(9), 10)
        );
    } catch {
      continue;
    }
    for (const entry of entries) {
      const candidates =
        platform === 'darwin'
          ? [
              pathLib.join(cacheDir, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
              pathLib.join(cacheDir, entry, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
              pathLib.join(cacheDir, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
            ]
          : platform === 'win32'
            ? [
                pathLib.join(cacheDir, entry, 'chrome-win64', 'chrome.exe'),
                pathLib.join(cacheDir, entry, 'chrome-win', 'chrome.exe'),
              ]
            : [
                pathLib.join(cacheDir, entry, 'chrome-linux64', 'chrome'),
                pathLib.join(cacheDir, entry, 'chrome-linux-arm64', 'chrome'),
                pathLib.join(cacheDir, entry, 'chrome-linux', 'chrome'),
              ];
      const found = candidates.find((p) => exists(p) && isExecutable(p));
      if (found) {
        return { executablePath: found, source: 'playwright-cache' };
      }
    }
  }

  const systemCandidates: string[] = [];
  const push = (p: string) => {
    if (p && !systemCandidates.includes(p)) systemCandidates.push(p);
  };
  if (platform === 'darwin') {
    push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    if (home) {
      push(posix.join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'));
    }
    push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    if (home) {
      push(posix.join(home, 'Applications', 'Microsoft Edge.app', 'Contents', 'MacOS', 'Microsoft Edge'));
    }
    push('/Applications/Chromium.app/Contents/MacOS/Chromium');
    push('/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary');
    push('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
  } else if (platform === 'win32') {
    const roots = [
      ...new Set(
        [
          env.PROGRAMFILES,
          env['PROGRAMFILES(X86)'],
          env.LOCALAPPDATA,
          home ? win32.join(home, 'AppData', 'Local') : undefined,
        ].filter((r): r is string => typeof r === 'string' && r.length > 0)
      ),
    ];
    for (const root of roots) {
      push(win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      push(win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      push(win32.join(root, 'Chromium', 'Application', 'chrome.exe'));
      push(win32.join(root, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'));
    }
    const pathDirs = (env.PATH ?? env.Path ?? '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean);
    for (const bin of ['chrome.exe', 'msedge.exe', 'chromium.exe']) {
      for (const dir of pathDirs) {
        push(win32.join(dir, bin));
      }
    }
  } else {
    const pathDirs = (env.PATH ?? '')
      .split(':')
      .map((d) => d.trim())
      .filter(Boolean);
    for (const bin of [
      'google-chrome',
      'google-chrome-stable',
      'chromium',
      'chromium-browser',
      'microsoft-edge',
      'microsoft-edge-stable',
      'brave-browser',
    ]) {
      for (const dir of pathDirs) {
        push(posix.join(dir, bin));
      }
    }
    for (const std of [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/opt/google/chrome/chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
      '/opt/microsoft/msedge/msedge',
      '/usr/bin/brave-browser',
    ]) {
      push(std);
    }
  }

  const systemCr = systemCandidates.find((p) => exists(p) && isExecutable(p));
  if (systemCr) {
    return { executablePath: systemCr, source: 'system-browser' };
  }
  return { source: 'missing' };
}

export async function launchIngestorChromium(): Promise<Browser> {
  const cr = resolveLanhuChromiumExecutable();
  if (cr.envOverrideError) {
    throw new Error(cr.envOverrideError);
  }
  if (cr.source === 'playwright-default') {
    try {
      return await chromium.launch({ headless: true });
    } catch {
      if (cr.executablePath) {
        return chromium.launch({ headless: true, executablePath: cr.executablePath });
      }
    }
  }
  if (cr.executablePath) {
    return chromium.launch({ headless: true, executablePath: cr.executablePath });
  }
  throw new Error(
    'Playwright Chromium binary is missing and no system Chrome/Edge/Chromium was found. Run `npx playwright install chromium` or set `STURDYUI_CHROMIUM_PATH=/path/to/chrome`.'
  );
}

const launchLanhuChromium = launchIngestorChromium;

export async function ingestLanhu(
  options: IngestLanhuOptions
): Promise<RawVisualDocument> {
  const assetDir = resolve(options.assetOutputDir);
  mkdirSync(assetDir, { recursive: true });

  const isHttp = /^https?:\/\//i.test(options.urlOrSnapshotPath);
  if (!isHttp) {
    const localPath = options.urlOrSnapshotPath.startsWith('file://')
      ? new URL(options.urlOrSnapshotPath).pathname
      : resolve(options.urlOrSnapshotPath);
    if (!existsSync(localPath)) {
      throw new Error(`Lanhu local snapshot file not found: ${localPath}`);
    }
    const html = readFileSync(localPath, 'utf8');
    return parseLanhuHtmlSnapshot(html, {
      assetOutputDir: assetDir,
      referenceImagePath: options.referenceImagePath ?? localPath,
    });
  }

  // Live Playwright extraction for Lanhu / Mockplus web annotation URLs
  const browser = await launchLanhuChromium();
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      ...(options.storageStatePath ? { storageState: options.storageStatePath } : {}),
    });
    const page = await context.newPage();
    await page.goto(options.urlOrSnapshotPath, { waitUntil: 'networkidle' });

    const refImagePath =
      options.referenceImagePath ?? resolve(assetDir, 'lanhu-reference.png');
    await page.screenshot({ path: refImagePath, fullPage: true });

    const extracted = await page.evaluate(() => {
      const elements = Array.from(
        document.querySelectorAll('[data-layer-id], [data-layer-name], .layer-item')
      );
      const docWidth = Math.max(375, document.documentElement.clientWidth);
      const docHeight = Math.max(667, document.documentElement.scrollHeight);

      const items = elements.map((el, index) => {
        const rect = el.getBoundingClientRect();
        const cs = window.getComputedStyle(el);
        const svgEl = el.querySelector('svg');
        const imgEl = el.tagName === 'IMG' ? (el as HTMLImageElement) : null;
        return {
          id: el.getAttribute('data-layer-id') ?? `dom-layer-${index + 1}`,
          name:
            el.getAttribute('data-layer-name') ??
            el.getAttribute('aria-label') ??
            el.tagName.toLowerCase(),
          tag: el.tagName.toLowerCase(),
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.max(0, Math.round(rect.width)),
            height: Math.max(0, Math.round(rect.height)),
          },
          bg: cs.backgroundColor,
          color: cs.color,
          fontSize: parseFloat(cs.fontSize) || 14,
          fontWeight: parseInt(cs.fontWeight, 10) || 400,
          borderRadius: parseFloat(cs.borderRadius) || 0,
          text: (el.textContent ?? '').trim(),
          inlineSvg: svgEl?.outerHTML,
          imgSrc: imgEl?.src,
        };
      });

      return { docWidth, docHeight, items };
    });

    const assets: Record<string, AssetItem> = {};
    const flatNodes: RawVisualNode[] = extracted.items.map((item) => {
      let kind: RawVisualNode['kind'] = 'container';
      let assetId: string | undefined;
      if (item.inlineSvg) {
        kind = 'icon';
        assetId = `lanhu-svg-${item.id}`;
        const svgPath = resolve(assetDir, `${assetId}.svg`);
        writeFileSync(svgPath, item.inlineSvg, 'utf8');
        assets[assetId] = {
          id: assetId,
          kind: 'extracted-svg',
          localPath: svgPath,
          intrinsicWidth: Math.max(1, item.rect.width || 24),
          intrinsicHeight: Math.max(1, item.rect.height || 24),
          confidence: 0.95,
        };
      } else if (item.imgSrc) {
        kind = 'image';
        assetId = `lanhu-img-${item.id}`;
        assets[assetId] = {
          id: assetId,
          kind: 'matting-png',
          localPath: item.imgSrc,
          intrinsicWidth: Math.max(1, item.rect.width || 24),
          intrinsicHeight: Math.max(1, item.rect.height || 24),
          confidence: 0.9,
        };
      } else if (item.text.length > 0 && item.tag !== 'div' && item.tag !== 'section') {
        kind = 'text';
      }

      const fillHex = cssColorToHex(item.bg);
      const textHex = cssColorToHex(item.color);
      return {
        id: item.id,
        name: item.name,
        kind,
        boxPt: item.rect,
        rawStyle: {
          ...(fillHex && kind !== 'text' ? { fillHex } : {}),
          ...(textHex ? { textColorHex: textHex } : {}),
          ...(item.borderRadius > 0
            ? {
                cornerRadiusPt: [
                  item.borderRadius,
                  item.borderRadius,
                  item.borderRadius,
                  item.borderRadius,
                ] as [number, number, number, number],
              }
            : {}),
        },
        ...(kind === 'text'
          ? {
              textPayload: {
                content: item.text,
                fontSizePt: item.fontSize,
                fontWeight: item.fontWeight,
              },
            }
          : {}),
        ...(assetId ? { assetId } : {}),
        children: [],
      };
    });

    const rootNode: RawVisualNode = {
      id: 'lanhu-live-root',
      name: 'LanhuLiveCanvas',
      kind: 'container',
      boxPt: { x: 0, y: 0, width: extracted.docWidth, height: extracted.docHeight },
      children: [],
    };
    buildHierarchyFromFlatNodes(rootNode, flatNodes);

    return RawVisualDocumentSchema.parse({
      sourceType: 'lanhu',
      rawReferenceImagePath: refImagePath,
      viewportPt: { width: extracted.docWidth, height: extracted.docHeight },
      assets,
      rootNode,
    });
  } finally {
    await browser.close();
  }
}
