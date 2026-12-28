#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, '..');

const WORKSPACE_PACKAGES = [
  { name: '@sturdyui/protocol', dir: 'packages/protocol' },
  { name: '@sturdyui/intent-compiler', dir: 'packages/intent-compiler' },
  { name: '@sturdyui/ingestors', dir: 'packages/ingestors' },
  { name: '@sturdyui/project-profiler', dir: 'packages/project-profiler' },
  { name: '@sturdyui/verifiers-fast', dir: 'packages/verifiers-fast' },
  { name: '@sturdyui/probes-host', dir: 'packages/probes-host' },
  { name: 'sturdyui', dir: 'packages/mcp-server' },
];

const REQUIRED_TARBALL_FILES = [
  'package/package.json',
  'package/dist/index.js',
  'package/dist/index.d.ts',
  'package/README.md',
  'package/LICENSE',
];

function runChecked(command, args, options = {}) {
  const res = spawnSync(command, args, {
    encoding: 'utf8',
    ...options,
  });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    const detail = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
    throw new Error(
      `Command failed (exit ${res.status}): ${command} ${args.join(' ')}\n${detail}`
    );
  }
  return res;
}

function listTarEntries(tgzPath) {
  const out = execFileSync('tar', ['-tzf', tgzPath], { encoding: 'utf8' });
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function readTarFileText(tgzPath, memberPath) {
  return execFileSync('tar', ['-xzOf', tgzPath, memberPath], {
    encoding: 'utf8',
  });
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

async function main() {
  const tmpDir = mkdtempSync(join(tmpdir(), 'sturdyui-pack-verify-'));
  const tarDir = join(tmpDir, 'tarballs');
  const consumerDir = join(tmpDir, 'consumer');
  mkdirSync(tarDir, { recursive: true });
  mkdirSync(consumerDir, { recursive: true });

  try {
    console.log('==> [1/4] Building workspace packages (pnpm build)...');
    runChecked('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' });

    console.log('\n==> [2/4] Packing all 7 workspace packages with pnpm pack...');
    const tarballsByName = new Map();
    const seenFiles = new Set();

    for (const pkg of WORKSPACE_PACKAGES) {
      runChecked('pnpm', ['pack', '--pack-destination', tarDir], {
        cwd: join(repoRoot, pkg.dir),
      });
      const newFiles = readdirSync(tarDir).filter(
        (f) => f.endsWith('.tgz') && !seenFiles.has(f)
      );
      if (newFiles.length !== 1) {
        throw new Error(
          `Expected 1 new tarball for ${pkg.name}, found ${newFiles.length}: ${newFiles.join(', ')}`
        );
      }
      const filename = newFiles[0];
      seenFiles.add(filename);
      const fullPath = join(tarDir, filename);
      tarballsByName.set(pkg.name, { filename, fullPath });
    }

    console.log('\n==> [3/4] Inspecting tarball contents & packed package.json...');
    for (const { name: pkgName } of WORKSPACE_PACKAGES) {
      const entry = tarballsByName.get(pkgName);
      if (!entry) {
        throw new Error(`Missing tarball entry for ${pkgName}`);
      }
      const entries = listTarEntries(entry.fullPath);
      const entrySet = new Set(entries);

      for (const reqFile of REQUIRED_TARBALL_FILES) {
        if (!entrySet.has(reqFile)) {
          throw new Error(
            `Tarball ${entry.filename} is missing required file: ${reqFile}\nActual entries:\n${entries.join('\n')}`
          );
        }
      }

      const rawPkgJson = readTarFileText(entry.fullPath, 'package/package.json');
      if (rawPkgJson.includes('workspace:')) {
        throw new Error(
          `Tarball ${entry.filename} still contains forbidden "workspace:" protocol in packed package.json!`
        );
      }

      const pkgJson = JSON.parse(rawPkgJson);
      if (pkgJson.name !== pkgName) {
        throw new Error(
          `Tarball ${entry.filename} expected package name "${pkgName}", got "${pkgJson.name}"`
        );
      }
      if (pkgJson.publishConfig?.access !== 'public') {
        throw new Error(
          `Tarball ${entry.filename} missing publishConfig.access === "public"`
        );
      }
      if (!pkgJson.bugs?.url) {
        throw new Error(`Tarball ${entry.filename} missing bugs.url`);
      }
      if (
        pkgJson.exports?.['.']?.import !== './dist/index.js' ||
        pkgJson.exports?.['.']?.types !== './dist/index.d.ts'
      ) {
        throw new Error(
          `Tarball ${entry.filename} missing expected exports["."] mapping`
        );
      }

      const internalDeps = Object.entries(pkgJson.dependencies ?? {}).filter(
        ([dep]) => dep.startsWith('@sturdyui/')
      );
      for (const [depName, depVer] of internalDeps) {
        if (depVer !== pkgJson.version) {
          throw new Error(
            `Tarball ${entry.filename} has unexpected version "${depVer}" for internal dependency ${depName} (expected "${pkgJson.version}")`
          );
        }
      }

      if (pkgName === 'sturdyui') {
        if (!entrySet.has('package/skills/sturdyui/SKILL.md')) {
          throw new Error(
            `Tarball ${entry.filename} is missing bundled skill file: package/skills/sturdyui/SKILL.md`
          );
        }
        if (pkgJson.bin?.sturdyui !== './dist/index.js') {
          throw new Error(
            `Tarball ${entry.filename} missing bin.sturdyui === "./dist/index.js"`
          );
        }
        const indexJs = readTarFileText(entry.fullPath, 'package/dist/index.js');
        if (!indexJs.startsWith('#!/usr/bin/env node\n')) {
          throw new Error(
            `Tarball ${entry.filename} package/dist/index.js does not start with "#!/usr/bin/env node"`
          );
        }
      }

      const sizeBytes = statSync(entry.fullPath).size;
      console.log(
        `  [OK] ${pkgName.padEnd(28)} ${entry.filename.padEnd(38)} ${formatKb(sizeBytes).padStart(9)} (${entries.length} files, ${internalDeps.length} @sturdyui/* deps -> ${pkgJson.version})`
      );
    }

    console.log('\n==> [4/4] Installing all 7 local tarballs into isolated consumer & running smoke tests...');
    const consumerDeps = {};
    const consumerOverrides = {};
    for (const { name: pkgName } of WORKSPACE_PACKAGES) {
      const entry = tarballsByName.get(pkgName);
      const fileRef = `file:${entry.fullPath}`;
      consumerDeps[pkgName] = fileRef;
      if (pkgName.startsWith('@sturdyui/')) {
        consumerOverrides[pkgName] = `$${pkgName}`;
      }
    }

    const consumerPkgJson = {
      name: 'sturdyui-tarball-smoke-consumer',
      version: '1.0.0',
      private: true,
      type: 'module',
      dependencies: consumerDeps,
      overrides: consumerOverrides,
    };
    writeFileSync(
      join(consumerDir, 'package.json'),
      `${JSON.stringify(consumerPkgJson, null, 2)}\n`,
      'utf8'
    );

    runChecked('npm', ['install', '--no-audit', '--no-fund'], {
      cwd: consumerDir,
      stdio: 'inherit',
    });

    const binPath = join(consumerDir, 'node_modules', '.bin', 'sturdyui');

    // Smoke test 1: sturdyui --help
    const helpRes = runChecked(process.execPath, [binPath, '--help'], {
      cwd: consumerDir,
    });
    if (
      !helpRes.stdout.includes('Sturdy UI (sturdyui) CLI') ||
      !helpRes.stdout.includes('export-contracts')
    ) {
      throw new Error(
        `Unexpected sturdyui --help output:\n${helpRes.stdout}`
      );
    }
    console.log('  [OK] sturdyui --help exited 0');

    // Smoke test 2: sturdyui doctor --json
    const doctorRes = runChecked(process.execPath, [binPath, 'doctor', '--json'], {
      cwd: consumerDir,
    });
    const doctorReport = JSON.parse(doctorRes.stdout.trim());
    if (doctorReport.ok !== true) {
      throw new Error(
        `sturdyui doctor --json returned ok=${doctorReport.ok}:\n${doctorRes.stdout}`
      );
    }
    console.log(
      `  [OK] sturdyui doctor --json exited 0 (ok: true, Node v${doctorReport.nodeVersion}, ${doctorReport.checks.length} checks)`
    );

    // Smoke test 3: ESM import of sturdyui programmatic API
    const smokeScriptPath = join(consumerDir, 'smoke-import.mjs');
    writeFileSync(
      smokeScriptPath,
      [
        "import { getSturdyUiCapabilitiesSummary } from 'sturdyui';",
        'const summary = getSturdyUiCapabilitiesSummary();',
        "if (summary.name !== 'sturdyui') throw new Error(`Unexpected name: ${summary.name}`);",
        'if (summary.mcpTools.length !== 10) throw new Error(`Expected 10 MCP tools, got ${summary.mcpTools.length}`);',
        'if (summary.cliCommands.length !== 14) throw new Error(`Expected 14 CLI commands, got ${summary.cliCommands.length}`);',
        'if (summary.schemas.length === 0) throw new Error("Expected exported protocol schemas");',
        'console.log(JSON.stringify(summary));',
      ].join('\n'),
      'utf8'
    );
    const importRes = runChecked(process.execPath, [smokeScriptPath], {
      cwd: consumerDir,
    });
    const capabilities = JSON.parse(importRes.stdout.trim());
    console.log(
      `  [OK] ESM import 'sturdyui' resolved (${capabilities.mcpTools.length} MCP tools, ${capabilities.cliCommands.length} CLI commands, ${capabilities.schemas.length} protocol schemas)`
    );

    // Smoke test 4: sturdyui init-skill from packed npm tarball (zero-clone skill export)
    const skillPrintRes = runChecked(
      process.execPath,
      [binPath, 'init-skill', '--print'],
      { cwd: consumerDir }
    );
    if (
      !skillPrintRes.stdout.includes('name: sturdyui') ||
      !skillPrintRes.stdout.includes('STURDYUI_CHROMIUM_PATH')
    ) {
      throw new Error(
        `Unexpected sturdyui init-skill --print output from tarball install`
      );
    }
    const skillInitRes = runChecked(
      process.execPath,
      [binPath, 'init-skill', '--dir', consumerDir],
      { cwd: consumerDir }
    );
    const skillInitJson = JSON.parse(skillInitRes.stdout.trim());
    if (skillInitJson.written !== true || !skillInitJson.targetPath) {
      throw new Error(
        `Unexpected sturdyui init-skill --dir output:\n${skillInitRes.stdout}`
      );
    }
    console.log('  [OK] sturdyui init-skill extracted bundled SKILL.md from tarball');

    console.log('\nALL 7 TARBALL VERIFICATIONS & ISOLATED CONSUMER SMOKE TESTS PASSED!');
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\n[FAIL] Tarball verification failed:');
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
