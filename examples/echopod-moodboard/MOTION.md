---
version: "2.0"
id: apple
name: "MOTION.md EchoPod Tactile Audio & Chapter Continuity"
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
  ios: "UIViewPropertyAnimator / SwiftUI .snappy(duration: 0.24, extraBounce: 0) + Canvas Equalizer"
  android: "Jetpack Compose tween(200ms, FastOutSlowInEasing) + windowInsetsPadding"
  miniprogram: "WXSS transform/opacity + safe-area-inset-bottom"
reduced_motion:
  core: reduce-to-fade
  decorative: off
  material: freeze
---

# MOTION.md EchoPod Tactile Audio & Chapter Continuity

> Paired with `./DESIGN.md`. Governs every pill detent, bottom sheet glide, compositor chapter indicator slide, and live equalizer canvas behavior.

## 1. Motion Philosophy & Tempo

High-frequency interactions (tab switching, topic/tag filtering, typing clip notes, skipping `-15s`/`+30s`) stay strictly **`0ms`** for instant response. Tactile confirmations, persistent bottom sheets, and chapter progress glides stay crisp within **`80ms–340ms`** (hard ceiling **`420ms`**).

| Role | Duration | Easing | Properties |
|---|---:|---|---|
| Press / tap detent | `80ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transform` (`scale(0.97)`) |
| Micro state (chip, play toggle, bookmark) | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform`, `opacity`, `color`, `border-color` |
| Overlay enter (toast, sheet scrim) | `240ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform` (`>= 0.93`), `opacity` |
| Bottom sheet / chapter progress glide (ceiling `420ms`) | `340ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `transform`, `opacity` |
| Exit / dismiss (faster than enter) | `160ms` | `cubic-bezier(0.4, 0, 1, 1)` | `transform`, `opacity` |

## 2. Universal Physics & Continuity Laws

- **Compositor-Only**: Animate ONLY `transform`, `opacity`, and Canvas 2D equalizer frames. NEVER write `transition: all` or animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Zero-Shift Continuity**: Keep all 3 sheets (`SeriesEpisodesSheet`, `SleepTimerSheet`, `NewClipSheet`) always mounted with `.is-open` compositor transitions + `:inert`; glide the active chapter progress indicator strictly via `transform: scaleX(...)` / `translate3d(...)`; use `font-variant-numeric: tabular-nums` on every timestamp, duration, and speed readout.

## 3. Web & Mobile Parity

- **Web Desktop**: Wrap every `:hover` inside `@media (hover: hover)`; keep `:focus-visible` outlines crisp (never strip focus outlines).
- **Mobile H5**: Zero sticky `:hover`; enforce `>= 44x44pt` touch targets on every circular control, playback button, filter chip, bookmark toggle, and tab item; enforce `>= 16px` font size on `<input>` and `<textarea>`; honor `env(safe-area-inset-bottom)`.

## 4. Signature Feel

- tactile-obsidian-detent: 80ms crisp scale(0.97) detent on obsidian playback pills, filter chips, and circular icon buttons
- live-equalizer-wave: subtle 28-bar HTML5 Canvas frequency visualizer pulsing softly while playing, settling at rest when paused, and freezing cleanly under prefers-reduced-motion
- compositor-chapter-glide: clickable 4-chapter podcast card gliding its active progress bar strictly via transform scaleX with 0px layout shift

## 5. Do NOT Animate & Reduced Motion

- Never write `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).
- Never start modals/sheets/toasts from `scale(0)` or write bare `:hover` outside `@media (hover: hover)`.
- Never use bare `v-if` without transition on sheets/modals/toasts.
- **`prefers-reduced-motion: reduce`**: `core` = `reduce-to-fade` (`0.01ms`, zero displacement); `decorative` = `off` (Equalizer Canvas freezes on a clean static harmonic frame); `material` = `freeze`.
- **Verification Gate**: Run `sturdyui audit-motion --dir ./src --motion ./MOTION.md` before shipping.
