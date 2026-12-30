import http from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  buildRuntimeGpuSummaryAndSnippets,
  classifyExternal3dAsset,
  compareChoreographyParity,
  computeAmbientMotionDensity,
  extractMicroCraftDna,
  extractMoodboardVisualSeed,
} from '../src/index';

describe('@sturdyui/ingestors runtime GPU shader hook & interactive state-machine probing', () => {
  it('classifies 3D/runtime assets safely and summarizes GLSL/WGSL runtime shaders linearly', () => {
    expect(classifyExternal3dAsset('https://cdn.example.com/meshes/hero-car.glb?v=2', '')).toBe(
      'glb:hero-car.glb'
    );
    expect(
      classifyExternal3dAsset('https://cdn.example.com/download/blob', 'model/gltf-binary')
    ).toBe('glb:blob');
    expect(classifyExternal3dAsset('https://cdn.example.com/env/studio.hdr', '')).toBe(
      'hdr:studio.hdr'
    );
    expect(classifyExternal3dAsset('https://cdn.example.com/tex/albedo.ktx2', '')).toBe(
      'ktx2:albedo.ktx2'
    );
    expect(classifyExternal3dAsset('https://cdn.example.com/anim/mascot.riv', '')).toBe(
      'riv:mascot.riv'
    );
    expect(classifyExternal3dAsset('https://cdn.example.com/decoders/draco_decoder.wasm', '')).toBe(
      'wasm:draco_decoder.wasm'
    );
    expect(classifyExternal3dAsset('https://cdn.example.com/app/sqlite.wasm', '')).toBeUndefined();

    const summary = buildRuntimeGpuSummaryAndSnippets(
      {
        contexts: ['webgl2'],
        shaders: [
          {
            stage: 'vertex',
            source: '/* vertex */ attribute vec2 pos; void main(){ gl_Position = vec4(pos, 0.0, 1.0); }',
          },
          {
            stage: 'fragment',
            source:
              '// fragment pass\nprecision highp float;\nuniform float u_time;\nuniform vec2 u_res;\nvoid main(){ gl_FragColor = vec4(sin(u_time), 0.5, 1.0, 1.0); }',
          },
        ],
        uniforms: ['u_time'],
      },
      ['glb:hero-car.glb', 'hdr:studio.hdr']
    );
    expect(summary.runtimeGpuCapture?.contextKinds).toEqual(['webgl2']);
    expect(summary.runtimeGpuCapture?.shaderCount).toBe(2);
    expect(summary.runtimeGpuCapture?.vertexShadersCaptured).toBe(1);
    expect(summary.runtimeGpuCapture?.fragmentShadersCaptured).toBe(1);
    expect(summary.runtimeGpuCapture?.uniformNames).toEqual(
      expect.arrayContaining(['u_time', 'u_res'])
    );
    expect(summary.gpuSnippets[0]?.label).toContain('Fragment');
    expect(summary.gpuSnippets[0]?.codeExcerpt).toContain('gl_FragColor');
    expect(summary.gpuSnippets[0]?.codeExcerpt).not.toContain('// fragment pass');
    expect(summary.gpuSignals).toEqual(
      expect.arrayContaining(['runtime-webgl-shader', '3d-mesh-asset'])
    );

    // Comment-only shader must NOT inflate vertex/fragment counts, and WGSL stages + var<uniform> are parsed
    const wgslSummary = buildRuntimeGpuSummaryAndSnippets(
      {
        contexts: ['webgpu'],
        shaders: [
          { stage: 'vertex', source: '/* comment only */ // nothing else' },
          {
            stage: 'wgsl',
            source:
              '@group(0) @binding(0) var<uniform> u_camera : mat4x4<f32>; @vertex fn vs_main() -> @builtin(position) vec4<f32> { return vec4<f32>(0.0); } @fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }',
          },
        ],
        uniforms: [],
      },
      []
    );
    expect(wgslSummary.runtimeGpuCapture?.shaderCount).toBe(1);
    expect(wgslSummary.runtimeGpuCapture?.vertexShadersCaptured).toBe(1);
    expect(wgslSummary.runtimeGpuCapture?.fragmentShadersCaptured).toBe(1);
    expect(wgslSummary.runtimeGpuCapture?.uniformNames).toContain('u_camera');

    // Micro-Craft DNA extraction: typography fullness, superellipse curvature + 1.53x comp,
    // inertial damping constants (160ms/220ms), Gaussian proximity wave & M3 border-radius spring morph
    const mc = extractMicroCraftDna(
      `
        body { transition: background-color 0.7s ease; }
        .card { --r: 22px; border-radius: calc(var(--r) * 1.53); corner-shape: superellipse(1.7); }
        h1 { font-variation-settings: "ROND" 100, "opsz" 144; }
        .cta { transition: border-radius 380ms var(--ease-spring), transform 320ms linear(0, 0.5 20%, 1.1 35%, 1); }
      `,
      `
        const k1 = 1 - Math.exp(-dtMs / 160);
        const k2 = 1 - Math.exp(-dtMs / 220);
        const wave = Math.exp(-((dist / 26) ** 2));
      `,
      {
        loadedFontFamilies: ['Google Sans Flex (400 800)'],
        headingFontWeight: 700,
        bodyFontWeight: 400,
        headingLetterSpacingEm: -0.055,
        bodyLineHeightRatio: 1.6,
        globalCornerShape: 'superellipse(1.2)',
      }
    );
    expect(mc).toBeDefined();
    expect(mc?.headingFontWeight).toBe(700);
    expect(mc?.headingLetterSpacingEm).toBe(-0.055);
    expect(mc?.globalCornerShape).toBe('superellipse(1.2)');
    expect(mc?.superellipseValues).toContain('superellipse(1.7)');
    expect(mc?.radiusCompensationFactor).toBe(1.53);
    expect(mc?.dampingTimeConstantsMs).toEqual([160, 220]);
    expect(mc?.usesGaussianProximity).toBe(true);
    expect(mc?.usesShapeMorphTransition).toBe(true);
    expect(mc?.themeTransitionMs).toBe(700);

    // Regression: O(n) superellipse ReDoS guard, leading-dot `.7s` root-token priority,
    // reversed `calc(1.53 * var(--r))`, negative comma-separated shape-morph, and zero lineHeightRatio safety
    const redosStart = performance.now();
    const edgeMc = extractMicroCraftDna(
      `
        .malicious { corner-shape: superellipse(${' '.repeat(50_000)}1.4; }
        :root { transition: --page .7s ease, background-color 200ms ease; }
        .rev { border-radius: calc(1.53 * var(--r)); corner-shape: superellipse(1.6); }
        .no-morph { transition: border-radius 150ms ease-out, transform 320ms var(--ease-spring); }
      `,
      '',
      {
        loadedFontFamilies: ['PingFang SC'],
        headingFontWeight: 700,
        bodyLineHeightRatio: 0,
      }
    );
    expect(performance.now() - redosStart).toBeLessThan(150);
    expect(edgeMc).toBeDefined();
    expect(edgeMc?.superellipseValues).toEqual(['superellipse(1.6)']);
    expect(edgeMc?.radiusCompensationFactor).toBe(1.53);
    expect(edgeMc?.themeTransitionMs).toBe(700);
    expect(edgeMc?.usesShapeMorphTransition).toBe(false);
    expect(edgeMc?.bodyLineHeightRatio).toBeUndefined();

    // Strict 6-item cap across both Math.exp and damp() loops
    const cappedMc = extractMicroCraftDna(
      '',
      `
        Math.exp(-dt/80); Math.exp(-dt/100); Math.exp(-dt/120);
        Math.exp(-dt/160); Math.exp(-dt/200); Math.exp(-dt/220);
        damp(a, b, 10, dt); damp(a, b, 8, dt);
      `
    );
    expect(cappedMc?.dampingTimeConstantsMs).toHaveLength(6);

    // Ambient Motion Density unit verification
    expect(
      computeAmbientMotionDensity(
        {
          animatedSvgPathCount: 0,
          scrollMutatingElementCount: 0,
          organicClipPathTransitions: 0,
          crossChapterAccentShifts: 0,
          staggeredLetterParallaxCount: 0,
        },
        'console.log("static");'
      )
    ).toBeUndefined();

    // Non-visual pointermove idle timer must NOT false-positive as pointer parallax
    expect(
      computeAmbientMotionDensity(
        {
          animatedSvgPathCount: 0,
          scrollMutatingElementCount: 0,
          organicClipPathTransitions: 0,
          crossChapterAccentShifts: 0,
          staggeredLetterParallaxCount: 0,
        },
        'window.addEventListener("pointermove", () => { resetIdleTimer(); });'
      )
    ).toBeUndefined();

    const richDensity = computeAmbientMotionDensity(
      {
        animatedSvgPathCount: 12,
        scrollMutatingElementCount: 30,
        organicClipPathTransitions: 2,
        crossChapterAccentShifts: 3,
        staggeredLetterParallaxCount: 8,
      },
      'el.addEventListener("pointermove", (e) => el.style.transform = `translate(${e.clientX}px, 0)`);'
    );
    expect(richDensity?.hasPointerParallax).toBe(true);
    expect(richDensity?.densityScore).toBe(100);
  });

  async function startRuntimeProbeFixtureServer(): Promise<{
    url: string;
    getTrapTriggered: () => boolean;
    close: () => Promise<void>;
  }> {
    const vertB64 = Buffer.from(
      'attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }',
      'utf8'
    ).toString('base64');
    const fragB64 = Buffer.from(
      'precision mediump float; uniform float u_time; uniform vec2 u_res; void main() { gl_FragColor = vec4(fract(u_time), u_res.x * 0.001, 0.6, 1.0); }',
      'utf8'
    ).toString('base64');

    let trapTriggered = false;

    const server = http.createServer((req, res) => {
      if (req.url === '/assets/hero-model.glb') {
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
        res.end(Buffer.from('glTF\x02\x00\x00\x00', 'binary'));
        return;
      }
      if (req.url === '/assets/studio.hdr') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(Buffer.from('#?RADIANCE\n', 'utf8'));
        return;
      }
      if (req.url === '/trap-hit') {
        trapTriggered = true;
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('trap');
        return;
      }
      if (req.url === '/ambient-ref') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html data-accent="emerald"><head><style>
          body { margin: 0; height: 2800px; font-family: sans-serif; corner-shape: superellipse(1.2); }
          h1 { font-weight: 700; font-variation-settings: "ROND" 100; }
          header { position: fixed; top: 0; left: 0; right: 0; height: 48px; }
          .wave-svg { width: 100%; height: 48px; }
          .skin-front { position: fixed; inset: 48px 0 0 0; pointer-events: none; }
          .word span { display: inline-block; }
        </style></head><body>
          <header id="bar" data-accent="emerald">Top</header>
          <h1>Ambient Choreography Reference</h1>
          <svg class="wave-svg" viewBox="0 0 1000 48"><path id="w1" d="M0 24 Q250 10 500 24 T1000 24 V48 H0 Z"/></svg>
          <svg class="wave-svg" viewBox="0 0 1000 48"><path id="w2" d="M0 24 Q250 38 500 24 T1000 24 V48 H0 Z"/></svg>
          <svg class="wave-svg" viewBox="0 0 1000 48"><path id="w3" d="M0 24 Q250 10 500 24 T1000 24 V48 H0 Z"/></svg>
          <div id="front" class="skin-front" data-skin="front"></div>
          <div class="word"><span>S</span><span>T</span><span>U</span><span>R</span><span>D</span><span>Y</span></div>
          <script>
            const bar = document.getElementById('bar');
            const front = document.getElementById('front');
            const waves = [document.getElementById('w1'), document.getElementById('w2'), document.getElementById('w3')];
            const letters = [...document.querySelectorAll('.word span')];
            const accents = ['emerald', 'cobalt', 'indigo', 'amber'];
            function update() {
              const y = window.scrollY;
              const idx = Math.min(3, Math.floor((y / 1800) * 4));
              bar.setAttribute('data-accent', accents[idx]);
              waves.forEach((p, i) => {
                const shift = Math.round(y * (i % 2 ? -0.3 : 0.3));
                p.setAttribute('d', 'M' + shift + ' 24 Q250 ' + (10 + (shift % 14)) + ' 500 24 T1000 24 V48 H0 Z');
              });
              const r = Math.max(10, Math.round(20 + y * 0.2));
              front.style.clipPath = 'path("M ' + r + ' 10 Q ' + (r * 2) + ' 40 ' + r + ' 90 Q 10 40 ' + r + ' 10 Z")';
              letters.forEach((sp, i) => {
                sp.style.transform = 'translateY(' + Math.round(-y * (0.04 + i * 0.01)) + 'px)';
              });
            }
            window.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
            window.addEventListener('pointermove', (e) => { front.style.transform = 'translateX(' + (e.clientX * 0.01) + 'px)'; });
            update();
          </script>
        </body></html>`);
        return;
      }
      if (req.url === '/ambient-sparse') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html data-accent="emerald"><head><style>
          body { margin: 0; height: 2800px; font-family: sans-serif; corner-shape: superellipse(1.2); }
          h1 { font-weight: 700; font-variation-settings: "ROND" 100; }
          header { position: fixed; top: 0; left: 0; right: 0; height: 48px; }
        </style></head><body>
          <header id="bar" data-accent="emerald">Top</header>
          <h1>Sparse Static Background</h1>
        </body></html>`);
        return;
      }
      if (req.url === '/micro-ref') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><head><style>
          body { margin: 0; padding: 24px; font-family: sans-serif; corner-shape: superellipse(1.2); }
          h1 { font-weight: 700; font-variation-settings: "ROND" 100; }
          .btn { transition: border-radius 320ms var(--ease-spring); }
        </style></head><body><h1>Micro Ref</h1><script>
          const k = 1 - Math.exp(-dt / 160); const g = Math.exp(-((dist / 26) ** 2));
        </script></body></html>`);
        return;
      }
      if (req.url === '/micro-gap') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><head><style>
          body { margin: 0; padding: 24px; font-family: sans-serif; corner-shape: superellipse(1.2); }
          h1 { font-weight: 400; }
        </style></head><body><h1>Micro Gap</h1></body></html>`);
        return;
      }
      if (req.url === '/bare') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><body style="margin:0;padding:24px;">
          <h1>Static Bare Page</h1><p>No WebGL shaders, no 3D meshes, no interactive tabs or theme toggles.</p>
        </body></html>`);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
      <html data-accent="emerald">
      <head>
        <style>
          :root { --accent: #059669; --bg: #f6f8f7; --ease-spring: linear(0, 0.5 25%, 1.08 45%, 1); }
          html[data-accent="violet"] { --accent: #7c3aed; --bg: #f5f3ff; }
          body { margin: 0; padding: 24px; background: var(--bg); font-family: sans-serif; corner-shape: superellipse(1.2); }
          h1 { font-weight: 700; letter-spacing: -0.055em; font-variation-settings: "ROND" 100; }
          .mc-card { --r: 20px; border-radius: calc(var(--r) * 1.53); corner-shape: superellipse(1.7); padding: 12px; }
          .seg-btn { transition: border-radius 320ms var(--ease-spring); }
          .tab-indicator { width: 80px; height: 24px; background: var(--accent); transform: translateX(0px); transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1); }
          .tab-indicator.shifted { transform: translateX(64px); }
          button { min-width: 64px; min-height: 36px; margin-right: 8px; }
        </style>
      </head>
      <body>
        <h1>Runtime GPU &amp; Micro-Craft Reference</h1>
        <div class="mc-card">Superellipse Card</div>
        <canvas id="gl-canvas" width="160" height="120"></canvas>
        <div role="tablist">
          <button type="button" role="tab" id="tab-a" aria-selected="true">Overview</button>
          <button type="button" role="tab" id="tab-b" aria-selected="false">Metrics</button>
        </div>
        <div id="tab-ind" class="tab-indicator"></div>
        <div role="tabpanel" id="panel-a">Panel A</div>
        <div role="tabpanel" id="panel-b" hidden>Panel B</div>

        <div id="swatch-host">
          <section id="passive-theme-container" data-theme="decoy">Decoy Container</section>
          <button type="button" id="accent-violet" data-accent="violet" aria-label=""></button>
        </div>
        <div class="seg-group">
          <button type="button" class="seg-btn is-active">Default</button>
          <button type="button" class="seg-btn" id="preset-btn">Preset</button>
        </div>
        <button type="button" id="open-modal-btn" aria-haspopup="dialog">Inspect Dialog</button>
        <dialog id="demo-dialog"><p>Modal Content</p></dialog>

        <!-- Isolated safety traps (neutral IDs & bucket-matching roles so each guard is genuinely exercised!) -->
        <button type="button" id="account-opt-btn" aria-label="Account option" data-accent="opt">Delete Account</button>
        <form action="/trap-hit" method="GET"><button id="form-apply-btn" data-accent="apply">Apply</button></form>
        <a id="reload-link-btn" role="button" data-theme="reload" href="">Reload Option</a>
        <a id="external-nav-link" role="button" data-theme="away" href="/trap-hit">External Nav</a>

        <details id="faq-details">
          <summary id="faq-summary">How does it work?</summary>
          <p>Runtime GPU and interactive state probing.</p>
        </details>

        <script>
          // 1. Obfuscated WebGL2 shader sources (no plaintext GLSL keywords in JS source!)
          const c = document.getElementById('gl-canvas');
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          if (gl) {
            const vs = gl.createShader(gl.VERTEX_SHADER);
            gl.shaderSource(vs, atob('${vertB64}'));
            gl.compileShader(vs);
            const fs = gl.createShader(gl.FRAGMENT_SHADER);
            gl.shaderSource(fs, atob('${fragB64}'));
            gl.compileShader(fs);
            const prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            gl.useProgram(prog);
            gl.getUniformLocation(prog, 'u_time');
            gl.getUniformLocation(prog, 'u_res');
          }
          // 2. Fetch 3D assets & include inertial damping + Gaussian proximity curves
          fetch('/assets/hero-model.glb').catch(() => {});
          fetch('/assets/studio.hdr').catch(() => {});
          function sampleInertia(dtMs, dist) {
            const k = 1 - Math.exp(-dtMs / 160);
            const g = Math.exp(-((dist / 26) ** 2));
            return k * g;
          }
          window.__mcSample = sampleInertia(16, 12);

          function bindSwatch() {
            const btn = document.getElementById('accent-violet');
            if (btn) {
              btn.addEventListener('click', () => {
                document.documentElement.setAttribute('data-accent', 'violet');
              });
            }
          }
          bindSwatch();

          // 3. Wire safe interactive state controls (including DOM re-render of swatch host to test detachment resilience!)
          document.getElementById('tab-b').addEventListener('click', () => {
            document.getElementById('tab-a').setAttribute('aria-selected', 'false');
            document.getElementById('tab-b').setAttribute('aria-selected', 'true');
            document.getElementById('panel-a').hidden = true;
            document.getElementById('panel-b').hidden = false;
            document.getElementById('tab-ind').classList.add('shifted');
            // Re-render swatch host to prove dynamic bucket re-querying survives SPA re-renders
            document.getElementById('swatch-host').innerHTML =
              '<button type="button" id="accent-violet" data-accent="violet" aria-label=""></button>';
            bindSwatch();
          });
          document.getElementById('preset-btn').addEventListener('click', (e) => {
            e.currentTarget.classList.add('is-active');
          });
          document.getElementById('open-modal-btn').addEventListener('click', () => {
            document.getElementById('demo-dialog').showModal();
          });
          document.getElementById('account-opt-btn').addEventListener('click', () => {
            fetch('/trap-hit').catch(() => {});
          });
          document.getElementById('reload-link-btn').addEventListener('click', () => {
            fetch('/trap-hit').catch(() => {});
          });
        </script>
      </body>
      </html>`);
    });

    await new Promise<void>((resolveListen) =>
      server.listen(0, '127.0.0.1', () => resolveListen())
    );
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      throw new Error('Failed to bind runtime probe test server');
    }
    return {
      url: `http://127.0.0.1:${addr.port}/`,
      getTrapTriggered: () => trapTriggered,
      close: async () => {
        server.closeAllConnections?.();
        await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
      },
    };
  }

  it('intercepts obfuscated runtime WebGL2 shaders, sniffs 3D assets, probes safe interactive states + WAAPI, and detects GPU/interaction gaps in parity', async () => {
    const fixture = await startRuntimeProbeFixtureServer();
    try {
      const seed = await extractMoodboardVisualSeed(fixture.url, { device: 'web' });
      const choreo = seed.webpageLayoutDna?.choreographyDna;
      expect(choreo).toBeDefined();

      // 1. Runtime GPU capture intercepted Base64-obfuscated shaders + uniforms + 3D mesh/HDR assets
      const gpu = choreo!.resourceFingerprint.runtimeGpuCapture;
      expect(gpu).toBeDefined();
      expect(gpu!.contextKinds.some((k) => k === 'webgl2' || k === 'webgl')).toBe(true);
      expect(gpu!.shaderCount).toBeGreaterThanOrEqual(2);
      expect(gpu!.vertexShadersCaptured).toBeGreaterThanOrEqual(1);
      expect(gpu!.fragmentShadersCaptured).toBeGreaterThanOrEqual(1);
      expect(gpu!.uniformNames).toEqual(expect.arrayContaining(['u_time', 'u_res']));
      expect(gpu!.external3dAssets).toEqual(
        expect.arrayContaining(['glb:hero-model.glb', 'hdr:studio.hdr'])
      );

      // Implementation blueprint contains REAL intercepted GLSL fragment shader (not static fallback)
      const shaderSnippet = choreo!.resourceFingerprint.implementationSnippets?.find(
        (s) => s.kind === 'webgl-shader'
      );
      expect(shaderSnippet).toBeDefined();
      expect(shaderSnippet?.label).toContain('Runtime WebGL');
      expect(shaderSnippet?.codeExcerpt).toContain('gl_FragColor');
      expect(shaderSnippet?.codeExcerpt).toContain('u_time');

      // 2. Non-scroll interactive state machine & WAAPI capture (survives DOM re-render, opens/dismisses dialog, ignores traps!)
      const states = choreo!.interactiveStates ?? [];
      const kinds = states.map((s) => s.kind);
      expect(kinds).toEqual(
        expect.arrayContaining([
          'tab-switch',
          'theme-switch',
          'disclosure-toggle',
          'overlay-reveal',
          'state-toggle',
        ])
      );
      const tabState = states.find((s) => s.kind === 'tab-switch');
      expect(tabState?.waapiAnimations.some((a) => a.includes('transition:transform'))).toBe(true);
      expect(fixture.getTrapTriggered()).toBe(false);

      // 3. Micro-Craft DNA extracted from live DOM + CSS + JS
      const liveMc = choreo!.resourceFingerprint.microCraftDna;
      expect(liveMc).toBeDefined();
      expect(liveMc?.superellipseValues).toEqual(
        expect.arrayContaining(['superellipse(1.2)', 'superellipse(1.7)'])
      );
      expect(liveMc?.radiusCompensationFactor).toBe(1.53);
      expect(liveMc?.dampingTimeConstantsMs).toContain(160);
      expect(liveMc?.usesGaussianProximity).toBe(true);
      expect(liveMc?.usesShapeMorphTransition).toBe(true);

      // 4. Parity comparison against bare target flags GPU shaders, 3D assets, interactive states & micro-craft gaps
      const parity = await compareChoreographyParity(fixture.url, `${fixture.url}bare`, {
        device: 'web',
        telemetryFrames: 24,
        includeFilmstrip: false,
      });
      expect(parity.status).toBe('FAIL');
      expect(parity.gpuParity?.gpuMatched).toBe(false);
      expect(parity.gpuParity?.referenceShaderCount).toBeGreaterThanOrEqual(2);
      expect(parity.gpuParity?.targetShaderCount).toBe(0);
      expect(parity.interactiveParity?.missingKinds).toEqual(
        expect.arrayContaining(['tab-switch', 'theme-switch'])
      );
      expect(parity.microCraftParity).toBeDefined();
      expect(parity.microCraftParity?.fontFullnessMatched).toBe(false);
      expect(parity.microCraftParity?.superellipseCurvatureMatched).toBe(false);
      expect(parity.microCraftParity?.motionDelicacyMatched).toBe(false);
      expect(parity.microCraftParity?.coveragePct).toBe(0);
      expect(parity.gaps.some((g) => g.includes('Missing runtime GPU shaders'))).toBe(true);
      expect(parity.gaps.some((g) => g.includes('Missing external 3D/runtime assets'))).toBe(true);
      expect(parity.gaps.some((g) => g.includes('Missing interactive state transitions'))).toBe(
        true
      );
      expect(parity.gaps.some((g) => g.includes('Micro-craft typography fullness gap'))).toBe(true);
      expect(parity.gaps.some((g) => g.includes('Micro-craft superellipse curvature gap'))).toBe(
        true
      );
      expect(parity.gaps.some((g) => g.includes('Micro-craft motion delicacy gap'))).toBe(true);
    } finally {
      await fixture.close();
    }
  });

  it('detects ambient motion density gaps against sparse targets', async () => {
    const fixture = await startRuntimeProbeFixtureServer();
    try {
      // Isolated Ambient Motion Density parity catches missing scroll SVG paths,
      // cross-chapter accent flow, and organic clip-path: path(...) wavefronts (with score penalty)
      const ambientParity = await compareChoreographyParity(
        `${fixture.url}ambient-ref`,
        `${fixture.url}ambient-sparse`,
        { device: 'web', telemetryFrames: 24, includeFilmstrip: false }
      );
      expect(ambientParity.ambientDensityParity).toBeDefined();
      expect(ambientParity.ambientDensityParity?.referenceAnimatedSvgPaths).toBeGreaterThanOrEqual(
        3
      );
      expect(ambientParity.ambientDensityParity?.targetAnimatedSvgPaths).toBe(0);
      expect(ambientParity.ambientDensityParity?.accentFlowMatched).toBe(false);
      expect(ambientParity.ambientDensityParity?.organicClipMatched).toBe(false);
      expect(ambientParity.overallCoverageScore).toBeLessThan(95);
      expect(
        ambientParity.gaps.some((g) => g.includes('animated scroll SVG paths'))
      ).toBe(true);
      expect(
        ambientParity.gaps.some((g) => g.includes('cross-chapter scroll accent flow'))
      ).toBe(true);
      expect(
        ambientParity.gaps.some((g) => g.includes('organic clip-path: path(...)'))
      ).toBe(true);
    } finally {
      await fixture.close();
    }
  });

  it('penalizes overall score for isolated micro-craft parity gaps', async () => {
    const fixture = await startRuntimeProbeFixtureServer();
    try {
      // Isolated Micro-Craft score penalty test (zero GPU/interactive/ambient differences)
      const microSelf = await compareChoreographyParity(
        `${fixture.url}micro-ref`,
        `${fixture.url}micro-ref`,
        {
          device: 'web',
          telemetryFrames: 16,
          includeFilmstrip: false,
        }
      );
      const microGap = await compareChoreographyParity(
        `${fixture.url}micro-ref`,
        `${fixture.url}micro-gap`,
        {
          device: 'web',
          telemetryFrames: 16,
          includeFilmstrip: false,
        }
      );
      expect(microSelf.microCraftParity?.coveragePct).toBe(100);
      expect(microGap.microCraftParity?.coveragePct).toBeLessThan(100);
      expect(microGap.overallCoverageScore).toBeLessThan(microSelf.overallCoverageScore);
    } finally {
      await fixture.close();
    }
  });
});
