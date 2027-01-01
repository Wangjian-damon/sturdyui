<div align="center">

<a href="https://wangjian-damon.github.io/sturdyui/?lang=zh">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme-hero-dark-zh.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/readme-hero-light-zh.png" />
    <img src="./docs/assets/readme-hero-light-zh.png" width="100%" alt="Sturdy UI — AI 生成的界面，经得起真实内容考验" />
  </picture>
</a>

<br />

<h3>把 Figma、网页 URL、截图或一句话，迅速还原为稳过 G = 100 门禁的真实网页与微信小程序。</h3>

<p>
  <a href="https://www.npmjs.com/package/sturdyui"><img src="https://img.shields.io/npm/v/sturdyui?style=flat-square&color=0F9D6E&label=npm" alt="npm version" /></a>
  <a href="https://github.com/Wangjian-damon/sturdyui/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Wangjian-damon/sturdyui/ci.yml?style=flat-square&label=CI" alt="CI status" /></a>
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=zh"><img src="https://img.shields.io/badge/%E5%AE%98%E7%BD%91%E4%BD%93%E9%AA%8C-120fps%20%E5%9C%A8%E7%BA%BF-0F9D6E?style=flat-square" alt="Sturdy UI 官网" /></a>
  <a href="https://wangjian-damon.github.io/sturdyui/gallery/"><img src="https://img.shields.io/badge/%E7%9C%9F%E5%BA%94%E7%94%A8%E7%94%BB%E5%BB%8A-4%20%E5%A5%97%E8%AF%95%E7%8E%A9-0F172A?style=flat-square" alt="4 套真应用画廊" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-1E293B?style=flat-square" alt="MIT 开源协议" /></a>
</p>

<p>
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=zh"><strong>120fps 在线官网</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://wangjian-damon.github.io/sturdyui/gallery/"><strong>4 套真应用画廊</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#30-%E7%A7%92%E4%B8%8A%E6%89%8B"><strong>30 秒上手</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#%E9%98%B2%E9%9C%87%E8%8D%A1%E6%A3%98%E8%BD%AE%E5%B7%A5%E4%BD%9C%E5%8E%9F%E7%90%86"><strong>门禁架构</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="./README.md">English</a> / <strong>简体中文</strong>
</p>

</div>

---

| `G = 100` 混沌几何验证 | `15` 条动效与 rAF AST | `12` 项 MCP 工具 + Studio | `268` Lucide 图标 + PR 门禁 |
| :---: | :---: | :---: | :---: |
| 5 态真实浏览器压测（`320pt`–`1440px`） | 拦截布局重排、硬切弹窗与缺失降敏 | SEP-1865 交互式侧栏驾驶舱（Claude Code / Cursor / Antigravity） | 内置 Lucide dHash 矢量匹配 + 开箱即用 GitHub PR Action · MIT |

> **为什么需要 Sturdy UI？** 直接让 AI 写界面，运气好截一张图看着还行，一遇到超长文案、空数据或小屏手机就会按钮重叠、文字裁断、动效掉帧。**Sturdy UI** 一行命令接入你的 AI 编程工具：把你手头的任意参考（Figma、网页 URL、截图或一句话）编译为锁定的 `DESIGN.md` + `MOTION.md` 契约，在后台用真实浏览器跑完 4 层自动化门禁，按精确 `文件:行号` 驱动 AI 自愈到 `G = 100` 再交付。

---

## 30 秒上手

### 1. 一行命令自动配好主流 AI 编辑器（零手工改 JSON）

```bash
npx sturdyui setup
```

自动写入 **Claude Code**、**Cursor** 与 **Antigravity** 配置，检测 [Node.js 20+ LTS](https://nodejs.org/)，并自动复用本机已有的 Chrome 或 Edge 浏览器。

### 2. 重新打开编辑器，像聊天一样说出你的想法

```text
· 参考网页 URL 还原： "用 Sturdy UI 反解析 https://example.com 的风格与动效，做我的工作室财务看板。"
· 参考一张截图还原：  "用 Sturdy UI 提取 ./ref.png 的视觉与节奏，做一个播客 App。"
· 参考 Figma 还原：   "用 Sturdy UI 把这份 Figma 设计稿做成一个能直接用的网页或微信小程序。"
· 一句话零稿成稿：    "用 Sturdy UI 从零设计并做一个极简清新的个人订阅账单管家。"
```

*（也可以在编辑器里直接选用 4 个内置 MCP 引导模板：`build_from_webpage`、`build_from_screenshot`、`build_from_figma`、`build_from_idea`，或调用 `sturdyui_open_studio` 直接在侧边栏打开交互式 **Sturdy UI Studio** 驾驶舱。）*

---

## 可定制 6 轴审美引擎与 Gate L1.6（`v0.5` 已合入 `main`）

Sturdy UI 绝不写死单一默认画风，而是将审美拆解为 **6 个正交可组合维度**（密度 `density`、表面质感 `surfaceCraft`、色彩策略 `colorStrategy`、几何语法 `geometryGrammar`、强调色与卡片嵌套预算、标题字阶张力与等宽数字），并通过 **Gate L1.6** 按项目自己的契约做确定性验收（同时严格保持 Gate L2 几何硬门禁 `G >= 95` 优先级永远高于视觉微调）：

- **6 套差异化内置风格包**：`linear-monochrome`、`apple-ceramic`、`swiss-editorial`、`stripe-luminous`、`wechat-utility`、`brutalist-studio`
- **单轴自由混搭** 或 **团队可共享 JSON 风格包**（`--aesthetic ./brand-taste.json`），无损写入并往返解析 `DESIGN.md`（`## 7. Aesthetic Profile`）
- **参考网页 6 轴自动反推**：`--url` 抓取参考网页时自动提取 `WebpageLayoutDna.inferredAesthetic`
- **90/9/1 极简中性色 Studio & 实时切肤官网**：Studio 与 120fps 官网均已接入 `Linear / Ceramic / Swiss` 实时多风格文法切换器

```bash
# 单轴混搭：Linear 暗色细线表面 + Swiss 2pt 锐角 + 杂志级 2.3x 标题张力
npx sturdyui export-contracts --name MyApp --aesthetic linear-monochrome \
  --geometry-grammar sharp-swiss --max-radius 2 --min-display-ratio 2.3 --out-dir .

# 按团队自定义风格包 JSON 执行 Gate L1.6 运行时审美门禁
npx sturdyui check ./dist --aesthetic ./brand-taste.json --aesthetic-gate
```

---

## 交互式 Studio MCP App、PR 门禁 Action 与 268 个内置 Lucide 图标（`v0.4.0+`）

### 1. Sturdy UI Studio（SEP-1865 交互式 MCP App）

无需离开 AI 编辑器即可在侧边栏/内联面板实时排障：一键切换 5 态混沌截图与违规红框、点击 `data-sturdy-loc` 秒跳源码行号、勾选指定项一键 `Fix Selected` 派发给 AI 修复、查看防震荡棘轮收敛折线（`G = 72 → 100`），并在 **Contract Lab** 里实时回放 `MOTION.md` 动效曲线：

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/studio-cockpit-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/studio-cockpit-light.png" />
    <img src="./docs/assets/studio-cockpit-dark.png" width="100%" alt="Sturdy UI v0.4.0 Studio 交互式 MCP App 三联视图：5 态混沌红框检查器、防震荡棘轮收敛趋势与 Contract Lab" />
  </picture>
</div>

### 2. 开箱即用 PR Gate GitHub Action（自动 PR 打分评论 + 离线 HTML 看板）

10 行 YAML 把 Sturdy UI 接入团队 CI，每个 PR 自动跑双端 5 态压测、幂等更新折叠评分表并上传零 CDN 签收报告：

```yaml
name: Sturdy UI PR Gate
on: [pull_request]
permissions:
  contents: read
  pull-requests: write
jobs:
  ui-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
      - uses: Wangjian-damon/sturdyui@v0.4.0
        with:
          target: ./dist
          src-dir: ./src
          device: both
          min-score: '95'
```

### 3. 内置 268 个 Lucide 64-bit `dHash` 矢量图标包（零配置截图识图标）

甩进一张产品截图无需先自建图标库：`@sturdyui/ingestors` 已预置 **268 个 ISC 协议标准 Lucide UI 图标**的 64-bit 感知哈希索引（Node 20 LTS 内存即用，Node 22.13+ 支持一键灌入 `node:sqlite`），常见导航/操作/电商/金融图标确定性还原为干净 `.svg`，杜绝大模型手写畸形路径。

---

## 任意参考输入 → 真实可玩成品（点击体验）

以下 5 个展示全部是**可以直接交互体验的真实线上产物**，不是静态效果图。

### 网页参考 URL（`--url`）→ 120fps 一镜到底官网（`sturdyui parity 100/100`）

<div align="center">
  <a href="https://wangjian-damon.github.io/sturdyui/?lang=zh">
    <img src="./docs/assets/official-site-strip-zh.png" width="100%" alt="Sturdy UI 120fps 官网实景三联：Gate Pulse 首屏、6 轴精密六边形雷达 HUD、4 套参考还原真应用" />
  </a>
</div>

<br />

### 设计参考 · 截图参考 · 高密度图 · 一句话零稿 → 4 套实测真应用（`G = 100`）

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. MintLedger</strong> &nbsp;<code>设计参考还原</code> &nbsp;<code>G = 100</code><br />
      <sub>暗黑金融分账与财务面板 · 桌面 + 移动双端 · React 19</sub><br /><br />
      <a href="https://wangjian-damon.github.io/sturdyui/mintledger/">
        <img src="./docs/assets/showcase/mintledger-overview.png" width="100%" alt="MintLedger 暗黑金融桌面看板" />
      </a><br /><br />
      <a href="https://wangjian-damon.github.io/sturdyui/mintledger/"><strong>打开真应用试玩 →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/mintledger-dashboard/README.md">查看源码</a>
    </td>
    <td width="50%" valign="top">
      <strong>2. EchoPod</strong> &nbsp;<code>截图参考还原</code> &nbsp;<code>G = 100</code><br />
      <sub>暖色编辑风播客队列、章节播放器与时间戳笔记 · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/echopod/">
          <img src="./docs/assets/showcase/echopod-discover.png" width="31%" alt="EchoPod Discover" />
          <img src="./docs/assets/showcase/echopod-player.png" width="31%" alt="EchoPod Chapter Player" />
          <img src="./docs/assets/showcase/echopod-clips.png" width="31%" alt="EchoPod Clip Notes" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/echopod/"><strong>打开真应用试玩 →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/echopod-moodboard/README.md">查看源码</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. VoltGrid</strong> &nbsp;<code>高密度图还原</code> &nbsp;<code>G = 100</code><br />
      <sub>电动汽车超充站与实时遥测 · 320pt 极端窄屏零溢出 · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/voltgrid/">
          <img src="./docs/assets/showcase/voltgrid-stations.png" width="31%" alt="VoltGrid Stations" />
          <img src="./docs/assets/showcase/voltgrid-charge.png" width="31%" alt="VoltGrid Live Charge" />
          <img src="./docs/assets/showcase/voltgrid-history.png" width="31%" alt="VoltGrid Energy History" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/voltgrid/"><strong>打开真应用试玩 →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/voltgrid-moodboard/README.md">查看源码</a>
    </td>
    <td width="50%" valign="top">
      <strong>4. PulseBill</strong> &nbsp;<code>一句话零稿成稿</code> &nbsp;<code>G = 100</code><br />
      <sub>零 Figma 极简订阅与账单管家 · Apple Tactile · Vue 3 SFC</sub><br /><br />
      <p align="center">
        <a href="https://wangjian-damon.github.io/sturdyui/pulsebill/">
          <img src="./docs/assets/showcase/pulsebill-overview.png" width="31%" alt="PulseBill Overview" />
          <img src="./docs/assets/showcase/pulsebill-sheet.png" width="31%" alt="PulseBill Sheet" />
          <img src="./docs/assets/showcase/pulsebill-insights.png" width="31%" alt="PulseBill Insights" />
        </a>
      </p>
      <a href="https://wangjian-damon.github.io/sturdyui/pulsebill/"><strong>打开真应用试玩 →</strong></a> &nbsp;&middot;&nbsp;
      <a href="./examples/pulsebill-zero-figma/README.md">查看源码</a>
    </td>
  </tr>
</table>

> **原创声明**：参考风格模式仅提取**视觉 Token 与动效语法**（配色极性、字阶、圆角与编排节奏），落地为完全原创的产品、文案、代码与程序化生成插画（`examples/*/scripts/render-*.mjs`），不二次分发任何第三方参考原图。

<details>
<summary><strong>观看真实浏览器 Before → After 混沌压测自动自愈演示（GIF）</strong></summary>

<br />

<p align="center">
  <img src="./docs/assets/hero-chaos-demo.gif" width="100%" alt="Sturdy UI 真实浏览器混沌压测与自动修好错位/遮挡演示" />
</p>

</details>

---

## 防震荡棘轮工作原理

确定性计算几何与动效门禁**永远优先于主观视觉微调**；任何导致几何得分回退（`G_new < G_prev`）或新增阻塞违规的补丁都会自动回滚，锁定上一版最优产物。

```mermaid
flowchart LR
  A["4 类参考输入<br/>Figma · 网页 URL · 截图 · 一句话"] --> B["契约编译器<br/>DESIGN.md + MOTION.md<br/>64-bit dHash (node:sqlite)"]
  B --> C["AI 编辑器生成应用<br/>Claude Code · Cursor · Antigravity"]
  C --> D["4 层浏览器门禁<br/>L1 WCAG · L1.5 15 条 AST<br/>L2 5 态混沌 · L3 SSIM"]
  D -->|"G < 95 或有 Blocker"| E["定位 data-sturdy-loc<br/>精确修补并重验"]
  E --> D
  D -->|"视觉微调导致几何退步"| F["棘轮自动回滚<br/>锁定最优几何版本"]
  F --> G["交付 G = 100 真应用 +<br/>零 CDN 离线签收看板"]
  D -->|"G = 100 · 0 Blocker"| G
```

---

## 谁适合用？真实能力边界与 AI 模型搭配

为了避免“万能工具”的过度承诺，这里直接写明 4 类典型用户今天能稳稳做到什么程度、当前真实边界在哪里，以及对 AI 模型强弱的依赖度：

| 角色 / 起点 | 今天能稳稳做到 | 当前真实边界 | 推荐起点 |
| :--- | :--- | :--- | :--- |
| **AI Vibe Coding 者**<br>*(意向图 / 网页 / 一句话)* | **85%–95% 成品感**：自动锁死配色、排版、圆角与动效契约，`--device both` 5 态混沌自动修到 `G = 100`，消除廉价 AI 模板味与崩版 | 单图之外的多页面信息架构与业务规则仍由 AI 推断（见《推断清单》），需作者拍板；定制品牌插画/3D 资产无法凭糊图凭空变出 | `npx sturdyui export-contracts --name MyApp --moodboard ./ref.png --out-dir .` |
| **传统前端工程师**<br>*(设计稿 & 存量/新增项目)* | **85%–90% 还原 + 存量护栏**：先扫描老项目已有组件与 CSS/LESS/Tailwind Token；纯截图走 64-bit `dHash` 禁止 LLM 手写畸形 SVG；配 L3 SSIM 热图、Taro 静态审计与网页动效 `parity` | 专注视觉还原、动效合规与几何稳健，不管复杂业务状态机、鉴权联调或地图/K 线画布；Web/H5 Chromium 闭环最成熟，微信真机与 iOS 深度探针在路线图推进中 | `npx sturdyui check ./dist --src ./src --device both --html signoff.html` |
| **后端工程师**<br>*(懂一点前端 · 单人交付)* | **80%–90% 专业前端水准**：把前端隐性审美翻译成后端熟悉的「强契约 Schema → 自动化单测门禁 → 按精确行号修到全绿」闭环，单人稳出中后台、工具站、H5 与官网 | 只审计界面与动效产出；若遇复杂构建插件冲突、SSR 水合报错或原生 SDK 桥接，仍需基础工程排障 | `npx sturdyui setup && npx sturdyui check ./dist --device both` |
| **产品经理 / UI 设计师**<br>*(高保真原型 & 可视化签收)* | **原型 & Studio 实时签收**：30 秒配好后用 4 套大白话模板出可点击原型；直接在 **Sturdy UI Studio** 侧边栏切 5 态看红框、看棘轮收敛图与 `DESIGN.md` 色板，或双击零 CDN 离线 HTML 拍板 | 仍需 Node 20+ 与 AI 编辑器环境，精细改版通过勾选 `Fix Selected` / 代码驱动而非 Figma 拖拽 | `npx sturdyui setup` + `sturdyui_open_studio` |

### 对 AI 模型强弱的要求高不高？

**结论：Sturdy UI 相当于给模型穿上一层「确定性外骨骼」，显著降低日常界面开发对昂贵旗舰模型的依赖。**

- **中 / 轻量代码模型（Flash / Sonnet / 开源代码模型）+ Sturdy UI → 日常业务主力（稳跑 `G = 100`）**：色板、字号、dHash 图标、Shader/动效提取与 4 层门禁全在本地确定性执行，门禁精确给出 `文件:行号 + 期望约束`，中轻模型只需按工单修补，既快又省 Token，且防震荡棘轮保证改歪自动回退。
- **旗舰强推理模型（Pro / Opus）+ Sturdy UI → 复杂创意天花板（2–3 轮到位）**：对于多章节 120fps 一镜到底动效官网、复杂 Canvas/WebGL 数学复刻或零设计稿从 0 到 1 原创架构，强模型配 Sturdy UI 契约反解析与客观 `parity` 验收上限最高。

---

## 对比一览

| 创作者最关心的点 | **Sturdy UI** | 直接问 AI | Figma MCP | v0 / Bolt |
| :--- | :---: | :---: | :---: | :---: |
| **支持 Figma / 网页链接 / 截图 / 一句话** | **全部 4 种** | 无结构化提取 | 仅 Figma | 提示词 / 截图 |
| **一行命令配好主流 AI 编辑器** | **支持**（`npx sturdyui setup`） | 不适用 | 需手改 JSON | 云端网页版 |
| **锁定视觉与 120fps 动效契约** | **支持**（`DESIGN.md` + `MOTION.md`） | 极易跑偏成模板 | 仅读节点树 | 偏通用模板 |
| **5 态混沌几何压测 + 防震荡自动回滚** | **支持**（真实浏览器闭环） | 需肉眼反复催改 | 不支持 | 需反复改词 |
| **同时支持网页与微信小程序（Taro）** | **支持** | 不稳定 | 需手工适配 | 仅网页 |
| **100% 本地免费（MIT）** | **支持** | 取决于工具 | 部分 | 付费云端 SaaS |

---

## 常见问题

- **完全不会 React / Vue / CSS 能用吗？** 可以，运行一次 `npx sturdyui setup` 后全程用中文或英文大白话和 Claude Code / Cursor / Antigravity 对话即可。
- **电脑上需要提前装什么？** 只需要 [Node.js 20+（LTS）](https://nodejs.org/) 和常见的 Chrome 或 Edge（自动复用；Node 22.13+ 可进一步开启零 C++ 编译的内置 `node:sqlite` 图标库与历史基线）。
- **除了网页，真的能做微信小程序吗？** 可以，直接说明做微信小程序（Taro）即可，完整范例见 [`examples/figma-h5-taro-paradigm`](./examples/figma-h5-taro-paradigm/README.md)。
- **我的代码和设计稿会上传云端吗？** 不会，100% 本地运行，MIT 协议开源免费。

---

## 面向开发者与进阶用户

<details>
<summary><strong>手工 MCP 配置、命令行快捷用法、12 项工具（+ Studio）与 4 项模板</strong></summary>

### 手工注册 MCP Server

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

# 一条命令同时验桌面 Web + 手机移动端，并生成单文件离线可视化报告与 PR 评论 Markdown
npx sturdyui check ./dist --device both --src ./src --html ./.sturdyui-out/signoff-board.html --pr-comment ./.sturdyui-out/pr-comment.md

# 客观对比目标页与参考网站的滚动编排、Shader/3D、交互状态、微工艺与背景动态密度（输出离线逐帧看板）
npx sturdyui parity --ref https://example.com --target http://127.0.0.1:4173 --device web --html ./.sturdyui-out/parity-report.html

# 单独导出内置 Agent Skill 到指定项目（零克隆）
npx sturdyui init-skill --target cursor
```

**内置 12 项模型可见 MCP 工具（+ 4 项 Studio 应用专用工具）**：`sturdyui_open_studio`、`sturdyui_check`、`sturdyui_export_design_contracts`、`sturdyui_compile_design_to_ir`、`sturdyui_harvest_project_profile`、`sturdyui_generate_target_code`、`sturdyui_verify_fast_loop`、`sturdyui_audit_motion_craft`、`sturdyui_audit_taro_static`、`sturdyui_generate_signoff_board`、`sturdyui_format_handoff_brief`、`sturdyui_compare_choreography_parity`。

**内置 4 项 MCP 引导模板**：`build_from_webpage`、`build_from_screenshot`、`build_from_figma`、`build_from_idea`。

</details>

<details>
<summary><strong>技术架构：4 层质量门禁、内置 <code>node:sqlite</code> 与严格单向 DAG</strong></summary>

1. **4 层自动化生产质量门禁（`@sturdyui/verifiers-fast`）**
   - **Gate L1 · 意图对齐 + WCAG 2.1 + 运行时卫生**：校验节点完备度、CIEDE2000 色差、字号/圆角偏移、WCAG 2.1 对比度、零 `console.error` / `pageerror` / HTTP 报错、CLS（`<= 0.05`）、破图检测与 `IMAGE_CONTAINER_CLIP`。
   - **Gate L1.5 · 静动结合 `MOTION.md` 物理门禁**：执行 15 项静态 AST/CSS 规则（拦截 `transition: all`、布局属性过渡、`scale(0)`、`linear` UI 动效、裸 `:hover`、缺失 `prefers-reduced-motion`、超长动效、`no-hard-cut-overlay` 裸 `v-if` 遮罩硬切、`no-raf-layout-thrash` / `no-raf-layout-write` 及小程序 `touchmove` 内 `setData`），叠加运行时 `<16px` 输入框检测与隔离标签页点击探针。
   - **Gate L2 · 5 态混沌压测 + 防震荡棘轮**：在 `BASELINE`、`EMPTY_STATE`、`SHORT_2CHAR`、`LONG_3X_STRESS`、`NARROW_320PT` 下断言 7 项几何不变量，标注 `data-sturdy-loc` 精确行号，任何导致几何退步的视觉补丁自动回滚。
   - **Gate L3 · 感知像素对比 + 零 CDN 签收看板**：计算 `8×8` Wang-Bovik SSIM、文本遮罩结构 SSIM、`8×8×8` RGB 直方图相似度、局部媒体区 SSIM 与热力图，导出单文件离线 `sturdyui-signoff-report.html`。
2. **零 C++ 原生编译依赖**：本地持久化（64-bit 图标 `dHash` 索引库、存量页面基线快照）全部基于 Node.js `>= 22.13.0` 内置免参数 `node:sqlite`。
3. **严格单向依赖 DAG**：
   - `@sturdyui/protocol`（零同仓依赖，唯一 Zod 数据契约源）
   - `@sturdyui/ingestors` / `@sturdyui/intent-compiler` / `@sturdyui/project-profiler` / `@sturdyui/verifiers-fast` / `@sturdyui/probes-host`（仅依赖 `@sturdyui/protocol`）
   - `sturdyui`（`packages/mcp-server`，顶层 CLI 与 stdio MCP 编排器）

</details>

<details>
<summary><strong>功能成熟度、本地开发与工程文档</strong></summary>

| 成熟度 | 涵盖能力 | 说明与前置条件 |
| :--- | :--- | :--- |
| **Stable（稳定可用）** | `sturdyui` 与 `@sturdyui/*` npm 包、`npx sturdyui setup`、**Sturdy UI Studio（SEP-1865 交互式 MCP App）**、**PR Gate GitHub Action（`action.yml` + `--pr-comment`）**、**268 个内置 Lucide `dHash` 图标包**、Figma JSON/API + W3C DTCG + 截图 + 已有网页 URL 风格与动效 DNA 提取、`DESIGN.md` / `MOTION.md` 合成、动效与 Taro 审计、Playwright Chromium 4 层门禁、`check` / `parity` / `doctor` / `init-skill`、H5 WebKit 探针、离线签收与对标看板、MCP 服务（12 工具 + 4 应用专用工具 + 4 引导模板） | 100% 离线确定性单测覆盖 |
| **Experimental（实验阶段）** | 纯截图布局分割 + `dHash`/`vtracer` 资产提取、微信小程序探针、iOS 模拟器探针、可选 LLM 语义增强通道（`STURDYUI_LLM_API_KEY`） | 微信小程序探针需微信开发者工具或自定义驱动；iOS 模拟器探针仅限 macOS（`xcrun simctl` + `idb`） |
| **Planned（规划中）** | 更深入端侧探针（无头微信 CI 驱动、iOS SwiftUI Dynamic Type、Android Compose）、Tabler / SF Symbols 图标包、Figma Variables API 与 Style Dictionary v4 适配器 | 进展详见 [`ROADMAP.md`](./ROADMAP.md) |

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
