import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import {
  HostRenderSnapshotSchema,
  type ChaosScenario,
  type HostRenderedNode,
  type HostRenderSnapshot,
} from '@sturdyui/protocol';
import type { TargetRenderProbe } from './types';

const execFileAsync = promisify(execFile);

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface EnvironmentPrecheckResult {
  available: boolean;
  hostOs: string;
  xcrunAvailable: boolean;
  bootedSimulatorUdid?: string;
  bootedSimulatorName?: string;
  idbAvailable: boolean;
  diagnostics: string[];
}

export interface IosSimulatorProbeOptions {
  outputDir: string;
  bundleId?: string;
  /** Optional host OS override for deterministic cross-platform unit testing */
  hostPlatform?: NodeJS.Platform;
  /** Optional command executor override for deterministic unit testing */
  execCommand?: (
    cmd: string,
    args: string[]
  ) => Promise<{ stdout: string; stderr: string }>;
}

interface IdbNodeRaw {
  AXUniqueId?: string;
  AXLabel?: string;
  title?: string;
  type?: string;
  frame?: { x?: number; y?: number; width?: number; height?: number };
  children?: IdbNodeRaw[];
}

/**
 * Parses `idb ui describe-all --json` accessibility output into Sturdy UI HostRenderedNode[].
 */
export function parseIdbAccessibilityTree(
  rawJson: string,
  viewportWidth = 393
): HostRenderedNode[] {
  const parsed = JSON.parse(rawJson) as IdbNodeRaw | IdbNodeRaw[];
  const roots = Array.isArray(parsed) ? parsed : [parsed];
  const nodes: HostRenderedNode[] = [];

  const visit = (item: IdbNodeRaw) => {
    const f = item.frame;
    if (f && typeof f.width === 'number' && typeof f.height === 'number' && f.width > 0 && f.height > 0) {
      const x = f.x ?? 0;
      const y = f.y ?? 0;
      nodes.push({
        ...(item.AXUniqueId ? { intentNodeId: item.AXUniqueId } : {}),
        framePt: {
          x,
          y,
          width: Math.max(0, f.width),
          height: Math.max(0, f.height),
        },
        isClipped: x + f.width > viewportWidth + 1,
      });
    }
    if (Array.isArray(item.children)) {
      for (const child of item.children) {
        visit(child);
      }
    }
  };

  for (const r of roots) {
    visit(r);
  }
  return nodes;
}

export class IosSimulatorProbe implements TargetRenderProbe {
  readonly platform = 'ios-simulator' as const;
  private readonly outputDir: string;
  private readonly bundleId?: string;
  private readonly hostPlatform: NodeJS.Platform;
  private readonly execCommand: (
    cmd: string,
    args: string[]
  ) => Promise<{ stdout: string; stderr: string }>;

  constructor(options: IosSimulatorProbeOptions) {
    this.outputDir = resolve(options.outputDir);
    this.bundleId = options.bundleId;
    this.hostPlatform = options.hostPlatform ?? process.platform;
    this.execCommand =
      options.execCommand ??
      (async (cmd, args) => {
        const res = await execFileAsync(cmd, args, { timeout: 15000 });
        return { stdout: String(res.stdout), stderr: String(res.stderr) };
      });
  }

  async precheck(): Promise<EnvironmentPrecheckResult> {
    const diagnostics: string[] = [];
    const hostOs = this.hostPlatform;

    if (hostOs !== 'darwin') {
      diagnostics.push(
        `iOS Simulator requires macOS (darwin); current host platform is '${hostOs}'.`
      );
      return {
        available: false,
        hostOs,
        xcrunAvailable: false,
        idbAvailable: false,
        diagnostics,
      };
    }

    let xcrunAvailable = false;
    let bootedSimulatorUdid: string | undefined;
    let bootedSimulatorName: string | undefined;

    try {
      const { stdout } = await this.execCommand('xcrun', [
        'simctl',
        'list',
        'devices',
        'booted',
        '-j',
      ]);
      xcrunAvailable = true;
      const parsed = JSON.parse(stdout) as {
        devices?: Record<string, Array<{ udid: string; name: string; state: string }>>;
      };
      for (const list of Object.values(parsed.devices ?? {})) {
        const booted = list.find((d) => d.state === 'Booted');
        if (booted) {
          bootedSimulatorUdid = booted.udid;
          bootedSimulatorName = booted.name;
          break;
        }
      }
      if (!bootedSimulatorUdid) {
        diagnostics.push(
          'No Booted iOS Simulator detected via `xcrun simctl list devices booted -j`. Boot a simulator in Xcode Simulator.app first.'
        );
      }
    } catch (error) {
      diagnostics.push(
        `xcrun simctl unavailable: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    let idbAvailable = false;
    try {
      await this.execCommand('idb', ['--help']);
      idbAvailable = true;
    } catch {
      diagnostics.push(
        'Facebook `idb` CLI not found on PATH; accessibility tree capture unavailable (install via `brew tap facebook/fb && brew install idb-companion && pip install fb-idb`).'
      );
    }

    const available = Boolean(xcrunAvailable && bootedSimulatorUdid);
    if (available) {
      diagnostics.unshift(
        `Booted Simulator ready: ${bootedSimulatorName} (${bootedSimulatorUdid}), idb=${idbAvailable}`
      );
    }

    return {
      available,
      hostOs,
      xcrunAvailable,
      ...(bootedSimulatorUdid ? { bootedSimulatorUdid } : {}),
      ...(bootedSimulatorName ? { bootedSimulatorName } : {}),
      idbAvailable,
      diagnostics,
    };
  }

  async mountAndCapture(
    routeOrDeepLink: string,
    scenario: Extract<ChaosScenario, 'BASELINE' | 'LONG_3X_STRESS'>
  ): Promise<HostRenderSnapshot> {
    mkdirSync(this.outputDir, { recursive: true });
    const check = await this.precheck();
    const screenshotPath = resolve(
      this.outputDir,
      `ios-sim-${scenario.toLowerCase()}.png`
    );

    if (!check.available || !check.bootedSimulatorUdid) {
      // Return structured non-crashing diagnostic snapshot instead of throwing
      const placeholderSvgPath = resolve(
        this.outputDir,
        `ios-sim-${scenario.toLowerCase()}-precheck.svg`
      );
      const safeDiag = escapeXml(check.diagnostics[0] ?? 'No booted simulator');
      writeFileSync(
        placeholderSvgPath,
        `<svg xmlns="http://www.w3.org/2000/svg" width="393" height="200"><rect width="393" height="200" fill="#1F2329"/><text x="16" y="40" fill="#FFFFFF" font-size="14">iOS Simulator Precheck Unavailable</text><text x="16" y="72" fill="#86909C" font-size="11">${safeDiag}</text></svg>`,
        'utf8'
      );
      return HostRenderSnapshotSchema.parse({
        platform: 'ios-simulator',
        scenario,
        viewportPt: { width: 393, height: 852, dpr: 3 },
        safeAreaInsetsPt: [59, 0, 34, 0],
        screenshotPath: placeholderSvgPath,
        nodes: [],
        platformDiagnostics: ['precheck_failed', ...check.diagnostics],
      });
    }

    const udid = check.bootedSimulatorUdid;
    if (routeOrDeepLink.includes('://')) {
      await this.execCommand('xcrun', ['simctl', 'openurl', udid, routeOrDeepLink]);
    } else if (this.bundleId) {
      await this.execCommand('xcrun', [
        'simctl',
        'launch',
        udid,
        this.bundleId,
        `--sturdy-scenario=${scenario}`,
      ]);
    }

    await this.execCommand('xcrun', ['simctl', 'io', udid, 'screenshot', screenshotPath]);

    let nodes: HostRenderedNode[] = [];
    const diagnostics = [...check.diagnostics];

    if (check.idbAvailable) {
      try {
        const { stdout } = await this.execCommand('idb', [
          'ui',
          'describe-all',
          '--udid',
          udid,
          '--json',
        ]);
        nodes = parseIdbAccessibilityTree(stdout, 393);
      } catch (error) {
        diagnostics.push(
          `idb ui describe-all failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }

    return HostRenderSnapshotSchema.parse({
      platform: 'ios-simulator',
      scenario,
      viewportPt: { width: 393, height: 852, dpr: 3 },
      safeAreaInsetsPt: [59, 0, 34, 0],
      screenshotPath,
      nodes,
      platformDiagnostics: diagnostics,
    });
  }
}
