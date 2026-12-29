export const MIN_NODE_MAJOR = 20;
export const MIN_NODE_MINOR = 0;
export const MIN_NODE_PATCH = 0;

export const MIN_SQLITE_NODE_MAJOR = 22;
export const MIN_SQLITE_NODE_MINOR = 13;
export const MIN_SQLITE_NODE_PATCH = 0;

export function parseNodeVersion(
  versionString: string
): { major: number; minor: number; patch: number } | null {
  const cleaned = versionString.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function isAtLeastVersion(
  versionString: string,
  minMajor: number,
  minMinor: number,
  minPatch: number
): boolean {
  const parsed = parseNodeVersion(versionString);
  if (!parsed) return false;
  if (parsed.major !== minMajor) {
    return parsed.major > minMajor;
  }
  if (parsed.minor !== minMinor) {
    return parsed.minor > minMinor;
  }
  return parsed.patch >= minPatch;
}

export function isNodeVersionSupported(versionString: string): boolean {
  return isAtLeastVersion(
    versionString,
    MIN_NODE_MAJOR,
    MIN_NODE_MINOR,
    MIN_NODE_PATCH
  );
}

export function isNodeSqliteVersionSupported(versionString: string): boolean {
  return isAtLeastVersion(
    versionString,
    MIN_SQLITE_NODE_MAJOR,
    MIN_SQLITE_NODE_MINOR,
    MIN_SQLITE_NODE_PATCH
  );
}

export function formatUnsupportedNodeError(versionString: string): string {
  const clean = versionString.trim().replace(/^v/i, '');
  const detectedLabel = clean ? `v${clean}` : 'unknown';
  return [
    `Sturdy UI requires Node.js >= ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH} (detected ${detectedLabel}).`,
    `Upgrade Node.js and retry — e.g. \`nvm install 22 && nvm use 22\` or https://nodejs.org/`,
  ].join('\n');
}
