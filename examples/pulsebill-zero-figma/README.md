# PulseBill · 轻订账单（Zero-Figma Showcase）

本示例验证 **Sturdy UI** 的「**无 Figma 稿个人开发者起盘**」闭环：
只需一句话产品描述 + 内置设计原型（`apple-tactile`），即可自动生成受控的 `DESIGN.md` 与 `MOTION.md` 契约，并构建出通过全套 Sturdy UI 几何/动效/交互探针门禁的消费级移动 Web 应用。

## 1. 一句话导出契约（零设计稿）

```bash
sturdyui export-contracts \
  --name PulseBill \
  --dialect h5-vue \
  --archetype apple-tactile \
  --brief "极简个人订阅与账单管家：追踪月度/年度周期订阅、即将续费提醒、分类筛选、折叠明细与一键记账，Apple Tactile 消费级浅色克制风" \
  --out-dir .

# 或在 monorepo 内直接运行：
# node ../../packages/mcp-server/dist/index.js export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --out-dir .
```

生成产物：
- `./DESIGN.md`（16 个浅色克制色板 Token、4pt 间距网格、`h5-vue` 平台声明、控件规范与反 AI 套路禁用清单）
- `./MOTION.md`（Apple Tactile 物理节奏：`80ms / 150ms / 240ms / 340ms / 160ms`，最高上限 `420ms`，仅合成层属性与 `prefers-reduced-motion` 退化约束）

## 2. 本地运行与构建

```bash
pnpm install
pnpm dev          # 本地开发预览
pnpm build        # vue-tsc --noEmit && vite build
```

## 3. 一键跑通 Sturdy UI 全量门禁

```bash
pnpm audit:motion    # 静态 MOTION.md 审计（目标 100/100）
pnpm gate:sturdyui   # 4 场景 × 5 混沌压力测试 + L1 运行时卫生 + L1.5 动效 + 3 项实时点击交互探针
```

门禁产出位于 `.sturdyui-out/`：
- `.sturdyui-out/signoff-board.html`：单文件离线多场景验收看板
- `.sturdyui-out/sturdyui-gate-summary.json`：机器可读门禁汇总
- `.sturdyui-out/screenshots/`：各页面 375×812 `@2x` 基线截图
