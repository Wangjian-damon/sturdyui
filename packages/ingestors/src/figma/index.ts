import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  RawVisualDocumentSchema,
  type AssetItem,
  type BoundingBoxPt,
  type RawVisualDocument,
  type RawVisualNode,
} from '@sturdyui/protocol';
import { createSolidPlaceholderPng, hexToRgbaTuple } from './png-placeholder';

export * from './dtcg-parser';

interface FigmaColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

interface FigmaPaint {
  type?: string;
  visible?: boolean;
  color?: FigmaColor;
  opacity?: number;
  imageRef?: string;
}

interface FigmaTypeStyle {
  fontSize?: number;
  fontWeight?: number;
  lineHeightPx?: number;
  textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
}

interface FigmaNodeLike {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number };
  layoutMode?: 'HORIZONTAL' | 'VERTICAL' | 'NONE';
  itemSpacing?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
  counterAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'BASELINE';
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  cornerRadius?: number;
  rectangleCornerRadii?: [number, number, number, number];
  opacity?: number;
  characters?: string;
  style?: FigmaTypeStyle;
  componentId?: string;
  vectorSvg?: string;
  children?: FigmaNodeLike[];
}

export interface FigmaFetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type FigmaFetcher = (
  url: string,
  init?: { headers?: Record<string, string> }
) => Promise<FigmaFetchResponseLike>;

export interface IngestFigmaJsonOptions {
  jsonPath: string;
  referenceImagePath: string;
  assetOutputDir: string;
}

export interface IngestFigmaApiOptions {
  fileKey: string;
  nodeId: string;
  token: string;
  assetOutputDir: string;
  fetcher?: FigmaFetcher;
}

function rgbaToHex(color?: FigmaColor): string | undefined {
  if (!color) return undefined;
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const r = clampByte(color.r).toString(16).padStart(2, '0');
  const g = clampByte(color.g).toString(16).padStart(2, '0');
  const b = clampByte(color.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

function firstVisibleSolidHex(paints?: FigmaPaint[]): string | undefined {
  if (!Array.isArray(paints)) return undefined;
  const solid = paints.find(
    (p) => p.visible !== false && p.type === 'SOLID' && p.color !== undefined
  );
  return rgbaToHex(solid?.color);
}

function hasImagePaint(paints?: FigmaPaint[]): boolean {
  if (!Array.isArray(paints)) return false;
  return paints.some((p) => p.visible !== false && p.type === 'IMAGE');
}

function mapJustify(
  val?: FigmaNodeLike['primaryAxisAlignItems']
): 'start' | 'center' | 'end' | 'space-between' | undefined {
  switch (val) {
    case 'MIN':
      return 'start';
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'end';
    case 'SPACE_BETWEEN':
      return 'space-between';
    default:
      return undefined;
  }
}

function mapAlign(
  val?: FigmaNodeLike['counterAxisAlignItems']
): 'start' | 'center' | 'end' | 'baseline' | undefined {
  switch (val) {
    case 'MIN':
      return 'start';
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'end';
    case 'BASELINE':
      return 'baseline';
    default:
      return undefined;
  }
}

function mapTextAlign(
  val?: FigmaTypeStyle['textAlignHorizontal']
): 'left' | 'center' | 'right' | undefined {
  switch (val) {
    case 'LEFT':
    case 'JUSTIFIED':
      return 'left';
    case 'CENTER':
      return 'center';
    case 'RIGHT':
      return 'right';
    default:
      return undefined;
  }
}

function isVectorLeafType(type: string): boolean {
  return (
    type === 'VECTOR' ||
    type === 'BOOLEAN_OPERATION' ||
    type === 'STAR' ||
    type === 'LINE' ||
    type === 'REGULAR_POLYGON' ||
    type === 'ELLIPSE'
  );
}

function isIconContainer(node: FigmaNodeLike): boolean {
  const box = node.absoluteBoundingBox;
  if (!box || box.width > 48 || box.height > 48 || box.width <= 0 || box.height <= 0) {
    return false;
  }
  if (/icon|ic_|chevron|arrow|close|search|check/i.test(node.name)) {
    return true;
  }
  if (
    Array.isArray(node.children) &&
    node.children.length > 0 &&
    node.children.every((c) => isVectorLeafType(c.type))
  ) {
    return true;
  }
  return false;
}

function classifyFigmaNodeKind(node: FigmaNodeLike): RawVisualNode['kind'] {
  if (node.type === 'TEXT') {
    return 'text';
  }
  if (hasImagePaint(node.fills)) {
    return 'image';
  }
  if (isVectorLeafType(node.type) || isIconContainer(node)) {
    return 'icon';
  }
  if (/input|textfield|search-input/i.test(node.name)) {
    return 'input';
  }
  if (node.type === 'RECTANGLE' && (!node.children || node.children.length === 0)) {
    return 'shape';
  }
  return 'container';
}

function sanitizeIdForFilename(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]+/g, '_');
}

function collectExportableFigmaNodeIds(root: FigmaNodeLike): {
  iconNodeIds: string[];
  imageNodeIds: string[];
} {
  const iconNodeIds: string[] = [];
  const imageNodeIds: string[] = [];
  const seenIcons = new Set<string>();
  const seenImages = new Set<string>();

  const visit = (node: FigmaNodeLike) => {
    if (node.visible === false) return;
    const kind = classifyFigmaNodeKind(node);
    if (kind === 'icon') {
      if (!node.vectorSvg && !seenIcons.has(node.id)) {
        seenIcons.add(node.id);
        iconNodeIds.push(node.id);
      }
      return;
    }
    if (kind === 'image' && !seenImages.has(node.id)) {
      seenImages.add(node.id);
      imageNodeIds.push(node.id);
    }
    for (const child of node.children ?? []) {
      visit(child);
    }
  };

  visit(root);
  return { iconNodeIds, imageNodeIds };
}

function mapFigmaNode(
  node: FigmaNodeLike,
  origin: { x: number; y: number },
  assetOutputDir: string,
  assets: Record<string, AssetItem>,
  exportedSvgByNodeId?: Record<string, string>,
  exportedImageByNodeId?: Record<string, Uint8Array>
): RawVisualNode {
  const rawBox = node.absoluteBoundingBox ?? { x: origin.x, y: origin.y, width: 0, height: 0 };
  const boxPt: BoundingBoxPt = {
    x: Math.round((rawBox.x - origin.x) * 100) / 100,
    y: Math.round((rawBox.y - origin.y) * 100) / 100,
    width: Math.max(0, Math.round(rawBox.width * 100) / 100),
    height: Math.max(0, Math.round(rawBox.height * 100) / 100),
  };

  const kind = classifyFigmaNodeKind(node);
  let assetId: string | undefined;

  if (kind === 'icon') {
    const safeId = sanitizeIdForFilename(node.id);
    assetId = `figma-asset-${safeId}`;
    const width = Math.max(1, Math.round(boxPt.width || 24));
    const height = Math.max(1, Math.round(boxPt.height || 24));
    const outPath = resolve(assetOutputDir, `${assetId}.svg`);

    const exportedSvg = node.vectorSvg ?? exportedSvgByNodeId?.[node.id];
    if (exportedSvg) {
      writeFileSync(outPath, exportedSvg, 'utf8');
    } else {
      const strokeHex =
        firstVisibleSolidHex(node.strokes) ?? firstVisibleSolidHex(node.fills) ?? '#1F2329';
      const svgStub = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-figma-node="${node.id}"><rect x="1" y="1" width="${Math.max(1, width - 2)}" height="${Math.max(1, height - 2)}" rx="2" fill="none" stroke="${strokeHex}" stroke-width="1.5"/></svg>`;
      writeFileSync(outPath, svgStub, 'utf8');
    }

    assets[assetId] = {
      id: assetId,
      kind: 'extracted-svg',
      localPath: outPath,
      intrinsicWidth: width,
      intrinsicHeight: height,
      matchedIconName: node.name,
      confidence: exportedSvg ? 0.98 : 0.95,
    };
  } else if (kind === 'image') {
    const safeId = sanitizeIdForFilename(node.id);
    assetId = `figma-image-${safeId}`;
    const width = Math.max(1, Math.round(boxPt.width || 64));
    const height = Math.max(1, Math.round(boxPt.height || 64));
    const outPath = resolve(assetOutputDir, `${assetId}.png`);

    const downloadedPng = exportedImageByNodeId?.[node.id];
    if (downloadedPng && downloadedPng.byteLength > 0) {
      writeFileSync(outPath, downloadedPng);
    } else {
      const fallbackHex = firstVisibleSolidHex(node.fills);
      const rgba = fallbackHex ? hexToRgbaTuple(fallbackHex) : ([229, 231, 235, 255] as const);
      writeFileSync(outPath, createSolidPlaceholderPng(width, height, rgba));
    }

    assets[assetId] = {
      id: assetId,
      kind: 'matting-png',
      localPath: outPath,
      intrinsicWidth: width,
      intrinsicHeight: height,
      matchedIconName: node.name,
      confidence: downloadedPng && downloadedPng.byteLength > 0 ? 0.98 : 0.85,
    };
  }

  const fillHex = firstVisibleSolidHex(node.fills);
  const borderColorHex = firstVisibleSolidHex(node.strokes);
  const cornerRadiusPt: [number, number, number, number] | undefined =
    node.rectangleCornerRadii
      ? node.rectangleCornerRadii
      : typeof node.cornerRadius === 'number' && node.cornerRadius > 0
        ? [node.cornerRadius, node.cornerRadius, node.cornerRadius, node.cornerRadius]
        : undefined;

  const rawStyle: RawVisualNode['rawStyle'] = {};
  if (kind === 'text') {
    if (fillHex) rawStyle.textColorHex = fillHex;
  } else {
    if (fillHex) rawStyle.fillHex = fillHex;
  }
  if (borderColorHex) rawStyle.borderColorHex = borderColorHex;
  if (typeof node.strokeWeight === 'number' && node.strokeWeight > 0) {
    rawStyle.borderWidthPt = node.strokeWeight;
  }
  if (cornerRadiusPt) rawStyle.cornerRadiusPt = cornerRadiusPt;
  if (typeof node.opacity === 'number' && node.opacity >= 0 && node.opacity <= 1) {
    rawStyle.opacity = node.opacity;
  }

  const hasLayoutHint =
    node.layoutMode === 'HORIZONTAL' ||
    node.layoutMode === 'VERTICAL' ||
    node.itemSpacing !== undefined ||
    node.paddingTop !== undefined ||
    node.paddingLeft !== undefined;

  const layoutHint: RawVisualNode['layoutHint'] = hasLayoutHint
    ? {
        ...(node.layoutMode === 'HORIZONTAL'
          ? { direction: 'row' as const }
          : node.layoutMode === 'VERTICAL'
            ? { direction: 'col' as const }
            : {}),
        ...(typeof node.itemSpacing === 'number' && node.itemSpacing >= 0
          ? { gapPt: node.itemSpacing }
          : {}),
        ...(node.paddingTop !== undefined ||
        node.paddingRight !== undefined ||
        node.paddingBottom !== undefined ||
        node.paddingLeft !== undefined
          ? {
              paddingPt: [
                node.paddingTop ?? 0,
                node.paddingRight ?? 0,
                node.paddingBottom ?? 0,
                node.paddingLeft ?? 0,
              ] as [number, number, number, number],
            }
          : {}),
        ...(mapJustify(node.primaryAxisAlignItems)
          ? { justify: mapJustify(node.primaryAxisAlignItems) }
          : {}),
        ...(mapAlign(node.counterAxisAlignItems)
          ? { align: mapAlign(node.counterAxisAlignItems) }
          : {}),
      }
    : undefined;

  const textPayload: RawVisualNode['textPayload'] =
    kind === 'text'
      ? {
          content: node.characters ?? node.name,
          fontSizePt: Math.max(1, node.style?.fontSize ?? 14),
          fontWeight: Math.max(100, Math.round(node.style?.fontWeight ?? 400)),
          ...(node.style?.lineHeightPx && node.style.lineHeightPx > 0
            ? { lineHeightPt: node.style.lineHeightPx }
            : {}),
          ...(mapTextAlign(node.style?.textAlignHorizontal)
            ? { textAlign: mapTextAlign(node.style?.textAlignHorizontal) }
            : {}),
        }
      : undefined;

  const visibleChildren =
    kind === 'icon'
      ? []
      : (node.children ?? []).filter((child) => child.visible !== false);

  return {
    id: node.id,
    name: node.name,
    kind,
    boxPt,
    ...(layoutHint ? { layoutHint } : {}),
    ...(Object.keys(rawStyle).length > 0 ? { rawStyle } : {}),
    ...(textPayload ? { textPayload } : {}),
    ...(assetId ? { assetId } : {}),
    ...(node.componentId ? { figmaComponentKey: node.componentId } : {}),
    children: visibleChildren.map((child) =>
      mapFigmaNode(
        child,
        origin,
        assetOutputDir,
        assets,
        exportedSvgByNodeId,
        exportedImageByNodeId
      )
    ),
  };
}

function extractRootFigmaNode(parsed: Record<string, unknown>): FigmaNodeLike {
  if (parsed.nodes && typeof parsed.nodes === 'object') {
    const entries = Object.values(parsed.nodes as Record<string, { document?: FigmaNodeLike }>);
    const firstDoc = entries[0]?.document;
    if (firstDoc) return firstDoc;
  }
  if (parsed.document && typeof parsed.document === 'object') {
    const doc = parsed.document as FigmaNodeLike;
    if (
      doc.type === 'DOCUMENT' &&
      doc.children?.[0]?.type === 'CANVAS' &&
      doc.children[0].children?.[0]
    ) {
      return doc.children[0].children[0];
    }
    return doc;
  }
  if (typeof parsed.id === 'string' && typeof parsed.type === 'string') {
    return parsed as unknown as FigmaNodeLike;
  }
  throw new Error(
    'Unsupported Figma JSON structure: expected document, nodes, or Figma node root.'
  );
}

export function mapFigmaNodeToRawVisualDocument(
  figmaPayload: Record<string, unknown>,
  options: {
    referenceImagePath: string;
    assetOutputDir: string;
    exportedSvgByNodeId?: Record<string, string>;
    exportedImageByNodeId?: Record<string, Uint8Array>;
  }
): RawVisualDocument {
  const preNormalized = RawVisualDocumentSchema.safeParse(figmaPayload);
  if (preNormalized.success) {
    return preNormalized.data;
  }

  mkdirSync(resolve(options.assetOutputDir), { recursive: true });
  const rootFigma = extractRootFigmaNode(figmaPayload);
  const rootBox = rootFigma.absoluteBoundingBox ?? { x: 0, y: 0, width: 375, height: 812 };
  const origin = { x: rootBox.x, y: rootBox.y };
  const assets: Record<string, AssetItem> = {};

  const rootNode = mapFigmaNode(
    rootFigma,
    origin,
    resolve(options.assetOutputDir),
    assets,
    options.exportedSvgByNodeId,
    options.exportedImageByNodeId
  );

  return RawVisualDocumentSchema.parse({
    sourceType: 'figma',
    rawReferenceImagePath: options.referenceImagePath,
    viewportPt: {
      width: Math.max(1, rootBox.width),
      height: Math.max(1, rootBox.height),
    },
    assets,
    rootNode,
  });
}

export async function ingestFigmaJson(
  options: IngestFigmaJsonOptions
): Promise<RawVisualDocument> {
  const rawText = readFileSync(resolve(options.jsonPath), 'utf8');
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  return mapFigmaNodeToRawVisualDocument(parsed, {
    referenceImagePath: options.referenceImagePath,
    assetOutputDir: options.assetOutputDir,
  });
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function ingestFigmaApi(
  options: IngestFigmaApiOptions
): Promise<RawVisualDocument> {
  const token = options.token || process.env.FIGMA_TOKEN;
  if (!token) {
    throw new Error(
      'Figma REST API token missing: pass options.token or set FIGMA_TOKEN environment variable.'
    );
  }

  const doFetch: FigmaFetcher = options.fetcher ?? fetch;
  const assetDir = resolve(options.assetOutputDir);
  mkdirSync(assetDir, { recursive: true });

  const nodeResp = await doFetch(
    `https://api.figma.com/v1/files/${encodeURIComponent(options.fileKey)}/nodes?ids=${encodeURIComponent(options.nodeId)}`,
    { headers: { 'X-Figma-Token': token } }
  );
  if (!nodeResp.ok) {
    throw new Error(`Figma nodes API failed with HTTP ${nodeResp.status}`);
  }
  const payload = (await nodeResp.json()) as Record<string, unknown>;

  const refPath = resolve(assetDir, `figma-${sanitizeIdForFilename(options.nodeId)}-ref.png`);
  const imgResp = await doFetch(
    `https://api.figma.com/v1/images/${encodeURIComponent(options.fileKey)}?ids=${encodeURIComponent(options.nodeId)}&format=png&scale=2`,
    { headers: { 'X-Figma-Token': token } }
  );
  if (imgResp.ok) {
    const imgJson = (await imgResp.json()) as { images?: Record<string, string | null> };
    const imageUrl = imgJson.images?.[options.nodeId];
    if (imageUrl) {
      const binResp = await doFetch(imageUrl);
      if (binResp.ok) {
        const buf = Buffer.from(await binResp.arrayBuffer());
        writeFileSync(refPath, buf);
      }
    }
  }

  const exportedSvgByNodeId: Record<string, string> = {};
  const exportedImageByNodeId: Record<string, Uint8Array> = {};

  if (!RawVisualDocumentSchema.safeParse(payload).success) {
    const rootFigma = extractRootFigmaNode(payload);
    const { iconNodeIds, imageNodeIds } = collectExportableFigmaNodeIds(rootFigma);

    for (const chunk of chunkArray(iconNodeIds, 50)) {
      const svgListResp = await doFetch(
        `https://api.figma.com/v1/images/${encodeURIComponent(options.fileKey)}?ids=${encodeURIComponent(chunk.join(','))}&format=svg`,
        { headers: { 'X-Figma-Token': token } }
      );
      if (!svgListResp.ok) continue;
      const svgJson = (await svgListResp.json()) as { images?: Record<string, string | null> };
      for (const id of chunk) {
        const svgUrlOrBody = svgJson.images?.[id];
        if (!svgUrlOrBody) continue;
        if (svgUrlOrBody.trimStart().startsWith('<svg')) {
          exportedSvgByNodeId[id] = svgUrlOrBody;
        } else {
          const svgContentResp = await doFetch(svgUrlOrBody);
          if (svgContentResp.ok) {
            const svgText = await svgContentResp.text();
            if (svgText.trim().length > 0) {
              exportedSvgByNodeId[id] = svgText;
            }
          }
        }
      }
    }

    for (const chunk of chunkArray(imageNodeIds, 50)) {
      const pngListResp = await doFetch(
        `https://api.figma.com/v1/images/${encodeURIComponent(options.fileKey)}?ids=${encodeURIComponent(chunk.join(','))}&format=png&scale=2`,
        { headers: { 'X-Figma-Token': token } }
      );
      if (!pngListResp.ok) continue;
      const pngJson = (await pngListResp.json()) as { images?: Record<string, string | null> };
      for (const id of chunk) {
        const pngUrl = pngJson.images?.[id];
        if (!pngUrl) continue;
        const binResp = await doFetch(pngUrl);
        if (binResp.ok) {
          const buf = Buffer.from(await binResp.arrayBuffer());
          if (buf.byteLength > 0) {
            exportedImageByNodeId[id] = buf;
          }
        }
      }
    }
  }

  return mapFigmaNodeToRawVisualDocument(payload, {
    referenceImagePath: refPath,
    assetOutputDir: assetDir,
    exportedSvgByNodeId,
    exportedImageByNodeId,
  });
}
