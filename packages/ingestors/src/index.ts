import { RawVisualDocumentSchema, type RawVisualDocument } from '@sturdyui/protocol';
import { ingestFigmaApi, ingestFigmaJson } from './figma/index';
import { ingestLanhu } from './lanhu/index';
import { ingestScreenshot } from './screenshot/index';

export * from './asset-registry';
export * from './builtin-icon-pack';
export * from './asset-transparency';
export * from './moodboard';
export * from './runtime-probes';
export * from './choreography-parity';
export * from './figma/index';
export * from './lanhu/index';
export * from './screenshot/index';

export type DesignInputSource =
  | { kind: 'figma-json'; jsonPath: string; referenceImagePath: string; assetOutputDir: string }
  | { kind: 'figma-api'; fileKey: string; nodeId: string; token: string; assetOutputDir: string }
  | { kind: 'lanhu'; urlOrSnapshotPath: string; storageStatePath?: string; assetOutputDir: string }
  | {
      kind: 'screenshot';
      imagePath: string;
      iconRegistryDbPath?: string;
      useBuiltinIconPack?: boolean;
      assetOutputDir: string;
    };

/**
 * M3 Core Entry: Normalizes Figma, Lanhu, or pure Screenshot inputs into a unified RawVisualDocument
 * with deterministically extracted SVG/PNG assets (never LLM-handwritten SVG paths).
 */
export async function ingestDesignSource(
  source: DesignInputSource
): Promise<RawVisualDocument> {
  let rawDoc: RawVisualDocument;

  switch (source.kind) {
    case 'figma-json':
      rawDoc = await ingestFigmaJson({
        jsonPath: source.jsonPath,
        referenceImagePath: source.referenceImagePath,
        assetOutputDir: source.assetOutputDir,
      });
      break;
    case 'figma-api':
      rawDoc = await ingestFigmaApi({
        fileKey: source.fileKey,
        nodeId: source.nodeId,
        token: source.token,
        assetOutputDir: source.assetOutputDir,
      });
      break;
    case 'lanhu':
      rawDoc = await ingestLanhu({
        urlOrSnapshotPath: source.urlOrSnapshotPath,
        storageStatePath: source.storageStatePath,
        assetOutputDir: source.assetOutputDir,
      });
      break;
    case 'screenshot':
      rawDoc = await ingestScreenshot({
        imagePath: source.imagePath,
        iconRegistryDbPath: source.iconRegistryDbPath,
        useBuiltinIconPack: source.useBuiltinIconPack,
        assetOutputDir: source.assetOutputDir,
      });
      break;
  }

  return RawVisualDocumentSchema.parse(rawDoc);
}
