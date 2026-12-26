# VoltGrid · EV Fast-Charging & Live Session Manager (Mode 3 Moodboard Showcase)

本示例验证 **Sturdy UI 模式三（Moodboard 视觉 DNA 抽取 + 全新原创业务域 + 程序化资产 + 全量门禁）**：
基于浅雾画布（`#F3F5F8`）、纯白卡片（`#FFFFFF`）、暖炭黑主 CTA（`#23201E`）、电光蓝高亮（`#2563EB`）与柔彩数据瓷砖（`#DCEEFF` / `#ECE4FF` / `#FCE5E5`）视觉 DNA，构建全新的 **VoltGrid** 电动车超充站与实时充电会话管理应用。所有界面结构、文案、指标、交互组件及由 `scripts/render-voltgrid-assets.mjs` 程序化生成的超充顶棚与电车插画资产均为 100% 原创（MIT 协议），并通过 Sturdy UI 全量 3 场景 × 5 混沌压测与 3 项实时交互探针门禁。

## 3 个核心视图

- **Stations (`/?tab=stations`)**：状态顶栏（`VoltGrid` + `Bay Area · 18 Open`）、接口/功率筛选胶囊（`All` / `CCS2` / `NACS` / `250kW+`）、程序化光储超充顶棚电价横幅（`Off-Peak Tariff Active` · `$0.34/kWh`）、左流右固超充站列表与常驻平滑预约抽屉（`StationReserveSheet`）。
- **Charge (`/?tab=charge`)**：在充站点状态条、可交互环形电量仪表（`68%` 实时 SoC + `70% / 80% / 90% / 100%` 目标电量平滑切换）、三色柔彩遥测瓷砖（`142 kW` / `31.4 kWh` / `18 min`）、纯 GPU `scaleY` 实时充电功率曲线（`15m / 30m / Full`）与会话控制卡（暂停/恢复、目标自停开关、结束充电二次确认抽屉）。
- **History (`/?tab=history`)**：月度能耗总账（`248 kWh` · `$84.30` · `62 kg CO₂ saved`）、车辆档案卡（`Rivian R2 · 82 kWh · CCS2`）与可筛选账单流水（点击展开常驻明细抽屉 `ReceiptBreakdownSheet`）。

## 运行与验证

```bash
pnpm install
node scripts/render-voltgrid-assets.mjs
pnpm build           # vue-tsc --noEmit && vite build
pnpm audit:motion    # 静态 MOTION.md 审计（目标 100/100）
pnpm gate:sturdyui   # 3 场景 × 5 混沌压测 + L1/L1.5 + 3 项交互探针
```

门禁产出位于 `.sturdyui-out/`：
- `.sturdyui-out/signoff-board.html`：单文件离线多场景验收看板
- `.sturdyui-out/sturdyui-gate-summary.json`：机器可读门禁汇总
- `.sturdyui-out/screenshots/`：各页面 375×812 `@2x` 基线截图
