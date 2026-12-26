---
description: 全自动按顺序连续完成 M2 -> M6 全部子包开发、测试验证与端到端闭环
---

请作为自主架构与研发 Agent，严格阅读根目录 `AGENTS.md`、`ROADMAP.md` 与 `docs/ARCHITECTURE.md`，按以下严格顺序推进全仓构建（每一关必须通过编译与单测门禁后方可进入下一关）：

1. 运行 `pnpm install && pnpm test:m1` 确认 M1 (`@sturdyui/protocol`) 基线绿灯。
2. 执行 `.agent/workflows/02-implement-m2-intent-compiler.md` 并通过测试门禁。
3. 执行 `.agent/workflows/03-implement-m3-ingestors.md` 并通过测试门禁。
4. 执行 `.agent/workflows/04-implement-m4-project-profiler.md` 并通过测试门禁。
5. 执行 `.agent/workflows/05-implement-m5-verifiers-fast.md` 并通过测试门禁。
6. 执行 `.agent/workflows/06-implement-m6-probes-and-mcp.md` 并通过全仓 `pnpm typecheck && pnpm build && pnpm test && pnpm doctor` 最终门禁，同步更新 `ROADMAP.md`。
