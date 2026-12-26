---
description: 实现 Milestone 6 (@sturdyui/probes-host & sturdyui CLI/MCP) 三端宿主探针、HTML 签收看板与标准 MCP 服务
---

请严格遵循 `AGENTS.md` 与 `docs/ARCHITECTURE.md` 第六节，收官实现 `packages/probes-host` 与 `packages/mcp-server`（包名 `sturdyui`）：

1. **在 `packages/probes-host` 中实现三端探针与看板**：
   - `src/probe-h5-webkit.ts`：使用 Playwright WebKit（或环境回退 Chromium 移动视口并标注内核）采集移动端基准态与 3 倍长文本态 `HostRenderSnapshot`。
   - `src/probe-weapp.ts`：实现 `miniprogram-automator` 连接器，同时提供可插拔的 `CustomWeappHeadlessDriver` 接口（方便无缝桥接外部自定义小程序无头运行时）。
   - `src/probe-ios-sim.ts`：封装 macOS `xcrun simctl` 与 `idb ui describe-all --json` 解析器，并在未启动模拟器或非 macOS 环境下返回清晰的预检诊断结构。
   - `src/signoff-board.ts`：生成零外部依赖的单文件 `sturdyui-signoff-report.html`，支持“原设计稿 vs 宿主基准态 vs 宿主 3 倍长文本抗压态”三栏并排对比与异常框高亮叠加。
2. **在 `packages/mcp-server` 中实现 CLI 与 MCP Server**：
   - `src/cli.ts` & `src/check.ts`：提供 `sturdyui` 命令行入口（`check`, `doctor`, `ingest`, `compile`, `profile`, `verify-fast`, `audit-taro`, `audit-motion`, `export-contracts`, `probe-host`, `brief`, `signoff`, `mcp`）。
   - `src/mcp.ts`：基于 `@modelcontextprotocol/sdk` 暴露标准 stdio MCP 工具（`sturdyui_compile_design_to_ir`, `sturdyui_harvest_project_profile`, `sturdyui_generate_target_code`, `sturdyui_verify_fast_loop`, `sturdyui_check`, `sturdyui_generate_signoff_board`, `sturdyui_audit_taro_static`, `sturdyui_format_handoff_brief`, `sturdyui_audit_motion_craft`, `sturdyui_export_design_contracts`）。
3. **编写端到端集成测试**：
   - 在 `packages/probes-host/test/` 与 `packages/mcp-server/test/` 下编写 E2E 测试，串联“读取样本设计树 -> 编译弹性 IR -> 结合存量项目画像生成代码 -> 快环几何审计 -> 生成单文件 HTML 签收看板 -> `sturdyui check` & `sturdyui doctor`”。
4. **最终总门禁**：
   - 运行根目录 `pnpm typecheck && pnpm build && pnpm test && pnpm doctor`，确保全仓 7 个子包 100% 绿灯，并同步更新 `ROADMAP.md`。
