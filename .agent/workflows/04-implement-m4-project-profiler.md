---
description: 实现 Milestone 4 (@sturdyui/project-profiler) 存量项目 AST 逆向萃取、变量模糊吸附与多端代码合成
---

请严格遵循 `AGENTS.md` 与 `docs/ARCHITECTURE.md` 第四节，完整实现 `packages/project-profiler`：

1. **实现 `src/ast-harvester.ts`**：
   - 使用 `ts-morph` 扫描目标工程组件目录与页面目录，提取组件 Props 类型定义、统计页面真实使用频次并摘录最多 2 段精简真实 JSX 调用示例，输出 `ComponentManifest`。
2. **实现 `src/token-snapper.ts`**：
   - 解析 `.css`、`.less`、`.scss` 变量文件及 Tailwind 配置，利用 `culori` 在 Lab 空间按 `CIEDE2000 <= 3.5` 将裸色值吸附到存量变量，按 `<= 1px` 误差吸附间距与字号变量。
3. **实现 `src/source-loc-plugin.ts`**：
   - 实现通用 Babel AST 插件，在开发测试构建时自动向 JSX 标签注入 `data-sturdy-loc="rel/path.tsx:line:col"` 与可选 `data-sturdy-id`。
4. **实现 `src/codegen/index.ts` 与 `DESIGN.md` / `MOTION.md` 契约合成及静态审计**：
   - 将 `DesignIntentDocument` + `ProjectProfile` 编译为目标端代码，内置方言生成器：`h5-react`（React + Tailwind/CSS Vars）、`weapp-taro`（Taro View/Text + rpx/Token + 组件清单优先映射）、`ios-swiftui`（SwiftUI VStack/HStack/Spacer/layoutPriority/safeAreaInset）。
   - 支持导出 `DESIGN.md` + `MOTION.md` 契约并执行静态 Taro / Motion Craft 审计。
5. **编写测试 `packages/project-profiler/test/project-profiler.test.ts`**：
   - 直接针对 `fixtures/legacy-mini-project` 运行 AST 扫描、LESS 变量模糊吸附、Babel 源码坐标注入与多端代码合成断言。
6. **验收门禁**：
   - 运行 `pnpm --filter @sturdyui/project-profiler typecheck && pnpm --filter @sturdyui/project-profiler build && pnpm --filter @sturdyui/project-profiler test` 全部通过。
