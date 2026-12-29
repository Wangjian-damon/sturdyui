import type { Page } from 'playwright';
import { ChaosScenarioSchema, type ChaosScenario } from '@sturdyui/protocol';

export const ALL_CHAOS_SCENARIOS: readonly ChaosScenario[] = [
  'BASELINE',
  'EMPTY_STATE',
  'SHORT_2CHAR',
  'LONG_3X_STRESS',
  'NARROW_320PT',
];

const LONG_UNBROKEN_SUFFIX =
  '_LONG_UNBROKEN_STRESS_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_超长混排测试';

export function mutateTextForScenario(
  original: string,
  scenario: ChaosScenario
): string {
  ChaosScenarioSchema.parse(scenario);
  const trimmed = original.trim();
  if (!trimmed) return original;

  switch (scenario) {
    case 'BASELINE':
    case 'NARROW_320PT':
      return original;
    case 'EMPTY_STATE':
      return '';
    case 'SHORT_2CHAR':
      // Keep short currency symbols legible while compressing normal copy to 2 chars
      if (/^[¥$€£￥]/.test(trimmed)) {
        return `${trimmed[0]}0`;
      }
      return trimmed.slice(0, 2);
    case 'LONG_3X_STRESS':
      // Stress currency/numeric metrics with realistic upper-bound figures rather than prose URLs
      if (/^[¥$€£￥]\s*[\d,.]+$/.test(trimmed)) {
        return `${trimmed[0]} 9,999,999.99`;
      }
      return `${trimmed} ${trimmed} ${trimmed}${LONG_UNBROKEN_SUFFIX}`;
  }
}

export function mutatePayloadForScenario<T>(
  payload: T,
  scenario: ChaosScenario
): T {
  ChaosScenarioSchema.parse(scenario);
  if (scenario === 'BASELINE' || scenario === 'NARROW_320PT') {
    return payload;
  }

  const walk = (val: unknown): unknown => {
    if (typeof val === 'string') {
      return mutateTextForScenario(val, scenario);
    }
    if (Array.isArray(val)) {
      if (scenario === 'EMPTY_STATE') {
        return [];
      }
      return val.map(walk);
    }
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return val;
  };

  return walk(payload) as T;
}

/**
 * Registers a Playwright network interceptor that dynamically mutates JSON responses
 * according to the active ChaosScenario.
 */
export async function registerChaosApiRoute(
  page: Page,
  urlPattern: string | RegExp,
  scenario: ChaosScenario
): Promise<void> {
  await page.route(urlPattern, async (route) => {
    const response = await route.fetch();
    const contentType = response.headers()['content-type'] ?? '';
    if (!contentType.includes('application/json')) {
      await route.fulfill({ response });
      return;
    }
    const json = (await response.json()) as unknown;
    const mutated = mutatePayloadForScenario(json, scenario);
    await route.fulfill({
      response,
      body: JSON.stringify(mutated),
      headers: {
        ...response.headers(),
        'content-type': 'application/json; charset=utf-8',
      },
    });
  });
}

/**
 * Applies viewport & DOM text/list perturbations for a ChaosScenario inside Playwright.
 * Snapshots original text on first run so switching scenarios on the same page is reversible.
 */
export async function applyChaosScenarioToPage(
  page: Page,
  scenario: ChaosScenario,
  baseViewport: { width: number; height: number } = { width: 375, height: 812 }
): Promise<void> {
  ChaosScenarioSchema.parse(scenario);

  const targetViewport =
    scenario === 'NARROW_320PT'
      ? { width: 320, height: baseViewport.height }
      : baseViewport;
  await page.setViewportSize(targetViewport);

  await page.evaluate(
    ({ activeScenario, suffix }) => {
      // Initialize baseline text map BEFORE walking DOM so nodes cleared by EMPTY_STATE
      // remain tracked and are faithfully restored/mutated in subsequent scenarios.
      const storeKey = '__sturdyOrigTextMap';
      const win = window as unknown as Record<string, Map<Text, string> | undefined>;
      if (!win[storeKey]) {
        win[storeKey] = new Map<Text, string>();
      }
      const origMap = win[storeKey]!;

      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT
      );
      const textNodes: Text[] = [];
      let cur = walker.nextNode();
      while (cur) {
        const textNode = cur as Text;
        const parentEl = textNode.parentElement;
        if (
          parentEl &&
          parentEl.tagName !== 'SCRIPT' &&
          parentEl.tagName !== 'STYLE' &&
          (origMap.has(textNode) || (textNode.nodeValue ?? '').trim().length > 0)
        ) {
          textNodes.push(textNode);
        }
        cur = walker.nextNode();
      }

      for (const tn of textNodes) {
        if (!origMap.has(tn)) {
          origMap.set(tn, tn.nodeValue ?? '');
        }
        const orig = origMap.get(tn) ?? '';
        const trimmed = orig.trim();

        if (activeScenario === 'BASELINE' || activeScenario === 'NARROW_320PT') {
          tn.nodeValue = orig;
        } else if (activeScenario === 'EMPTY_STATE') {
          const parentTag = tn.parentElement?.tagName ?? '';
          // Keep primary CTA button labels visible while clearing list/body copy
          if (parentTag === 'BUTTON' || tn.parentElement?.closest('footer')) {
            tn.nodeValue = orig;
          } else {
            tn.nodeValue = '';
          }
        } else if (activeScenario === 'SHORT_2CHAR') {
          tn.nodeValue = /^[¥$€£￥]/.test(trimmed)
            ? `${trimmed[0]}0`
            : trimmed.slice(0, 2);
        } else if (activeScenario === 'LONG_3X_STRESS') {
          const parentTag = tn.parentElement?.tagName ?? '';
          if (/^[¥$€£￥]\s*[\d,.]+$/.test(trimmed)) {
            tn.nodeValue = `${trimmed[0]} 9,999,999.99`;
          } else if (parentTag === 'BUTTON') {
            tn.nodeValue = trimmed;
          } else {
            tn.nodeValue = `${trimmed} ${trimmed} ${trimmed}${suffix}`;
          }
        }
      }

      window.scrollTo(0, 0);
    },
    { activeScenario: scenario, suffix: LONG_UNBROKEN_SUFFIX }
  );
}
