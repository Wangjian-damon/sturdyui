import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_TARGET_HOSTS = [
  'agents',
  'antigravity',
  'cursor',
  'claude',
] as const;

export type SkillTargetHost = (typeof SKILL_TARGET_HOSTS)[number];

export interface InitSkillOptions {
  /** Project root directory where the skill folder will be created (defaults to process.cwd()) */
  projectDir?: string;
  /** Target host convention (default: 'agents' -> .agents/skills/sturdyui/SKILL.md) */
  target?: SkillTargetHost;
  /** Explicit output file path (overrides projectDir and target) */
  outPath?: string;
  /** Overwrite an existing SKILL.md file (default: false) */
  force?: boolean;
  /** Keep an existing SKILL.md untouched without throwing when force is false */
  skipIfExists?: boolean;
  /** Return the bundled SKILL.md content without writing to disk */
  printOnly?: boolean;
}

export interface InitSkillResult {
  sourcePath: string;
  targetPath?: string;
  written: boolean;
  content: string;
}

export function isSkillTargetHost(value: string): value is SkillTargetHost {
  return (SKILL_TARGET_HOSTS as readonly string[]).includes(value);
}

export function resolveBundledSkillPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    // Packaged npm install or built packages/mcp-server/skills/sturdyui/SKILL.md
    resolve(currentDir, '..', 'skills', 'sturdyui', 'SKILL.md'),
    // Monorepo source-of-truth fallback during unbuilt dev/test runs
    resolve(currentDir, '..', '..', '..', 'skills', 'sturdyui', 'SKILL.md'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Bundled Sturdy UI SKILL.md not found. Checked: ${candidates.join(', ')}`
  );
}

function resolveTargetSkillPath(
  projectDir: string,
  target: SkillTargetHost
): string {
  const root = resolve(projectDir);
  switch (target) {
    case 'agents':
    case 'antigravity':
      return join(root, '.agents', 'skills', 'sturdyui', 'SKILL.md');
    case 'cursor':
      return join(root, '.cursor', 'skills', 'sturdyui', 'SKILL.md');
    case 'claude':
      return join(root, '.claude', 'skills', 'sturdyui', 'SKILL.md');
  }
}

export function initSturdyUiSkill(
  options: InitSkillOptions = {}
): InitSkillResult {
  const sourcePath = resolveBundledSkillPath();
  const content = readFileSync(sourcePath, 'utf8');

  if (options.printOnly) {
    return {
      sourcePath,
      written: false,
      content,
    };
  }

  if (options.outPath !== undefined && options.outPath.trim().length === 0) {
    throw new Error('Invalid --out path: expected a non-empty file path.');
  }
  if (
    options.projectDir !== undefined &&
    options.projectDir.trim().length === 0
  ) {
    throw new Error('Invalid --dir path: expected a non-empty directory path.');
  }

  const targetHost: SkillTargetHost = options.target ?? 'agents';
  const targetPath =
    options.outPath !== undefined
      ? resolve(options.outPath.trim())
      : resolveTargetSkillPath(
          options.projectDir?.trim() ?? process.cwd(),
          targetHost
        );

  if (existsSync(targetPath)) {
    if (statSync(targetPath).isDirectory()) {
      throw new Error(
        `Target path "${targetPath}" is a directory, not a file. Use --dir to specify a project directory or pass a file path to --out.`
      );
    }
    if (!options.force) {
      if (options.skipIfExists) {
        return {
          sourcePath,
          targetPath,
          written: false,
          content,
        };
      }
      throw new Error(
        `Skill file already exists at ${targetPath}. Pass --force to overwrite.`
      );
    }
  }

  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, content, 'utf8');

  return {
    sourcePath,
    targetPath,
    written: true,
    content,
  };
}
