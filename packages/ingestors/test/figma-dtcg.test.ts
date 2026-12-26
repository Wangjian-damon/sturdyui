import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectTokenMapSchema, RawVisualDocumentSchema } from '@sturdyui/protocol';
import {
  ingestFigmaApi,
  mapFigmaNodeToRawVisualDocument,
  parseW3cDtcgTokens,
  type FigmaFetcher,
  type FigmaFetchResponseLike,
} from '../src/index';

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function makeJsonResponse(body: unknown, status = 200): FigmaFetchResponseLike {
  const textBody = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => textBody,
    arrayBuffer: async () => Buffer.from(textBody, 'utf8').buffer,
  };
}

function makeTextResponse(body: string, status = 200): FigmaFetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => JSON.parse(body),
    text: async () => body,
    arrayBuffer: async () => Buffer.from(body, 'utf8').buffer,
  };
}

function makeBinaryResponse(buf: Buffer, status = 200): FigmaFetchResponseLike {
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      throw new Error('Not JSON');
    },
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => ab,
  };
}

describe('Figma high-fidelity assets & W3C DTCG v2025.10 tokens', () => {
  it('registers deterministic PNG AssetItem entries for Figma IMAGE-fill nodes', async () => {
    const workDir = createTempDir('sturdyui-figma-image-');
    const assetDir = join(workDir, 'assets');

    const figmaPayload = {
      nodes: {
        '10:1': {
          document: {
            id: '10:1',
            name: 'HeroCard',
            type: 'FRAME',
            absoluteBoundingBox: { x: 0, y: 0, width: 375, height: 260 },
            layoutMode: 'VERTICAL',
            children: [
              {
                id: '10:2',
                name: 'BannerPhoto',
                type: 'FRAME',
                absoluteBoundingBox: { x: 16, y: 16, width: 343, height: 140 },
                fills: [
                  { type: 'SOLID', color: { r: 0.086, g: 0.467, b: 1 } },
                  { type: 'IMAGE', imageRef: 'img-hash-abc123', visible: true },
                ],
                cornerRadius: 12,
                children: [
                  {
                    id: '10:3',
                    name: 'OverlayTitle',
                    type: 'TEXT',
                    absoluteBoundingBox: { x: 32, y: 112, width: 180, height: 24 },
                    characters: '春季账单特惠',
                    fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }],
                    style: { fontSize: 16, fontWeight: 600 },
                  },
                ],
              },
              {
                id: '10:4',
                name: 'HiddenImageRect',
                type: 'RECTANGLE',
                absoluteBoundingBox: { x: 16, y: 170, width: 64, height: 64 },
                fills: [{ type: 'IMAGE', imageRef: 'hidden-img', visible: false }],
              },
            ],
          },
        },
      },
    };

    const rawDoc = mapFigmaNodeToRawVisualDocument(figmaPayload, {
      referenceImagePath: join(workDir, 'ref.png'),
      assetOutputDir: assetDir,
    });

    expect(() => RawVisualDocumentSchema.parse(rawDoc)).not.toThrow();

    const bannerNode = rawDoc.rootNode.children[0]!;
    expect(bannerNode.kind).toBe('image');
    expect(bannerNode.assetId).toBe('figma-image-10_2');
    // Image container keeps its overlaid children
    expect(bannerNode.children).toHaveLength(1);
    expect(bannerNode.children[0]?.textPayload?.content).toBe('春季账单特惠');

    const registeredAsset = rawDoc.assets[bannerNode.assetId!];
    expect(registeredAsset).toBeDefined();
    expect(registeredAsset?.kind).toBe('matting-png');
    expect(registeredAsset?.intrinsicWidth).toBe(343);
    expect(registeredAsset?.intrinsicHeight).toBe(140);
    expect(registeredAsset?.matchedIconName).toBe('BannerPhoto');
    expect(existsSync(registeredAsset!.localPath)).toBe(true);

    // Verify deterministic placeholder PNG is genuinely decodable by sharp
    const meta = await sharp(registeredAsset!.localPath).metadata();
    expect(meta.format).toBe('png');
    expect((meta.width ?? 0) > 0 && (meta.height ?? 0) > 0).toBe(true);

    // Hidden IMAGE fill node must NOT be classified as image or register an asset
    const hiddenNode = rawDoc.rootNode.children[1]!;
    expect(hiddenNode.kind).toBe('shape');
    expect(hiddenNode.assetId).toBeUndefined();
    expect(rawDoc.assets['figma-image-10_4']).toBeUndefined();
  });

  it('batch-fetches real SVGs and IMAGE PNGs via injectable fetcher in ingestFigmaApi (offline)', async () => {
    const workDir = createTempDir('sturdyui-figma-api-mock-');
    const assetDir = join(workDir, 'assets');

    const customBackSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M15 18L9 12L15 6"/></svg>';
    const customCheckSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 13L9 17L19 7"/></svg>';
    const refPngBuf = await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 247, g: 248, b: 250, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const avatarPngBuf = await sharp({
      create: { width: 40, height: 40, channels: 4, background: { r: 22, g: 119, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const figmaNodesResponse = {
      nodes: {
        '2:1': {
          document: {
            id: '2:1',
            name: 'OrderHeader',
            type: 'FRAME',
            absoluteBoundingBox: { x: 0, y: 0, width: 375, height: 120 },
            layoutMode: 'HORIZONTAL',
            children: [
              {
                id: '2:2',
                name: 'BackIcon',
                type: 'VECTOR',
                absoluteBoundingBox: { x: 16, y: 16, width: 24, height: 24 },
              },
              {
                id: '2:3',
                name: 'StatusIconGroup',
                type: 'FRAME',
                absoluteBoundingBox: { x: 56, y: 16, width: 24, height: 24 },
                children: [
                  {
                    id: '2:31',
                    name: 'CheckStroke',
                    type: 'VECTOR',
                    absoluteBoundingBox: { x: 58, y: 18, width: 20, height: 20 },
                  },
                ],
              },
              {
                id: '2:4',
                name: 'MerchantAvatar',
                type: 'RECTANGLE',
                absoluteBoundingBox: { x: 96, y: 16, width: 40, height: 40 },
                fills: [{ type: 'IMAGE', imageRef: 'avatar-ref' }],
              },
            ],
          },
        },
      },
    };

    const requestedUrls: string[] = [];
    const mockFetcher: FigmaFetcher = async (url, init) => {
      requestedUrls.push(url);

      if (url.startsWith('https://api.figma.com/v1/files/fileKey123/nodes')) {
        expect(init?.headers?.['X-Figma-Token']).toBe('test-token');
        return makeJsonResponse(figmaNodesResponse);
      }
      if (url.includes('/v1/images/fileKey123?') && url.includes('format=svg')) {
        expect(init?.headers?.['X-Figma-Token']).toBe('test-token');
        const parsedUrl = new URL(url);
        const ids = (parsedUrl.searchParams.get('ids') ?? '').split(',');
        expect(ids).toEqual(['2:2', '2:3']);
        return makeJsonResponse({
          images: {
            '2:2': 'https://cdn.mock.figma/svg/2_2.svg',
            '2:3': 'https://cdn.mock.figma/svg/2_3.svg',
          },
        });
      }
      if (url.includes('/v1/images/fileKey123?') && url.includes('format=png')) {
        const parsedUrl = new URL(url);
        const ids = (parsedUrl.searchParams.get('ids') ?? '').split(',');
        if (ids.includes('2:1')) {
          return makeJsonResponse({ images: { '2:1': 'https://cdn.mock.figma/png/ref.png' } });
        }
        if (ids.includes('2:4')) {
          return makeJsonResponse({ images: { '2:4': 'https://cdn.mock.figma/png/avatar.png' } });
        }
      }
      if (url === 'https://cdn.mock.figma/svg/2_2.svg') {
        return makeTextResponse(customBackSvg);
      }
      if (url === 'https://cdn.mock.figma/svg/2_3.svg') {
        return makeTextResponse(customCheckSvg);
      }
      if (url === 'https://cdn.mock.figma/png/ref.png') {
        return makeBinaryResponse(refPngBuf);
      }
      if (url === 'https://cdn.mock.figma/png/avatar.png') {
        return makeBinaryResponse(avatarPngBuf);
      }

      return makeTextResponse('Not Found', 404);
    };

    const rawDoc = await ingestFigmaApi({
      fileKey: 'fileKey123',
      nodeId: '2:1',
      token: 'test-token',
      assetOutputDir: assetDir,
      fetcher: mockFetcher,
    });

    expect(() => RawVisualDocumentSchema.parse(rawDoc)).not.toThrow();
    expect(existsSync(rawDoc.rawReferenceImagePath)).toBe(true);
    expect(requestedUrls.some((u) => u.includes('format=svg'))).toBe(true);

    const backAsset = rawDoc.assets['figma-asset-2_2'];
    const checkAsset = rawDoc.assets['figma-asset-2_3'];
    const avatarAsset = rawDoc.assets['figma-image-2_4'];

    expect(backAsset?.kind).toBe('extracted-svg');
    expect(readFileSync(backAsset!.localPath, 'utf8')).toBe(customBackSvg);
    expect(checkAsset?.kind).toBe('extracted-svg');
    expect(readFileSync(checkAsset!.localPath, 'utf8')).toBe(customCheckSvg);

    expect(avatarAsset?.kind).toBe('matting-png');
    expect(avatarAsset?.confidence).toBeGreaterThanOrEqual(0.95);
    expect(readFileSync(avatarAsset!.localPath).equals(avatarPngBuf)).toBe(true);
  });

  it('parses W3C DTCG v2025.10 nested JSON tokens with $type inheritance and aliases', () => {
    const dtcgSample: Record<string, unknown> = {
      color: {
        $type: 'color',
        $description: 'Core brand and surface palette',
        primitive: {
          blue500: {
            $value: {
              colorSpace: 'srgb',
              components: [0.086, 0.467, 1],
              alpha: 1,
            },
          },
          canvas: {
            $value: {
              colorSpace: 'srgb',
              components: [0.968, 0.972, 0.98],
              hex: '#f7f8fa',
            },
          },
          ink: {
            $value: '#1f2329',
          },
          white: {
            $value: '#fff',
          },
        },
        semantic: {
          brandPrimary: {
            $value: '{color.primitive.blue500}',
          },
        },
      },
      spacing: {
        $type: 'dimension',
        sm: { $value: { value: 8, unit: 'px' } },
        md: { $value: '12px' },
        lg: { $value: { value: 1, unit: 'rem' } },
      },
      fontSize: {
        $type: 'fontSize',
        body: { $value: { value: 14, unit: 'px' } },
        heading: { $value: '18px' },
      },
      borderRadius: {
        $type: 'borderRadius',
        card: { $value: { value: 12, unit: 'px' } },
        pill: { $value: '999px' },
      },
      aliasLoop: {
        $type: 'color',
        a: { $value: '{aliasLoop.b}' },
        b: { $value: '{aliasLoop.a}' },
      },
    };

    const tokenMap = parseW3cDtcgTokens(dtcgSample, {
      syntaxKind: 'css-var',
      sourceFile: 'figma-variables.tokens.json',
    });

    expect(() => ProjectTokenMapSchema.parse(tokenMap)).not.toThrow();
    expect(tokenMap.syntaxKind).toBe('css-var');

    const byName = new Map(tokenMap.tokens.map((t) => [t.tokenName, t]));

    // sRGB component color object -> #1677FF
    expect(byName.get('--color-primitive-blue500')).toMatchObject({
      category: 'color',
      normalizedHex: '#1677FF',
      sourceFile: 'figma-variables.tokens.json',
    });
    // Alias resolution -> #1677FF
    expect(byName.get('--color-semantic-brand-primary')).toMatchObject({
      category: 'color',
      normalizedHex: '#1677FF',
    });
    // Color object with explicit hex + shorthand #fff
    expect(byName.get('--color-primitive-canvas')?.normalizedHex).toBe('#F7F8FA');
    expect(byName.get('--color-primitive-white')?.normalizedHex).toBe('#FFFFFF');

    // Dimensions (px & rem)
    expect(byName.get('--spacing-sm')).toMatchObject({ category: 'spacing', numericPtValue: 8 });
    expect(byName.get('--spacing-md')).toMatchObject({ category: 'spacing', numericPtValue: 12 });
    expect(byName.get('--spacing-lg')).toMatchObject({ category: 'spacing', numericPtValue: 16 });

    // fontSize & borderRadius categories
    expect(byName.get('--font-size-body')).toMatchObject({
      category: 'font-size',
      numericPtValue: 14,
    });
    expect(byName.get('--font-size-heading')).toMatchObject({
      category: 'font-size',
      numericPtValue: 18,
    });
    expect(byName.get('--border-radius-card')).toMatchObject({
      category: 'radius',
      numericPtValue: 12,
    });
    expect(byName.get('--border-radius-pill')).toMatchObject({
      category: 'radius',
      numericPtValue: 999,
    });

    // Cycle-safe alias loop produces no invalid color token and does not throw
    expect(byName.has('--alias-loop-a')).toBe(false);

    // LESS syntaxKind formatting
    const lessMap = parseW3cDtcgTokens(dtcgSample, { syntaxKind: 'less-var' });
    expect(lessMap.tokens.some((t) => t.tokenName === '@color-semantic-brand-primary')).toBe(true);

    // OKLCH color object converts accurately to sRGB hex (including W3C "none" powerless hue),
    // while unsupported display-p3 without hex is safely skipped
    const wideGamutMap = parseW3cDtcgTokens({
      color: {
        $type: 'color',
        oklchBlue: {
          $value: { colorSpace: 'oklch', components: [0.6, 0.2, 255] },
        },
        oklchWhiteNoneHue: {
          $value: { colorSpace: 'oklch', components: [1, 0, 'none'] },
        },
        p3NoHex: {
          $value: { colorSpace: 'display-p3', components: [0.9, 0.2, 0.1] },
        },
      },
    });
    const oklchTok = wideGamutMap.tokens.find((t) => t.tokenName === '--color-oklch-blue');
    expect(oklchTok?.normalizedHex).toBe('#007DF3');
    const oklchWhiteTok = wideGamutMap.tokens.find(
      (t) => t.tokenName === '--color-oklch-white-none-hue'
    );
    expect(oklchWhiteTok?.normalizedHex).toBe('#FFFFFF');
    expect(
      wideGamutMap.tokens.find((t) => t.tokenName === '--color-p3-no-hex')
    ).toBeUndefined();
  });
});
