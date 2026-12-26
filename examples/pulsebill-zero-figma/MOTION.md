---
version: "2.0"
id: apple
name: "MOTION.md Apple Tactile Spring Feel"
inherits: ./DESIGN.md
personality: tactile-velocity-continuity
tone: balanced
platforms:
  - web
  - desktop
  - ios
  - android
  - miniprogram
tempo:
  press: 80ms
  micro: 150ms
  enter: 240ms
  panel: 340ms
  exit: 160ms
  max: 420ms
easing:
  enter: cubic-bezier(0.22, 1, 0.36, 1)
  move: cubic-bezier(0.25, 1, 0.5, 1)
  exit: cubic-bezier(0.4, 0, 1, 1)
  press: cubic-bezier(0.2, 0, 0, 1)
scale:
  press: 0.97
  popover_enter: 0.93
  modal_enter: 0.94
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

# MOTION.md Apple Tactile Spring Feel

> Drop this file next to `./DESIGN.md`. It leaves all static colors, typography, and layout geometry untouched and governs **how every control, form, overlay, and mobile view feels**.

## 1. Motion Philosophy & Tempo

Motion is **feedback and spatial clarity, never decoration**. High-frequency actions (typing, search filters, table sorting, main tab content swaps) stay strictly **`0ms`**.

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | `80ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transform` (`scale(0.97)`) |
| Micro state (hover, switch, focus) | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform`, `opacity`, `color`, `border-color` |
| Overlay enter (popover, dropdown, modal) | `240ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform` (`>= 0.93`), `opacity` |
| Panel / disclosure (ceiling `420ms`) | `340ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `transform`, `opacity`, `grid-template-rows` |
| Exit / dismiss (faster than enter) | `160ms` | `cubic-bezier(0.4, 0, 1, 1)` | `transform`, `opacity` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY `transform`, `opacity`, CSS `grid-template-rows`, and SVG `stroke-dashoffset`. NEVER write `transition: all` or animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Origin-Anchored Overlays**: Anchor `transform-origin` to the trigger and start at `scale >= 0.93` (NEVER `scale(0)` or `ease-in` on entrances).
- **Zero-Shift Continuity**: Expand inline errors & accordions via `grid-template-rows: 0fr -> 1fr` + `inert`; lock async submit buttons in `grid-area: 1 / 1` (`0px` width jump); format live numbers with `font-variant-numeric: tabular-nums`.

## 3. Web, Mobile & Native Parity

- **Web Desktop**: Wrap every `:hover` inside `@media (hover: hover)`; keep `:focus-visible` rings crisp.
- **Mobile H5 / Mini Program**: Zero sticky `:hover`; enforce `>= 44x44pt` touch targets and `>= 16px` input font size; convert complex pickers to safe-area Bottom ActionSheets (`env(safe-area-inset-bottom)`); bind both `pointerup` and `pointercancel`.
- **iOS**: UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.24, extraBounce: 0) + UIImpactFeedbackGenerator
- **Android**: Jetpack Compose tween(200ms, FastOutSlowInEasing) + windowInsetsPadding
- **Mini Program**: WXSS transform/opacity + WXS / Skyline Worklet (0 bridge setData inside touchmove) + safe-area-inset-bottom

## 4. Signature Feel

- instant-first: 0ms typing/sort/tabs, 80ms tactile press, <=420ms ceiling, exit faster than enter
- zero-layout-thrash: compositor-only transform/opacity, 0fr->1fr + inert disclosures, grid-area 1/1 width-locked buttons, tabular-nums
- web-mobile-parity: @media (hover: hover) on desktop; >=44pt touch target, >=16px inputs, safe-area Bottom Sheet, pointercancel rollback on mobile/miniprogram
- reduced-motion-safe: prefers-reduced-motion collapses displacement & 3D to 0.01ms fade while keeping focus rings intact

## 5. Do NOT Animate & Reduced Motion

- Never write `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).
- Never start modals/popovers from `scale(0)` or write bare `:hover` outside `@media (hover: hover)`.
- Keep keystrokes, search filters, table sorting, and main tab body swaps strictly `0ms`.
- Never add 3D tilt, idle pulse loops, or scroll hijacking to productive forms/lists, and never call `setData` inside Mini Program `touchmove`.
- **`prefers-reduced-motion: reduce`**: `core` = `reduce-to-fade` (`0.01ms`, zero displacement); `decorative` = `off`; `material` = `freeze`.
- **Verification Gate**: Run `sturdyui audit-motion --dir ./src --motion ./MOTION.md` before shipping.
