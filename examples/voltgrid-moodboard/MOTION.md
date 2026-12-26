---
version: "2.0"
id: apple
name: "MOTION.md VoltGrid Tactile EV Telemetry Feel"
inherits: ./DESIGN.md
personality: tactile-velocity-continuity
tone: balanced
platforms:
  - web
  - desktop
  - ios
  - android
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
  ios: "UIViewPropertyAnimator + UIImpactFeedbackGenerator on stall reservation & session pause"
  android: "Jetpack Compose spring snap + HapticFeedbackType.TextHandleMove on target SoC pill"
  miniprogram: "WXSS transform/opacity + compositor scaleY power bars"
reduced_motion:
  core: reduce-to-fade
  decorative: off
  material: freeze
---

# MOTION.md VoltGrid Tactile EV Telemetry Feel

> Paired with `./DESIGN.md`. Governs station reservation sheets, Target SoC marker sweeps, `15m / 30m / Full` power curve bar transforms, toggle detents, and receipt breakdown sheets.

## 1. Motion Philosophy & Tempo

Filter switching (`All / CCS2 / NACS / 250kW+`), receipt filters, and bottom tab switches stay strictly **`0ms`** for instant responsiveness. Drawer reveals, power bar `scaleY` shifts, and Target SoC marker sweeps stay crisp inside **`80ms–340ms`** (hard ceiling **`420ms`**).

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | `80ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transform` (`scale(0.97)`) |
| Micro state (pill, switch thumb, active tab) | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform`, `opacity`, `color`, `border-color` |
| Toast & scrim enter | `240ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform` (`>= 0.93`), `opacity` |
| Sheet glide, power bars & SoC target sweep | `340ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `transform`, `opacity` |
| Exit / dismiss | `160ms` | `cubic-bezier(0.4, 0, 1, 1)` | `transform`, `opacity` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY `transform` and `opacity` (including `PowerCurveChart` `scaleY` bars, `SocRadialGauge` target marker rotation, and all persistent bottom sheets). NEVER write `transition: all` or animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Always-Mounted Sheets**: Keep `StationReserveSheet`, `EndSessionSheet`, and `ReceiptBreakdownSheet` persistently mounted with `:inert="!open"` and `.is-open` compositor transforms so enter/exit transitions never suffer `v-if` hard cuts or background layout jumps.

## 3. Web & Mobile Parity

- Wrap every `:hover` inside `@media (hover: hover)`; enforce `>= 44x44pt` touch targets on every interactive control; pad fixed bottom navigation with `env(safe-area-inset-bottom)`.

## 4. Signature Feel

- soc-target-sweep: 340ms GPU rotation of the Target SoC marker around the radial battery ring
- power-curve-scale: 340ms bottom-anchored `scaleY` shift across `15m`, `30m`, and `Full` delivery windows
- tactile-sheet-glide: 340ms enter / 160ms exit compositor slide with `0px` background shift

## 5. Do NOT Animate & Reduced Motion

- Never write `transition: all`, bare `:hover`, bare `v-if` on modals/sheets/toasts, or `linear` transitions.
- **`prefers-reduced-motion: reduce`**: `core` = `reduce-to-fade` (`0.01ms`, zero displacement); `decorative` = `off`; `material` = `freeze`.
- **Verification Gate**: Run `sturdyui audit-motion --dir ./src --motion ./MOTION.md` before shipping.
