---
version: "2.0"
id: standard
name: "MOTION.md Open Standard"
inherits: ./DESIGN.md
personality: universal-baseline
tone: showcase
platforms:
  - web
  - desktop
  - ios
  - android
  - miniprogram
tempo:
  press: 75ms
  micro: 140ms
  enter: 200ms
  panel: 280ms
  exit: 140ms
  max: 380ms
easing:
  enter: cubic-bezier(0.22, 1, 0.36, 1)
  move: cubic-bezier(0.25, 1, 0.5, 1)
  exit: cubic-bezier(0.4, 0, 1, 1)
  press: cubic-bezier(0.2, 0, 0, 1)
scale:
  press: 0.975
  popover_enter: 0.94
  modal_enter: 0.95
mechanics:
  press: flat-detent
  popover: snap-sharp
  state_button: crisp-swap
  error: border-flash
  toast: compact-bottom
  accordion: crisp-snap
native_mapping:
  ios: "UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.24, extraBounce: 0) + UIImpactFeedbackGenerator"
  android: "Jetpack Compose tween(200ms, FastOutSlowInEasing) + windowInsetsPadding"
  miniprogram: "WXSS transform/opacity + WXS / Skyline Worklet (0 bridge setData inside touchmove) + safe-area-inset-bottom"
reduced_motion:
  core: reduce-to-fade
  decorative: off
  material: freeze
---

# MOTION.md Open Standard

> Drop this file next to `./DESIGN.md`. It leaves all static colors, typography, and layout geometry untouched and governs **how every control, form, overlay, and mobile view feels**.

## 1. Motion Philosophy & Tempo

Motion is **feedback and spatial clarity, never decoration**. High-frequency actions (typing, search filters, table sorting, main tab content swaps) stay strictly **`0ms`**.

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | `75ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transform` (`scale(0.975)`) |
| Micro state (hover, switch, focus) | `140ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform`, `opacity`, `color`, `border-color` |
| Overlay enter (popover, dropdown, modal) | `200ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform` (`>= 0.94`), `opacity` |
| Panel / disclosure (ceiling `380ms`) | `280ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `transform`, `opacity`, `grid-template-rows` |
| Exit / dismiss (faster than enter) | `140ms` | `cubic-bezier(0.4, 0, 1, 1)` | `transform`, `opacity` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY `transform`, `opacity`, CSS `grid-template-rows`, and SVG `stroke-dashoffset`. NEVER write `transition: all` or animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Origin-Anchored Overlays**: Anchor `transform-origin` to the trigger and start at `scale >= 0.94` (NEVER `scale(0)` or `ease-in` on entrances).
- **Zero-Shift Continuity**: Expand inline errors & accordions via `grid-template-rows: 0fr -> 1fr` + `inert`; lock async submit buttons in `grid-area: 1 / 1` (`0px` width jump); format live numbers with `font-variant-numeric: tabular-nums`.

## 3. Web, Mobile & Native Parity

- **Web Desktop**: Wrap every `:hover` inside `@media (hover: hover)`; keep `:focus-visible` rings crisp.
- **Mobile H5 / Mini Program**: Zero sticky `:hover`; enforce `>= 44x44pt` touch targets and `>= 16px` input font size; convert complex pickers to safe-area Bottom ActionSheets (`env(safe-area-inset-bottom)`); bind both `pointerup` and `pointercancel`.
- **iOS**: UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.24, extraBounce: 0) + UIImpactFeedbackGenerator
- **Android**: Jetpack Compose tween(200ms, FastOutSlowInEasing) + windowInsetsPadding
- **Mini Program**: WXSS transform/opacity + WXS / Skyline Worklet (0 bridge setData inside touchmove) + safe-area-inset-bottom

## 4. Signature Feel

- instant-first: 0ms typing/sort/tabs, 75ms tactile press, <=380ms ceiling, exit faster than enter
- zero-layout-thrash: compositor-only transform/opacity, 0fr->1fr + inert disclosures, grid-area 1/1 width-locked buttons, tabular-nums
- web-mobile-parity: @media (hover: hover) on desktop; >=44pt touch target, >=16px inputs, safe-area Bottom Sheet, pointercancel rollback on mobile/miniprogram
- reduced-motion-safe: prefers-reduced-motion collapses displacement & 3D to 0.01ms fade while keeping focus rings intact

## 5. Do NOT Animate & Reduced Motion

- Never write `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).
- Never start modals/popovers from `scale(0)` or write bare `:hover` outside `@media (hover: hover)`.
- Keep keystrokes, search filters, table sorting, and main tab body swaps strictly `0ms`.
- Never add 3D tilt, idle pulse loops, or scroll hijacking to productive forms/lists, and never call `setData` inside Mini Program `touchmove`.
- **`prefers-reduced-motion: reduce`**: `core` = `reduce-to-fade` (`0.01ms`, zero displacement); `decorative` = `off`; `material` = `freeze`.
- **Verification Gate**: Run `sturdyui audit-motion --dir ./src` before shipping.

## 6. Continuous Scroll & Asset Choreography Blueprint

- Document scroll depth: 28.16x viewport height (7 sticky choreography tracks)
- Track section#top (3.1vh, 0%..11%): portal-clip-handoff, continuous-transform-scrub, variable-font-axis [delta=1]
- Track section#core (7.4vh, 7.5%..33.7%): canvas-continuous-scrub, continuous-transform-scrub [delta=0.62]
- Track section#platforms (2.25vh, 36%..44%): continuous-transform-scrub, css-var-scrub [delta=1]
- Track section#interface (4.5vh, 44%..60%): continuous-transform-scrub, 3d-exploded-stack [delta=0.7]
- Track section#theme (2.55vh, 60%..69%): sticky-narrative [delta=0]
- Track section#features (3.2vh, 69%..80.4%): continuous-transform-scrub, css-var-scrub [delta=0.6]
- Track article#v0.9.5 (1.16vh, 93%..97.1%): sticky-narrative [delta=0]
- Motion engines: vanilla-raf
- CSS Houdini @property tokens (13): --page, --card, --block, --inset, --on-surface, --on-surface-variant
- Rendering primitives: canvas-bezier, canvas-dashed-flow, clip-path-portal, preserve-3d-stack, perspective-3d, font-variation-scrub, color-mix-tonal, exponential-damping, svg-dash-flow, backdrop-blur
- Fixed spatial chrome: fixed-top:header#bar(svg), fixed-bottom:nav#rail(svg)
- Micro-Craft DNA: H1 weight 700, tracking -0.055em · corners superellipse(1.2) (1.53x radius comp) · inertia tau=160/220ms · M3 border-radius spring morph · tonal dissolve 700ms
- Interactive state transitions (6): tab-switch (button#tab-android) [transition:background-color (250ms, ease)]; theme-switch (button.seg) [transition:background-color (700ms, ease)]; theme-switch (button.seg) [transition:background-color (700ms, ease)]; state-toggle (button) [transition:color (250ms, ease)]; theme-switch (button.swatch) [transition:background-color (700ms, ease)]
- Background choreography density (91/100): 16 animated SVG paths, 67 mutating scroll layers, 1 organic clip-path wavefronts, 4 cross-chapter accent shifts, 7 staggered letter spans
- 3D & WebGL signals: webgl-context, css-perspective, css-preserve-3d, css-translateZ, css-rotate3d, backdrop-refraction
- Scrubbing Law: Drive sticky multi-stage choreography continuously via normalized scroll progress [0..1] + frame-rate-independent exponential damping (1 - Math.exp(-lambda * dt)); NEVER hard-cut sticky chapters with boolean opacity toggles or Math.floor card snaps.
- Zero-Jank rAF Law: Cache DOM geometry outside requestAnimationFrame (via ResizeObserver/resize), animate compositor-only transform/opacity/clip-path/Canvas, and NEVER mutate style.width/height or read getBoundingClientRect() per frame.

### Reference Motion & 3D Implementation Blueprints

- **[css-3d-scene] .ui-stage** — CSS 3D perspective / preserve-3d / Z-layer transform specification
```css
.ui-stage { position: relative; height: 100%; perspective: 2200px; }
```

- **[css-3d-scene] .stack** — CSS 3D perspective / preserve-3d / Z-layer transform specification
```css
.stack { --k: 1; position: absolute; left: 50%; top: 50%; width: 460px; height: 340px; margin: -170px 0 0 -230px; transform-style: preserve-3d; }
```

- **[property] CSS @property Tokens (3 sample)** — Registered Houdini custom properties enabling smooth color/number interpolation
```css
@property --page { syntax: "<color>"; inherits: true; initial-value: transparent; } @property --card { syntax: "<color>"; inherits: true; initial-value: transparent; } @property --block { syntax: "<color>"; inherits: true; initial-value: transparent; }
```

- **[webgl-shader] WebGL / 3D Engine Pipeline** — Detected interactive WebGL / 3D rendering loop
```js
// WebGL / 3D viewport pipeline detected in loaded scripts
```

- **[canvas-2d-routine] Canvas 2D & Scroll Physics Routine** — cubic/quadratic Bezier path interpolation + animated dashed flow packets (`setLineDash` + `lineDashOffset`) + frame-rate-independent exponential damping (`1 - Math.exp(-lambda * dt)`)
```js
// Physics & Canvas primitives: cubic/quadratic Bezier path interpolation; animated dashed flow packets (`setLineDash` + `lineDashOffset`); frame-rate-independent exponential damping (`1 - Math.exp(-lambda * dt)`)
// Damping kernel sample: Math.exp(-step / 160)
```
