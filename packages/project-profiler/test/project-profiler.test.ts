import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  ProjectProfileSchema,
  type DesignIntentDocument,
} from '@sturdyui/protocol';
import {
  harvestProjectProfile,
  snapColorToToken,
  snapNumericToToken,
  synthesizeDialectCode,
  transformJsxWithSourceLoc,
} from '../src/index';

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function resolveLegacyProjectRoot(): string {
  const fromPkg = resolve(process.cwd(), '../../fixtures/legacy-mini-project');
  if (existsSync(fromPkg)) return fromPkg;
  return resolve(process.cwd(), 'fixtures/legacy-mini-project');
}

function buildSampleIntentDoc(): DesignIntentDocument {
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
                    textBehavior: {
                      overflow: 'ellipsis-1-line',
                      crossAxisAlignOnWrap: 'keep-center',
                    },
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

describe('@sturdyui/project-profiler M4 verification', () => {
  it('harvests ActionCard props, usage count, real JSX snippets, and LESS tokens from legacy-mini-project', async () => {
    const legacyRoot = resolveLegacyProjectRoot();
    const profile = await harvestProjectProfile({
      projectName: 'legacy-mini-project',
      repoRoot: legacyRoot,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });

    expect(() => ProjectProfileSchema.parse(profile)).not.toThrow();

    // AST ComponentManifest checks
    const actionCard = profile.componentManifest.entries.ActionCard;
    expect(actionCard).toBeDefined();
    expect(actionCard?.exportKind).toBe('named');
    expect(actionCard?.props.title?.required).toBe(true);
    expect(actionCard?.props.title?.description).toContain('卡片主标题');
    expect(actionCard?.props.rightMetric?.required).toBe(false);
    expect(actionCard?.props.status?.defaultValueText).toBe("'normal'");
    expect(actionCard?.slots).toContain('children');
    expect(actionCard?.usageCountInRepo).toBe(2);
    expect(actionCard?.realWorldSnippets.length).toBe(2);
    expect(actionCard?.realWorldSnippets[0]).toContain('<ActionCard');

    // LESS token extraction & fuzzy CIEDE2000 + <=1px snapping checks
    expect(profile.tokenMap.syntaxKind).toBe('less-var');
    const bgSnap = snapColorToToken('#F6F7F9', profile.tokenMap);
    expect(bgSnap.matched).toBe(true);
    expect(bgSnap.mappedToken).toBe('@bg-page');
    expect(bgSnap.delta).toBeLessThanOrEqual(3.5);

    const textSnap = snapColorToToken('#20242A', profile.tokenMap);
    expect(textSnap.matched).toBe(true);
    expect(textSnap.mappedToken).toBe('@text-primary');

    const spaceSnap = snapNumericToToken(13, 'spacing', profile.tokenMap);
    expect(spaceSnap.matched).toBe(true);
    expect(spaceSnap.mappedToken).toBe('@space-md');
    expect(spaceSnap.delta).toBe(1);

    const radiusSnap = snapNumericToToken(12, 'radius', profile.tokenMap);
    expect(radiusSnap.matched).toBe(true);
    expect(radiusSnap.mappedToken).toBe('@radius-card');
  });

  it('injects data-sturdy-loc coordinates into JSX via Babel plugin while skipping Fragments', () => {
    const legacyRoot = resolveLegacyProjectRoot();
    const orderPagePath = resolve(legacyRoot, 'src/pages/OrderPage.tsx');
    const sourceCode = readFileSync(orderPagePath, 'utf8');

    const transformed = transformJsxWithSourceLoc(sourceCode, orderPagePath, {
      repoRoot: legacyRoot,
    });

    expect(transformed).toContain('data-sturdy-loc="src/pages/OrderPage.tsx:');
    expect(transformed).toContain('<ActionCard');

    // Verify Fragment skipping and preserving explicit data-sturdy-id
    const fragmentSample = `
import React, { Fragment } from 'react';
export function Demo() {
  return (
    <Fragment>
      <div data-sturdy-id="keep-me">Hello</div>
    </Fragment>
  );
}`;
    const transformedFrag = transformJsxWithSourceLoc(
      fragmentSample,
      resolve(legacyRoot, 'src/pages/Demo.tsx'),
      { repoRoot: legacyRoot }
    );
    expect(transformedFrag).toContain('<Fragment>');
    expect(transformedFrag).not.toMatch(/<Fragment[^>]*data-sturdy-loc/);
    expect(transformedFrag).toContain('data-sturdy-id="keep-me"');
    expect(transformedFrag).toContain('data-sturdy-loc="src/pages/Demo.tsx:');
  });

  it('synthesizes code across h5-react, weapp-taro, and ios-swiftui dialects with component reuse and token snapping', async () => {
    const legacyRoot = resolveLegacyProjectRoot();
    const intentDoc = buildSampleIntentDoc();

    // 1. Brownfield WeApp Taro (reuses ActionCard + snaps LESS tokens + rpx)
    const taroProfile = await harvestProjectProfile({
      projectName: 'legacy-mini-project',
      repoRoot: legacyRoot,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });
    const taroBundle = await synthesizeDialectCode(intentDoc, taroProfile);
    expect(taroBundle.dialect).toBe('weapp-taro');
    expect(taroBundle.files).toHaveLength(2);
    expect(taroBundle.files[0]?.content).toContain("import { ActionCard } from '../../src/components/ActionCard'");
    expect(taroBundle.files[0]?.content).toContain('<ActionCard');
    expect(taroBundle.files[1]?.content).toContain('@bg-page');
    expect(taroBundle.files[1]?.content).toContain('@brand-primary');
    expect(taroBundle.files[1]?.content).toContain('env(safe-area-inset-bottom)');
    expect(taroBundle.snappedTokenReport.length).toBeGreaterThan(0);

    // 2. Greenfield H5 React (emits 4-state headless view states + elastic CSS)
    const h5Profile = ProjectProfileSchema.parse({
      ...taroProfile,
      mode: 'greenfield',
      targetDialect: 'h5-react',
      componentManifest: { ...taroProfile.componentManifest, entries: {} },
    });
    const h5Bundle = await synthesizeDialectCode(intentDoc, h5Profile);
    expect(h5Bundle.dialect).toBe('h5-react');
    expect(h5Bundle.files[0]?.content).toContain("ViewState = 'loading' | 'empty' | 'error' | 'ready'");
    expect(h5Bundle.files[0]?.content).toContain('data-sturdy-id="merchant-title"');
    expect(h5Bundle.files[1]?.content).toContain('-webkit-line-clamp: 2');
    expect(h5Bundle.files[1]?.content).toContain('min-width: 44px');

    // 3. iOS SwiftUI (VStack/HStack/Spacer/layoutPriority/safeAreaInset)
    const swiftProfile = ProjectProfileSchema.parse({
      ...taroProfile,
      targetDialect: 'ios-swiftui',
    });
    const swiftBundle = await synthesizeDialectCode(intentDoc, swiftProfile);
    expect(swiftBundle.dialect).toBe('ios-swiftui');
    expect(swiftBundle.files[0]?.relativePath).toMatch(/\.swift$/);
    expect(swiftBundle.files[0]?.content).toContain('import SwiftUI');
    expect(swiftBundle.files[0]?.content).toContain('Spacer(');
    expect(swiftBundle.files[0]?.content).toContain('.layoutPriority(1)');
    expect(swiftBundle.files[0]?.content).toContain('.safeAreaInset(edge: .bottom)');
    expect(swiftBundle.files[0]?.content).toContain('.frame(minWidth: 44, minHeight: 44)');
  });

  it('expands styleGlobs for LESS/CSS/SCSS/Tailwind configs and emits valid CSS for tailwind-class token maps', async () => {
    const legacyRoot = resolveLegacyProjectRoot();
    // Glob expansion check on legacy-mini-project
    const globProfile = await harvestProjectProfile({
      projectName: 'legacy-glob-check',
      repoRoot: legacyRoot,
      mode: 'brownfield',
      targetDialect: 'h5-react',
      styleGlobs: ['src/styles/**/*.less'],
    });
    expect(globProfile.tokenMap.tokens.length).toBeGreaterThanOrEqual(8);

    // Tailwind config + SCSS + CSS token harvesting & valid CSS emission
    const twRepo = createTempDir('sturdyui-m4-tailwind-');
    writeFileSync(
      join(twRepo, 'tailwind.config.js'),
      `module.exports = {
  theme: {
    extend: {
      colors: { brand: '#1677ff', surface: '#ffffff', canvas: '#f7f8fa' },
      spacing: { md: '12px', lg: '16px' },
      borderRadius: { card: '12px' },
    },
  },
};`,
      'utf8'
    );

    const twProfile = await harvestProjectProfile({
      projectName: 'tw-app',
      repoRoot: twRepo,
      mode: 'greenfield',
      targetDialect: 'h5-react',
      styleGlobs: ['tailwind.config.*'],
    });
    expect(twProfile.tokenMap.syntaxKind).toBe('tailwind-class');
    expect(twProfile.tokenMap.tokens.some((t) => t.tokenName === 'color-brand')).toBe(true);

    const twBundle = await synthesizeDialectCode(buildSampleIntentDoc(), twProfile);
    const cssFile = twBundle.files[1]?.content ?? '';
    // CSS must contain valid resolved hex/px values, never invalid `color-brand` or `space-md`
    expect(cssFile).not.toContain('background-color: color-');
    expect(cssFile).not.toContain('gap: space-');
    expect(cssFile).toContain('#1677FF');
    expect(twBundle.snappedTokenReport.some((r) => r.mappedToken === 'color-brand')).toBe(true);
  });

  it('harvests Vue 3 SFC components (defineProps/withDefaults, slots) and nested <template> page usages', async () => {
    const vueRepo = createTempDir('sturdyui-vue3-sfc-');
    mkdirSync(join(vueRepo, 'src/components'), { recursive: true });
    mkdirSync(join(vueRepo, 'src/pages/home'), { recursive: true });
    mkdirSync(join(vueRepo, 'src/styles'), { recursive: true });

    writeFileSync(
      join(vueRepo, 'src/styles/tokens.scss'),
      `$color-brand-primary: #254382;\n$color-neutral-page: #f8f8f8;\n$radius-card: 16px;\n`,
      'utf8'
    );

    writeFileSync(
      join(vueRepo, 'src/components/CopyRow.vue'),
      `<template>
  <view class="copy-row">
    <text>{{ label }}</text>
    <slot name="suffix" />
  </view>
</template>
<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label: string;
    value: string;
    copyable?: boolean;
  }>(),
  { copyable: true }
);
</script>
`,
      'utf8'
    );

    writeFileSync(
      join(vueRepo, 'src/components/AppCard.vue'),
      `<template>
  <view class="card"><slot /></view>
</template>
<script setup lang="ts">
interface CardProps {
  flush?: boolean;
}
defineProps<CardProps>();
</script>
`,
      'utf8'
    );

    writeFileSync(
      join(vueRepo, 'src/pages/home/index.vue'),
      `<template>
  <view class="page">
    <template v-if="ready">
      <AppCard flush>
        <CopyRow label="收款账户" value="成都新希望金融信息有限公司" />
      </AppCard>
    </template>
    <template v-else>
      <AppCard>未登录</AppCard>
    </template>
  </view>
</template>
<script setup lang="ts">
const ready = true;
</script>
`,
      'utf8'
    );

    const profile = await harvestProjectProfile({
      projectName: 'vue3-taro-app',
      repoRoot: vueRepo,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });

    expect(profile.tokenMap.syntaxKind).toBe('scss-var');
    expect(profile.tokenMap.tokens.some((t) => t.tokenName === '$color-brand-primary')).toBe(true);

    const copyRow = profile.componentManifest.entries['CopyRow'];
    expect(copyRow).toBeDefined();
    expect(copyRow?.importPath).toBe('src/components/CopyRow.vue');
    expect(copyRow?.exportKind).toBe('default');
    expect(copyRow?.props['label']?.required).toBe(true);
    expect(copyRow?.props['copyable']?.required).toBe(false);
    expect(copyRow?.props['copyable']?.defaultValueText).toBe('true');
    expect(copyRow?.slots).toContain('suffix');
    expect(copyRow?.usageCountInRepo).toBe(1);
    expect(copyRow?.realWorldSnippets[0]).toContain('<CopyRow');

    const appCard = profile.componentManifest.entries['AppCard'];
    expect(appCard).toBeDefined();
    expect(appCard?.props['flush']?.required).toBe(false);
    expect(appCard?.slots).toContain('default');
    // Both nested <template v-if> and <template v-else> occurrences must be counted!
    expect(appCard?.usageCountInRepo).toBe(2);

    // Additional Vue 3 edge cases: dual <script> + <script setup>, runtime defineProps({...}) & [...],
    // defineProps<TypeAlias>(), kebab-case <copy-row />, self-closing tag before paired tag,
    // HTML comments, and '</template>' literal inside <script>
    writeFileSync(
      join(vueRepo, 'src/components/DualScriptBadge.vue'),
      `<template><view>{{ id }}</view></template>
<script lang="ts">
export interface DualProps { id: string; tone?: string; }
</script>
<script setup lang="ts">
defineProps<DualProps>();
</script>
`,
      'utf8'
    );
    writeFileSync(
      join(vueRepo, 'src/components/RuntimeObjTag.vue'),
      `<template><view>{{ count }}</view></template>
<script setup lang="ts">
defineProps({ count: { type: Number, required: true, default: 0 }, label: String });
</script>
`,
      'utf8'
    );
    writeFileSync(
      join(vueRepo, 'src/components/RuntimeArrChip.vue'),
      `<template><view>{{ code }}</view></template>
<script setup lang="ts">
defineProps(['code', 'active']);
</script>
`,
      'utf8'
    );
    writeFileSync(
      join(vueRepo, 'src/components/AliasPill.vue'),
      `<template><view>{{ title }}</view></template>
<script setup lang="ts">
type PillProps = { title: string; compact?: boolean };
defineProps<PillProps>();
</script>
`,
      'utf8'
    );
    writeFileSync(
      join(vueRepo, 'src/pages/home/edge.vue'),
      `<template>
  <view>
    <!-- <DualScriptBadge id="commented" /> -->
    <DualScriptBadge id="first" />
    <text>middle</text>
    <DualScriptBadge id="second">Body</DualScriptBadge>
    <copy-row label="开户行" value="工行" />
  </view>
</template>
<script setup lang="ts">
const fakeEnd = '</template>';
</script>
`,
      'utf8'
    );

    const edgeProfile = await harvestProjectProfile({
      projectName: 'vue3-edge-app',
      repoRoot: vueRepo,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });

    const dual = edgeProfile.componentManifest.entries['DualScriptBadge'];
    expect(dual?.props['id']?.required).toBe(true);
    expect(dual?.props['tone']?.required).toBe(false);
    // Commented occurrence ignored; self-closing first tag snippet NOT corrupted with sibling/second tag
    expect(dual?.usageCountInRepo).toBe(2);
    expect(dual?.realWorldSnippets[0]).toBe('<DualScriptBadge id="first" />');
    expect(dual?.realWorldSnippets[1]).toBe('<DualScriptBadge id="second">Body</DualScriptBadge>');

    const runtimeObj = edgeProfile.componentManifest.entries['RuntimeObjTag'];
    expect(runtimeObj?.props['count']).toMatchObject({
      typeText: 'Number',
      required: true,
      defaultValueText: '0',
    });
    expect(runtimeObj?.props['label']?.typeText).toBe('String');

    const runtimeArr = edgeProfile.componentManifest.entries['RuntimeArrChip'];
    expect(Object.keys(runtimeArr?.props ?? {})).toEqual(['code', 'active']);

    const aliasPill = edgeProfile.componentManifest.entries['AliasPill'];
    expect(aliasPill?.props['title']?.required).toBe(true);
    expect(aliasPill?.props['compact']?.required).toBe(false);

    // Kebab-case <copy-row /> increments CopyRow usage count from 1 -> 2
    expect(edgeProfile.componentManifest.entries['CopyRow']?.usageCountInRepo).toBe(2);
  });
});
