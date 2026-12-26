import {
  HumanHandoffBriefSchema,
  type HumanHandoffBrief,
} from '@sturdyui/protocol';

const VERDICT_LABEL: Record<HumanHandoffBrief['gateVerdict'], string> = {
  PASS: 'PASS（强门禁全绿，可直接验收/提交）',
  PASS_WITH_DECISIONS: 'PASS（工程强门禁全绿，仅剩待拍板项）',
  BLOCKED: 'BLOCKED（存在真实工程阻断，请先修复或按需启用 --html 排障）',
};

const PLATFORM_LABEL: Record<HumanHandoffBrief['targetPlatform'], string> = {
  weapp: '微信小程序',
  h5: '移动端 H5',
  ios: 'iOS 原生',
  multi: '多端',
};

/**
 * Formats a concise, human-by-exception handoff brief in Markdown.
 * Keeps exhaustive gate telemetry internal to AI self-healing loops and presents
 * humans with only: (1) what passed & is done, (2) how to open the actual target deliverable,
 * and (3) what specific product/device decisions require human sign-off.
 */
export function formatHumanHandoffBriefMarkdown(input: HumanHandoffBrief): string {
  const brief = HumanHandoffBriefSchema.parse(input);
  const stats = brief.gateStats;
  const elapsedSec = (stats.elapsedMs / 1000).toFixed(1);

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
    } else {
      lines.push('- 无，工程与视觉门禁已全量通过，可直接验收或提交。');
    }
  } else {
    brief.humanDecisions.forEach((d, idx) => {
      lines.push(`${idx + 1}. **${d.area}**：${d.question}（建议：${d.recommendation}）`);
    });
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
