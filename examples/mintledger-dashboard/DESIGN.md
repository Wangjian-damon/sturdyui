---
sturdyui_contract: design
version: "1.0"
project: "MintLedger"
authority: contract-is-source-of-truth
surface_polarity: dark
genre: fintech-treasury-precision
spacing_grid_pt: 4
platforms: [h5-react]
motion_contract: ./MOTION.md
---

# DESIGN.md — MintLedger (Mode 3 Moodboard Reference-to-Contract)

> Visual DNA extracted offline via `sturdyui export-contracts --moodboard` (`surfacePolarity=dark`, obsidian `#0C0C0E`, graphite `#1E1F20`, mint emerald `#31CB86` / `#286B4E`, deep violet `#432D64`, `colorfulnessScore=0.652`, `recommendedArchetype=linear-craft`) and applied to **MintLedger**, an original Indie Studio Treasury & Automated Payout Split Dashboard. All brand names, client streams, components, data models, and procedurally rendered visual assets (`scripts/render-mintledger-assets.mjs`) are 100% original and MIT-licensed.

## 1. System
- **Genre**: fintech-treasury-precision
- **Surface Polarity**: dark (`color-scheme: dark` declared on `<meta>` and `:root`)
- **Target Platforms**: h5-react (Desktop `1440x900` primary, responsive down to `320pt` narrow chaos viewport)
- **Grid Unit**: 4pt
- **Fonts**: Display `'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif` · Body `'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif` · Mono `'JetBrains Mono', 'SF Mono', SFMono-Regular, Menlo, monospace`

## 2. Color & Surface Tokens

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| `brandAccent` | `--color-brand-primary` | `#31CB86` | Mint emerald primary CTA (`+ Request payout`), active brand mark, runway split highlight & peak heatmap intensity |
| `brandAccentHover` | `--color-brand-primary-hover` | `#47DD9B` | Desktop `@media (hover: hover)` hover fill for primary CTA |
| `brandAccentBright` | `--color-brand-bright` | `#6EE7B7` | Mint emerald positive growth ink (`+21%`) & timeline split bars (>= 9.5:1 on obsidian) |
| `brandAccentDeep` | `--color-brand-deep` | `#286B4E` | Extracted secondary emerald tone for runway split card wash, ribbons & mid heatmap cells |
| `onBrand` | `--color-on-brand` | `#071510` | High-contrast dark obsidian ink over mint CTA fills (>= 9.8:1 WCAG AAA) |
| `accentViolet` | `--color-accent-violet` | `#7C5CFF` | Tax reserve split bar, quarterly progress fill, Q4 tax timeline highlight & active nav count pill |
| `accentVioletBright` | `--color-accent-violet-bright` | `#A78BFA` | High-contrast lavender text for tax deadlines (`19 days left`, >= 6.4:1 on card) |
| `accentVioletSoft` | `--color-accent-violet-soft` | `rgba(124, 92, 255, 0.16)` | Translucent violet wash for active nav badge & tax reserve pills |
| `accentVioletDeep` | `--color-accent-violet-deep` | `#432D64` | Extracted deep plum-violet tone for quarterly tax progress gradient base |
| `bgPrimary` | `--color-bg-page` | `#0C0C0E` | Outer obsidian application frame & far-left navigation rail |
| `bgShell` | `--color-bg-shell` | `#121418` | Main workspace sidebar & bento stage canvas |
| `surfaceCard` | `--color-surface-card` | `#17191F` | Primary bento cards, money-flow stage & drawer body |
| `surfaceElevated` | `--color-surface-elevated` | `#1E2129` | Nested source rows, segmented control tracks, quick-action tiles & timeline bars |
| `surfaceSubtle` | `--color-surface-subtle` | `#262A34` | Hover surfaces, inactive filter pills, gauge tracks & input fields |
| `textPrimary` | `--color-text-primary` | `#F4F6F9` | Tier-1 hero balances (`$11,400`, `$5,400`, `$29,420`), section headings & amounts |
| `textSecondary` | `--color-text-secondary` | `#A6AEBC` | Tier-2 subtitles, client invoice codes & row metadata (>= 7.3:1 on `#17191F`) |
| `textMuted` | `--color-text-muted` | `#8B94A5` | Tier-3 axis labels, day headers & keyboard hints (>= 5.4:1 WCAG AA on `#17191F`) |
| `borderSubtle` | `--color-border-subtle` | `#262A34` | Crisp 1px structural borders & section hairlines |
| `borderStrong` | `--color-border-strong` | `#353B49` | Focused inputs, active segment pill & hovered card edges |
| `semanticDanger` | `--color-semantic-danger` | `#F87171` | Frozen card lock notice & expense debit emphasis (>= 6.5:1 on `#17191F`) |

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `hero-metric` | `26pt` | `700` | `1.15` | Card spendable balance (`$11,400`), donut split total (`$5,400`), KPI readouts (`tabular-nums`) |
| `page-title` | `20pt` | `600` | `1.25` | Top bar workspace view title (`Overview`, `Split rules`, `Payout ledger`) |
| `section` | `16pt` | `600` | `1.3` | Bento card titles (`Money flow`, `Revenue`, `When clients settle`, `Tax reserve 2026`, `Cash-flow schedule`) |
| `body` | `14pt` | `500` | `1.45` | Navigation items, client stream names, vault titles & drawer fields |
| `caption` | `12pt` | `500` | `1.35` | Invoice IDs, dates, heatmap legend, quarterly labels & timeline tags |

- **Spacing Scale (pt)**: `4 / 8 / 12 / 16 / 20 / 24` (`--space-bento-gap: 16px`, `--space-card-inner: 12px`)
- **Corner Radius Scale (pt)**: `8 / 12 / 16 / 20 / 999`

## 4. Controls & Reusable Components

### Controls
- **primary**: Solid `--color-brand-primary` (`#31CB86`) pill CTA with `--color-on-brand` (`#071510`) ink (`radius 999pt`, `min-height 44pt`); strictly ONE high-emphasis primary CTA per viewport (`+ Request payout`)
- **secondary**: `--color-surface-elevated` (`#1E2129`) with 1px `--color-border-subtle` hairline (`radius 12pt`, `min-height 44pt`) for `Edit rule`, timeframe pills, filter chips & quick actions
- **destructive**: Visually separated danger-bordered freeze action inside card quick-actions
- **card**: `--color-surface-card` (`#17191F`) with `1px solid var(--color-border-subtle)`, `radius 16pt`, inner padding `16pt × 20pt`, strictly tighter inner spacing (`12pt`) than outer bento grid gap (`16pt`)
- **input**: Persistent left-aligned `<label>` (or `aria-label` on toolbar search), `--color-surface-elevated` fill, `min-height 44pt`, `font-size: 16px` across viewports to prevent mobile iOS Safari zoom

### Reusable Components (Import Before Rebuilding)
- `MoneyFlowCard` (`src/components/MoneyFlowCard.tsx`): Timeframe-reactive (`Month / Quarter / Year`) split-routing diagram with incoming client streams, responsive SVG flow ribbons, center segmented donut hub, and 3 destination allocation cards driven by compositor `scaleX` progress fills.
- `RevenueSplineCard` (`src/components/RevenueSplineCard.tsx`): Dual-series SVG revenue trend chart with dashed baseline comparison, selectable monthly data markers, and peak callout pill.
- `CadenceHeatmapCard` (`src/components/CadenceHeatmapCard.tsx`): 7×13 payout cadence matrix (`Mon`–`Sun` × `Oct`–`Dec`) highlighting Friday settlement concentration, on-time rate, and average wait days.
- `TaxReserveCard` (`src/components/TaxReserveCard.tsx`): Annual tax vault readout with `19 days left` deadline badge and `Q1`–`Q4` horizontal compositor `scaleX` progress bars.
- `CashflowTimelineCard` (`src/components/CashflowTimelineCard.tsx`): Multi-lane cash-flow Gantt schedule (`Dec 18`–`Jan 14`, Today marker `25`) inside a horizontally scrollable container (`overflow-x: auto`) so narrow viewports never bleed horizontally.
- `TreasurySidebar` (`src/components/TreasurySidebar.tsx`): Workspace header, view switcher, procedural mesh virtual card (`src/assets/treasury-card-mesh.png`), 4 quick-action controls (`Freeze`, `Details`, `Limits`, `Top up`), 4 live vaults, and operator badge (`src/assets/operator-avatar.png`).
- `SplitRuleDrawer` (`src/components/SplitRuleDrawer.tsx`): Always-mounted compositor slide-over drawer (`transform: translateX`) with `inert` background isolation and focus restoration for tuning Tax / Runway / Operating split percentages live.
- `PayoutRequestDrawer` (`src/components/PayoutRequestDrawer.tsx`): Always-mounted compositor slide-over drawer for drafting a new client payout request with live split preview and instant ledger addition.
- `PayoutDetailDrawer` (`src/components/PayoutDetailDrawer.tsx`): Always-mounted compositor slide-over drawer retaining exit content during dismiss transition.
- `MintGlyph` (`src/components/MintGlyph.tsx`): Crisp geometric SVG icon suite (zero emojis).

## 5. New Feature Growth Rules (No-Figma Playbook)

- Preserve strict dark-canvas hierarchy: `#0C0C0E` frame -> `#121418` shell -> `#17191F` bento card -> `#1E2129` nested control; reserve `#31CB86` for primary action/runway/positive trends and `#7C5CFF` for tax obligations.
- Enforce `min-width: 0` + explicit truncation (`text-overflow: ellipsis` or `overflow-wrap: anywhere`) on every flex/grid text column, with `flex-shrink: 0; font-variant-numeric: tabular-nums` on every currency readout and percentage badge.
- Maintain `g_outer >= g_inner` across all stacked bento cards (`16px` outer gap, `12px` inner gap) and avoid fixed card heights so `LONG_3X_STRESS` wraps cleanly without vertical padding collapse.
- Use CSS Container Queries (`container-type: inline-size`) on the money-flow and bento cards so components adapt gracefully from `1440px` desktop down to `320pt` narrow mobile.

## 6. Do NOT

- Do NOT hardcode hex colors outside `src/styles/tokens.css`, write `transition: all`, animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`), or place `:hover` outside `@media (hover: hover)`.
- Do NOT conditionally mount/unmount drawers or modals with bare `{open && <Drawer />}` hard cuts — keep drawers mounted with `inert` (and apply `inert` to background shell while open) and animate strictly via compositor `transform` + `opacity`.
- Do NOT lock body scroll with `overflow: hidden` on `html`/`body` (causes background layout shift); use `overscroll-behavior: contain` on overlay panels.

## Variants

- _Record intentional view-level overrides here._
