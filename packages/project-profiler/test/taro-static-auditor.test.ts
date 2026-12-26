import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  ProjectProfileSchema,
  ProjectTokenMapSchema,
  TaroStaticAuditSummarySchema,
  type DesignIntentDocument,
} from '@sturdyui/protocol';
import {
  auditTaroCompatibility,
  harvestProjectProfile,
  synthesizeDialectCode,
} from '../src/index';

function resolveLegacyProjectRoot(): string {
  const fromPkg = resolve(process.cwd(), '../../fixtures/legacy-mini-project');
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures/legacy-mini-project');
}

function buildOrderIntentDoc(): DesignIntentDocument {
  return DesignIntentDocumentSchema.parse({
    irVersion: '1.0.0',
    sourceMeta: {
      sourceType: 'figma',
      rawReferenceImagePath: 'fixtures/designs/sample-order-detail-ref.png',
      referenceViewportPt: { width: 375, height: 812 },
      quantizeMode: 'strict-system',
    },
    designLanguage: {
      spacingGridUnitPt: 4,
      palette: {
        bgPrimary: '#F6F7F9',
        surfaceCard: '#FFFFFF',
        brandAccent: '#1677FF',
        textPrimary: '#1F2329',
      },
      cornerRadiusScalePt: [8, 12],
      typographyScale: [
        { role: 'heading', fontSizePt: 16, fontWeight: 600, lineHeightRatio: 1.4 },
      ],
    },
    assets: {},
    rootNode: {
      id: 'page-1',
      name: 'OrderRepaymentDetail',
      semanticRole: 'page-root',
      referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
      layout: {
        mode: 'flex-col',
        gapPt: 12,
        paddingPt: [0, 0, 84, 0],
        justify: 'start',
        align: 'stretch',
      },
      style: { fillTokenOrHex: '#F6F7F9' },
      elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
      children: [
        {
          id: 'card-plan',
          name: 'InstallmentCard',
          semanticRole: 'section-card',
          referenceBoxPt: { x: 16, y: 100, width: 343, height: 116 },
          layout: {
            mode: 'flex-col',
            gapPt: 12,
            paddingPt: [16, 16, 16, 16],
            justify: 'start',
            align: 'stretch',
          },
          style: {
            fillTokenOrHex: '#FEFEFE',
            cornerRadiusPt: [12, 12, 12, 12],
          },
          elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
          children: [
            {
              id: 'row-header',
              name: 'MerchantRow',
              semanticRole: 'list-row',
              referenceBoxPt: { x: 32, y: 116, width: 311, height: 24 },
              layout: {
                mode: 'flex-row',
                gapPt: 8,
                paddingPt: [0, 0, 0, 0],
                justify: 'space-between',
                align: 'center',
              },
              style: {},
              elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
              children: [
                {
                  id: 'merchant-title',
                  name: 'MerchantName',
                  semanticRole: 'text-heading',
                  referenceBoxPt: { x: 32, y: 116, width: 168, height: 22 },
                  layout: {
                    mode: 'flex-col',
                    gapPt: 0,
                    paddingPt: [0, 0, 0, 0],
                    justify: 'start',
                    align: 'stretch',
                  },
                  style: {
                    textColorTokenOrHex: '#20242A',
                    typography: {
                      fontSizePt: 15,
                      fontWeight: 600,
                      lineHeightPt: 21,
                      textAlign: 'left',
                      sampleText: '优选分期消费账单 (第3/12期)',
                    },
                  },
                  elasticUX: createDefaultElasticUX({
                    widthPolicy: 'fill-available',
                    shrinkPriority: 2,
                    textBehavior: {
                      overflow: 'clamp-2-lines',
                      crossAxisAlignOnWrap: 'keep-top',
                    },
                  }),
                  children: [],
                },
                {
                  id: 'amount-badge',
                  name: 'DueAmount',
                  semanticRole: 'price-metric',
                  referenceBoxPt: { x: 265, y: 116, width: 78, height: 22 },
                  layout: {
                    mode: 'flex-col',
                    gapPt: 0,
                    paddingPt: [0, 0, 0, 0],
                    justify: 'start',
                    align: 'stretch',
                  },
                  style: {
                    textColorTokenOrHex: '#1677FF',
                    typography: {
                      fontSizePt: 16,
                      fontWeight: 700,
                      lineHeightPt: 22,
                      textAlign: 'right',
                      sampleText: '¥ 1,280.00',
                    },
                  },
                  elasticUX: createDefaultElasticUX({
                    widthPolicy: 'hug-content',
                    shrinkPriority: 0,
                  }),
                  children: [],
                },
              ],
            },
          ],
        },
        {
          id: 'bottom-bar',
          name: 'BottomSubmitFooter',
          semanticRole: 'sticky-footer',
          referenceBoxPt: { x: 0, y: 744, width: 375, height: 68 },
          layout: {
            mode: 'flex-row',
            gapPt: 12,
            paddingPt: [12, 16, 12, 16],
            justify: 'space-between',
            align: 'center',
          },
          style: { fillTokenOrHex: '#FFFFFF' },
          elasticUX: createDefaultElasticUX({
            widthPolicy: 'fill-available',
            pinning: 'fixed-bottom',
            safeAreaEdges: ['bottom'],
          }),
          children: [
            {
              id: 'btn-pay',
              name: 'PrimaryPayButton',
              semanticRole: 'action-button',
              referenceBoxPt: { x: 16, y: 756, width: 343, height: 44 },
              layout: {
                mode: 'flex-row',
                gapPt: 0,
                paddingPt: [0, 0, 0, 0],
                justify: 'center',
                align: 'center',
              },
              style: { fillTokenOrHex: '#1677FF', cornerRadiusPt: [8, 8, 8, 8] },
              elasticUX: createDefaultElasticUX({
                widthPolicy: 'fill-available',
                heightPolicy: 'fixed-pt',
                minTouchTargetPt: { width: 44, height: 44 },
              }),
              children: [
                {
                  id: 'btn-pay-label',
                  name: 'ButtonLabel',
                  semanticRole: 'text-heading',
                  referenceBoxPt: { x: 148, y: 767, width: 80, height: 22 },
                  layout: {
                    mode: 'flex-col',
                    gapPt: 0,
                    paddingPt: [0, 0, 0, 0],
                    justify: 'start',
                    align: 'stretch',
                  },
                  style: {
                    textColorTokenOrHex: '#FFFFFF',
                    typography: {
                      fontSizePt: 16,
                      fontWeight: 600,
                      lineHeightPt: 22,
                      textAlign: 'center',
                      sampleText: '立即还款',
                    },
                  },
                  elasticUX: createDefaultElasticUX({
                    widthPolicy: 'hug-content',
                    shrinkPriority: 0,
                  }),
                  children: [],
                },
              ],
            },
          ],
        },
      ],
    },
  });
}

describe('@sturdyui/project-profiler Taro static compatibility auditor & codegen polish', () => {
  it('detects wildcard selectors, sibling combinators, missing safe-area, missing Button::after reset, row flex overflow, unsnapped hex, and virtualHost', () => {
    const tokenMap = ProjectTokenMapSchema.parse({
      syntaxKind: 'less-var',
      tokens: [
        {
          tokenName: '@brand-primary',
          rawValue: '#1677ff',
          category: 'color',
          normalizedHex: '#1677FF',
        },
        {
          tokenName: '@text-primary',
          rawValue: '#1f2329',
          category: 'color',
          normalizedHex: '#1F2329',
        },
      ],
    });

    const badFiles = [
      {
        relativePath: 'src/components/BadOrderCard.tsx',
        content: `import React from 'react';
import { View, Text, Button } from '@tarojs/components';
import './BadOrderCard.less';

export const BadOrderCard: React.FC = () => (
  <View className="row-wrap">
    <Text className="row-title">超长标题测试</Text>
    <Button className="submit-btn">立即支付</Button>
  </View>
);
`,
      },
      {
        relativePath: 'src/components/BadOrderCard.less',
        content: `@brand-primary: #1677ff;
* {
  box-sizing: border-box;
}
.tag ~ .tag {
  margin-left: 8rpx;
}
.safe-attr[data-kind*="vip"][data-tags~="gold"] {
  opacity: 1;
}
.footer-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx;
}
.row-wrap {
  display: flex;
  flex-direction: row;
}
.row-title {
  flex: 1;
  color: #20242A;
}
.submit-btn {
  background-color: #1677FE;
}
`,
      },
    ];

    const result = auditTaroCompatibility(badFiles, {
      tokenMap,
      checkVirtualHost: true,
    });

    expect(() => TaroStaticAuditSummarySchema.parse(result.summary)).not.toThrow();
    expect(result.summary.filesScanned).toBe(2);
    expect(result.summary.passed).toBe(false);
    // 3 blockers: wildcard '*', general sibling '~', fixed bottom bar missing safe-area
    expect(result.summary.blockerCount).toBe(3);

    const messages = result.violations.map((v) => `${v.severity}:${v.measuredValue}`);
    expect(result.violations.every((v) => v.ruleId === 'TARO_STATIC_INCOMPATIBLE')).toBe(true);

    // Blockers
    expect(messages.some((m) => m.startsWith('blocker:') && m.includes('wildcard'))).toBe(true);
    expect(messages.some((m) => m.startsWith('blocker:') && m.includes('sibling'))).toBe(true);
    expect(
      messages.some((m) => m.startsWith('blocker:') && m.includes('env(safe-area-inset-bottom)'))
    ).toBe(true);

    // Attribute selectors [*=] and [~=] must NOT trigger false positives
    expect(result.violations.some((v) => v.selector?.includes('safe-attr'))).toBe(false);

    // Warnings: Button::after reset, flex: 1 without min-width: 0, 2 unsnapped hex colors, virtualHost
    expect(messages.some((m) => m.startsWith('warning:') && m.includes('::after'))).toBe(true);
    expect(messages.some((m) => m.startsWith('warning:') && m.includes('min-width: 0'))).toBe(
      true
    );
    expect(messages.some((m) => m.startsWith('warning:') && m.includes('#1677FE'))).toBe(true);
    expect(messages.some((m) => m.startsWith('warning:') && m.includes('#20242A'))).toBe(true);
    expect(messages.some((m) => m.startsWith('warning:') && m.includes('virtualHost'))).toBe(true);
    // Variable definition `@brand-primary: #1677ff;` must NOT trigger unsnapped color warning
    expect(result.violations.some((v) => v.measuredValue.includes('#1677ff'))).toBe(false);

    // Opt-in behavior: without checkVirtualHost, virtualHost warning is not emitted
    const withoutVh = auditTaroCompatibility(badFiles, { tokenMap });
    expect(withoutVh.violations.some((v) => v.measuredValue.includes('virtualHost'))).toBe(false);
  });

  it('passes auditTaroCompatibility with 0 blockers and 0 warnings on freshly synthesized weapp-taro code', async () => {
    const legacyRoot = resolveLegacyProjectRoot();
    const taroProfile = await harvestProjectProfile({
      projectName: 'legacy-mini-project',
      repoRoot: legacyRoot,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });

    const taroBundle = await synthesizeDialectCode(buildOrderIntentDoc(), taroProfile);
    const tsxFile = taroBundle.files.find((f) => f.relativePath.endsWith('.tsx'))!;
    const styleFile = taroBundle.files.find((f) => /\.(css|less|scss)$/.test(f.relativePath))!;

    expect(tsxFile.content).toContain(
      '// @sturdyui-taro-note: ensure virtualHost: true in custom components'
    );
    expect(tsxFile.content).toContain('data-sturdy-opaque="true"');
    expect(styleFile.content).toMatch(/\.sturdy-btn-pay::after\s*\{\s*border:\s*none;\s*\}/);

    const audit = auditTaroCompatibility(taroBundle.files, {
      tokenMap: taroProfile.tokenMap,
      checkVirtualHost: true,
    });

    expect(() => TaroStaticAuditSummarySchema.parse(audit.summary)).not.toThrow();
    expect(audit.summary.passed).toBe(true);
    expect(audit.summary.blockerCount).toBe(0);
    expect(audit.summary.issueCount).toBe(0);
    expect(audit.violations).toHaveLength(0);
  });

  it('emits snapped ±1px numeric token values for tailwind-class token maps in both px and rpx', async () => {
    const intentDoc = DesignIntentDocumentSchema.parse({
      irVersion: '1.0.0',
      sourceMeta: {
        sourceType: 'figma',
        rawReferenceImagePath: 'ref.png',
        referenceViewportPt: { width: 375, height: 812 },
        quantizeMode: 'strict-system',
      },
      designLanguage: {
        spacingGridUnitPt: 4,
        palette: { bgPrimary: '#FFFFFF' },
        cornerRadiusScalePt: [12],
        typographyScale: [{ role: 'body', fontSizePt: 16, fontWeight: 500, lineHeightRatio: 1.4 }],
      },
      assets: {},
      rootNode: {
        id: 'snap-card',
        name: 'SnapCard',
        semanticRole: 'section-card',
        referenceBoxPt: { x: 0, y: 0, width: 343, height: 100 },
        layout: {
          mode: 'flex-col',
          gapPt: 13, // +1px from space-md (12px)
          paddingPt: [13, 13, 13, 13],
          justify: 'start',
          align: 'stretch',
        },
        style: {
          fillTokenOrHex: '#FFFFFF',
          cornerRadiusPt: [11, 11, 11, 11], // -1px from rounded-card (12px)
        },
        elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
        children: [
          {
            id: 'snap-title',
            name: 'SnapTitle',
            semanticRole: 'text-body',
            referenceBoxPt: { x: 12, y: 12, width: 200, height: 22 },
            layout: {
              mode: 'flex-col',
              gapPt: 0,
              paddingPt: [0, 0, 0, 0],
              justify: 'start',
              align: 'stretch',
            },
            style: {
              textColorTokenOrHex: '#1F2329',
              typography: {
                fontSizePt: 15, // -1px from text-base (16px)
                fontWeight: 500,
                lineHeightPt: 22,
                textAlign: 'left',
                sampleText: 'Snapped Numeric Token Check',
              },
            },
            elasticUX: createDefaultElasticUX(),
            children: [],
          },
        ],
      },
    });

    const baseProfile = {
      projectName: 'tw-snap-test',
      mode: 'greenfield' as const,
      repoRoot: '/tmp/tw-snap-test',
      componentManifest: {
        version: '1.0.0' as const,
        generatedAtIso: '2026-12-23T00:00:00.000Z',
        entries: {},
      },
      tokenMap: {
        syntaxKind: 'tailwind-class' as const,
        tokens: [
          { tokenName: 'space-md', rawValue: '12px', category: 'spacing' as const, numericPtValue: 12 },
          { tokenName: 'rounded-card', rawValue: '12px', category: 'radius' as const, numericPtValue: 12 },
          { tokenName: 'text-base', rawValue: '16px', category: 'font-size' as const, numericPtValue: 16 },
        ],
      },
    };

    const h5Bundle = await synthesizeDialectCode(
      intentDoc,
      ProjectProfileSchema.parse({ ...baseProfile, targetDialect: 'h5-react' })
    );
    const h5Css = h5Bundle.files[1]?.content ?? '';
    expect(h5Css).toContain('gap: 12px;');
    expect(h5Css).toContain('padding: 12px 12px 12px 12px;');
    expect(h5Css).toContain('border-radius: 12px;');
    expect(h5Css).toContain('font-size: 16px;');
    expect(h5Css).not.toContain('gap: 13px;');
    expect(h5Css).not.toContain('border-radius: 11px;');
    expect(h5Css).not.toContain('font-size: 15px;');

    const taroBundle = await synthesizeDialectCode(
      intentDoc,
      ProjectProfileSchema.parse({ ...baseProfile, targetDialect: 'weapp-taro' })
    );
    const taroCss = taroBundle.files[1]?.content ?? '';
    expect(taroCss).toContain('gap: 24rpx;');
    expect(taroCss).toContain('padding: 24rpx 24rpx 24rpx 24rpx;');
    expect(taroCss).toContain('border-radius: 24rpx;');
    expect(taroCss).toContain('font-size: 32rpx;');
    expect(taroCss).not.toContain('gap: 26rpx;');
    expect(taroCss).not.toContain('border-radius: 22rpx;');
    expect(taroCss).not.toContain('font-size: 30rpx;');
  });

  it('handles CSS Modules, arrow-function JSX props, and LESS/SCSS selector interpolation accurately via AST', () => {
    const cssModuleBadFiles = [
      {
        relativePath: 'src/pages/PayPage/index.tsx',
        content: `import React from 'react';
import { View, Text, Button } from '@tarojs/components';
import styles from './index.less';

export const PayPage: React.FC = () => (
  <View className={styles.rowWrap}>
    <Text className={styles.fluidTitle}>账单标题</Text>
    <Button onClick={() => console.log('pay')} className={styles.payBtn}>确认支付</Button>
  </View>
);
`,
      },
      {
        relativePath: 'src/pages/PayPage/index.less',
        content: `@prefix: pay;
.@{prefix}-header {
  padding: 16rpx;
}
.divider::after {
  border: none;
}
.rowWrap {
  display: flex;
  flex-direction: row;
}
.fluidTitle {
  flex: 1;
}
.payBtn {
  background: #1677ff;
}
* {
  margin: 0;
}
`,
      },
    ];

    const badAudit = auditTaroCompatibility(cssModuleBadFiles);
    expect(badAudit.summary.passed).toBe(false);
    // Unrelated `.divider::after { border: none }` MUST NOT silence missing `.payBtn::after` reset!
    expect(
      badAudit.violations.some(
        (v) => v.selector === '.payBtn' && v.measuredValue.includes('::after')
      )
    ).toBe(true);
    // CSS Module flex child missing min-width: 0 MUST be caught
    expect(
      badAudit.violations.some(
        (v) => v.selector === '.fluidTitle' && v.measuredValue.includes('min-width: 0')
      )
    ).toBe(true);
    // Wildcard '*' AFTER LESS `@{prefix}` interpolation block MUST still be caught as blocker
    expect(
      badAudit.violations.some(
        (v) => v.severity === 'blocker' && v.measuredValue.includes('wildcard')
      )
    ).toBe(true);

    // Once `.payBtn::after { border: none }`, `min-width: 0`, and wildcard removal are applied -> passes cleanly
    const fixedFiles = [
      cssModuleBadFiles[0]!,
      {
        relativePath: 'src/pages/PayPage/index.less',
        content: `@prefix: pay;
.@{prefix}-header {
  padding: 16rpx;
}
.rowWrap {
  display: flex;
  flex-direction: row;
}
.fluidTitle {
  flex: 1;
  min-width: 0;
}
.payBtn {
  background: #1677ff;
}
.payBtn::after {
  border: none;
}
`,
      },
    ];
    const fixedAudit = auditTaroCompatibility(fixedFiles);
    expect(fixedAudit.summary.passed).toBe(true);
    expect(fixedAudit.summary.issueCount).toBe(0);

    // Additional AST expressions (computed styles['pay-btn'], template literal, cx(props.isActive && ...))
    // and SCSS #{$prefix} interpolation starting directly after blank lines (exact line number check)
    const scssAndExprFiles = [
      {
        relativePath: 'src/pages/ScssPage/index.tsx',
        content: `import React from 'react';
import { View, Button } from '@tarojs/components';
import styles from './index.module.scss';

export const ScssPage: React.FC<{ isActive: boolean }> = (props) => (
  <View className={\`\${styles['row-wrap']} base\`}>
    <Button className={cx(props.isActive && styles['pay-btn'])}>提交</Button>
  </View>
);
`,
      },
      {
        relativePath: 'src/pages/ScssPage/index.module.scss',
        content: `$prefix: pay;


#{$prefix}-wrap {
  padding: 12rpx;
}
.isActive {
  flex: 1;
}
.row-wrap {
  display: flex;
  flex-direction: row;
}
.pay-btn {
  background: #1677ff;
}
.pay-btn::after {
  border: none;
}
`,
      },
    ];
    const scssAudit = auditTaroCompatibility(scssAndExprFiles);
    // `props.isActive` guard on `&&` left side must NOT be treated as a child flex class,
    // `styles['pay-btn']` matches `.pay-btn::after`, and SCSS `#{$prefix}` parses cleanly.
    expect(scssAudit.summary.passed).toBe(true);
    expect(scssAudit.summary.issueCount).toBe(0);

    // Verify selector starting directly with SCSS #{$prefix} after blank lines reports exact line 4
    const scssBadLineAudit = auditTaroCompatibility([
      {
        relativePath: 'src/pages/ScssLine/index.scss',
        content: `$prefix: card;


#{$prefix} > * {
  margin: 0;
}
`,
      },
    ]);
    const wildcardHit = scssBadLineAudit.violations.find((v) =>
      v.measuredValue.includes('wildcard')
    );
    expect(wildcardHit?.sourceLoc).toBe('src/pages/ScssLine/index.scss:4');
  });

  it('audits embedded <style lang="scss"> and <template> blocks inside Taro Vue 3 .vue SFCs with exact line numbers', () => {
    const tokenMap = ProjectTokenMapSchema.parse({
      syntaxKind: 'scss-var',
      tokens: [
        {
          tokenName: '$color-brand-primary',
          rawValue: '#254382',
          category: 'color',
          normalizedHex: '#254382',
        },
      ],
    });

    const badVueFiles = [
      {
        relativePath: 'src/pages/Home/index.vue',
        content: `<template>
  <view class="tiles">
    <text class="tiles__item">借据详情</text>
    <button class="call-btn" :class="{ 'call-btn--active': isActive }">拨打</button>
  </view>
</template>
<script setup lang="ts">
const isActive = true;
</script>
<style lang="scss">
* {
  box-sizing: border-box;
}
.tiles {
  display: flex;
  gap: 24px;
  &__item {
    flex: 1;
    color: #254382;
  }
}
.call-btn {
  background: #254382;
}
</style>
`,
      },
    ];

    const badAudit = auditTaroCompatibility(badVueFiles, { tokenMap });
    expect(badAudit.summary.passed).toBe(false);
    expect(badAudit.summary.blockerCount).toBe(1);

    // Wildcard '*' on line 11 of index.vue must report exact line 11
    const vueWildcard = badAudit.violations.find((v) =>
      v.measuredValue.includes('wildcard')
    );
    expect(vueWildcard?.sourceLoc).toBe('src/pages/Home/index.vue:11');

    // Implicit flex row (`display: flex` without flex-direction) + BEM `&__item` with `flex: 1` missing `min-width: 0`
    expect(
      badAudit.violations.some(
        (v) =>
          v.selector === '.tiles__item' &&
          v.measuredValue.includes('min-width: 0')
      )
    ).toBe(true);

    // Hardcoded hex matching $color-brand-primary inside <style lang="scss">
    expect(
      badAudit.violations.some(
        (v) =>
          v.measuredValue.includes('#254382') &&
          v.suggestedFixHint.includes('$color-brand-primary')
      )
    ).toBe(true);

    // Lowercase `<button>` inside Vue `<template>` without `::after` reset
    expect(
      badAudit.violations.some(
        (v) =>
          v.sourceLoc === 'src/pages/Home/index.vue:4' &&
          v.measuredValue.includes('::after')
      )
    ).toBe(true);

    // Clean compliant Vue 3 SFC passes with 0 blockers & 0 warnings
    const cleanVueFiles = [
      {
        relativePath: 'src/pages/Home/index.vue',
        content: `<template>
  <view class="tiles">
    <text class="tiles__item">借据详情</text>
    <button class="call-btn">拨打</button>
  </view>
</template>
<style lang="scss">
.tiles {
  display: flex;
  gap: 24px;
  &__item {
    flex: 1;
    min-width: 0;
    color: $color-brand-primary;
  }
}
.call-btn {
  background: $color-brand-primary;
  &::after {
    border: none;
  }
}
</style>
`,
      },
    ];
    const cleanAudit = auditTaroCompatibility(cleanVueFiles, { tokenMap });
    expect(cleanAudit.summary.passed).toBe(true);
    expect(cleanAudit.summary.issueCount).toBe(0);

    // Self-closing Vue tags, HTML comments, dynamic :class, mask-image exclusion,
    // </template> string inside <script>, and multiple <style> blocks (less + scss)
    const edgeTokenMap = ProjectTokenMapSchema.parse({
      syntaxKind: 'scss-var',
      tokens: [
        {
          tokenName: '$color-text-primary',
          rawValue: '#000000',
          category: 'color',
          normalizedHex: '#000000',
        },
      ],
    });

    const edgeVueAudit = auditTaroCompatibility(
      [
        {
          relativePath: 'src/pages/Edge/index.vue',
          content: `<template>
  <view class="page">
    <!-- <button class="commented-btn">Ignored</button> -->
    <view class="row">
      <image class="avatar" :src="avatarUrl" />
      <text class="fluid-title">标题</text>
      <text :class="['dyn-flex-child']">动态类</text>
    </view>
    <view class="head-row">
      <view class="accent-bar" />
    </view>
    <view class="col-body">正常纵向子项</view>
    <button :class="{ 'dyn-reset-btn': isActive }">动态重置按钮</button>
  </view>
</template>
<script setup lang="ts">
const marker = '</template>';
const avatarUrl = '';
const isActive = true;
</script>
<style lang="less">
.page {
  display: flex;
  flex-direction: column;
}
.hero-bg {
  mask-image: linear-gradient(180deg, #000 0%, transparent 100%);
  -webkit-mask-image: linear-gradient(180deg, #000 0%, transparent 100%);
}
</style>
<style lang="scss">
.row, .head-row {
  display: flex;
}
.fluid-title {
  flex: 1;
}
.dyn-flex-child {
  flex: 1;
}
.col-body {
  flex: 1;
}
.dyn-reset-btn::after {
  border: none;
}
</style>
`,
        },
      ],
      { tokenMap: edgeTokenMap }
    );

    // 1. Self-closing <image ... /> does NOT break parent tracking -> .fluid-title caught!
    expect(
      edgeVueAudit.violations.some(
        (v) => v.selector === '.fluid-title' && v.measuredValue.includes('min-width: 0')
      )
    ).toBe(true);
    // 2. Dynamic :class="['dyn-flex-child']" is extracted & caught inside flex row!
    expect(
      edgeVueAudit.violations.some(
        (v) => v.selector === '.dyn-flex-child' && v.measuredValue.includes('min-width: 0')
      )
    ).toBe(true);
    // 3. Self-closing <view class="accent-bar" /> inside .head-row does NOT leak .head-row onto .col-body!
    expect(
      edgeVueAudit.violations.some((v) => v.selector === '.col-body')
    ).toBe(false);
    // 4. Commented-out <button class="commented-btn"> produces ZERO ::after warning,
    //    AND <button :class="{ 'dyn-reset-btn': isActive }"> matches .dyn-reset-btn::after!
    expect(
      edgeVueAudit.violations.some((v) => v.measuredValue.includes('::after'))
    ).toBe(false);
    // 5. #000 in mask-image / -webkit-mask-image is NOT flagged as hardcoded text color!
    expect(
      edgeVueAudit.violations.some((v) => v.measuredValue.includes('#000'))
    ).toBe(false);
  });
});
