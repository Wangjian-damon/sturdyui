import {
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  RawVisualDocumentSchema,
} from '../../packages/protocol/dist/index.js';
import {
  compileRawToDesignIntent,
} from '../../packages/intent-compiler/dist/index.js';
import {
  auditTaroCompatibility,
  harvestProjectProfile,
  synthesizeDialectCode,
} from '../../packages/project-profiler/dist/index.js';
import {
  launchHeadlessChromium,
  runFastLoopVerification,
} from '../../packages/verifiers-fast/dist/index.js';
import {
  generateSignoffBoardHtml,
  H5WebKitProbe,
} from '../../packages/probes-host/dist/index.js';
import {
  buildFailOrderDetailHtml,
  buildFigmaReferenceHtml,
  buildPassOrderDetailHtml,
} from './pages.mjs';

const demoDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(demoDir, '../..');
const outDir = resolve(demoDir, 'out');

function writeTextFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, 'utf8');
  return filePath;
}

function writeJsonFile(filePath, value) {
  return writeTextFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function renderReferencePng(htmlPath, pngOutputPath, viewportPt) {
  const browser = await launchHeadlessChromium();
  try {
    const context = await browser.newContext({
      viewport: {
        width: Math.round(viewportPt.width),
        height: Math.round(viewportPt.height),
      },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    mkdirSync(dirname(pngOutputPath), { recursive: true });
    await page.screenshot({ path: pngOutputPath, fullPage: false });
  } finally {
    await browser.close();
  }
  return pngOutputPath;
}

const BROKEN_TARO_SAMPLE_FILES = [
  {
    relativePath: 'src/pages/BrokenOrderDetail/index.tsx',
    content: `import React from 'react';
import { View, Text, Button } from '@tarojs/components';
import './index.less';

export default function BrokenOrderDetail() {
  return (
    <View className="broken-root">
      <View className="row">
        <Text className="title">优选分期消费账单</Text>
      </View>
      <View className="sticky-footer">
        <Button className="pay-btn">立即还款</Button>
      </View>
    </View>
  );
}
`,
  },
  {
    relativePath: 'src/pages/BrokenOrderDetail/index.less',
    content: `/* Deliberate Taro / WeApp Mini Program production traps */
* {
  box-sizing: border-box;
}
.row {
  display: flex;
  flex-direction: row;
}
.title {
  flex: 1;
  color: #1677ff;
}
.sticky-footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 136rpx;
}
.pay-btn {
  background: #1677ff;
  color: #ffffff;
}
`,
  },
];

async function main() {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  console.log('=== Sturdy UI Figma + H5/Taro 4-Tier Production Quality Gate Paradigm ===\n');

  // ---------------------------------------------------------------------------
  // 1. Load Figma Raw Tree & Compile Elastic DesignIntentDocument
  // ---------------------------------------------------------------------------
  const figmaFixturePath = resolve(
    repoRoot,
    'fixtures/designs/sample-order-detail-raw-tree.json'
  );
  const rawDoc = RawVisualDocumentSchema.parse(
    JSON.parse(readFileSync(figmaFixturePath, 'utf8'))
  );
  const intentDoc = await compileRawToDesignIntent(rawDoc, {
    quantizeMode: 'strict-system',
    spacingGridUnitPt: 4,
    enableLlmSemanticPass: false,
  });
  writeJsonFile(join(outDir, 'intent-ir.json'), intentDoc);
  console.log(
    `[1/6] Compiled DesignIntentDocument: viewport=${intentDoc.sourceMeta.referenceViewportPt.width}x${intentDoc.sourceMeta.referenceViewportPt.height}, rootPaddingBottom=${intentDoc.rootNode.layout.paddingPt[2]}pt`
  );

  // ---------------------------------------------------------------------------
  // 2. Harvest Brownfield Project Profile & Synthesize H5-React + WeApp-Taro
  // ---------------------------------------------------------------------------
  const legacyRepoPath = resolve(repoRoot, 'fixtures/legacy-mini-project');
  const h5Profile = await harvestProjectProfile({
    projectName: 'legacy-mini-project',
    repoRoot: legacyRepoPath,
    mode: 'brownfield',
    targetDialect: 'h5-react',
  });
  const taroProfile = await harvestProjectProfile({
    projectName: 'legacy-mini-project',
    repoRoot: legacyRepoPath,
    mode: 'brownfield',
    targetDialect: 'weapp-taro',
  });
  writeJsonFile(join(outDir, 'profile-h5-react.json'), h5Profile);
  writeJsonFile(join(outDir, 'profile-weapp-taro.json'), taroProfile);

  const h5Bundle = await synthesizeDialectCode(intentDoc, h5Profile);
  const taroBundle = await synthesizeDialectCode(intentDoc, taroProfile);

  for (const file of h5Bundle.files) {
    writeTextFile(join(outDir, 'generated-h5-react', file.relativePath), file.content);
  }
  for (const file of taroBundle.files) {
    writeTextFile(join(outDir, 'generated-weapp-taro', file.relativePath), file.content);
  }
  console.log(
    `[2/6] Synthesized dual dialects: h5-react (${h5Bundle.files.length} files), weapp-taro (${taroBundle.files.length} files), snappedTokens=${taroBundle.snappedTokenReport.length}`
  );

  // ---------------------------------------------------------------------------
  // 3. Taro Static Compatibility Audit (Generated PASS vs Broken FAIL Sample)
  // ---------------------------------------------------------------------------
  const taroPassAudit = auditTaroCompatibility(taroBundle.files, {
    tokenMap: taroProfile.tokenMap,
  });
  const taroFailAudit = auditTaroCompatibility(BROKEN_TARO_SAMPLE_FILES, {
    tokenMap: taroProfile.tokenMap,
  });
  writeJsonFile(join(outDir, 'taro-audit-pass.json'), taroPassAudit);
  writeJsonFile(join(outDir, 'taro-audit-fail.json'), taroFailAudit);
  console.log(
    `[3/6] Taro Static Audit: generated bundle blockers=${taroPassAudit.summary.blockerCount} (passed=${taroPassAudit.summary.passed}) | broken sample blockers=${taroFailAudit.summary.blockerCount} issues=${taroFailAudit.summary.issueCount}`
  );

  // ---------------------------------------------------------------------------
  // 4. Render Canonical Figma Reference PNG & Write PASS / FAIL Paradigm Pages
  // ---------------------------------------------------------------------------
  const refHtmlPath = writeTextFile(
    join(outDir, 'figma-reference.html'),
    buildFigmaReferenceHtml()
  );
  const refPngPath = await renderReferencePng(
    refHtmlPath,
    join(outDir, 'figma-reference.png'),
    intentDoc.sourceMeta.referenceViewportPt
  );
  const passHtmlPath = writeTextFile(
    join(outDir, 'pass-order-detail.html'),
    buildPassOrderDetailHtml()
  );
  const failHtmlPath = writeTextFile(
    join(outDir, 'fail-order-detail.html'),
    buildFailOrderDetailHtml()
  );
  console.log(`[4/6] Rendered Figma reference PNG: ${refPngPath}`);

  // ---------------------------------------------------------------------------
  // 5. Run Unified 4-Tier Production Quality Gate on PASS & FAIL Pages
  // ---------------------------------------------------------------------------
  const passReport = await runFastLoopVerification({
    targetUrlOrFilePath: passHtmlPath,
    intentDoc,
    viewportPt: intentDoc.sourceMeta.referenceViewportPt,
    enableIntentAlignment: true,
    enableRuntimeHygiene: true,
    referenceImagePath: refPngPath,
    pixelDiffOutputDir: join(outDir, 'pixel-diff-pass'),
    pixelMode: 'design-reference-masked',
  });

  const failReport = await runFastLoopVerification({
    targetUrlOrFilePath: failHtmlPath,
    intentDoc,
    viewportPt: intentDoc.sourceMeta.referenceViewportPt,
    enableIntentAlignment: true,
    enableRuntimeHygiene: true,
    referenceImagePath: refPngPath,
    pixelDiffOutputDir: join(outDir, 'pixel-diff-fail'),
    pixelMode: 'design-reference-masked',
  });

  const passProductionGate = {
    ...(passReport.productionGate ?? {
      intentAlignmentPassed: true,
      geometryPassed: passReport.passed,
      overallPassed: passReport.passed,
    }),
    taroStatic: taroPassAudit.summary,
    overallPassed:
      Boolean(passReport.productionGate?.overallPassed ?? passReport.passed) &&
      taroPassAudit.summary.passed,
  };

  const failProductionGate = {
    ...(failReport.productionGate ?? {
      intentAlignmentPassed: false,
      geometryPassed: failReport.passed,
      overallPassed: false,
    }),
    taroStatic: taroFailAudit.summary,
    overallPassed: false,
  };

  const passSummary = {
    verdict: passProductionGate.overallPassed ? 'PASS' : 'FAIL',
    finalGeometryScore: passReport.finalGeometryScore,
    scenariosTested: passReport.scenariosTested,
    violationCount: passReport.violations.length,
    violations: passReport.violations,
    productionGate: passProductionGate,
    taroAudit: taroPassAudit.summary,
  };

  const failCombinedViolations = [
    ...failReport.violations,
    ...taroFailAudit.violations,
  ];
  const failSummary = {
    verdict: failProductionGate.overallPassed ? 'PASS' : 'BLOCKED',
    finalGeometryScore: failReport.finalGeometryScore,
    scenariosTested: failReport.scenariosTested,
    violationCount: failCombinedViolations.length,
    violations: failCombinedViolations,
    productionGate: failProductionGate,
    taroAudit: taroFailAudit.summary,
  };

  writeJsonFile(join(outDir, 'pass-summary.json'), passSummary);
  writeJsonFile(join(outDir, 'fail-summary.json'), failSummary);

  console.log(
    `[5/6] Production Gate Results:\n` +
      `      PASS page -> overallPassed=${passProductionGate.overallPassed}, G=${passReport.finalGeometryScore}, violations=${passReport.violations.length}, maskedSSIM=${passProductionGate.pixelPerceptual?.maskedSsimScore ?? 'n/a'}, pixelDiff=${((passProductionGate.pixelPerceptual?.pixelDiffRatio ?? 0) * 100).toFixed(2)}%\n` +
      `      FAIL page -> overallPassed=${failProductionGate.overallPassed}, G=${failReport.finalGeometryScore}, violations=${failCombinedViolations.length}, maskedSSIM=${failProductionGate.pixelPerceptual?.maskedSsimScore ?? 'n/a'}, pixelDiff=${((failProductionGate.pixelPerceptual?.pixelDiffRatio ?? 0) * 100).toFixed(2)}%`
  );

  // ---------------------------------------------------------------------------
  // 6. Capture Mobile WebKit Host Snapshots & Generate 4-Column Signoff Boards
  // ---------------------------------------------------------------------------
  const passProbe = new H5WebKitProbe({
    outputDir: join(outDir, 'host-shots-pass'),
  });
  const passBaseSnap = await passProbe.mountAndCapture(passHtmlPath, 'BASELINE');
  const passStressSnap = await passProbe.mountAndCapture(passHtmlPath, 'LONG_3X_STRESS');

  const failProbe = new H5WebKitProbe({
    outputDir: join(outDir, 'host-shots-fail'),
  });
  const failBaseSnap = await failProbe.mountAndCapture(failHtmlPath, 'BASELINE');
  const failStressSnap = await failProbe.mountAndCapture(failHtmlPath, 'LONG_3X_STRESS');

  const passSignoffPath = await generateSignoffBoardHtml({
    title: 'Sturdy UI · Figma + H5/Taro Paradigm — PASS Elastic Order Detail',
    rawReferenceImagePath: refPngPath,
    snapshots: [passBaseSnap, passStressSnap],
    violations: passReport.violations,
    productionGate: passProductionGate,
    outputHtmlPath: join(outDir, 'pass-signoff-report.html'),
  });

  const failSignoffPath = await generateSignoffBoardHtml({
    title: 'Sturdy UI · Figma + H5/Taro Paradigm — FAIL Regression Audit',
    rawReferenceImagePath: refPngPath,
    snapshots: [failBaseSnap, failStressSnap],
    violations: failCombinedViolations,
    productionGate: failProductionGate,
    outputHtmlPath: join(outDir, 'fail-signoff-report.html'),
  });

  console.log(
    `[6/6] Generated 4-Column Single-File Signoff Boards:\n` +
      `      PASS: ${passSignoffPath}\n` +
      `      FAIL: ${failSignoffPath}\n`
  );

  // Assert paradigm invariants so CI / verifier catches any regression immediately
  if (!passProductionGate.overallPassed || passReport.finalGeometryScore !== 100) {
    throw new Error(
      `PASS paradigm failed unexpectedly! overallPassed=${passProductionGate.overallPassed}, G=${passReport.finalGeometryScore}, violations=${JSON.stringify(passReport.violations, null, 2)}`
    );
  }
  const passBaseClipped = passBaseSnap.nodes.filter((n) => n.isClipped).length;
  const passStressClipped = passStressSnap.nodes.filter((n) => n.isClipped).length;
  if (passBaseClipped !== 0 || passStressClipped !== 0) {
    throw new Error(
      `PASS host snapshots had clipped nodes! BASELINE=${passBaseClipped}, LONG_3X_STRESS=${passStressClipped}`
    );
  }
  if (taroPassAudit.summary.blockerCount !== 0) {
    throw new Error(
      `Generated Taro bundle had ${taroPassAudit.summary.blockerCount} static blockers!`
    );
  }
  if (failProductionGate.overallPassed) {
    throw new Error('FAIL paradigm unexpectedly passed the Production Gate!');
  }

  console.log('Paradigm demo completed successfully (PASS green, FAIL blocked).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
