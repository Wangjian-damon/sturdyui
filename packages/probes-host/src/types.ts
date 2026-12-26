import type {
  ChaosScenario,
  HostPlatform,
  HostRenderSnapshot,
  InvariantViolation,
  ProductionGateSummary,
} from '@sturdyui/protocol';

export interface TargetRenderProbe {
  readonly platform: HostPlatform;
  mountAndCapture(
    routeOrUrl: string,
    scenario: Extract<ChaosScenario, 'BASELINE' | 'LONG_3X_STRESS'>
  ): Promise<HostRenderSnapshot>;
}

/**
 * Pluggable adapter interface allowing external custom WeChat Mini Program headless runtimes
 * to hook directly into the WeApp host verification pipeline alongside miniprogram-automator.
 */
export interface CustomWeappHeadlessDriver {
  capturePageSnapshot(
    pageRoute: string,
    scenario: Extract<ChaosScenario, 'BASELINE' | 'LONG_3X_STRESS'>
  ): Promise<HostRenderSnapshot>;
}

export interface SignoffBoardInput {
  title: string;
  rawReferenceImagePath: string;
  snapshots: HostRenderSnapshot[];
  violations?: InvariantViolation[];
  productionGate?: ProductionGateSummary;
  outputHtmlPath: string;
}
