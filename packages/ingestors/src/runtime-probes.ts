import type { Page } from 'playwright';
import {
  AmbientMotionDensitySchema,
  InteractionStateDnaSchema,
  MicroCraftDnaSchema,
  RuntimeGpuCaptureSchema,
  type AmbientMotionDensity,
  type InteractionStateDna,
  type MicroCraftDna,
  type MotionImplementationSnippet,
  type RuntimeGpuCapture,
  type RuntimeGpuContextKind,
} from '@sturdyui/protocol';

export interface RawAmbientScrollProbe {
  animatedSvgPathCount: number;
  scrollMutatingElementCount: number;
  organicClipPathTransitions: number;
  crossChapterAccentShifts: number;
  staggeredLetterParallaxCount: number;
}

export interface DomMicroCraftSnapshot {
  loadedFontFamilies: string[];
  headingFontWeight?: number;
  bodyFontWeight?: number;
  headingLetterSpacingEm?: number;
  bodyLineHeightRatio?: number;
  globalCornerShape?: string;
}

export interface RawRuntimeGpuShader {
  stage: 'vertex' | 'fragment' | 'wgsl';
  source: string;
}

export interface RawRuntimeGpuProbeData {
  contexts: string[];
  shaders: RawRuntimeGpuShader[];
  uniforms: string[];
}

/**
 * Lightweight, zero-side-effect init script injected via `page.addInitScript()`
 * BEFORE navigation. Intercepts real compiled WebGL/WebGL2/WebGPU shaders and
 * uniform queries directly at the browser GPU API boundary — bypassing JS bundler
 * minification, template concatenation, and string obfuscation.
 */
export const RUNTIME_GPU_INIT_SCRIPT = `(() => {
  if (globalThis.__sturdyuiGpuProbe) return;
  const state = {
    contexts: [],
    shaders: [],
    uniforms: [],
  };
  const seenContexts = new Set();
  const seenShaders = new Set();
  const seenUniforms = new Set();

  const recordContext = (kind) => {
    if (kind === 'experimental-webgl') kind = 'webgl';
    if (kind !== 'webgl' && kind !== 'webgl2' && kind !== 'webgpu') return;
    if (!seenContexts.has(kind)) {
      seenContexts.add(kind);
      state.contexts.push(kind);
    }
  };

  const recordShader = (stage, source) => {
    if (typeof source !== 'string') return;
    const trimmed = source.trim();
    if (!trimmed || state.shaders.length >= 8) return;
    const key = stage + ':' + trimmed.length + ':' + trimmed.slice(0, 120) + ':' + trimmed.slice(-120);
    if (seenShaders.has(key)) return;
    seenShaders.add(key);
    state.shaders.push({
      stage,
      source: trimmed.slice(0, 2400),
    });
  };

  const recordUniform = (name) => {
    if (typeof name !== 'string') return;
    const cleaned = name.trim();
    if (!cleaned || cleaned.length > 64 || state.uniforms.length >= 32) return;
    if (!/^[a-zA-Z_][a-zA-Z0-9_.\\[\\]]{0,63}$/.test(cleaned)) return;
    if (!seenUniforms.has(cleaned)) {
      seenUniforms.add(cleaned);
      state.uniforms.push(cleaned);
    }
  };

  try {
    Object.defineProperty(globalThis, '__sturdyuiGpuProbe', {
      value: state,
      enumerable: false,
      configurable: true,
    });
  } catch {
    return;
  }

  const wrapGetContext = (proto) => {
    if (!proto || typeof proto.getContext !== 'function') return;
    const orig = proto.getContext;
    proto.getContext = function sturdyGetContext(type, ...rest) {
      const ctx = orig.call(this, type, ...rest);
      try {
        if (ctx && typeof type === 'string') {
          recordContext(type.toLowerCase());
        }
      } catch {}
      return ctx;
    };
  };

  if (typeof HTMLCanvasElement !== 'undefined') {
    wrapGetContext(HTMLCanvasElement.prototype);
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    wrapGetContext(OffscreenCanvas.prototype);
  }

  const wrapWebGlProto = (proto) => {
    if (!proto) return;
    if (typeof proto.shaderSource === 'function') {
      const origShaderSource = proto.shaderSource;
      proto.shaderSource = function sturdyShaderSource(shader, source) {
        try {
          let stage = 'fragment';
          if (typeof this.getShaderParameter === 'function' && shader) {
            const shaderType = this.getShaderParameter(shader, this.SHADER_TYPE);
            if (shaderType === this.VERTEX_SHADER) stage = 'vertex';
            else if (shaderType === this.FRAGMENT_SHADER) stage = 'fragment';
          }
          recordShader(stage, source);
        } catch {}
        return origShaderSource.call(this, shader, source);
      };
    }
    if (typeof proto.getUniformLocation === 'function') {
      const origGetUniform = proto.getUniformLocation;
      proto.getUniformLocation = function sturdyGetUniformLocation(program, name) {
        try {
          recordUniform(name);
        } catch {}
        return origGetUniform.call(this, program, name);
      };
    }
  };

  if (typeof WebGLRenderingContext !== 'undefined') {
    wrapWebGlProto(WebGLRenderingContext.prototype);
  }
  if (typeof WebGL2RenderingContext !== 'undefined') {
    wrapWebGlProto(WebGL2RenderingContext.prototype);
  }
  if (typeof GPUDevice !== 'undefined' && GPUDevice.prototype && typeof GPUDevice.prototype.createShaderModule === 'function') {
    const origCreateModule = GPUDevice.prototype.createShaderModule;
    GPUDevice.prototype.createShaderModule = function sturdyCreateShaderModule(descriptor) {
      try {
        recordContext('webgpu');
        if (descriptor && typeof descriptor.code === 'string') {
          recordShader('wgsl', descriptor.code);
        }
      } catch {}
      return origCreateModule.call(this, descriptor);
    };
  }
})();`;

const RUNTIME_3D_WASM_HINT_RE =
  /(?:draco|basis|ammo|rapier|physx|rive|skia|canvaskit|three|spline|meshopt|ktx)/i;

/**
 * Classifies network responses representing 3D meshes, HDRI environment maps,
 * compressed GPU textures, Rive/Lottie vector runtimes, or 3D physics/decoder WASM
 * without buffering multi-megabyte binary payloads into memory.
 */
export function classifyExternal3dAsset(
  urlStr: string,
  contentType: string
): string | undefined {
  let pathname = urlStr;
  try {
    pathname = new URL(urlStr).pathname;
  } catch {
    pathname = urlStr.split(/[?#]/)[0] ?? urlStr;
  }
  const rawBase = pathname.split('/').filter(Boolean).pop() ?? 'asset';
  const safeBase = rawBase.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 48) || 'asset';
  const lowerPath = pathname.toLowerCase();
  const lowerCt = contentType.toLowerCase();

  if (lowerPath.endsWith('.glb') || lowerCt.includes('model/gltf-binary')) {
    return `glb:${safeBase}`;
  }
  if (lowerPath.endsWith('.gltf') || lowerCt.includes('model/gltf+json')) {
    return `gltf:${safeBase}`;
  }
  if (lowerPath.endsWith('.hdr') || lowerPath.endsWith('.exr')) {
    return `hdr:${safeBase}`;
  }
  if (lowerPath.endsWith('.ktx2') || lowerPath.endsWith('.basis')) {
    return `ktx2:${safeBase}`;
  }
  if (lowerPath.endsWith('.riv')) {
    return `riv:${safeBase}`;
  }
  if (lowerPath.endsWith('.lottie')) {
    return `lottie:${safeBase}`;
  }
  if (lowerPath.endsWith('.splat') || lowerPath.endsWith('.ply')) {
    return `splat:${safeBase}`;
  }
  if (lowerPath.endsWith('.wasm') && RUNTIME_3D_WASM_HINT_RE.test(safeBase)) {
    return `wasm:${safeBase}`;
  }
  return undefined;
}

/**
 * Strips C-style comments in linear O(n) time without backtracking regexes,
 * producing compact, readable shader blueprints.
 */
function compactShaderSource(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (ch === '/' && next === '*') {
      const end = raw.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
      out += ' ';
      continue;
    }
    if (ch === '/' && next === '/') {
      const end = raw.indexOf('\n', i + 2);
      if (end === -1) break;
      i = end + 1;
      out += ' ';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function buildRuntimeGpuSummaryAndSnippets(
  rawProbe: RawRuntimeGpuProbeData | undefined,
  external3dAssets: readonly string[]
): {
  runtimeGpuCapture?: RuntimeGpuCapture;
  gpuSnippets: MotionImplementationSnippet[];
  gpuSignals: string[];
  gpuEngines: string[];
} {
  const validContexts: RuntimeGpuContextKind[] = [];
  for (const ctx of rawProbe?.contexts ?? []) {
    if (
      (ctx === 'webgl' || ctx === 'webgl2' || ctx === 'webgpu') &&
      !validContexts.includes(ctx)
    ) {
      validContexts.push(ctx);
    }
  }

  const rawShaders = rawProbe?.shaders ?? [];
  const uniformSet = new Set<string>(
    (rawProbe?.uniforms ?? []).filter((u) => u.length > 0 && u.length <= 64)
  );

  let vertexCount = 0;
  let fragmentCount = 0;
  const compactedShaders: Array<{ stage: 'vertex' | 'fragment' | 'wgsl'; compact: string }> = [];

  for (const sh of rawShaders) {
    const compact = compactShaderSource(sh.source);
    if (!compact) continue;
    compactedShaders.push({ stage: sh.stage, compact });

    if (sh.stage === 'vertex') {
      vertexCount += 1;
    } else if (sh.stage === 'fragment') {
      fragmentCount += 1;
    } else if (sh.stage === 'wgsl') {
      if (/@vertex\b/.test(compact)) vertexCount += 1;
      if (/@fragment\b/.test(compact)) fragmentCount += 1;
    }

    // Extract GLSL declared uniform identifiers safely (bounded identifier length)
    for (const m of compact.matchAll(
      /(?<![a-zA-Z0-9_])uniform\s+(?:(?:highp|mediump|lowp)\s+)?[a-zA-Z0-9_]{1,32}\s+([a-zA-Z_][a-zA-Z0-9_]{0,48})/g
    )) {
      if (m[1] && uniformSet.size < 24) uniformSet.add(m[1]);
    }
    // Extract WGSL `var<uniform> <ident>` bindings safely
    for (const m of compact.matchAll(
      /\bvar<uniform>\s+([a-zA-Z_][a-zA-Z0-9_]{0,48})/g
    )) {
      if (m[1] && uniformSet.size < 24) uniformSet.add(m[1]);
    }
  }

  const dedupedAssets = [...new Set(external3dAssets)].slice(0, 12);
  const hasAnyGpuOr3d =
    validContexts.length > 0 ||
    compactedShaders.length > 0 ||
    dedupedAssets.length > 0;

  if (!hasAnyGpuOr3d) {
    return { gpuSnippets: [], gpuSignals: [], gpuEngines: [] };
  }

  const uniformList = [...uniformSet].slice(0, 24);
  const runtimeGpuCapture = RuntimeGpuCaptureSchema.parse({
    contextKinds: validContexts,
    shaderCount: compactedShaders.length,
    vertexShadersCaptured: vertexCount,
    fragmentShadersCaptured: fragmentCount,
    uniformNames: uniformList,
    external3dAssets: dedupedAssets,
  });

  // Prioritize fragment -> wgsl -> vertex shaders, preferring richer custom shaders first
  const stagePriority: Record<'fragment' | 'wgsl' | 'vertex', number> = {
    fragment: 0,
    wgsl: 1,
    vertex: 2,
  };
  const rankedShaders = [...compactedShaders].sort((a, b) => {
    const pDiff = stagePriority[a.stage] - stagePriority[b.stage];
    if (pDiff !== 0) return pDiff;
    return b.compact.length - a.compact.length;
  });

  const gpuSnippets: MotionImplementationSnippet[] = [];
  for (const sh of rankedShaders.slice(0, 2)) {
    const uniformHint =
      uniformList.length > 0
        ? `// Runtime GPU ${sh.stage} shader | uniforms: ${uniformList.slice(0, 8).join(', ')}\n`
        : `// Runtime GPU ${sh.stage} shader\n`;
    const budget = Math.max(120, 340 - uniformHint.length);
    const body =
      sh.compact.length > budget
        ? `${sh.compact.slice(0, budget - 3)}...`
        : sh.compact;
    gpuSnippets.push({
      kind: 'webgl-shader',
      label:
        sh.stage === 'wgsl'
          ? 'Runtime WebGPU WGSL Shader'
          : `Runtime WebGL ${sh.stage === 'fragment' ? 'Fragment' : 'Vertex'} Shader`,
      summary: `Intercepted live GPU ${sh.stage} shader at runtime (bypasses JS bundler minification)`,
      codeExcerpt: `${uniformHint}${body}`,
    });
  }

  const gpuSignals: string[] = [];
  if (compactedShaders.length > 0) {
    gpuSignals.push(
      validContexts.includes('webgpu') ? 'runtime-webgpu-shader' : 'runtime-webgl-shader'
    );
  }
  if (validContexts.length > 0) gpuSignals.push('webgl-context');
  if (dedupedAssets.length > 0) gpuSignals.push('3d-mesh-asset');

  const gpuEngines: string[] = [];
  if (validContexts.includes('webgpu')) gpuEngines.push('webgpu');
  else if (compactedShaders.length > 0) gpuEngines.push('webgl-runtime');
  if (dedupedAssets.some((a) => a.startsWith('riv:'))) gpuEngines.push('rive');
  if (dedupedAssets.some((a) => a.startsWith('lottie:'))) gpuEngines.push('lottie');

  return {
    runtimeGpuCapture,
    gpuSnippets,
    gpuSignals,
    gpuEngines,
  };
}

export async function readRuntimeGpuProbe(
  page: Page
): Promise<RawRuntimeGpuProbeData | undefined> {
  try {
    const raw = await page.evaluate(() => {
      const probe = (
        globalThis as unknown as { __sturdyuiGpuProbe?: RawRuntimeGpuProbeData }
      ).__sturdyuiGpuProbe;
      if (!probe) return undefined;
      return {
        contexts: [...(probe.contexts ?? [])],
        shaders: [...(probe.shaders ?? [])],
        uniforms: [...(probe.uniforms ?? [])],
      };
    });
    return raw;
  } catch {
    return undefined;
  }
}

/**
 * Safely probes up to 6 diverse, non-destructive in-page interactive triggers
 * (tabs, theme/accent switches, disclosures, switches, showcase phase controls)
 * and records DOM mutations + newly triggered Web Animations API transitions.
 * Strictly guards against navigation, destructive actions, and timeout overruns.
 */
export async function probeInteractiveStates(
  page: Page,
  budgetMs = 1_800
): Promise<InteractionStateDna[]> {
  try {
    const rawResults = await page.evaluate(async (maxBudgetMs) => {
      const deadline = performance.now() + Math.max(400, Math.min(4000, maxBudgetMs));
      const startLoc = window.location.origin + window.location.pathname;
      const unsafeLabelRe =
        /\b(?:delete|remove|logout|sign[\s_-]?out|pay|buy|checkout|download|github|submit|login|sign[\s_-]?in|reset|clear)\b|删除|注销|退出|支付|购买|下载|登录|重置|清空/i;

      const waitRaf = async (frames = 2) => {
        for (let f = 0; f < frames; f += 1) {
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
        }
      };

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

      const isInteractiveControl = (el: HTMLElement): boolean => {
        const tag = el.tagName.toUpperCase();
        if (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'INPUT' || tag === 'A') {
          return true;
        }
        const role = (el.getAttribute('role') ?? '').toLowerCase();
        if (
          role === 'tab' ||
          role === 'button' ||
          role === 'switch' ||
          role === 'radio' ||
          role === 'checkbox' ||
          role === 'menuitem' ||
          role === 'option'
        ) {
          return true;
        }
        return el.getAttribute('tabindex') === '0';
      };

      const isSafeCandidate = (el: Element): el is HTMLElement => {
        if (!(el instanceof HTMLElement)) return false;
        if (!isInteractiveControl(el)) return false;
        if (el.closest('[inert]')) return false;
        if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
          return false;
        }
        const tag = el.tagName.toUpperCase();
        if (tag === 'A' && el.hasAttribute('href')) {
          const href = (el.getAttribute('href') ?? '').trim();
          if (!href || !href.startsWith('#')) return false;
        }
        const rawType = (el.getAttribute('type') ?? '').trim().toLowerCase();
        if (el instanceof HTMLButtonElement) {
          if (rawType === 'submit' || (el.type === 'submit' && el.form !== null)) {
            return false;
          }
        } else if (el instanceof HTMLInputElement) {
          if (rawType === 'submit' || el.type === 'submit') return false;
        }
        const ariaLabel = (el.getAttribute('aria-label') ?? '').trim();
        const textLabel = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        const titleLabel = (el.getAttribute('title') ?? '').trim();
        const hint = `${ariaLabel} ${textLabel} ${titleLabel} ${el.id} ${
          typeof el.className === 'string' ? el.className : ''
        }`;
        if (unsafeLabelRe.test(hint)) return false;
        const cs = window.getComputedStyle(el);
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          cs.pointerEvents === 'none' ||
          parseFloat(cs.opacity || '1') <= 0.05
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width >= 16 && r.height >= 16;
      };

      // Project-agnostic interactive category buckets (max 1-2 per bucket, 6 total).
      // Run theme/color switches LAST so long (e.g. 700ms) root @property color transitions
      // never bleed into rootColors diffs of subsequent tab/disclosure/state controls.
      const themeControlSelector =
        'button[data-accent]:not(.is-active):not([aria-pressed="true"]), button[data-accent-id]:not(.is-active):not([aria-pressed="true"]), button[data-mode]:not(.is-active):not([aria-pressed="true"]), button[data-theme-mode]:not(.is-active):not([aria-pressed="true"]), button[data-style]:not(.is-active):not([aria-pressed="true"]), button[data-theme-style]:not(.is-active):not([aria-pressed="true"]), button[data-theme]:not(.is-active):not([aria-pressed="true"]), button[data-color]:not(.is-active):not([aria-pressed="true"]), button[class*="swatch" i]:not(.is-active):not([aria-pressed="true"]), [role="radio"][data-accent]:not([aria-checked="true"]), [role="button"][data-theme]:not([aria-pressed="true"]), button[aria-label*="theme" i], button[aria-label*="dark" i], button[aria-label*="主题"]';

      const isThemeLikeControl = (el: HTMLElement): boolean => {
        try {
          if (el.matches(themeControlSelector)) return true;
        } catch {
          // ignore
        }
        return Array.from(el.attributes).some((a) =>
          /^data-(?:accent|theme|color|style|mode|scheme)/i.test(a.name)
        );
      };

      const buckets: Array<{
        kind: 'selector' | 'segmented-sibling' | 'theme';
        selector: string;
        maxPick: number;
      }> = [
        { kind: 'selector', selector: '[role="tab"][aria-selected="false"]', maxPick: 1 },
        {
          kind: 'selector',
          selector: 'details:not([open]) > summary, button[aria-expanded="false"]',
          maxPick: 1,
        },
        {
          kind: 'segmented-sibling',
          selector:
            '[role="radio"][aria-checked="false"], [data-state="inactive"], button[aria-haspopup="dialog"]',
          maxPick: 2,
        },
        {
          kind: 'selector',
          selector: '[role="switch"], button[aria-pressed="false"]',
          maxPick: 1,
        },
        { kind: 'theme', selector: themeControlSelector, maxPick: 2 },
      ];

      const clickedKeys = new Set<string>();
      const clickedElements = new WeakSet<Element>();

      const buildControlKey = (el: HTMLElement): string => {
        const lbl = (el.getAttribute('aria-label') || el.textContent || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 48);
        const dataSig = Array.from(el.attributes)
          .filter((a) => a.name.startsWith('data-'))
          .map((a) => `${a.name}=${a.value}`)
          .sort()
          .slice(0, 3)
          .join(',');
        return `${describeEl(el)}::${lbl}::${dataSig}`;
      };

      const pickFreshFromBucket = (bucket: {
        kind: 'selector' | 'segmented-sibling' | 'theme';
        selector: string;
      }): HTMLElement | undefined => {
        const candidates: Element[] = [];
        try {
          candidates.push(...Array.from(document.querySelectorAll(bucket.selector)));
        } catch {
          // ignore invalid selector
        }
        if (bucket.kind === 'segmented-sibling') {
          // Generic segmented/pill-group heuristic: inactive safe button sharing a parent
          // with an active sibling (.is-active / .active / [aria-current="true"] / [data-state="active"])
          for (const btn of Array.from(document.querySelectorAll('button'))) {
            if (!(btn instanceof HTMLElement)) continue;
            if (isThemeLikeControl(btn)) continue;
            if (
              btn.classList.contains('is-active') ||
              btn.classList.contains('active') ||
              btn.getAttribute('aria-current') === 'true' ||
              btn.getAttribute('data-state') === 'active'
            ) {
              continue;
            }
            const parent = btn.parentElement;
            if (!parent) continue;
            const hasActiveSibling = Array.from(parent.children).some(
              (sib) =>
                sib !== btn &&
                sib.tagName === 'BUTTON' &&
                (sib.classList.contains('is-active') ||
                  sib.classList.contains('active') ||
                  sib.getAttribute('aria-current') === 'true' ||
                  sib.getAttribute('data-state') === 'active')
            );
            if (hasActiveSibling) candidates.push(btn);
          }
        }
        for (const n of candidates) {
          if (clickedElements.has(n) || !isSafeCandidate(n)) continue;
          if (bucket.kind !== 'theme' && isThemeLikeControl(n)) continue;
          const key = buildControlKey(n);
          if (clickedKeys.has(key)) continue;
          clickedKeys.add(key);
          clickedElements.add(n);
          return n;
        }
        return undefined;
      };

      const captureRootSnapshot = () => {
        const html = document.documentElement;
        const body = document.body;
        const dataAttrs = (el: Element | null) =>
          el
            ? Array.from(el.attributes)
                .filter((a) => a.name.startsWith('data-') || a.name === 'class')
                .map((a) => `${a.name}=${a.value}`)
                .sort()
                .join('|')
            : '';
        const csHtml = window.getComputedStyle(html);
        const csBody = body ? window.getComputedStyle(body) : csHtml;
        return {
          rootAttrs: `${dataAttrs(html)}::${dataAttrs(body)}`,
          rootColors: [
            csBody.backgroundColor,
            csBody.color,
            csHtml.getPropertyValue('--accent').trim(),
            csHtml.getPropertyValue('--bg').trim(),
            csHtml.getPropertyValue('--page').trim(),
          ].join('|'),
          openDialogs: document.querySelectorAll(
            'dialog[open], [role="dialog"]:not([hidden]), [aria-modal="true"]:not([hidden])'
          ).length,
          openDetails: document.querySelectorAll('details[open]').length,
          visiblePanels: document.querySelectorAll('[role="tabpanel"]:not([hidden])').length,
        };
      };

      const formatAnimation = (anim: Animation): string | null => {
        const timing = anim.effect?.getTiming();
        const rawDur = typeof timing?.duration === 'number' ? Math.round(timing.duration) : 0;
        const easing = typeof timing?.easing === 'string' ? timing.easing : 'linear';
        const asCssTransition = anim as Animation & { transitionProperty?: string };
        const asCssAnim = anim as Animation & { animationName?: string };
        if (typeof asCssTransition.transitionProperty === 'string' && asCssTransition.transitionProperty) {
          return `transition:${asCssTransition.transitionProperty} (${rawDur}ms, ${easing.slice(0, 36)})`;
        }
        if (typeof asCssAnim.animationName === 'string' && asCssAnim.animationName) {
          return `keyframe:${asCssAnim.animationName} (${rawDur}ms, ${easing.slice(0, 36)})`;
        }
        return rawDur > 0 ? `waapi (${rawDur}ms, ${easing.slice(0, 36)})` : null;
      };

      const states: Array<{
        triggerSelector: string;
        triggerLabel?: string;
        kind: 'tab-switch' | 'theme-switch' | 'disclosure-toggle' | 'overlay-reveal' | 'state-toggle';
        domMutationsSummary: string;
        waapiAnimations: string[];
      }> = [];

      let totalProbed = 0;
      let navigatedAway = false;
      try {
        for (const bucket of buckets) {
          if (navigatedAway || totalProbed >= 6 || performance.now() > deadline) break;
          for (let pickIdx = 0; pickIdx < bucket.maxPick; pickIdx += 1) {
            if (navigatedAway || totalProbed >= 6 || performance.now() > deadline) break;
            // Query fresh DOM right before each click so earlier re-renders (React/Vue/innerHTML)
            // never detach later bucket controls!
            const el = pickFreshFromBucket(bucket);
            if (!el || !el.isConnected) break;
            totalProbed += 1;

            try {
              el.scrollIntoView({ block: 'center', behavior: 'instant' });
            } catch {
              // ignore scrollIntoView failure
            }
            await waitRaf(1);

            const beforeRoot = captureRootSnapshot();
            const beforeRole = el.getAttribute('role') ?? '';
            const beforeSel = el.getAttribute('aria-selected');
            const beforeExp = el.getAttribute('aria-expanded');
            const beforePressed = el.getAttribute('aria-pressed');
            const beforeCls = el.className;
            const beforeAnims = new Set(
              typeof document.getAnimations === 'function' ? document.getAnimations() : []
            );

            try {
              el.click();
            } catch {
              continue;
            }
            await waitRaf(2);

            // Abort immediately if click triggered navigation
            if (window.location.origin + window.location.pathname !== startLoc) {
              navigatedAway = true;
              break;
            }

            const afterRoot = captureRootSnapshot();
            const afterSel = el.getAttribute('aria-selected');
            const afterExp = el.getAttribute('aria-expanded');
            const afterPressed = el.getAttribute('aria-pressed');
            const afterCls = el.className;

            const newAnims: string[] = [];
            if (typeof document.getAnimations === 'function') {
              for (const anim of document.getAnimations()) {
                if (beforeAnims.has(anim)) continue;
                const desc = formatAnimation(anim);
                if (desc && !newAnims.includes(desc)) {
                  newAnims.push(desc);
                  if (newAnims.length >= 4) break;
                }
              }
            }

            const themeChanged =
              beforeRoot.rootAttrs !== afterRoot.rootAttrs ||
              beforeRoot.rootColors !== afterRoot.rootColors;
            const tabChanged =
              beforeRole === 'tab' &&
              (beforeSel !== afterSel ||
                beforeRoot.visiblePanels !== afterRoot.visiblePanels ||
                beforeCls !== afterCls);
            const disclosureChanged =
              beforeExp !== afterExp || beforeRoot.openDetails !== afterRoot.openDetails;
            const overlayOpened = afterRoot.openDialogs > beforeRoot.openDialogs;
            const localStateChanged =
              beforePressed !== afterPressed || beforeCls !== afterCls || newAnims.length > 0;

            if (
              !themeChanged &&
              !tabChanged &&
              !disclosureChanged &&
              !overlayOpened &&
              !localStateChanged
            ) {
              continue;
            }

            let kind:
              | 'tab-switch'
              | 'theme-switch'
              | 'disclosure-toggle'
              | 'overlay-reveal'
              | 'state-toggle' = 'state-toggle';
            const mutations: string[] = [];

            if (overlayOpened) {
              kind = 'overlay-reveal';
              mutations.push(`opened dialog/overlay (+${afterRoot.openDialogs - beforeRoot.openDialogs})`);
              // Dismiss modal cleanly so subsequent clicks aren't blocked
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
              for (const dlg of Array.from(document.querySelectorAll('dialog[open]'))) {
                if (dlg instanceof HTMLDialogElement) dlg.close();
              }
            } else if (themeChanged) {
              kind = 'theme-switch';
              mutations.push('mutated root theme attributes / tonal color tokens');
            } else if (tabChanged) {
              kind = 'tab-switch';
              mutations.push('switched ARIA tab & active panel');
            } else if (disclosureChanged) {
              kind = 'disclosure-toggle';
              mutations.push('toggled disclosure / accordion expansion');
            } else {
              kind = 'state-toggle';
              mutations.push('toggled interactive control state');
            }

            if (newAnims.length > 0) {
              mutations.push(`${newAnims.length} WAAPI animation(s) fired`);
            }

            const label = (el.getAttribute('aria-label') ?? el.textContent ?? '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 48);

            states.push({
              triggerSelector: describeEl(el),
              ...(label ? { triggerLabel: label } : {}),
              kind,
              domMutationsSummary: mutations.join('; '),
              waapiAnimations: newAnims,
            });
          }
        }
      } finally {
        window.scrollTo(0, 0);
      }

      return states;
    }, budgetMs);

    const validated: InteractionStateDna[] = [];
    for (const item of rawResults) {
      const parsed = InteractionStateDnaSchema.safeParse(item);
      if (parsed.success) validated.push(parsed.data);
    }
    return validated;
  } catch {
    return [];
  }
}

/**
 * Extracts fine-grained typography fullness, superellipse curvature exponents,
 * visual radius compensation factors, exponential inertia time constants, Gaussian
 * proximity falloffs, and shape-morph spring transitions in linear O(n) time.
 */
export function extractMicroCraftDna(
  combinedCss: string,
  combinedJs: string,
  dom?: DomMicroCraftSnapshot
): MicroCraftDna | undefined {
  const loadedFonts = [...new Set((dom?.loadedFontFamilies ?? []).filter((f) => f.trim().length > 0))].slice(
    0,
    12
  );

  // 1. Variable font rules (`font-variation-settings: ...`)
  const fvsSet = new Set<string>();
  for (const m of combinedCss.matchAll(
    /(?<![a-zA-Z0-9_-])font-variation-settings\s*:\s*([^;{}\n]{3,120})/gi
  )) {
    const val = (m[1] ?? '').replace(/\s+/g, ' ').trim();
    if (val && val.toLowerCase() !== 'normal') {
      fvsSet.add(val);
      if (fvsSet.size >= 8) break;
    }
  }

  // 2. Superellipse curvature exponents (`corner-shape: superellipse(...)`) — linear O(n), no overlapping \s*
  const seSet = new Set<string>();
  for (const m of combinedCss.matchAll(
    /(?<![a-zA-Z0-9_-])superellipse\(([^;{}()\n]{1,48})\)/gi
  )) {
    const inner = (m[1] ?? '').replace(/\s+/g, ' ').trim();
    if (inner) {
      seSet.add(`superellipse(${inner})`);
      if (seSet.size >= 8) break;
    }
  }

  const rawGlobalCs = dom?.globalCornerShape?.trim();
  const globalCornerShape =
    rawGlobalCs &&
    rawGlobalCs !== 'round' &&
    rawGlobalCs !== 'normal' &&
    rawGlobalCs !== 'superellipse(1)'
      ? rawGlobalCs
      : undefined;

  // Detect visual-fullness radius compensation (`calc(var(--r) * 1.53)` or `calc(1.53 * var(--r))`)
  let radiusCompensationFactor: number | undefined;
  for (const compMatch of combinedCss.matchAll(
    /border-radius\s*:\s*calc\(([^;{}]{1,64})\)/gi
  )) {
    const expr = compMatch[1] ?? '';
    const factorMatch =
      /\*\s*(\d+\.\d+|\d+)\b/.exec(expr) ?? /\b(\d+\.\d+|\d+)\s*\*/.exec(expr);
    if (factorMatch?.[1]) {
      const num = Number(factorMatch[1]);
      if (Number.isFinite(num) && num > 1.05 && num <= 2.2) {
        radiusCompensationFactor = num;
        break;
      }
    }
  }

  // 3. Inertial exponential damping time constants (ms) from `Math.exp(-step / 160)` or `Math.exp(-dt / 0.16)` or `damp(..., lambda, dt)`
  const dampSet = new Set<number>();
  for (const m of combinedJs.matchAll(
    /Math\.exp\(\s*-[a-zA-Z0-9_.]{1,32}\s*\/\s*(\d+(?:\.\d+)?)\s*\)/g
  )) {
    const rawVal = Number(m[1]);
    if (!Number.isFinite(rawVal) || rawVal <= 0) continue;
    // Interpret small values (< 2) as seconds (e.g. 0.16s -> 160ms), larger values as ms (160ms, 220ms)
    const ms = rawVal < 2 ? Math.round(rawVal * 1000) : Math.round(rawVal);
    if (ms >= 20 && ms <= 2000) {
      dampSet.add(ms);
      if (dampSet.size >= 6) break;
    }
  }
  for (const m of combinedJs.matchAll(
    /\bdamp\([^,]{1,32},[^,]{1,32},\s*(\d+(?:\.\d+)?)\s*,/g
  )) {
    if (dampSet.size >= 6) break;
    const lambda = Number(m[1]);
    if (Number.isFinite(lambda) && lambda > 0.5 && lambda <= 50) {
      const tauMs = Math.round(1000 / lambda);
      if (tauMs >= 20 && tauMs <= 2000) {
        dampSet.add(tauMs);
      }
    }
  }

  // 4. Gaussian bell-curve proximity falloff (`Math.exp(-((dist / ...) ** 2))` or `Math.exp(-(((...`)
  const usesGaussianProximity =
    /Math\.exp\(\s*-\s*\(\s*\([^)]{1,60}\)\s*(?:\*\*\s*2|\*\s*\()/.test(combinedJs) ||
    /Math\.exp\(\s*-\s*Math\.pow\([^)]{1,60},\s*2\)/.test(combinedJs) ||
    /Math\.exp\(\s*-\s*\([a-zA-Z0-9_.\s/-]{1,40}\)\s*\*\s*\([a-zA-Z0-9_.\s/-]{1,40}\)\s*\)/.test(
      combinedJs
    );

  // 5. Material 3 Expressive button `border-radius` shape-morph spring transition
  // Constrain post-`border-radius` clause to `[^;{},]` so comma-separated unrelated transitions never false-positive
  const usesShapeMorphTransition =
    /transition\s*:[^;{}]{0,160}\bborder-radius\b[^;{},]{0,180}(?:linear\(|--[a-z0-9_-]*spring\b)/i.test(
      combinedCss
    );

  // 6. Tonal `@property` / root theme dissolve duration (ms) — supports `.7s` and `0.7s`, prioritizes root tokens
  const parseCssDurationMs = (rawNum: string, unit: string): number | undefined => {
    const val = Number(rawNum);
    if (!Number.isFinite(val)) return undefined;
    const ms = unit.toLowerCase() === 's' ? Math.round(val * 1000) : Math.round(val);
    return ms >= 100 && ms <= 2000 ? ms : undefined;
  };
  let themeTransitionMs: number | undefined;
  const rootTokenTransMatch = combinedCss.match(
    /--(?:bg|page|surface|primary|accent)\s+(\d+(?:\.\d+)?|\.\d+)(ms|s)\b/i
  );
  if (rootTokenTransMatch?.[1] && rootTokenTransMatch[2]) {
    themeTransitionMs = parseCssDurationMs(rootTokenTransMatch[1], rootTokenTransMatch[2]);
  }
  if (themeTransitionMs === undefined) {
    const bgTransMatch = combinedCss.match(
      /background-color\s+(\d+(?:\.\d+)?|\.\d+)(ms|s)\b/i
    );
    if (bgTransMatch?.[1] && bgTransMatch[2]) {
      themeTransitionMs = parseCssDurationMs(bgTransMatch[1], bgTransMatch[2]);
    }
  }

  const safeBodyLineHeightRatio =
    dom?.bodyLineHeightRatio !== undefined &&
    Number.isFinite(dom.bodyLineHeightRatio) &&
    dom.bodyLineHeightRatio > 0
      ? dom.bodyLineHeightRatio
      : undefined;

  const hasSignal =
    loadedFonts.length > 0 ||
    dom?.headingFontWeight !== undefined ||
    fvsSet.size > 0 ||
    seSet.size > 0 ||
    Boolean(globalCornerShape) ||
    dampSet.size > 0 ||
    usesGaussianProximity ||
    usesShapeMorphTransition ||
    themeTransitionMs !== undefined;

  if (!hasSignal) return undefined;

  return MicroCraftDnaSchema.parse({
    loadedFontFamilies: loadedFonts,
    ...(dom?.headingFontWeight !== undefined
      ? { headingFontWeight: dom.headingFontWeight }
      : {}),
    ...(dom?.bodyFontWeight !== undefined ? { bodyFontWeight: dom.bodyFontWeight } : {}),
    ...(dom?.headingLetterSpacingEm !== undefined
      ? { headingLetterSpacingEm: dom.headingLetterSpacingEm }
      : {}),
    ...(safeBodyLineHeightRatio !== undefined
      ? { bodyLineHeightRatio: safeBodyLineHeightRatio }
      : {}),
    variableFontRules: [...fvsSet],
    superellipseValues: [...seSet],
    ...(globalCornerShape ? { globalCornerShape } : {}),
    ...(radiusCompensationFactor !== undefined ? { radiusCompensationFactor } : {}),
    dampingTimeConstantsMs: [...dampSet].sort((a, b) => a - b),
    usesGaussianProximity,
    usesShapeMorphTransition,
    ...(themeTransitionMs !== undefined ? { themeTransitionMs } : {}),
  });
}

/**
 * Computes a project-agnostic 0-100 Background & Ambient Choreography Density score
 * from live multi-stop scroll mutation telemetry + pointer parallax listeners.
 * Prevents "presence-only 100/100" false passes when background layers are static.
 */
export function computeAmbientMotionDensity(
  raw: RawAmbientScrollProbe | undefined,
  combinedJs: string
): AmbientMotionDensity | undefined {
  if (!raw) return undefined;
  const animatedSvgPathCount = Math.max(0, Math.round(raw.animatedSvgPathCount));
  const scrollMutatingElementCount = Math.max(0, Math.round(raw.scrollMutatingElementCount));
  const organicClipPathTransitions = Math.max(0, Math.round(raw.organicClipPathTransitions));
  const crossChapterAccentShifts = Math.max(0, Math.round(raw.crossChapterAccentShifts));
  const staggeredLetterParallaxCount = Math.max(0, Math.round(raw.staggeredLetterParallaxCount));

  const hasPointerParallax =
    /\b(?:pointermove|mousemove)\b/.test(combinedJs) &&
    /(?:transform|setProperty|requestAnimationFrame|canvas|ctx|tilt|parallax)/i.test(
      combinedJs
    );

  if (
    animatedSvgPathCount === 0 &&
    scrollMutatingElementCount === 0 &&
    organicClipPathTransitions === 0 &&
    crossChapterAccentShifts === 0 &&
    staggeredLetterParallaxCount === 0 &&
    !hasPointerParallax
  ) {
    return undefined;
  }

  const svgPts = Math.min(30, animatedSvgPathCount * 4);
  const elemPts = Math.min(25, Math.round(scrollMutatingElementCount * 0.9));
  const clipPts = Math.min(18, organicClipPathTransitions * 9);
  const accentPts = Math.min(15, crossChapterAccentShifts * 5);
  const letterPts = Math.min(
    7,
    staggeredLetterParallaxCount >= 4 ? 7 : staggeredLetterParallaxCount
  );
  const pointerPts = hasPointerParallax ? 5 : 0;
  const densityScore = Math.min(
    100,
    svgPts + elemPts + clipPts + accentPts + letterPts + pointerPts
  );

  return AmbientMotionDensitySchema.parse({
    animatedSvgPathCount,
    scrollMutatingElementCount,
    organicClipPathTransitions,
    crossChapterAccentShifts,
    staggeredLetterParallaxCount,
    hasPointerParallax,
    densityScore,
  });
}
