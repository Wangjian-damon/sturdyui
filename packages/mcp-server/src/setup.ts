import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { runDoctor, type DoctorReport } from './doctor';
import { initSturdyUiSkill, type SkillTargetHost } from './skill';

export const SETUP_CLIENTS = ['claude', 'cursor', 'antigravity'] as const;
export type SetupClientId = (typeof SETUP_CLIENTS)[number];
export type SetupClientSelection = SetupClientId | 'all' | 'auto';

export interface SetupOptions {
  /** Project root directory (defaults to process.cwd()) */
  projectDir?: string;
  /** Which AI editor(s) to configure (default: 'auto') */
  client?: SetupClientSelection;
  /** Overwrite existing SKILL.md files if already present */
  force?: boolean;
  /** Skip doctor browser check (useful in unit tests) */
  skipDoctor?: boolean;
}

export interface SetupClientResult {
  client: SetupClientId;
  label: string;
  mcpConfigPath: string;
  mcpStatus: 'created' | 'updated' | 'already-configured';
  skillPath: string;
  skillStatus: 'written' | 'already-exists';
}

export interface SetupResult {
  projectDir: string;
  selection: SetupClientSelection;
  clients: SetupClientResult[];
  doctor?: DoctorReport;
}

const CLIENT_META: Record<
  SetupClientId,
  { label: string; mcpRelPath: string; skillTarget: SkillTargetHost; detectDirs: string[] }
> = {
  claude: {
    label: 'Claude Code',
    mcpRelPath: '.mcp.json',
    skillTarget: 'claude',
    detectDirs: ['.claude', '.mcp.json'],
  },
  cursor: {
    label: 'Cursor',
    mcpRelPath: '.cursor/mcp.json',
    skillTarget: 'cursor',
    detectDirs: ['.cursor'],
  },
  antigravity: {
    label: 'Antigravity',
    mcpRelPath: '.agents/mcp_config.json',
    skillTarget: 'antigravity',
    detectDirs: ['.agents', '.agent'],
  },
};

const STURDYUI_MCP_ENTRY = {
  command: 'npx',
  args: ['-y', 'sturdyui', 'mcp'],
};

export function isSetupClientSelection(
  value: string
): value is SetupClientSelection {
  return (
    value === 'auto' ||
    value === 'all' ||
    (SETUP_CLIENTS as readonly string[]).includes(value)
  );
}

function resolveClientsToConfigure(
  rootDir: string,
  selection: SetupClientSelection
): SetupClientId[] {
  if (selection === 'all') {
    return [...SETUP_CLIENTS];
  }
  if (selection !== 'auto') {
    return [selection];
  }

  const detected = SETUP_CLIENTS.filter((client) =>
    CLIENT_META[client].detectDirs.some((rel) => existsSync(join(rootDir, rel)))
  );
  // In a fresh project folder with no editor config yet, configure all 3 editors
  // so whichever AI tool the user opens works immediately out of the box.
  return detected.length > 0 ? detected : [...SETUP_CLIENTS];
}

function mergeMcpConfigFile(
  filePath: string,
  force = false
): 'created' | 'updated' | 'already-configured' {
  const absPath = resolve(filePath);
  if (existsSync(absPath)) {
    if (statSync(absPath).isDirectory()) {
      throw new Error(
        `Cannot write MCP config: "${absPath}" is a directory, not a file.`
      );
    }
    const raw = readFileSync(absPath, 'utf8').replace(/^\uFEFF/, '').trim();
    let parsed: Record<string, unknown> = {};
    if (raw.length > 0) {
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(
          `Existing MCP config "${absPath}" contains invalid JSON (${msg}). Fix it first and re-run setup.`
        );
      }
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        throw new Error(
          `Existing MCP config "${absPath}" must be a JSON object.`
        );
      }
      parsed = json as Record<string, unknown>;
    }

    const existingServersRaw = parsed.mcpServers;
    if (
      existingServersRaw !== undefined &&
      (existingServersRaw === null ||
        typeof existingServersRaw !== 'object' ||
        Array.isArray(existingServersRaw))
    ) {
      throw new Error(
        `Existing MCP config "${absPath}" has a non-object "mcpServers" field.`
      );
    }
    const mcpServers: Record<string, unknown> = existingServersRaw
      ? { ...(existingServersRaw as Record<string, unknown>) }
      : {};

    const currentEntry = mcpServers.sturdyui;
    if (currentEntry !== undefined && !force) {
      // Preserve any existing sturdyui entry (including custom env/command) unless --force is passed
      return 'already-configured';
    }

    const isSame =
      Boolean(currentEntry) &&
      typeof currentEntry === 'object' &&
      !Array.isArray(currentEntry) &&
      (currentEntry as Record<string, unknown>).command ===
        STURDYUI_MCP_ENTRY.command &&
      JSON.stringify((currentEntry as Record<string, unknown>).args) ===
        JSON.stringify(STURDYUI_MCP_ENTRY.args) &&
      Object.keys(currentEntry as Record<string, unknown>).length === 2;

    if (isSame) {
      return 'already-configured';
    }

    mcpServers.sturdyui = { ...STURDYUI_MCP_ENTRY };
    const nextDoc = { ...parsed, mcpServers };
    writeFileSync(absPath, `${JSON.stringify(nextDoc, null, 2)}\n`, 'utf8');
    return 'updated';
  }

  mkdirSync(dirname(absPath), { recursive: true });
  const initialDoc = {
    mcpServers: {
      sturdyui: { ...STURDYUI_MCP_ENTRY },
    },
  };
  writeFileSync(absPath, `${JSON.stringify(initialDoc, null, 2)}\n`, 'utf8');
  return 'created';
}

export async function runSturdyUiSetup(
  options: SetupOptions = {}
): Promise<SetupResult> {
  if (
    options.projectDir !== undefined &&
    options.projectDir.trim().length === 0
  ) {
    throw new Error('Invalid --dir: expected a non-empty directory path.');
  }

  const projectDir = resolve(options.projectDir?.trim() || process.cwd());
  if (existsSync(projectDir) && !statSync(projectDir).isDirectory()) {
    throw new Error(
      `Invalid --dir "${projectDir}": path exists and is not a directory.`
    );
  }
  mkdirSync(projectDir, { recursive: true });

  const selection: SetupClientSelection = options.client ?? 'auto';
  const targetClients = resolveClientsToConfigure(projectDir, selection);
  const results: SetupClientResult[] = [];

  for (const client of targetClients) {
    const meta = CLIENT_META[client];
    const mcpConfigPath = join(projectDir, meta.mcpRelPath);
    const mcpStatus = mergeMcpConfigFile(mcpConfigPath, Boolean(options.force));

    const skillRes = initSturdyUiSkill({
      projectDir,
      target: meta.skillTarget,
      force: options.force,
      skipIfExists: !options.force,
    });
    const skillPath = skillRes.targetPath ?? '';
    const skillStatus: 'written' | 'already-exists' = skillRes.written
      ? 'written'
      : 'already-exists';

    results.push({
      client,
      label: meta.label,
      mcpConfigPath,
      mcpStatus,
      skillPath,
      skillStatus,
    });
  }

  const doctor = options.skipDoctor ? undefined : await runDoctor();

  return {
    projectDir,
    selection,
    clients: results,
    ...(doctor ? { doctor } : {}),
  };
}

export function formatSetupReport(result: SetupResult): string {
  const lines: string[] = [];
  const headline =
    result.doctor && !result.doctor.ok
      ? 'Sturdy UI Setup — Almost ready (install a browser below)'
      : 'Sturdy UI Setup — Ready to build!';
  lines.push(headline);
  lines.push(`Project: ${result.projectDir}`);
  lines.push('');

  if (result.doctor) {
    lines.push('Environment:');
    const nodeCheck = result.doctor.checks.find((c) => c.id === 'node');
    const crCheck = result.doctor.checks.find(
      (c) => c.id === 'playwright-chromium'
    );
    if (nodeCheck) {
      lines.push(
        `  [${nodeCheck.status.toUpperCase()}] Node.js ${nodeCheck.detail}`
      );
    }
    if (crCheck) {
      lines.push(
        `  [${crCheck.status.toUpperCase()}] Browser ${crCheck.status === 'pass' ? 'ready' : 'not found'} (${crCheck.detail})`
      );
      if (crCheck.status === 'fail' && crCheck.fixCommand) {
        lines.push(`         Fix: ${crCheck.fixCommand}`);
      }
    }
    lines.push('');
  }

  lines.push('Configured AI Editors:');
  for (const item of result.clients) {
    lines.push(
      `  ✓ ${item.label.padEnd(13)} MCP: ${item.mcpConfigPath} (${item.mcpStatus})`
    );
    lines.push(
      `                  Skill: ${item.skillPath} (${item.skillStatus})`
    );
  }

  lines.push('');
  lines.push(
    'Next step — Reopen this folder in Claude Code, Cursor, or Antigravity and say:'
  );
  lines.push(
    '  1. From a webpage:    "Use Sturdy UI to match https://example.com and build my dashboard."'
  );
  lines.push(
    '  2. From a screenshot: "Use Sturdy UI to copy the look of ./ref.png and build my app."'
  );
  lines.push(
    '  3. From Figma:        "Use Sturdy UI to turn my Figma design into a working web app or Mini Program."'
  );
  lines.push(
    '  4. From 1 sentence:   "Use Sturdy UI to design and build a clean bill tracker app."'
  );
  lines.push('');
  lines.push(
    'Tip: You can also select a built-in MCP prompt inside your AI editor (build_from_webpage, build_from_screenshot, build_from_figma, build_from_idea).'
  );

  return lines.join('\n');
}
