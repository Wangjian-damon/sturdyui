import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  HostRenderSnapshotSchema,
  type ChaosScenario,
  type HostRenderedNode,
  type HostRenderSnapshot,
} from '@sturdyui/protocol';
import type { CustomWeappHeadlessDriver, TargetRenderProbe } from './types';

export interface WeappAutomatorConfig {
  wsEndpoint?: string;
  projectPath?: string;
  cliPath?: string;
  outputDir: string;
}

export interface WeappHostProbeOptions {
  /** Optional custom WeChat Mini Program headless runtime adapter (preferred when injected) */
  customDriver?: CustomWeappHeadlessDriver;
  /** Standard miniprogram-automator configuration */
  automator?: WeappAutomatorConfig;
}

interface AutomatorElementLike {
  attribute(name: string): Promise<string | null>;
  size(): Promise<{ width: number; height: number }>;
  offset(): Promise<{ left: number; top: number }>;
}

interface AutomatorPageLike {
  $$(selector: string): Promise<AutomatorElementLike[]>;
  setData?(data: Record<string, unknown>): Promise<void>;
}

interface AutomatorMiniProgramLike {
  reLaunch(url: string): Promise<AutomatorPageLike>;
  screenshot(options: { path: string }): Promise<string>;
  systemInfo(): Promise<{
    windowWidth?: number;
    windowHeight?: number;
    pixelRatio?: number;
    safeArea?: { top: number; bottom: number; left: number; right: number };
    screenHeight?: number;
    screenWidth?: number;
  }>;
  close(): Promise<void>;
}

interface AutomatorModuleLike {
  connect(opts: { wsEndpoint: string }): Promise<AutomatorMiniProgramLike>;
  launch(opts: { projectPath: string; cliPath?: string }): Promise<AutomatorMiniProgramLike>;
}

export class WeappHostProbe implements TargetRenderProbe {
  readonly platform = 'weapp-native' as const;
  private readonly customDriver?: CustomWeappHeadlessDriver;
  private readonly automatorConfig?: WeappAutomatorConfig;

  constructor(options: WeappHostProbeOptions) {
    this.customDriver = options.customDriver;
    this.automatorConfig = options.automator;
  }

  async mountAndCapture(
    pageRoute: string,
    scenario: Extract<ChaosScenario, 'BASELINE' | 'LONG_3X_STRESS'>
  ): Promise<HostRenderSnapshot> {
    if (this.customDriver) {
      const snap = await this.customDriver.capturePageSnapshot(pageRoute, scenario);
      return HostRenderSnapshotSchema.parse({
        ...snap,
        platform: 'weapp-native',
        scenario,
      });
    }

    if (!this.automatorConfig) {
      throw new Error(
        'WeappHostProbe requires either `customDriver` (CustomWeappHeadlessDriver) or `automator` config.'
      );
    }

    const outDir = resolve(this.automatorConfig.outputDir);
    mkdirSync(outDir, { recursive: true });
    const screenshotPath = resolve(
      outDir,
      `weapp-${scenario.toLowerCase()}.png`
    );

    const mod = (await import('miniprogram-automator')) as unknown as {
      default?: AutomatorModuleLike;
    } & AutomatorModuleLike;
    const automator: AutomatorModuleLike = mod.default ?? mod;

    let miniProgram: AutomatorMiniProgramLike | undefined;
    try {
      if (this.automatorConfig.wsEndpoint) {
        miniProgram = await automator.connect({
          wsEndpoint: this.automatorConfig.wsEndpoint,
        });
      } else if (this.automatorConfig.projectPath) {
        miniProgram = await automator.launch({
          projectPath: resolve(this.automatorConfig.projectPath),
          ...(this.automatorConfig.cliPath
            ? { cliPath: this.automatorConfig.cliPath }
            : {}),
        });
      } else {
        throw new Error(
          'Weapp automator config must specify either `wsEndpoint` or `projectPath`.'
        );
      }

      const page = await miniProgram.reLaunch(pageRoute);
      if (scenario === 'LONG_3X_STRESS' && page.setData) {
        await page.setData({ __sturdyChaosScenario: 'LONG_3X_STRESS' });
      }

      await miniProgram.screenshot({ path: screenshotPath });
      const sysInfo = await miniProgram.systemInfo();
      const width = sysInfo.windowWidth ?? 375;
      const height = sysInfo.windowHeight ?? 812;
      const dpr = sysInfo.pixelRatio ?? 2;

      const elements = await page.$$('[data-sturdy-id], [data-sturdy-loc]');
      const nodes: HostRenderedNode[] = [];
      for (const el of elements) {
        const [size, offset, sturdyId, sourceLoc] = await Promise.all([
          el.size(),
          el.offset(),
          el.attribute('data-sturdy-id'),
          el.attribute('data-sturdy-loc'),
        ]);
        nodes.push({
          intentNodeId: sturdyId ?? undefined,
          sourceLoc: sourceLoc ?? undefined,
          framePt: {
            x: offset.left,
            y: offset.top,
            width: Math.max(0, size.width),
            height: Math.max(0, size.height),
          },
          isClipped: offset.left + size.width > width + 1,
        });
      }

      const topInset = sysInfo.safeArea?.top ?? 0;
      const bottomInset =
        sysInfo.screenHeight && sysInfo.safeArea
          ? Math.max(0, sysInfo.screenHeight - sysInfo.safeArea.bottom)
          : 0;

      return HostRenderSnapshotSchema.parse({
        platform: 'weapp-native',
        scenario,
        viewportPt: { width, height, dpr },
        safeAreaInsetsPt: [topInset, 0, bottomInset, 0],
        screenshotPath,
        nodes,
        platformDiagnostics: ['driver=miniprogram-automator'],
      });
    } finally {
      if (miniProgram) {
        await miniProgram.close();
      }
    }
  }
}
