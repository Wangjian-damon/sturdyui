---
description: 实现 Milestone 3 (@sturdyui/ingestors) Figma/蓝湖/纯截图/Moodboard 多源解析与图标确定性解离管线
---

请严格遵循 `AGENTS.md`（特别是纯截图禁止 LLM 手写 SVG 红线与 Node.js 22.13+ `node:sqlite` 规范）及 `docs/ARCHITECTURE.md` 第三节，完整实现 `packages/ingestors`：

1. **实现 `src/asset-registry.ts`**：
   - 使用 Node.js 22.13+ 内置 `node:sqlite` (`DatabaseSync`) 管理本地图标索引表。
   - 使用 `@resvg/resvg-js` + `sharp` 将 SVG 栅格化为 `9x8` 灰度矩阵计算 64-bit `dHash`，实现汉明距离检索（支持阈值配置）。
2. **实现 `src/figma/index.ts`**：
   - 支持解析离线 Figma Node JSON 文件及在线 Figma REST API（`FIGMA_TOKEN`），映射 AutoLayout、填充色、圆角、字号并导出图标/图片资产列表，产出 `RawVisualDocument`。
3. **实现 `src/lanhu/index.ts`**：
   - 基于 Playwright（支持传入 `storageStatePath`）抽取标注页图层 DOM 盒模型、CSS 属性字典与切图资源链接，并提供针对本地标注 HTML 快照的确定性解析能力以便单测离线运行。
4. **实现 `src/screenshot/index.ts` 与 Moodboard DNA 提取**：
   - 实现 `sharp` 图像色块边缘/连通域检测 + `50px` 刻度标尺辅助网格图生成 + 候选框 `8px` 物理边缘自动吸附。
   - 对识别出的图标框执行：裁剪 -> `asset-registry` dHash 检索 -> 未命中时执行四角背景采样 Alpha 通道透明抠图（若本机检测到 `vtracer` CLI 可选转 `.svg`，否则输出高清透明 `.png`）。
5. **编写测试 `packages/ingestors/test/ingestors.test.ts`**：
   - 用 `sharp` 动态生成测试 UI 截图与测试 SVG 图标库，实测 dHash 图标命中、未命中抠图落盘、Figma JSON 转 `RawVisualDocument` 全流程。
6. **验收门禁**：
   - 运行 `pnpm --filter @sturdyui/ingestors typecheck && pnpm --filter @sturdyui/ingestors build && pnpm --filter @sturdyui/ingestors test`，确保全部通过。
