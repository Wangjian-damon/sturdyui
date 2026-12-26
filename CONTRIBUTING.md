# Contributing to Sturdy UI

Thank you for your interest in contributing to **Sturdy UI**! This guide covers local setup, architectural guardrails, and the verification checklist required for pull requests.

## Prerequisites

- **Node.js `>= 22.13.0`** — required for unflagged built-in `node:sqlite` (`DatabaseSync`).
- **pnpm `9.x`** (`pnpm@9.15.4`, managed via Corepack: `corepack enable`).
- **Playwright browsers** (Chromium & WebKit) for fast-loop chaos geometry and H5 host probes.

## Quick Setup

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Install Playwright Chromium & WebKit binaries
pnpm --filter @sturdyui/verifiers-fast exec playwright install chromium webkit

# 3. Build, typecheck, and run the full test suite
pnpm build && pnpm typecheck && pnpm test

# 4. Verify your local environment
pnpm doctor
```

## Architecture & Dependency Rules

Sturdy UI enforces a strict unidirectional dependency DAG across its 7 workspace packages. Review [`AGENTS.md`](./AGENTS.md) and [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) before modifying cross-package code:

1. **Strict Unidirectional DAG**:
   - `@sturdyui/protocol` is the sole shared contract layer and **must have zero workspace dependencies**.
   - `@sturdyui/intent-compiler`, `@sturdyui/ingestors`, `@sturdyui/project-profiler`, `@sturdyui/verifiers-fast`, and `@sturdyui/probes-host` **may only depend on `@sturdyui/protocol`**. No sibling or circular dependencies.
   - Only the top-level orchestrator package `sturdyui` (`packages/mcp-server`) may depend on all six library packages.
2. **Contract-First Validation**:
   - All cross-package payloads must be defined as Zod schemas in `@sturdyui/protocol` with symmetric `z.input<T>` / `z.output<T>` types and `.parse()` validation at module boundaries.
3. **Built-In `node:sqlite` Only**:
   - Use Node.js 22.13+ built-in `node:sqlite` (`DatabaseSync`). Never add `better-sqlite3`, `sqlite3`, or other C++ native SQLite dependencies.
4. **Deterministic Icon Extraction**:
   - Never ask an LLM to synthesize raw SVG `<path>` strings from screenshots. Use the `sharp` crop -> 64-bit `dHash` lookup -> alpha cutout / optional `vtracer` pipeline in `@sturdyui/ingestors`.
5. **Ratchet Convergence**:
   - Computational geometry hard gates always outrank subjective visual checks. Any patch that lowers geometry score (`G_new < G_prev`) or introduces a blocker must be rolled back automatically.

## Development Standards

- **Strict TypeScript**: Keep `strict: true` clean across every package. Avoid `any` unless justified with an explicit comment.
- **Offline-Deterministic Tests**: Every new feature or bug fix must include Vitest tests that pass 100% offline without external LLM or Figma API keys.
- **Keep Generated Artifacts Out of Git**: Never commit `.sturdyui/`, `.sturdyui-out/`, `examples/*/out/`, SQLite scratch files, or local absolute paths.

## Pull Request Checklist

Before opening a pull request, verify:

```bash
pnpm build && pnpm typecheck && pnpm test
pnpm doctor
```

If your changes affect the CLI, MCP tools, or verification gates, also verify the showcase examples:

```bash
pnpm --dir examples/echopod-moodboard build && pnpm --dir examples/echopod-moodboard gate:sturdyui
pnpm --dir examples/voltgrid-moodboard build && pnpm --dir examples/voltgrid-moodboard gate:sturdyui
pnpm --dir examples/pulsebill-zero-figma build && pnpm --dir examples/pulsebill-zero-figma gate:sturdyui
```

Keep PRs focused, include a concise summary of the change and test output, and update [`ROADMAP.md`](./ROADMAP.md) when landing milestone work.
