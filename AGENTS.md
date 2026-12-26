# AGENTS.md — Sturdy UI 工程执行宪法

## 1. 系统定位
你正在构建 **Sturdy UI (`sturdyui`)** —— 一个与具体业务项目解耦的通用设计/动效契约编译器与双环（无头快环 + 宿主端侧慢环）混沌几何 UI 验证引擎（*AI-generated UI that survives real content*）。

## 2. 架构与依赖铁律（不可违背）
1. **单向依赖有向无环图（DAG）**：
   - `@sturdyui/protocol` 是全仓唯一数据契约源，**严禁依赖任何同仓子包**。
   - `@sturdyui/intent-compiler`、`@sturdyui/ingestors`、`@sturdyui/project-profiler`、`@sturdyui/verifiers-fast`、`@sturdyui/probes-host` **仅允许依赖 `@sturdyui/protocol`**（多源摄取产物统一输出 `@sturdyui/protocol` 中的 `RawVisualDocument`，再交由 `@sturdyui/intent-compiler` 编译为 `DesignIntentDocument`）。
   - 仅顶层编排包 `sturdyui`（`packages/mcp-server`）允许同时依赖并串联上述全部子包。严禁子包间出现交叉或循环依赖。
2. **契约先行与运行时校验**：
   - 所有跨模块输入输出必须在 `@sturdyui/protocol` 中拥有对应的 Zod Schema，并在模块入口/出口执行 `.parse()` 校验。
   - 修改或扩展 Schema 时，确保 `z.input<T>` 与 `z.output<T>` 类型对称（避免在递归 Schema 内直接写 `.default()` 破坏严格类型推导，默认值统一通过辅助工厂函数生成）。
3. **Node 22.13+ 原生 SQLite 铁律**：
   - 本地持久化（图标 dHash 索引库、存量页面改前几何基线快照、棘轮收敛日志）统一使用 Node.js 22.13+ 内置免参数 `node:sqlite` (`DatabaseSync`)。
   - **严禁引入** `better-sqlite3`、`sqlite3` 等需要 `node-gyp` C++ 编译的第三方数据库依赖。
4. **纯截图图标确定性红线**：
   - 在实现 `@sturdyui/ingestors` 的纯截图解析管线时，**严禁让大模型凭空手写 SVG `<path>` 路径字符串**。
   - 必须执行确定性资产解离：`sharp` 裁剪图标区域 -> 计算 64-bit 差值感知哈希 (`dHash`) 在 `asset-registry` 中按汉明距离检索匹配标准 SVG -> 未命中时执行四角背景采样 Alpha 抠图，若色阶简单且本机存在 `vtracer` 则矢量化为独立 `.svg`，否则保存为高清透明 `.png`。
5. **防震荡棘轮状态机（Ratchet Convergence）**：
   - 在 `@sturdyui/verifiers-fast` 中，计算几何不变量硬门禁优先级永远高于多模态视觉裁判（VLM Judge）。
   - 只要 5 种混沌场景下存在任何 `blocker` 违规或几何得分 `G < 95`，禁止调用 VLM 做主观样式微调。
   - VLM 给出的任何视觉微调补丁应用后必须重跑几何断言；一旦导致几何得分回退（`G_new < G_prev`）或新增 `blocker`，必须自动回滚该补丁并锁定上一版最优产物出环。

## 3. 编码与验收门禁
- 全仓启用 TypeScript `strict: true`，禁止使用无明确注释说明的 `any`。
- 源码坐标追踪属性统一使用 `data-sturdy-loc` 与 `data-sturdy-id`；本地缓存目录使用 `.sturdyui/` 与 `.sturdyui-out/`；单文件看板默认产物名为 `sturdyui-signoff-report.html`。
- 所有功能实现必须具备离线确定性测试路径（当未配置外部 LLM / Figma API Key 时，启发式引擎与本地夹具测试必须能 100% 独立离线跑通，不得因缺少环境变量而挂起或跳过核心几何/AST 算法验证）。
- 每次提交或里程碑收口前，必须运行对应包的 `typecheck`、`build` 与 `test`，确保全仓 `pnpm build && pnpm typecheck && pnpm test` 绿灯，并按需同步更新 `ROADMAP.md`。
