import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  extractMoodboardVisualSeed,
  ingestDesignSource,
} from '@sturdyui/ingestors';
import { compileRawToDesignIntent } from '@sturdyui/intent-compiler';
import {
  formatHumanHandoffBriefMarkdown,
  generateSignoffBoardHtml,
} from '@sturdyui/probes-host';
import {
  auditMotionCraft,
  auditTaroCompatibility,
  createDefaultMotionContract,
  getDefaultMotionPresetForArchetype,
  harvestProjectProfile,
  inferDesignArchetypeFromBrief,
  parseMotionMarkdown,
  renderDesignMarkdown,
  renderMotionMarkdown,
  synthesizeDesignContract,
  synthesizeDialectCode,
  writeProjectDesignContracts,
  type DesignArchetypeId,
  type MotionAuditFile,
  type MotionPresetId,
  type TaroAuditFile,
} from '@sturdyui/project-profiler';
import {
  ChaosScenarioSchema,
  DesignIntentDocumentSchema,
  FastLoopReportSchema,
  HostRenderSnapshotSchema,
  HumanHandoffBriefSchema,
  InvariantViolationSchema,
  ProductionGateSummarySchema,
  ProjectProfileSchema,
  QuantizeModeSchema,
  RawVisualDocumentSchema,
  TargetDialectSchema,
  type ProductionGateSummary,
} from '@sturdyui/protocol';
import { runFastLoopVerification } from '@sturdyui/verifiers-fast';
import {
  CheckSceneSchema,
  MotionInteractionProbeSchema,
  runSturdyUiCheck,
} from './check';
import {
  collectMotionAuditFilesFromDir,
  collectTaroAuditFilesFromDir,
} from './file-collectors';

export {
  collectMotionAuditFilesFromDir,
  collectTaroAuditFilesFromDir,
  type CollectTaroAuditOptions,
} from './file-collectors';

function writeJsonFile(filePath: string, data: unknown): string {
  const abs = resolve(filePath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, JSON.stringify(data, null, 2), 'utf8');
  return abs;
}

function loadJsonArg<T>(
  inlineValue: T | undefined,
  filePath: string | undefined,
  label: string
): unknown {
  if (inlineValue !== undefined) return inlineValue;
  if (filePath) {
    return JSON.parse(readFileSync(resolve(filePath), 'utf8'));
  }
  throw new Error(
    `Missing required ${label}: provide either inline object or file path.`
  );
}

export function createSturdyUiMcpServer(): McpServer {
  const server = new McpServer({
    name: 'sturdyui',
    version: '0.1.1',
  });

  // 1. sturdyui_compile_design_to_ir
  server.registerTool(
    'sturdyui_compile_design_to_ir',
    {
      description:
        'Ingests a Figma JSON, Figma REST API node, Lanhu snapshot, pure screenshot, or pre-normalized RawVisualDocument and compiles it into an elastic DesignIntentDocument.',
      inputSchema: {
        rawVisualJsonPath: z.string().optional(),
        sourceKind: z
          .enum(['figma-json', 'figma-api', 'lanhu', 'screenshot'])
          .optional(),
        sourceInputPath: z.string().optional(),
        figmaFileKey: z.string().optional(),
        figmaNodeId: z.string().optional(),
        figmaToken: z.string().optional(),
        referenceImagePath: z.string().optional(),
        assetOutputDir: z.string().optional(),
        iconRegistryDbPath: z.string().optional(),
        quantizeMode: QuantizeModeSchema.optional(),
        spacingGridUnitPt: z.union([z.literal(4), z.literal(8)]).optional(),
        enableLlmSemanticPass: z.boolean().optional(),
        outputPath: z.string().optional(),
      },
    },
    async (args) => {
      let rawDoc;
      if (args.rawVisualJsonPath) {
        const rawJson = JSON.parse(
          readFileSync(resolve(args.rawVisualJsonPath), 'utf8')
        );
        rawDoc = RawVisualDocumentSchema.parse(rawJson);
      } else if (args.sourceKind === 'figma-api') {
        if (!args.figmaFileKey || !args.figmaNodeId) {
          throw new Error(
            'sourceKind="figma-api" requires figmaFileKey and figmaNodeId (plus figmaToken or FIGMA_TOKEN env var).'
          );
        }
        const assetDir =
          args.assetOutputDir ?? resolve(process.cwd(), '.sturdyui/assets');
        rawDoc = await ingestDesignSource({
          kind: 'figma-api',
          fileKey: args.figmaFileKey,
          nodeId: args.figmaNodeId,
          token: args.figmaToken ?? process.env.FIGMA_TOKEN ?? '',
          assetOutputDir: assetDir,
        });
      } else if (args.sourceKind && args.sourceInputPath) {
        const assetDir =
          args.assetOutputDir ?? resolve(process.cwd(), '.sturdyui/assets');
        if (args.sourceKind === 'figma-json') {
          rawDoc = await ingestDesignSource({
            kind: 'figma-json',
            jsonPath: args.sourceInputPath,
            referenceImagePath: args.referenceImagePath ?? args.sourceInputPath,
            assetOutputDir: assetDir,
          });
        } else if (args.sourceKind === 'lanhu') {
          rawDoc = await ingestDesignSource({
            kind: 'lanhu',
            urlOrSnapshotPath: args.sourceInputPath,
            assetOutputDir: assetDir,
          });
        } else {
          rawDoc = await ingestDesignSource({
            kind: 'screenshot',
            imagePath: args.sourceInputPath,
            iconRegistryDbPath: args.iconRegistryDbPath,
            assetOutputDir: assetDir,
          });
        }
      } else {
        throw new Error(
          'Provide either rawVisualJsonPath, (sourceKind="figma-api" + figmaFileKey + figmaNodeId), or (sourceKind + sourceInputPath).'
        );
      }

      const intentDoc = await compileRawToDesignIntent(rawDoc, {
        quantizeMode: args.quantizeMode ?? 'strict-system',
        spacingGridUnitPt: args.spacingGridUnitPt ?? 4,
        enableLlmSemanticPass: args.enableLlmSemanticPass ?? false,
      });

      if (args.outputPath) {
        writeJsonFile(args.outputPath, intentDoc);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(intentDoc, null, 2) }],
      };
    }
  );

  // 2. sturdyui_harvest_project_profile
  server.registerTool(
    'sturdyui_harvest_project_profile',
    {
      description:
        'Scans a greenfield or brownfield repository via ts-morph AST and style parsers to produce a ProjectProfile with ComponentManifest and ProjectTokenMap.',
      inputSchema: {
        projectName: z.string().min(1),
        repoRoot: z.string().min(1),
        mode: z.enum(['greenfield', 'brownfield']),
        targetDialect: TargetDialectSchema,
        componentGlobs: z.array(z.string()).optional(),
        pageGlobs: z.array(z.string()).optional(),
        styleGlobs: z.array(z.string()).optional(),
        outputPath: z.string().optional(),
      },
    },
    async (args) => {
      const profile = await harvestProjectProfile({
        projectName: args.projectName,
        repoRoot: args.repoRoot,
        mode: args.mode,
        targetDialect: args.targetDialect,
        componentGlobs: args.componentGlobs,
        pageGlobs: args.pageGlobs,
        styleGlobs: args.styleGlobs,
      });

      if (args.outputPath) {
        writeJsonFile(args.outputPath, profile);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(profile, null, 2) }],
      };
    }
  );

  // 3. sturdyui_generate_target_code
  server.registerTool(
    'sturdyui_generate_target_code',
    {
      description:
        'Synthesizes target-dialect UI code (h5-react, weapp-taro, ios-swiftui) from a DesignIntentDocument and ProjectProfile with fuzzy token snapping and component reuse.',
      inputSchema: {
        intentDocPath: z.string().optional(),
        intentDoc: z.record(z.string(), z.unknown()).optional(),
        profilePath: z.string().optional(),
        profile: z.record(z.string(), z.unknown()).optional(),
        outputDir: z.string().optional(),
      },
    },
    async (args) => {
      const intentDoc = DesignIntentDocumentSchema.parse(
        loadJsonArg(args.intentDoc, args.intentDocPath, 'intentDoc')
      );
      const profile = ProjectProfileSchema.parse(
        loadJsonArg(args.profile, args.profilePath, 'profile')
      );

      const bundle = await synthesizeDialectCode(intentDoc, profile);

      if (args.outputDir) {
        const outBase = resolve(args.outputDir);
        for (const file of bundle.files) {
          const target = resolve(outBase, file.relativePath);
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, file.content, 'utf8');
        }
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(bundle, null, 2) }],
      };
    }
  );

  // 4. sturdyui_verify_fast_loop
  server.registerTool(
    'sturdyui_verify_fast_loop',
    {
      description:
        'Runs Playwright Chromium 4-Tier Production Quality Gate: Gate L1 (Intent Alignment + WCAG + Runtime Hygiene), Gate L1.5 (Runtime Motion Craft + Interactive Probes), Gate L2 (5-state Chaos Geometry + Ratchet Convergence), and Gate L3 (Pixel SSIM + Diff Heatmap).',
      inputSchema: {
        targetUrlOrFilePath: z.string().min(1),
        intentDocPath: z.string().optional(),
        intentDoc: z.record(z.string(), z.unknown()).optional(),
        scenarios: z.array(ChaosScenarioSchema).optional(),
        viewportPt: z
          .object({
            width: z.number().positive(),
            height: z.number().positive(),
          })
          .optional(),
        legacyBaselineDbPath: z.string().optional(),
        maxRatchetRounds: z.number().int().positive().optional(),
        enableIntentAlignment: z.boolean().optional(),
        opaqueNodeIds: z.array(z.string()).optional(),
        strictWcagAA: z.boolean().optional(),
        respectDesignIntentContrast: z.boolean().optional(),
        copyCheckMode: z.enum(['off', 'static-labels', 'strict-all']).optional(),
        enableRuntimeHygiene: z.boolean().optional(),
        referenceImagePath: z.string().optional(),
        pixelDiffOutputDir: z.string().optional(),
        emitDiffHeatmap: z.boolean().optional(),
        pixelMode: z
          .enum(['design-reference-masked', 'baseline-regression'])
          .optional(),
        minSsim: z.number().min(0).max(1).optional(),
        minMediaRegionSsim: z.number().min(0).max(1).optional(),
        maxMediaRegionColorDelta: z.number().min(0).max(442).optional(),
        maxPixelDiffRatio: z.number().min(0).max(1).optional(),
        enableMotionCraftRuntime: z.boolean().optional(),
        motionMdPath: z.string().optional(),
        motionInteractionProbes: z.array(MotionInteractionProbeSchema).optional(),
        freezeMotionForStaticGates: z.boolean().optional(),
        outputPath: z.string().optional(),
      },
    },
    async (args) => {
      const intentDoc =
        args.intentDoc !== undefined || args.intentDocPath
          ? DesignIntentDocumentSchema.parse(
              loadJsonArg(args.intentDoc, args.intentDocPath, 'intentDoc')
            )
          : undefined;
      const motionContract = args.motionMdPath
        ? parseMotionMarkdown(
            readFileSync(resolve(args.motionMdPath), 'utf8'),
            resolve(args.motionMdPath)
          )
        : undefined;

      const report = await runFastLoopVerification({
        targetUrlOrFilePath: args.targetUrlOrFilePath,
        intentDoc,
        scenarios: args.scenarios,
        viewportPt: args.viewportPt,
        legacyBaselineDbPath: args.legacyBaselineDbPath,
        maxRatchetRounds: args.maxRatchetRounds,
        enableIntentAlignment: args.enableIntentAlignment,
        opaqueNodeIds: args.opaqueNodeIds
          ? new Set(args.opaqueNodeIds)
          : undefined,
        strictWcagAA: args.strictWcagAA,
        respectDesignIntentContrast: args.respectDesignIntentContrast,
        copyCheckMode: args.copyCheckMode,
        enableRuntimeHygiene: args.enableRuntimeHygiene,
        referenceImagePath: args.referenceImagePath,
        pixelDiffOutputDir: args.pixelDiffOutputDir,
        emitDiffHeatmap: args.emitDiffHeatmap,
        pixelMode: args.pixelMode,
        minSsim: args.minSsim,
        minMediaRegionSsim: args.minMediaRegionSsim,
        maxMediaRegionColorDelta: args.maxMediaRegionColorDelta,
        maxPixelDiffRatio: args.maxPixelDiffRatio,
        enableMotionCraftRuntime: args.enableMotionCraftRuntime,
        motionContract,
        motionInteractionProbes: args.motionInteractionProbes,
        freezeMotionForStaticGates: args.freezeMotionForStaticGates,
      });

      if (args.outputPath) {
        writeJsonFile(args.outputPath, report);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
      };
    }
  );

  // 5. sturdyui_generate_signoff_board
  server.registerTool(
    'sturdyui_generate_signoff_board',
    {
      description:
        'On-demand debug tool: generates a zero-CDN, single-file HTML Production Signoff Dashboard comparing Original Design, Host BASELINE, optional Pixel Diff Heatmap, and Host LONG_3X_STRESS. Prefer sturdyui_format_handoff_brief for routine passed handoffs.',
      inputSchema: {
        title: z.string().min(1),
        rawReferenceImagePath: z.string().min(1),
        snapshotsJsonPath: z.string().optional(),
        snapshots: z.array(HostRenderSnapshotSchema).optional(),
        violationsJsonPath: z.string().optional(),
        violations: z.array(InvariantViolationSchema).optional(),
        productionGateJsonPath: z.string().optional(),
        productionGate: ProductionGateSummarySchema.optional(),
        fastReportJsonPath: z.string().optional(),
        outputHtmlPath: z.string().min(1),
      },
    },
    async (args) => {
      const rawSnapshots = loadJsonArg(
        args.snapshots,
        args.snapshotsJsonPath,
        'snapshots'
      );
      const snapshots = z.array(HostRenderSnapshotSchema).parse(rawSnapshots);

      let violations = args.violations;
      let productionGate: ProductionGateSummary | undefined = args.productionGate;

      if (args.fastReportJsonPath) {
        const fastReport = FastLoopReportSchema.parse(
          JSON.parse(readFileSync(resolve(args.fastReportJsonPath), 'utf8'))
        );
        if (!violations) {
          violations = fastReport.violations;
        }
        if (!productionGate && fastReport.productionGate) {
          productionGate = fastReport.productionGate;
        }
      }

      if (!violations && args.violationsJsonPath) {
        const parsed = JSON.parse(
          readFileSync(resolve(args.violationsJsonPath), 'utf8')
        ) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === 'object' && 'violations' in parsed
            ? (parsed as { violations: unknown }).violations
            : [];
        violations = z.array(InvariantViolationSchema).parse(arr);
        if (
          !productionGate &&
          parsed &&
          typeof parsed === 'object' &&
          'productionGate' in parsed &&
          (parsed as { productionGate?: unknown }).productionGate !== undefined
        ) {
          productionGate = ProductionGateSummarySchema.parse(
            (parsed as { productionGate: unknown }).productionGate
          );
        }
      }

      if (!productionGate && args.productionGateJsonPath) {
        const parsed = JSON.parse(
          readFileSync(resolve(args.productionGateJsonPath), 'utf8')
        ) as unknown;
        const gatePayload =
          parsed &&
          typeof parsed === 'object' &&
          'productionGate' in parsed &&
          (parsed as { productionGate?: unknown }).productionGate !== undefined
            ? (parsed as { productionGate: unknown }).productionGate
            : parsed;
        productionGate = ProductionGateSummarySchema.parse(gatePayload);
      }

      const outputHtmlPath = await generateSignoffBoardHtml({
        title: args.title,
        rawReferenceImagePath: args.rawReferenceImagePath,
        snapshots,
        violations,
        productionGate,
        outputHtmlPath: args.outputHtmlPath,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                outputHtmlPath,
                snapshotCount: snapshots.length,
                violationCount: violations?.length ?? 0,
                hasProductionGate: Boolean(productionGate),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 6. sturdyui_audit_taro_static
  server.registerTool(
    'sturdyui_audit_taro_static',
    {
      description:
        'Runs static Taro/WeChat Mini Program compatibility auditing on generated or existing TSX/CSS/LESS/SCSS files to catch unsupported selectors, missing safe-area bottom insets, Button ::after resets, flex overflow traps, and unsnapped hardcoded colors.',
      inputSchema: {
        dirPath: z.string().optional(),
        files: z
          .array(
            z.object({
              relativePath: z.string().min(1),
              content: z.string(),
            })
          )
          .optional(),
        profilePath: z.string().optional(),
        profile: z.record(z.string(), z.unknown()).optional(),
        checkVirtualHost: z.boolean().optional(),
        outputPath: z.string().optional(),
      },
    },
    async (args) => {
      const files: TaroAuditFile[] = args.files
        ? args.files
        : args.dirPath
          ? collectTaroAuditFilesFromDir(args.dirPath)
          : (() => {
              throw new Error(
                'sturdyui_audit_taro_static requires either dirPath or files.'
              );
            })();

      const profile =
        args.profile !== undefined || args.profilePath
          ? ProjectProfileSchema.parse(
              loadJsonArg(args.profile, args.profilePath, 'profile')
            )
          : undefined;

      const auditResult = auditTaroCompatibility(files, {
        tokenMap: profile?.tokenMap,
        checkVirtualHost: args.checkVirtualHost,
      });

      if (args.outputPath) {
        writeJsonFile(args.outputPath, auditResult);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(auditResult, null, 2) }],
      };
    }
  );

  // 7. sturdyui_format_handoff_brief
  server.registerTool(
    'sturdyui_format_handoff_brief',
    {
      description:
        'Formats a concise, human-by-exception Markdown delivery brief (what passed, how to open the target deliverable directly, items requiring human product/design sign-off, and an optional Inference Ledger `inferredDecisions` listing AI-inferred choices missing from static screenshots/moodboards such as fonts, states, breakpoints, motion, or added views) without generating heavy HTML dashboards.',
      inputSchema: {
        briefJsonPath: z.string().optional(),
        brief: z.record(z.string(), z.unknown()).optional(),
        outputMarkdownPath: z.string().optional(),
      },
    },
    async (args) => {
      const brief = HumanHandoffBriefSchema.parse(
        loadJsonArg(args.brief, args.briefJsonPath, 'brief')
      );
      const markdown = formatHumanHandoffBriefMarkdown(brief);
      if (args.outputMarkdownPath) {
        const abs = resolve(args.outputMarkdownPath);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, markdown, 'utf8');
      }
      return {
        content: [{ type: 'text', text: markdown }],
      };
    }
  );

  // 8. sturdyui_audit_motion_craft
  server.registerTool(
    'sturdyui_audit_motion_craft',
    {
      description:
        'Runs static MOTION.md (SPEC v2.0) & UI Craft auditing across CSS/LESS/SCSS/WXSS/TSX/Vue/HTML files to catch transition:all, layout-property animations, scale(0), unscoped :hover, missing prefers-reduced-motion, excessive durations, truncate without min-w-0, and Mini Program touchmove setData.',
      inputSchema: {
        dirPath: z.string().optional(),
        files: z
          .array(
            z.object({
              relativePath: z.string().min(1),
              content: z.string(),
            })
          )
          .optional(),
        motionMdPath: z.string().optional(),
        profilePath: z.string().optional(),
        maxTransitionDurationMs: z.number().positive().max(1000).optional(),
        checkUnscopedHover: z.boolean().optional(),
        outputPath: z.string().optional(),
      },
    },
    async (args) => {
      const files: MotionAuditFile[] = args.files
        ? args.files
        : args.dirPath
          ? collectMotionAuditFilesFromDir(args.dirPath)
          : (() => {
              throw new Error(
                'sturdyui_audit_motion_craft requires either dirPath or files.'
              );
            })();

      const motionContract = args.motionMdPath
        ? parseMotionMarkdown(
            readFileSync(resolve(args.motionMdPath), 'utf8'),
            resolve(args.motionMdPath)
          )
        : args.profilePath
          ? ProjectProfileSchema.parse(
              JSON.parse(readFileSync(resolve(args.profilePath), 'utf8'))
            ).motionContract
          : undefined;

      const auditResult = auditMotionCraft(files, {
        motionContract,
        maxTransitionDurationMs: args.maxTransitionDurationMs,
        checkUnscopedHover: args.checkUnscopedHover,
      });

      if (args.outputPath) {
        writeJsonFile(args.outputPath, auditResult);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(auditResult, null, 2) }],
      };
    }
  );

  // 9. sturdyui_export_design_contracts
  server.registerTool(
    'sturdyui_export_design_contracts',
    {
      description:
        'Distills verified DesignIntentDocument(s) and/or a repository ProjectProfile into locked, human- and AI-readable DESIGN.md + MOTION.md contracts so future features can be built natively in-system without needing dedicated Figma mockups. Automatically preserves existing ## Variants when refreshing DESIGN.md.',
      inputSchema: {
        projectName: z.string().min(1),
        repoRoot: z.string().optional(),
        mode: z.enum(['greenfield', 'brownfield']).optional(),
        targetDialect: TargetDialectSchema.optional(),
        profilePath: z.string().optional(),
        profile: z.record(z.string(), z.unknown()).optional(),
        intentDocPaths: z.array(z.string()).optional(),
        intentDocs: z.array(z.record(z.string(), z.unknown())).optional(),
        archetype: z
          .enum([
            'wechat-utility',
            'apple-tactile',
            'linear-craft',
            'editorial-warm',
          ])
          .optional(),
        moodboardImagePath: z.string().min(1).optional(),
        brief: z.string().min(1).optional(),
        accentHex: z.string().min(1).optional(),
        motionPreset: z.enum(['standard', 'wechat', 'linear', 'apple']).optional(),
        motionMdPath: z.string().optional(),
        authorityRule: z
          .enum(['design-file-overrides-contract', 'contract-is-source-of-truth'])
          .optional(),
        genre: z.string().min(1).optional(),
        surfacePolarity: z.enum(['light', 'dark']).optional(),
        preserveExistingVariants: z.boolean().optional(),
        outputDir: z.string().optional(),
      },
    },
    async (args) => {
      let profile =
        args.profile !== undefined || args.profilePath
          ? ProjectProfileSchema.parse(
              loadJsonArg(args.profile, args.profilePath, 'profile')
            )
          : undefined;

      if (!profile && args.repoRoot) {
        profile = await harvestProjectProfile({
          projectName: args.projectName,
          repoRoot: args.repoRoot,
          mode: args.mode ?? 'brownfield',
          targetDialect: args.targetDialect ?? 'h5-react',
        });
      }

      const intentDocs = [
        ...(args.intentDocs ?? []).map((doc) =>
          DesignIntentDocumentSchema.parse(doc)
        ),
        ...(args.intentDocPaths ?? []).map((p) =>
          DesignIntentDocumentSchema.parse(
            JSON.parse(readFileSync(resolve(p), 'utf8'))
          )
        ),
      ];

      const effectiveDialect = profile?.targetDialect ?? args.targetDialect;
      const hasRepoColors = Boolean(
        profile?.tokenMap.tokens.some(
          (t) => t.category === 'color' && Boolean(t.normalizedHex)
        )
      );
      const moodboardSeed = args.moodboardImagePath
        ? await extractMoodboardVisualSeed(args.moodboardImagePath)
        : undefined;

      const resolvedArchetype: DesignArchetypeId | undefined =
        args.archetype ??
        (intentDocs.length === 0 && !hasRepoColors
          ? moodboardSeed
            ? moodboardSeed.recommendedArchetype
            : args.brief
              ? inferDesignArchetypeFromBrief(args.brief, effectiveDialect)
              : undefined
          : undefined);

      const designContract = synthesizeDesignContract({
        projectName: args.projectName,
        profile,
        intentDocs,
        archetype: resolvedArchetype,
        brief: args.brief,
        moodboardSeed,
        accentHex: args.accentHex,
        targetPlatforms: args.targetDialect ? [args.targetDialect] : undefined,
        authorityRule: args.authorityRule,
        genre: args.genre,
        surfacePolarity: args.surfacePolarity,
      });

      const defaultPreset: MotionPresetId =
        args.motionPreset ??
        (resolvedArchetype
          ? getDefaultMotionPresetForArchetype(resolvedArchetype)
          : moodboardSeed
            ? moodboardSeed.recommendedMotionPreset
            : effectiveDialect === 'weapp-taro' ||
                effectiveDialect === 'weapp-native'
              ? 'wechat'
              : effectiveDialect === 'ios-swiftui'
                ? 'apple'
                : 'standard');

      const motionContract = args.motionMdPath
        ? parseMotionMarkdown(
            readFileSync(resolve(args.motionMdPath), 'utf8'),
            resolve(args.motionMdPath)
          )
        : profile?.motionContract && !args.motionPreset
          ? profile.motionContract
          : createDefaultMotionContract(defaultPreset);

      let writeResult:
        | {
            designMdPath: string;
            motionMdPath: string;
            preservedVariants: boolean;
            designContract: typeof designContract;
          }
        | undefined;
      if (args.outputDir) {
        writeResult = writeProjectDesignContracts({
          outputDir: args.outputDir,
          designContract,
          motionContract,
          preserveExistingVariants: args.preserveExistingVariants ?? true,
        });
      }

      const effectiveDesignContract = writeResult?.designContract ?? designContract;
      const designMarkdown = writeResult
        ? readFileSync(writeResult.designMdPath, 'utf8')
        : renderDesignMarkdown(effectiveDesignContract);
      const motionMarkdown = writeResult
        ? readFileSync(writeResult.motionMdPath, 'utf8')
        : renderMotionMarkdown(motionContract);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ...(writeResult
                  ? {
                      designMdPath: writeResult.designMdPath,
                      motionMdPath: writeResult.motionMdPath,
                      preservedVariants: writeResult.preservedVariants,
                    }
                  : {}),
                designContract: effectiveDesignContract,
                motionContract,
                ...(moodboardSeed ? { moodboardSeed } : {}),
                designMarkdown,
                motionMarkdown,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 10. sturdyui_check
  server.registerTool(
    'sturdyui_check',
    {
      description:
        'Runs the one-shot Sturdy UI quality gate against a built dist/ directory, HTML file, or live URL: auto-serves local directories with SPA fallback, runs optional static MOTION.md audit, verifies one or more scenes with Playwright Chromium 5-state chaos + runtime motion probes, and optionally writes @2x screenshots and a zero-CDN multi-page signoff HTML board.',
      inputSchema: {
        targetUrlOrDir: z.string().min(1),
        srcDir: z.string().optional(),
        designMdPath: z.string().optional(),
        motionMdPath: z.string().optional(),
        scenesJsonPath: z.string().optional(),
        scenes: z.array(CheckSceneSchema).optional(),
        probesJsonPath: z.string().optional(),
        probes: z.array(MotionInteractionProbeSchema).optional(),
        htmlPath: z.string().optional(),
        outputPath: z.string().optional(),
        shotsDir: z.string().optional(),
        viewportPt: z
          .object({
            width: z.number().positive().max(10000),
            height: z.number().positive().max(10000),
          })
          .optional(),
        minScore: z.number().min(0).max(100).optional(),
        strictWarnings: z.boolean().optional(),
      },
    },
    async (args) => {
      const result = await runSturdyUiCheck({
        targetUrlOrDir: args.targetUrlOrDir,
        srcDir: args.srcDir,
        designMdPath: args.designMdPath,
        motionMdPath: args.motionMdPath,
        scenesJsonPath: args.scenesJsonPath,
        scenes: args.scenes,
        probesJsonPath: args.probesJsonPath,
        probes: args.probes,
        htmlPath: args.htmlPath,
        outPath: args.outputPath,
        shotsDir: args.shotsDir,
        viewportPt: args.viewportPt,
        minScore: args.minScore,
        strictWarnings: args.strictWarnings,
      });

      return {
        content: [
          { type: 'text', text: JSON.stringify(result.summary, null, 2) },
        ],
      };
    }
  );

  return server;
}

export async function startSturdyUiMcpStdioServer(): Promise<void> {
  const server = createSturdyUiMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
