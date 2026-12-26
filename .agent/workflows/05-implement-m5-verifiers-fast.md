---
description: 实现 Milestone 5 (@sturdyui/verifiers-fast) 无头快环 5 态混沌注入、几何不变量引擎与防震荡棘轮状态机
---

请严格遵循 `AGENTS.md` 与 `docs/ARCHITECTURE.md` 第五节数学公式，完整实现 `packages/verifiers-fast`：

1. **实现 `src/chaos-mutator.ts`**：
   - 生成 `BASELINE`、`EMPTY_STATE`、`SHORT_2CHAR`、`LONG_3X_STRESS`（3 倍长中英无空格连续字符混排）、`NARROW_320PT` 五种场景的数据变异器与 Playwright 路由/DOM 注入辅助工具。
2. **实现 `src/geometry-auditor.ts`**：
   - 在 Playwright Chromium 中注入并执行全部 7 项确定性几何与计算样式审计：`HORIZONTAL_VIEWPORT_BLEED`、`UNHANDLED_TEXT_CLIP`、`AABB_SIBLING_COLLISION`、`COLLINEARITY_DRIFT`（标准差阈值 `1.5px`）、`RHYTHM_HIERARCHY_INVERTED`、`FIXED_FOOTER_OCCLUSION`、`TOUCH_TARGET_UNDERSIZED`，精准提取违规节点的 `data-sturdy-loc` 与 `data-sturdy-id`。
3. **实现 `src/baseline-differ.ts`**：
   - 基于 Node.js 22.13+ `node:sqlite` 存储存量老页面修改前的节点包围盒基线，对比未触碰节点是否发生 `> 2px` 的连带回归偏移（`LEGACY_BASELINE_REGRESSION`）。
4. **实现 `src/ratchet-orchestrator.ts`**：
   - 实现最多 4 轮的防震荡棘轮状态机：计算几何硬得分 `G`（blocker 扣 25，warning 扣 5）；未达 95 分或含 blocker 时阻断 VLM 调用；若应用视觉微调补丁后几何分下降或新增 blocker，自动执行回滚并锁定上一轮最优代码快照。
5. **编写测试 `packages/verifiers-fast/test/verifiers-fast.test.ts`**：
   - 使用 Playwright Chromium 加载 `fixtures/chaos-html/broken-layout-sample.html`（首次运行前可执行 `pnpm --filter @sturdyui/verifiers-fast exec playwright install chromium`），断言精准捕获预埋的横向溢出、兄弟碰撞与吸底栏遮挡三大违规及其 `data-sturdy-loc` 坐标，并测试棘轮回滚状态机逻辑。
6. **验收门禁**：
   - 运行 `pnpm --filter @sturdyui/verifiers-fast typecheck && pnpm --filter @sturdyui/verifiers-fast build && pnpm --filter @sturdyui/verifiers-fast test` 全部通过。
