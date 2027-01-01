import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';
import {
  AestheticProfileSchema,
  MoodboardVisualSeedSchema,
  ScrollChoreographyDnaSchema,
  WebpageLayoutDnaSchema,
  type AestheticProfile,
  type MoodboardVisualSeed,
  type MotionImplementationSnippet,
  type ResourceMotionFingerprint,
  type RuntimeGpuCapture,
  type ScrollChoreographyDna,
  type ScrollChoreographyPattern,
  type StickyTrackDna,
  type WebpageLayoutDna,
} from '@sturdyui/protocol';
import { launchIngestorChromium } from './lanhu/index';
import {
  buildRuntimeGpuSummaryAndSnippets,
  classifyExternal3dAsset,
  computeAmbientMotionDensity,
  extractMicroCraftDna,
  probeInteractiveStates,
  readRuntimeGpuProbe,
  RUNTIME_GPU_INIT_SCRIPT,
  type DomMicroCraftSnapshot,
  type RawAmbientScrollProbe,
  type RawRuntimeGpuProbeData,
} from './runtime-probes';

export interface MoodboardExtractOptions {
  /** Viewport preset used when capturing a live webpage URL ('web' = 1440x900, 'mobile' = 375x812) */
  device?: 'web' | 'mobile';
  /** Explicit viewport override when capturing a live webpage URL */
  viewport?: { width: number; height: number };
  /** Navigation timeout in milliseconds for live webpage capture (default: 20000) */
  timeoutMs?: number;
  /** Optional path where the captured webpage screenshot PNG is saved */
  capturePath?: string;
  /** Run multi-depth scroll scrubbing & loaded CSS/JS motion fingerprinting (default: true) */
  extractChoreography?: boolean;
}

/**
 * Extract brace-balanced CSS blocks matching a header regex, bounded to short,
 * readable physics/3D implementation excerpts (zero full-file copying).
 */
function extractBalancedCssBlocks(
  css: string,
  headerRe: RegExp,
  maxBlocks: number,
  maxChars: number
): Array<{ header: string; block: string }> {
  const results: Array<{ header: string; block: string }> = [];
  const flags = headerRe.flags.includes('g') ? headerRe.flags : `${headerRe.flags}g`;
  const re = new RegExp(headerRe.source, flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null && results.length < maxBlocks) {
    const start = m.index;
    const braceStart = css.indexOf('{', start);
    if (braceStart === -1) break;
    let depth = 0;
    let end = -1;
    for (let i = braceStart; i < css.length && i - start < 4000; i++) {
      const ch = css[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end === -1) continue;
    const raw = css.slice(start, end).replace(/\s+/g, ' ').trim();
    const header = css.slice(start, braceStart).replace(/\s+/g, ' ').trim();
    if (raw.length > 0) {
      results.push({
        header: header.slice(0, 72),
        block: raw.length > maxChars ? `${raw.slice(0, maxChars - 3)}...` : raw,
      });
    }
    re.lastIndex = end;
  }
  return results;
}

function extractImplementationSnippets(
  combinedCss: string,
  combinedJs: string
): {
  webglAnd3dSignals: string[];
  implementationSnippets: MotionImplementationSnippet[];
} {
  const signals = new Set<string>();
  const allText = `${combinedCss}\n${combinedJs}`;
  const signalChecks: ReadonlyArray<[string, RegExp]> = [
    ['webgl-context', /getContext\(\s*['"]webgl2?['"]\s*\)/],
    ['glsl-shader', /\bgl_FragColor\b|\bgl_Position\b|\bcreateShader\b|\bShaderMaterial\b/],
    ['three-scene', /\bTHREE\b|WebGLRenderer|PerspectiveCamera/],
    ['css-perspective', /\bperspective\s*:\s*[\d.]+(?:px|rem|em|vw|vh)/i],
    ['css-preserve-3d', /transform-style\s*:\s*preserve-3d/i],
    ['css-translateZ', /\btranslateZ\(|translate3d\(/i],
    ['css-rotate3d', /\brotate[XYZ]\(|\brotate3d\(/i],
    ['svg-filter-fx', /<filter\b|feGaussianBlur|feDisplacementMap|feColorMatrix/i],
    ['backdrop-refraction', /backdrop-filter\s*:/i],
  ];
  for (const [label, re] of signalChecks) {
    if (re.test(allText)) signals.add(label);
  }

  const snippets: MotionImplementationSnippet[] = [];
  const pushSnippet = (s: MotionImplementationSnippet) => {
    if (snippets.length >= 10) return;
    if (snippets.some((x) => x.kind === s.kind && x.label === s.label)) return;
    snippets.push(s);
  };

  // 1. Keyframes blueprints (up to 2)
  for (const kf of extractBalancedCssBlocks(combinedCss, /@keyframes\s+[a-zA-Z0-9_-]+/, 2, 320)) {
    pushSnippet({
      kind: 'keyframes',
      label: kf.header,
      summary: 'Reference keyframe motion curve extracted from loaded stylesheets',
      codeExcerpt: kf.block,
    });
  }

  // 2. CSS 3D Scene blocks containing perspective / preserve-3d / translateZ (up to 2)
  const css3dMatches = extractBalancedCssBlocks(
    combinedCss,
    /[^{};]{1,80}\{[^{}]*(?:preserve-3d|perspective\s*:|translateZ\()/,
    2,
    340
  );
  for (const blk of css3dMatches) {
    pushSnippet({
      kind: 'css-3d-scene',
      label: blk.header || '3D Stage',
      summary: 'CSS 3D perspective / preserve-3d / Z-layer transform specification',
      codeExcerpt: blk.block,
    });
  }

  // 3. Physics-based linear() spring timing declarations (up to 1; supports custom props & standard CSS transitions)
  const springRe =
    /(?<![a-zA-Z0-9_-])(?:--[a-zA-Z0-9_-]{1,64}|[a-z-]{1,48})\s*:[^;{}]{0,80}(?<![a-zA-Z0-9_-])linear\(([^;{}()]{10,260})\)/g;
  for (const m of combinedCss.matchAll(springRe)) {
    const args = m[1] ?? '';
    if (args.includes(',')) {
      pushSnippet({
        kind: 'spring-easing',
        label: 'CSS linear() Spring Curve',
        summary: 'Physics-based spring stop curve for micro-interactions',
        codeExcerpt: m[0].replace(/\s+/g, ' ').trim().slice(0, 300),
      });
      break;
    }
  }

  // 4. CSS Scroll-Driven Animation timeline rules (up to 1)
  const scrollTl = extractBalancedCssBlocks(
    combinedCss,
    /[^{};]{1,80}\{[^{}]*animation-timeline\s*:/,
    1,
    300
  );
  if (scrollTl[0]) {
    pushSnippet({
      kind: 'scroll-timeline',
      label: scrollTl[0].header || 'Scroll Timeline',
      summary: 'Native CSS scroll-driven animation timeline rule',
      codeExcerpt: scrollTl[0].block,
    });
  }

  // 5. Houdini @property declarations summary (up to 1 compact excerpt)
  const propDecls = [...combinedCss.matchAll(/@property\s+--[a-zA-Z0-9_-]+\s*\{[^}]{1,140}\}/g)]
    .slice(0, 3)
    .map((m) => m[0].replace(/\s+/g, ' ').trim());
  if (propDecls.length > 0) {
    pushSnippet({
      kind: 'property',
      label: `CSS @property Tokens (${propDecls.length} sample)`,
      summary: 'Registered Houdini custom properties enabling smooth color/number interpolation',
      codeExcerpt: propDecls.join(' '),
    });
  }

  // 6. WebGL / GLSL shader uniforms & fragment core (up to 1)
  const glslMatch = combinedJs.match(
    /(?:precision\s+(?:highp|mediump)\s+float[\s\S]{0,260}?(?:gl_FragColor|gl_Position)[^;]{0,120};|uniform\s+(?:float|vec[234]|mat[34])\s+[a-zA-Z0-9_]+;[\s\S]{0,220}?(?:gl_FragColor|gl_Position)[^;]{0,80};)/
  );
  if (glslMatch) {
    pushSnippet({
      kind: 'webgl-shader',
      label: 'WebGL / GLSL Shader Excerpt',
      summary: 'Detected GPU shader uniforms and output stage for 3D/visual reference',
      codeExcerpt: glslMatch[0].replace(/\s+/g, ' ').trim().slice(0, 340),
    });
  } else if (signals.has('webgl-context') || signals.has('three-scene')) {
    const threeHint = combinedJs.match(
      /(?:PerspectiveCamera|WebGLRenderer|ShaderMaterial)\([^)]{0,120}\)/
    );
    const glCtxHint = combinedJs.match(
      /[a-zA-Z0-9_$.]+\.getContext\(\s*['"]webgl2?['"][^)]{0,60}\)/
    );
    pushSnippet({
      kind: 'webgl-shader',
      label: 'WebGL / 3D Engine Pipeline',
      summary: 'Detected interactive WebGL / 3D rendering loop',
      codeExcerpt: threeHint
        ? threeHint[0].replace(/\s+/g, ' ').trim()
        : glCtxHint
          ? `// WebGL context bootstrap detected\n${glCtxHint[0].replace(/\s+/g, ' ').trim()}`
          : '// WebGL / 3D viewport pipeline detected in loaded scripts',
    });
  }

  // 7. Canvas 2D / Exponential Damping / Bezier physics blueprint (up to 1)
  const canvasPrimitivesFound: string[] = [];
  if (/\bbezierCurveTo\b|\bquadraticCurveTo\b/.test(combinedJs)) {
    canvasPrimitivesFound.push('cubic/quadratic Bezier path interpolation');
  }
  if (/\bsetLineDash\b|\blineDashOffset\b/.test(combinedJs)) {
    canvasPrimitivesFound.push('animated dashed flow packets (`setLineDash` + `lineDashOffset`)');
  }
  if (/Math\.exp\(/.test(combinedJs)) {
    canvasPrimitivesFound.push('frame-rate-independent exponential damping (`1 - Math.exp(-lambda * dt)`)');
  }
  if (canvasPrimitivesFound.length > 0) {
    const expSnippet = combinedJs.match(/Math\.exp\([^)]{1,60}\)/)?.[0];
    pushSnippet({
      kind: 'canvas-2d-routine',
      label: 'Canvas 2D & Scroll Physics Routine',
      summary: canvasPrimitivesFound.join(' + '),
      codeExcerpt: expSnippet
        ? `// Physics & Canvas primitives: ${canvasPrimitivesFound.join('; ')}\n// Damping kernel sample: ${expSnippet}`
        : `// Canvas 2D primitives: ${canvasPrimitivesFound.join('; ')}`,
    });
  }

  return {
    webglAnd3dSignals: [...signals],
    implementationSnippets: snippets,
  };
}

/**
 * Pure structural fingerprinting of loaded CSS/JS assets: extracts animation physics
 * tokens (`@property`, `linear()` springs, `@keyframes`, `light-dark()`, `superellipse`,
 * variable font axes, 3D/WebGL signals, and bounded reference implementation blueprints)
 * without copying full third-party source files.
 */
function analyzeLoadedAssetMotion(
  cssTexts: readonly string[],
  jsTexts: readonly string[],
  fixedRails: readonly string[],
  runtimeGpuData?: RawRuntimeGpuProbeData,
  external3dAssets: readonly string[] = [],
  domMicroCraft?: DomMicroCraftSnapshot
): ResourceMotionFingerprint {
  const combinedCss = cssTexts.join('\n');
  const combinedJs = jsTexts.join('\n');

  const propSet = new Set<string>();
  for (const m of combinedCss.matchAll(/@property\s+(--[a-zA-Z0-9_-]+)/g)) {
    if (m[1]) propSet.add(m[1]);
  }

  const springSet = new Set<string>();
  for (const m of combinedCss.matchAll(
    /(?<![a-zA-Z0-9_-])linear\(([^;{}()]{10,260})\)/g
  )) {
    const args = m[1] ?? '';
    if (args.includes(',')) {
      const cleaned = m[0].replace(/\s+/g, ' ').trim();
      springSet.add(cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned);
      if (springSet.size >= 4) break;
    }
  }

  const keyframeSet = new Set<string>();
  for (const m of combinedCss.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)) {
    if (m[1]) keyframeSet.add(m[1]);
  }

  const axisSet = new Set<string>();
  for (const m of `${combinedCss}\n${combinedJs}`.matchAll(
    /['"]([A-Z]{4})['"]\s+(?:[\d.]|var\()/g
  )) {
    if (m[1]) axisSet.add(m[1]);
  }
  for (const m of combinedCss.matchAll(/\b(ROND|opsz|wght|wdth|slnt|GRAD)\b/g)) {
    if (m[1]) axisSet.add(m[1]);
  }

  const engines = new Set<string>();
  if (/\brequestAnimationFrame\b/.test(combinedJs)) engines.add('vanilla-raf');
  if (/animation-timeline\s*:\s*(?:scroll|view)\(/i.test(combinedCss)) {
    engines.add('css-scroll-timeline');
  }
  if (/\bScrollTrigger\b|\bgsap\b/i.test(combinedJs)) engines.add('gsap');
  if (/framer-motion|useScroll|useTransform/.test(combinedJs)) {
    engines.add('framer-motion');
  }
  if (/\bTHREE\b|WebGLRenderer|ShaderMaterial/.test(combinedJs)) {
    engines.add('three-webgl');
  }
  if (/\bLenis\b/.test(combinedJs)) engines.add('lenis');
  if (/\blottie\b/i.test(combinedJs)) engines.add('lottie');
  if (engines.size === 0 && (keyframeSet.size > 0 || springSet.size > 0)) {
    engines.add('css-transitions');
  }

  const primitives = new Set<string>();
  const primitiveChecks: ReadonlyArray<[string, RegExp]> = [
    ['canvas-bezier', /\bbezierCurveTo\b|\bquadraticCurveTo\b/],
    ['canvas-dashed-flow', /\bsetLineDash\b|\blineDashOffset\b/],
    ['clip-path-portal', /clip-path\s*:\s*circle\(|clipPath/i],
    ['preserve-3d-stack', /transform-style\s*:\s*preserve-3d/i],
    ['perspective-3d', /\bperspective\s*:/i],
    ['font-variation-scrub', /font-variation-settings|fontVariationSettings/],
    ['color-mix-tonal', /color-mix\(/i],
    ['exponential-damping', /Math\.exp\(/],
    ['svg-dash-flow', /stroke-dasharray|stroke-dashoffset/i],
    ['backdrop-blur', /backdrop-filter\s*:\s*blur\(/i],
  ];
  const allText = `${combinedCss}\n${combinedJs}`;
  for (const [label, re] of primitiveChecks) {
    if (re.test(allText)) primitives.add(label);
  }

  const { webglAnd3dSignals, implementationSnippets } =
    extractImplementationSnippets(combinedCss, combinedJs);

  const { runtimeGpuCapture, gpuSnippets, gpuSignals, gpuEngines } =
    buildRuntimeGpuSummaryAndSnippets(runtimeGpuData, external3dAssets);

  for (const eng of gpuEngines) engines.add(eng);
  const mergedSignals = [...new Set([...webglAnd3dSignals, ...gpuSignals])];

  // Real runtime-intercepted GPU shaders replace generic static placeholder snippets
  const filteredStaticSnippets =
    gpuSnippets.length > 0
      ? implementationSnippets.filter((s) => s.kind !== 'webgl-shader')
      : implementationSnippets;
  const mergedSnippets = [...gpuSnippets, ...filteredStaticSnippets].slice(0, 10);
  const microCraftDna = extractMicroCraftDna(combinedCss, combinedJs, domMicroCraft);

  return {
    cssRegisteredProperties: [...propSet].slice(0, 16),
    springLinearCurves: [...springSet],
    keyframeNames: [...keyframeSet].slice(0, 16),
    usesLightDark: /light-dark\(/i.test(combinedCss),
    usesCornerShapeSuperellipse: /corner-shape\s*:\s*superellipse/i.test(combinedCss),
    variableFontAxes: [...axisSet].slice(0, 8),
    detectedEngines: [...engines],
    renderingPrimitives: [...primitives],
    fixedNavigationRails: [...new Set(fixedRails)].slice(0, 6),
    ...(mergedSignals.length > 0 ? { webglAnd3dSignals: mergedSignals } : {}),
    ...(mergedSnippets.length > 0 ? { implementationSnippets: mergedSnippets } : {}),
    ...(runtimeGpuCapture ? { runtimeGpuCapture } : {}),
    ...(microCraftDna ? { microCraftDna } : {}),
  };
}

export function isWebpageMoodboardUrl(input: string): boolean {
  const trimmed = input.trim();
  return (
    /^https?:\/\//i.test(trimmed) ||
    /^file:\/\/.+\.html?(?:[?#].*)?$/i.test(trimmed)
  );
}

async function captureWebpageReference(
  url: string,
  options?: MoodboardExtractOptions
): Promise<{ pngBuffer: Buffer; webpageLayoutDna: WebpageLayoutDna }> {
  const viewport =
    options?.viewport ??
    (options?.device === 'mobile'
      ? { width: 375, height: 812 }
      : { width: 1440, height: 900 });
  const timeoutMs = options?.timeoutMs ?? 20_000;
  const browser = await launchIngestorChromium();
  try {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
    });
    try {
      const page = await context.newPage();

      const extractChoreography = options?.extractChoreography ?? true;
      const capturedCssTexts: string[] = [];
      const capturedJsTexts: string[] = [];
      const external3dAssets: string[] = [];
      const pendingAssetReads: Promise<void>[] = [];

      if (extractChoreography) {
        await page.addInitScript(RUNTIME_GPU_INIT_SCRIPT);
        page.on('response', (res) => {
          const status = res.status();
          if (status < 200 || status >= 300) return;
          const ct = (res.headers()['content-type'] ?? '').toLowerCase();
          const rawUrl = res.url();

          // Sniff 3D meshes / HDRI / KTX2 / Rive / Lottie / 3D-WASM without buffering binary bodies
          if (external3dAssets.length < 16) {
            const asset3d = classifyExternal3dAsset(rawUrl, ct);
            if (asset3d && !external3dAssets.includes(asset3d)) {
              external3dAssets.push(asset3d);
            }
          }

          if (pendingAssetReads.length >= 16) return;
          const resUrl = rawUrl.toLowerCase();
          const isCss = ct.includes('text/css') || /\.css(?:$|\?)/.test(resUrl);
          const isJs =
            ct.includes('javascript') || /\.(?:m?js)(?:$|\?)/.test(resUrl);
          if (!isCss && !isJs) return;
          pendingAssetReads.push(
            res
              .text()
              .then((txt) => {
                if (!txt || txt.length > 350_000) return;
                if (isCss && capturedCssTexts.length < 10) {
                  capturedCssTexts.push(txt);
                } else if (isJs && capturedJsTexts.length < 10) {
                  capturedJsTexts.push(txt);
                }
              })
              .catch(() => undefined)
          );
        });
      }

      await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
      // Best-effort settle for async web fonts / imagery without stalling 20s on streaming analytics
      await page
        .waitForLoadState('networkidle', {
          timeout: Math.min(3_000, timeoutMs),
        })
        .catch(() => undefined);
      if (pendingAssetReads.length > 0) {
        const assetReadTimeoutMs = Math.min(2_500, timeoutMs);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            Promise.allSettled(pendingAssetReads),
            new Promise<void>((resolveTimer) => {
              timer = setTimeout(resolveTimer, assetReadTimeoutMs);
              timer.unref?.();
            }),
          ]);
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
      }

      const rawDna = await page.evaluate((vp) => {
        if (!document.body) {
          return {
            viewportPt: { width: vp.width, height: vp.height },
            layoutArchetype: vp.width <= 540 ? 'mobile-tab-app' : 'card-feed',
            hasSidebar: false,
            hasTopNav: false,
            hasBottomTabBar: false,
            maxGridColumns: 1,
            surfaceStyle: 'flat-minimal',
            sectionSummary: [
              `Single-column flat-minimal flow (${vp.width}x${vp.height})`,
            ],
          };
        }

        const isVisible = (el: Element): boolean => {
          const cs = window.getComputedStyle(el);
          if (
            cs.display === 'none' ||
            cs.visibility === 'hidden' ||
            parseFloat(cs.opacity) === 0
          ) {
            return false;
          }
          const r = el.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.height > 0 &&
            r.right > 0 &&
            r.left < vp.width &&
            r.bottom > 0 &&
            r.top < vp.height
          );
        };

        const median = (nums: number[]): number | undefined => {
          if (nums.length === 0) return undefined;
          const sorted = [...nums].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          return sorted.length % 2 === 0
            ? Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 10) / 10
            : Math.round(sorted[mid]! * 10) / 10;
        };

        const allEls = Array.from(document.body.querySelectorAll('*')).filter(
          (el) => el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' && isVisible(el)
        );

        let hasSidebar = false;
        let sidebarWidthPx = 0;
        let hasTopNav = false;
        let hasBottomTabBar = false;
        let maxGridColumns = 1;

        for (const el of allEls) {
          const r = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);

          if (
            !hasSidebar &&
            vp.width >= 768 &&
            r.left >= -8 &&
            r.width >= 56 &&
            r.width <= vp.width * 0.34 &&
            ((el.matches('aside, nav, [class*="sidebar" i], [class*="rail" i]') &&
              r.height >= vp.height * 0.48) ||
              (r.left <= 24 && r.top >= -8 && r.top <= 96 && r.height >= vp.height * 0.65))
          ) {
            hasSidebar = true;
            sidebarWidthPx = Math.round(r.width);
          }

          if (
            !hasTopNav &&
            el.matches('header, nav, [role="banner"], [class*="navbar" i], [class*="topbar" i]') &&
            r.top >= -8 &&
            r.top <= 48 &&
            r.height >= 32 &&
            r.height <= 128 &&
            r.width >= vp.width * 0.5
          ) {
            hasTopNav = true;
          }

          if (
            !hasBottomTabBar &&
            cs.position === 'fixed' &&
            r.top >= vp.height * 0.65 &&
            r.bottom <= vp.height + 16 &&
            r.height >= 40 &&
            r.height <= 120 &&
            r.width >= vp.width * 0.5
          ) {
            hasBottomTabBar = true;
          }

          if (cs.display === 'grid' || cs.display === 'inline-grid') {
            const cols = cs.gridTemplateColumns
              .split(/\s+/)
              .filter((tok) => tok && tok !== 'none').length;
            if (cols >= 2 && cols <= 12) {
              maxGridColumns = Math.max(maxGridColumns, cols);
            }
          } else if (
            (cs.display === 'flex' || cs.display === 'inline-flex') &&
            cs.flexDirection.startsWith('row')
          ) {
            const flowKids = Array.from(el.children).filter((ch) => {
              if (!isVisible(ch)) return false;
              const kr = ch.getBoundingClientRect();
              return kr.width >= 100 && kr.height >= 60;
            });
            if (flowKids.length >= 2 && flowKids.length <= 6) {
              const firstTop = flowKids[0]!.getBoundingClientRect().top;
              const sameRow = flowKids.filter(
                (ch) => Math.abs(ch.getBoundingClientRect().top - firstTop) <= 24
              ).length;
              if (sameRow >= 2) {
                maxGridColumns = Math.max(maxGridColumns, sameRow);
              }
            }
          }
        }

        // Typography sampling
        const bodyCs = window.getComputedStyle(document.body);
        const bodyFontFamily = bodyCs.fontFamily?.trim() || undefined;
        let bodySizePx = parseFloat(bodyCs.fontSize) || undefined;
        const firstP = allEls.find((el) => el.matches('p') && (el.textContent ?? '').trim().length >= 16);
        if (firstP) {
          const pSize = parseFloat(window.getComputedStyle(firstP).fontSize);
          if (Number.isFinite(pSize) && pSize >= 10 && pSize <= 32) {
            bodySizePx = Math.round(pSize * 10) / 10;
          }
        }

        let headingFontFamily: string | undefined;
        let headingSizePx: number | undefined;
        const headings = allEls.filter(
          (el) => el.matches('h1, h2') && (el.textContent ?? '').trim().length > 0
        );
        for (const h of headings) {
          const hcs = window.getComputedStyle(h);
          const sz = parseFloat(hcs.fontSize);
          if (Number.isFinite(sz) && sz > (headingSizePx ?? 0)) {
            headingSizePx = Math.round(sz * 10) / 10;
            headingFontFamily = hcs.fontFamily?.trim() || headingFontFamily;
          }
        }

        // Radius & surface style sampling
        const cardRadii: number[] = [];
        const buttonRadii: number[] = [];
        let borderCount = 0;
        let shadowCount = 0;

        for (const el of allEls) {
          const cs = window.getComputedStyle(el);
          const rad = parseFloat(cs.borderTopLeftRadius);
          if (el.matches('button, a[class*="btn" i], a[class*="cta" i], [role="button"]')) {
            if (Number.isFinite(rad) && rad >= 0) {
              buttonRadii.push(Math.min(rad, 999));
            }
            continue;
          }
          const r = el.getBoundingClientRect();
          const isCardLike =
            el.matches('article, section, [class*="card" i], [class*="panel" i], [class*="tile" i]') &&
            r.width >= 120 &&
            r.height >= 64 &&
            r.width <= vp.width * 0.96;
          if (isCardLike) {
            if (Number.isFinite(rad) && rad >= 0 && rad <= 64) {
              cardRadii.push(rad);
            }
            const bw = parseFloat(cs.borderTopWidth) || 0;
            if (bw >= 0.5 && cs.borderTopStyle !== 'none' && cs.borderTopColor !== 'rgba(0, 0, 0, 0)') {
              borderCount += 1;
            }
            if (cs.boxShadow && cs.boxShadow !== 'none') {
              shadowCount += 1;
            }
          }
        }

        const medianCardRadiusPx = median(cardRadii);
        const medianButtonRadiusPx = median(buttonRadii);
        const surfaceStyle: 'crisp-borders' | 'soft-shadows' | 'flat-minimal' =
          shadowCount > borderCount && shadowCount > 0
            ? 'soft-shadows'
            : borderCount > 0
              ? 'crisp-borders'
              : 'flat-minimal';

        let layoutArchetype:
          | 'sidebar-dashboard'
          | 'landing-sections'
          | 'mobile-tab-app'
          | 'split-workspace'
          | 'card-feed';
        if (vp.width <= 540 || hasBottomTabBar) {
          layoutArchetype = 'mobile-tab-app';
        } else if (hasSidebar) {
          layoutArchetype = 'sidebar-dashboard';
        } else if (maxGridColumns === 2 && !hasTopNav) {
          layoutArchetype = 'split-workspace';
        } else if ((headingSizePx ?? 0) >= 34 && vp.width >= 960) {
          layoutArchetype = 'landing-sections';
        } else {
          layoutArchetype = 'card-feed';
        }

        const sectionSummary: string[] = [];
        if (hasSidebar) {
          sectionSummary.push(`Sidebar navigation (~${sidebarWidthPx}px wide)`);
        }
        if (hasTopNav) {
          sectionSummary.push('Top header / navigation bar');
        }
        if (hasBottomTabBar) {
          sectionSummary.push('Fixed bottom tab / action bar');
        }
        if (maxGridColumns >= 2) {
          sectionSummary.push(`Up to ${maxGridColumns}-column responsive grid`);
        }
        if (headingSizePx && bodySizePx) {
          sectionSummary.push(`Typography scale: H1 ~${headingSizePx}px / body ~${bodySizePx}px`);
        }
        if (medianCardRadiusPx !== undefined) {
          sectionSummary.push(`Surface craft: ${surfaceStyle}, median card radius ~${medianCardRadiusPx}px`);
        }
        if (sectionSummary.length === 0) {
          sectionSummary.push(`Single-column ${surfaceStyle} flow (${vp.width}x${vp.height})`);
        }

        let maxCardRadiusPx = 0;
        let hasMeasuredCardRadius = false;
        let thickBorderCount = 0;
        let accentPaintedArea = 0;
        const viewportArea = Math.max(1, vp.width * vp.height);
        const cardEls: Element[] = [];
        const paintedAccentEls = new Set<Element>();
        let colorCtx: CanvasRenderingContext2D | null = null;
        const parseCssRgba = (raw: string | null | undefined) => {
          if (!raw || raw === 'transparent') return null;
          const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(raw);
          if (m) {
            return {
              r: Number(m[1]),
              g: Number(m[2]),
              b: Number(m[3]),
              a: m[4] !== undefined ? Number(m[4]) : 1,
            };
          }
          try {
            if (!colorCtx) {
              const c = document.createElement('canvas');
              c.width = 1;
              c.height = 1;
              colorCtx = c.getContext('2d', { willReadFrequently: true });
            }
            if (!colorCtx) return null;
            colorCtx.clearRect(0, 0, 1, 1);
            colorCtx.fillStyle = 'rgba(0, 0, 0, 0)';
            colorCtx.fillStyle = raw;
            colorCtx.fillRect(0, 0, 1, 1);
            const d = colorCtx.getImageData(0, 0, 1, 1).data;
            return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 };
          } catch {
            return null;
          }
        };

        const allBodyEls = Array.from(document.querySelectorAll('body *')).slice(0, 500);
        for (const el of allBodyEls) {
          const cs = getComputedStyle(el);
          if (
            cs.display === 'none' ||
            cs.visibility === 'hidden' ||
            Number.parseFloat(cs.opacity) <= 0.05
          ) {
            continue;
          }
          const r = el.getBoundingClientRect();
          if (r.width < 24 || r.height < 24) continue;
          const rad = parseFloat(cs.borderTopLeftRadius) || 0;
          const halfMin = Math.min(r.width, r.height) * 0.45;
          if (rad < halfMin && rad <= 64) {
            hasMeasuredCardRadius = true;
            if (rad > maxCardRadiusPx) maxCardRadiusPx = Math.round(rad);
          }
          const hasVisibleSide = (w: number, style: string, color: string): boolean => {
            if (w < 0.5 || style === 'none' || style === 'hidden') return false;
            const parsed = parseCssRgba(color);
            return parsed ? parsed.a >= 0.06 : true;
          };
          const bwTop = parseFloat(cs.borderTopWidth) || 0;
          const bwRight = parseFloat(cs.borderRightWidth) || 0;
          const bwBottom = parseFloat(cs.borderBottomWidth) || 0;
          const bwLeft = parseFloat(cs.borderLeftWidth) || 0;
          const hasBoxBorder =
            (hasVisibleSide(bwTop, cs.borderTopStyle, cs.borderTopColor) ||
              hasVisibleSide(bwBottom, cs.borderBottomStyle, cs.borderBottomColor)) &&
            (hasVisibleSide(bwLeft, cs.borderLeftStyle, cs.borderLeftColor) ||
              hasVisibleSide(bwRight, cs.borderRightStyle, cs.borderRightColor));
          if (bwTop >= 2 && hasBoxBorder) thickBorderCount += 1;

          if (r.width >= 110 && r.height >= 48 && r.width < vp.width * 0.98) {
            const hasS = Boolean(cs.boxShadow && cs.boxShadow !== 'none');
            if (hasBoxBorder || hasS) cardEls.push(el);
          }

          if (!el.matches('img, svg, video, canvas') && !el.closest('svg')) {
            let ancestorCounted = false;
            let p = el.parentElement;
            while (p) {
              if (paintedAccentEls.has(p)) {
                ancestorCounted = true;
                break;
              }
              p = p.parentElement;
            }
            if (!ancestorCounted) {
              const bg = parseCssRgba(cs.backgroundColor);
              if (bg && bg.a >= 0.35) {
                const rn = bg.r / 255;
                const gn = bg.g / 255;
                const bn = bg.b / 255;
                const mx = Math.max(rn, gn, bn);
                const mn = Math.min(rn, gn, bn);
                const sat = mx === 0 ? 0 : (mx - mn) / mx;
                if (sat >= 0.34) {
                  const ix = Math.max(0, Math.min(vp.width, r.right) - Math.max(0, r.left));
                  const iy = Math.max(0, Math.min(vp.height, r.bottom) - Math.max(0, r.top));
                  if (ix * iy >= 64) {
                    paintedAccentEls.add(el);
                    accentPaintedArea += ix * iy;
                  }
                }
              }
            }
          }
        }
        const cardSet = new Set(cardEls);
        let maxNesting = 0;
        for (const c of cardSet) {
          let depth = 1;
          let p = c.parentElement;
          while (p) {
            if (cardSet.has(p)) depth += 1;
            p = p.parentElement;
          }
          if (depth > maxNesting) maxNesting = depth;
        }
        const accentPct = Math.min(60, Math.max(6, Math.round((accentPaintedArea / viewportArea) * 100) + 4));
        const observedRatio =
          headingSizePx && bodySizePx && bodySizePx > 0
            ? Number(Math.max(1.3, Math.min(3.5, headingSizePx / bodySizePx)).toFixed(2))
            : 1.75;
        const effectiveRadius =
          medianCardRadiusPx !== undefined
            ? medianCardRadiusPx
            : hasMeasuredCardRadius
              ? maxCardRadiusPx
              : 12;
        const inferredGeometry: AestheticProfile['geometryGrammar'] =
          effectiveRadius <= 4
            ? 'sharp-swiss'
            : effectiveRadius <= 12
              ? 'precision-crisp'
              : effectiveRadius <= 24
                ? 'tactile-soft'
                : 'organic-pill';
        const inferredSurface: AestheticProfile['surfaceCraft'] =
          thickBorderCount >= 3
            ? 'brutalist-ink'
            : surfaceStyle === 'soft-shadows'
              ? 'tactile-layered'
              : surfaceStyle === 'crisp-borders'
                ? 'hairline-precision'
                : 'borderless-tonal';
        const inferredDensity: AestheticProfile['density'] =
          observedRatio >= 2.2 && !hasSidebar
            ? 'editorial'
            : hasSidebar || maxGridColumns >= 4
              ? 'compact'
              : surfaceStyle === 'flat-minimal'
                ? 'airy'
                : 'balanced';
        const inferredColorStrategy: AestheticProfile['colorStrategy'] =
          accentPct <= 10
            ? 'monochrome-90-9-1'
            : thickBorderCount >= 3
              ? 'high-contrast-swiss'
              : 'chromatic-accent';
        const inferredMaxRadiusPt = Math.min(
          48,
          Math.max(0, Math.round(hasMeasuredCardRadius ? maxCardRadiusPx : effectiveRadius))
        );

        const inferredAesthetic: AestheticProfile = {
          presetId: 'reference-inferred',
          density: inferredDensity,
          surfaceCraft: inferredSurface,
          colorStrategy: inferredColorStrategy,
          geometryGrammar: inferredGeometry,
          maxAccentAreaPct: Math.min(45, Math.max(6, accentPct)),
          maxCardNestingDepth: Math.max(1, Math.min(2, maxNesting || 1)),
          minDisplayToBodyRatio: Number(Math.max(1.4, Math.min(2.6, observedRatio * 0.88)).toFixed(2)),
          displayTrackingEm: observedRatio >= 2.0 ? -0.03 : -0.015,
          requireTabularNums: true,
          maxRadiusPt: inferredMaxRadiusPt,
          forbidUniformCardWall: inferredDensity === 'editorial' || inferredDensity === 'airy',
          bannedPatterns: ['gradient-glow-blobs', 'emoji-as-ui-icon', 'nested-bordered-cards'],
        };

        return {
          viewportPt: { width: vp.width, height: vp.height },
          layoutArchetype,
          hasSidebar,
          hasTopNav,
          hasBottomTabBar,
          maxGridColumns,
          ...(headingFontFamily ? { headingFontFamily } : {}),
          ...(bodyFontFamily ? { bodyFontFamily } : {}),
          ...(headingSizePx ? { headingSizePx } : {}),
          ...(bodySizePx ? { bodySizePx } : {}),
          ...(medianCardRadiusPx !== undefined ? { medianCardRadiusPx } : {}),
          ...(medianButtonRadiusPx !== undefined ? { medianButtonRadiusPx } : {}),
          surfaceStyle,
          sectionSummary,
          inferredAesthetic,
        };
      }, viewport);

      // Capture first-fold hero screenshot at scrollY = 0 BEFORE scroll choreography probing
      const pngBuffer = await page.screenshot({ type: 'png', fullPage: false });
      if (options?.capturePath) {
        const absCapture = resolve(options.capturePath);
        mkdirSync(dirname(absCapture), { recursive: true });
        writeFileSync(absCapture, pngBuffer);
      }

      let choreographyDna: ScrollChoreographyDna | undefined;
      if (extractChoreography) {
        try {
          const runtimeProbe = await page.evaluate(async (vp) => {
          const inlineCss: string[] = [];
          for (const styleEl of Array.from(document.querySelectorAll('style'))) {
            if (styleEl.textContent) inlineCss.push(styleEl.textContent);
          }
          for (const el of Array.from(document.querySelectorAll('[style]'))) {
            const st = el.getAttribute('style');
            if (st && /font-variation-settings|clip-path|transform|linear\(|superellipse/i.test(st)) {
              inlineCss.push(st);
            }
          }
          for (const linkEl of Array.from(document.querySelectorAll('link[rel="stylesheet"][href]'))) {
            const href = linkEl.getAttribute('href') ?? '';
            if (href.includes('fonts.googleapis.com')) {
              inlineCss.push(href);
            }
          }
          const inlineJs: string[] = [];
          for (const scriptEl of Array.from(document.querySelectorAll('script'))) {
            if (!scriptEl.src && scriptEl.textContent) {
              inlineJs.push(scriptEl.textContent);
            }
          }

          const docHeight = Math.max(
            vp.height,
            document.documentElement.scrollHeight,
            document.body?.scrollHeight ?? vp.height
          );
          const scrollHeightRatio = Math.round((docHeight / vp.height) * 100) / 100;

          const describeEl = (el: Element): string => {
            const tag = el.tagName.toLowerCase();
            if (el.id) return `${tag}#${el.id}`;
            const cls =
              typeof el.className === 'string'
                ? el.className
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('.')
                : '';
            return cls ? `${tag}.${cls}` : tag;
          };

          // Detect fixed top/bottom navigation rails or chapter rulers
          const fixedRails: string[] = [];
          for (const el of Array.from(document.querySelectorAll('header, nav, [class*="rail"], [class*="top"]'))) {
            const cs = window.getComputedStyle(el);
            if (cs.position !== 'fixed') continue;
            const r = el.getBoundingClientRect();
            if (r.width < vp.width * 0.4 || r.height < 20 || r.height > 140) continue;
            const edge = r.top <= 40 ? 'fixed-top' : r.bottom >= vp.height - 40 ? 'fixed-bottom' : 'fixed-floating';
            const hasSvg = el.querySelector('svg') !== null;
            fixedRails.push(`${edge}:${describeEl(el)}${hasSvg ? '(svg)' : ''}`);
          }

          // Identify sticky scroll tracks whose parent container spans > 1.15 viewports
          interface CandidateTrack {
            trackEl: HTMLElement;
            stickyEl: HTMLElement;
            selector: string;
            id?: string;
            top: number;
            height: number;
          }
          const seenTracks = new Set<HTMLElement>();
          const candidates: CandidateTrack[] = [];

          for (const el of Array.from(document.querySelectorAll('*'))) {
            if (!(el instanceof HTMLElement)) continue;
            const cs = window.getComputedStyle(el);
            if (cs.position !== 'sticky') continue;
            const parent = el.parentElement;
            if (!parent || seenTracks.has(parent)) continue;
            if (parent.offsetHeight < vp.height * 1.15) continue;
            seenTracks.add(parent);
            const rect = parent.getBoundingClientRect();
            const absTop = rect.top + window.scrollY;
            candidates.push({
              trackEl: parent,
              stickyEl: el,
              selector: describeEl(parent),
              ...(parent.id ? { id: parent.id } : {}),
              top: absTop,
              height: parent.offsetHeight,
            });
            if (candidates.length >= 8) break;
          }

          // Wait 6 animation frames (~100ms) so exponentially-damped (Math.exp) scrub animations settle visibly
          const waitRaf = async (frames = 6) => {
            for (let f = 0; f < frames; f++) {
              await new Promise<void>((r) => requestAnimationFrame(() => r()));
            }
          };

          const sampleCanvasSignature = (canvas: HTMLCanvasElement): string => {
            try {
              const tmp = document.createElement('canvas');
              tmp.width = 16;
              tmp.height = 16;
              const tctx = tmp.getContext('2d');
              if (!tctx || canvas.width === 0 || canvas.height === 0) return '';
              tctx.drawImage(canvas, 0, 0, 16, 16);
              const data = tctx.getImageData(0, 0, 16, 16).data;
              let hash = 0;
              for (let i = 0; i < data.length; i += 4) {
                hash = (hash * 31 + data[i]! + data[i + 1]! + data[i + 2]! + data[i + 3]!) | 0;
              }
              return String(hash);
            } catch {
              return '';
            }
          };

          // Prioritize motion-bearing descendants (preserve-3d, canvas, svg, clip-path, transform, inline --vars, cards)
          // instead of blindly slicing the first 48 DOM elements, which misses late-DOM 3D stacks & card decks.
          const selectTrackProbeNodes = (track: HTMLElement): Element[] => {
            const all = Array.from(track.querySelectorAll('*'));
            const priority: Element[] = [track];
            const fallback: Element[] = [];
            for (const n of all) {
              const tag = n.tagName.toUpperCase();
              if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'PATH' || tag === 'LINE') continue;
              const cs = window.getComputedStyle(n);
              const inlineStyle = n.getAttribute('style') ?? '';
              const isHot =
                tag === 'CANVAS' ||
                tag === 'SVG' ||
                cs.transformStyle === 'preserve-3d' ||
                cs.perspective !== 'none' ||
                cs.clipPath !== 'none' ||
                cs.transform !== 'none' ||
                cs.fontVariationSettings !== 'normal' ||
                cs.willChange !== 'auto' ||
                /--[a-z0-9_-]+\s*:/i.test(inlineStyle);
              if (isHot) {
                priority.push(n);
              } else {
                fallback.push(n);
              }
            }
            return [...priority, ...fallback].slice(0, 96);
          };

          const snapshotTrack = (track: HTMLElement, probeNodes: readonly Element[]) => {
            const styles = probeNodes.map((n) => {
              const cs = window.getComputedStyle(n);
              const inlineStyle = n.getAttribute('style') ?? '';
              return {
                transform: cs.transform,
                clipPath: cs.clipPath,
                opacity: cs.opacity,
                scale: cs.scale,
                fontVar: cs.fontVariationSettings,
                preserve3d: cs.transformStyle === 'preserve-3d',
                inlineVars: inlineStyle
                  .split(';')
                  .filter((s) => s.trim().startsWith('--'))
                  .join(';'),
              };
            });
            const canvas = track.querySelector('canvas');
            const canvasSig = canvas instanceof HTMLCanvasElement ? sampleCanvasSignature(canvas) : '';
            return { styles, canvasSig };
          };

          const tracks: StickyTrackDna[] = [];
          const maxDocScroll = Math.max(1, docHeight - vp.height);

          // Set up unified Ambient & Background Choreography Density collectors BEFORE scrolling
          // so sticky-track stops (3 stops/track @ 6 rAFs) AND the full-document sweep share one sample pool.
          const trackAmbient = docHeight > vp.height * 1.25;
          const svgPaths = trackAmbient
            ? Array.from(document.querySelectorAll('svg path')).slice(0, 180)
            : [];
          const pathDHistory = svgPaths.map(() => new Set<string>());

          const fixedBarEls = trackAmbient
            ? Array.from(
                document.querySelectorAll('header, nav, [class*="rail"], [class*="top"]')
              ).filter((el) => {
                const cs = window.getComputedStyle(el);
                if (cs.position !== 'fixed') return false;
                const r = el.getBoundingClientRect();
                return r.width >= vp.width * 0.35 && r.height >= 20 && r.height <= 140;
              })
            : [];

          const ambientTier1: Element[] = [];
          const ambientTier2: Element[] = [];
          const allMotionOther: Element[] = [];
          const splitLetterSpans: Element[] = [];
          if (trackAmbient) {
            const splitContainersSeen = new Set<Element>();
            const stickyLayerSet = new Set<Element>();
            for (const cand of candidates) {
              for (const child of Array.from(
                cand.stickyEl.querySelectorAll(':scope > *, :scope > * > *')
              ).slice(0, 18)) {
                stickyLayerSet.add(child);
              }
            }
            for (const el of Array.from(document.querySelectorAll('*'))) {
              const tag = el.tagName.toUpperCase();
              if (
                tag === 'SCRIPT' ||
                tag === 'STYLE' ||
                tag === 'META' ||
                tag === 'LINK' ||
                tag === 'PATH'
              ) {
                continue;
              }
              if (tag === 'SPAN' && el.parentElement && !splitContainersSeen.has(el.parentElement)) {
                const kids = Array.from(el.parentElement.children);
                const shortSpans = kids.filter(
                  (ch) =>
                    ch.tagName.toUpperCase() === 'SPAN' &&
                    (ch.textContent ?? '').trim().length <= 3
                );
                if (shortSpans.length >= 4 && shortSpans.length >= kids.length * 0.7) {
                  splitContainersSeen.add(el.parentElement);
                  for (const sp of shortSpans.slice(0, 24)) splitLetterSpans.push(sp);
                }
              }
              const inlineStyle = el.getAttribute('style') ?? '';
              const cls = el.getAttribute('class') ?? '';
              const cs = window.getComputedStyle(el);
              const isTier1 =
                tag === 'CANVAS' ||
                stickyLayerSet.has(el) ||
                cs.clipPath !== 'none' ||
                /\b(?:skin|skin-front|skin-over|portal|wipe|mask|clip)\b/i.test(cls) ||
                el.hasAttribute('data-skin');
              if (isTier1) {
                ambientTier1.push(el);
                continue;
              }
              const isTier2 =
                tag === 'SVG' ||
                cs.transform !== 'none' ||
                /--[a-z0-9_-]+\s*:/i.test(inlineStyle) ||
                /\b(?:halo|form|wave|edge)\b/i.test(cls) ||
                el.hasAttribute('data-form') ||
                el.hasAttribute('data-edge') ||
                el.hasAttribute('data-accent-step');
              if (isTier2) ambientTier2.push(el);
              else if (allMotionOther.length < 40) allMotionOther.push(el);
            }
          }

          const ambientNodes = [
            ...new Set([...ambientTier1, ...ambientTier2, ...allMotionOther]),
          ].slice(0, 180);
          const nodeSigHistory = ambientNodes.map(() => new Set<string>());
          const organicClipHistory = ambientNodes.map(() => new Set<string>());
          const letterSigHistory = splitLetterSpans.slice(0, 48).map(() => new Set<string>());
          const accentAttrSigs = new Set<string>();
          const accentColorSigs = new Set<string>();

          const recordAmbientSample = () => {
            if (!trackAmbient) return;
            for (let i = 0; i < svgPaths.length; i += 1) {
              const d = svgPaths[i]!.getAttribute('d') ?? '';
              if (d) pathDHistory[i]!.add(d);
            }
            for (let i = 0; i < ambientNodes.length; i += 1) {
              const el = ambientNodes[i]!;
              const cs = window.getComputedStyle(el);
              const inlineSt = el.getAttribute('style') ?? '';
              const inlineClip = el instanceof HTMLElement ? el.style.clipPath : '';
              const clipVal = (inlineClip || cs.clipPath || 'none').trim();
              const vars = inlineSt
                .split(';')
                .filter((s) => s.trim().startsWith('--'))
                .join(';');
              nodeSigHistory[i]!.add(`${cs.transform}|${cs.opacity}|${clipVal}|${vars}`);
              if (clipVal !== 'none') {
                organicClipHistory[i]!.add(clipVal);
              }
            }
            for (let i = 0; i < letterSigHistory.length; i += 1) {
              const sp = splitLetterSpans[i]!;
              const cs = window.getComputedStyle(sp);
              const inlineSt = sp.getAttribute('style') ?? '';
              letterSigHistory[i]!.add(`${cs.transform}|${inlineSt}`);
            }
            const attrParts = [document.documentElement.getAttribute('data-accent') ?? ''];
            const colorParts: string[] = [];
            for (const bar of fixedBarEls) {
              attrParts.push(bar.getAttribute('data-accent') ?? '');
              const bcs = window.getComputedStyle(bar);
              const pCol =
                bcs.getPropertyValue('--primary').trim() ||
                bcs.getPropertyValue('--accent').trim();
              if (pCol) colorParts.push(pCol);
            }
            const joinedAttr = attrParts.join('|');
            if (joinedAttr.replace(/\|/g, '').length > 0) accentAttrSigs.add(joinedAttr);
            const joinedColor = colorParts.join('|');
            if (joinedColor.replace(/\|/g, '').length > 0) accentColorSigs.add(joinedColor);
          };

          recordAmbientSample();

          for (const cand of candidates) {
            const span = Math.max(1, cand.height - vp.height);
            const probeFractions = [0.05, 0.48, 0.88];
            const probeNodes = selectTrackProbeNodes(cand.trackEl);
            const snapshots = [];

            for (const frac of probeFractions) {
              const targetY = Math.min(maxDocScroll, Math.max(0, cand.top + span * frac));
              window.scrollTo(0, targetY);
              await waitRaf(6);
              snapshots.push(snapshotTrack(cand.trackEl, probeNodes));
              recordAmbientSample();
            }

            const s0 = snapshots[0]!;
            const s1 = snapshots[1]!;
            const s2 = snapshots[2]!;

            let changedNodes = 0;
            let clipChanged = false;
            let transformChanged = false;
            let cssVarChanged = false;
            let fontVarChanged = false;
            let hasPreserve3d = false;

            const len = Math.min(s0.styles.length, s1.styles.length, s2.styles.length);
            for (let i = 0; i < len; i++) {
              const a = s0.styles[i]!;
              const b = s1.styles[i]!;
              const c = s2.styles[i]!;
              if (a.preserve3d || b.preserve3d || c.preserve3d) hasPreserve3d = true;
              const tDiff = a.transform !== b.transform || b.transform !== c.transform || a.scale !== b.scale || b.scale !== c.scale;
              const cpDiff = a.clipPath !== b.clipPath || b.clipPath !== c.clipPath;
              const vDiff = a.inlineVars !== b.inlineVars || b.inlineVars !== c.inlineVars;
              const fDiff = a.fontVar !== b.fontVar || b.fontVar !== c.fontVar;
              const opDiff = a.opacity !== b.opacity || b.opacity !== c.opacity;
              if (tDiff) transformChanged = true;
              if (cpDiff) clipChanged = true;
              if (vDiff) cssVarChanged = true;
              if (fDiff) fontVarChanged = true;
              if (tDiff || cpDiff || vDiff || fDiff || opDiff) changedNodes += 1;
            }

            const hasCanvas = cand.trackEl.querySelector('canvas') !== null;
            const hasSvg = cand.trackEl.querySelector('svg') !== null;
            const canvasChanged =
              hasCanvas &&
              Boolean(s0.canvasSig || s1.canvasSig || s2.canvasSig) &&
              (s0.canvasSig !== s1.canvasSig || s1.canvasSig !== s2.canvasSig);

            const patterns: ScrollChoreographyPattern[] = [];
            if (clipChanged) patterns.push('portal-clip-handoff');
            if (canvasChanged) patterns.push('canvas-continuous-scrub');
            if (transformChanged) patterns.push('continuous-transform-scrub');
            if (hasPreserve3d) patterns.push('3d-exploded-stack');
            if (cssVarChanged) patterns.push('css-var-scrub');
            if (fontVarChanged) patterns.push('variable-font-axis');

            const deltaScore = Math.min(
              1,
              Math.round(
                ((changedNodes / Math.max(1, Math.min(len, 12))) * 0.65 +
                  (canvasChanged ? 0.35 : 0) +
                  (clipChanged ? 0.25 : 0)) *
                  100
              ) / 100
            );

            tracks.push({
              selector: cand.selector,
              ...(cand.id ? { id: cand.id } : {}),
              trackHeightVh: Math.round((cand.height / vp.height) * 100) / 100,
              startScrollPct: Math.min(100, Math.max(0, Math.round((cand.top / docHeight) * 1000) / 10)),
              endScrollPct: Math.min(
                100,
                Math.max(0, Math.round(((cand.top + cand.height) / docHeight) * 1000) / 10)
              ),
              hasCanvas,
              hasSvg,
              detectedPatterns: patterns,
              sampledDeltaScore: deltaScore,
            });
          }

          // Capture fine-grained typography fullness & global corner-shape micro-craft snapshot
          const loadedFontFamilies: string[] = [];
          try {
            if (document.fonts) {
              const seenFonts = new Set<string>();
              for (const f of Array.from(document.fonts)) {
                if (f.status !== 'loaded') continue;
                const fam = f.family.replace(/^['"]|['"]$/g, '').trim();
                const entry = fam ? `${fam} (${f.weight})` : '';
                if (entry && !seenFonts.has(entry)) {
                  seenFonts.add(entry);
                  loadedFontFamilies.push(entry);
                  if (loadedFontFamilies.length >= 12) break;
                }
              }
            }
          } catch {
            // ignore FontFaceSet errors
          }

          const h1El = document.querySelector('h1');
          const h1Cs = h1El ? window.getComputedStyle(h1El) : null;
          const bodyCs = document.body ? window.getComputedStyle(document.body) : null;
          const parseWeight = (raw?: string): number | undefined => {
            if (!raw) return undefined;
            const n = parseInt(raw, 10);
            return Number.isFinite(n) && n >= 100 && n <= 1000 ? n : undefined;
          };
          const headingFontWeight = parseWeight(h1Cs?.fontWeight);
          const bodyFontWeight = parseWeight(bodyCs?.fontWeight);
          const h1SizePx = h1Cs ? parseFloat(h1Cs.fontSize) : NaN;
          const h1LsPx = h1Cs ? parseFloat(h1Cs.letterSpacing) : NaN;
          const headingLetterSpacingEm =
            Number.isFinite(h1SizePx) && h1SizePx > 0 && Number.isFinite(h1LsPx)
              ? Math.round((h1LsPx / h1SizePx) * 1000) / 1000
              : undefined;
          const bodySizePx = bodyCs ? parseFloat(bodyCs.fontSize) : NaN;
          const bodyLhPx = bodyCs ? parseFloat(bodyCs.lineHeight) : NaN;
          const rawBodyLhRatio =
            Number.isFinite(bodySizePx) &&
            bodySizePx > 0 &&
            Number.isFinite(bodyLhPx) &&
            bodyLhPx > 0
              ? Math.round((bodyLhPx / bodySizePx) * 100) / 100
              : undefined;
          const bodyLineHeightRatio =
            rawBodyLhRatio !== undefined && rawBodyLhRatio > 0 ? rawBodyLhRatio : undefined;
          const globalCornerShape =
            bodyCs?.getPropertyValue('corner-shape').trim() || undefined;

          // Complete full-document Ambient & Background Choreography Density sweep across 10 stops
          let ambientProbe: RawAmbientScrollProbe | undefined;
          if (trackAmbient) {
            const sweepStops = [0.02, 0.12, 0.22, 0.34, 0.46, 0.58, 0.70, 0.82, 0.91, 0.98];
            for (const frac of sweepStops) {
              const targetY = Math.min(maxDocScroll, Math.max(0, Math.round(maxDocScroll * frac)));
              window.scrollTo(0, targetY);
              await waitRaf(5);
              recordAmbientSample();
            }

            const animatedSvgPathCount = pathDHistory.filter((set) => set.size >= 2).length;
            const scrollMutatingElementCount = nodeSigHistory.filter((set) => set.size >= 2).length;
            const organicClipPathTransitions = organicClipHistory.filter((set) => {
              if (set.size < 2) return false;
              for (const val of set) {
                if (/^path\(/i.test(val)) return true;
              }
              return false;
            }).length;
            const crossChapterAccentShifts =
              accentAttrSigs.size > 1
                ? accentAttrSigs.size - 1
                : accentColorSigs.size > 1
                  ? Math.min(6, accentColorSigs.size - 1)
                  : 0;
            const staggeredLetterParallaxCount = letterSigHistory.filter(
              (set) => set.size >= 2
            ).length;

            ambientProbe = {
              animatedSvgPathCount,
              scrollMutatingElementCount,
              organicClipPathTransitions,
              crossChapterAccentShifts,
              staggeredLetterParallaxCount,
            };
          }

          window.scrollTo(0, 0);
          return {
            scrollHeightRatio,
            tracks,
            fixedRails,
            inlineCss,
            inlineJs,
            ...(ambientProbe ? { ambientProbe } : {}),
            domMicroCraft: {
              loadedFontFamilies,
              ...(headingFontWeight !== undefined ? { headingFontWeight } : {}),
              ...(bodyFontWeight !== undefined ? { bodyFontWeight } : {}),
              ...(headingLetterSpacingEm !== undefined ? { headingLetterSpacingEm } : {}),
              ...(bodyLineHeightRatio !== undefined ? { bodyLineHeightRatio } : {}),
              ...(globalCornerShape ? { globalCornerShape } : {}),
            },
          };
        }, viewport);

        const runtimeGpuData = await readRuntimeGpuProbe(page);
        const interactiveStates = await probeInteractiveStates(page, 1_800);
        const allJsTexts = [...capturedJsTexts, ...runtimeProbe.inlineJs];

        const resourceFingerprint = analyzeLoadedAssetMotion(
          [...capturedCssTexts, ...runtimeProbe.inlineCss],
          allJsTexts,
          runtimeProbe.fixedRails,
          runtimeGpuData,
          external3dAssets,
          runtimeProbe.domMicroCraft
        );
        const ambientMotionDensity = computeAmbientMotionDensity(
          runtimeProbe.ambientProbe,
          allJsTexts.join('\n')
        );

        const choreographySummary: string[] = [];
        choreographySummary.push(
          `Document scroll depth: ${runtimeProbe.scrollHeightRatio}x viewport height (${runtimeProbe.tracks.length} sticky choreography tracks)`
        );
        for (const tr of runtimeProbe.tracks) {
          const patStr =
            tr.detectedPatterns.length > 0
              ? tr.detectedPatterns.join(', ')
              : 'sticky-narrative';
          choreographySummary.push(
            `Track ${tr.selector} (${tr.trackHeightVh}vh, ${tr.startScrollPct}%..${tr.endScrollPct}%): ${patStr} [delta=${tr.sampledDeltaScore}]`
          );
        }
        if (resourceFingerprint.detectedEngines.length > 0) {
          choreographySummary.push(
            `Motion engines: ${resourceFingerprint.detectedEngines.join(', ')}`
          );
        }
        if (resourceFingerprint.cssRegisteredProperties.length > 0) {
          choreographySummary.push(
            `CSS Houdini @property tokens (${resourceFingerprint.cssRegisteredProperties.length}): ${resourceFingerprint.cssRegisteredProperties.slice(0, 6).join(', ')}`
          );
        }
        if (resourceFingerprint.renderingPrimitives.length > 0) {
          choreographySummary.push(
            `Rendering primitives: ${resourceFingerprint.renderingPrimitives.join(', ')}`
          );
        }
        if (resourceFingerprint.fixedNavigationRails.length > 0) {
          choreographySummary.push(
            `Fixed spatial chrome: ${resourceFingerprint.fixedNavigationRails.join(', ')}`
          );
        }
        if (resourceFingerprint.runtimeGpuCapture) {
          const gpu: RuntimeGpuCapture = resourceFingerprint.runtimeGpuCapture;
          if (gpu.shaderCount > 0 || gpu.contextKinds.length > 0) {
            const uniformNote =
              gpu.uniformNames.length > 0
                ? `, uniforms: ${gpu.uniformNames.slice(0, 8).join(', ')}`
                : '';
            choreographySummary.push(
              `Runtime GPU pipeline: ${gpu.contextKinds.join('/') || 'gpu'} (${gpu.shaderCount} shaders: ${gpu.vertexShadersCaptured} vert / ${gpu.fragmentShadersCaptured} frag${uniformNote})`
            );
          }
          if (gpu.external3dAssets.length > 0) {
            choreographySummary.push(
              `External 3D / runtime assets: ${gpu.external3dAssets.slice(0, 8).join(', ')}`
            );
          }
        }
        if (resourceFingerprint.microCraftDna) {
          const mc = resourceFingerprint.microCraftDna;
          const mcParts: string[] = [];
          if (mc.headingFontWeight !== undefined) {
            const lsPart =
              mc.headingLetterSpacingEm !== undefined
                ? `, tracking ${mc.headingLetterSpacingEm}em`
                : '';
            mcParts.push(`H1 weight ${mc.headingFontWeight}${lsPart}`);
          }
          if (mc.globalCornerShape || mc.superellipseValues.length > 0) {
            const compPart = mc.radiusCompensationFactor
              ? ` (${mc.radiusCompensationFactor}x radius comp)`
              : '';
            mcParts.push(
              `corners ${mc.globalCornerShape ?? mc.superellipseValues.slice(0, 2).join('/')}${compPart}`
            );
          }
          if (mc.dampingTimeConstantsMs.length > 0) {
            mcParts.push(`inertia tau=${mc.dampingTimeConstantsMs.join('/')}ms`);
          }
          if (mc.usesShapeMorphTransition) mcParts.push('M3 border-radius spring morph');
          if (mc.usesGaussianProximity) mcParts.push('Gaussian proximity falloff');
          if (mc.themeTransitionMs) mcParts.push(`tonal dissolve ${mc.themeTransitionMs}ms`);
          if (mcParts.length > 0) {
            choreographySummary.push(`Micro-Craft DNA: ${mcParts.join(' · ')}`);
          }
        }
        if (interactiveStates.length > 0) {
          const stateSummary = interactiveStates
            .slice(0, 5)
            .map((s) => {
              const animPart =
                s.waapiAnimations.length > 0 ? ` [${s.waapiAnimations[0]}]` : '';
              return `${s.kind} (${s.triggerSelector})${animPart}`;
            })
            .join('; ');
          choreographySummary.push(
            `Interactive state transitions (${interactiveStates.length}): ${stateSummary}`
          );
        }

        if (ambientMotionDensity && ambientMotionDensity.densityScore >= 20) {
          choreographySummary.push(
            `Background choreography density (${ambientMotionDensity.densityScore}/100): ${ambientMotionDensity.animatedSvgPathCount} animated SVG paths, ${ambientMotionDensity.scrollMutatingElementCount} mutating scroll layers, ${ambientMotionDensity.organicClipPathTransitions} organic clip-path wavefronts, ${ambientMotionDensity.crossChapterAccentShifts} cross-chapter accent shifts, ${ambientMotionDensity.staggeredLetterParallaxCount} staggered letter spans`
          );
        }

        choreographyDna = ScrollChoreographyDnaSchema.parse({
          scrollHeightRatio: runtimeProbe.scrollHeightRatio,
          stickyTracks: runtimeProbe.tracks,
          resourceFingerprint,
          choreographySummary,
          ...(interactiveStates.length > 0 ? { interactiveStates } : {}),
          ...(ambientMotionDensity ? { ambientMotionDensity } : {}),
        });
        } catch {
          // Non-fatal: static layout DNA & hero screenshot remain intact if choreography probing fails
          choreographyDna = undefined;
        }
      }

      const webpageLayoutDna = WebpageLayoutDnaSchema.parse({
        ...rawDna,
        ...('inferredAesthetic' in rawDna && rawDna.inferredAesthetic
          ? { inferredAesthetic: AestheticProfileSchema.parse(rawDna.inferredAesthetic) }
          : {}),
        ...(choreographyDna ? { choreographyDna } : {}),
      });
      return { pngBuffer, webpageLayoutDna };
    } finally {
      await context.close().catch(() => undefined);
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  count: number;
  hex: string;
  saturation: number;
  luminance: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbSaturation(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  if (max === 0) return 0;
  return (max - min) / max;
}

function rgbLuminance(r: number, g: number, b: number): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function rgbDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Mode 3 Core Extractor: Deterministically inspects a reference moodboard/inspiration
 * screenshot (`PNG`/`JPG`/`WEBP`) OR a live webpage URL (`https://...` / `http://...`,
 * captured above-the-fold in headless Chromium) via `sharp` to extract surface polarity,
 * canvas/card/ink balance, primary & secondary accent swatches, colorfulness score, and
 * recommended archetype/motion presets — zero external LLM API keys required.
 */
export async function extractMoodboardVisualSeed(
  imagePathOrUrl: string,
  options?: MoodboardExtractOptions
): Promise<MoodboardVisualSeed> {
  const trimmed = imagePathOrUrl.trim();
  let sharpInput: string | Buffer;
  let sourceLabel: string;
  let webpageLayoutDna: WebpageLayoutDna | undefined;

  if (isWebpageMoodboardUrl(trimmed)) {
    const captured = await captureWebpageReference(trimmed, options);
    sharpInput = captured.pngBuffer;
    webpageLayoutDna = captured.webpageLayoutDna;
    sourceLabel = options?.capturePath ? resolve(options.capturePath) : trimmed;
  } else {
    const absPath = resolve(trimmed);
    if (!existsSync(absPath)) {
      throw new Error(`Moodboard image not found: ${absPath}`);
    }
    sharpInput = absPath;
    sourceLabel = absPath;
  }

  const { data, info } = await sharp(sharpInput)
    .resize(96, 96, { fit: 'inside', withoutEnlargement: false })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const totalPixels = Math.max(1, info.width * info.height);
  const buckets = new Map<
    number,
    { sumR: number; sumG: number; sumB: number; count: number }
  >();

  let colorfulPixels = 0;

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    if (rgbSaturation(r, g, b) >= 0.22) {
      colorfulPixels += 1;
    }

    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.sumR += r;
      bucket.sumG += g;
      bucket.sumB += b;
      bucket.count += 1;
    } else {
      buckets.set(key, { sumR: r, sumG: g, sumB: b, count: 1 });
    }
  }

  const rawClusters: ColorCluster[] = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((b) => {
      const r = b.sumR / b.count;
      const g = b.sumG / b.count;
      const bl = b.sumB / b.count;
      return {
        r,
        g,
        b: bl,
        count: b.count,
        hex: rgbToHex(r, g, bl),
        saturation: rgbSaturation(r, g, bl),
        luminance: rgbLuminance(r, g, bl),
      };
    });

  // Merge perceptually adjacent buckets (RGB distance < 28) into crisp theme swatches
  const merged: ColorCluster[] = [];
  for (const cluster of rawClusters) {
    const existing = merged.find((m) => rgbDistance(m, cluster) < 28);
    if (existing) {
      const total = existing.count + cluster.count;
      existing.r = (existing.r * existing.count + cluster.r * cluster.count) / total;
      existing.g = (existing.g * existing.count + cluster.g * cluster.count) / total;
      existing.b = (existing.b * existing.count + cluster.b * cluster.count) / total;
      existing.count = total;
      existing.hex = rgbToHex(existing.r, existing.g, existing.b);
      existing.saturation = rgbSaturation(existing.r, existing.g, existing.b);
      existing.luminance = rgbLuminance(existing.r, existing.g, existing.b);
    } else if (merged.length < 24) {
      merged.push({ ...cluster });
    }
  }

  merged.sort((a, b) => b.count - a.count);

  const neutralClusters = merged.filter((c) => c.saturation < 0.22);
  const neutralWeight = neutralClusters.reduce((s, c) => s + c.count, 0);
  const weightedNeutralLum =
    neutralWeight > 0
      ? neutralClusters.reduce((s, c) => s + c.luminance * c.count, 0) / neutralWeight
      : merged.reduce((s, c) => s + c.luminance * c.count, 0) / totalPixels;

  const surfacePolarity: 'light' | 'dark' =
    weightedNeutralLum < 0.26 ? 'dark' : 'light';

  const lightCanvasCandidate = neutralClusters.find(
    (c) => c.luminance >= 0.72 && c.luminance <= 0.96
  );
  const darkCanvasCandidate = neutralClusters.find((c) => c.luminance <= 0.14);

  const suggestedCanvasHex =
    surfacePolarity === 'dark'
      ? (darkCanvasCandidate?.hex ?? '#0B0D12')
      : (lightCanvasCandidate?.hex ?? '#F3F5F8');

  const suggestedCardHex =
    surfacePolarity === 'dark'
      ? (neutralClusters.find(
          (c) =>
            c.luminance > 0.04 &&
            c.luminance <= 0.22 &&
            c.hex !== suggestedCanvasHex
        )?.hex ?? '#151923')
      : '#FFFFFF';

  const suggestedInkHex = surfacePolarity === 'dark' ? '#F3F4F6' : '#111215';

  // Pick chromatic accents ranked by saturation * sqrt(pixelShare)
  const accentCandidates = merged
    .filter(
      (c) =>
        c.saturation >= 0.2 &&
        c.luminance >= 0.08 &&
        c.luminance <= 0.86 &&
        c.count / totalPixels >= 0.004
    )
    .sort(
      (a, b) =>
        b.saturation * Math.sqrt(b.count) - a.saturation * Math.sqrt(a.count)
    );

  const primaryAccent = accentCandidates[0];
  const secondaryAccent = accentCandidates.find(
    (c) => primaryAccent && rgbDistance(c, primaryAccent) >= 55
  );

  const suggestedAccentHex =
    primaryAccent?.hex ??
    (surfacePolarity === 'dark' ? '#3B82F6' : '#0E7490');

  const extractedPaletteHexes = merged
    .slice(0, 8)
    .map((c) => c.hex)
    .filter((hex, idx, arr) => arr.indexOf(hex) === idx);
  if (extractedPaletteHexes.length === 0) {
    extractedPaletteHexes.push(suggestedCanvasHex, suggestedAccentHex);
  }

  const colorfulnessScore =
    Math.round(Math.min(1, Math.max(0, colorfulPixels / totalPixels)) * 1000) / 1000;

  // Recommend archetype & motion preset from extracted polarity & chromatic warmth
  const isWarmLight =
    surfacePolarity === 'light' &&
    lightCanvasCandidate !== undefined &&
    lightCanvasCandidate.r - lightCanvasCandidate.b >= 10 &&
    primaryAccent !== undefined &&
    primaryAccent.r > primaryAccent.b + 25;

  const recommendedArchetype: MoodboardVisualSeed['recommendedArchetype'] =
    surfacePolarity === 'dark'
      ? 'linear-craft'
      : isWarmLight
        ? 'editorial-warm'
        : 'apple-tactile';

  const recommendedMotionPreset: MoodboardVisualSeed['recommendedMotionPreset'] =
    recommendedArchetype === 'linear-craft'
      ? 'linear'
      : recommendedArchetype === 'editorial-warm'
        ? 'standard'
        : 'apple';

  return MoodboardVisualSeedSchema.parse({
    sourceImagePath: sourceLabel,
    surfacePolarity,
    suggestedCanvasHex,
    suggestedCardHex,
    suggestedAccentHex,
    ...(secondaryAccent ? { suggestedSecondaryAccentHex: secondaryAccent.hex } : {}),
    suggestedInkHex,
    extractedPaletteHexes,
    colorfulnessScore,
    recommendedArchetype,
    recommendedMotionPreset,
    ...(webpageLayoutDna ? { webpageLayoutDna } : {}),
  });
}
