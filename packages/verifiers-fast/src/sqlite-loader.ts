import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
let cachedDatabaseSync:
  | (typeof import('node:sqlite'))['DatabaseSync']
  | undefined;

/**
 * Lazily loads Node.js 22.13+ built-in `node:sqlite` (`DatabaseSync`) on demand so
 * importing `@sturdyui/verifiers-fast` never crashes on Node 20 LTS when SQLite
 * persistence (baseline diffing or ratchet history logging) is not used.
 */
export function loadDatabaseSync(
  featureLabel: string
): (typeof import('node:sqlite'))['DatabaseSync'] {
  if (cachedDatabaseSync) return cachedDatabaseSync;
  try {
    const mod = nodeRequire('node:sqlite') as typeof import('node:sqlite');
    if (typeof mod.DatabaseSync !== 'function') {
      throw new Error('node:sqlite loaded without DatabaseSync export');
    }
    cachedDatabaseSync = mod.DatabaseSync;
    return cachedDatabaseSync;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Built-in node:sqlite requires Node.js >= 22.13.0 (detected v${process.versions.node}). Core Sturdy UI workflows (setup, export-contracts, check, MCP) work on Node 20+, while optional ${featureLabel} requires Node >= 22.13.0. (${detail})`
    );
  }
}
