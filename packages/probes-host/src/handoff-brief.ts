import {
  HumanHandoffBriefSchema,
  type HumanHandoffBrief,
  type InferredDecisionCategory,
  type InferredDecisionConfidence,
  type InferredDecisionItem,
  type InferredDecisionSource,
} from '@sturdyui/protocol';

const VERDICT_LABEL: Record<HumanHandoffBrief['gateVerdict'], string> = {
  PASS: 'PASS（强门禁全绿，可直接验收/提交）',
  PASS_WITH_DECISIONS: 'PASS（工程强门禁全绿，仅剩待拍板项）',
  BLOCKED: 'BLOCKED（存在真实工程阻断，请先修复或按需启用 --html 排障）',
};

const PLATFORM_LABEL: Record<HumanHandoffBrief['targetPlatform'], string> = {
  weapp: '微信小程序',
  h5: '移动端 H5',
  web: 'Web 应用',
  ios: 'iOS 原生',
  multi: '多端',
};

const INFERRED_CATEGORY_LABEL: Record<InferredDecisionCategory, string> = {
  typography: '字体排版',
  'color-surface': '色彩表面',
  'layout-breakpoint': '布局断点',
  'state-edge': '边界状态',
  'interaction-motion': '交互动效',
  accessibility: '无障碍',
  'scope-addition': '范围扩展',
  'copy-data': '文案数据',
};

const INFERRED_SOURCE_LABEL: Record<InferredDecisionSource, string> = {
  'moodboard-dna': 'Moodboard DNA',
  'design-contract': 'DESIGN.md 契约',
  'motion-contract': 'MOTION.md 契约',
  'gate-self-heal': '门禁自愈',
  'agent-assumption': 'AI 自主推断',
  'platform-convention': '端侧规范',
};

const INFERRED_CONFIDENCE_LABEL: Record<InferredDecisionConfidence, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

const CONFIDENCE_PRIORITY: Record<InferredDecisionConfidence, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

function escapeMarkdownTableCell(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/(\\*)\|/g, (_match, slashes: string) => `${slashes}${slashes}\\|`)
    .trim();
}

function formatMarkdownTableInlineCode(raw: string): string {
  const normalized = raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/(\\*)\|/g, (_match, slashes: string) => `${slashes}${slashes}\\|`)
    .trim();
  const backtickRuns = normalized.match(/`+/g);
  const maxRun = backtickRuns
    ? Math.max(...backtickRuns.map((run) => run.length))
    : 0;
  const fence = '`'.repeat(maxRun + 1);
  const needsPad =
    normalized.startsWith('`') ||
    normalized.endsWith('`') ||
    normalized.startsWith(' ') ||
    normalized.endsWith(' ');
  return needsPad
    ? `${fence} ${normalized} ${fence}`
    : `${fence}${normalized}${fence}`;
}

function sortInferredDecisionsForReview(
  items: readonly InferredDecisionItem[]
): InferredDecisionItem[] {
  return [...items].sort((a, b) => {
    const confirmDiff =
      Number(Boolean(b.needsConfirmation)) - Number(Boolean(a.needsConfirmation));
    if (confirmDiff !== 0) return confirmDiff;
    return CONFIDENCE_PRIORITY[a.confidence] - CONFIDENCE_PRIORITY[b.confidence];
  });
}

/**
 * Formats a concise, human-by-exception handoff brief in Markdown.
 * Keeps exhaustive gate telemetry internal to AI self-healing loops and presents
 * humans with only: (1) what passed & is done, (2) how to open the actual target deliverable,
 * (3) what specific product/device decisions require human sign-off, and
 * (4) an optional Inference Ledger detailing non-obvious assumptions made outside the source image.
 */
export function formatHumanHandoffBriefMarkdown(input: HumanHandoffBrief): string {
  const brief = HumanHandoffBriefSchema.parse(input);
  const stats = brief.gateStats;
  const elapsedSec = (stats.elapsedMs / 1000).toFixed(1);
  const inferred = brief.inferredDecisions ?? [];
  const confirmInferredCount = inferred.filter((item) => item.needsConfirmation).length;

  const statParts = [
    `L1+L2: ${stats.l1L2Passed}/${stats.scenesTotal} (均分 G=${stats.avgGeometryScore})`,
  ];
  if (stats.l3Total > 0) {
    statParts.push(`L3 视觉: ${stats.l3Matched}/${stats.l3Total}`);
  }
  if (stats.taroIssues !== undefined) {
    statParts.push(`Taro 静态: ${stats.taroIssues} 告警`);
  }
  if (stats.opaquePngRisks !== undefined) {
    statParts.push(`切图白底风险: ${stats.opaquePngRisks}`);
  }
  if (inferred.length > 0) {
    statParts.push(
      confirmInferredCount > 0
        ? `AI 推断项: ${inferred.length}（待确认 ${confirmInferredCount}）`
        : `AI 推断项: ${inferred.length}`
    );
  }
  statParts.push(`耗时 ${elapsedSec}s`);

  const lines: string[] = [
    `# ${brief.projectName} · 交付简报（${PLATFORM_LABEL[brief.targetPlatform]}）`,
    '',
    `- **门禁结论**：\`${VERDICT_LABEL[brief.gateVerdict]}\``,
    `- **强门禁摘要**：${statParts.join(' ｜ ')}`,
    '',
    '## 1. 已完成',
    ...brief.completedSummary.map((item) => `- ${item}`),
    '',
    '## 2. 直接查看成品',
    `- **目标产物**：\`${brief.deliverablePath}\``,
    `- **打开方式**：${brief.openInstructions}`,
    '',
    '## 3. 需要你单独拍板的点',
  ];

  if (brief.humanDecisions.length === 0) {
    if (brief.gateVerdict === 'BLOCKED') {
      lines.push(
        '- 当前存在未消解的工程阻断项，禁止直接验收或提交；请先按门禁 JSON 修复或启用 `--html` 排障。'
      );
    } else if (confirmInferredCount > 0) {
      lines.push(
        `- 当前有 ${confirmInferredCount} 项图外 AI 推断决策标为「需确认」，请优先复核下方「4. 推断清单」后再决定验收或提交。`
      );
    } else if (brief.gateVerdict === 'PASS_WITH_DECISIONS') {
      lines.push(
        '- 工程门禁已全绿，但结论标记为存在待拍板项；请复核下方说明与交付物后再确认验收。'
      );
    } else {
      lines.push('- 无，工程与视觉门禁已全量通过，可直接验收或提交。');
    }
  } else {
    brief.humanDecisions.forEach((d, idx) => {
      lines.push(`${idx + 1}. **${d.area}**：${d.question}（建议：${d.recommendation}）`);
    });
  }

  if (inferred.length > 0) {
    const sorted = sortInferredDecisionsForReview(inferred);
    lines.push('', '## 4. 推断清单（图外由 AI 补全的决策）', '');
    if (confirmInferredCount > 0) {
      lines.push(
        `> 共 ${inferred.length} 项推断决策，其中 ${confirmInferredCount} 项标为「需确认」，建议优先复核。`,
        ''
      );
    }
    lines.push(
      '| 维度 | 推断决策 | 依据 | 来源 | 置信度 | 确认 |',
      '| :--- | :--- | :--- | :--- | :---: | :---: |'
    );
    for (const item of sorted) {
      const decisionText = item.sourceLoc
        ? `${escapeMarkdownTableCell(item.decision)} (${formatMarkdownTableInlineCode(item.sourceLoc)})`
        : escapeMarkdownTableCell(item.decision);
      const confirmLabel = item.needsConfirmation ? '需确认' : '已按契约落地';
      lines.push(
        `| ${INFERRED_CATEGORY_LABEL[item.category]} | ${decisionText} | ${escapeMarkdownTableCell(item.basis)} | ${INFERRED_SOURCE_LABEL[item.source]} | ${INFERRED_CONFIDENCE_LABEL[item.confidence]} | ${confirmLabel} |`
      );
    }
  }

  if (brief.debugArtifacts?.htmlBoardPath || brief.debugArtifacts?.summaryJsonPath) {
    const refs: string[] = [];
    if (brief.debugArtifacts.htmlBoardPath) {
      refs.push(`HTML 排障看板: \`${brief.debugArtifacts.htmlBoardPath}\``);
    }
    if (brief.debugArtifacts.summaryJsonPath) {
      refs.push(`门禁 JSON: \`${brief.debugArtifacts.summaryJsonPath}\``);
    }
    lines.push('', `> 排障附件：${refs.join(' ｜ ')}`);
  }

  return `${lines.join('\n')}\n`;
}
