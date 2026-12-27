[English](./README.md) | 简体中文

# Sturdy UI

> **AI-generated UI that survives real content.**（让 AI 生成的前端界面，经得起真实业务的考验。）

[![npm version](https://img.shields.io/npm/v/sturdyui.svg)](https://www.npmjs.com/package/sturdyui)
[![CI](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml/badge.svg)](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0F172A.svg)](https://wangjian-damon.github.io/sturdyui/)
[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](./LICENSE)
[![Node >= 22.13.0](https://img.shields.io/badge/Node-%3E%3D22.13.0%20%28native%20sqlite%29-339933.svg)](#30-秒零克隆快速开始)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-strict-3178C6.svg)](#架构与核心工程护城河)
[![MCP Ready](https://img.shields.io/badge/MCP-10%20Tools%20%2B%20CLI-2563EB.svg)](#mcp-server-配置10-项标准-stdio-工具)

**Sturdy UI** 是一个与具体业务仓库完全解耦的 **设计/动效双契约编译器（`DESIGN.md` + `MOTION.md`）** 与 **4 层 Playwright 混沌几何质量门禁引擎**，专为 AI Coding Agent 与前端工程团队打造。

传统的“截图转代码”一旦接入真实业务数据就会瞬间崩坏：长标题截断或撞飞右侧角标、空态塌陷、吸底栏遮挡末尾按钮、`v-if` 弹窗硬切无动效、移动端输入框触发意外缩放。无论你手头有完整 Figma 设计稿、只有一句话产品想法，还是只有一张喜欢的灵感拼图，Sturdy UI 都能将其编译为可锁定的 **`DESIGN.md` + `MOTION.md`** 契约，并在无头 Chromium 中用确定性 4 层门禁实测版面弹性、物理动效与像素还原度，确保交付即上线可用。

---

## 三大核心工作流

| 工作流模式 | 适用场景 | 典型命令 | 权威真源规则 |
| :--- | :--- | :--- | :--- |
| **模式一 · Figma / 蓝湖 1:1 还原** | 团队项目、存量老项目改造，已有精准设计稿与标注 | `npx sturdyui ingest` → `npx sturdyui compile` → `npx sturdyui verify-fast` | `design-file-overrides-contract`：以设计稿为唯一真源，同步校验像素 SSIM、CIEDE2000 色差、WCAG 2.1 对比度、5 态混沌几何与 Taro 兼容性 |
| **模式二 · 零设计稿一句话起盘** | 个人开发者 / 快速 MVP，没有设计师与 Figma | `npx sturdyui export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --brief "..."` | `contract-is-source-of-truth`：基于 4 套原创设计原型（`apple-tactile` / `wechat-utility` / `linear-craft` / `editorial-warm`）合成受控 `DESIGN.md` + `MOTION.md` |
| **模式三 · 灵感图 DNA 抽取** | 从灵感图提炼视觉风格 DNA，迁移落地到完全原创的产品 | `npx sturdyui export-contracts --name EchoPod --dialect h5-vue --moodboard ./ref.png` | `contract-is-source-of-truth`：通过 `sharp` 完全离线确定性提取明暗极性、画布/卡片/主副强调色板与推荐动效预设，并用全套门禁兜底不崩 |

---

## 开源可交互示例画廊

可直接打开 **[GitHub Pages 在线演示画廊](https://wangjian-damon.github.io/sturdyui/)** 实时交互体验以下 3 个完整移动 Web Vue 应用，或在仓库 [`examples/`](./examples/) 中查看独立源码、`DESIGN.md` / `MOTION.md` 契约与一键 `pnpm gate:sturdyui` 门禁脚本——全部实测通过 **`G=100`、`0 blockers / 0 warnings`、`MOTION 100/100`**：

### 1. EchoPod · 播客队列、章节播放器与时间戳笔记（模式三 · 灵感图 DNA 抽取）
> **[在线体验](https://wangjian-damon.github.io/sturdyui/echopod/)** · [`examples/echopod-moodboard`](./examples/echopod-moodboard/README.md) · **3/3 场景 `G=100` · 4/4 实时点击探针通过 · `MOTION 100/100`**

| Discover 发现与队列 | Chapter Player 章节播放器 | Clip Notes 时间戳笔记 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/echopod-discover.png" width="240" alt="EchoPod Discover" /> | <img src="./docs/assets/showcase/echopod-player.png" width="240" alt="EchoPod Chapter Player" /> | <img src="./docs/assets/showcase/echopod-clips.png" width="240" alt="EchoPod Clip Notes" /> |

### 2. VoltGrid · 电动汽车超充站与实时充电管理（模式三 · 灵感图 DNA 抽取）
> **[在线体验](https://wangjian-damon.github.io/sturdyui/voltgrid/)** · [`examples/voltgrid-moodboard`](./examples/voltgrid-moodboard/README.md) · **3/3 场景 `G=100` · 3/3 实时点击探针通过 · `MOTION 100/100`**

| Stations 超充站列表 | Live Charge 实时充电遥测 | Energy History 充电账单与记录 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/voltgrid-stations.png" width="240" alt="VoltGrid Stations" /> | <img src="./docs/assets/showcase/voltgrid-charge.png" width="240" alt="VoltGrid Live Charge" /> | <img src="./docs/assets/showcase/voltgrid-history.png" width="240" alt="VoltGrid Energy History" /> |

### 3. PulseBill · 轻订账单（模式二 · 零设计稿一句话起盘）
> **[在线体验](https://wangjian-damon.github.io/sturdyui/pulsebill/)** · [`examples/pulsebill-zero-figma`](./examples/pulsebill-zero-figma/README.md) · **4/4 场景 `G=100` · 3/3 实时点击探针通过 · `MOTION 100/100`**

| Overview 账单总览 | Bottom Sheet 记账抽屉 | Insights 预算与分类占比 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/pulsebill-overview.png" width="240" alt="PulseBill Overview" /> | <img src="./docs/assets/showcase/pulsebill-sheet.png" width="240" alt="PulseBill Sheet" /> | <img src="./docs/assets/showcase/pulsebill-insights.png" width="240" alt="PulseBill Insights" /> |

此外，[`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md) 提供了完整的 **模式一 · Figma 到 H5/Taro 四层质量门禁端到端范例**，演示存量 AST 组件逆向采集、双端代码生成（`h5-react` + `weapp-taro`）、Taro 静态兼容性审计、PASS 与 FAIL 回归对照及零 CDN 单文件验收看板。

> **视觉来源与原创声明**：模式三仅迁移**视觉风格 DNA**（明暗极性、画布/表面与强调色 Token、圆角语法及物理动效节奏），并落地到完全原创的产品领域、页面布局、文案、组件与由仓库脚本 `scripts/render-*.mjs` 程序化生成的插画资产中，本仓库不二次分发任何灵感参考原图；所有源码与生成资产均为原创，遵循 MIT 协议开源。

---

## 产品定位对比

| 核心维度 | **Sturdy UI** | Figma MCP | v0 / Bolt | Percy / Chromatic | Storybook |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **核心定位** | 设计/动效契约编译器 + 混沌几何验证门禁 | 为 AI 提供设计稿节点读取 | 提示词生成 UI 代码 | 云端视觉回归对比 SaaS | 组件开发工作台与文档 |
| **无 Figma 稿可用** | 支持（一句话起盘 / 灵感图 DNA） | 不支持 | 支持 | 不适用 | 支持 |
| **双契约沉淀（`DESIGN.md` + `MOTION.md`）** | 支持（自动合成 + 规则审计） | 不支持 | 不支持 | 不支持 | 需人工维护 |
| **5 态真实业务混沌几何门禁** | **支持**（空态 / 2 字 / 3 倍超长 / 320pt 窄屏 + 防碰撞/防遮挡） | 不支持 | 不支持 | 仅单帧静态像素对比 | 需手写 Story |
| **物理动效与减弱动态效果门禁** | **支持**（静态 AST/CSS + 运行时实时点击探针） | 不支持 | 不支持 | 不支持 | 需人工测试 |
| **本地离线 / 零 SaaS 依赖** | **支持**（Playwright + 内置 `node:sqlite`） | 部分（依赖 Figma API） | 不支持（云端） | 不支持（云端 SaaS） | 支持 |
| **AI Agent 自动定位自愈闭环** | **支持**（`data-sturdy-loc="file:line:col"` + 棘轮防回退） | 不支持 | 仅靠多轮提示词 | 需人工目视审批 | 需人工审查 |

---

## 架构与核心工程护城河

1. **4 层自动化生产质量门禁（`@sturdyui/verifiers-fast`）**
   - **Gate L1 · 意图对齐 + WCAG 2.1 + 运行时卫生**：校验节点完备度、CIEDE2000 色差、字号/圆角偏移、WCAG 2.1 对比度、零 `console.error` / `pageerror` / HTTP 报错、CLS（`<= 0.05`）、破图检测，以及 **`IMAGE_CONTAINER_CLIP`（精准拦截小图标或 `contain`/`aspectFit` 图片在 `overflow: hidden` 父容器中被意外裁切的 Bug）**。
   - **Gate L1.5 · 静动结合 `MOTION.md` 物理门禁**：静态阶段执行 13 项 AST + CSS 审计规则（拦截 `transition: all`、布局属性过渡、`scale(0)`、`linear` UI 动效、裸 `:hover`、缺失 `prefers-reduced-motion`、超长动效、**`no-hard-cut-overlay` 裸 `v-if` 遮罩硬切**、小程序 `touchmove` 内 `setData`）；运行时自动模拟 `prefers-reduced-motion: reduce` 退化、拦截移动端 `<input>` 小于 `16px` 导致的 iOS Safari 自动放大，并通过隔离标签页 **`motionInteractionProbes`** 实测真实点击过渡时长与背景 `0px` 防跳动。
   - **Gate L2 · 5 态混沌压力测试 + 防震荡棘轮状态机**：自动在 `BASELINE`、`EMPTY_STATE`、`SHORT_2CHAR`、`LONG_3X_STRESS`、`NARROW_320PT` 五种极端状态下断言 7 项关系几何不变量（水平零溢出、文本零未处理裁切、兄弟 AABB 零碰撞、轴线共线性、留白梯度守恒、吸底栏零遮挡、`44×44pt` 触控热区），精确标注 `data-sturdy-loc` 源码坐标。几何硬门禁永远优先于 VLM 视觉微调：凡 `G < 95` 或存在任何 `blocker` 时禁止 VLM 介入；视觉补丁一旦引起几何退步即自动回滚。
   - **Gate L3 · 感知像素对比 + 零 CDN 离线签收看板**：计算抗锯齿容错像素差异率、`8×8` Wang-Bovik SSIM、文本遮罩结构 SSIM、`8×8×8` RGB 色彩直方图相似度、平移容错局部媒体区 SSIM 与高可见度 Diff 热力图，一键输出单文件离线 `sturdyui-signoff-report.html`。
2. **零 C++ 原生编译依赖**：本地持久化（64-bit 图标 `dHash` 索引库、存量页面改前几何基线快照）全部使用 Node.js `>= 22.13.0` 原生免标志内置 `node:sqlite`（`DatabaseSync`），彻底告别 `better-sqlite3` / `node-gyp`。
3. **严格单向依赖 DAG**：
   - `@sturdyui/protocol`（零同仓依赖，全仓唯一 Zod 数据契约中心）
   - `@sturdyui/ingestors` / `@sturdyui/intent-compiler` / `@sturdyui/project-profiler` / `@sturdyui/verifiers-fast` / `@sturdyui/probes-host`（仅允许依赖 `@sturdyui/protocol`，严禁横向交叉依赖）
   - `sturdyui`（`packages/mcp-server`，顶层编排器，提供 CLI 与 10 项标准 stdio MCP 工具）

---

## 复制即用配置指南

### 30 秒零克隆快速开始

环境要求：**Node.js `>= 22.13.0`**（免实验标志直接启用内置 `node:sqlite`）。无需克隆仓库，在任意前端项目中通过 `npx sturdyui` 即可直接运行：

```bash
# 0. 首次使用前安装 Playwright Chromium（若本机已安装可跳过）
npx playwright install chromium

# 1. 环境体检（检测 Node >= 22.13、node:sqlite 与 Playwright 浏览器）
npx sturdyui doctor

# 2. 一键全量 4 层门禁验收（支持本地构建目录或任意运行中 URL）
npx sturdyui check ./dist \
  --src ./src \
  --motion ./MOTION.md \
  --html ./.sturdyui-out/signoff-board.html

# 3. 模式二（零设计稿）：一句话导出受控 DESIGN.md + MOTION.md
npx sturdyui export-contracts \
  --name PulseBill \
  --dialect h5-vue \
  --archetype apple-tactile \
  --brief "极简个人订阅与账单管家，Apple Tactile 消费级浅色克制风" \
  --out-dir ./my-app

# 4. 模式三（灵感图 DNA）：离线提取参考图色板与明暗极性生成专属契约
npx sturdyui export-contracts \
  --name EchoPod \
  --dialect h5-vue \
  --moodboard ./path/to/reference.png \
  --brief "播客队列、章节播放器与时间戳剪辑笔记" \
  --out-dir ./my-moodboard-app

# 5. 静态 MOTION.md 物理与交互规范审计（输出 0-100 分与精确行号）
npx sturdyui audit-motion --dir ./src --motion ./MOTION.md
```

### MCP Server 配置（10 项标准 stdio 工具）

零克隆接入——直接将你的 AI Coding 客户端指向 `npx -y sturdyui mcp`：

<details>
<summary><strong>Claude Code</strong>（CLI 一行注册或工作区 <code>.mcp.json</code>）</summary>

```bash
claude mcp add sturdyui -- npx -y sturdyui mcp
```

或写入项目根目录 `.mcp.json`：

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><strong>Cursor</strong>（<code>.cursor/mcp.json</code>）</summary>

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><strong>Antigravity</strong>（<code>.agents/mcp_config.json</code> 或全局 MCP 配置）</summary>

```json
{
  "mcpServers": {
    "sturdyui": {
      "command": "npx",
      "args": ["-y", "sturdyui", "mcp"]
    }
  }
}
```

</details>

**内置 10 项 MCP 工具**：`sturdyui_check`、`sturdyui_export_design_contracts`、`sturdyui_compile_design_to_ir`、`sturdyui_harvest_project_profile`、`sturdyui_generate_target_code`、`sturdyui_verify_fast_loop`、`sturdyui_audit_motion_craft`、`sturdyui_audit_taro_static`、`sturdyui_generate_signoff_board`、`sturdyui_format_handoff_brief`。

**配套 Agent Skill**：仓库内置官方技能 [`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md)，配合 MCP Server 可让 Claude Code、Cursor 与 Antigravity 自动遵循「先锁双契约 → 编码实现 → 门禁压测 → 按 `data-sturdy-loc` 自愈收敛至 `G=100`」的标准工程流。

### 参与开发与本地运行示例画廊

如需克隆 Monorepo 参与贡献、运行全量 Vitest 测试套件，或在本地体验内置示例（需 **Node.js `>= 22.13.0`** 与 **pnpm `9.x`**）：

```bash
git clone https://github.com/Wangjian-damon/sturdyui.git
cd sturdyui
pnpm install
npx playwright install chromium webkit
pnpm build && pnpm typecheck && pnpm test && pnpm doctor

# 运行任意一个 Vue 移动端交互示例并执行全量门禁
cd examples/echopod-moodboard   # 或 voltgrid-moodboard / pulsebill-zero-figma
pnpm install && pnpm build && pnpm audit:motion && pnpm gate:sturdyui && pnpm preview

# 或在仓库根目录一键运行离线 Figma -> H5/Taro 四层门禁范例
node examples/figma-h5-taro-paradigm/run-paradigm.mjs
```

---

## 功能成熟度矩阵

| 成熟度 | 涵盖能力 | 说明与前置条件 |
| :--- | :--- | :--- |
| **Stable（稳定可用）** | npm 正式发布包（`sturdyui` 与 `@sturdyui/*` v0.1.0，支持零克隆 `npx sturdyui`）、`@sturdyui/protocol`、`@sturdyui/intent-compiler`、Moodboard DNA + W3C DTCG + Figma JSON/API 摄取器、`DESIGN.md` / `MOTION.md` 双契约合成、静态动效与 Taro 兼容性审计器、Playwright Chromium 4 层门禁（L1 + L1.5 + L2 5 态混沌 + L3 SSIM/热力图）、`sturdyui check` & `sturdyui doctor`、H5 WebKit 探针、零 CDN 单文件 HTML 验收看板、MCP stdio 服务（10 项工具：9 个 `sturdyui_*` + `sturdyui_check`） | 100% 离线确定性单测覆盖，可直接用于本地 CI 与 AI 编码闭环 |
| **Experimental（实验阶段）** | 纯截图布局分割 + `dHash`/`vtracer` 资产提取、微信小程序探针、iOS 模拟器探针、可选 LLM 语义增强通道（`STURDYUI_LLM_API_KEY`） | 微信小程序探针需本机微信开发者工具或注入 `CustomWeappHeadlessDriver`；iOS 模拟器探针仅限 macOS 且需 Booted Simulator + `xcrun simctl` + `idb`（环境不满足时返回结构化预检 SVG 回退结果，不会崩溃） |
| **Planned（规划中）** | **Sturdy UI Studio**（交互式 MCP App，SEP-1865，规划于 v0.2）、React/Next.js + Tailwind 示例应用、PR 门禁自动评论 GitHub Action | 进展详见 [`ROADMAP.md`](./ROADMAP.md) |

---

## 架构与工程文档

| 文档 | 说明 |
| :--- | :--- |
| **[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)** | 全链路数据流与核心算法详单：CIEDE2000、Moodboard DNA、DTCG、双契约合成、13 项动效规则、L1–L3 门禁与 `sturdyui check/doctor` |
| **[`docs/00-CONTEXT-AND-VISION.md`](./docs/00-CONTEXT-AND-VISION.md)** | 设计背景推演、存量老项目接入四原则与四大架构权衡决策 |
| **[`AGENTS.md`](./AGENTS.md)** | 工程执行宪法：单向依赖 DAG、内置 `node:sqlite`、纯截图图标解离红线与防震荡棘轮状态机 |
| **[`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md)** | 面向 Claude Code / Cursor / Antigravity 的官方 Agent Skill |
| **[`ROADMAP.md`](./ROADMAP.md)** | 已完成里程碑与公开迭代路线图 |
| **[`CONTRIBUTING.md`](./CONTRIBUTING.md)** | 本地开发环境、编码规范与贡献指南 |
| **[`LICENSE`](./LICENSE)** | MIT 开源协议 |
