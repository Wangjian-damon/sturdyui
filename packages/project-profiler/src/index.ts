import {
  ProjectProfileSchema,
  type HostWrapperConfig,
  type ProjectProfile,
  type TargetDialect,
} from '@sturdyui/protocol';
import { harvestComponentManifest } from './ast-harvester';
import { discoverProjectContracts } from './design-motion-contracts';
import { harvestProjectTokens } from './token-snapper';

export * from './ast-harvester';
export * from './token-snapper';
export * from './source-loc-plugin';
export * from './taro-static-auditor';
export * from './motion-craft-auditor';
export * from './aesthetic-packs';
export * from './design-motion-contracts';
export * from './codegen/index';

export interface HarvestProfileOptions {
  projectName: string;
  repoRoot: string;
  mode: 'greenfield' | 'brownfield';
  targetDialect: TargetDialect;
  componentGlobs?: string[];
  pageGlobs?: string[];
  styleGlobs?: string[];
  hostWrapper?: HostWrapperConfig;
}

/**
 * M4 Core Entry: Harvests an existing brownfield repository (or initializes a greenfield profile)
 * with AST-extracted ComponentManifest, fuzzy-snappable ProjectTokenMap, and optional
 * root-level DESIGN.md / MOTION.md contracts.
 */
export async function harvestProjectProfile(
  options: HarvestProfileOptions
): Promise<ProjectProfile> {
  const componentManifest = harvestComponentManifest({
    repoRoot: options.repoRoot,
    targetDialect: options.targetDialect,
    componentGlobs: options.componentGlobs,
    pageGlobs: options.pageGlobs,
  });

  const tokenMap = harvestProjectTokens({
    repoRoot: options.repoRoot,
    styleGlobs: options.styleGlobs,
  });

  const { designContract, motionContract } = discoverProjectContracts(
    options.repoRoot
  );

  return ProjectProfileSchema.parse({
    projectName: options.projectName,
    mode: options.mode,
    repoRoot: options.repoRoot,
    targetDialect: options.targetDialect,
    componentManifest,
    tokenMap,
    ...(options.hostWrapper ? { hostWrapper: options.hostWrapper } : {}),
    ...(designContract ? { designContract } : {}),
    ...(motionContract ? { motionContract } : {}),
  });
}
