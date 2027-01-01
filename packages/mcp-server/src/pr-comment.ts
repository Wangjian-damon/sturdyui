import type { CheckSummary } from './check';

export const PR_GATE_COMMENT_MARKER = '<!-- sturdyui-pr-gate -->';

export interface FormatPrGateMarkdownOptions {
  artifactName?: string;
  commitSha?: string;
  workflowRunUrl?: string;
  maxViolations?: number;
}

function escapeMdCell(value: string): string {
  return value
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ')
    .replaceAll('|', '\\|')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .trim();
}

function escapeInlineCode(value: string): string {
  return value
    .replaceAll('`', "'")
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ')
    .replaceAll('|', '\\|')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .trim();
}

function sanitizeHttpsUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\s<>()]/.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

/**
 * Renders a compact, idempotent GitHub Pull Request comment summarizing Sturdy UI's
 * 5-state chaos geometry + motion craft quality gate results.
 */
export function formatPrGateMarkdown(
  summary: CheckSummary,
  options: FormatPrGateMarkdownOptions = {}
): string {
  const maxViolations = options.maxViolations ?? 12;
  const statusEmoji = summary.overallPassed ? '✅' : '❌';
  const verdict = summary.overallPassed ? 'PASS' : 'FAIL';
  const vpLabel =
    summary.device === 'both'
      ? 'Web 1440×900 + Mobile 375×812'
      : `${summary.viewportPt.width}×${summary.viewportPt.height}pt`;

  const totalBlockers =
    summary.scenes.reduce((acc, s) => acc + s.blockers, 0) +
    (summary.staticMotionAudit?.blockerCount ?? 0);
  const totalWarnings =
    summary.scenes.reduce((acc, s) => acc + s.warnings, 0) +
    (summary.staticMotionAudit?.warningCount ?? 0);
  const avgScore =
    summary.scenes.length > 0
      ? Math.round(
          summary.scenes.reduce((acc, s) => acc + s.geometryScore, 0) /
            summary.scenes.length
        )
      : 100;
  const passedScenes = summary.scenes.filter((s) => s.overallPassed).length;

  const metaParts: string[] = [
    `**Project**: \`${escapeInlineCode(summary.projectName)}\``,
    `**Viewport**: ${vpLabel}`,
    `**Gate**: \`G >= ${summary.minScore}\`${summary.strictWarnings ? ' (strict warnings)' : ''}`,
    `**Avg Geometry**: \`${avgScore}/100\``,
    `**Findings**: \`${totalBlockers}\` blocker(s) · \`${totalWarnings}\` warning(s)`,
  ];
  if (options.commitSha) {
    metaParts.push(`**Commit**: \`${escapeInlineCode(options.commitSha.slice(0, 7))}\``);
  }

  const lines: string[] = [
    PR_GATE_COMMENT_MARKER,
    `## ${statusEmoji} Sturdy UI PR Gate — ${verdict} (${passedScenes}/${summary.scenes.length} scenes)`,
    '',
    metaParts.join(' · '),
    '',
    '| Scene | Status | Geometry | Blockers | Warnings | Motion | CLS | Probes |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const scene of summary.scenes) {
    const icon = scene.overallPassed ? '✅ PASS' : '❌ FAIL';
    const label = scene.routePath
      ? `**${escapeMdCell(scene.name)}** (\`${escapeInlineCode(scene.routePath)}\`)`
      : `**${escapeMdCell(scene.name)}**`;
    lines.push(
      `| ${label} | ${icon} | **${scene.geometryScore}/100** | ${scene.blockers} | ${scene.warnings} | ${scene.motionScore}/100 | ${scene.clsScore.toFixed(3)} | ${scene.probesRun} |`
    );
  }

  if (summary.staticMotionAudit) {
    const m = summary.staticMotionAudit;
    const mPassed =
      m.passed && (!summary.strictWarnings || m.warningCount === 0);
    lines.push('');
    lines.push(
      `**Static Motion Craft Audit**: ${mPassed ? '✅ PASS' : '❌ FAIL'} · **${m.craftScore}/100** (${m.filesScanned} file(s) · ${m.blockerCount} blocker(s) · ${m.warningCount} warning(s))`
    );
  }

  const aestheticAudits = summary.scenes
    .map((s) => s.aestheticAudit)
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  if (aestheticAudits.length > 0) {
    const avgAesthetic = Math.round(
      aestheticAudits.reduce((acc, a) => acc + a.craftScore, 0) /
        aestheticAudits.length
    );
    const presetLabel = aestheticAudits[0]?.presetId
      ? ` (\`${escapeInlineCode(aestheticAudits[0].presetId)}\`)`
      : '';
    const allAestheticPass = aestheticAudits.every((a) => a.passed);
    lines.push('');
    lines.push(
      `**Aesthetic Craft (Gate L1.6)**${presetLabel}: ${allAestheticPass ? '✅ PASS' : '⚠️ REVIEW'} · **${avgAesthetic}/100**`
    );
  }

  const allViolations = [
    ...summary.scenes.flatMap((scene) =>
      scene.violations.map((v) => ({
        sceneName: scene.name,
        severity: v.severity,
        ruleId: v.ruleId,
        scenario: v.scenario,
        loc: v.sourceLoc ?? v.selector ?? '(page)',
        measured: v.measuredValue,
        fix: v.suggestedFixHint,
      }))
    ),
    ...(summary.staticMotionViolations ?? []).map((v) => ({
      sceneName: 'Static Motion AST',
      severity: v.severity,
      ruleId: v.ruleId,
      scenario: 'STATIC_AST',
      loc: v.sourceLoc ?? '(source)',
      measured: v.measuredValue,
      fix: v.suggestedFixHint,
    })),
  ].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === 'blocker' ? -1 : 1
  );

  if (allViolations.length > 0) {
    lines.push('');
    lines.push(
      `<details${summary.overallPassed ? '' : ' open'}><summary><strong>Findings (${allViolations.length}) — click to inspect source pointers &amp; fix hints</strong></summary>`
    );
    lines.push('');
    lines.push('| Severity | Rule | Chaos State | Source (`data-sturdy-loc`) | Measured | Fix Hint |');
    lines.push('| :---: | :--- | :---: | :--- | :--- | :--- |');
    for (const v of allViolations.slice(0, maxViolations)) {
      const sevBadge = v.severity === 'blocker' ? '🔴 BLOCKER' : '🟡 WARN';
      lines.push(
        `| ${sevBadge} | \`${escapeInlineCode(v.ruleId)}\` | \`${escapeInlineCode(v.scenario)}\` | \`${escapeInlineCode(v.loc)}\` | ${escapeMdCell(v.measured)} | ${escapeMdCell(v.fix)} |`
      );
    }
    if (allViolations.length > maxViolations) {
      lines.push('');
      lines.push(
        `_…and ${allViolations.length - maxViolations} more finding(s). Download the offline HTML signoff report artifact for full interactive diagnostics._`
      );
    }
    lines.push('');
    lines.push('</details>');
  }

  const footerBits: string[] = [];
  if (options.artifactName) {
    footerBits.push(
      `📎 Offline zero-CDN signoff board uploaded as workflow artifact: \`${escapeInlineCode(options.artifactName)}\``
    );
  }
  const safeRunUrl = sanitizeHttpsUrl(options.workflowRunUrl);
  if (safeRunUrl) {
    footerBits.push(`[View workflow run](${safeRunUrl})`);
  }
  if (footerBits.length > 0) {
    lines.push('');
    lines.push(footerBits.join(' · '));
  }

  lines.push('');
  lines.push(
    '<sub>Verified by <a href="https://github.com/Wangjian-damon/sturdyui">Sturdy UI</a> — 5-state chaos geometry &amp; 15-rule motion craft gate</sub>'
  );
  return `${lines.join('\n')}\n`;
}
