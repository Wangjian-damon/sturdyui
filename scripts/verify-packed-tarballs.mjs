#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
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
        if (!entrySet.has('package/dist/studio-app.html')) {
          throw new Error(
            `Tarball ${entry.filename} is missing bundled Studio MCP App HTML: package/dist/studio-app.html`
          );
        }
        if (pkgJson.bin?.sturdyui !== './dist/bin.js') {
          throw new Error(
            `Tarball ${entry.filename} missing bin.sturdyui === "./dist/bin.js"`
          );
        }
        if (!entrySet.has('package/dist/bin.js')) {
          throw new Error(
            `Tarball ${entry.filename} is missing required CLI entry: package/dist/bin.js`
          );
        }
        const binJs = readTarFileText(entry.fullPath, 'package/dist/bin.js');
        if (!binJs.startsWith('#!/usr/bin/env node\n')) {
          throw new Error(
            `Tarball ${entry.filename} package/dist/bin.js does not start with "#!/usr/bin/env node"`
          );
        }
        if (/^\s*import\b(?!\s*\()/m.test(binJs)) {
          throw new Error(
            `Tarball ${entry.filename} package/dist/bin.js must not have static ESM imports before the Node version guard`
          );
        }
      }

      const indexJs = readTarFileText(entry.fullPath, 'package/dist/index.js');
      if (/^\s*import\b[^;\n]*['"]node:sqlite['"]/m.test(indexJs)) {
        throw new Error(
          `Tarball ${entry.filename} package/dist/index.js must not statically import node:sqlite (must lazy-load for Node 20 LTS compatibility)`
        );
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
      !helpRes.stdout.includes('export-contracts') ||
      !helpRes.stdout.includes('parity')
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
        "import { getSturdyUiCapabilitiesSummary, loadStudioAppHtml } from 'sturdyui';",
        'const summary = getSturdyUiCapabilitiesSummary();',
        "if (summary.name !== 'sturdyui') throw new Error(`Unexpected name: ${summary.name}`);",
        'if (summary.mcpTools.length !== 12) throw new Error(`Expected 12 MCP tools, got ${summary.mcpTools.length}`);',
        'if (summary.cliCommands.length !== 16) throw new Error(`Expected 16 CLI commands, got ${summary.cliCommands.length}`);',
        'if (summary.mcpPrompts.length !== 4) throw new Error(`Expected 4 MCP prompts, got ${summary.mcpPrompts.length}`);',
        'if (summary.schemas.length === 0) throw new Error("Expected exported protocol schemas");',
        'const studioHtml = loadStudioAppHtml();',
        'if (!studioHtml.includes("Sturdy UI Studio")) throw new Error("Studio MCP App HTML failed to load from tarball");',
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

    // Smoke test 5: sturdyui setup configures MCP + Skill in one command from packed tarball
    const setupTargetDir = join(tmpDir, 'setup-demo-proj');
    mkdirSync(setupTargetDir, { recursive: true });
    const setupRes = runChecked(
      process.execPath,
      [binPath, 'setup', '--dir', setupTargetDir, '--client', 'cursor', '--json'],
      { cwd: consumerDir }
    );
    const setupJson = JSON.parse(setupRes.stdout.trim());
    if (
      !Array.isArray(setupJson.clients) ||
      setupJson.clients.length !== 1 ||
      setupJson.clients[0].client !== 'cursor' ||
      setupJson.clients[0].mcpStatus !== 'created' ||
      setupJson.clients[0].skillStatus !== 'written' ||
      !existsSync(join(setupTargetDir, '.cursor', 'mcp.json')) ||
      !existsSync(join(setupTargetDir, '.cursor', 'skills', 'sturdyui', 'SKILL.md'))
    ) {
      throw new Error(
        `Unexpected sturdyui setup output from tarball install:\n${setupRes.stdout}`
      );
    }
    console.log('  [OK] sturdyui setup configured Cursor MCP + bundled SKILL.md from tarball');

    // Smoke test 6: Node 20 LTS simulation — importing all installed packages must succeed without node:sqlite
    const node20SimPath = join(consumerDir, 'smoke-node20-no-sqlite.mjs');
    writeFileSync(
      node20SimPath,
      [
        "import Module from 'node:module';",
        'const origLoad = Module._load;',
        'Module._load = function patchedLoad(request, parent, isMain) {',
        "  if (request === 'node:sqlite' || request === 'sqlite') {",
        "    const err = new Error('No such built-in module: ' + request);",
        "    err.code = 'ERR_UNKNOWN_BUILTIN_MODULE';",
        '    throw err;',
        '  }',
        '  return origLoad.call(this, request, parent, isMain);',
        '};',
        "const pkgs = ['sturdyui', '@sturdyui/protocol', '@sturdyui/ingestors', '@sturdyui/intent-compiler', '@sturdyui/project-profiler', '@sturdyui/verifiers-fast', '@sturdyui/probes-host'];",
        'const mods = await Promise.all(pkgs.map((p) => import(p)));',
        "const doctor = await mods[0].runCli(['doctor', '--json']);",
        'const parsed = JSON.parse(doctor.stdout);',
        "if (doctor.exitCode !== 0 || parsed.ok !== true) throw new Error('doctor failed under Node 20 simulation');",
        "const sqliteCheck = parsed.checks.find((c) => c.id === 'node-sqlite');",
        "if (sqliteCheck?.status !== 'warn') throw new Error(`Expected node-sqlite warn, got ${sqliteCheck?.status}`);",
        'const lucideInfo = mods[2].getBuiltinLucidePackInfo();',
        'if (!lucideInfo || lucideInfo.count < 250) throw new Error(`Expected >=250 built-in Lucide icons under Node 20, got ${lucideInfo?.count}`);',
        'console.log(JSON.stringify({ ok: true, imported: pkgs.length, sqliteStatus: sqliteCheck.status, lucideIcons: lucideInfo.count }));',
      ].join('\n'),
      'utf8'
    );
    const node20Res = runChecked(process.execPath, [node20SimPath], {
      cwd: consumerDir,
    });
    const node20Json = JSON.parse(node20Res.stdout.trim());
    console.log(
      `  [OK] Node 20 simulation imported all ${node20Json.imported} packed packages without node:sqlite (doctor node-sqlite=${node20Json.sqliteStatus})`
    );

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
