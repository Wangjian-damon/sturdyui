# 00-CONTEXT-AND-VISION — 设计背景、架构推演与关键权衡

本文档完整记录了构建 **Sturdy UI** 的核心设计思考，供后续参与的开发者与 Coding Agent 理解每一层抽象背后的工程上下文。

---

## 1. 为什么传统的“Figma MCP + 截图对比”不够用？

1. **矢量图层树不是工程语义树**：Figma 里的 `Frame / Group` 经常包含随意嵌套与绝对定位，AI 直接翻译图层会耗费大量上下文盲猜 Flex/Grid 弹性约束，写出一堆脆弱的散装样式。
2. **截图对比（VLM 看图找茬 / Pixel Diff）只验了单一静态帧**：
   - 受字体渲染抗锯齿、DPR、跨端差异（Web DOM vs 小程序双线程 `rpx` / `virtualHost` vs iOS 原生控件）干扰严重；
   - 真实业务是动态的——一旦用户输入超长文本、接口返回空列表或窄屏展示，静态像素重合度立刻失效，原本生成的静态模板在接入真实数据与交互后往往需要推倒重写。
3. **没有设计稿的场景缺少视觉与动效锚点**：个人开发者、快速 MVP 或仅靠灵感参考图起盘时，如果没有可锁定的 `DESIGN.md`（视觉宪法）与 `MOTION.md`（物理动效契约），AI 跨页面生成极易出现色板漂移、圆角不统一与 `v-if` 弹窗硬切等“AI 味”问题。

---

## 2. 从“单项目脚本”升维到“与项目无关的通用底座”

无论是全新项目还是多年存量老项目，也无论是 Figma 稿、一句话想法还是参考灵感图，UI 工程落地的本质都可以收敛为同一套 **“重通用内核 + 薄项目/端侧驱动”** 流水线：

| 维度 | 通用内核能力（跨项目 100% 复用） | 薄驱动适配层（按业务仓/目标端插拔） |
| :--- | :--- | :--- |
| **设计输入与契约** | 抹平 Figma JSON/API、W3C DTCG、蓝湖、纯截图与 Moodboard 灵感图差异；解离独立图标资产，聚类色板与栅格节奏，沉淀受控 `DESIGN.md` + `MOTION.md` | 按场景选择 `design-file-overrides-contract`（设计稿优先）或 `contract-is-source-of-truth`（契约优先） |
| **弹性 UX 推理** | 从单帧画面推断左右抗挤压优先级、文本截断/折行、吸底安全区与 `44pt` 触控热区 | `strict-system`（标准业务栅格）与 `artistic-freeform`（视觉活动自由态）档位切换 |
| **工程代码合成** | 基于统一的 `DesignIntentDocument` 与双契约驱动生成 | **新项目**：映射标准 Design Tokens + Headless 四态控制器；**存量项目**：AST 逆向组件清单 + 存量变量模糊吸附 + 独立切片孤岛 |
| **自动化验证** | Playwright 无头沙盒 4 层门禁（L1 意图与卫生 + L1.5 动效物理与点击探针 + L2 5 态混沌几何与棘轮自愈 + L3 感知像素对比） | 末端按需调用 H5 WebKit / 微信小程序 / iOS 模拟器 `TargetRenderProbe` 做宿主物理渲染终验 |

---

## 3. 存量老项目（Brownfield）无痛接入的四大原则

1. **旁路优先、零侵入起步**：通过构建期 Babel/Vite 插件自动注入 `data-sturdy-loc="filepath:line:col"`，不改一行老业务代码即可打通源码定位与几何巡检。
2. **逆向考古代替人工补文档**：不要求老组件补齐规范注释或 Code Connect，直接用 `ts-morph` 扫描 `src/components` 的类型定义与 `src/pages` 中的真实高频调用代码片段，自动生成带 Few-Shot 样本的 `component-manifest.json`。
3. **模糊吸附与增量门禁**：老设计稿的杂色（如 `#323233` vs `#333333`）通过 CIELAB $\Delta E_{00}$ 自动吸附到老仓库现有的 LESS/CSS/Tailwind 变量上；样式规范门禁只卡增量或新建切片，并通过 `data-sturdy-opaque="true"` 保护封装复用的老组件不被误报内部缺失。
4. **改前几何基线快照（Geometry Baseline Diff）**：修改存量老页面前先将全页节点包围盒存入 Node.js `>= 22.13.0` 原生内置的 `node:sqlite`；修改后对新模块跑严格混沌校验，对未修改的周边老节点比对基线，防止样式污染引发连带崩坏。

---

## 4. 四个核心架构权衡决策（Architectural Trade-offs）

1. **栅格强吸附 vs. 视觉表现自由度**：
   `@sturdyui/intent-compiler` 内置 `quantizeMode: 'strict-system' | 'artistic-freeform'`。表单、交易、列表页默认走 `strict-system`（4pt/8pt 强吸附）；营销海报、异形破界卡片可切换至 `artistic-freeform` 保留设计师刻意的错位叠层。
2. **纯截图图标的确定性红线**：
   大模型凭视觉想象手写 SVG `<path>` 极易畸变。截图管线强制走“区域裁剪 → 64-bit `dHash` 匹配标准 SVG 库 → 未命中则四角背景采样透明抠图 / `vtracer` 矢量化”的确定性路径。
3. **几何硬门禁 vs. 多模态视觉裁判（VLM Judge）的防死循环棘轮**：
   几何不变量（零碰撞、无横向撑破、共线对齐、吸底无遮挡）具有一票否决权。得分 `< 95` 或存在 `blocker` 时禁止调用 VLM；VLM 仅在结构健康后对色彩气质、圆角阴影做微调，且一旦微调导致几何分回退立即自动回滚。
4. **存量项目的宿主外壳（`HostWrapper`）**：
   `ProjectProfile` 显式支持声明 `hostWrapper`（全局样式入口、顶栏预留高度、根容器类名），避免新生成的局部模块放入老项目时因全局 CSS Reset 或自定义导航栏高度差异出现预期外错位。
