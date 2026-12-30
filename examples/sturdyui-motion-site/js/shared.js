// ==========================================================================
// Sturdy UI One-Take Motion Showcase — Math, Exponential Damping & Data
// ==========================================================================

export const clamp = (v, min = 0, max = 1) => (v < min ? min : v > max ? max : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a), 0, 1));
export const smoothstep = (e0, e1, x) => {
  const t = invLerp(e0, e1, x);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * Frame-rate-independent exponential damping (identical feel on 60Hz, 120Hz, 144Hz).
 */
export const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
export const prefersReducedMotion = () => reducedMotionQuery.matches;

export const ACCENTS = [
  { id: 'emerald', shape: 'cookie12', color: '#0f9d6e', zh: '翠绿', en: 'Emerald' },
  { id: 'cobalt', shape: 'clover4', color: '#1d63ed', zh: '钴蓝', en: 'Cobalt' },
  { id: 'indigo', shape: 'starburst8', color: '#6d4aff', zh: '靛紫', en: 'Indigo' },
  { id: 'amber', shape: 'sunny10', color: '#d97706', zh: '琥珀', en: 'Amber' },
  { id: 'rose', shape: 'softBurst12', color: '#e13b5c', zh: '绯红', en: 'Rose' },
  { id: 'cyan', shape: 'flower6', color: '#0891b2', zh: '湖青', en: 'Cyan' },
  { id: 'coral', shape: 'puffy8', color: '#e2583e', zh: '珊瑚', en: 'Coral' },
  { id: 'slate', shape: 'squircle6', color: '#475569', zh: '石墨', en: 'Slate' },
];

export const CHAPTERS = [
  { id: 'top', zh: '总览', en: 'Overview' },
  { id: 'core', zh: '内核', en: 'Ratchet' },
  { id: 'inputs', zh: '标准', en: 'Inputs' },
  { id: 'craft', zh: '形态', en: 'Craft' },
  { id: 'features', zh: '能力', en: 'Features' },
  { id: 'theme', zh: '主题', en: 'Theme' },
  { id: 'personas', zh: '适配', en: 'Roles' },
  { id: 'install', zh: '接入', en: 'Install' },
];

export const PERSONA_GUIDES = [
  {
    id: 'vibe',
    tabZh: 'AI Vibe Coding 者',
    tabEn: 'AI Vibe Coders',
    tagZh: '只有意向图 / 灵感网页 / 一句话',
    tagEn: 'Moodboard, reference URL, or 1 sentence',
    scoreZh: '85%–95% 成品感',
    scoreEn: '85%–95% Ship-Ready',
    reachZh:
      '扔一张灵感截图、一个喜欢的网站链接或一句话，自动锁定配色、排版、超椭圆圆弧与动效契约，再用 --device both 跑完 5 态混沌压测并按源码行号修到 G=100，彻底告别“一换真实文案就炸版”和廉价 AI 模板味。',
    reachEn:
      'Drop a screenshot, live URL, or plain sentence to lock palette, typography, superellipse, and motion contracts; --device both runs 5-state chaos checks and self-heals via data-sturdy-loc to G=100—no broken layouts or generic AI slop.',
    limitZh:
      '单张概念图之外的多页面信息架构与业务规则仍由 AI 推断（会在《推断清单》中标出“需确认”），需要作者做产品拍板；定制手绘插画或专有 3D 模型无法凭一张糊图无损生成。',
    limitEn:
      'Multi-page IA and business rules absent from a single concept image remain AI-inferred (flagged in the Inference Ledger for your sign-off); bespoke brand illustrations or 3D models cannot be conjured from a blurry crop.',
    cmd: 'npx sturdyui export-contracts --name MyApp --moodboard ./ref.png --out-dir .',
  },
  {
    id: 'frontend',
    tabZh: '传统前端工程师',
    tabEn: 'Frontend Engineers',
    tagZh: '有设计稿 & 真实项目 · 新增 / 存量维护',
    tagEn: 'Figma/Lanhu & brownfield repos',
    scoreZh: '85%–90% 还原 + 存量护栏',
    scoreEn: '85%–90% Fidelity + Guardrails',
    reachZh:
      '先扫描老项目已有组件清单与 CSS/LESS/Tailwind Token 再落代码，避免 AI 重复造轮子；纯截图图标走 64-bit dHash 检索与抠图防手写畸形 SVG；配 L3 8×8 SSIM 热图、Taro 静态兼容审计与网页动效 parity 逐帧验收。',
    reachEn:
      'Harvests existing component manifests and CSS/LESS/Tailwind tokens first so AI reuses repo primitives; routes screenshot icons through 64-bit dHash + alpha matting; verifies with L3 SSIM heatmaps, Taro static audits, and live motion parity.',
    limitZh:
      '专治视觉还原、动效合规与几何稳健，不管复杂状态机、鉴权联调、埋点或地图/K 线重画布；Web/H5 Chromium 闭环最成熟，微信开发者工具真机与 iOS Simulator 深度探针正在路线图推进中。',
    limitEn:
      'Focused on visual fidelity, motion craft, and layout resilience—not complex business state machines, auth/API wiring, or custom map/chart canvases. Web/H5 Chromium is production-ready; native WeChat DevTools & iOS probes are on the roadmap.',
    cmd: 'npx sturdyui check ./dist --src ./src --device both --html signoff.html',
  },
  {
    id: 'backend',
    tabZh: '后端工程师',
    tabEn: 'Backend Developers',
    tagZh: '懂一点前端基础 · 单人独立交付',
    tagEn: 'Basic frontend literacy · solo shipping',
    scoreZh: '80%–90% 专业前端水准',
    scoreEn: '80%–90% Pro Frontend Bar',
    reachZh:
      '把前端审美与排版隐性经验翻译成后端最熟悉的工程闭环：强契约 Schema（DESIGN.md / MOTION.md）→ 自动化单测门禁（sturdyui check）→ 按行号红绿灯修到全绿，单人即可稳出中后台、工具站、H5 与官网。',
    reachEn:
      'Translates frontend craft into a backend-native workflow: strict contracts (DESIGN.md / MOTION.md) -> automated CI-style gates (sturdyui check) -> fix exact line numbers to green, letting solo engineers ship polished dashboards, H5, and sites.',
    limitZh:
      '只负责界面视觉与动效代码规范；如遇复杂打包冲突（Vite/Webpack）、SSR 水合报错或三方原生 SDK 桥接，仍需具备基础工程排障能力或让 AI 辅助处理脚手架问题。',
    limitEn:
      'Audits UI output and motion hygiene rather than build infrastructure; complex bundler conflicts, SSR hydration bugs, or native SDK bridges still require standard engineering troubleshooting.',
    cmd: 'npx sturdyui setup && npx sturdyui check ./dist --device both',
  },
  {
    id: 'product',
    tabZh: '产品经理 / UI 设计师',
    tabEn: 'PMs & UI Designers',
    tagZh: '高保真原型 & 离线看板直接签收',
    tagEn: 'Interactive prototypes & visual sign-off',
    scoreZh: '原型 & 签收可用 · 零代码在建',
    scoreEn: 'Prototypes & Sign-Off Ready',
    reachZh:
      '在 Cursor / Antigravity / Claude Code 跑一次 30 秒 setup 后，用内置 4 套大白话模板即可做出能真实点击、带滚动动效的高保真原型；验收时双击离线 HTML 看板对照像素热图、逐帧图与中文《推断清单》即可拍板。',
    reachEn:
      'After a 30-second setup in Cursor, Antigravity, or Claude Code, 4 built-in plain-language prompts build clickable, animated prototypes; reviewers simply open the offline HTML board to inspect heatmaps, filmstrips, and the Inference Ledger.',
    limitZh:
      '目前仍需本机安装 Node 20+ 并在 AI 编辑器/命令行环境里触发，微调单个像素尚不能像 Figma 那样鼠标直接拖拽；零命令行可视化面板（v0.4 Sturdy UI Studio MCP App）正在规划落地。',
    limitEn:
      'Still requires Node 20+ inside an AI editor/CLI today, and fine pixel tweaks happen via prompt/code rather than Figma drag handles; a zero-CLI interactive side-pane (v0.4 Sturdy UI Studio MCP App) is next on the roadmap.',
    cmd: 'npx sturdyui setup',
  },
];

export const FLOW_ROUTES = [
  {
    srcIndex: 0,
    dstIndex: 0,
    coreTag: 'IR + TOKEN',
    rule: 'INGEST · Figma JSON / API → DESIGN.md (CIEDE2000 ΔE ≤ 2.1)',
  },
  {
    srcIndex: 1,
    dstIndex: 1,
    coreTag: 'CHOREO DNA',
    rule: 'URL_REVERSE · Scroll Scrubber + Asset Fingerprint → MOTION.md',
  },
  {
    srcIndex: 2,
    dstIndex: 2,
    coreTag: 'DHASH + L2',
    rule: 'CHAOS_GATE · 5-State Chaos + 320PT → G: 99.4 · 0 Blocker',
  },
  {
    srcIndex: 3,
    dstIndex: 3,
    coreTag: 'RATCHET',
    rule: 'ANTI_OSCILLATION · G_new < G_prev → AUTO_ROLLBACK & LOCK',
  },
  {
    srcIndex: 4,
    dstIndex: 4,
    coreTag: 'L3 SSIM',
    rule: 'SIGNOFF · 8×8 Wang-Bovik SSIM → sturdyui-signoff-report.html',
  },
];

export const PERF_DATA = {
  score: {
    axesZh: ['零重叠', 'WCAG AA', '抗3x长文', '320px窄屏', '120fps动效', '结构保真'],
    axesEn: ['No Overlap', 'WCAG AA', '3x Copy', '320px Fit', '120fps Motion', 'Fidelity'],
    dialects: {
      all: {
        value: '99.4',
        noteZh: '5 态混沌几何压测平均得分，较裸连 LLM 提升 +38.2 分',
        noteEn: 'Avg 5-state chaos geometry score (+38.2 pts vs raw LLM)',
        sturdy: [0.98, 0.96, 0.95, 0.97, 0.96, 0.96],
        baseline: [0.58, 0.62, 0.44, 0.48, 0.50, 0.64],
      },
      react: {
        value: '99.6',
        noteZh: 'React 19 + TypeScript 双端压测零 Blocker 通过率',
        noteEn: 'React 19 + TypeScript desktop & mobile zero-blocker score',
        sturdy: [0.99, 0.97, 0.96, 0.96, 0.97, 0.97],
        baseline: [0.60, 0.64, 0.46, 0.50, 0.54, 0.66],
      },
      vue: {
        value: '99.2',
        noteZh: 'Vue 3 响应式卡片与抽屉动效门禁全绿通过',
        noteEn: 'Vue 3 reactive cards & drawer motion gate pass score',
        sturdy: [0.97, 0.96, 0.94, 0.98, 0.95, 0.95],
        baseline: [0.56, 0.60, 0.42, 0.49, 0.48, 0.62],
      },
      taro: {
        value: '98.8',
        noteZh: 'Taro 微信小程序静态审计 + H5 WebKit 探针校验',
        noteEn: 'Taro Mini Program static audit + H5 WebKit probe',
        sturdy: [0.96, 0.94, 0.95, 0.99, 0.94, 0.94],
        baseline: [0.52, 0.58, 0.40, 0.45, 0.46, 0.58],
      },
      web: {
        value: '99.7',
        noteZh: '1440×900 桌面仪表盘 + Bento 网格双端同步验证',
        noteEn: '1440×900 desktop dashboard + Bento grid verification',
        sturdy: [0.99, 0.98, 0.97, 0.96, 0.97, 0.98],
        baseline: [0.64, 0.65, 0.49, 0.52, 0.57, 0.67],
      },
    },
  },
  speed: {
    axesZh: ['首轮命中', '自动定位', '零回退', '离线速度', 'rAF零回流', '签收效率'],
    axesEn: ['1st-Pass', 'Exact Loc', 'Zero Regress', 'Offline', '0-Reflow rAF', 'Signoff'],
    dialects: {
      all: {
        value: '-68%',
        noteZh: '靠 data-sturdy-loc 源码行号直指缺陷，减少 68% 人工返工',
        noteEn: '68% fewer manual review cycles via exact data-sturdy-loc',
        sturdy: [0.92, 0.98, 0.99, 0.95, 0.98, 0.96],
        baseline: [0.38, 0.30, 0.44, 0.55, 0.25, 0.42],
      },
      react: {
        value: '-71%',
        noteZh: 'Babel AST 插件自动注入坐标并拦截 rAF 同步回流',
        noteEn: 'Babel AST injects JSX coordinates & blocks rAF reflow',
        sturdy: [0.94, 0.99, 0.99, 0.94, 0.98, 0.97],
        baseline: [0.40, 0.32, 0.45, 0.56, 0.28, 0.44],
      },
      vue: {
        value: '-66%',
        noteZh: '自动拦截裸 v-if 遮罩硬切与 layout 过渡抖动',
        noteEn: 'Catches hard-cut v-if overlays and layout transitions early',
        sturdy: [0.91, 0.96, 0.98, 0.95, 0.97, 0.95],
        baseline: [0.36, 0.30, 0.42, 0.54, 0.24, 0.40],
      },
      taro: {
        value: '-74%',
        noteZh: '提前阻断 touchmove 内 setData 与非法小程序标签',
        noteEn: 'Blocks touchmove setData bottlenecks before device preview',
        sturdy: [0.95, 0.97, 0.99, 0.96, 0.99, 0.94],
        baseline: [0.34, 0.28, 0.40, 0.50, 0.20, 0.38],
      },
      web: {
        value: '-64%',
        noteZh: '单条 --device both 命令一次输出桌面+移动双端报告',
        noteEn: 'One --device both command audits desktop & mobile together',
        sturdy: [0.90, 0.97, 0.99, 0.96, 0.97, 0.98],
        baseline: [0.42, 0.34, 0.46, 0.58, 0.26, 0.45],
      },
    },
  },
  cls: {
    axesZh: ['首屏CLS', '字体稳态', '图片占比', '滚动帧率', '无横滚', '弹窗隔离'],
    axesEn: ['Hero CLS', 'Font Lock', 'Media Fit', 'Scroll FPS', 'Zero X-Scroll', 'Modal Guard'],
    dialects: {
      all: {
        value: '0.004',
        noteZh: '远低于 Gate L1 阈值 (≤ 0.05)，零 rAF 重排与横向溢出',
        noteEn: 'Well below Gate L1 cap (≤ 0.05) with zero rAF reflow or overflow',
        sturdy: [0.99, 0.96, 0.97, 0.98, 0.99, 0.96],
        baseline: [0.54, 0.58, 0.48, 0.62, 0.46, 0.52],
      },
      react: {
        value: '0.003',
        noteZh: '复合层 transform/opacity 严格守卫，首屏稳态渲染',
        noteEn: 'Strict compositor-only motion guard keeps CLS near zero',
        sturdy: [0.99, 0.96, 0.98, 0.98, 0.99, 0.97],
        baseline: [0.56, 0.60, 0.50, 0.64, 0.48, 0.54],
      },
      vue: {
        value: '0.005',
        noteZh: '抽屉与手风琴使用 grid-template-rows，零布局回流',
        noteEn: 'Smooth grid-template-rows accordions eliminate reflow spikes',
        sturdy: [0.98, 0.95, 0.96, 0.97, 0.98, 0.96],
        baseline: [0.52, 0.56, 0.46, 0.60, 0.45, 0.50],
      },
      taro: {
        value: '0.007',
        noteZh: '375×812 / 320pt 极端窄屏零水平滚动条',
        noteEn: 'Zero horizontal overflow down to 320pt narrow viewports',
        sturdy: [0.97, 0.94, 0.95, 0.96, 0.99, 0.95],
        baseline: [0.48, 0.52, 0.44, 0.56, 0.40, 0.48],
      },
      web: {
        value: '0.002',
        noteZh: 'Canvas 2D 与合成层双轨协同，满帧无抖动',
        noteEn: 'Canvas 2D + compositor transforms hold steady 120fps',
        sturdy: [0.99, 0.97, 0.98, 0.99, 0.99, 0.97],
        baseline: [0.58, 0.62, 0.52, 0.66, 0.50, 0.55],
      },
    },
  },
};

export const INSTALL_TABS = {
  quickstart: {
    zh: '一键接入',
    en: 'Quick Setup',
    rows: [
      {
        titleZh: '自动配好 Claude Code / Cursor / Antigravity',
        titleEn: 'Auto-configure Claude Code, Cursor & Antigravity',
        recommended: true,
        cmd: 'npx sturdyui setup',
      },
      {
        titleZh: '从任意动效网页反解析滚动分镜 + 视觉契约',
        titleEn: 'Extract Scroll Choreography & Design DNA from any live URL',
        recommended: false,
        cmd: 'npx sturdyui export-contracts --name MyApp --url https://example.com --out-dir ./my-app',
      },
      {
        titleZh: '一条命令同时验桌面 + 移动端并导出离线看板',
        titleEn: 'Verify desktop + mobile & export offline signoff HTML',
        recommended: false,
        cmd: 'npx sturdyui check ./dist --device both --html ./.sturdyui-out/signoff-board.html',
      },
    ],
  },
  claude: {
    zh: 'Claude Code',
    en: 'Claude Code',
    rows: [
      {
        titleZh: '注册 Sturdy UI stdio MCP Server',
        titleEn: 'Register Sturdy UI stdio MCP Server',
        recommended: true,
        cmd: 'claude mcp add sturdyui -- npx -y sturdyui mcp',
      },
      {
        titleZh: '导出内置 Agent Skill 到当前项目',
        titleEn: 'Install bundled Agent Skill into project',
        recommended: false,
        cmd: 'npx sturdyui init-skill --target claude',
      },
    ],
  },
  cursor: {
    zh: 'Cursor',
    en: 'Cursor',
    rows: [
      {
        titleZh: '一键写入 .cursor/mcp.json 与 Skill',
        titleEn: 'Write .cursor/mcp.json & bundled Skill',
        recommended: true,
        cmd: 'npx sturdyui setup && npx sturdyui init-skill --target cursor',
      },
      {
        titleZh: '静态审计动效与 rAF 同步回流风险',
        titleEn: 'Run Gate L1.5 static motion & rAF layout-thrash audit',
        recommended: false,
        cmd: 'npx sturdyui audit-motion --dir ./src',
      },
    ],
  },
  antigravity: {
    zh: 'Antigravity',
    en: 'Antigravity',
    rows: [
      {
        titleZh: '自动接入 .agents/mcp_config.json 与内置模板',
        titleEn: 'Configure .agents/mcp_config.json & starter prompts',
        recommended: true,
        cmd: 'npx sturdyui setup && npx sturdyui init-skill --target antigravity',
      },
      {
        titleZh: '体检 Node 20+、内置 SQLite 与本机浏览器',
        titleEn: 'Check Node 20+, native SQLite & local Chromium',
        recommended: false,
        cmd: 'npx sturdyui doctor',
      },
    ],
  },
  cli: {
    zh: '源码构建',
    en: 'From Source',
    rows: [
      {
        titleZh: '克隆仓库并安装全仓依赖',
        titleEn: 'Clone monorepo & install workspace packages',
        recommended: true,
        cmd: 'git clone https://github.com/Wangjian-damon/sturdyui.git && cd sturdyui && pnpm install',
      },
      {
        titleZh: '全仓构建、类型检查与离线确定性单测',
        titleEn: 'Build, typecheck & run offline deterministic tests',
        recommended: false,
        cmd: 'pnpm build && pnpm typecheck && pnpm test && pnpm doctor',
      },
    ],
  },
};

export const RELEASE_HIGHLIGHTS = [
  {
    ver: 'v0.3.0',
    zh: '滚动编排 DNA、运行时 WebGL/WGSL Shader 拦截、安全交互状态机探针、Micro-Craft 与 Ambient Density 密度对标（sturdyui parity + 第 11 个 MCP 工具）及自举一镜到底官网上线。',
    en: 'Scroll Choreography DNA, runtime WebGL/WGSL shader hook, interactive state-machine & WAAPI probes, Micro-Craft + Ambient Density parity (sturdyui parity + 11th MCP tool), and official one-take website.',
  },
  {
    ver: 'v0.2.0',
    zh: '一键 npx sturdyui setup 零配置接入、网页结构 DNA 反解析（--url）、--device both 双端验证、MintLedger React 19 样板，以及 Node 20 LTS 零编译延迟加载 node:sqlite。',
    en: 'Zero-config npx sturdyui setup, live Webpage Structural DNA (--url), --device both dual-viewport checks, MintLedger React 19 showcase, and Node 20 LTS lazy node:sqlite.',
  },
  {
    ver: 'v0.1.1',
    zh: '离线/内网浏览器解析（STURDYUI_CHROMIUM_PATH 自动复用本机 Chrome/Edge）、内置 Agent Skill 打包与交接推断清单。',
    en: 'Intranet Chromium fallback (STURDYUI_CHROMIUM_PATH), bundled Agent Skill CLI (init-skill), and Handoff Brief Inference Ledger.',
  },
  {
    ver: 'v0.1.0',
    zh: '全套 7 个严格单向 DAG 核心包、4 层自动化质量门禁（WCAG / Motion AST / 5 态混沌棘轮 / 8×8 SSIM 热图）与 64-bit dHash 原生 node:sqlite 图标库。',
    en: 'All 7 strict DAG packages, 4-tier automated quality gates, 5-state chaos Ratchet, 8×8 SSIM signoff board, and native node:sqlite 64-bit dHash icon index.',
  },
];

export const I18N = {
  zh: {
    'hero.eyebrow': 'SCROLL CHOREOGRAPHY DNA · CHAOS GEOMETRY HARNESS',
    'hero.title': 'AI 生成的界面，经得起真实内容考验。',
    'hero.sub': '从 Figma、动效网页、灵感截图或一句话出发，反解析视觉与滚动编排契约，并在真实浏览器里自动完成 5 态混沌压测与 120fps 合成层门禁。',
    'hero.cta1': '30 秒一键接入',
    'hero.cta2': '滑入一镜到底',
    'hero.meta': 'v0.3.0 · MIT 开源 · 由 Sturdy UI 自身提取 MOTION.md 分镜契约构建',
    'core.s1': '01 · 棘轮内核',
    'core.s2': '02 · 门禁拓扑',
    'core.s3': '03 · 基准对比',
    'core.a.kicker': 'RATCHET CONVERGENCE ENGINE',
    'core.a.title': '防震荡棘轮 · 几何硬门禁永远优先',
    'core.a.desc': '只要 5 态混沌压测存在 Blocker 或几何分低于 95，自动阻断主观视觉微调；任何回退补丁立刻回滚并锁定最优产物。',
    'core.b.title': '多源输入，穿过四层确定性门禁',
    'core.b.desc': '点击任意输入源或产物节点，实时查看 Sturdy UI 的契约编译与防震荡路由路径。',
    'inputs.kicker': 'MULTI-SOURCE · FULL-STACK DIALECTS',
    'inputs.title': '支持多源输入、动效反解析与全栈质量门禁',
    'inputs.desc': '不仅提取静态色板与圆角，更支持滚动时间轴与 CSS/JS 动效特征反解析，产出确定性 DESIGN.md + MOTION.md。',
    'craft.p1': '01 · 双端形变',
    'craft.p2': '02 · 3D 分层',
    'craft.p3': '03 · G2 曲率梳',
    'craft.a.title': '零重排 120fps 双端连续形变',
    'craft.a.desc': '单条 --device both 同时校验 375×812 与 1440×900；右侧预览完全在 Canvas 2D 内亚像素插值，零 style.width/height 写入。',
    'craft.b.title': '层次来自明度与合成层隔离',
    'craft.b.desc': '画布、卡片与功能块通过清晰明度阶梯建立空间秩序；Gate L1.5 静态拦截 rAF 同步回流与布局属性过渡。',
    'craft.c.title': '转角是连续的曲线（G2 超椭圆）',
    'craft.c.desc': '普通圆弧在切点处出现曲率断崖（G1 突变）；超椭圆让曲率从 0 平滑爬升至钟形峰值，如精密硬件般顺滑。',
    'feat.kicker': 'CONTINUOUS SCRUBBED DECK',
    'feat.title': '跟手搓动的五大核心能力',
    'feat.desc': '滚动即播放头——卡片随滚轮按小数进度实时剥离，内嵌 5 个真实可交互的 Sturdy UI 核心微件。',
    'theme.kicker': 'CSS @PROPERTY + LIGHT-DARK() TONAL STUDIO',
    'theme.title': '选一种主色，整套契约同步换肤',
    'theme.desc': '8 种 Material Expressive 有机色板 × 4 种氛围 × 浅色/深色/跟随系统，点击任意色板全页与实时工作台无闪烁切换。',
    'personas.kicker': 'WHO IT IS FOR · HONEST BOUNDARIES & AI MODELS',
    'personas.title': '不同角色能做到什么程度？对 AI 模型要求高吗？',
    'personas.desc': '不吹万能——明确每一类用户的真实上限与当前边界，以及如何用 Sturdy UI 确定性外骨骼把中轻模型拉到高水准。',
    'personas.reachLabel': '今天能稳稳做到',
    'personas.limitLabel': '当前真实边界',
    'personas.cmdLabel': '推荐起点命令',
    'personas.modelKicker': 'MODEL SENSITIVITY · DETERMINISTIC EXOSKELETON',
    'personas.modelTitle': '对 AI 模型强弱的要求高不高？',
    'personas.modelSub': '输入提取与 4 层门禁校验 100% 在本地确定性完成（0 消耗模型猜品味），显著降低日常前端对超强旗舰模型的依赖。',
    'personas.m1Title': '中 / 轻量代码模型 + Sturdy UI',
    'personas.m1Badge': '性价比首选 · 稳跑 G=100',
    'personas.m1Desc': '适用日常中后台、表单列表、存量维护、Figma/截图 1:1 还原与按 data-sturdy-loc 行号自愈——模型无需自己“发现审美缺陷”，照着门禁工单改即可又快又稳。',
    'personas.m2Title': '旗舰强推理模型 + Sturdy UI',
    'personas.m2Badge': '冲刺天花板 · 2–3 轮到位',
    'personas.m2Desc': '适用一镜到底 120fps 复杂编排官网、Canvas/WebGL 物理数学复刻或零设计稿从 0 到 1 原创架构——强模型搭骨架配合 Sturdy UI 契约提取与客观验收，上限最高。',
    'theme.styleVivid': '鲜明',
    'theme.styleAmbient': '氛围',
    'theme.styleSoft': '柔和',
    'theme.styleMono': '单色',
    'theme.modeLight': '浅色',
    'theme.modeDark': '深色',
    'install.kicker': 'READY IN 30 SECONDS',
    'install.title': '快速开始',
    'install.sub': '2026年12月30日发布 · MIT License · 100% 本地免费闭环',
    'install.relTitle': '近期版本亮点',
    'install.relPlaceholder': '筛选版本或特性（如 rAF / SQLite）',
    'install.linkRepo': 'GitHub 源码仓库 →',
    'install.linkGallery': '4 大真应用在线画廊 →',
    'install.linkMotion': '查看自动提取的 MOTION.md →',
    'foot.slogan': 'AI-generated UI that survives real content · Sturdy UI 自举一镜到底动效版',
    'foot.gallery': '在线画廊',
    'foot.core': 'Ratchet 内核',
    'foot.craft': '形态与工艺',
    'foot.theme': '动态主题',
    'foot.personas': '角色与模型适配',
    'foot.install': '快速接入',
  },
  en: {
    'hero.eyebrow': 'SCROLL CHOREOGRAPHY DNA · CHAOS GEOMETRY HARNESS',
    'hero.title': 'AI-generated UI that survives real content.',
    'hero.sub': 'Reverse-analyze design tokens & scroll choreography from Figma, live URLs, screenshots, or a brief—verified automatically under 5-state chaos & 120fps gates.',
    'hero.cta1': '30s Quick Setup',
    'hero.cta2': 'Enter One-Take Flow',
    'hero.meta': 'v0.3.0 · MIT License · Dogfooded via Sturdy UI MOTION.md Choreography DNA',
    'core.s1': '01 · Ratchet',
    'core.s2': '02 · Pipeline',
    'core.s3': '03 · Benchmark',
    'core.a.kicker': 'RATCHET CONVERGENCE ENGINE',
    'core.a.title': 'Anti-Oscillation Ratchet · Geometry Always Wins',
    'core.a.desc': 'Any blocker or score below 95 halts subjective VLM edits; regressive patches roll back automatically to lock the optimal build.',
    'core.b.title': 'Multi-source inputs routed through 4 deterministic gates',
    'core.b.desc': 'Click any source or output node to inspect live contract compilation and verification routes.',
    'inputs.kicker': 'MULTI-SOURCE · FULL-STACK DIALECTS',
    'inputs.title': 'Multi-source ingestion, choreography DNA & strict gates',
    'inputs.desc': 'Goes beyond static snapshots: probes sticky scroll timelines and CSS/JS motion physics into locked DESIGN.md + MOTION.md.',
    'craft.p1': '01 · Morph',
    'craft.p2': '02 · 3D Stack',
    'craft.p3': '03 · G2 Comb',
    'craft.a.title': 'Zero-Reflow 120fps Responsive Morph',
    'craft.a.desc': 'One --device both command audits 375×812 and 1440×900; rendered natively on High-DPI Canvas 2D with zero per-frame layout writes.',
    'craft.b.title': 'Depth from tonal steps & compositor discipline',
    'craft.b.desc': 'Canvas, card, and inset steps build calm spatial hierarchy while Gate L1.5 blocks rAF layout thrashing and layout transitions.',
    'craft.c.title': 'Corners are continuous curves (G2 Superellipse)',
    'craft.c.desc': 'Circular arcs suffer an abrupt G1 curvature cliff; superellipses ramp smoothly from zero into a continuous bell peak.',
    'feat.kicker': 'CONTINUOUS SCRUBBED DECK',
    'feat.title': 'Five pillars, scrubbed pixel-by-pixel',
    'feat.desc': 'Scroll is the playhead—cards peel smoothly with fractional exponential damping and host 5 interactive Sturdy UI micro-widgets.',
    'theme.kicker': 'CSS @PROPERTY + LIGHT-DARK() TONAL STUDIO',
    'theme.title': 'Pick an accent, every surface adapts live',
    'theme.desc': '8 Material Expressive organic swatches × 4 tonal styles × System/Light/Dark powered by light-dark() and @property.',
    'personas.kicker': 'WHO IT IS FOR · HONEST BOUNDARIES & AI MODELS',
    'personas.title': 'What each role can ship — and how much AI model power you need',
    'personas.desc': 'No hype: transparent reach and current boundaries across 4 builder roles, plus how Sturdy UI acts as a deterministic exoskeleton for everyday models.',
    'personas.reachLabel': 'What works out of the box today',
    'personas.limitLabel': 'Current honest boundaries',
    'personas.cmdLabel': 'Recommended entry command',
    'personas.modelKicker': 'MODEL SENSITIVITY · DETERMINISTIC EXOSKELETON',
    'personas.modelTitle': 'Do you need a frontier AI model?',
    'personas.modelSub': 'Asset extraction and all 4 verification gates run 100% deterministically locally—dramatically lowering reliance on expensive flagship models for daily UI work.',
    'personas.m1Title': 'Mid / Fast Coding Models + Sturdy UI',
    'personas.m1Badge': 'Best Value · Reliable G=100',
    'personas.m1Desc': 'Ideal for dashboards, forms, brownfield maintenance, Figma/screenshot fidelity, and data-sturdy-loc self-healing: the model follows exact line-level gate diagnostics instead of guessing taste.',
    'personas.m2Title': 'Frontier Reasoning Models + Sturdy UI',
    'personas.m2Badge': 'Peak Ceiling · Fewer Iterations',
    'personas.m2Desc': 'Best for multi-chapter 120fps scroll-choreography sites, Canvas/WebGL math replication, or zero-Figma creative architecture—strong planning paired with Sturdy UI objective parity gates.',
    'theme.styleVivid': 'Vivid',
    'theme.styleAmbient': 'Ambient',
    'theme.styleSoft': 'Soft',
    'theme.styleMono': 'Mono',
    'theme.modeLight': 'Light',
    'theme.modeDark': 'Dark',
    'install.kicker': 'READY IN 30 SECONDS',
    'install.title': 'Quick Start',
    'install.sub': 'Released Dec 30, 2026 · MIT License · 100% Local & Offline-Safe',
    'install.relTitle': 'Recent Release Highlights',
    'install.relPlaceholder': 'Filter versions or features (e.g. rAF / SQLite)',
    'install.linkRepo': 'GitHub Repository →',
    'install.linkGallery': '4-App Live Showcase Gallery →',
    'install.linkMotion': 'Inspect Auto-Extracted MOTION.md →',
    'foot.slogan': 'AI-generated UI that survives real content · Dogfooded One-Take Showcase',
    'foot.gallery': 'Gallery',
    'foot.core': 'Ratchet Core',
    'foot.craft': 'Craft & Morph',
    'foot.theme': 'Theme Studio',
    'foot.personas': 'Roles & Models',
    'foot.install': 'Quick Start',
  },
};
