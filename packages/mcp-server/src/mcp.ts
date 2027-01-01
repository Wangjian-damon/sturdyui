import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  compareChoreographyParity,
  extractMoodboardVisualSeed,
  ingestDesignSource,
  isWebpageMoodboardUrl,
} from '@sturdyui/ingestors';
import { compileRawToDesignIntent } from '@sturdyui/intent-compiler';
import {
  formatHumanHandoffBriefMarkdown,
  generateChoreographyParityBoardHtml,
  generateSignoffBoardHtml,
} from '@sturdyui/probes-host';
import {
  auditMotionCraft,
  auditTaroCompatibility,
  createDefaultMotionContract,
  getDefaultMotionPresetForArchetype,
  harvestProjectProfile,
  inferDesignArchetypeFromBrief,
  mergeChoreographyIntoMotionContract,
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
  AestheticDensitySchema,
  ChaosScenarioSchema,
  ColorStrategySchema,
  DesignIntentDocumentSchema,
  FastLoopReportSchema,
  GeometryGrammarSchema,
  HostRenderSnapshotSchema,
  HumanHandoffBriefSchema,
  InvariantViolationSchema,
  ProductionGateSummarySchema,
  ProjectProfileSchema,
  QuantizeModeSchema,
  RawVisualDocumentSchema,
  SurfaceCraftSchema,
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
import {
  STUDIO_UI_MIME_TYPE,
  STUDIO_UI_RESOURCE_URI,
  buildAndPersistStudioSession,
  getStudioShotsRoot,
  loadLatestStudioSession,
  loadStudioAppHtml,
  loadWorkspaceContracts,
  readStudioScenarioShotDataUrl,
} from './studio/session-store';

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

const STURDYUI_MCP_INSTRUCTIONS = `Sturdy UI helps you faithfully turn a user's Figma design, existing webpage URL, screenshot, or one-sentence idea into a working Web App, Mini Program, or Mobile UI — even when the user is NOT a frontend engineer.

Default 3-step autopilot workflow (do not ask non-frontend users to write CSS or manually spot UI bugs):
1. Lock the visual & motion blueprint FIRST via \`sturdyui_export_design_contracts\` (pass \`referenceUrl\` for an existing webpage URL, \`moodboardImagePath\` for a local screenshot, \`intentDocPaths\` after \`sturdyui_compile_design_to_ir\` for Figma/Lanhu, or \`brief\` for a 1-sentence idea; pass \`outputDir\` to write DESIGN.md + MOTION.md).
2. Build the complete runnable app strictly following DESIGN.md and MOTION.md (attach \`data-sturdy-loc="src/File.tsx:line"\` on key containers/buttons so issues pinpoint exact source lines; keep flexible text truncating cleanly with \`min-width: 0\` and rigid badges with \`flex-shrink: 0\`; add bottom clearance for sticky bars; keep mobile tap targets >= 44x44pt).
3. Build and run \`sturdyui_check\` on the built folder (or live URL). If any layout, contrast, or motion issue fails, fix it automatically and re-run \`sturdyui_check\` until passing — then hand the user a clear preview command/URL and plain-language summary.`;

export function createSturdyUiMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: 'sturdyui',
      version: '0.4.0',
    },
    {
      instructions: STURDYUI_MCP_INSTRUCTIONS,
    }
  );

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
        'Compiles locked, AI-readable DESIGN.md + MOTION.md contracts from any starting point: Figma/Lanhu DesignIntentDocument(s), a local screenshot/moodboard image (moodboardImagePath), an existing live webpage URL (referenceUrl, auto-captured via headless Chromium), an existing repo (repoRoot), or a one-sentence brief. Preserves existing ## Variants when refreshing DESIGN.md.',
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
        referenceUrl: z.string().min(1).optional(),
        referenceDevice: z.enum(['web', 'mobile']).optional(),
        brief: z.string().min(1).optional(),
        accentHex: z.string().min(1).optional(),
        aestheticPresetOrPath: z
          .string()
          .min(1)
          .optional()
          .describe(
            'Built-in aesthetic pack (linear-monochrome, apple-ceramic, swiss-editorial, stripe-luminous, wechat-utility, brutalist-studio) or path to a custom AestheticPack JSON file'
          ),
        aestheticOverrides: z
          .object({
            density: AestheticDensitySchema.optional(),
            surfaceCraft: SurfaceCraftSchema.optional(),
            colorStrategy: ColorStrategySchema.optional(),
            geometryGrammar: GeometryGrammarSchema.optional(),
            maxAccentAreaPct: z.number().min(1).max(60).optional(),
            maxCardNestingDepth: z.number().int().min(0).max(4).optional(),
            minDisplayToBodyRatio: z.number().min(1.2).max(4.0).optional(),
            displayTrackingEm: z.number().min(-0.1).max(0.1).optional(),
            requireTabularNums: z.boolean().optional(),
            maxRadiusPt: z.number().min(0).max(999).optional(),
            forbidUniformCardWall: z.boolean().optional(),
            bannedPatterns: z.array(z.string().min(1)).optional(),
          })
          .optional(),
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
      if (args.moodboardImagePath && args.referenceUrl) {
        throw new Error(
          'Pass either moodboardImagePath or referenceUrl (not both).'
        );
      }
      if (args.referenceUrl && !isWebpageMoodboardUrl(args.referenceUrl)) {
        throw new Error(
          `Invalid referenceUrl="${args.referenceUrl}": expected an http(s):// or file:// HTML URL.`
        );
      }
      const moodboardSource = args.moodboardImagePath ?? args.referenceUrl;
      const moodboardSeed = moodboardSource
        ? await extractMoodboardVisualSeed(moodboardSource, {
            ...(args.referenceDevice ? { device: args.referenceDevice } : {}),
          })
        : undefined;

      const resolvedArchetype: DesignArchetypeId | undefined =
        args.archetype ??
        (intentDocs.length === 0 && !hasRepoColors && !args.aestheticPresetOrPath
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
        ...(args.aestheticPresetOrPath
          ? {
              aestheticPresetOrPath: args.aestheticPresetOrPath,
              aestheticPackBaseDir: resolve(
                args.repoRoot ?? args.outputDir ?? process.cwd()
              ),
            }
          : {}),
        ...(args.aestheticOverrides
          ? { aestheticOverrides: args.aestheticOverrides }
          : {}),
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

      const extractedChoreo = moodboardSeed?.webpageLayoutDna?.choreographyDna;
      const motionContract = args.motionMdPath
        ? mergeChoreographyIntoMotionContract(
            parseMotionMarkdown(
              readFileSync(resolve(args.motionMdPath), 'utf8'),
              resolve(args.motionMdPath)
            ),
            extractedChoreo
          )
        : profile?.motionContract && !args.motionPreset
          ? mergeChoreographyIntoMotionContract(
              profile.motionContract,
              extractedChoreo
            )
          : createDefaultMotionContract(defaultPreset, {
              choreographyDna: extractedChoreo,
            });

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

  // 10. sturdyui_check (renders inline Studio MCP App card & updates side-pane session)
  server.registerTool(
    'sturdyui_check',
    {
      description:
        'Runs the one-shot Sturdy UI quality gate against a built dist/ directory, HTML file, or live URL: auto-serves local directories with SPA fallback, runs optional static MOTION.md audit, verifies one or more scenes with Playwright Chromium 5-state chaos + runtime motion probes, persists interactive 5-state snapshots for Sturdy UI Studio, and optionally writes @2x screenshots and a zero-CDN multi-page signoff HTML board.',
      inputSchema: {
        targetUrlOrDir: z.string().min(1),
        workspaceDir: z.string().optional(),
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
        captureStudioSnapshots: z.boolean().optional(),
        device: z.enum(['mobile', 'web', 'both']).optional(),
        viewportPt: z
          .object({
            width: z.number().positive().max(10000),
            height: z.number().positive().max(10000),
          })
          .optional(),
        minScore: z.number().min(0).max(100).optional(),
        strictWarnings: z.boolean().optional(),
        aestheticPresetOrPath: z.string().min(1).optional(),
        enforceAestheticGate: z.boolean().optional(),
        strictAestheticGate: z.boolean().optional(),
      },
      _meta: {
        ui: {
          resourceUri: STUDIO_UI_RESOURCE_URI,
        },
        'ui/resourceUri': STUDIO_UI_RESOURCE_URI,
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args.workspaceDir ?? process.cwd());
      const sessionId = `run-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
      const shouldCaptureStudio = args.captureStudioSnapshots ?? true;
      const studioShotsDir = shouldCaptureStudio
        ? join(getStudioShotsRoot(workspaceRoot), sessionId)
        : undefined;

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
        captureStudioSnapshotsDir: studioShotsDir,
        device: args.device,
        viewportPt: args.viewportPt,
        minScore: args.minScore,
        strictWarnings: args.strictWarnings,
        ...(args.aestheticPresetOrPath
          ? {
              aestheticPresetOrPath: args.aestheticPresetOrPath,
              aestheticPackBaseDir: workspaceRoot,
            }
          : {}),
        ...(args.enforceAestheticGate !== undefined
          ? { enforceAestheticGate: args.enforceAestheticGate }
          : {}),
        ...(args.strictAestheticGate !== undefined
          ? { strictAestheticGate: args.strictAestheticGate }
          : {}),
      });

      const studioSession = buildAndPersistStudioSession({
        workspaceRoot,
        sessionId,
        summary: result.summary,
        studioScenes: result.studioScenes,
        designMdPath: args.designMdPath,
        motionMdPath: args.motionMdPath,
      });

      return {
        content: [
          { type: 'text', text: JSON.stringify(result.summary, null, 2) },
        ],
        structuredContent: studioSession as unknown as Record<string, unknown>,
      };
    }
  );

  // Built-in MCP Prompts for non-frontend builders (zero-jargon entry points)
  const resolvePlatformSpec = (
    platform?: string
  ): {
    dialect: 'h5-react' | 'h5-vue' | 'weapp-taro' | 'ios-swiftui';
    label: string;
    viewportHint: string;
    checkDevice: 'mobile' | 'web' | 'both';
    refDevice: 'web' | 'mobile';
  } => {
    const p = (platform ?? '').trim().toLowerCase();
    if (
      p.includes('mini') ||
      p.includes('wechat') ||
      p.includes('taro') ||
      p.includes('小程序')
    ) {
      return {
        dialect: 'weapp-taro',
        label: 'WeChat Mini Program (Taro)',
        viewportHint: '375x812 mobile viewport',
        checkDevice: 'mobile',
        refDevice: 'mobile',
      };
    }
    if (p.includes('ios') || p.includes('swift')) {
      return {
        dialect: 'ios-swiftui',
        label: 'iOS (SwiftUI)',
        viewportHint: '375x812 mobile viewport',
        checkDevice: 'mobile',
        refDevice: 'mobile',
      };
    }
    if (p.includes('both') || p.includes('双端') || p.includes('全端')) {
      return {
        dialect: 'h5-react',
        label: 'Responsive Web + Mobile App (1440x900 & 375x812)',
        viewportHint: 'both desktop web & mobile viewports',
        checkDevice: 'both',
        refDevice: 'web',
      };
    }
    if (p.includes('mobile') || p.includes('h5') || p.includes('移动') || p.includes('手机')) {
      return {
        dialect: 'h5-vue',
        label: 'Mobile Web App (375x812 mobile-first)',
        viewportHint: '375x812 mobile viewport',
        checkDevice: 'mobile',
        refDevice: 'mobile',
      };
    }
    if (p.includes('vue')) {
      return {
        dialect: 'h5-vue',
        label: 'Vue 3 Web App',
        viewportHint: 'responsive desktop & mobile viewport',
        checkDevice: 'both',
        refDevice: 'web',
      };
    }
    return {
      dialect: 'h5-react',
      label: 'React Web App',
      viewportHint: 'responsive desktop & mobile viewport',
      checkDevice: 'both',
      refDevice: 'web',
    };
  };

  const resolveStyleArchetype = (
    style?: string
  ): DesignArchetypeId | undefined => {
    const s = (style ?? '').trim().toLowerCase();
    if (!s) return undefined;
    if (s.includes('dark') || s.includes('saas') || s.includes('linear')) {
      return 'linear-craft';
    }
    if (s.includes('wechat') || s.includes('mini') || s.includes('微信')) {
      return 'wechat-utility';
    }
    if (s.includes('warm') || s.includes('editorial') || s.includes('暖')) {
      return 'editorial-warm';
    }
    if (s.includes('apple') || s.includes('tactile') || s.includes('light')) {
      return 'apple-tactile';
    }
    return undefined;
  };

  server.registerPrompt(
    'build_from_webpage',
    {
      title: 'Build an app inspired by an existing webpage URL',
      description:
        'Paste any webpage URL you like and describe your own app idea — Sturdy UI extracts the look & feel, builds your original app, and auto-fixes UI bugs.',
      argsSchema: {
        url: z
          .string()
          .min(1)
          .describe('Existing webpage URL whose style you like (e.g. https://linear.app)'),
        idea: z
          .string()
          .min(1)
          .describe('What you want to build in plain words (e.g. my studio payout tracker)'),
        platform: z
          .string()
          .optional()
          .describe('Optional target: web (default), mini-program, or mobile'),
      },
    },
    async ({ url, idea, platform }) => {
      const spec = resolvePlatformSpec(platform);
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Build an original ${spec.label} (${spec.viewportHint}) for this idea: "${idea}"`,
                `Visual reference webpage: ${url}`,
                '',
                'Follow the Sturdy UI autopilot workflow (explain outcomes in plain, non-frontend language):',
                `1. Choose a short original projectName, then call sturdyui_export_design_contracts with projectName="<AppName>", targetDialect="${spec.dialect}", referenceUrl="${url}", referenceDevice="${spec.refDevice}", brief="${idea}", and outputDir="." to extract the site's colors, layout skeleton, typography & motion DNA into DESIGN.md and MOTION.md (use 100% original branding, copy, and assets).`,
                '2. Build the complete runnable app strictly matching DESIGN.md and MOTION.md, with realistic sample data and smooth interactions.',
                `3. Run sturdyui_check with device="${spec.checkDevice}" on the built output, automatically fix any overlapping text, clipped buttons, or motion issues until it passes cleanly, then tell me how to open and preview my app.`,
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  server.registerPrompt(
    'build_from_screenshot',
    {
      title: 'Build an app from a screenshot or inspiration image',
      description:
        'Point to a local screenshot or design reference image and describe your app — Sturdy UI locks the colors & vibe, builds the app, and auto-fixes layout bugs.',
      argsSchema: {
        imagePath: z
          .string()
          .min(1)
          .describe('Local path to your screenshot or inspiration image (e.g. ./ref.png)'),
        idea: z
          .string()
          .min(1)
          .describe('What you want to build in plain words'),
        platform: z
          .string()
          .optional()
          .describe('Optional target: web (default), mini-program, or mobile'),
      },
    },
    async ({ imagePath, idea, platform }) => {
      const spec = resolvePlatformSpec(platform);
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Build an original ${spec.label} (${spec.viewportHint}) for this idea: "${idea}"`,
                `Visual reference screenshot: ${imagePath}`,
                '',
                'Follow the Sturdy UI autopilot workflow (keep explanations plain and friendly for a non-frontend builder):',
                `1. Choose a short original projectName, then call sturdyui_export_design_contracts with projectName="<AppName>", targetDialect="${spec.dialect}", moodboardImagePath="${imagePath}", brief="${idea}", and outputDir="." to lock DESIGN.md and MOTION.md (or sturdyui_compile_design_to_ir with sourceKind="screenshot" if 1:1 restoration is requested).`,
                '2. Build the complete interactive app strictly obeying DESIGN.md and MOTION.md.',
                `3. Run sturdyui_check with device="${spec.checkDevice}" on the built app, auto-fix every layout or motion defect until it passes cleanly, and show me how to open the finished app.`,
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  server.registerPrompt(
    'build_from_figma',
    {
      title: 'Turn a Figma design into a working app 1:1',
      description:
        'Provide a Figma file key/node ID or exported Figma JSON path to restore your design faithfully into a real Web App or Mini Program.',
      argsSchema: {
        figmaInput: z
          .string()
          .min(1)
          .describe('Path to Figma JSON export or Figma URL / fileKey:nodeId'),
        idea: z
          .string()
          .optional()
          .describe('Optional extra notes or interaction requirements'),
        platform: z
          .string()
          .optional()
          .describe('Optional target: web (default), mini-program, or mobile'),
      },
    },
    async ({ figmaInput, idea, platform }) => {
      const spec = resolvePlatformSpec(platform);
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Faithfully restore this Figma design (${figmaInput}) into a working ${spec.label} (${spec.viewportHint}).${idea ? ` Extra requirements: ${idea}` : ''}`,
                '',
                'Follow the Sturdy UI autopilot workflow (keep final summary clear for a non-frontend user):',
                `1. Compile the Figma input with sturdyui_compile_design_to_ir, then call sturdyui_export_design_contracts with projectName="<AppName>", targetDialect="${spec.dialect}", intentDocPaths=[...], and outputDir="." to lock DESIGN.md + MOTION.md.`,
                '2. Build the working interactive screens matching the design tokens, spacing, and typography.',
                `3. Run sturdyui_check with device="${spec.checkDevice}", automatically fix any visual, contrast, overflow, or interaction defects until passing, and tell me how to preview the finished app.`,
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  server.registerTool(
    'sturdyui_compare_choreography_parity',
    {
      title: 'Compare Webpage Motion & Scroll Choreography Parity',
      description:
        'Objectively compares a reference webpage URL against your built target webpage URL across rendering/3D primitives, sticky scroll choreography patterns, 96-frame continuous scroll telemetry (p50/p95 frame ms, CLS, hard-cut jump detection), and an optional offline synchronized key-frame filmstrip HTML report.',
      inputSchema: {
        referenceUrl: z
          .string()
          .min(1)
          .describe('Reference webpage http(s):// or file:// HTML URL'),
        targetUrl: z
          .string()
          .min(1)
          .describe('Built target webpage http(s):// or file:// HTML URL'),
        device: z.enum(['web', 'mobile']).optional(),
        includeFilmstrip: z.boolean().optional(),
        outputHtmlPath: z
          .string()
          .min(1)
          .optional()
          .describe('Optional path to write standalone offline parity & filmstrip HTML board'),
      },
    },
    async (args) => {
      const report = await compareChoreographyParity(
        args.referenceUrl,
        args.targetUrl,
        {
          device: args.device ?? 'web',
          includeFilmstrip: args.includeFilmstrip ?? Boolean(args.outputHtmlPath),
        }
      );

      let htmlReportPath: string | undefined;
      if (args.outputHtmlPath) {
        htmlReportPath = resolve(args.outputHtmlPath);
        mkdirSync(dirname(htmlReportPath), { recursive: true });
        writeFileSync(
          htmlReportPath,
          generateChoreographyParityBoardHtml(report),
          'utf8'
        );
      }

      const payload = {
        ...report,
        filmstripFrames: report.filmstripFrames.map((f) => ({
          progressPct: f.progressPct,
          label: f.label,
        })),
        ...(htmlReportPath ? { htmlReportPath } : {}),
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      };
    }
  );

  server.registerPrompt(
    'build_from_idea',
    {
      title: 'Build a polished app from one sentence (no design needed)',
      description:
        'No Figma or screenshot? Just describe your idea in one sentence — Sturdy UI chooses a clean design system, builds the app, and verifies it automatically.',
      argsSchema: {
        idea: z
          .string()
          .min(1)
          .describe('Describe the app you want in plain words (e.g. a calm personal subscription tracker)'),
        platform: z
          .string()
          .optional()
          .describe('Optional target: web (default), mini-program, or mobile'),
        style: z
          .string()
          .optional()
          .describe('Optional vibe: apple, dark-saas, wechat, or warm'),
      },
    },
    async ({ idea, platform, style }) => {
      const spec = resolvePlatformSpec(platform);
      const archetype = resolveStyleArchetype(style);
      const archetypeClause = archetype ? `, archetype="${archetype}"` : '';
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Design and build a complete, polished ${spec.label} (${spec.viewportHint}) from this idea: "${idea}"${style ? ` (preferred style vibe: ${style})` : ''}.`,
                '',
                'Follow the Sturdy UI autopilot workflow (speak in plain language — do not expect me to debug CSS):',
                `1. Choose a short original projectName, then call sturdyui_export_design_contracts with projectName="<AppName>", targetDialect="${spec.dialect}"${archetypeClause}, brief="${idea}", and outputDir="." to generate DESIGN.md and MOTION.md.`,
                '2. Build the full interactive app with thoughtful defaults, realistic sample content, and smooth transitions.',
                `3. Run sturdyui_check with device="${spec.checkDevice}" on the built app, auto-fix any layout or animation glitches until passing cleanly, and tell me how to open and test my app.`,
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  // =========================================================================
  // v0.4 Sturdy UI Studio — SEP-1865 Interactive MCP App
  // =========================================================================
  server.registerResource(
    'sturdyui_studio_app',
    STUDIO_UI_RESOURCE_URI,
    {
      title: 'Sturdy UI Studio',
      description:
        'Interactive 5-state chaos inspector with live violation bounding-box overlays, data-sturdy-loc source navigation, selective fix dispatch, Ratchet trend chart, and visual DESIGN.md/MOTION.md contract lab.',
      mimeType: STUDIO_UI_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false,
          permissions: {
            clipboardWrite: {},
          },
        },
      },
    },
    async () => ({
      contents: [
        {
          uri: STUDIO_UI_RESOURCE_URI,
          mimeType: STUDIO_UI_MIME_TYPE,
          text: loadStudioAppHtml(),
          _meta: {
            ui: {
              prefersBorder: false,
              permissions: {
                clipboardWrite: {},
              },
            },
          },
        },
      ],
    })
  );

  // Model-facing + side-pane/global entrypoint tool (all arguments optional for {} launch)
  server.registerTool(
    'sturdyui_open_studio',
    {
      title: 'Sturdy UI Studio',
      description:
        'Opens the interactive Sturdy UI Studio signoff cockpit in the side pane or inline: inspect all 5 chaos states with live violation bounding-box overlays, jump to data-sturdy-loc source lines, dispatch selected fixes back to the agent, track Ratchet convergence trends, and browse DESIGN.md / MOTION.md contracts.',
      inputSchema: {
        workspaceDir: z.string().optional(),
        targetUrlOrDir: z.string().optional(),
        srcDir: z.string().optional(),
        designMdPath: z.string().optional(),
        motionMdPath: z.string().optional(),
        device: z.enum(['mobile', 'web', 'both']).optional(),
        minScore: z.number().min(0).max(100).optional(),
        strictWarnings: z.boolean().optional(),
        aestheticPresetOrPath: z.string().min(1).optional(),
        enforceAestheticGate: z.boolean().optional(),
        strictAestheticGate: z.boolean().optional(),
      },
      _meta: {
        ui: {
          resourceUri: STUDIO_UI_RESOURCE_URI,
        },
        'ui/resourceUri': STUDIO_UI_RESOURCE_URI,
        'com.google.antigravity/ui': {
          entrypoints: [
            {
              type: 'aux_pane',
              title: 'Sturdy UI Studio',
              hideFloatingComposer: true,
            },
            {
              type: 'global',
              title: 'Sturdy UI Studio',
            },
          ],
        },
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args?.workspaceDir ?? process.cwd());
      let session;
      if (args?.targetUrlOrDir) {
        const discovered = loadWorkspaceContracts(workspaceRoot, {
          designMdPath: args.designMdPath,
          motionMdPath: args.motionMdPath,
        });
        const sessionId = `run-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
        const studioShotsDir = join(getStudioShotsRoot(workspaceRoot), sessionId);
        const result = await runSturdyUiCheck({
          targetUrlOrDir: args.targetUrlOrDir,
          srcDir: args.srcDir,
          designMdPath: discovered.designMdPath,
          motionMdPath: discovered.motionMdPath,
          device: args.device,
          minScore: args.minScore,
          strictWarnings: args.strictWarnings,
          ...(args.aestheticPresetOrPath
            ? {
                aestheticPresetOrPath: args.aestheticPresetOrPath,
                aestheticPackBaseDir: workspaceRoot,
              }
            : {}),
          ...(args.enforceAestheticGate !== undefined
            ? { enforceAestheticGate: args.enforceAestheticGate }
            : {}),
          ...(args.strictAestheticGate !== undefined
            ? { strictAestheticGate: args.strictAestheticGate }
            : {}),
          captureStudioSnapshotsDir: studioShotsDir,
        });
        session = buildAndPersistStudioSession({
          workspaceRoot,
          sessionId,
          summary: result.summary,
          studioScenes: result.studioScenes,
          designMdPath: discovered.designMdPath,
          motionMdPath: discovered.motionMdPath,
        });
      } else {
        session = loadLatestStudioSession(workspaceRoot);
      }

      const summaryLine =
        session.scenes.length > 0
          ? `Sturdy UI Studio opened for "${session.projectName}" (${session.overallPassed ? 'PASS' : 'FAIL'}, G=${session.avgGeometryScore}/100, ${session.totalBlockers} blockers, ${session.totalWarnings} warnings across ${session.scenes.length} scene(s)).`
          : `Sturdy UI Studio opened for workspace "${session.projectName}". No saved check session yet — enter a target path/URL in Studio or call sturdyui_check.`;

      return {
        content: [{ type: 'text', text: summaryLine }],
        structuredContent: session as unknown as Record<string, unknown>,
      };
    }
  );

  // App-only tool 1: Fetch current Studio session state (hidden from model)
  server.registerTool(
    'sturdyui_studio_get_state',
    {
      description: 'Internal Sturdy UI Studio app tool: loads the latest persisted Studio session and Ratchet history.',
      inputSchema: {
        workspaceDir: z.string().optional(),
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args?.workspaceDir ?? process.cwd());
      const session = loadLatestStudioSession(workspaceRoot);
      return {
        content: [{ type: 'text', text: `Loaded Studio state (${session.sessionId})` }],
        structuredContent: session as unknown as Record<string, unknown>,
      };
    }
  );

  // App-only tool 2: Fetch a single chaos scenario screenshot on demand (keeps CallToolResult < 1 MiB)
  server.registerTool(
    'sturdyui_studio_get_scenario_shot',
    {
      description: 'Internal Sturdy UI Studio app tool: reads a captured 5-state chaos PNG screenshot on demand.',
      inputSchema: {
        workspaceDir: z.string().optional(),
        screenshotRelPath: z.string().min(1),
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args.workspaceDir ?? process.cwd());
      const shot = readStudioScenarioShotDataUrl(
        workspaceRoot,
        args.screenshotRelPath
      );
      if (!shot) {
        return {
          content: [{ type: 'text', text: 'Screenshot not found or outside Studio shots root.' }],
          structuredContent: { error: 'not_found' },
        };
      }
      return {
        content: [{ type: 'text', text: `Loaded screenshot (${shot.byteLength} bytes)` }],
        structuredContent: shot as unknown as Record<string, unknown>,
      };
    }
  );

  // App-only tool 3: Run a fresh live check directly from Studio toolbar
  server.registerTool(
    'sturdyui_studio_run_check',
    {
      description: 'Internal Sturdy UI Studio app tool: executes a live 5-state chaos & motion gate check and persists a new Studio session.',
      inputSchema: {
        targetUrlOrDir: z.string().min(1),
        workspaceDir: z.string().optional(),
        srcDir: z.string().optional(),
        designMdPath: z.string().optional(),
        motionMdPath: z.string().optional(),
        device: z.enum(['mobile', 'web', 'both']).optional(),
        minScore: z.number().min(0).max(100).optional(),
        strictWarnings: z.boolean().optional(),
        aestheticPresetOrPath: z.string().min(1).optional(),
        enforceAestheticGate: z.boolean().optional(),
        strictAestheticGate: z.boolean().optional(),
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args.workspaceDir ?? process.cwd());
      const discovered = loadWorkspaceContracts(workspaceRoot, {
        designMdPath: args.designMdPath,
        motionMdPath: args.motionMdPath,
      });
      const sessionId = `run-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
      const studioShotsDir = join(getStudioShotsRoot(workspaceRoot), sessionId);
      const result = await runSturdyUiCheck({
        targetUrlOrDir: args.targetUrlOrDir,
        srcDir: args.srcDir,
        designMdPath: discovered.designMdPath,
        motionMdPath: discovered.motionMdPath,
        device: args.device,
        minScore: args.minScore,
        strictWarnings: args.strictWarnings,
        ...(args.aestheticPresetOrPath
          ? {
              aestheticPresetOrPath: args.aestheticPresetOrPath,
              aestheticPackBaseDir: workspaceRoot,
            }
          : {}),
        ...(args.enforceAestheticGate !== undefined
          ? { enforceAestheticGate: args.enforceAestheticGate }
          : {}),
        ...(args.strictAestheticGate !== undefined
          ? { strictAestheticGate: args.strictAestheticGate }
          : {}),
        captureStudioSnapshotsDir: studioShotsDir,
      });
      const session = buildAndPersistStudioSession({
        workspaceRoot,
        sessionId,
        summary: result.summary,
        studioScenes: result.studioScenes,
        designMdPath: discovered.designMdPath,
        motionMdPath: discovered.motionMdPath,
      });
      return {
        content: [
          {
            type: 'text',
            text: `Studio check ${session.overallPassed ? 'PASSED' : 'FAILED'} (G=${session.avgGeometryScore}/100)`,
          },
        ],
        structuredContent: session as unknown as Record<string, unknown>,
      };
    }
  );

  // App-only tool 4: Load and parse workspace DESIGN.md & MOTION.md for Contract Lab
  server.registerTool(
    'sturdyui_studio_load_contracts',
    {
      description: 'Internal Sturdy UI Studio app tool: loads and parses workspace DESIGN.md and MOTION.md for the visual Contract Lab.',
      inputSchema: {
        workspaceDir: z.string().optional(),
        designMdPath: z.string().optional(),
        motionMdPath: z.string().optional(),
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    async (args) => {
      const workspaceRoot = resolve(args?.workspaceDir ?? process.cwd());
      const payload = loadWorkspaceContracts(workspaceRoot, {
        designMdPath: args?.designMdPath,
        motionMdPath: args?.motionMdPath,
      });
      return {
        content: [{ type: 'text', text: 'Loaded workspace contracts' }],
        structuredContent: payload as unknown as Record<string, unknown>,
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
