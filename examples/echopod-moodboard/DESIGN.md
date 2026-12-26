---
sturdyui_contract: design
version: "1.0"
project: "EchoPod"
authority: contract-is-source-of-truth
surface_polarity: light
genre: expressive-editorial-audio
spacing_grid_pt: 4
platforms: [h5-vue]
motion_contract: ./MOTION.md
---

# DESIGN.md — EchoPod (Moodboard Reference-to-Contract)

> Editorial light-canvas color-blocking grammar paired with obsidian tactile pills for **EchoPod**, a Podcast Queue, Chapter Player & Timestamped Clip Notes mobile app. All brand names, copy, components, and procedurally generated geometric cover artwork (`scripts/render-echopod-assets.mjs`) are 100% original and MIT-licensed. Read alongside `./MOTION.md` before building or extending any screen.

## 1. System
- **Genre**: expressive-editorial-audio
- **Surface Polarity**: light
- **Target Platforms**: h5-vue
- **Grid Unit**: 4pt
- **Fonts**: Display `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif` · Body `-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif` · Mono `'SF Mono', SFMono-Regular, Menlo, Monaco, monospace`

## 2. Color & Surface Tokens

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `brandAccent` | `--color-brand-primary` | `#111215` | High-contrast obsidian CTA pills (`Play`, `+ New Clip`, `Pause`), active filter chips & timestamp badges |
| `brandPeriwinkle` | `--color-brand-periwinkle` | `#AEB9FF` | Editorial Periwinkle Featured Series card & quote card color block |
| `brandPeriwinkleDeep` | `--color-brand-periwinkle-deep` | `#8E9EFF` | Active waveform harmonics & focus accents |
| `brandSoft` | `--color-brand-soft` | `#E7EBFF` | Active bottom tab pill tint & active chapter highlight surface |
| `accentLilac` | `--color-accent-lilac` | `#E1BAFF` | Pastel Lilac Player acoustic stage & editorial quote card surface |
| `accentAmber` | `--color-accent-amber` | `#EE9F42` | Warm Marigold Amber Editor's Pick card & featured quote card surface |
| `accentAmberSoft` | `--color-accent-amber-soft` | `#FFF0DC` | Warm subtle badge & starred highlight tint |
| `bgPrimary` | `--color-bg-page` | `#F6F7FB` | Studio Light Canvas across Discover, Player & Clips screens |
| `surfaceCard` | `--color-surface-card` | `#FFFFFF` | Pure White Up Next Queue, Chapter List, quote cards & bottom sheets |
| `surfaceSubtle` | `--color-surface-subtle` | `#F1F2F6` | Neutral pill tracks, duration tags & input fields |
| `surfaceObsidian` | `--color-surface-obsidian` | `#111215` | High-contrast obsidian playback button, timestamp pills & toast banner |
| `onObsidian` | `--color-on-obsidian` | `#FFFFFF` | Crisp foreground text & icons on obsidian surfaces |
| `textPrimary` | `--color-text-primary` | `#111215` | Tier-1 editorial headings, episode titles, quotes & primary metrics |
| `textOnPastel` | `--color-text-on-pastel` | `#20232E` | High-contrast secondary metadata on amber, periwinkle & lilac surfaces (>= 6.5:1 AA) |
| `textSecondary` | `--color-text-secondary` | `#4B5060` | Tier-2 show subtitles, descriptions & timestamps on white cards |
| `textMuted` | `--color-text-muted` | `#5A6072` | Tier-3 metadata captions & inactive tab labels (>= 5.5:1 WCAG AA on #F6F7FB) |
| `borderSubtle` | `--color-border-subtle` | `#E3E5EE` | Circular icon button hairlines, queue dividers & card strokes |
| `semanticSuccess` | `--color-semantic-success` | `#15803D` | Saved clip confirmation & queued check state |
| `semanticDanger` | `--color-semantic-danger` | `#DC2626` | Validation warning & destructive reset affordance |

## 3. Typography, Spacing & Radius Scale

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `hero-metric` | `24pt` | `700` | `1.22` | Editorial masthead wordmark & section lead titles with tight tracking (-0.025em) |
| `page-title` | `20pt` | `700` | `1.25` | Player episode title, Now Playing header & sheet titles |
| `section` | `16pt` | `600` | `1.3` | Featured card titles (`Compilers at Scale`, `Craft & Constraint`) & list headers |
| `body` | `14pt` | `500` | `1.45` | Filter chips, episode rows, chapter names & quote body text |
| `caption` | `12pt` | `500` | `1.35` | Weekly listening counter, durations, monospace timestamps & speed badges (`tabular-nums`) |

- **Spacing Scale (pt)**: `4 / 8 / 12 / 16 / 20 / 24 / 32`
- **Corner Radius Scale (pt)**: `12 / 18 / 24 / 28 / 999`

## 4. Controls & Reusable Components

### Controls
- **primary**: Solid `--color-brand-primary` (`#111215`) obsidian pill CTA (`radius 999pt`, `min-height 44pt`) anchoring Play/Pause, active filter chips, and `+ New Clip`
- **secondary**: Pure white or `--color-surface-subtle` pill (`radius 999pt`, `min-height 44pt`) with crisp 1px border on light surfaces
- **card**: Generous 24–28pt squircle cards with 16–20pt inner padding; crisp single-hue color blocking (`#EE9F42`, `#AEB9FF`, `#E1BAFF`, `#FFFFFF`) with zero nested cards-inside-cards
- **input**: Persistent left-aligned labeled inputs and textareas (`radius 12–18pt`, `min-height 48pt`, `font-size >= 16px` on mobile Web/H5 to prevent iOS Safari zoom)

### Reusable Components (Import Before Rebuilding)
- `EqualizerCanvas` (`src/components/EqualizerCanvas.vue`): Live HTML5 Canvas subtle equalizer waveform visualizer responding to Play/Pause state; freezes cleanly under `prefers-reduced-motion: reduce`.
- `SeriesEpisodesSheet` (`src/components/SeriesEpisodesSheet.vue`): Persistent always-mounted safe-area bottom sheet (`340ms` enter / `160ms` exit + `:inert`) for browsing & queueing episodes in `Craft & Constraint`.
- `SleepTimerSheet` (`src/components/SleepTimerSheet.vue`): Persistent always-mounted safe-area bottom sheet for sleep timer presets (`Off`, `10 min`, `15 min`, `30 min`, `End of chapter`).
- `NewClipSheet` (`src/components/NewClipSheet.vue`): Persistent always-mounted safe-area bottom sheet with accessible `>= 16px` timestamp & quote fields to capture new timestamped clip notes.
- `EchoGlyph` (`src/components/EchoGlyph.vue`): Crisp geometric SVG icon suite (zero emojis).

## 5. New Feature Growth Rules

- Preserve the editorial **Color-Block + Obsidian Pill** visual grammar: studio light canvas (`#F6F7FB`), saturated editorial cards (`#EE9F42`, `#AEB9FF`, `#E1BAFF`), crisp white lists (`#FFFFFF`), and obsidian action pills (`#111215`).
- Generate podcast cover artwork deterministically via `scripts/render-echopod-assets.mjs` (`src/assets/cover-*.png`) rendered with `object-fit: cover` inside rounded square frames (zero `IMAGE_CONTAINER_CLIP`).
- Enforce Left-Fluid / Right-Rigid queue & chapter rows (`flex: 1; min-width: 0` + `ellipsis` vs `flex-shrink: 0; white-space: nowrap`), `tabular-nums` on every duration/timestamp/speed readout, and `>= 44x44pt` touch hit targets on every interactive button.
- Keep main tab switches and tag filters strictly `0ms`; animate only compositor properties (`transform`, `opacity`) on sheets, chapter progress indicators, and button press detents.

## 6. Do NOT

- Do NOT write literal hex/rgba values outside `src/styles/tokens.css`, `transition: all`, bare `:hover` outside `@media (hover: hover)`, or bare `v-if` overlay hard cuts.
- Do NOT scatter emoji icons across tabs, chips, headings, or controls — use crisp geometric SVG icons.
- Do NOT keep HTML5 Canvas equalizer animation frames running when `prefers-reduced-motion: reduce` is active (freeze immediately to a crisp static harmonic profile).
