---
trigger: always_on
description: Sturdy UI 架构依赖、Node 22.13+ SQLite 与确定性验证守则
---

1. 任何时候修改或新增代码前，先对齐根目录 `AGENTS.md`、`ROADMAP.md` 与 `docs/ARCHITECTURE.md`。
2. 保持严格单向依赖：`@sturdyui/protocol` 为零同仓依赖底层；`@sturdyui/intent-compiler`、`@sturdyui/ingestors`、`@sturdyui/project-profiler`、`@sturdyui/verifiers-fast`、`@sturdyui/probes-host` 仅依赖 `@sturdyui/protocol`；仅顶层编排包 `sturdyui`（`packages/mcp-server`）聚合编排所有包。
3. SQLite 持久化必须使用 Node.js 22.13+ 内置免参数 `node:sqlite` (`DatabaseSync`)，禁止安装原生编译第三方 SQLite 包。
4. 纯截图图标处理严禁让 LLM 生成 SVG `<path>`，必须走 `dHash` 图标库匹配或透明抠图/`vtracer` 管线。
5. 防震荡棘轮状态机中几何硬门禁永远优先于主观视觉微调（`G < 95` 或存在 `blocker` 时阻断 VLM；任何回退补丁自动回滚）；每次里程碑更新必须通过 `vitest` 实测并同步维护 `ROADMAP.md`。
