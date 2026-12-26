---
description: 初始化依赖并验证 Milestone 1 (@sturdyui/protocol) 核心契约层编译与单测
---

1. 阅读根目录 `AGENTS.md`、`ROADMAP.md` 与 `docs/ARCHITECTURE.md`，确认单向依赖 DAG 与工程红线。
2. 在终端执行 `pnpm install` 安装 Workspace 依赖。
3. 执行 `pnpm test:m1` 与 `pnpm build`，确认 `@sturdyui/protocol` 全部 Zod Schema、JSON Schema 导出及所有子包编译通过。
4. 向用户汇报 M1 基线就绪状态，准备进入 M2。
