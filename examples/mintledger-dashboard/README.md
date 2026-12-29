# MintLedger · Dark-Mode Studio Treasury & Payout Split Dashboard (Mode 3 Moodboard Showcase)

本示例验证 **Sturdy UI 模式三（Moodboard 视觉 DNA 离线抽取 + 深色桌面/响应式 React Dashboard + 4 层混沌几何与实时点击探针门禁）**：
基于从深色 Fintech Dashboard 参考图离线提取的视觉 DNA（黑曜石画布 `#0C0C0E` / `#121418`、石墨卡片 `#17191F`、薄荷绿主色 `#31CB86` / `#286B4E`、电光紫税务色 `#7C5CFF` / `#432D64` 与 `linear` 克制物理动效），使用 **React 19 + TypeScript + Vite (`h5-react`)** 构建 100% 原创的 **MintLedger** 独立工作室金库与自动分账控制台。

所有品牌名称、客户流水、组件源码及由 `scripts/render-mintledger-assets.mjs` 程序化生成的虚拟卡流光网格与头像资产均为原创（MIT 协议），不分发任何第三方参考原图。

## 3 个核心视图与 4 项实时交互探针

- **Overview (`/?view=overview`)**：三栏深色控制台（左侧图标栏 + 工作区侧边栏 + 虚拟金库卡与 4 项快捷操作 + 4 个实时分账金库 + 主区 Bento 网格）：
  - `Money flow` 自动分账流向图（`Month / Quarter / Year` 瞬切 + SVG 分流弧线与圆环 + 3 个 `scaleX` 目标金库卡 + `split-rule-drawer` 探针）
  - `Revenue` 收益趋势折线面积图（支持月份点选与峰值标注）、`When clients settle` 7×13 结算热力图（周五峰值）、`Tax reserve 2026` 季度预留进度条
  - `Cash-flow schedule` 28 天多泳道现金流甘特时间轴（320pt 窄屏内建横向滚动容器，零视口溢出）
  - `+ Request payout` 主按钮触发常驻抽屉（`payout-request-drawer` 探针）
- **Split Rules (`/?view=rules`)**：三档预设策略卡（`Balanced 30/20/50`、`Q4 tax shield 35/25/40`、`Operating sprint 25/15/60`）、实时入账分账模拟器（纯 GPU `scaleX` 进度条，含 `rule-preset-bar-scale` 探针）与自动化风控开关。
- **Payout Ledger (`/?view=ledger`)**：可筛选结算账本（`All` / `Split` / `In transit` / `Scheduled` / `Expense`）与实时检索，点击任意账单行展开常驻分账回执抽屉（`payout-detail-drawer` 探针）。

## 运行与验证

```bash
pnpm install
pnpm assets:render   # 生成 @2x 虚拟卡网格与头像 PNG 资产
pnpm build           # tsc --noEmit && vite build
pnpm audit:motion    # 静态 MOTION.md 审计（目标 100/100）
pnpm gate:sturdyui   # 1440x900 桌面 + 320pt 窄屏 5 态混沌压测 + L1/L1.5 + 4 项点击探针
pnpm brief:handoff   # 生成含「推断清单」的人工例外交付简报（.sturdyui-out/handoff-brief.md）
```

门禁产出位于 `.sturdyui-out/`：
- `.sturdyui-out/signoff-board.html`：零 CDN 单文件多场景验收看板
- `.sturdyui-out/sturdyui-gate-summary.json`：机器可读门禁汇总
- `.sturdyui-out/handoff-brief.md`：含「图外由 AI 补全的推断清单」的交付简报
- `.sturdyui-out/screenshots/`：各视图 `1440×900 @2x` 基线截图
