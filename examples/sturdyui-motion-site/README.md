# Sturdy UI — One-Take 120fps Motion Showcase (Dogfooded)

A 100% framework-free, standalone vanilla HTML / CSS / ES Modules official website for **Sturdy UI** (*AI-generated UI that survives real content*), built directly from `DESIGN.md` and `MOTION.md` contracts extracted by **Sturdy UI itself** (`sturdyui export-contracts --name "Sturdy UI Motion Showcase" --url https://concord-net.github.io/FlClash/zh/ --accent "#0F9D6E" --out-dir examples/sturdyui-motion-site`).

## Full 8-Section One-Take Choreography

1. **Seamless Overlapping Hero → Ratchet Core Portal (`#top` + `#core`)** — `#core` fully overlaps `#top` (`margin-top: -220vh` on desktop / `-190vh` on mobile) with `clip-path: circle()` applied directly to `#core`'s live sticky Canvas 2D pinned at `top: 0`, so scrolling expands a pure circular window straight into the zooming `Ratchet` core with zero seam.
2. **One-Take Shared-Anchor Canvas Engine (`#core`)** — A single white scalloped cookie-12 anchor travels continuously across Stage A (`Ratchet` wordmark zoom) → Stage B (5→5 3-lane de Casteljau Bezier gate routing) → Stage C (vertex-morphed organic polar radar benchmark), with zero `getBoundingClientRect()` inside `rAF` and zero opacity pop-cuts.
3. **Dual Opposing Marquee (`#inputs`)** — Infinite opposite-direction superellipse tracks with hover pause and an accessible WCAG 2.2.2 Pause/Resume toggle.
4. **Unified 3-Phase Craft & Responsive Morph Lens (`#craft`)** — Zero-reflow High-DPI Canvas 2D `375×812 ↔ 1440×900` continuous morph (zero `style.width/height` mutations in `rAF`) seamlessly transitioning into an isometric `preserve-3d` exploded luminance stack and a mathematically exact unclipped G2 Superellipse vs. Circular Arc curvature comb.
5. **Fractional-Scrubbed 3D Capability Deck (`#features`)** — Pixel-by-pixel continuous card peeling driven by frame-rate-independent exponential damping (`1 - Math.exp(-lambda * dt)`), hosting 5 interactive Sturdy UI micro-widgets (Gate L1–L3 toggles, 5-state Chaos Sandbox, 64-bit `dHash` grid, animated SVG dotted MCP wires, and Offline Signoff keycaps).
6. **Dynamic Tonal Theme Studio (`#theme`)** — 8 Material Expressive organic shape swatches × 4 styles × System/Light/Dark (`<meta name="color-scheme">` + `light-dark()` + `@property`) with scroll-driven organic `clip-path: path(...)` wavefront theme reveals.
7. **Who It's For — Role Capability Matrix & AI Model Pairing (`#personas`)** — Interactive switcher across 4 real-world roles (AI Vibe Coder, Traditional Frontend, Backend + Light Frontend, PM / UI Designer) with honest capability boundaries, deliverables, and an AI model tier fit guide.
8. **Quickstart, Release Highlights & Variable-Font Footer (`#install`, `#foot`)** — WAI-ARIA quickstart tabs + searchable inline release highlights, staggered `ROND` variable-font split-letter parallax footer, bidirectional scrolling wave seams, and fixed bottom SVG Vernier Chapter Ruler.

## Preview Locally

```bash
python3 -m http.server 4173 --directory examples/sturdyui-motion-site
# Open http://localhost:4173
```
