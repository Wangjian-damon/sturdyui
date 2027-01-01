import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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
  H5WebKitProbe,
  IosSimulatorProbe,
} from '@sturdyui/probes-host';
import {
  auditMotionCraft,
  auditTaroCompatibility,
  createDefaultMotionContract,
  DESIGN_ARCHETYPE_IDS,
  getDefaultMotionPresetForArchetype,
  harvestProjectProfile,
  inferDesignArchetypeFromBrief,
  mergeChoreographyIntoMotionContract,
  parseMotionMarkdown,
  renderDesignMarkdown,
  renderMotionMarkdown,
  synthesizeDesignContract,
  writeProjectDesignContracts,
  type DesignArchetypeId,
  type MotionPresetId,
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
  type HostRenderSnapshot,
  type ProductionGateSummary,
} from '@sturdyui/protocol';
import { runFastLoopVerification } from '@sturdyui/verifiers-fast';
import {
  formatCheckReport,
  isCheckDevicePreset,
  MotionInteractionProbeSchema,
  runSturdyUiCheck,
  type CheckDevicePreset,
} from './check';
import { formatDoctorReport, runDoctor } from './doctor';
import {
  collectMotionAuditFilesFromDir,
  collectTaroAuditFilesFromDir,
} from './file-collectors';
import { startSturdyUiMcpStdioServer } from './mcp';
import {
  formatSetupReport,
  isSetupClientSelection,
  runSturdyUiSetup,
  type SetupClientSelection,
} from './setup';
import {
  initSturdyUiSkill,
  isSkillTargetHost,
  SKILL_TARGET_HOSTS,
  type SkillTargetHost,
} from './skill';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const BOOLEAN_FLAGS = new Set([
  'strict-warnings',
  'aesthetic-gate',
  'strict-aesthetic',
  'json',
  'no-heatmap',
  'no-filmstrip',
  'strict-wcag-aa',
  'respect-design-intent-contrast',
  'motion-runtime',
  'check-virtual-host',
  'check-unscoped-hover',
  'force',
  'print',
]);

function parseCliArgs(args: string[]): {
  flags: Record<string, string>;
  positionals: string[];
  valuelessFlags: Set<string>;
} {
  const flags: Record<string, string> = {};
  const positionals: string[] = [];
  const valuelessFlags = new Set<string>();
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.slice(2);
    const next = args[i + 1];
    if (BOOLEAN_FLAGS.has(key)) {
      if (next === 'true' || next === 'false') {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = 'true';
      }
    } else if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = 'true';
      valuelessFlags.add(key);
    }
  }
  return { flags, positionals, valuelessFlags };
}

function parseNumericFlag(
  flags: Record<string, string>,
  flagName: string,
  minVal: number,
  maxVal: number
): number | undefined {
  const raw = flags[flagName];
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  const n = trimmed === '' ? Number.NaN : Number(trimmed);
  if (!Number.isFinite(n) || n < minVal || n > maxVal) {
    throw new Error(
      `Invalid --${flagName}="${raw}": expected finite number in [${minVal}, ${maxVal}].`
    );
  }
  return n;
}

function writeOut(outPath: string | undefined, payload: unknown): string {
  const json = JSON.stringify(payload, null, 2);
  if (outPath) {
    const abs = resolve(outPath);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, json, 'utf8');
  }
  return json;
}

const HELP_TEXT = `Sturdy UI (sturdyui) CLI v0.4.0

Usage:
  sturdyui setup            [--client auto|all|claude|cursor|antigravity] [--dir <projectDir>] [--force] [--json]
  sturdyui check            <targetUrlOrDir> [--target <urlOrDir>] [--device mobile|web|both] [--src <sourceDir>] [--design <DESIGN.md>] [--motion <MOTION.md>] [--aesthetic <preset|pack.json>] [--aesthetic-gate] [--strict-aesthetic] [--scenes <scenes.json>] [--probes <probes.json>] [--html <signoffHtmlPath>] [--pr-comment <markdownPath>] [--out <summaryJsonPath>] [--shots-dir <dir>] [--width 375] [--height 812] [--min-score 95] [--strict-warnings] [--json]
  sturdyui doctor           [--json]
  sturdyui init-skill       [--target agents|antigravity|cursor|claude] [--dir <projectDir>] [--out <filePath>] [--force] [--print]
  sturdyui ingest           --source <figma-json|figma-api|lanhu|screenshot> [--input <path>] [--file-key <key> --node-id <id> [--token <tok>]] [--ref <imgPath>] [--assets-dir <dir>] [--icon-db <sqlite>] [--out <json>]
  sturdyui compile          --input <rawVisualJson> [--mode strict-system|artistic-freeform] [--grid 4|8] [--out <intentJson>]
  sturdyui profile          --repo <dir> --name <projectName> [--mode brownfield|greenfield] [--dialect h5-react|weapp-taro|ios-swiftui] [--out <profileJson>]
  sturdyui verify-fast      --target <urlOrHtmlPath> [--intent <intentJson>] [--motion <MOTION.md>] [--motion-runtime] [--probes <probes.json>] [--ref-image <pngPath>] [--diff-dir <dir>] [--no-heatmap] [--width 375] [--height 812] [--scenarios BASELINE,LONG_3X_STRESS] [--out <reportJson>]
  sturdyui audit-taro       --dir <generatedDir> [--profile <profileJson>] [--check-virtual-host] [--out <auditJson>]
  sturdyui audit-motion     --dir <sourceDir> [--motion <MOTION.md>] [--max-ms <450>] [--out <auditJson>]
  sturdyui export-contracts --name <projectName> [--repo <dir>] [--dialect h5-react|h5-vue|weapp-taro|ios-swiftui] [--moodboard <imgPath|https://url>] [--url <https://url>] [--device web|mobile] [--archetype wechat-utility|apple-tactile|linear-craft|editorial-warm] [--aesthetic <preset|pack.json>] [--density airy|balanced|compact|editorial] [--surface-craft borderless-tonal|hairline-precision|tactile-layered|glass-translucent|brutalist-ink] [--color-strategy monochrome-90-9-1|chromatic-accent|warm-paper|high-contrast-swiss] [--geometry-grammar sharp-swiss|precision-crisp|tactile-soft|organic-pill] [--max-accent-pct 8] [--max-card-nesting 1] [--min-display-ratio 1.8] [--max-radius 12] [--brief "<app description>"] [--accent <#HEX>] [--profile <profileJson>] [--intents <a.json,b.json>] [--motion-preset standard|wechat|linear|apple] [--out-dir <dir>]
  sturdyui parity           --ref <refUrl> --target <targetUrl> [--device web|mobile] [--html <parityHtmlPath>] [--no-filmstrip] [--out <jsonPath>] [--json]
  sturdyui probe-host       --platform <h5-webkit|ios-simulator> --target <urlOrHtmlPath> --out-dir <dir> [--out <snapshotsJson>]
  sturdyui brief            --input <briefJson> [--out <handoffBriefMd>]
  sturdyui signoff          --title <title> --ref <refImgPath> --snapshots <snapshotsJson> --out <reportHtmlPath> [--fast-report <reportJson>] [--gate <gateJson>] [--violations <reportJson>] (on-demand debug HTML)
  sturdyui mcp              Start standard stdio MCP server
`;

export async function runCli(argv: string[]): Promise<CliResult> {
  const [command, ...rest] = argv;
  if (
    !command ||
    command === '--help' ||
    command === '-h' ||
    command === 'help' ||
    rest.includes('--help') ||
    rest.includes('-h')
  ) {
    return { exitCode: 0, stdout: HELP_TEXT, stderr: '' };
  }

  const { flags, positionals, valuelessFlags } = parseCliArgs(rest);

  try {
    switch (command) {
      case 'setup': {
        for (const valueFlag of ['client', 'dir'] as const) {
          if (valuelessFlags.has(valueFlag)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `setup flag --${valueFlag} requires a value.`,
            };
          }
        }
        const unknownShortFlag = positionals.find((p) => p.startsWith('-'));
        if (unknownShortFlag) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Unknown flag "${unknownShortFlag}". Run \`sturdyui setup --help\` for supported options.`,
          };
        }
        let clientSelection: SetupClientSelection | undefined;
        if (flags.client !== undefined) {
          if (!isSetupClientSelection(flags.client)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --client="${flags.client}": expected auto, all, claude, cursor, or antigravity.`,
            };
          }
          clientSelection = flags.client;
        }
        const setupRes = await runSturdyUiSetup({
          projectDir: flags.dir ?? positionals[0],
          client: clientSelection,
          force: flags.force === 'true',
        });
        const stdout =
          flags.json === 'true'
            ? JSON.stringify(setupRes, null, 2)
            : formatSetupReport(setupRes);
        return { exitCode: 0, stdout, stderr: '' };
      }

      case 'check': {
        const target = flags.target ?? positionals[0];
        if (!target) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'check requires <targetUrlOrDir> or --target <urlOrDir>',
          };
        }
        if (valuelessFlags.has('device')) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'check flag --device requires mobile, web, or both.',
          };
        }
        for (const valueFlag of [
          'pr-comment',
          'artifact-name',
          'commit-sha',
          'workflow-url',
          'aesthetic',
        ] as const) {
          if (valuelessFlags.has(valueFlag)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `check flag --${valueFlag} requires a value.`,
            };
          }
        }
        let devicePreset: CheckDevicePreset | undefined;
        if (flags.device !== undefined) {
          if (!isCheckDevicePreset(flags.device)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --device="${flags.device}": expected mobile, web, or both.`,
            };
          }
          devicePreset = flags.device;
        }
        const widthOpt = parseNumericFlag(flags, 'width', 1, 10000);
        const heightOpt = parseNumericFlag(flags, 'height', 1, 10000);
        const minScoreOpt = parseNumericFlag(flags, 'min-score', 0, 100);
        if (
          devicePreset === 'both' &&
          (widthOpt !== undefined || heightOpt !== undefined)
        ) {
          return {
            exitCode: 1,
            stdout: '',
            stderr:
              'Cannot combine --device both with explicit --width/--height (use --device web or --device mobile for a custom viewport).',
          };
        }

        const result = await runSturdyUiCheck({
          targetUrlOrDir: target,
          srcDir: flags.src,
          designMdPath: flags.design,
          motionMdPath: flags.motion,
          scenesJsonPath: flags.scenes,
          probesJsonPath: flags.probes,
          htmlPath: flags.html,
          outPath: flags.out,
          prCommentPath: flags['pr-comment'],
          prCommentOptions:
            flags['pr-comment'] !== undefined
              ? {
                  ...(flags['artifact-name']
                    ? { artifactName: flags['artifact-name'] }
                    : {}),
                  ...(flags['commit-sha']
                    ? { commitSha: flags['commit-sha'] }
                    : {}),
                  ...(flags['workflow-url']
                    ? { workflowRunUrl: flags['workflow-url'] }
                    : {}),
                }
              : undefined,
          shotsDir: flags['shots-dir'],
          device: devicePreset,
          viewportPt:
            widthOpt !== undefined || heightOpt !== undefined
              ? {
                  width: widthOpt ?? (devicePreset === 'web' ? 1440 : 375),
                  height: heightOpt ?? (devicePreset === 'web' ? 900 : 812),
                }
              : undefined,
          minScore: minScoreOpt,
          strictWarnings: flags['strict-warnings'] === 'true',
          ...(flags.aesthetic ? { aestheticPresetOrPath: flags.aesthetic } : {}),
          ...(flags['aesthetic-gate'] === 'true'
            ? { enforceAestheticGate: true }
            : {}),
          ...(flags['strict-aesthetic'] === 'true'
            ? { enforceAestheticGate: true, strictAestheticGate: true }
            : {}),
        });

        const stdout =
          flags.json === 'true'
            ? JSON.stringify(result.summary, null, 2)
            : formatCheckReport(result.summary);

        return {
          exitCode: result.exitCode,
          stdout,
          stderr: '',
        };
      }

      case 'doctor': {
        const report = await runDoctor();
        const stdout =
          flags.json === 'true'
            ? JSON.stringify(report, null, 2)
            : formatDoctorReport(report);
        return {
          exitCode: report.ok ? 0 : 1,
          stdout,
          stderr: '',
        };
      }

      case 'init-skill': {
        for (const valueFlag of ['target', 'dir', 'out'] as const) {
          if (valuelessFlags.has(valueFlag)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `init-skill flag --${valueFlag} requires a value.`,
            };
          }
        }
        if (flags.dir !== undefined && flags.dir.trim().length === 0) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'Invalid --dir: expected a non-empty directory path.',
          };
        }
        if (flags.out !== undefined && flags.out.trim().length === 0) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'Invalid --out: expected a non-empty file path.',
          };
        }
        let targetHost: SkillTargetHost | undefined;
        if (flags.target !== undefined) {
          if (!isSkillTargetHost(flags.target)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --target="${flags.target}": expected one of ${SKILL_TARGET_HOSTS.join(', ')}.`,
            };
          }
          targetHost = flags.target;
        }
        const printOnly = flags.print === 'true';
        const result = initSturdyUiSkill({
          projectDir: flags.dir ?? positionals[0],
          target: targetHost,
          outPath: flags.out,
          force: flags.force === 'true',
          printOnly,
        });
        if (printOnly) {
          return {
            exitCode: 0,
            stdout: result.content,
            stderr: '',
          };
        }
        return {
          exitCode: 0,
          stdout: JSON.stringify(
            {
              sourcePath: result.sourcePath,
              targetPath: result.targetPath,
              written: result.written,
            },
            null,
            2
          ),
          stderr: '',
        };
      }

      case 'ingest': {
        const source = flags.source;
        if (!source) {
          return {
            exitCode: 1,
            stdout: '',
            stderr:
              'ingest requires --source <figma-json|figma-api|lanhu|screenshot>',
          };
        }
        const assetOutputDir =
          flags['assets-dir'] ?? resolve(process.cwd(), '.sturdyui/assets');
        let doc;
        if (source === 'figma-api') {
          const fileKey = flags['file-key'];
          const nodeId = flags['node-id'];
          if (!fileKey || !nodeId) {
            return {
              exitCode: 1,
              stdout: '',
              stderr:
                'ingest --source figma-api requires --file-key <key> and --node-id <id> (and --token <tok> or FIGMA_TOKEN env var)',
            };
          }
          doc = await ingestDesignSource({
            kind: 'figma-api',
            fileKey,
            nodeId,
            token: flags.token ?? process.env.FIGMA_TOKEN ?? '',
            assetOutputDir,
          });
        } else {
          const input = flags.input;
          if (!input) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: 'ingest requires --source and --input',
            };
          }
          if (source === 'figma-json') {
            doc = await ingestDesignSource({
              kind: 'figma-json',
              jsonPath: input,
              referenceImagePath: flags.ref ?? input,
              assetOutputDir,
            });
          } else if (source === 'lanhu') {
            doc = await ingestDesignSource({
              kind: 'lanhu',
              urlOrSnapshotPath: input,
              storageStatePath: flags['storage-state'],
              assetOutputDir,
            });
          } else if (source === 'screenshot') {
            doc = await ingestDesignSource({
              kind: 'screenshot',
              imagePath: input,
              iconRegistryDbPath: flags['icon-db'],
              assetOutputDir,
            });
          } else {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Unsupported ingest source: ${source}`,
            };
          }
        }
        return { exitCode: 0, stdout: writeOut(flags.out, doc), stderr: '' };
      }

      case 'compile': {
        if (!flags.input) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'compile requires --input <rawVisualJson>',
          };
        }
        const rawDoc = RawVisualDocumentSchema.parse(
          JSON.parse(readFileSync(resolve(flags.input), 'utf8'))
        );
        const quantizeMode = flags.mode
          ? QuantizeModeSchema.parse(flags.mode)
          : 'strict-system';
        const spacingGridUnitPt = flags.grid === '8' ? 8 : 4;
        const intentDoc = await compileRawToDesignIntent(rawDoc, {
          quantizeMode,
          spacingGridUnitPt,
        });
        return { exitCode: 0, stdout: writeOut(flags.out, intentDoc), stderr: '' };
      }

      case 'profile': {
        if (!flags.repo) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'profile requires --repo <dir>',
          };
        }
        const profile = await harvestProjectProfile({
          projectName: flags.name ?? 'sturdyui-project',
          repoRoot: flags.repo,
          mode: flags.mode === 'greenfield' ? 'greenfield' : 'brownfield',
          targetDialect: flags.dialect
            ? TargetDialectSchema.parse(flags.dialect)
            : 'h5-react',
        });
        return { exitCode: 0, stdout: writeOut(flags.out, profile), stderr: '' };
      }

      case 'verify-fast': {
        if (!flags.target) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'verify-fast requires --target <urlOrHtmlPath>',
          };
        }
        const scenarios = flags.scenarios
          ? flags.scenarios
              .split(',')
              .map((s) => ChaosScenarioSchema.parse(s.trim()))
          : undefined;
        const intentDoc = flags.intent
          ? DesignIntentDocumentSchema.parse(
              JSON.parse(readFileSync(resolve(flags.intent), 'utf8'))
            )
          : undefined;
        const pixelMode =
          flags['pixel-mode'] === 'baseline-regression'
            ? 'baseline-regression'
            : flags['pixel-mode'] === 'design-reference-masked'
              ? 'design-reference-masked'
              : undefined;

        const copyCheckMode =
          flags['copy-check-mode'] === 'strict-all' ||
          flags['copy-check-mode'] === 'static-labels' ||
          flags['copy-check-mode'] === 'off'
            ? flags['copy-check-mode']
            : undefined;

        const widthOpt = parseNumericFlag(flags, 'width', 1, 10000);
        const heightOpt = parseNumericFlag(flags, 'height', 1, 10000);
        const minSsimOpt = parseNumericFlag(flags, 'min-ssim', 0, 1);
        const minMediaRegionSsimOpt = parseNumericFlag(
          flags,
          'min-media-region-ssim',
          0,
          1
        );
        const maxMediaRegionColorDeltaOpt = parseNumericFlag(
          flags,
          'max-media-region-color-delta',
          0,
          442
        );
        const maxPixelDiffOpt = parseNumericFlag(flags, 'max-pixel-diff', 0, 1);
        const motionContract = flags.motion
          ? parseMotionMarkdown(
              readFileSync(resolve(flags.motion), 'utf8'),
              resolve(flags.motion)
            )
          : undefined;
        const motionInteractionProbes = flags.probes
          ? z
              .array(MotionInteractionProbeSchema)
              .parse(JSON.parse(readFileSync(resolve(flags.probes), 'utf8')))
          : undefined;

        const report = await runFastLoopVerification({
          targetUrlOrFilePath: flags.target,
          intentDoc,
          scenarios,
          viewportPt:
            widthOpt !== undefined || heightOpt !== undefined
              ? {
                  width: widthOpt ?? 375,
                  height: heightOpt ?? 812,
                }
              : undefined,
          legacyBaselineDbPath: flags['baseline-db'],
          referenceImagePath: flags['ref-image'],
          pixelDiffOutputDir: flags['diff-dir'],
          emitDiffHeatmap: flags['no-heatmap'] === 'true' ? false : undefined,
          pixelMode,
          minSsim: minSsimOpt,
          minMediaRegionSsim: minMediaRegionSsimOpt,
          maxMediaRegionColorDelta: maxMediaRegionColorDeltaOpt,
          maxPixelDiffRatio: maxPixelDiffOpt,
          strictWcagAA: flags['strict-wcag-aa'] === 'true' ? true : undefined,
          respectDesignIntentContrast:
            flags['respect-design-intent-contrast'] === 'false'
              ? false
              : flags['respect-design-intent-contrast'] === 'true'
                ? true
                : undefined,
          copyCheckMode,
          enableMotionCraftRuntime:
            flags['motion-runtime'] === 'false'
              ? false
              : flags['motion-runtime'] === 'true'
                ? true
                : undefined,
          motionContract,
          motionInteractionProbes,
        });
        return { exitCode: 0, stdout: writeOut(flags.out, report), stderr: '' };
      }

      case 'audit-taro': {
        if (!flags.dir) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'audit-taro requires --dir <generatedDir>',
          };
        }
        const files = collectTaroAuditFilesFromDir(flags.dir);
        const profile = flags.profile
          ? ProjectProfileSchema.parse(
              JSON.parse(readFileSync(resolve(flags.profile), 'utf8'))
            )
          : undefined;
        const auditResult = auditTaroCompatibility(files, {
          tokenMap: profile?.tokenMap,
          checkVirtualHost: flags['check-virtual-host'] === 'true',
        });
        return { exitCode: 0, stdout: writeOut(flags.out, auditResult), stderr: '' };
      }

      case 'audit-motion': {
        if (!flags.dir) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'audit-motion requires --dir <sourceDir>',
          };
        }
        const files = collectMotionAuditFilesFromDir(flags.dir);
        const motionContract = flags.motion
          ? parseMotionMarkdown(
              readFileSync(resolve(flags.motion), 'utf8'),
              resolve(flags.motion)
            )
          : undefined;
        let maxTransitionDurationMs: number | undefined;
        if (flags['max-ms'] !== undefined) {
          const parsed = Number(flags['max-ms'].trim());
          if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --max-ms="${flags['max-ms']}": expected finite number in (0, 1000].`,
            };
          }
          maxTransitionDurationMs = parsed;
        }
        const auditResult = auditMotionCraft(files, {
          motionContract,
          maxTransitionDurationMs,
          checkUnscopedHover:
            flags['check-unscoped-hover'] === 'false' ? false : true,
        });
        return { exitCode: 0, stdout: writeOut(flags.out, auditResult), stderr: '' };
      }

      case 'export-contracts': {
        if (!flags.name) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'export-contracts requires --name <projectName>',
          };
        }
        let parsedDialect:
          | ReturnType<typeof TargetDialectSchema.parse>
          | undefined;
        if (flags.dialect !== undefined) {
          const dialectResult = TargetDialectSchema.safeParse(flags.dialect);
          if (!dialectResult.success) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --dialect="${flags.dialect}": expected one of ${TargetDialectSchema.options.join(', ')}.`,
            };
          }
          parsedDialect = dialectResult.data;
        }

        let profile = flags.profile
          ? ProjectProfileSchema.parse(
              JSON.parse(readFileSync(resolve(flags.profile), 'utf8'))
            )
          : undefined;
        if (!profile && flags.repo) {
          profile = await harvestProjectProfile({
            projectName: flags.name,
            repoRoot: flags.repo,
            mode: flags.mode === 'greenfield' ? 'greenfield' : 'brownfield',
            targetDialect: parsedDialect ?? 'h5-react',
          });
        }
        const intentDocs = flags.intents
          ? flags.intents
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .map((p) =>
                DesignIntentDocumentSchema.parse(
                  JSON.parse(readFileSync(resolve(p), 'utf8'))
                )
              )
          : [];

        const rawArchetype = flags.archetype;
        if (
          rawArchetype !== undefined &&
          !DESIGN_ARCHETYPE_IDS.includes(rawArchetype as DesignArchetypeId)
        ) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Invalid --archetype="${rawArchetype}": expected one of ${DESIGN_ARCHETYPE_IDS.join(', ')}.`,
          };
        }

        const effectiveDialect = profile?.targetDialect ?? parsedDialect;
        const hasRepoColors = Boolean(
          profile?.tokenMap.tokens.some(
            (t) => t.category === 'color' && Boolean(t.normalizedHex)
          )
        );
        if (valuelessFlags.has('url')) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'export-contracts flag --url requires an http(s):// webpage URL.',
          };
        }
        if (valuelessFlags.has('moodboard')) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'export-contracts flag --moodboard requires an image path or http(s):// URL.',
          };
        }
        if (flags.moodboard !== undefined && flags.url !== undefined) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'Pass either --moodboard or --url (not both).',
          };
        }
        if (
          flags.moodboard !== undefined &&
          flags.moodboard.trim().length === 0
        ) {
          return {
            exitCode: 1,
            stdout: '',
            stderr:
              'export-contracts flag --moodboard requires a non-empty image path or http(s):// URL.',
          };
        }
        if (flags.url !== undefined && !isWebpageMoodboardUrl(flags.url)) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Invalid --url="${flags.url}": expected an http(s):// or file:// HTML URL.`,
          };
        }
        if (valuelessFlags.has('device')) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'export-contracts flag --device requires web or mobile.',
          };
        }
        let refDevice: 'web' | 'mobile' | undefined;
        if (flags.device !== undefined) {
          if (flags.device !== 'web' && flags.device !== 'mobile') {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Invalid --device="${flags.device}": expected web or mobile.`,
            };
          }
          refDevice = flags.device;
        }
        let moodboardSeed;
        const moodboardSource = flags.moodboard ?? flags.url;
        if (moodboardSource) {
          try {
            moodboardSeed = await extractMoodboardVisualSeed(moodboardSource, {
              ...(refDevice ? { device: refDevice } : {}),
            });
          } catch (err) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: err instanceof Error ? err.message : String(err),
            };
          }
        }

        const resolvedArchetype: DesignArchetypeId | undefined =
          rawArchetype !== undefined
            ? (rawArchetype as DesignArchetypeId)
            : intentDocs.length === 0 && !hasRepoColors && !flags.aesthetic
              ? moodboardSeed
                ? moodboardSeed.recommendedArchetype
                : flags.brief
                  ? inferDesignArchetypeFromBrief(flags.brief, effectiveDialect)
                  : undefined
              : undefined;

        const rawPreset = flags['motion-preset'];
        const VALID_PRESETS: readonly MotionPresetId[] = [
          'standard',
          'wechat',
          'linear',
          'apple',
        ];
        if (
          rawPreset !== undefined &&
          !VALID_PRESETS.includes(rawPreset as MotionPresetId)
        ) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Invalid --motion-preset="${rawPreset}": expected one of ${VALID_PRESETS.join(', ')}.`,
          };
        }

        const preset: MotionPresetId =
          rawPreset !== undefined
            ? (rawPreset as MotionPresetId)
            : resolvedArchetype !== undefined
              ? getDefaultMotionPresetForArchetype(resolvedArchetype)
              : moodboardSeed !== undefined
                ? moodboardSeed.recommendedMotionPreset
                : effectiveDialect === 'weapp-taro' ||
                    effectiveDialect === 'weapp-native'
                  ? 'wechat'
                  : effectiveDialect === 'ios-swiftui'
                    ? 'apple'
                    : 'standard';

        for (const valueFlag of [
          'aesthetic',
          'density',
          'surface-craft',
          'color-strategy',
          'geometry-grammar',
        ] as const) {
          if (valuelessFlags.has(valueFlag)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `export-contracts flag --${valueFlag} requires a value.`,
            };
          }
        }
        const parsedDensity = flags.density
          ? AestheticDensitySchema.parse(flags.density)
          : undefined;
        const parsedSurfaceCraft = flags['surface-craft']
          ? SurfaceCraftSchema.parse(flags['surface-craft'])
          : undefined;
        const parsedColorStrategy = flags['color-strategy']
          ? ColorStrategySchema.parse(flags['color-strategy'])
          : undefined;
        const parsedGeometryGrammar = flags['geometry-grammar']
          ? GeometryGrammarSchema.parse(flags['geometry-grammar'])
          : undefined;
        const maxAccentPctOpt = parseNumericFlag(flags, 'max-accent-pct', 1, 60);
        const maxCardNestingOpt = parseNumericFlag(flags, 'max-card-nesting', 0, 4);
        const minDisplayRatioOpt = parseNumericFlag(
          flags,
          'min-display-ratio',
          1.2,
          4.0
        );
        const maxRadiusOpt = parseNumericFlag(flags, 'max-radius', 0, 999);
        const hasAestheticAxisOverrides =
          parsedDensity !== undefined ||
          parsedSurfaceCraft !== undefined ||
          parsedColorStrategy !== undefined ||
          parsedGeometryGrammar !== undefined ||
          maxAccentPctOpt !== undefined ||
          maxCardNestingOpt !== undefined ||
          minDisplayRatioOpt !== undefined ||
          maxRadiusOpt !== undefined;

        let designContract;
        try {
          designContract = synthesizeDesignContract({
            projectName: flags.name,
            profile,
            intentDocs,
            archetype: resolvedArchetype,
            brief: flags.brief,
            moodboardSeed,
            accentHex: flags.accent,
            ...(flags.aesthetic ? { aestheticPresetOrPath: flags.aesthetic } : {}),
            ...(hasAestheticAxisOverrides
              ? {
                  aestheticOverrides: {
                    ...(parsedDensity ? { density: parsedDensity } : {}),
                    ...(parsedSurfaceCraft ? { surfaceCraft: parsedSurfaceCraft } : {}),
                    ...(parsedColorStrategy
                      ? { colorStrategy: parsedColorStrategy }
                      : {}),
                    ...(parsedGeometryGrammar
                      ? { geometryGrammar: parsedGeometryGrammar }
                      : {}),
                    ...(maxAccentPctOpt !== undefined
                      ? { maxAccentAreaPct: maxAccentPctOpt }
                      : {}),
                    ...(maxCardNestingOpt !== undefined
                      ? { maxCardNestingDepth: Math.round(maxCardNestingOpt) }
                      : {}),
                    ...(minDisplayRatioOpt !== undefined
                      ? { minDisplayToBodyRatio: minDisplayRatioOpt }
                      : {}),
                    ...(maxRadiusOpt !== undefined
                      ? { maxRadiusPt: maxRadiusOpt }
                      : {}),
                  },
                }
              : {}),
            targetPlatforms: parsedDialect ? [parsedDialect] : undefined,
            genre: flags.genre,
          });
        } catch (err) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: err instanceof Error ? err.message : String(err),
          };
        }
        const extractedChoreo = moodboardSeed?.webpageLayoutDna?.choreographyDna;
        const motionContract = flags.motion
          ? mergeChoreographyIntoMotionContract(
              parseMotionMarkdown(
                readFileSync(resolve(flags.motion), 'utf8'),
                resolve(flags.motion)
              ),
              extractedChoreo
            )
          : profile?.motionContract && rawPreset === undefined
            ? mergeChoreographyIntoMotionContract(
                profile.motionContract,
                extractedChoreo
              )
            : createDefaultMotionContract(preset, {
                choreographyDna: extractedChoreo,
              });

        const exportOutDir = flags['out-dir'] ?? flags.out;
        if (exportOutDir) {
          const written = writeProjectDesignContracts({
            outputDir: exportOutDir,
            designContract,
            motionContract,
          });
          return {
            exitCode: 0,
            stdout: JSON.stringify(
              {
                designMdPath: written.designMdPath,
                motionMdPath: written.motionMdPath,
                preservedVariants: written.preservedVariants,
                colorTokenCount: written.designContract.colorTokens.length,
                reusableComponentCount:
                  written.designContract.reusableComponents.length,
                motionPreset: motionContract.id,
                ...(moodboardSeed ? { moodboardSeed } : {}),
              },
              null,
              2
            ),
            stderr: '',
          };
        }

        return {
          exitCode: 0,
          stdout: JSON.stringify(
            {
              designMarkdown: renderDesignMarkdown(designContract),
              motionMarkdown: renderMotionMarkdown(motionContract),
            },
            null,
            2
          ),
          stderr: '',
        };
      }

      case 'probe-host': {
        if (!flags.target || !flags['out-dir']) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'probe-host requires --target and --out-dir',
          };
        }
        const platform = flags.platform ?? 'h5-webkit';
        const snapshots: HostRenderSnapshot[] = [];
        if (platform === 'h5-webkit') {
          const probe = new H5WebKitProbe({ outputDir: flags['out-dir'] });
          snapshots.push(await probe.mountAndCapture(flags.target, 'BASELINE'));
          snapshots.push(
            await probe.mountAndCapture(flags.target, 'LONG_3X_STRESS')
          );
        } else if (platform === 'ios-simulator') {
          const probe = new IosSimulatorProbe({ outputDir: flags['out-dir'] });
          snapshots.push(await probe.mountAndCapture(flags.target, 'BASELINE'));
          snapshots.push(
            await probe.mountAndCapture(flags.target, 'LONG_3X_STRESS')
          );
        } else {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Unsupported CLI probe platform: ${platform}`,
          };
        }
        return { exitCode: 0, stdout: writeOut(flags.out, snapshots), stderr: '' };
      }

      case 'brief': {
        if (!flags.input) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'brief requires --input <briefJson>',
          };
        }
        const brief = HumanHandoffBriefSchema.parse(
          JSON.parse(readFileSync(resolve(flags.input), 'utf8'))
        );
        const markdown = formatHumanHandoffBriefMarkdown(brief);
        if (flags.out) {
          const abs = resolve(flags.out);
          mkdirSync(dirname(abs), { recursive: true });
          writeFileSync(abs, markdown, 'utf8');
        }
        return { exitCode: 0, stdout: markdown.trimEnd(), stderr: '' };
      }

      case 'signoff': {
        if (!flags.snapshots || !flags.out || !flags.ref) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: 'signoff requires --ref, --snapshots, and --out',
          };
        }
        const rawSnaps = JSON.parse(
          readFileSync(resolve(flags.snapshots), 'utf8')
        ) as unknown[];
        const snapshots = rawSnaps.map((s) => HostRenderSnapshotSchema.parse(s));

        let violations;
        let productionGate: ProductionGateSummary | undefined;

        if (flags['fast-report']) {
          const fastReport = FastLoopReportSchema.parse(
            JSON.parse(readFileSync(resolve(flags['fast-report']), 'utf8'))
          );
          violations = fastReport.violations;
          productionGate = fastReport.productionGate;
        }

        if (!violations && flags.violations) {
          const parsed = JSON.parse(
            readFileSync(resolve(flags.violations), 'utf8')
          ) as unknown;
          const arr = Array.isArray(parsed)
            ? parsed
            : parsed && typeof parsed === 'object' && 'violations' in parsed
              ? (parsed as { violations: unknown[] }).violations
              : [];
          violations = arr.map((v) => InvariantViolationSchema.parse(v));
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

        if (flags.gate) {
          const parsed = JSON.parse(
            readFileSync(resolve(flags.gate), 'utf8')
          ) as unknown;
          const payload =
            parsed &&
            typeof parsed === 'object' &&
            'productionGate' in parsed &&
            (parsed as { productionGate?: unknown }).productionGate !== undefined
              ? (parsed as { productionGate: unknown }).productionGate
              : parsed;
          productionGate = ProductionGateSummarySchema.parse(payload);
        }

        const outPath = await generateSignoffBoardHtml({
          title: flags.title ?? 'Sturdy UI Signoff Report',
          rawReferenceImagePath: flags.ref,
          snapshots,
          violations,
          productionGate,
          outputHtmlPath: flags.out,
        });
        return {
          exitCode: 0,
          stdout: JSON.stringify({ outputHtmlPath: outPath }, null, 2),
          stderr: '',
        };
      }

      case 'parity': {
        for (const valueFlag of ['ref', 'target', 'device', 'html', 'out']) {
          if (valuelessFlags.has(valueFlag)) {
            return {
              exitCode: 1,
              stdout: '',
              stderr: `Flag --${valueFlag} requires a value.`,
            };
          }
        }
        const refUrl = flags.ref ?? positionals[0];
        const targetUrl = flags.target ?? positionals[1];
        if (!refUrl || !targetUrl) {
          return {
            exitCode: 1,
            stdout: '',
            stderr:
              'parity requires --ref <referenceUrl> and --target <targetUrl> (or two positional http(s):// URLs).',
          };
        }
        const deviceRaw = flags.device;
        if (deviceRaw !== undefined && deviceRaw !== 'web' && deviceRaw !== 'mobile') {
          return {
            exitCode: 1,
            stdout: '',
            stderr: `Invalid --device="${deviceRaw}": expected web or mobile.`,
          };
        }
        const includeFilmstrip = flags['no-filmstrip'] !== 'true';
        let report;
        try {
          report = await compareChoreographyParity(refUrl, targetUrl, {
            device: deviceRaw ?? 'web',
            includeFilmstrip,
          });
        } catch (err) {
          return {
            exitCode: 1,
            stdout: '',
            stderr: err instanceof Error ? err.message : String(err),
          };
        }

        let htmlPath: string | undefined;
        if (flags.html) {
          htmlPath = resolve(flags.html);
          mkdirSync(dirname(htmlPath), { recursive: true });
          writeFileSync(htmlPath, generateChoreographyParityBoardHtml(report), 'utf8');
        }

        const compactReport = {
          ...report,
          filmstripFrames: report.filmstripFrames.map((f) => ({
            progressPct: f.progressPct,
            label: f.label,
            hasRefImage: Boolean(f.refDataUrl),
            hasTargetImage: Boolean(f.targetDataUrl),
          })),
          ...(htmlPath ? { htmlReportPath: htmlPath } : {}),
        };

        if (flags.out) {
          const outAbs = resolve(flags.out);
          mkdirSync(dirname(outAbs), { recursive: true });
          writeFileSync(outAbs, JSON.stringify(compactReport, null, 2), 'utf8');
        }

        if (flags.json === 'true') {
          return {
            exitCode: report.status === 'FAIL' ? 1 : 0,
            stdout: JSON.stringify(compactReport, null, 2),
            stderr: '',
          };
        }

        const lines = [
          `Sturdy UI Choreography Parity — ${report.status} (${report.overallCoverageScore}/100)`,
          `Ref:    ${report.referenceUrl}`,
          `Target: ${report.targetUrl} (${report.viewportPt.width}×${report.viewportPt.height})`,
          `Primitives: ${report.primitiveCoverage.coveragePct}% (${report.primitiveCoverage.covered.length}/${report.primitiveCoverage.covered.length + report.primitiveCoverage.missing.length})`,
          `Sticky Patterns: ${report.trackParity.patternCoveragePct}% (Ref ${report.trackParity.referenceTrackCount} tracks -> Target ${report.trackParity.targetTrackCount} tracks)`,
          ...(report.interactiveParity
            ? [
                `Interactive States: ${report.interactiveParity.coveragePct}% (Ref ${report.interactiveParity.referenceStateCount} -> Target ${report.interactiveParity.targetStateCount}; covered: ${report.interactiveParity.coveredKinds.join(', ') || 'none'})`,
              ]
            : []),
          ...(report.gpuParity &&
          (report.gpuParity.referenceShaderCount > 0 ||
            report.gpuParity.targetShaderCount > 0 ||
            report.gpuParity.referenceExternal3dAssets.length > 0)
            ? [
                `Runtime GPU / 3D: shaders=${report.gpuParity.targetShaderCount}/${report.gpuParity.referenceShaderCount}, uniforms=${report.gpuParity.targetUniformCount}/${report.gpuParity.referenceUniformCount}, 3dAssets=${report.gpuParity.targetExternal3dAssets.length}/${report.gpuParity.referenceExternal3dAssets.length} (${report.gpuParity.gpuMatched ? 'MATCHED' : 'GAP'})`,
              ]
            : []),
          ...(report.microCraftParity
            ? [
                `Micro-Craft: ${report.microCraftParity.coveragePct}% (font=${report.microCraftParity.fontFullnessMatched ? 'OK' : 'GAP'}, superellipse=${report.microCraftParity.superellipseCurvatureMatched ? 'OK' : 'GAP'}, delicacy=${report.microCraftParity.motionDelicacyMatched ? 'OK' : 'GAP'})`,
              ]
            : []),
          ...(report.ambientDensityParity
            ? [
                `Ambient Density: ${report.ambientDensityParity.coveragePct}% (svgPaths=${report.ambientDensityParity.targetAnimatedSvgPaths}/${report.ambientDensityParity.referenceAnimatedSvgPaths}, accentFlow=${report.ambientDensityParity.accentFlowMatched ? 'OK' : 'GAP'}, organicClip=${report.ambientDensityParity.organicClipMatched ? 'OK' : 'GAP'}, density=${report.ambientDensityParity.targetDensityScore}/${report.ambientDensityParity.referenceDensityScore})`,
              ]
            : []),
          `Scroll Telemetry: p50=${report.continuityTelemetry.p50FrameMs}ms, p95=${report.continuityTelemetry.p95FrameMs}ms, >33ms=${report.continuityTelemetry.framesOver33ms}/${report.continuityTelemetry.framesSampled}, CLS=${report.continuityTelemetry.cls}, hardJumps=${report.continuityTelemetry.hardJumpCount}`,
        ];
        if (report.gaps.length > 0) {
          lines.push('Gaps:');
          for (const g of report.gaps) lines.push(`  - ${g}`);
        } else {
          lines.push('Gaps: none');
        }
        if (htmlPath) {
          lines.push(`HTML Filmstrip Report: ${htmlPath}`);
        }
        return {
          exitCode: report.status === 'FAIL' ? 1 : 0,
          stdout: lines.join('\n'),
          stderr: '',
        };
      }

      case 'mcp': {
        await startSturdyUiMcpStdioServer();
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      default:
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Unknown command '${command}'. Run 'sturdyui --help' for usage.`,
        };
    }
  } catch (error) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
    };
  }
}
