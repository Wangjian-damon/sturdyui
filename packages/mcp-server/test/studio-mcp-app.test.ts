import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultMotionContract,
  synthesizeDesignContract,
  writeProjectDesignContracts,
} from '@sturdyui/project-profiler';
import {
  StudioContractsPayloadSchema,
  StudioSessionSchema,
} from '@sturdyui/protocol';
import { launchHeadlessChromium } from '@sturdyui/verifiers-fast';
import {
  STUDIO_UI_MIME_TYPE,
  STUDIO_UI_RESOURCE_URI,
  createSturdyUiMcpServer,
  getStudioShotsRoot,
  loadStudioAppHtml,
  resolveWorkspaceSourceUri,
} from '../src/index';

const tempDirs: string[] = [];

function createTempWorkspace(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('v0.4 Sturdy UI Studio (SEP-1865 MCP App)', () => {
  it('registers ui://sturdyui/studio.html resource, aux_pane/global entrypoints, and app-only tools', async () => {
    const server = createSturdyUiMcpServer();
    const client = new Client({ name: 'studio-test-client', version: '0.5.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { resources } = await client.listResources();
      const studioRes = resources.find((r) => r.uri === STUDIO_UI_RESOURCE_URI);
      expect(studioRes).toBeDefined();
      expect(studioRes?.mimeType).toBe(STUDIO_UI_MIME_TYPE);

      const readRes = await client.readResource({ uri: STUDIO_UI_RESOURCE_URI });
      const firstContent = readRes.contents[0];
      expect(firstContent?.mimeType).toBe(STUDIO_UI_MIME_TYPE);
      const contentMeta = (firstContent as { _meta?: Record<string, unknown> } | undefined)?._meta;
      const contentUi = contentMeta?.ui as
        | { prefersBorder?: boolean; permissions?: Record<string, unknown> }
        | undefined;
      expect(contentUi?.prefersBorder).toBe(false);
      expect(contentUi?.permissions?.clipboardWrite).toBeDefined();
      const html = 'text' in firstContent! ? firstContent.text : '';
      expect(html.length).toBeGreaterThan(2000);
      expect(html.length).toBeLessThan(10 * 1024 * 1024);
      expect(html).toContain('Sturdy UI Studio');
      // Zero external CDN script/style tags (strict default-src 'none' CSP compliance)
      expect(html).not.toMatch(/<script[^>]+src=["']https?:/i);
      expect(html).not.toMatch(/<link[^>]+href=["']https?:/i);

      const { tools } = await client.listTools();
      const openStudio = tools.find((t) => t.name === 'sturdyui_open_studio');
      expect(openStudio).toBeDefined();
      const openMeta = openStudio?._meta as Record<string, unknown> | undefined;
      expect((openMeta?.ui as Record<string, unknown>)?.resourceUri).toBe(
        STUDIO_UI_RESOURCE_URI
      );
      expect(openMeta?.['ui/resourceUri']).toBe(STUDIO_UI_RESOURCE_URI);
      const agyUi = openMeta?.['com.google.antigravity/ui'] as
        | { entrypoints?: Array<{ type: string; title?: string; hideFloatingComposer?: boolean }> }
        | undefined;
      expect(agyUi?.entrypoints).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'aux_pane',
            title: 'Sturdy UI Studio',
            hideFloatingComposer: true,
          }),
          expect.objectContaining({
            type: 'global',
            title: 'Sturdy UI Studio',
          }),
        ])
      );

      const checkTool = tools.find((t) => t.name === 'sturdyui_check');
      expect(
        ((checkTool?._meta as Record<string, unknown> | undefined)?.ui as Record<string, unknown> | undefined)
          ?.resourceUri
      ).toBe(STUDIO_UI_RESOURCE_URI);

      for (const appOnlyName of [
        'sturdyui_studio_get_state',
        'sturdyui_studio_get_scenario_shot',
        'sturdyui_studio_run_check',
        'sturdyui_studio_load_contracts',
      ]) {
        const tool = tools.find((t) => t.name === appOnlyName);
        expect(tool, `Expected app-only tool ${appOnlyName}`).toBeDefined();
        const vis = (
          (tool?._meta as Record<string, unknown> | undefined)?.ui as
            | { visibility?: string[] }
            | undefined
        )?.visibility;
        expect(vis).toEqual(['app']);
      }

      // Entrypoint launch with empty {} must succeed cleanly
      const emptyLaunch = await client.callTool({
        name: 'sturdyui_open_studio',
        arguments: {},
      });
      expect(emptyLaunch.isError).not.toBe(true);
      const emptySession = StudioSessionSchema.parse(emptyLaunch.structuredContent);
      expect(emptySession.schemaVersion).toBe('1.0');
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('runs end-to-end 5-state Studio check, serves safe on-demand PNGs, loads contracts, and renders live inside an isolated SEP-1865 iframe', async () => {
    const workspace = createTempWorkspace('sturdyui-studio-e2e-');
    const srcDir = join(workspace, 'src');
    const distDir = join(workspace, 'dist');
    mkdirSync(srcDir, { recursive: true });
    mkdirSync(distDir, { recursive: true });

    writeFileSync(
      join(srcDir, 'BillingRow.tsx'),
      'export const BillingRow = () => <div>BillingRow</div>;\n',
      'utf8'
    );
    writeFileSync(
      join(distDir, 'index.html'),
      `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, sans-serif; padding: 16px; background: #ffffff; color: #0f172a; }
  .card { display: flex; align-items: center; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; }
  .title { width: 290px; flex-shrink: 0; white-space: nowrap; font-size: 15px; font-weight: 600; }
  .price { margin-left: -46px; width: 92px; font-size: 15px; font-weight: 700; background: #fff; }
</style></head>
<body>
  <article class="card" data-sturdy-loc="src/BillingRow.tsx:1:1">
    <div class="title" data-sturdy-id="bill-title">Enterprise Annual Settlement Plan</div>
    <div class="price" data-sturdy-id="bill-price" data-sturdy-loc="src/BillingRow.tsx:1:1">$12,800</div>
  </article>
</body></html>`,
      'utf8'
    );

    // Write real DESIGN.md + MOTION.md in workspace for Contract Lab
    const designContract = synthesizeDesignContract({
      projectName: 'StudioDemo',
      targetPlatforms: ['h5-react'],
      archetype: 'apple-tactile',
      brief: 'Calm billing studio test app',
    });
    const motionContract = createDefaultMotionContract('apple');
    writeProjectDesignContracts({
      outputDir: workspace,
      designContract,
      motionContract,
    });

    const server = createSturdyUiMcpServer();
    const client = new Client({ name: 'studio-e2e-client', version: '0.5.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      // 1. Run Studio live check via app-only tool
      const runRes = await client.callTool({
        name: 'sturdyui_studio_run_check',
        arguments: {
          workspaceDir: workspace,
          targetUrlOrDir: distDir,
          device: 'mobile',
        },
      });
      const session = StudioSessionSchema.parse(runRes.structuredContent);
      expect(session.projectName).toBe('StudioDemo');
      expect(session.scenes).toHaveLength(1);
      expect(session.totalBlockers).toBeGreaterThan(0);
      expect(session.history).toHaveLength(1);

      // Trajectory payload stays strictly compact (< 100 KB, zero embedded PNGs)
      const payloadSize = Buffer.byteLength(
        JSON.stringify(runRes.structuredContent),
        'utf8'
      );
      expect(payloadSize).toBeLessThan(100_000);

      const scene = session.scenes[0]!;
      expect(scene.scenarioSnapshots).toHaveLength(5);
      const baselineSnap = scene.scenarioSnapshots.find(
        (s) => s.scenario === 'BASELINE'
      );
      expect(baselineSnap?.hasScreenshot).toBe(true);
      expect(baselineSnap?.screenshotRelPath).toBeTruthy();

      const collision = scene.violations.find(
        (v) => v.ruleId === 'AABB_SIBLING_COLLISION'
      );
      expect(collision?.boxPt).toBeDefined();
      expect(collision?.resolvedFileUri).toContain('BillingRow.tsx');

      // 2. Fetch scenario screenshot on demand & block path traversal
      const shotRes = await client.callTool({
        name: 'sturdyui_studio_get_scenario_shot',
        arguments: {
          workspaceDir: workspace,
          screenshotRelPath: baselineSnap!.screenshotRelPath!,
        },
      });
      const shotPayload = shotRes.structuredContent as {
        dataUrl?: string;
        byteLength?: number;
      };
      expect(shotPayload.dataUrl?.startsWith('data:image/png;base64,')).toBe(
        true
      );
      expect((shotPayload.byteLength ?? 0)).toBeGreaterThan(500);

      const traversalRes = await client.callTool({
        name: 'sturdyui_studio_get_scenario_shot',
        arguments: {
          workspaceDir: workspace,
          screenshotRelPath: '../../../package.json',
        },
      });
      expect(
        (traversalRes.structuredContent as { error?: string })?.error
      ).toBe('not_found');

      // Security regressions: symlink escape, non-PNG masquerade, unconfined contract path, null-byte sourceLoc
      const outsideSecret = join(createTempWorkspace('sturdyui-outside-'), 'secret.png');
      writeFileSync(outsideSecret, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]));
      const shotsRoot = getStudioShotsRoot(workspace);
      mkdirSync(shotsRoot, { recursive: true });
      const evilLink = join(shotsRoot, 'evil-link.png');
      symlinkSync(outsideSecret, evilLink);
      const symlinkRes = await client.callTool({
        name: 'sturdyui_studio_get_scenario_shot',
        arguments: {
          workspaceDir: workspace,
          screenshotRelPath: 'evil-link.png',
        },
      });
      expect((symlinkRes.structuredContent as { error?: string })?.error).toBe('not_found');

      writeFileSync(join(shotsRoot, 'fake-text.png'), 'not-a-real-png-file', 'utf8');
      const fakePngRes = await client.callTool({
        name: 'sturdyui_studio_get_scenario_shot',
        arguments: {
          workspaceDir: workspace,
          screenshotRelPath: 'fake-text.png',
        },
      });
      expect((fakePngRes.structuredContent as { error?: string })?.error).toBe('not_found');

      const outsideDesignDir = createTempWorkspace('sturdyui-outside-design-');
      const outsideDesignPath = join(outsideDesignDir, 'DESIGN.md');
      writeFileSync(outsideDesignPath, '# Outside Secret\n', 'utf8');
      const unconfinedContractsRes = await client.callTool({
        name: 'sturdyui_studio_load_contracts',
        arguments: {
          workspaceDir: workspace,
          designMdPath: outsideDesignPath,
        },
      });
      const unconfinedContracts = StudioContractsPayloadSchema.parse(
        unconfinedContractsRes.structuredContent
      );
      expect(unconfinedContracts.designMdPath).toBeUndefined();
      expect(resolveWorkspaceSourceUri(workspace, 'src/BillingRow.tsx\0.png:1:1')).toBeUndefined();

      // 3. Load contracts for Contract Lab
      const contractsRes = await client.callTool({
        name: 'sturdyui_studio_load_contracts',
        arguments: { workspaceDir: workspace },
      });
      const contracts = StudioContractsPayloadSchema.parse(
        contractsRes.structuredContent
      );
      expect(contracts.design?.projectName).toBe('StudioDemo');
      expect(contracts.design?.colorTokens.length).toBeGreaterThan(0);
      expect(contracts.motion?.id).toBe('apple');

      // 3b. Studio run_check & open_studio forward aestheticPresetOrPath + enforceAestheticGate
      // and confine custom pack paths inside workspaceDir
      const brutalistRun = await client.callTool({
        name: 'sturdyui_studio_run_check',
        arguments: {
          workspaceDir: workspace,
          targetUrlOrDir: distDir,
          device: 'mobile',
          aestheticPresetOrPath: 'brutalist-studio',
          enforceAestheticGate: true,
          strictAestheticGate: true,
        },
      });
      const brutalistSession = StudioSessionSchema.parse(
        brutalistRun.structuredContent
      );
      expect(brutalistSession.scenes[0]?.aestheticAudit?.presetId).toBe(
        'brutalist-studio'
      );
      expect(
        brutalistSession.scenes[0]?.violations.some(
          (v) => v.ruleId === 'AESTHETIC_CRAFT_VIOLATION'
        )
      ).toBe(true);

      const escapedPackRun = await client.callTool({
        name: 'sturdyui_studio_run_check',
        arguments: {
          workspaceDir: workspace,
          targetUrlOrDir: distDir,
          device: 'mobile',
          aestheticPresetOrPath: '../../../etc/passwd',
        },
      });
      expect(escapedPackRun.isError).toBe(true);

      // 4. Live Playwright browser verification of compiled studio-app.html with SEP-1865 mock host
      const studioHtml = loadStudioAppHtml();
      const browser = await launchHeadlessChromium();
      try {
        const page = await browser.newPage({
          viewport: { width: 560, height: 860 },
        });
        const runtimeErrors: string[] = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') runtimeErrors.push(msg.text());
        });
        page.on('pageerror', (err) => runtimeErrors.push(err.message));

        // Mount studio-app.html inside an iframe talking JSON-RPC over postMessage to a SEP-1865 host harness
        await page.setContent(`<!doctype html>
<html><body style="margin:0;padding:0;height:100vh;overflow:hidden;">
  <iframe id="app-frame" style="width:100%;height:100%;border:0;"></iframe>
</body></html>`);

        await page.evaluate(
          ({ html, sess, shotUrl, ctr }) => {
            const w = window as unknown as Record<string, unknown>;
            const hostLog: unknown[] = [];
            w.__hostLog = hostLog;
            const iframe = document.getElementById('app-frame') as HTMLIFrameElement;
            window.addEventListener('message', (ev) => {
              const msg = ev.data as {
                jsonrpc?: string;
                id?: unknown;
                method?: string;
                params?: { protocolVersion?: string; name?: string };
              };
              if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;
              hostLog.push(msg);
              const reply = (result: unknown) =>
                iframe.contentWindow?.postMessage(
                  { jsonrpc: '2.0', id: msg.id, result },
                  '*'
                );
              if (msg.method === 'ui/initialize') {
                reply({
                  protocolVersion: msg.params?.protocolVersion,
                  hostInfo: { name: 'AntigravityTestHost', version: '1.0.0' },
                  hostCapabilities: {
                    serverTools: {},
                    message: { text: {} },
                    updateModelContext: { text: {} },
                    openLinks: {},
                  },
                  hostContext: {
                    theme: 'dark',
                    platform: 'web',
                    displayMode: 'inline',
                    styles: {
                      variables: {
                        '--color-background-primary': '#0d1117',
                        '--color-text-primary': '#edf7f2',
                      },
                    },
                  },
                });
              } else if (msg.method === 'ui/notifications/initialized') {
                iframe.contentWindow?.postMessage(
                  {
                    jsonrpc: '2.0',
                    method: 'ui/notifications/tool-result',
                    params: {
                      content: [{ type: 'text', text: 'ready' }],
                      structuredContent: sess,
                    },
                  },
                  '*'
                );
              } else if (msg.method === 'tools/call') {
                const name = msg.params?.name;
                if (name === 'sturdyui_studio_get_scenario_shot') {
                  reply({
                    content: [{ type: 'text', text: 'ok' }],
                    structuredContent: { dataUrl: shotUrl, byteLength: 1024 },
                  });
                } else if (name === 'sturdyui_studio_load_contracts') {
                  reply({
                    content: [{ type: 'text', text: 'ok' }],
                    structuredContent: ctr,
                  });
                } else if (name === 'sturdyui_studio_get_state') {
                  reply({
                    content: [{ type: 'text', text: 'ok' }],
                    structuredContent: sess,
                  });
                }
              } else if (msg.method === 'com.google.antigravity/toggle-aux-pane') {
                reply({ isError: false });
              } else if (
                msg.method === 'ui/message' ||
                msg.method === 'ui/update-model-context'
              ) {
                reply({});
              }
            });
            iframe.srcdoc = html;
          },
          {
            html: studioHtml,
            sess: session,
            shotUrl: shotPayload.dataUrl,
            ctr: contracts,
          }
        );

        const frame = page.frameLocator('#app-frame');
        await frame.locator('.shot-frame img').waitFor({ state: 'visible', timeout: 8000 });
        await frame.locator('.bbox-marker').first().waitFor({ state: 'visible', timeout: 5000 });

        // Verify bbox #N matches violation card #N and offscreen boxes are omitted when synthetic session arrives
        const testSessionWithOffscreen = {
          ...session,
          scenes: [
            {
              ...session.scenes[0]!,
              violations: [
                {
                  id: 'v-no-box',
                  severity: 'warning' as const,
                  ruleId: 'MOTION_CRAFT_VIOLATION' as const,
                  scenario: 'BASELINE' as const,
                  measuredValue: 'page-level motion warning',
                  expectedConstraint: 'compositor only',
                  suggestedFixHint: 'avoid layout props',
                },
                {
                  id: 'v-in-view',
                  severity: 'blocker' as const,
                  ruleId: 'AABB_SIBLING_COLLISION' as const,
                  scenario: 'BASELINE' as const,
                  boxPt: { x: 20, y: 30, width: 120, height: 40 },
                  measuredValue: 'visible collision',
                  expectedConstraint: 'no overlap',
                  suggestedFixHint: 'add flex gap',
                },
                {
                  id: 'v-offscreen',
                  severity: 'blocker' as const,
                  ruleId: 'UNHANDLED_TEXT_CLIP' as const,
                  scenario: 'BASELINE' as const,
                  boxPt: { x: 20, y: 2400, width: 120, height: 40 },
                  measuredValue: 'far below viewport fold',
                  expectedConstraint: 'visible text',
                  suggestedFixHint: 'wrap text',
                },
              ],
            },
          ],
        };
        await page.evaluate((synth) => {
          const iframe = document.getElementById('app-frame') as HTMLIFrameElement;
          iframe.contentWindow?.postMessage(
            {
              jsonrpc: '2.0',
              method: 'ui/notifications/tool-result',
              params: {
                content: [{ type: 'text', text: 'synthetic' }],
                structuredContent: synth,
              },
            },
            '*'
          );
        }, testSessionWithOffscreen);
        await frame.locator('.bbox-marker').first().waitFor({ state: 'visible', timeout: 5000 });
        const markerTags = await frame.locator('.bbox-marker .bbox-tag').allTextContents();
        expect(markerTags).toEqual(['#2']);

        // Restore real session for interactive jump / fix / tabs verification
        await page.evaluate((realSess) => {
          const iframe = document.getElementById('app-frame') as HTMLIFrameElement;
          iframe.contentWindow?.postMessage(
            {
              jsonrpc: '2.0',
              method: 'ui/notifications/tool-result',
              params: {
                content: [{ type: 'text', text: 'real' }],
                structuredContent: realSess,
              },
            },
            '*'
          );
        }, session);
        await frame.locator('.shot-frame img').waitFor({ state: 'visible', timeout: 8000 });
        await frame.locator('.bbox-marker').first().waitFor({ state: 'visible', timeout: 5000 });

        // Verify zero horizontal overflow inside side-pane width
        const overflowPx = await page.evaluate(() => {
          const doc = (document.getElementById('app-frame') as HTMLIFrameElement)
            .contentDocument!;
          return doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
        });
        expect(overflowPx).toBeLessThanOrEqual(1);

        // Click jump-to-source button -> must invoke com.google.antigravity/toggle-aux-pane
        await frame.locator('.loc-btn').first().click();
        // Click Fix Selected -> must invoke ui/message
        await frame.locator('#studio-fix-now').click();
        // Switch to Ratchet Trend tab -> SVG chart dot and audit table must render
        await frame.locator('#tab-ratchet').click();
        await frame.locator('.trend-svg circle').first().waitFor({ state: 'visible', timeout: 5000 });
        await frame.locator('.audit-table tbody tr').first().waitFor({ state: 'visible', timeout: 5000 });
        // Switch to Contract Lab tab -> 6-axis Aesthetic Profile, Studio Skin Switcher, swatches & motion bars must render
        await frame.locator('#tab-contracts').click();
        await frame.locator('.axis-grid').first().waitFor({ state: 'visible', timeout: 5000 });
        await frame.locator('[data-studio-skin-pick="swiss"]').click();
        const appliedSkin = await page.evaluate(() =>
          (document.getElementById('app-frame') as HTMLIFrameElement)
            .contentDocument!.documentElement.getAttribute('data-studio-skin')
        );
        expect(appliedSkin).toBe('swiss');
        await frame.locator('.swatch-card').first().waitFor({ state: 'visible', timeout: 5000 });
        await frame.locator('#studio-replay-curve').click();

        const methods = await page.evaluate(
          () =>
            (window as unknown as { __hostLog: Array<{ method?: string }> }).__hostLog.map(
              (m) => m.method
            )
        );
        expect(methods).toContain('ui/initialize');
        expect(methods).toContain('ui/notifications/initialized');
        expect(methods).toContain('tools/call');
        expect(methods).toContain('com.google.antigravity/toggle-aux-pane');
        expect(methods).toContain('ui/message');
        expect(runtimeErrors).toEqual([]);
      } finally {
        await browser.close();
      }
    } finally {
      await client.close();
      await server.close();
    }
  }, 45_000);
});
