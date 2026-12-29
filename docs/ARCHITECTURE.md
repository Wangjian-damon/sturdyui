# Sturdy UI — 核心算法与工程规范详单

本文档为贡献者与 Coding Agent 提供 **Sturdy UI** 各模块精确的数据流、数学公式、协议契约与边界处理规范。

---

## 一、全链路五阶数据流与严格单向 DAG

Sturdy UI 采用严格的单向依赖有向无环图（DAG）：`@sturdyui/protocol` 为零同仓依赖契约中心；中间 5 个核心库仅允许依赖 `@sturdyui/protocol`；仅顶层编排包 `sturdyui`（`packages/mcp-server`）聚合串联全仓子包。本地持久化统一采用 Node.js `>= 22.13.0` 原生免标志内置 `node:sqlite`（`DatabaseSync`）。

```text
  [模式一: Figma JSON/API / W3C DTCG / 蓝湖 DOM / 纯截图]
  [模式二: 一句话产品描述 + 4 套设计原型]
  [模式三: 参考灵感图 Moodboard PNG/JPG/WEBP]
        │
        ├──► (@sturdyui/ingestors)
        │      • Figma JSON/API + W3C DTCG 解析 / 蓝湖摄取
        │      • 纯截图标尺边缘吸附 + 64-bit dHash 图标库匹配/抠图
        │      • Moodboard DNA 离线色板与明暗极性抽取 -> MoodboardVisualSeed
        ▼
  RawVisualDocument / MoodboardVisualSeed  (@sturdyui/protocol)
        │
        ├──► (@sturdyui/intent-compiler)
        │      • CIELAB ΔE00 色彩聚类 + 4/8pt 栅格吸附
        │      • 确定性弹性 UX 推理（+ 可选 STURDYUI_LLM_API_KEY 语义通道）
        ▼
  DesignIntentDocument  (@sturdyui/protocol)
        │
        ├──► (@sturdyui/project-profiler)
        │      • DESIGN.md + MOTION.md 双契约合成与解析
        │      • 存量 AST 组件逆向采集 + ΔE00 变量模糊吸附 + data-sturdy-loc 注入
        │      • 目标端源码生成 + 静态动效（13 规则）与 Taro 兼容性审计
        ▼
  目标端源码 (H5 React/Vue | 小程序 Taro/WXML | iOS SwiftUI)
        │
        ├──► 快环 (@sturdyui/verifiers-fast · Playwright Chromium 4 层门禁)
        │      • Gate L1   : 意图对齐 + WCAG 2.1 + 运行时卫生 + IMAGE_CONTAINER_CLIP
        │      • Gate L1.5 : 运行时 MOTION.md 物理校验 + reduced-motion + 实时点击交互探针
        │      • Gate L2   : 5 态混沌几何不变量 + SQLite 基线对比 + 防震荡棘轮自愈
        │      • Gate L3   : 8×8 SSIM / 文本遮罩 SSIM / 局部媒体 SSIM / Diff 热力图
        │
        └──► 慢环 (@sturdyui/probes-host) & 顶层编排 (sturdyui CLI / MCP Server)
               • H5 WebKit / 微信小程序 / iOS 模拟器宿主探针
               • 零 CDN 单文件验收看板 (sturdyui-signoff-report.html)
               • sturdyui check / sturdyui doctor / 10 项标准 stdio MCP 工具
```

---

## 二、设计意图编译算法（`@sturdyui/intent-compiler`）

### 1. 色彩聚类与栅格吸附（`style-quantizer.ts`）
- **CIEDE2000 色彩合并**：将 `RawVisualDocument` 中采集到的所有填充色、文本色、边框色转换至 CIELAB 空间。在 `strict-system` 模式下，按出现面积/频次降序遍历，凡与既有主色满足 $\Delta E_{00} \le 2.5$ 的杂色自动合并至该语义色槽位（如 `bgPrimary`、`surfaceCard`、`brandAccent`、`textPrimary`、`textSecondary`、`borderSubtle`）。
- **间距与尺寸栅格化**：
  - `strict-system` 模式：对 `gap`、`padding` 执行 $4\text{pt}$ 栅格吸附（小于 $6\text{pt}$ 的细微间距允许保留 $2\text{pt}$ 半栅格，其余按 `Math.round(v / 4) * 4` 归一化）。
  - `artistic-freeform` 模式：保留原始像素间距与破界绝对定位偏移，不执行强栅格覆盖。

### 2. 确定性弹性 UX 推理规则（`heuristic-elastic.ts`）
- **同行抗挤压规则（Left-Fluid / Right-Rigid）**：
  当容器推断为 `flex-row`，内部存在左侧文本/标题子树与右侧数值（金额/状态胶囊/操作按钮）子树，且空闲间距占父容器净宽 $\ge 15\%$ 时：
  - 容器 `justify` 设为 `'space-between'`；
  - 左侧文本容器设为 `widthPolicy: 'fill-available'`、`shrinkPriority: 2`，内部标题默认赋予 `clamp-2-lines` 或 `ellipsis-1-line`；
  - 右侧金额/标签/按钮设为 `widthPolicy: 'hug-content'`、`shrinkPriority: 0`（禁止在超长文本下被挤压折行）。
- **吸底固定栏与防遮挡补偿（Sticky Footer & Safe Area）**：
  当顶层直接子节点满足 `viewportHeight - (box.y + box.height) <= 36` 且 `box.width >= viewportWidth * 0.85`，内部包含按钮或价格汇总时：
  - 语义角色升级为 `'sticky-footer'`，`pinning: 'fixed-bottom'`，`safeAreaEdges: ['bottom']`；
  - 根节点滚动主容器的底部内边距至少补偿 `box.height + 16`（外加端侧 `env(safe-area-inset-bottom)`）。
- **移动端交互热区下限（44×44pt Touch Target）**：
  所有 `action-button`、`input-field` 或带可点击意图的独立小图标（如返回箭头、关闭按钮，原视觉尺寸常为 `16×16` 或 `24×24`），统一附加 `minTouchTargetPt: { width: 44, height: 44 }`。
- **可选语义增强通道（`llm-semantic-pass.ts`）**：当且仅当显式配置 `STURDYUI_LLM_API_KEY`（及可选 `STURDYUI_LLM_BASE_URL` / `STURDYUI_LLM_MODEL`）时启用；未配置时 100% 离线确定性走启发式引擎，不阻塞、不报错。

---

## 三、多源摄取与 Moodboard DNA 抽取（`@sturdyui/ingestors`）

### 1. Figma JSON / REST API 与 W3C DTCG Token 解析（`figma/`）
- 支持本地 Figma JSON 快照（`figma-json`）与实时 Figma REST API 拉取（`figma-api`，接收 `--file-key`、`--node-id`、`--token`），统一规整为 `RawVisualDocument`。
- `dtcg-parser.ts` 支持解析 W3C Design Tokens Community Group (DTCG) JSON 文件，将 `$type` / `$value`（含 OKLCH 到 sRGB 精准色域映射）转换为 `ProjectTokenMap`，支持输出 `css-var` / `less-var` / `scss-var` / `tailwind-class` / `swift-token` 语法。

### 2. Moodboard 灵感图 DNA 离线抽取（`moodboard.ts`）
面向模式三（无 Figma 源稿、仅有一张参考灵感图），完全离线基于 `sharp` 执行确定性色彩与风格统计，产出受 `MoodboardVisualSeedSchema` 校验的 `MoodboardVisualSeed`（仅抽取明暗极性、画布/表面与强调色板、圆角与动效节奏等**视觉风格 DNA**，不复制参考图布局、业务领域或分发参考原图）：
1. 将输入图缩采样至 `96×96` 原始 RGB 像素网格，按每通道高 5 位（`r >> 3`、`g >> 3`、`b >> 3`）进行 15-bit 色彩分桶计数。
2. 对按频次降序排列的色桶，合并 RGB 欧氏距离 `< 28` 的相邻色簇（最多保留 24 个清晰色块），同时计算各色簇的相对亮度（WCAG 线性化亮度）与 HSV 饱和度。
3. **明暗极性判定**：筛选中性色簇（饱和度 `< 0.22`）计算加权平均亮度，若 `weightedNeutralLum < 0.26` 判为 `'dark'`，否则为 `'light'`。
4. **色板与预设推理**：从低饱和高亮/深暗中性簇选取 `suggestedCanvasHex` 与 `suggestedCardHex`，从高饱和色簇中按色差分离挑选 `suggestedAccentHex` 与可选 `suggestedSecondaryAccentHex`，并统计高饱和像素占比（`colorfulnessScore`），据此推荐默认设计原型（`recommendedArchetype`）与动效预设（`recommendedMotionPreset`）。

### 3. 本地图标感知哈希库（`asset-registry.ts`）
- 使用 Node.js `>= 22.13.0` 内置 `node:sqlite` 的 `DatabaseSync` 创建表 `icons(id TEXT PRIMARY KEY, name TEXT, svg_path TEXT, dhash_hex TEXT, aspect_ratio REAL)`。
- **64-bit dHash 计算**：利用 `@resvg/resvg-js` 将标准 SVG 渲染为透明底图像，经 `sharp` 转为灰度并缩放至 `9×8` 像素；逐行比较相邻像素亮度 `px[row][col] > px[row][col+1]` 生成 64 位二进制指纹（存为 16 位 Hex 字符串）。
- 检索时计算目标裁剪图标与库内图标的汉明距离（Hamming Distance），距离 $\le 10$（置信度 $\ge 0.84$）视为命中标准库图标。未命中时执行四角背景采样透明抠图（`asset-transparency.ts`），若色阶简单且本机存在 `vtracer` 则矢量化为独立 `.svg`，否则保存为高清透明 `.png`（严禁让大模型凭空手写 SVG `<path>`）。

### 4. 纯截图双阶段防幻觉框选（`screenshot/`）
- **第一阶段（像素边缘提取）**：用 `sharp` 读取截图宽高与像素 Buffer，通过行列投影与色差突变检测提取确定性的水平/垂直分割线与高对比连通域候选框。
- **第二阶段（50px 坐标标尺叠加 + 边缘吸附）**：生成叠加半透明 `50px` 刻度线与坐标标签的辅助图供多模态模型识别语义区块（离线模式下直接由连通域分割器产出候选框）；将候选框四边在 `8px` 半径内吸附到第一阶段提取的真实色块物理边缘。

---

## 四、双契约合成、存量剖析与静态审计（`@sturdyui/project-profiler`）

### 1. `DESIGN.md` 与 `MOTION.md` 双契约合成（`design-motion-contracts.ts`）
双契约由 `@sturdyui/protocol` 中的 `DesignSystemContractSchema`（v1.0）与 `MotionContractSchema`（v2.0）严格约束：
- **`DESIGN.md`（视觉宪法 · How it looks）**：
  - 支持两种权威级别：`design-file-overrides-contract`（模式一：有 Figma 稿时以稿为准）与 `contract-is-source-of-truth`（模式二/三：无设计稿时以契约为唯一真源）。
  - 内置 4 套原创干净的设计原型：`wechat-utility`、`apple-tactile`、`linear-craft`、`editorial-warm`。模式二根据产品描述自动推断或显式指定原型；模式三将 `MoodboardVisualSeed` 抽取的极性与主副色板覆盖注入原型骨架。
  - 输出结构化色板 Token、字体层级、4pt/8pt 间距与圆角标尺、6 类标准控件规范（`primary` / `secondary` / `destructive` / `ghost` / `input` / `card`）、存量可复用组件清单、布局铁律与反 AI 套路禁用项（`Do NOT`）。
- **`MOTION.md`（物理动效契约 · How it feels，SPEC v2.0）**：
  - 内置 4 套物理预设：`standard`、`wechat`、`linear`、`apple`。
  - 锁定六档时序阶梯 `tempoMs`（`press <= 200ms`、`micro <= 250ms`、`enter <= 380ms`、`panel <= 450ms`、`exit <= 300ms`、`max <= 450ms`）、四类缓动曲线（`enter` / `move` / `exit` / `press`）、微缩弹性比例（`scale.press` / `popoverEnter` / `modalEnter`）、三端原生映射（`ios` / `android` / `miniprogram`）、减弱动态效果退化策略（`core: 'reduce-to-fade' | 'instant'`、`decorative: 'off'`、`material: 'freeze'`）以及 `Do NOT Animate` 克制清单。

### 2. 存量项目逆向剖析与源码坐标注入
1. **存量组件逆向扫描（`ast-harvester.ts`）**：使用 `ts-morph` 解析组件文件的导出 Props 接口（属性名、类型、必填性、JSDoc）与业务页面中的高频 JSX 调用，摘录最多 2 段 `< 240` 字符的真实调用代码作为 Few-Shot 样本。
2. **存量样式变量模糊吸附（`token-snapper.ts`）**：扫描 `.css`（`--var`）、`.less`（`@var`）、`.scss`（`$var`）与 `tailwind.config.*`。颜色在 CIELAB 空间寻找最小 $\Delta E_{00}$ 的存量变量，若 $\Delta E_{00} \le 3.5$ 则自动吸附；间距/字号差值 $\le 1\text{px}$ 时吸附为存量尺寸变量。
3. **开发态源码坐标注入（`source-loc-plugin.ts`）**：Babel 插件遍历 `JSXOpeningElement`（忽略 `Fragment`），在未显式指定时注入 `data-sturdy-loc="rel/path.tsx:line:col"`，并保留 `data-sturdy-id` 与封装组件标记 `data-sturdy-opaque="true"`。

### 3. 静态动效与 Taro 兼容性审计
- **静态动效审计（`motion-craft-auditor.ts`）**：解析 `.css/.less/.scss/.wxss/.acss` 与 `.tsx/.jsx/.vue/.html`，执行 **13 项物理与交互规则**：
  `no-transition-all`、`no-layout-transition`（禁止对 `width/height/top/left/margin/padding` 做过渡）、`no-scale-zero`、`no-ease-in-enter`、`no-linear-ui-motion`、`no-unscoped-hover`（移动端 `:hover` 须包裹于 `@media (hover: hover)`）、`no-outline-none`、`require-reduced-motion`、`max-ui-duration`（默认 `<= 450ms` 或读取 `MOTION.md` 上限）、`truncate-needs-min-w-0`、`no-touchmove-setdata`、`no-will-change-abuse`、`no-hard-cut-overlay`（拦截裸 `v-if` / 条件渲染遮罩无过渡硬切）。按 `craftScore = max(0, 100 - 20 * blockers - 5 * warnings)` 计分。
- **Taro 静态兼容审计（`taro-static-auditor.ts`）**：针对小程序双线程与 `virtualHost` 特性，扫描不兼容 CSS 选择器、视口单位陷阱、事件与组件规范，避免 H5 正常但小程序编译或渲染错位。

---

## 五、4 层自动化生产质量门禁（`@sturdyui/verifiers-fast`）

`runFastLoopVerification()` 在 Playwright Chromium 中按固定分层顺序执行验证；当开启 `freezeMotionForStaticGates: true` 时，L2/L3 静态几何与像素采帧会自动冻结动画，彻底消除帧间抖动。

### Gate L1 · 意图对齐 + WCAG 2.1 + 运行时卫生
1. **意图对齐（`intent-alignment-auditor.ts`）**：
   - 节点完备度核查（对 `data-sturdy-opaque="true"` 封装复用的存量组件跳过内部子树，避免误报缺失）；
   - CIELAB $\Delta E_{00}$ 色差（默认 warning `> 3.5`，blocker `> 12`）、字号漂移（warning `> 1.5px`，blocker `> 6px` 或 `>= 30%` 缩放）与圆角漂移；
   - WCAG 2.1 对比度核查（支持 `strictWcagAA` 严格阻断与 `respectDesignIntentContrast` 设计稿次要灰字宽容档位）；
   - 可选静态文案核查（`copyCheckMode: 'off' | 'static-labels' | 'strict-all'`）。
2. **运行时卫生（`runtime-hygiene-auditor.ts`）**：
   - 捕获 `console.error`、未捕获 `pageerror`、HTTP `>= 400` 或网络失败请求（默认豁免 `/favicon.ico` 404）；
   - 通过 `PerformanceObserver('layout-shift')` 监测累积布局偏移（默认要求 `CLS <= 0.05`）；
   - 破图检测（`!img.complete || img.naturalWidth === 0`）；
   - **`IMAGE_CONTAINER_CLIP` 检测**：针对 `object-fit: contain`、Taro `aspectFit` 及可见小图标，在排除有意裁切（`object-fit: cover` / 方向裁切模式）后，检测其是否被 `overflow: hidden | clip` 父容器裁切超出 `1.5px`，精准拦截图标偏移截断类跨端 Bug。

### Gate L1.5 · 运行时 `MOTION.md` 物理门禁与实时点击探针（`motion-runtime-auditor.ts`）
1. **计算样式物理巡检**：遍历可见 DOM 实测 `getComputedStyle`，拦截 `transition-property: all`、布局属性过渡、超过契约上限的 `transition-duration`，以及移动端（`viewportWidth <= 480pt`）文本输入框 `font-size < 16px` 引发的 iOS Safari 自动缩放陷阱。
2. **`prefers-reduced-motion: reduce` 实测退化**：若页面存在任意动效元素，自动调用 `page.emulateMedia({ reducedMotion: 'reduce' })`，断言所有活跃 `transition-duration` 与未暂停 `animation-duration` 均收敛至 `<= 50ms`（推荐 `0.01ms`），未退化则报 `runtime-unreduced-motion` blocker。
3. **隔离实时点击交互探针（`runMotionInteractionProbes`）**：按配置的 `MotionInteractionProbe[]`（`triggerSelector`、`targetSelector`、`backgroundAnchorSelector`、`dismissSelector`）在真实浏览器中点击触发抽屉/下拉/弹窗：
   - 断言目标浮层真实可见且具备非 `0ms` 合成层过渡（捕获逃过静态审计的硬切）；
   - 断言触发瞬间背景锚点垂直偏移 `<= 2px`（防止滚动锁或布局重排导致背景跳动）；
   - 若配置 `dismissSelector`，同步校验收起过渡干脆利落（退场时长不长于入场时长）。

### Gate L2 · 5 态混沌几何不变量 + 防震荡棘轮状态机
在 `BASELINE`、`EMPTY_STATE`、`SHORT_2CHAR`、`LONG_3X_STRESS`、`NARROW_320PT` 五种混沌场景下注入 `geometry-auditor.ts` 执行 7 项数学判定：

1. **视口横向防溢出（`HORIZONTAL_VIEWPORT_BLEED`, blocker）**：
   断言 `document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`。
2. **未处理文本裁切（`UNHANDLED_TEXT_CLIP`, blocker）**：
   对非滚动容器（`overflowX` 非 `auto|scroll`）且未配置省略截断（`textOverflow !== 'ellipsis'` 且 `-webkit-line-clamp === 'none'`）的文本节点，若 `el.scrollWidth > el.clientWidth + 2`，判定违规。
3. **同级包围盒零碰撞（`AABB_SIBLING_COLLISION`, blocker）**：
   对同一父容器下非 `position: absolute|fixed` 的可见兄弟节点对 $(A, B)$，计算交集面积：
   $$S_{A \cap B} = \max(0, \min(A_R, B_R) - \max(A_L, B_L)) \times \max(0, \min(A_B, B_B) - \max(A_T, B_T))$$
   若 $S_{A \cap B} > 1\text{px}^2$，判定碰撞违规。
4. **轴线共线性标准差（`COLLINEARITY_DRIFT`, warning）**：
   对同一列表或纵向堆叠的同级卡片序列 $\{N_1, \dots, N_k\}$（$k \ge 2$），采集左边缘 $L_i$，计算标准差 $\sigma_L = \sqrt{\frac{1}{k}\sum (L_i - \bar{L})^2}$。若 $\sigma_L > 1.5\text{px}$，报共线偏移并定位偏离均值最大的节点 `data-sturdy-loc`。
5. **留白梯度守恒（`RHYTHM_HIERARCHY_INVERTED`, warning）**：
   断言卡片内部相邻子项间距不大于卡片之间的外部间距（$g_{\text{inner}} \le g_{\text{outer}} + 1$），且长文本撑高后实测上下内边距不低于基准值的 $85\%$。
6. **吸底栏防遮挡（`FIXED_FOOTER_OCCLUSION`, blocker）**：
   存在 `position === 'fixed'` 且贴底的底栏时，执行 `window.scrollTo(0, document.documentElement.scrollHeight)`，取底栏外部主文档流最末一个可见交互控件或文本块 $M$，若 $M_{\text{bottom}} > \text{Footer}_{\text{top}} + 1$，报遮挡违规。
7. **交互热区下限（`TOUCH_TARGET_UNDERSIZED`, warning）**：
   所有 `button, a, input, [role="button"]` 可见控件若 `rect.width < 44 && rect.height < 44`（豁免紧凑行内文本链接，主操作与图标按钮严格检查），报热区不足。

- **存量改前几何基线快照（`baseline-differ.ts`）**：修改老页面前将全页包围盒快照存入内置 `node:sqlite`；改动后对未触达的老节点比对基线，拦截样式泄漏。
- **防震荡棘轮状态机（`ratchet-orchestrator.ts`）**：仅当 5 态全部满足 `G >= 95` 且 `blockers === 0` 时方允许调用 VLM 视觉微调；微调后强制重跑几何断言，一旦 `G_new < G_prev` 或新增 `blocker`，立即回滚该补丁并锁定上一版最优产物出环。

### Gate L3 · 感知像素对比（`pixel-perceptual-auditor.ts`）
- 支持 `design-reference-masked`（设计稿对照模式）与 `baseline-regression`（基线回归模式），以及 `referenceCropPt` / `actualCropPt` 原生端顶底 Chrome 裁剪偏移。
- 综合计算 5 项指标：抗锯齿梯度容错像素差异率、`8×8` 分块 Wang-Bovik SSIM、文本遮罩结构 SSIM（排除跨平台字体抗锯齿干扰）、`8×8×8` RGB 色彩直方图余弦相似度，以及**平移容错局部媒体区 SSIM 与均值 RGB 色差校验**（防止小尺寸图标/插画的色块污染被整页面积稀释）。
- 按需输出高可见度红/品红 Diff 热力图 PNG（支持 `emitDiffHeatmap: false` 跳过磁盘写入以加速无头 CI）。

---

## 六、宿主探针与顶层 CLI / MCP 编排（`@sturdyui/probes-host` & `sturdyui`）

### 1. 三端宿主渲染探针与零 CDN 验收看板（`@sturdyui/probes-host`）
1. **`probe-h5-webkit.ts`（Stable）**：使用 Playwright `webkit` 引擎加载 `devices['iPhone 15 Pro']`，实测 WebKit 字体基线、胶囊垂直居中偏差与安全区表现。
2. **`probe-weapp.ts`（Experimental）**：封装 `miniprogram-automator`，并暴露 `CustomWeappHeadlessDriver` 接口（支持注入自定义无头小程序运行时），需本机微信开发者工具或外部无头驱动配合采集 WXML/Skyline 实测包围盒与截图。
3. **`probe-ios-sim.ts`（Experimental · macOS-only）**：通过 `child_process.execFile` 调用 `xcrun simctl` 与 `idb ui describe-all --json`；在非 macOS 或未检测到 Booted Simulator / `idb` 时，返回结构化 `EnvironmentPrecheckResult` 诊断与 SVG 回退截图而不崩溃。
4. **`signoff-board.ts` & `multi-page-signoff.ts`（Stable）**：将设计原图、各端 `BASELINE` 与 `LONG_3X_STRESS` 截图、L1–L3 指标及违规高亮框合成为零外部 CDN 依赖的单文件 HTML（如 `sturdyui-signoff-report.html` 或多场景 `signoff-board.html`）。

### 2. 一键门禁与环境体检 CLI（`sturdyui` / `packages/mcp-server`）
- **`sturdyui check <targetUrlOrDir>`**：
  - 支持传入任意 HTTP URL 或本地静态构建目录（如 `./dist`）；若为目录，自动在 `127.0.0.1` 启动带 SPA `index.html` 回退的临时静态 HTTP 服务，结束后自动释放。
  - 支持 `--src`（触发静态 `auditMotionCraft`）、`--design`、`--motion`、`--scenes <scenes.json>`（多路由场景及各场景独立 `probes`）、`--probes <probes.json>`、`--device <mobile|web|both>`（一键覆盖桌面 Web `1440×900` 与移动端 `375×812`）、`--width` / `--height`（默认 `375×812`）、`--min-score`（默认 `95`）、`--strict-warnings`、`--html`（生成多场景零 CDN 看板）、`--shots-dir` 与 `--out`（输出机器可读 JSON 汇总）。
  - 在多场景矩阵中复用单个无头 Chromium 实例（每个场景仍创建独立 `BrowserContext` 严格隔离），所有场景全部通过返回 `exitCode = 0`，任一失败返回 `exitCode = 1`。
- **`sturdyui doctor [--json]`**：
  - 自动检测 Node.js 版本（`>= 20.0.0`；`>= 22.13.0` 可选启用内置免参数 `node:sqlite`）、Playwright Chromium 与 WebKit 二进制可用性，以及可选外部工具 `vtracer` / `xcrun` 状态，并输出可直接复制的修复命令（如 `npx playwright install chromium webkit`）。
- **10 项标准 stdio MCP 工具（`sturdyui mcp`）**：
  - `sturdyui_check`
  - `sturdyui_export_design_contracts`
  - `sturdyui_compile_design_to_ir`（支持 `figma-json` / `figma-api` / `lanhu` / `screenshot`）
  - `sturdyui_harvest_project_profile`
  - `sturdyui_generate_target_code`
  - `sturdyui_verify_fast_loop`（支持传入 `motionInteractionProbes`）
  - `sturdyui_audit_motion_craft`
  - `sturdyui_audit_taro_static`
  - `sturdyui_generate_signoff_board`
  - `sturdyui_format_handoff_brief`
