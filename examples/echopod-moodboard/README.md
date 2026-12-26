# EchoPod · Podcast Queue, Chapter Player & Clip Notes

Mode 3 (Moodboard Reference-to-Contract) showcase built with Vue 3 + Vite + Sturdy UI gates.

**EchoPod** translates an editorial light-canvas color-blocking visual grammar (`#F6F7FB` canvas, `#AEB9FF` periwinkle, `#E1BAFF` lilac, `#EE9F42` warm amber, `#111215` obsidian pills, `#FFFFFF` cards, 4pt spacing grid, and Apple/editorial motion rhythm) into an original **Podcast Queue, Chapter Player & Timestamped Clip Notes** mobile app with procedurally rendered geometric cover artwork (`scripts/render-echopod-assets.mjs`), a live HTML5 Canvas equalizer visualizer, compositor-only chapter navigation, and 3 persistent always-mounted safe-area sheets.

## Screens & Interactive Probes

- **Discover (`/?tab=discover`)**: Editorial masthead (`EchoPod` + `142m this week`), topic filter chips, Warm Amber Editor's Pick card (`Compilers at Scale`), Soft Periwinkle Featured Series card (`Craft & Constraint` -> `series-episodes-sheet` probe), and Clean White Up Next Queue.
- **Player (`/?tab=player`)**: Compact `Now Playing` header + Sleep Timer trigger (`sleep-timer-sheet` probe), Pastel Lilac artwork + live HTML5 Canvas equalizer stage, live playback controls (`-15s`, `Play/Pause`, `+30s`, `1.25x` speed cycler), and Interactive Chapter List with compositor-only active progress glide (`chapter-indicator-glide` probe).
- **Clips (`/?tab=clips`)**: Tag filter pills (`All`, `Quotes`, `Takeaways`, `Actions`), `+ New Clip` obsidian CTA (`new-clip-sheet` probe), and alternating color-blocked editorial quote cards with monospace timestamps, star & copy actions.

## Build & Gate Verification

```bash
pnpm install
node scripts/render-echopod-assets.mjs
pnpm build           # vue-tsc --noEmit && vite build
pnpm audit:motion    # static MOTION.md audit (100/100)
pnpm gate:sturdyui   # 3 screens x 5 chaos scenarios + L1/L1.5 + 4 live probes
```

Outputs are written to `.sturdyui-out/` (git-ignored):
- `.sturdyui-out/signoff-board.html`
- `.sturdyui-out/sturdyui-gate-summary.json`
- `.sturdyui-out/screenshots/`
