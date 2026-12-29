[English](./README.md) | 简体中文

# Sturdy UI

### 不懂前端，也能把 Figma、网页、截图或一句话，变成真正能用的网页、小程序或 App。

[![npm version](https://img.shields.io/npm/v/sturdyui.svg)](https://www.npmjs.com/package/sturdyui)
[![CI](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml/badge.svg)](https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demos-Try%204%20Apps-0F172A.svg)](https://wangjian-damon.github.io/sturdyui/)
[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](./LICENSE)

如果你正在用 **Claude Code**、**Cursor** 或 **Antigravity** 做产品——哪怕你是产品经理、设计师、独立创作者或后端工程师——大概率遇到过同样的问题：直接让 AI 写界面，做出来要么像千篇一律的模板，要么按钮被挡住、文字挤成一团，自己又不懂前端，根本不知道怎么向 AI 描述怎么改。

**Sturdy UI** 一行命令接入你的 AI 编程工具。把手头已有的任意参考（Figma 设计稿、一个喜欢的网页、一张截图，或者只有一句话）丢给 AI，Sturdy UI 会帮 AI 稳稳还原你想要的风格与手感，并在后台用真实浏览器**自动检查、自动把错位和遮挡修好**，再把能直接打开用的成品交给你。

<p align="center">
  <img src="./docs/assets/hero-chaos-demo.gif" width="100%" alt="Sturdy UI 演示：给一份 Figma、一个已有网页、一张截图或一句话，用大白话告诉 AI，直接做出可交互的网页、小程序与 App，并在后台自动修好布局缺陷" />
</p>

---

## 30 秒上手（只需两步 · 零手工改配置）

### 第一步 — 在你的项目文件夹里运行一行命令

```bash
npx sturdyui setup
```

它会自动帮你配好 **Claude Code**、**Cursor** 和 **Antigravity** —— 不用手工编辑任何 JSON 配置文件，只要电脑上有 Chrome 或 Edge 就直接可用（兼容 [Node.js 20+ LTS](https://nodejs.org/)）。

### 第二步 — 重新打开 AI 编辑器，像平时聊天一样说一句话

不需要记命令，也不用懂任何 CSS 术语，直接说你的想法（或直接选用内置的 4 个 MCP 引导模板）：

```text
· 照着喜欢的网页做： "用 Sturdy UI 参考 https://example.com 的风格，帮我做一个工作室财务看板。"
· 照着一张截图做：   "用 Sturdy UI 提取 ./ref.png 的风格，帮我做一个播客 App。"
· 照着 Figma 还原：  "用 Sturdy UI 把这份 Figma 设计稿做成一个能直接用的网页或微信小程序。"
· 只有一句话想法：   "用 Sturdy UI 从零设计并做一个极简清新的个人订阅账单管家。"
```

接下来你的 AI 会自动锁定视觉风格、生成可运行的应用、自己在真实浏览器里检查长文字/小屏幕有没有错位或遮挡、自动修好，最后告诉你怎么点开预览。

---

## 四种起点，随手就能开始

| 你手头有什么 | 丢给 AI 什么 | 你最终拿到什么 |
| :--- | :--- | :--- |
| **一份 Figma 设计稿** | Figma 链接或导出的设计文件 | 高还原度、可直接点击使用的网页、微信小程序或移动端界面 |
| **一个喜欢的网页** | 任意 `https://...` 网址 | 自动提取该网站的**布局骨架、字体层级、圆角与配色气质**，做出你自己的原创应用 |
| **任意参考截图** | 本地 `.png` / `.jpg` 灵感图或截图 | 自动提取色板、对比度与版式节奏，拒绝廉价 AI 模板感 |
| **只有一句话想法** | 一句大白话功能描述 | 自动匹配精选视觉与动效风格，从零做出完整可交互应用 |

---

## 用 Sturdy UI 做出来的真实可玩成品（点击体验）

下面这 4 个全部是**可以直接点着玩的真实应用**，不是静态效果图。点进 **[在线演示画廊](https://wangjian-damon.github.io/sturdyui/)** 亲自体验：

### 1. MintLedger · 深色工作室分账与财务面板（桌面端 + 移动端）
> **[在线试玩](https://wangjian-damon.github.io/sturdyui/mintledger/)** · [`查看源码`](./examples/mintledger-dashboard/README.md) · *基于深色金融风参考生成*

<p align="center">
  <img src="./docs/assets/showcase/mintledger-overview.png" width="100%" alt="MintLedger 深色财务分账面板总览" />
</p>

### 2. EchoPod · 播客队列、章节播放器与时间戳笔记
> **[在线试玩](https://wangjian-damon.github.io/sturdyui/echopod/)** · [`查看源码`](./examples/echopod-moodboard/README.md) · *基于浅色杂志风参考截图生成*

| Discover 发现与队列 | Chapter Player 章节播放器 | Clip Notes 时间戳笔记 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/echopod-discover.png" width="240" alt="EchoPod Discover" /> | <img src="./docs/assets/showcase/echopod-player.png" width="240" alt="EchoPod Chapter Player" /> | <img src="./docs/assets/showcase/echopod-clips.png" width="240" alt="EchoPod Clip Notes" /> |

### 3. VoltGrid · 电动汽车超充站与实时充电管理
> **[在线试玩](https://wangjian-damon.github.io/sturdyui/voltgrid/)** · [`查看源码`](./examples/voltgrid-moodboard/README.md) · *基于清爽工具风参考截图生成*

| Stations 超充站列表 | Live Charge 实时充电遥测 | Energy History 充电记录 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/voltgrid-stations.png" width="240" alt="VoltGrid Stations" /> | <img src="./docs/assets/showcase/voltgrid-charge.png" width="240" alt="VoltGrid Live Charge" /> | <img src="./docs/assets/showcase/voltgrid-history.png" width="240" alt="VoltGrid Energy History" /> |

### 4. PulseBill · 轻订账单
> **[在线试玩](https://wangjian-damon.github.io/sturdyui/pulsebill/)** · [`查看源码`](./examples/pulsebill-zero-figma/README.md) · *零设计稿，仅凭一句话想法生成*

| Overview 账单总览 | Bottom Sheet 记账抽屉 | Insights 预算统计 |
| :---: | :---: | :---: |
| <img src="./docs/assets/showcase/pulsebill-overview.png" width="240" alt="PulseBill Overview" /> | <img src="./docs/assets/showcase/pulsebill-sheet.png" width="240" alt="PulseBill Sheet" /> | <img src="./docs/assets/showcase/pulsebill-insights.png" width="240" alt="PulseBill Insights" /> |

> **原创声明**：参考风格模式仅提取**视觉风格**（配色、明暗极性、圆角与动效节奏），落地为完全原创的产品、文案、代码与示例脚本 `examples/*/scripts/render-*.mjs` 程序化生成的插画，不二次分发任何第三方参考原图。

---

## 为什么非前端用户也能直接上手用好？

- **不用懂 CSS 或设计术语** —— 不用苦恼“怎么形容页面哪里别扭”，Sturdy UI 会把你的参考转成 AI 听得懂的精确规范。
- **不用自己拿肉眼找界面 Bug** —— 交付给你之前，Sturdy UI 会在后台自动打开真实浏览器，用超长文字、空列表、小屏手机替你测一遍，发现重叠、截断、遮挡直接让 AI 自己修完。
- **内置 4 个开箱即用的引导模板** —— 在 Claude Code、Cursor 或 Antigravity 里可以直接选用内置 MCP 提示词模板（`build_from_webpage`、`build_from_screenshot`、`build_from_figma`、`build_from_idea`），填个网址或一句话就能跑。
- **100% 本地免费，不上传隐私** —— MIT 开源，全部在你自己电脑上运行，无需注册账号，无需云端付费订阅。

---

## 常见问题

- **完全不会 React / Vue / CSS 能用吗？**
  完全可以。运行一次 `npx sturdyui setup` 后，全程用中文或英文大白话跟 Claude Code / Cursor / Antigravity 对话即可。
- **支持哪些 AI 工具？**
  **Claude Code**、**Cursor** 和 **Antigravity**（`npx sturdyui setup` 会自动全部配好）。
- **电脑上需要提前装什么？**
  只需要 [Node.js 20+（LTS）](https://nodejs.org/) 和常见的 Chrome 或 Edge 浏览器（会自动复用你电脑里已有的浏览器；Node 22.13+ 可进一步开启可选的本地 SQLite 图标库与历史基线比对）。
- **除了网页，真的能做微信小程序吗？**
  可以，在对话里直接说要“微信小程序”即可。完整范例见 [`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md)。

---

## 对比一览

| 普通创作者最关心的点 | **Sturdy UI** | 直接问 AI | Figma MCP | v0 / Bolt |
| :--- | :---: | :---: | :---: | :---: |
| **支持 Figma / 网页链接 / 截图 / 一句话** | **全部 4 种** | 无结构化提取 | 仅 Figma | 提示词 / 截图 |
| **一行命令自动配好主流 AI 编辑器** | **支持**（`npx sturdyui setup`） | 不适用 | 需手改 JSON | 云端网页版 |
| **保持风格一致、拒绝 AI 模板感** | **支持** | 极易跑偏 | 仅读节点树 | 偏通用模板 |
| **自动在后台修好重叠与遮挡再交付** | **支持**（自动浏览器闭环） | 需靠人眼反复催改 | 不支持 | 需反复改词 |
| **同时支持网页与微信小程序** | **支持** | 不稳定 | 需手工适配 | 仅网页 |
| **100% 本地免费（MIT）** | **支持** | 取决于工具 | 部分 | 付费云端 SaaS |

---

## 面向开发者与进阶用户

<details>
<summary><strong>手工 MCP 配置、命令行直接调用与内置提示词列表</strong></summary>

### 手工注册 MCP Server

如果你不想用 `npx sturdyui setup`，也可以手动把以下配置加入对应工具：

- **Claude Code：** `claude mcp add sturdyui -- npx -y sturdyui mcp`（或项目根目录 `.mcp.json`）
- **Cursor：** `.cursor/mcp.json`
- **Antigravity：** `.agents/mcp_config.json`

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

### 命令行快捷用法

```bash
# 一键自动配置 Claude Code / Cursor / Antigravity 并体检本机环境
npx sturdyui setup

# 检测 Node >= 20、可选内置 node:sqlite（>= 22.13）与 Chromium / 本机 Chrome
npx sturdyui doctor

# 从已有网页链接、本地截图或一句话导出锁定契约（DESIGN.md + MOTION.md）
npx sturdyui export-contracts --name MyApp --dialect h5-react --url https://example.com --brief "我的工作室财务看板" --out-dir ./my-app
npx sturdyui export-contracts --name MyApp --dialect h5-vue --moodboard ./ref.png --brief "我的播客播放器" --out-dir ./my-app
npx sturdyui export-contracts --name PulseBill --dialect h5-vue --archetype apple-tactile --brief "极简个人订阅账单管家" --out-dir ./my-app

# 一条命令同时验桌面 Web + 手机移动端，并生成单文件离线可视化报告
npx sturdyui check ./dist --device both --src ./src --html ./.sturdyui-out/signoff-board.html

# 单独导出内置 Agent Skill 到指定项目（零克隆）
npx sturdyui init-skill --target cursor
```

**内置 10 项 MCP 工具**：`sturdyui_check`、`sturdyui_export_design_contracts`、`sturdyui_compile_design_to_ir`、`sturdyui_harvest_project_profile`、`sturdyui_generate_target_code`、`sturdyui_verify_fast_loop`、`sturdyui_audit_motion_craft`、`sturdyui_audit_taro_static`、`sturdyui_generate_signoff_board`、`sturdyui_format_handoff_brief`。

**内置 4 项 MCP 引导模板**：`build_from_webpage`、`build_from_screenshot`、`build_from_figma`、`build_from_idea`。

</details>

<details>
<summary><strong>技术架构：4 层质量门禁、防震荡棘轮、原生 <code>node:sqlite</code> 与严格单向 DAG</strong></summary>

1. **4 层自动化生产质量门禁（`@sturdyui/verifiers-fast`）**
   - **Gate L1 · 意图对齐 + WCAG 2.1 + 运行时卫生**：校验节点完备度、CIEDE2000 色差、字号/圆角偏移、WCAG 2.1 对比度、零 `console.error` / `pageerror` / HTTP 报错、CLS（`<= 0.05`）、破图检测与 `IMAGE_CONTAINER_CLIP`。
   - **Gate L1.5 · 静动结合 `MOTION.md` 物理门禁**：执行 13 项静态 AST/CSS 规则（拦截 `transition: all`、布局属性过渡、`scale(0)`、`linear` UI 动效、裸 `:hover`、缺失 `prefers-reduced-motion`、超长动效、`no-hard-cut-overlay` 裸 `v-if` 遮罩硬切、小程序 `touchmove` 内 `setData`），叠加运行时 `<16px` 输入框检测与隔离标签页点击探针。
   - **Gate L2 · 5 态混沌压测 + 防震荡棘轮**：在 `BASELINE`、`EMPTY_STATE`、`SHORT_2CHAR`、`LONG_3X_STRESS`、`NARROW_320PT` 下断言 7 项几何不变量，标注 `data-sturdy-loc` 精确行号，任何导致几何退步的视觉补丁自动回滚。
   - **Gate L3 · 感知像素对比 + 零 CDN 签收看板**：计算 `8×8` Wang-Bovik SSIM、文本遮罩结构 SSIM、`8×8×8` RGB 直方图相似度、局部媒体区 SSIM 与热力图，导出单文件离线 `sturdyui-signoff-report.html`。
2. **零 C++ 原生编译依赖**：本地持久化（64-bit 图标 `dHash` 索引库、存量页面基线快照）全部基于 Node.js `>= 22.13.0` 内置免参数 `node:sqlite`。
3. **严格单向依赖 DAG**：
   - `@sturdyui/protocol`（零同仓依赖，唯一 Zod 数据契约源）
   - `@sturdyui/ingestors` / `@sturdyui/intent-compiler` / `@sturdyui/project-profiler` / `@sturdyui/verifiers-fast` / `@sturdyui/probes-host`（仅依赖 `@sturdyui/protocol`）
   - `sturdyui`（`packages/mcp-server`，顶层 CLI 与 stdio MCP 编排器）

</details>

<details>
<summary><strong>功能成熟度、参与贡献与工程文档</strong></summary>

| 成熟度 | 涵盖能力 | 说明与前置条件 |
| :--- | :--- | :--- |
| **Stable（稳定可用）** | `sturdyui` 与 `@sturdyui/*` npm 包、`npx sturdyui setup`、Figma JSON/API + W3C DTCG + 截图 + 已有网页 URL 风格提取、`DESIGN.md` / `MOTION.md` 合成、动效与 Taro 审计、Playwright Chromium 4 层门禁、`check` / `doctor` / `init-skill`、H5 WebKit 探针、离线签收看板、MCP 服务（10 工具 + 4 引导模板） | 100% 离线确定性单测覆盖 |
| **Experimental（实验阶段）** | 纯截图布局分割 + `dHash`/`vtracer` 资产提取、微信小程序探针、iOS 模拟器探针、可选 LLM 语义增强通道（`STURDYUI_LLM_API_KEY`） | 微信小程序探针需微信开发者工具或自定义驱动；iOS 模拟器探针仅限 macOS（`xcrun simctl` + `idb`） |
| **Planned（规划中）** | **Sturdy UI Studio**（交互式 MCP App，SEP-1865，v0.2）、Next.js + Tailwind 示例、PR 门禁自动评论 GitHub Action | 进展详见 [`ROADMAP.md`](./ROADMAP.md) |

```bash
git clone https://github.com/Wangjian-damon/sturdyui.git
cd sturdyui
pnpm install
npx playwright install chromium webkit
pnpm build && pnpm typecheck && pnpm test && pnpm doctor
```

| 文档 | 说明 |
| :--- | :--- |
| **[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)** | 全链路数据流、核心算法与 CLI/MCP 架构 |
| **[`docs/00-CONTEXT-AND-VISION.md`](./docs/00-CONTEXT-AND-VISION.md)** | 设计背景与架构权衡决策 |
| **[`AGENTS.md`](./AGENTS.md)** | 工程执行宪法与全仓红线 |
| **[`skills/sturdyui/SKILL.md`](./skills/sturdyui/SKILL.md)** | 内置 Agent Skill |
| **[`ROADMAP.md`](./ROADMAP.md)** | 已完成里程碑与迭代路线图 |
| **[`CONTRIBUTING.md`](./CONTRIBUTING.md)** | 本地开发环境与贡献指南 |
| **[`LICENSE`](./LICENSE)** | MIT 开源协议 |

</details>
