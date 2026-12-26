import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';

function findCachedChromiumExecutable(): string | undefined {
  const cacheDirs = [
    ...new Set(
      [
        process.env.PLAYWRIGHT_BROWSERS_PATH,
        join(homedir(), 'Library', 'Caches', 'ms-playwright'),
        join(homedir(), '.cache', 'ms-playwright'),
        process.env.LOCALAPPDATA
          ? join(process.env.LOCALAPPDATA, 'ms-playwright')
          : undefined,
        join(homedir(), 'AppData', 'Local', 'ms-playwright'),
      ].filter(
        (d): d is string => typeof d === 'string' && d.length > 0 && existsSync(d)
      )
    ),
  ];

  for (const cacheDir of cacheDirs) {
    const entries = readdirSync(cacheDir)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort()
      .reverse();

    for (const entry of entries) {
      const candidates = [
        join(
          cacheDir,
          entry,
          'chrome-mac-arm64',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        ),
        join(
          cacheDir,
          entry,
          'chrome-mac-x64',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        ),
        join(
          cacheDir,
          entry,
          'chrome-mac',
          'Chromium.app',
          'Contents',
          'MacOS',
          'Chromium'
        ),
        join(cacheDir, entry, 'chrome-linux', 'chrome'),
        join(cacheDir, entry, 'chrome-win', 'chrome.exe'),
        join(cacheDir, entry, 'chrome-win64', 'chrome.exe'),
      ];
      for (const candidate of candidates) {
        if (existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

function isMissingBrowserBinaryError(message: string): boolean {
  return /executable doesn't exist|no such file or directory|cannot find|ENOENT|failed to launch.*browser|browser.*not found|please run the following command to download new browsers/i.test(
    message
  );
}

async function launchChromiumOrExplain(executablePath?: string): Promise<Browser> {
  try {
    return await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isMissingBrowserBinaryError(message)) {
      throw new Error(
        `Playwright Chromium binary is missing or could not be launched. Run \`npx playwright install chromium\` and retry.\nOriginal error: ${message}`,
        { cause: error }
      );
    }
    throw error;
  }
}

export async function launchHeadlessChromium(): Promise<Browser> {
  const defaultPath = chromium.executablePath();
  if (defaultPath && existsSync(defaultPath)) {
    return launchChromiumOrExplain();
  }
  const fallbackExecutable = findCachedChromiumExecutable();
  if (fallbackExecutable) {
    return launchChromiumOrExplain(fallbackExecutable);
  }
  return launchChromiumOrExplain();
}
