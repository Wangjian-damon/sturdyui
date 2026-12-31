---
name: sturdyui
description: >-
  Compile DESIGN.md and MOTION.md contracts with Sturdy UI (from Figma/Lanhu, a zero-Figma brief, a reference screenshot, or an existing webpage URL), audit static motion craft, run 5-state chaos geometry verification and interactive probes, and self-heal via data-sturdy-loc until G=100 with 0 blockers.
---

# Sturdy UI — Design Contract & Chaos-Geometry Verification Skill

Use this skill whenever you are building, restoring, or hardening frontend/mobile UI with **Sturdy UI** (`sturdyui` MCP server & CLI). It ensures AI-generated interfaces obey locked visual/motion contracts and survive real-world content stress (empty states, 2-char labels, 3× long uninterrupted strings, and 320pt narrow viewports).

---

## 1. Environment Preflight

Before running browser verification, confirm the local environment is healthy (Node.js `>= 20.0.0`, optional Node `>= 22.13.0` for built-in `node:sqlite`, Playwright Chromium or system Chrome/Edge fallback):

```bash
npx sturdyui doctor
# Or inside a local Sturdy UI monorepo checkout:
node packages/mcp-server/dist/index.js doctor
```

If Playwright Chromium is missing:
- Online environments: `npx playwright install chromium`
- Offline / air-gapped intranet environments: Sturdy UI automatically falls back to system-installed Google Chrome, Microsoft Edge, or Chromium, or you can point explicitly via `STURDYUI_CHROMIUM_PATH=/path/to/chrome`.

To export this skill into a project from an npm-only install (no git clone needed):

```bash
npx sturdyui init-skill                 # writes ./.agents/skills/sturdyui/SKILL.md
npx sturdyui init-skill --target cursor # or --target claude / --print
```

---

## 2. Choose Your Workflow (3 Entry Modes)

Pick the entry workflow that matches the user's input, and **always establish `DESIGN.md` + `MOTION.md` before writing UI code**.

### Workflow A — Figma / Lanhu / Screenshot 1:1 Fidelity

Use when the user provides a Figma JSON export, Figma REST file/node key, Lanhu annotation page, or UI screenshot.

1. **Ingest & Compile to Elastic IR**:
   - Call MCP `sturdyui_compile_design_to_ir` (with `sourceKind`: `"figma-json"`, `"figma-api"`, `"lanhu"`, or `"screenshot"`).
   - Never ask an LLM to hand-author SVG `<path>` strings from screenshots; Sturdy UI matches icons deterministically via custom `node:sqlite` registries and its **268 built-in ISC-licensed Lucide 64-bit `dHash` icons**, falling back to 4-corner alpha matting PNG / `vtracer`.
2. **Profile Existing Repo (Brownfield Only)**:
   - Call MCP `sturdyui_harvest_project_profile` to extract component manifests, existing CSS/LESS/SCSS/Tailwind tokens, and target dialect rules (`h5-react`, `h5-vue`, `weapp-taro`, `ios-swiftui`).
3. **Export Locked Contracts**:
   - Call MCP `sturdyui_export_design_contracts` passing `intentDocPaths` (and `profilePath` if brownfield) plus `outputDir` to generate `DESIGN.md` and `MOTION.md`.
4. **Synthesize or Implement Target UI**:
   - Optionally bootstrap starter code via `sturdyui_generate_target_code`, then implement complete screens strictly following `DESIGN.md`, `MOTION.md`, and the elastic rules in `DesignIntentDocument`.

### Workflow B — Zero-Figma Product Brief

Use when the user has **no Figma mockup** and wants a cohesive, production-grade UI from a product description.

1. **Synthesize Contracts from Brief**:
   - Call MCP `sturdyui_export_design_contracts` (or CLI `npx sturdyui export-contracts`):
     - `projectName`: app or feature name
     - `targetDialect`: `"h5-react" | "h5-vue" | "weapp-taro" | "ios-swiftui"`
     - `brief`: concise product & visual direction description
     - `archetype` (optional, auto-inferred if omitted): `"wechat-utility" | "apple-tactile" | "linear-craft" | "editorial-warm"`
     - `motionPreset` (optional): `"standard" | "wechat" | "linear" | "apple"`
     - `outputDir`: target project root
   - Example CLI:
     ```bash
     npx sturdyui export-contracts \
       --name PulseBill \
       --dialect h5-vue \
       --archetype apple-tactile \
       --brief "Minimalist personal subscription and bill tracker with renewal alerts and quick-add sheet" \
       --out-dir .
     # Monorepo fallback: node packages/mcp-server/dist/index.js export-contracts ...
     ```
2. **Read Both Generated Contracts**:
   - Open `./DESIGN.md` and `./MOTION.md` and treat their palette tokens, spacing grid (`4pt/8pt`), typography hierarchy, component anatomy, anti-slop ban list, and motion budgets as hard constraints.

### Workflow C — Moodboard / Existing Webpage Reference DNA (Reference-to-Contract)

Use when the user supplies a visual inspiration screenshot, moodboard image, or existing webpage URL (`https://...`) and wants an **original** product built with matching aesthetic DNA.

1. **Extract Visual DNA & Generate Contracts**:
   - Call MCP `sturdyui_export_design_contracts` with `moodboardImagePath` (local image path) or `referenceUrl` (live webpage `https://...`), or CLI `npx sturdyui export-contracts --moodboard <imgPath|https://url>` / `--url <https://url>`, alongside `projectName`, `targetDialect`, `brief`, and `outputDir`.
   - When given a live webpage URL, Sturdy UI automatically captures an above-the-fold screenshot + structural layout/typography DNA (`WebpageLayoutDna`, supporting `--device web|mobile` / `referenceDevice`) in headless Chromium, then samples color polarity, contrast ratios, accent proportions, radius grammar, and motion character into `./DESIGN.md` and `./MOTION.md`.
2. **Create Original Product Assets**:
   - Always use original brand names, original copy, and original/procedurally generated illustrations. Never redistribute third-party reference images.

---

## 3. Implementation Rules (Make UI Auditable & Resilient)

While implementing the UI from `DESIGN.md` + `MOTION.md`:

- **Attach Source Coordinates**: Add `data-sturdy-loc="src/path/File.tsx:line:col"` (or enable the `@sturdyui/project-profiler` Babel plugin) and meaningful `data-sturdy-id` attributes on layout containers, cards, interactive controls, text headers, and sticky footers so every gate violation maps back to exact source lines.
- **Elastic Flex Hygiene**:
  - Give flexible text siblings `min-width: 0` (`min-w-0`) and explicit truncation (`text-overflow: ellipsis` or `-webkit-line-clamp`) while pinning right-side prices, badges, and buttons with `flex-shrink: 0`.
  - Add bottom padding clearance on scroll containers whenever a `position: fixed` / sticky footer is present so the last item is never occluded.
  - Maintain `>= 44×44pt` touch targets on all mobile interactive elements.
- **Motion Craft Hygiene (`MOTION.md`)**:
  - Animate compositor-only properties (`transform`, `opacity`); never use `transition: all` or animate `width`/`height`/`top`/`left`.
  - Never animate popups/modals from `scale(0)` (use `scale(0.96)` or subtle translate + opacity).
  - Guard hover rules inside `@media (hover: hover)` and provide `@media (prefers-reduced-motion: reduce)` fallbacks.
  - Keep durations within the contract ceiling (typically `<= 420ms`–`450ms`).

---

## 4. Run the Verification Gates

After building the app (e.g. `pnpm build` -> `./dist`):

### Step 1 — Static Motion Craft Audit (L1.5)

Run `sturdyui_audit_motion_craft` (or CLI):

```bash
npx sturdyui audit-motion --dir ./src --motion ./MOTION.md
# Monorepo fallback: node packages/mcp-server/dist/index.js audit-motion --dir ./src --motion ./MOTION.md
```

Target: **`100/100`**, `0` blockers, `0` warnings. If targeting WeChat Mini Program (`weapp-taro`), also run `sturdyui_audit_taro_static` (`npx sturdyui audit-taro`).

### Step 2 — Full One-Shot Gate (`sturdyui_check` / `npx sturdyui check`)

Run `sturdyui_check` (MCP) or `npx sturdyui check` (CLI) against your built bundle directory or running URL:

```bash
npx sturdyui check ./dist \
  --src ./src \
  --design ./DESIGN.md \
  --motion ./MOTION.md \
  --scenes ./sturdyui.scenes.json \
  --min-score 100 \
  --strict-warnings \
  --html ./.sturdyui-out/signoff-board.html \
  --out ./.sturdyui-out/sturdyui-gate-summary.json
# Monorepo fallback: node packages/mcp-server/dist/index.js check ./dist ...
```

What this verifies per scene:
- **L1 Runtime Hygiene**: zero console errors, zero uncaught page errors, zero broken images.
- **L1.5 Motion Runtime & Interactive Probes**: validates computed transitions plus real click/toggle/sheet/gesture probes defined in `sturdyui.scenes.json` (or `--probes`).
- **L2 5-State Chaos Geometry**: injects `BASELINE`, `EMPTY_STATE`, `SHORT_2CHAR`, `LONG_3X_STRESS`, and `NARROW_320PT`, asserting all 7 geometric invariants:
  1. `HORIZONTAL_VIEWPORT_BLEED`
  2. `UNHANDLED_TEXT_CLIP`
  3. `AABB_SIBLING_COLLISION`
  4. `COLLINEARITY_DRIFT`
  5. `RHYTHM_HIERARCHY_INVERTED`
  6. `FIXED_FOOTER_OCCLUSION`
  7. `TOUCH_TARGET_UNDERSIZED`

For single-page deep debugging (including optional L3 reference-image SSIM/diff heatmap), call `sturdyui_verify_fast_loop` directly.

---

## 5. Self-Healing Ratchet Loop (`data-sturdy-loc` -> `G=100`, `0 blockers`)

Repeat until **every scene passes with `G = 100`, `0 blockers`, `0 warnings`, and `MOTION 100/100`**:

1. **Locate Exact Offenders**: Read each violation's `code`, `severity`, `scenario`, `nodeId` (`data-sturdy-id`), and `sourceLoc` (`data-sturdy-loc`) from the gate report.
2. **Apply Minimal Root-Cause Fix**: Open the exact file and line indicated by `data-sturdy-loc` and fix the underlying CSS/layout/motion rule. Never silence audits, clamp the test viewport, or delete real content to pass.
3. **Obey Ratchet Convergence**:
   - Hard geometry (`blocker === 0` and `G >= 95`, target `100`) **always** outranks subjective visual polish.
   - Do not perform aesthetic fine-tuning while any geometry blocker exists.
   - If a visual tweak causes `G_new < G_prev` or introduces a new `blocker`, **immediately roll back** that tweak and keep the higher-scoring layout.
4. **Rebuild & Re-Verify**: Re-run `pnpm build` and `sturdyui_check` / `sturdyui_verify_fast_loop` after every fix batch.
5. **Deliver Proof & Inference Ledger**:
   - Inspect `./.sturdyui-out/signoff-board.html` (or generate a focused signoff HTML via `sturdyui_generate_signoff_board`).
   - Format an exception-only summary via `sturdyui_format_handoff_brief` (or `sturdyui brief --input ...`). Whenever the input was a single static screenshot, moodboard, or zero-Figma brief, populate `inferredDecisions` (category, decision, basis, source, confidence, `needsConfirmation`, optional `sourceLoc`) so the human reviewer immediately sees what came from the design vs. what AI inferred.

---

## 6. MCP Tools Quick Reference

| MCP Tool | Purpose |
| --- | --- |
| `sturdyui_compile_design_to_ir` | Ingest Figma JSON/API, Lanhu, or screenshot into `DesignIntentDocument` |
| `sturdyui_harvest_project_profile` | AST-scan an existing repo for components, tokens, and dialect conventions |
| `sturdyui_export_design_contracts` | Generate/update `DESIGN.md` + `MOTION.md` (Mode 1 Figma, Mode 2 brief, or Mode 3 screenshot/webpage URL) |
| `sturdyui_generate_target_code` | Synthesize dialect starter code (`h5-react`, `weapp-taro`, `ios-swiftui`) |
| `sturdyui_audit_motion_craft` | Static `MOTION.md` & UI craft audit across source files (target `100/100`) |
| `sturdyui_audit_taro_static` | Static WeChat Mini Program / Taro compatibility & token audit |
| `sturdyui_verify_fast_loop` | Single-target 5-state chaos geometry + runtime hygiene + motion/probes + optional SSIM |
| `sturdyui_open_studio` | Open the interactive SEP-1865 **Sturdy UI Studio** side-pane/inline cockpit (5-state chaos boxes, `data-sturdy-loc` jump, selective fix dispatch, Ratchet trend, Contract Lab) |
| `sturdyui_check` | One-shot multi-scene verification pipeline (ephemeral server + static audit + gates + HTML board + `--pr-comment` Markdown + Studio snapshots) |
| `sturdyui_generate_signoff_board` | Render zero-CDN standalone `sturdyui-signoff-report.html` |
| `sturdyui_format_handoff_brief` | Emit a concise human-by-exception Markdown delivery brief |
| `sturdyui_compare_choreography_parity` | Compare scroll choreography, runtime GPU shaders, interactive states, micro-craft, and ambient density across two URLs (`npx sturdyui parity`) |
