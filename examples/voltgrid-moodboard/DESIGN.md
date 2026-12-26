---
sturdyui_contract: design
version: "1.0"
project: "VoltGrid"
authority: contract-is-source-of-truth
surface_polarity: light
genre: ev-energy-mobility-editorial
spacing_grid_pt: 4
platforms: [h5-vue]
motion_contract: ./MOTION.md
---

# DESIGN.md — VoltGrid (Moodboard Reference-to-Contract)

> Visual DNA extracted from a light editorial mobility moodboard (Editorial Light Fog Canvas + Pure White Cards + Warm Charcoal Obsidian CTA + Electric Blue Active Highlight + Soft Pastel Metric Tiles) applied to **VoltGrid**, an original EV Fast-Charging Station & Live Session Manager. All brand names, copy, components, telemetry data, and procedurally rendered illustrations (`scripts/render-voltgrid-assets.mjs`) are 100% original and MIT-licensed.

## 1. System
- **Genre**: ev-energy-mobility-editorial
- **Surface Polarity**: light
- **Target Platforms**: h5-vue
- **Grid Unit**: 4pt
- **Fonts**: Display `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif` · Body `-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif` · Mono `'SF Mono', SFMono-Regular, Menlo, Monaco, monospace`

## 2. Color & Surface Tokens

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `brandAccent` | `--color-brand-primary` | `#23201E` | Warm charcoal-obsidian primary CTA pills, active filter chips & active tab capsule |
| `brandAccentHover` | `--color-brand-primary-hover` | `#35312E` | Desktop hover surface for charcoal primary controls |
| `brandBlue` | `--color-brand-blue` | `#2563EB` | Active SoC radial gauge progress arc, selected curve highlight & charging indicator |
| `brandBlueInk` | `--color-brand-blue-ink` | `#1D4ED8` | High-contrast electric blue status ink on white/pastel surfaces (>= 5.6:1 WCAG AA) |
| `brandBlueSoft` | `--color-brand-blue-soft` | `#DCEEFF` | Peak Power telemetry tile, off-peak tariff badge & canopy hero tint |
| `accentVioletSoft` | `--color-accent-violet-soft` | `#ECE4FF` | Energy Delivered telemetry tile & session count summary tile |
| `accentRoseSoft` | `--color-accent-rose-soft` | `#FCE5E5` | Time Remaining telemetry tile & stop-session warning highlight |
| `bgPrimary` | `--color-bg-page` | `#F3F5F8` | Editorial light fog page canvas |
| `surfaceCard` | `--color-surface-card` | `#FFFFFF` | Pure white floating cards, persistent sheets & circular icon buttons |
| `surfaceSubtle` | `--color-surface-subtle` | `#EAEEF4` | Inactive filter chips, radial gauge track, bar tracks & switch off-track |
| `onBrand` | `--color-on-brand` | `#FFFFFF` | High-contrast foreground text on warm charcoal & electric blue fills |
| `textPrimary` | `--color-text-primary` | `#171615` | Tier-1 hero SoC percentage, ledger kWh total, station titles & prices |
| `textSecondary` | `--color-text-secondary` | `#474B56` | Tier-2 subtitles, connector specs & receipt dates |
| `textMuted` | `--color-text-muted` | `#5B6170` | Tier-3 chart ticks, distance metadata & secondary notes (>= 5.2:1 WCAG AA) |
| `borderSubtle` | `--color-border-subtle` | `#E1E5ED` | Subtle hairlines, card dividers & bottom navigation top rule |
| `semanticSuccess` | `--color-semantic-success` | `#15803D` | Open stall availability ink, CO₂ saved badge & active grid clean mix |
| `semanticSuccessSoft` | `--color-semantic-success-soft` | `#DCFCE7` | Open stall availability pill & eco savings fill |
| `semanticDanger` | `--color-semantic-danger` | `#B91C1C` | Destructive End Session action ink (>= 6.3:1 on white) |

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `hero-metric` | `28pt` | `700` | `1.15` | Live SoC gauge readout (`68%`), monthly energy ledger (`248 kWh`, tabular-nums) |
| `page-title` | `20pt` | `700` | `1.25` | `VoltGrid` brand header & view headings |
| `section` | `15pt` | `700` | `1.35` | Station feed heading, Power Delivery heading & telemetry tile values |
| `body` | `14pt` | `500` | `1.45` | Station hub names, filter chips, toggle rows & primary CTA buttons |
| `caption` | `12pt` | `500` | `1.35` | Connector labels, distances, tariff captions & chart window ticks |

- **Spacing Scale (pt)**: `4 / 8 / 12 / 16 / 20 / 24 / 32`
- **Corner Radius Scale (pt)**: `10 / 16 / 22 / 28 / 999`

## 4. Controls & Reusable Components

### Controls
- **primary**: Solid `--color-brand-primary` (`#23201E`) warm charcoal pill (`radius 999pt`, `min-height 52pt`) for Reserve Stall and Pause/Resume Session actions
- **secondary**: Pure white or `--color-surface-subtle` pill (`radius 999pt`, `min-height 44pt`) for filter chips, Target SoC pills & curve window toggles
- **destructive**: Clearly separated `--color-accent-rose-soft` (`#FCE5E5`) + `--color-semantic-danger` (`#B91C1C`) button opening a persistent confirmation sheet before ending a live charging session
- **card**: 22–28pt pure white cards (`#FFFFFF`) over `#F3F5F8` fog canvas; soft pastel telemetry tiles (`#DCEEFF`, `#ECE4FF`, `#FCE5E5`) inside the Charge screen without nested box chrome

### Reusable Components (Import Before Rebuilding)
- `SocRadialGauge` (`src/components/SocRadialGauge.vue`): Interactive SVG State-of-Charge radial gauge with GPU-rotated Target SoC marker (`70% / 80% / 90% / 100%`) updating estimated finish time live.
- `PowerCurveChart` (`src/components/PowerCurveChart.vue`): Selectable `15m / 30m / Full` power delivery bars driven purely via compositor `transform: scaleY`.
- `StationReserveSheet` (`src/components/StationReserveSheet.vue`): Persistent always-mounted stall reservation drawer with smooth CSS compositor enter/exit and `:inert`.
- `EndSessionSheet` (`src/components/EndSessionSheet.vue`): Persistent confirmation drawer for stopping an active DC fast-charging session.
- `ReceiptBreakdownSheet` (`src/components/ReceiptBreakdownSheet.vue`): Persistent billing receipt drawer detailing energy delivered, peak power, tariff tier & CO₂ avoided.
- `VoltGlyph` (`src/components/VoltGlyph.vue`): Crisp geometric SVG icon suite (zero emojis).

## 5. New Feature Growth Rules (No-Figma Playbook)

- Preserve calm high-contrast breathing room between `#FFFFFF` cards and `#F3F5F8` fog canvas; reserve `#23201E` for primary decisions and `#2563EB` for live electric energy state.
- Use bespoke flat-editorial EV canopy & vehicle PNG illustrations (`src/assets/*.png`) produced by supersampled Canvas pipelines (`scripts/render-voltgrid-assets.mjs`).
- Enforce `tabular-nums` on every kW, kWh, `%`, tariff rate (`$0.34/kWh`), distance, and remaining minute counter, plus `>= 44x44pt` touch targets and `:focus-visible`.

## 6. Do NOT

- Do NOT write literal CSS colors or font stacks outside `src/styles/tokens.css`, `transition: all`, bare `:hover` outside `@media (hover: hover)`, or bare `v-if` overlay hard cuts.
- Do NOT animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`) on power bars, radial target markers, switches, or drawers — animate strictly via compositor `transform` and `opacity`.

## Variants

- _Record page-level overrides here._
