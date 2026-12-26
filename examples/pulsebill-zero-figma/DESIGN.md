---
sturdyui_contract: design
version: "1.0"
project: "PulseBill"
authority: contract-is-source-of-truth
surface_polarity: light
genre: consumer-mobile-tactile
spacing_grid_pt: 4
platforms: [h5-vue]
motion_contract: ./MOTION.md
---

# DESIGN.md — PulseBill

> The locked design system for **PulseBill**. Read this file together with `./MOTION.md` before building any new page, dialog, empty/error state, or incremental feature.
> - **When an explicit Figma/Lanhu design exists**: follow the design spec (this file guards cross-page drift).
> - **When adding a new feature WITHOUT a dedicated design mockup**: treat this file as the **authoritative design specification** — reuse the tokens, typography, controls, and components below so new pages look natively designed by the same team.

## 1. System
- **Genre**: consumer-mobile-tactile
- **Surface Polarity**: light
- **Target Platforms**: h5-vue
- **Grid Unit**: 4pt
- **Fonts**: Display `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', sans-serif` · Body `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', sans-serif` · Mono `'SF Mono', SFMono-Regular, Menlo, Monaco, monospace`

## 2. Color & Surface Tokens

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `brandAccent` | `--color-brand-primary` | `#0E7490` | Single tactile brand accent for primary CTA, active filter & focus ring |
| `brandSoft` | `--color-brand-soft` | `#ECFEFF` | Soft tinted pill, active chip & icon badge background |
| `brandInk` | `--color-brand-ink` | `#155E75` | High-contrast accent foreground on soft brand tint |
| `bgPrimary` | `--color-bg-page` | `#F2F2F7` | iOS-inspired grouped light neutral canvas |
| `surfaceCard` | `--color-surface-card` | `#FFFFFF` | Clean elevated card & bottom-sheet surface |
| `surfaceSubtle` | `--color-surface-subtle` | `#F8FAFC` | Subtle inset field & segmented-control track |
| `textPrimary` | `--color-text-primary` | `#0F172A` | Tier-1 primary headings, subscription names & hero totals |
| `textSecondary` | `--color-text-secondary` | `#475569` | Tier-2 descriptions, billing notes & secondary labels |
| `textMuted` | `--color-text-muted` | `#64748B` | Tier-3 dates, billing cycles & helper captions (WCAG AA readable) |
| `borderSubtle` | `--color-border-subtle` | `#E2E8F0` | Restrained hairline dividers & control borders |
| `semanticSuccess` | `--color-semantic-success` | `#15803D` | Paid, active & savings positive status |
| `semanticSuccessSoft` | `--color-semantic-success-soft` | `#DCFCE7` | Success status pill background |
| `semanticWarning` | `--color-semantic-warning` | `#B45309` | Renewing soon & cycle reminder badges |
| `semanticWarningSoft` | `--color-semantic-warning-soft` | `#FEF3C7` | Warning status pill background |
| `semanticDanger` | `--color-semantic-danger` | `#DC2626` | Paused/overdue alerts & destructive delete actions |
| `semanticDangerSoft` | `--color-semantic-danger-soft` | `#FEE2E2` | Danger badge & inline alert background |

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `hero-metric` | `34pt` | `700` | `1.15` | Primary monthly/annual total with tabular-nums & tight tracking (-0.02em) |
| `page-title` | `22pt` | `700` | `1.25` | Top large navigation title |
| `section` | `16pt` | `600` | `1.35` | Group & sheet headings |
| `body` | `15pt` | `400` | `1.45` | Item titles & primary interactive labels |
| `caption` | `13pt` | `400` | `1.4` | Renewal countdown, cycle tags & helper metadata |

- **Spacing Scale (pt)**: `4 / 8 / 12 / 16 / 20 / 24 / 32`
- **Corner Radius Scale (pt)**: `8 / 12 / 16 / 22 / 999`

## 4. Controls & Reusable Components

### Controls
- **primary**: Solid --color-brand-primary CTA, radius 999pt (pill), min-height 44pt; at most ONE primary CTA per viewport/dialog
- **secondary**: Outline / ghost surface matching primary radius (999pt (pill)) and min-height (44pt)
- **destructive**: Visually separated from primary confirm button (never flush with equal weight); requires inline confirmation for irreversible actions
- **card**: Surface --color-surface-card, radius 16pt, generous inner padding (>=16pt), avoid nested cards-inside-cards
- **input**: Persistent left-aligned label above field, radius 12pt, min-height 44pt, font-size >=16px on mobile Web/H5 to prevent iOS zoom

### Reusable Components (Import Before Rebuilding)
- _No brownfield components indexed yet. Add shared primitives here as the project grows._

## 5. New Feature Growth Rules (No-Figma Playbook)

- Spacing follows a strict 4pt grid (4 / 8 / 12 / 16 / 20 / 24 / 32pt); keep inner-group spacing strictly tighter than inter-section spacing.
- Left-Fluid / Right-Rigid rows: text/title side uses `flex: 1; min-width: 0` with `line-clamp` or `ellipsis`, while prices/tags/buttons keep `flex-shrink: 0; white-space: nowrap`.
- Numeric & currency values MUST use `font-variant-numeric: tabular-nums` (SwiftUI `.monospacedDigit()`) to eliminate horizontal jitter.
- All interactive controls & small icon buttons enforce `>= 44x44pt` touch hit area and four states (`loading / empty / error / ready`) plus visible `:focus-visible`.
- Group related controls inside generous 16pt-radius white cards with 16-20pt inner padding over #F2F2F7 canvas; use single hairline row separators inset cleanly from leading icons.
- Use persistent safe-area bottom sheets (22pt top corners, 240-340ms tactile enter / 160ms exit) for creation forms & pickers instead of jarring full-page modal jumps.
- Product Brief Direction (apple-tactile): 极简个人订阅与账单管家：追踪月度/年度周期订阅、即将续费提醒、分类筛选、折叠明细与一键记账，Apple Tactile 消费级浅色克制风

## 6. Do NOT

- Do NOT invent off-palette hex colors, ad-hoc radii, or cliché purple-blue gradients when building new features without Figma specs.
- Do NOT re-implement existing components listed in `Reusable Components` — import and extend them instead.
- Do NOT place two equal-weight primary CTAs side-by-side or rely solely on disappearing input placeholders without labels.
- Do NOT override an explicit Figma/Lanhu design spec with generic defaults — when a design spec exists, follow the design spec and log intentional deviations under `## Variants`.
- Do NOT invent purple-to-blue gradients, heavy dark drop shadows, or nested cards-inside-cards on consumer utility views.
- Do NOT copy third-party app logos or trademarked iconography — use crisp geometric custom SVG monograms/icons aligned with the palette.

## Variants

- _Record intentional page-level exceptions or campaign overrides here instead of silently breaking tokens._
