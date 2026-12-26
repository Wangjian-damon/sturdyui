---
description: 实现 Milestone 2 (@sturdyui/intent-compiler) 色彩/栅格量化器与动态弹性 UX 推理内核
---

请严格遵循 `AGENTS.md` 与 `docs/ARCHITECTURE.md` 第二节规范，完整实现 `packages/intent-compiler`：

1. **实现 `src/style-quantizer.ts`**：
   - 基于 `culori` 实现 CIELAB 空间 `CIEDE2000` 色差聚类（`strict-system` 模式下合并阈值 `<= 2.5`），提炼页面语义调色板。
   - 实现字号层级聚类与 `4pt/8pt` 栅格间距吸附，支持 `strict-system` 与 `artistic-freeform` 双模式切换。
2. **实现 `src/heuristic-elastic.ts`**：
   - 将 `@sturdyui/protocol` 的 `RawVisualDocument` 转换为带完整 `ElasticUXContract` 的 `DesignIntentDocument`。
   - 完整落地：同行左右分布抗挤压（左 `fill-available` + `shrinkPriority >= 1`，右 `hug-content` + `shrinkPriority = 0`）、底部吸底栏识别与主容器防遮挡底部内边距补偿、移动端交互控件 `44x44pt` 最小热区保护、文本单行/多行截断策略推断。
3. **实现 `src/llm-semantic-pass.ts`**：
   - 提供可选的 OpenAI 兼容 Structured Outputs 语义角色修正器（读取环境变量 `STURDYUI_LLM_BASE_URL` / `STURDYUI_LLM_API_KEY` / `STURDYUI_LLM_MODEL`），并在未配置 API Key 时无缝回退至确定性启发式角色分类器。
4. **编写完整单测 `packages/intent-compiler/test/intent-compiler.test.ts`**：
   - 加载 `fixtures/designs/sample-order-detail-raw-tree.json` 及边界样本（异形自由海报模式、多列网格），断言生成的 `DesignIntentDocument` 通过 Zod 校验且弹性规则准确。
5. **验收门禁**：
   - 运行 `pnpm --filter @sturdyui/intent-compiler typecheck && pnpm --filter @sturdyui/intent-compiler build && pnpm --filter @sturdyui/intent-compiler test`，确保 100% 绿灯。
