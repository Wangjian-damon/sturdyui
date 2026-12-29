#!/usr/bin/env node
import {
  formatUnsupportedNodeError,
  isNodeVersionSupported,
} from './node-version';

async function main(): Promise<void> {
  if (!isNodeVersionSupported(process.versions.node)) {
    process.stderr.write(`${formatUnsupportedNodeError(process.versions.node)}\n`);
    process.exit(1);
  }

  // Dynamic import ensures Node < 20.0.0 fails with our friendly message above
  // before ESM evaluates downstream modules.
  const indexModulePath = './index.js';
  const mod = (await import(indexModulePath)) as {
    runCli: (argv: string[]) => Promise<{
      exitCode: number;
      stdout: string;
      stderr: string;
    }>;
  };
  const res = await mod.runCli(process.argv.slice(2));
  if (res.stdout) process.stdout.write(`${res.stdout}\n`);
  if (res.stderr) process.stderr.write(`${res.stderr}\n`);
  if (res.exitCode !== 0) process.exit(res.exitCode);
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`Sturdy UI CLI error: ${msg}\n`);
  process.exit(1);
});
