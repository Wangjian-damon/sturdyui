import { execFile } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSturdyUiMcpServer,
  formatSetupReport,
  getSturdyUiCapabilitiesSummary,
  runCli,
  runSturdyUiSetup,
} from '../src/index';

const execFileAsync = promisify(execFile);

const tempDirs: string[] = [];
function makeTmpDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('sturdyui setup & built-in MCP starter prompts (non-frontend onboarding)', () => {
  it('configures all 3 AI editors on a fresh project folder, preserves custom entries without --force, and supports --force overwrite', async () => {
    const summary = getSturdyUiCapabilitiesSummary();
    expect(summary.cliCommands).toContain('setup');
    expect(summary.mcpPrompts).toEqual([
      'build_from_webpage',
      'build_from_screenshot',
      'build_from_figma',
      'build_from_idea',
    ]);

    // Fresh empty folder -> auto configures claude, cursor, antigravity
    const freshDir = makeTmpDir('sturdyui-setup-fresh-');
    const first = await runSturdyUiSetup({
      projectDir: freshDir,
      skipDoctor: true,
    });
    expect(first.clients.map((c) => c.client)).toEqual([
      'claude',
      'cursor',
      'antigravity',
    ]);
    for (const item of first.clients) {
      expect(item.mcpStatus).toBe('created');
      expect(item.skillStatus).toBe('written');
      expect(existsSync(item.mcpConfigPath)).toBe(true);
      expect(existsSync(item.skillPath)).toBe(true);
    }

    const humanOut = formatSetupReport(first);
    expect(humanOut).toContain('Sturdy UI Setup — Ready to build!');
    expect(humanOut).toContain('Claude Code');
    expect(humanOut).toContain('Cursor');
    expect(humanOut).toContain('Antigravity');
    expect(humanOut).toContain('From a webpage:');

    // Re-running setup is idempotent (already-configured + already-exists)
    const second = await runSturdyUiSetup({
      projectDir: freshDir,
      skipDoctor: true,
    });
    for (const item of second.clients) {
      expect(item.mcpStatus).toBe('already-configured');
      expect(item.skillStatus).toBe('already-exists');
    }

    // Existing Cursor-only repo with another MCP server + BOM: auto detects Cursor only & preserves sibling server
    const cursorDir = makeTmpDir('sturdyui-setup-cursor-');
    mkdirSync(join(cursorDir, '.cursor'), { recursive: true });
    writeFileSync(
      join(cursorDir, '.cursor', 'mcp.json'),
      `\uFEFF${JSON.stringify(
        {
          mcpServers: {
            existingTool: { command: 'node', args: ['tool.js'] },
          },
        },
        null,
        2
      )}`,
      'utf8'
    );
    const cursorRes = await runSturdyUiSetup({
      projectDir: cursorDir,
      skipDoctor: true,
    });
    expect(cursorRes.clients).toHaveLength(1);
    expect(cursorRes.clients[0]?.client).toBe('cursor');
    expect(cursorRes.clients[0]?.mcpStatus).toBe('updated');

    const merged = JSON.parse(
      readFileSync(join(cursorDir, '.cursor', 'mcp.json'), 'utf8')
    ) as { mcpServers: Record<string, { command: string; args: string[]; env?: Record<string, string> }> };
    expect(merged.mcpServers.existingTool?.command).toBe('node');
    expect(merged.mcpServers.sturdyui).toEqual({
      command: 'npx',
      args: ['-y', 'sturdyui', 'mcp'],
    });

    // Preserves custom sturdyui MCP entry (e.g. custom env/command) unless --force is passed
    const customDir = makeTmpDir('sturdyui-setup-custom-');
    writeFileSync(
      join(customDir, '.mcp.json'),
      JSON.stringify(
        {
          mcpServers: {
            sturdyui: {
              command: 'node',
              args: ['custom/bin.js', 'mcp'],
              env: { STURDYUI_CHROMIUM_PATH: '/custom/chrome' },
            },
          },
        },
        null,
        2
      ),
      'utf8'
    );
    const keepCustom = await runSturdyUiSetup({
      projectDir: customDir,
      client: 'claude',
      skipDoctor: true,
    });
    expect(keepCustom.clients[0]?.mcpStatus).toBe('already-configured');
    const keptJson = JSON.parse(
      readFileSync(join(customDir, '.mcp.json'), 'utf8')
    ) as { mcpServers: { sturdyui: { command: string; env?: Record<string, string> } } };
    expect(keptJson.mcpServers.sturdyui.command).toBe('node');
    expect(keptJson.mcpServers.sturdyui.env?.STURDYUI_CHROMIUM_PATH).toBe(
      '/custom/chrome'
    );

    const forceOverwrite = await runSturdyUiSetup({
      projectDir: customDir,
      client: 'claude',
      force: true,
      skipDoctor: true,
    });
    expect(forceOverwrite.clients[0]?.mcpStatus).toBe('updated');
    expect(forceOverwrite.clients[0]?.skillStatus).toBe('written');
    const forcedJson = JSON.parse(
      readFileSync(join(customDir, '.mcp.json'), 'utf8')
    ) as { mcpServers: { sturdyui: { command: string; args: string[] } } };
    expect(forcedJson.mcpServers.sturdyui).toEqual({
      command: 'npx',
      args: ['-y', 'sturdyui', 'mcp'],
    });
  });

  it('handles CLI setup --help/-h non-destructively, --json, malformed JSON protection, and validation errors', async () => {
    // --help and -h print usage without creating files or literal -h directories
    const helpDir = makeTmpDir('sturdyui-setup-help-');
    const helpRes1 = await runCli(['setup', '--dir', helpDir, '--help']);
    expect(helpRes1.exitCode).toBe(0);
    expect(helpRes1.stdout).toContain('sturdyui setup');

    const helpRes2 = await runCli(['setup', '--dir', helpDir, '-h']);
    expect(helpRes2.exitCode).toBe(0);
    expect(helpRes2.stdout).toContain('sturdyui setup');
    expect(existsSync(join(helpDir, '.mcp.json'))).toBe(false);
    expect(existsSync(join(helpDir, '-h'))).toBe(false);

    const unknownShortRes = await runCli(['setup', '-z']);
    expect(unknownShortRes.exitCode).toBe(1);
    expect(unknownShortRes.stderr).toContain('Unknown flag "-z"');

    // Standard CLI setup + --json output
    const cliDir = makeTmpDir('sturdyui-setup-cli-');
    const okRes = await runCli(['setup', '--dir', cliDir, '--client', 'claude']);
    expect(okRes.exitCode).toBe(0);
    expect(okRes.stdout).toContain('Sturdy UI Setup —');
    expect(existsSync(join(cliDir, '.mcp.json'))).toBe(true);
    expect(
      existsSync(join(cliDir, '.claude', 'skills', 'sturdyui', 'SKILL.md'))
    ).toBe(true);

    const jsonRes = await runCli([
      'setup',
      '--dir',
      cliDir,
      '--client',
      'claude',
      '--json',
    ]);
    expect(jsonRes.exitCode).toBe(0);
    const parsedJson = JSON.parse(jsonRes.stdout) as {
      clients: Array<{ client: string; mcpStatus: string }>;
    };
    expect(parsedJson.clients[0]?.client).toBe('claude');
    expect(parsedJson.clients[0]?.mcpStatus).toBe('already-configured');

    // Malformed JSON, JSON array, non-object mcpServers, and file passed as --dir all fail safely
    const badJsonDir = makeTmpDir('sturdyui-setup-badjson-');
    writeFileSync(join(badJsonDir, '.mcp.json'), '{ broken json', 'utf8');
    const badJsonRes = await runCli([
      'setup',
      '--dir',
      badJsonDir,
      '--client',
      'claude',
    ]);
    expect(badJsonRes.exitCode).toBe(1);
    expect(badJsonRes.stderr).toContain('invalid JSON');
    expect(readFileSync(join(badJsonDir, '.mcp.json'), 'utf8')).toBe(
      '{ broken json'
    );

    const arrayJsonDir = makeTmpDir('sturdyui-setup-arr-');
    writeFileSync(join(arrayJsonDir, '.mcp.json'), '[]', 'utf8');
    const arrayRes = await runCli([
      'setup',
      '--dir',
      arrayJsonDir,
      '--client',
      'claude',
    ]);
    expect(arrayRes.exitCode).toBe(1);
    expect(arrayRes.stderr).toContain('must be a JSON object');

    const badServersDir = makeTmpDir('sturdyui-setup-badservers-');
    writeFileSync(
      join(badServersDir, '.mcp.json'),
      JSON.stringify({ mcpServers: [] }),
      'utf8'
    );
    const badServersRes = await runCli([
      'setup',
      '--dir',
      badServersDir,
      '--client',
      'claude',
    ]);
    expect(badServersRes.exitCode).toBe(1);
    expect(badServersRes.stderr).toContain('non-object "mcpServers"');

    const fileAsDir = join(badServersDir, 'not-a-dir.txt');
    writeFileSync(fileAsDir, 'hi', 'utf8');
    const fileDirRes = await runCli([
      'setup',
      '--dir',
      fileAsDir,
      '--client',
      'claude',
    ]);
    expect(fileDirRes.exitCode).toBe(1);
    expect(fileDirRes.stderr).toContain('not a directory');

    const badClientRes = await runCli(['setup', '--client', 'vim']);
    expect(badClientRes.exitCode).toBe(1);
    expect(badClientRes.stderr).toContain('Invalid --client');

    const valuelessClientRes = await runCli(['setup', '--client']);
    expect(valuelessClientRes.exitCode).toBe(1);
    expect(valuelessClientRes.stderr).toContain('--client requires a value');

    const valuelessDirRes = await runCli(['setup', '--dir']);
    expect(valuelessDirRes.exitCode).toBe(1);
    expect(valuelessDirRes.stderr).toContain('--dir requires a value');
  });

  it('exposes server instructions and all 4 non-frontend MCP starter prompts with accurate dialect/archetype mapping', async () => {
    const server = createSturdyUiMcpServer();
    const client = new Client({
      name: 'sturdyui-prompts-test',
      version: '0.2.0',
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const instructions = client.getInstructions();
      expect(instructions).toBeDefined();
      expect(instructions).toContain('sturdyui_export_design_contracts');
      expect(instructions).toContain('sturdyui_check');

      const { prompts } = await client.listPrompts();
      const promptNames = prompts.map((p) => p.name).sort();
      expect(promptNames).toEqual([
        'build_from_figma',
        'build_from_idea',
        'build_from_screenshot',
        'build_from_webpage',
      ]);

      const webPrompt = await client.getPrompt({
        name: 'build_from_webpage',
        arguments: {
          url: 'https://example.com',
          idea: 'studio invoice dashboard',
          platform: 'web',
        },
      });
      const webText =
        webPrompt.messages[0]?.content.type === 'text'
          ? webPrompt.messages[0].content.text
          : '';
      expect(webText).toContain('projectName=');
      expect(webText).toContain('targetDialect="h5-react"');
      expect(webText).toContain('referenceDevice="web"');
      expect(webText).toContain('device="both"');
      expect(webText).toContain('https://example.com');
      expect(webText).toContain('studio invoice dashboard');

      const shotPrompt = await client.getPrompt({
        name: 'build_from_screenshot',
        arguments: {
          imagePath: './ref.png',
          idea: 'podcast queue app',
          platform: 'mobile',
        },
      });
      const shotText =
        shotPrompt.messages[0]?.content.type === 'text'
          ? shotPrompt.messages[0].content.text
          : '';
      expect(shotText).toContain('Mobile Web App');
      expect(shotText).toContain('targetDialect="h5-vue"');
      expect(shotText).toContain('moodboardImagePath="./ref.png"');
      expect(shotText).toContain('projectName=');

      const figmaPrompt = await client.getPrompt({
        name: 'build_from_figma',
        arguments: {
          figmaInput: './design.json',
          idea: 'checkout flow',
          platform: 'mini-program',
        },
      });
      const figmaText =
        figmaPrompt.messages[0]?.content.type === 'text'
          ? figmaPrompt.messages[0].content.text
          : '';
      expect(figmaText).toContain('targetDialect="weapp-taro"');
      expect(figmaText).toContain('sturdyui_compile_design_to_ir');
      expect(figmaText).toContain('projectName=');

      const ideaPrompt = await client.getPrompt({
        name: 'build_from_idea',
        arguments: {
          idea: 'studio treasury tracker',
          platform: 'web',
          style: 'dark-saas',
        },
      });
      const ideaText =
        ideaPrompt.messages[0]?.content.type === 'text'
          ? ideaPrompt.messages[0].content.text
          : '';
      expect(ideaText).toContain('archetype="linear-craft"');
      expect(ideaText).toContain('targetDialect="h5-react"');
      expect(ideaText).toContain('projectName=');
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('imports all built workspace packages cleanly without node:sqlite (Node 20 LTS simulation) and fails cleanly without creating empty dirs', async () => {
    const repoRoot = existsSync(resolve(process.cwd(), 'packages/mcp-server/dist/index.js'))
      ? process.cwd()
      : resolve(process.cwd(), '../..');
    const mcpDist = resolve(repoRoot, 'packages/mcp-server/dist/index.js');
    const ingestorsDist = resolve(repoRoot, 'packages/ingestors/dist/index.js');
    const verifiersDist = resolve(repoRoot, 'packages/verifiers-fast/dist/index.js');
    if (!existsSync(mcpDist) || !existsSync(ingestorsDist) || !existsSync(verifiersDist)) {
      return;
    }

    const workDir = makeTmpDir('sturdyui-node20-sim-');
    const probeScript = join(workDir, 'sim-node20.mjs');
    const assetDir = join(workDir, 'never-create-assets');
    const baselineDir = join(workDir, 'never-create-baseline');
    const ratchetDir = join(workDir, 'never-create-ratchet');

    writeFileSync(
      probeScript,
      `
import Module from 'node:module';
import { existsSync } from 'node:fs';

const origLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'node:sqlite' || request === 'sqlite') {
    const err = new Error('No such built-in module: ' + request);
    err.code = 'ERR_UNKNOWN_BUILTIN_MODULE';
    throw err;
  }
  return origLoad.call(this, request, parent, isMain);
};

const [mcpMod, ingestMod, verifierMod] = await Promise.all([
  import(${JSON.stringify(pathToFileURL(mcpDist).href)}),
  import(${JSON.stringify(pathToFileURL(ingestorsDist).href)}),
  import(${JSON.stringify(pathToFileURL(verifiersDist).href)}),
]);

const doctorRes = await mcpMod.runCli(['doctor', '--json']);
const doctorJson = JSON.parse(doctorRes.stdout);

const ratchetNoDb = await verifierMod.runRatchetConvergence({
  initialArtifact: 'v1',
  evaluateGeometry: async () => ({ scenariosTested: ['BASELINE'], violations: [] }),
});

let assetErr = '';
try {
  new ingestMod.AssetRegistry(${JSON.stringify(join(assetDir, 'icons.db'))});
} catch (err) {
  assetErr = err instanceof Error ? err.message : String(err);
}

let baselineErr = '';
try {
  new verifierMod.GeometryBaselineStore(${JSON.stringify(join(baselineDir, 'base.db'))});
} catch (err) {
  baselineErr = err instanceof Error ? err.message : String(err);
}

let ratchetErr = '';
try {
  await verifierMod.runRatchetConvergence({
    initialArtifact: 'v1',
    evaluateGeometry: async () => ({ scenariosTested: ['BASELINE'], violations: [] }),
    ratchetLogDbPath: ${JSON.stringify(join(ratchetDir, 'ratchet.db'))},
  });
} catch (err) {
  ratchetErr = err instanceof Error ? err.message : String(err);
}

console.log(JSON.stringify({
  doctorExit: doctorRes.exitCode,
  doctorOk: doctorJson.ok,
  sqliteStatus: doctorJson.checks.find((c) => c.id === 'node-sqlite')?.status,
  ratchetPassed: ratchetNoDb.report.passed,
  assetErr,
  baselineErr,
  ratchetErr,
  assetDirCreated: existsSync(${JSON.stringify(assetDir)}),
  baselineDirCreated: existsSync(${JSON.stringify(baselineDir)}),
  ratchetDirCreated: existsSync(${JSON.stringify(ratchetDir)}),
}));
`,
      'utf8'
    );

    const { stdout } = await execFileAsync(process.execPath, [probeScript]);
    const res = JSON.parse(stdout.trim()) as {
      doctorExit: number;
      doctorOk: boolean;
      sqliteStatus: string;
      ratchetPassed: boolean;
      assetErr: string;
      baselineErr: string;
      ratchetErr: string;
      assetDirCreated: boolean;
      baselineDirCreated: boolean;
      ratchetDirCreated: boolean;
    };
    expect(res.doctorExit).toBe(0);
    expect(res.doctorOk).toBe(true);
    expect(res.sqliteStatus).toBe('warn');
    expect(res.ratchetPassed).toBe(true);
    expect(res.assetErr).toContain('Node.js >= 22.13.0');
    expect(res.baselineErr).toContain('Node.js >= 22.13.0');
    expect(res.ratchetErr).toContain('Node.js >= 22.13.0');
    expect(res.assetDirCreated).toBe(false);
    expect(res.baselineDirCreated).toBe(false);
    expect(res.ratchetDirCreated).toBe(false);
  });
});
