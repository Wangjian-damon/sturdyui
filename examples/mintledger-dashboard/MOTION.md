---
version: "2.0"
id: linear
name: "MOTION.md MintLedger Linear Precision Feel"
inherits: ./DESIGN.md
personality: surgical-keyboard-first
tone: restrained
platforms:
  - web
  - desktop
  - ios
  - android
tempo:
  press: 60ms
  micro: 120ms
  enter: 160ms
  panel: 220ms
  exit: 120ms
  max: 260ms
easing:
  enter: cubic-bezier(0.22, 1, 0.36, 1)
  move: cubic-bezier(0.25, 1, 0.5, 1)
  exit: cubic-bezier(0.4, 0, 1, 1)
  press: cubic-bezier(0.2, 0, 0, 1)
scale:
  press: 0.98
  popover_enter: 0.96
  modal_enter: 0.97
mechanics:
  press: flat-detent
  popover: snap-sharp
  state_button: crisp-swap
  error: border-flash
  toast: compact-bottom
  accordion: crisp-snap
native_mapping:
  ios: "UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.22, extraBounce: 0)"
  android: "Jetpack Compose tween(200ms, FastOutSlowInEasing)"
  miniprogram: "WXSS transform/opacity + compositor scaleX progress fills"
reduced_motion:
  core: reduce-to-fade
  decorative: off
  material: freeze
---

# MOTION.md MintLedger Linear Precision Feel

> Paired with `./DESIGN.md`. Governs MintLedger's slide-over rule/payout drawers, compositor `scaleX` split/tax progress bars, view transitions, and reduced-motion degradation.

## 1. Motion Philosophy & Tempo

High-frequency dashboard interactions (sidebar view switches, timeframe filter pills, ledger category filters, search typing) stay **`0ms`** for instant response. Persistent slide-over drawers and progress bar transforms execute crisply inside **`60ms–220ms`** (hard ceiling **`260ms`**).

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | `60ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transform` (`scale(0.98)`) |
| Micro state (hover, focus, pill) | `120ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform`, `opacity`, `color`, `border-color` |
| Backdrop scrim & card reveal | `160ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform` (`>= 0.96`), `opacity` |
| Slide-over drawer & progress `scaleX` | `220ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `transform`, `opacity` |
| Exit / dismiss (faster than enter) | `120ms` | `cubic-bezier(0.4, 0, 1, 1)` | `transform`, `opacity` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY `transform` and `opacity` on DOM layout elements (including `scaleX` allocation progress bars, `scaleX` quarterly tax bars, and persistent slide-over drawers), plus ambient non-layout SVG `stroke-dashoffset` flow pulses (which collapse to `animation: none; opacity: 0` under `prefers-reduced-motion: reduce`). NEVER write `transition: all` or animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Always-Mounted Drawers**: Keep `SplitRuleDrawer`, `PayoutRequestDrawer`, and `PayoutDetailDrawer` mounted in the DOM with `inert` when closed and `.is-open` compositor `transform` + `opacity` classes so there are zero mount/unmount hard cuts and `0px` background anchor shift.
- **Numeric Continuity**: All balances, percentages, and ledger amounts use `font-variant-numeric: tabular-nums`.

## 3. Web & Mobile Parity

- Wrap every `:hover` inside `@media (hover: hover)`; enforce `>= 44x44pt` touch targets on every button, link, nav item, and input; keep input `font-size >= 16px` across viewports.

## 4. Signature Feel

- choreographed-split-cascade: Synchronized settlement entrance & on-demand `Replay` cascade — 18-strand optical-fiber Bezier sweep + clockwise donut arc reveal + cubic ease-out number count-ups + glowing slider-thumb vault bars + progressive Revenue spline draw + Oct–Dec heatmap wave + Q1–Q4 tax sweep + Today `25` Gantt timeline glide (`prefers-reduced-motion: reduce` collapses cleanly to settled static frames at `0.01ms`)
- data-flow-stream: Continuous staggered luminous comet pulses traveling along SVG Bezier split curves from incoming client streams through the split donut into Tax / Runway / Operating vaults, with click-to-focus channel highlighting (`prefers-reduced-motion: reduce` freezes pulses cleanly to static guide paths)
- compositor-split-scale: 220ms left-anchored `scaleX` glide across Tax / Runway / Operating split bars when timeframe or rule presets change
- surgical-drawer-glide: 220ms enter / 120ms exit compositor slide-over drawer with `overscroll-behavior: contain` and `0px` background jump
- tactile-press-detent: 60ms `scale(0.98)` response on primary CTA and quick-action tiles

## 5. Do NOT Animate & Reduced Motion

- Never write `transition: all`, bare `:hover`, bare conditional overlay mounts without transition, or `linear` UI easing.
- **`prefers-reduced-motion: reduce`**: `core` = `reduce-to-fade` (`0.01ms`, zero displacement); `decorative` = `off`; `material` = `freeze`.
- **Verification Gate**: Run `sturdyui audit-motion --dir ./src --motion ./MOTION.md` before shipping.
