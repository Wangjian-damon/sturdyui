---
sturdyui_contract: design
version: "1.0"
project: "Sturdy UI Motion Showcase"
authority: contract-is-source-of-truth
surface_polarity: light
genre: editorial-content
spacing_grid_pt: 4
platforms: [h5-react, weapp-taro]
motion_contract: ./MOTION.md
---

# DESIGN.md — Sturdy UI Motion Showcase

> The locked design system for **Sturdy UI Motion Showcase**. Read this file together with `./MOTION.md` before building any new page, dialog, empty/error state, or incremental feature.
> - **When an explicit Figma/Lanhu design exists**: follow the design spec (this file guards cross-page drift).
> - **When adding a new feature WITHOUT a dedicated design mockup**: treat this file as the **authoritative design specification** — reuse the tokens, typography, controls, and components below so new pages look natively designed by the same team.

## 1. System
- **Genre**: editorial-content
- **Surface Polarity**: light
- **Target Platforms**: h5-react, weapp-taro
- **Grid Unit**: 4pt
- **Fonts**: Display `"Google Sans Flex", system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", MiSans, "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif` · Body `"Google Sans Flex", system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", MiSans, "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif` · Mono `SFMono-Regular, Menlo, Monaco, Consolas, monospace`

## 2. Color & Surface Tokens

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `brandAccent` | `--color-brand-primary` | `#059669` | Warm editorial terracotta accent for primary action & active indicator |
| `brandSoft` | `--color-brand-soft` | `#FFEDD5` | Warm tint badge & active tag fill |
| `bgPrimary` | `--color-bg-page` | `#F8EEED` | Warm paper reading canvas |
| `surfaceCard` | `--color-surface-card` | `#FFFFFF` | Clean elevated article & player surface |
| `surfaceSubtle` | `--color-surface-subtle` | `#F3EFE8` | Subtle paper band & input container |
| `textPrimary` | `--color-text-primary` | `#111215` | Tier-1 warm ink headings & titles |
| `textSecondary` | `--color-text-secondary` | `#57534E` | Tier-2 reading summaries & body prose |
| `textMuted` | `--color-text-muted` | `#78716C` | Tier-3 author, duration & date metadata |
| `borderSubtle` | `--color-border-subtle` | `#E7E2D8` | Warm hairline rules & card dividers |
| `semanticSuccess` | `--color-semantic-success` | `#15803D` | Saved & completed reading states |
| `semanticWarning` | `--color-semantic-warning` | `#B45309` | Queued & reminder states |
| `semanticDanger` | `--color-semantic-danger` | `#B91C1C` | Destructive removal & errors |

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `hero-metric` | `28pt` | `700` | `1.25` | Featured editorial headline |
| `page-title` | `22pt` | `700` | `1.3` | Masthead & section display title |
| `section` | `17pt` | `600` | `1.4` | Story & episode titles |
| `body` | `15pt` | `400` | `1.6` | Comfortable reading prose |
| `caption` | `13pt` | `400` | `1.45` | Byline, duration & publication dates |

- **Spacing Scale (pt)**: `4 / 8 / 12 / 16 / 24 / 32 / 40`
- **Corner Radius Scale (pt)**: `4 / 8 / 12 / 16 / 32 / 999`

## 4. Controls & Reusable Components

### Controls
- **primary**: Solid --color-brand-primary CTA, radius 32pt, min-height 44pt; at most ONE primary CTA per viewport/dialog
- **secondary**: Outline / ghost surface matching primary radius (32pt) and min-height (44pt)
- **destructive**: Visually separated from primary confirm button (never flush with equal weight); requires inline confirmation for irreversible actions
- **card**: Surface --color-surface-card, radius 12pt, generous inner padding (>=16pt), avoid nested cards-inside-cards
- **input**: Persistent left-aligned label above field, radius 8pt, min-height 44pt, font-size >=16px on mobile Web/H5 to prevent iOS zoom

### Reusable Components (Import Before Rebuilding)
- _No brownfield components indexed yet. Add shared primitives here as the project grows._

## 5. New Feature Growth Rules (No-Figma Playbook)

- Spacing follows a strict 4pt grid (4 / 8 / 12 / 16 / 24 / 32 / 40pt); keep inner-group spacing strictly tighter than inter-section spacing.
- Left-Fluid / Right-Rigid rows: text/title side uses `flex: 1; min-width: 0` with `line-clamp` or `ellipsis`, while prices/tags/buttons keep `flex-shrink: 0; white-space: nowrap`.
- Numeric & currency values MUST use `font-variant-numeric: tabular-nums` (SwiftUI `.monospacedDigit()`) to eliminate horizontal jitter.
- All interactive controls & small icon buttons enforce `>= 44x44pt` touch hit area and four states (`loading / empty / error / ready`) plus visible `:focus-visible`.
- Generous reading rhythm: keep comfortable 1.6 body line-height and 20-24pt breathing room between content blocks.
- Moodboard Visual DNA (concord-net.github.io/FlClash/zh/): polarity=light, canvas=#F8EEED, primary=#059669, colorfulness=0.206. Use extracted swatches as original design grammar without copying third-party brands or artwork.
- Webpage Structural DNA (landing-sections · 1440x900): Top header / navigation bar; Up to 5-column responsive grid; Typography scale: H1 ~397.4px / body ~17px. Mirror this layout skeleton and surface craft (flat-minimal) while keeping all branding, copy, and assets 100% original.

## 6. Do NOT

- Do NOT invent off-palette hex colors, ad-hoc radii, or cliché purple-blue gradients when building new features without Figma specs.
- Do NOT re-implement existing components listed in `Reusable Components` — import and extend them instead.
- Do NOT place two equal-weight primary CTAs side-by-side or rely solely on disappearing input placeholders without labels.
- Do NOT override an explicit Figma/Lanhu design spec with generic defaults — when a design spec exists, follow the design spec and log intentional deviations under `## Variants`.
- Do NOT use cold sterile gray/purple SaaS clichés or dense multi-badge clutter on editorial reading surfaces.

## Variants

- _Record intentional page-level exceptions or campaign overrides here instead of silently breaking tokens._
