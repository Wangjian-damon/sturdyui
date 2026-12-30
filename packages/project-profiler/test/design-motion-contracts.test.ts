import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
} from '@sturdyui/protocol';
import {
  auditMotionCraft,
  auditTaroCompatibility,
  createDefaultMotionContract,
  discoverProjectContracts,
  getDefaultMotionPresetForArchetype,
  harvestProjectProfile,
  inferDesignArchetypeFromBrief,
  parseDesignMarkdown,
  parseMotionMarkdown,
  renderDesignMarkdown,
  renderMotionMarkdown,
  synthesizeDesignContract,
  synthesizeDialectCode,
  writeProjectDesignContracts,
} from '../src/index';

const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function resolveLegacyFixture(): string {
  const fromPkg = resolve(process.cwd(), '../../fixtures/legacy-mini-project');
  return existsSync(fromPkg)
    ? fromPkg
    : resolve(process.cwd(), 'fixtures/legacy-mini-project');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/project-profiler DESIGN.md & MOTION.md contracts', () => {
  it('synthesizes a locked DESIGN.md from brownfield profile + intent docs, round-trips cleanly, and preserves ## Variants', async () => {
    const profile = await harvestProjectProfile({
      projectName: 'legacy-mini-project',
      repoRoot: resolveLegacyFixture(),
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });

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
        palette: {
          bgPrimary: '#F7F8FA',
          surfaceCard: '#FFFFFF',
          brandAccent: '#1677FF',
          textPrimary: '#1F2329',
        },
        cornerRadiusScalePt: [4, 8, 12],
        typographyScale: [
          { role: 'heading', fontSizePt: 18, fontWeight: 600, lineHeightRatio: 1.4 },
          { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.5 },
        ],
      },
      assets: {},
      rootNode: {
        id: 'root',
        name: 'OrderDetail',
        semanticRole: 'page-root',
        referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
        layout: {
          mode: 'flex-col',
          gapPt: 12,
          paddingPt: [16, 16, 84, 16],
          justify: 'start',
          align: 'stretch',
        },
        style: { fillTokenOrHex: '#F7F8FA' },
        elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
        children: [
          {
            id: 'cta',
            name: 'PayBtn',
            semanticRole: 'action-button',
            referenceBoxPt: { x: 16, y: 740, width: 343, height: 48 },
            layout: {
              mode: 'flex-row',
              gapPt: 8,
              paddingPt: [12, 16, 12, 16],
              justify: 'center',
              align: 'center',
            },
            style: {
              fillTokenOrHex: '#1677FF',
              cornerRadiusPt: [8, 8, 8, 8],
            },
            elasticUX: createDefaultElasticUX({
              minTouchTargetPt: { width: 44, height: 44 },
            }),
            children: [],
          },
        ],
      },
    });

    const designContract = synthesizeDesignContract({
      projectName: 'RepayMiniapp',
      profile,
      intentDocs: [intentDoc],
    });
    expect(designContract.surfacePolarity).toBe('light');
    // Snaps #1677FF to existing @brand-primary token from legacy-mini-project
    expect(
      designContract.colorTokens.some((c) => c.tokenName === '@brand-primary')
    ).toBe(true);
    // Indexes reusable brownfield ActionCard component
    expect(
      designContract.reusableComponents.some((c) => c.componentName === 'ActionCard')
    ).toBe(true);

    const renderedDesign = renderDesignMarkdown(designContract);
    expect(renderedDesign).toContain('# DESIGN.md — RepayMiniapp');
    expect(renderedDesign).toContain('New Feature Growth Rules (No-Figma Playbook)');
    expect(renderedDesign).toContain('ActionCard');

    const reparsed = parseDesignMarkdown(renderedDesign);
    expect(reparsed.projectName).toBe('RepayMiniapp');
    expect(reparsed.colorTokens.some((c) => c.tokenName === '@brand-primary')).toBe(true);
    expect(reparsed.reusableComponents.some((c) => c.componentName === 'ActionCard')).toBe(
      true
    );
    expect(reparsed.reusableComponents[0]?.exampleSnippet).toBeDefined();
    expect(reparsed.layoutRules.length).toBeGreaterThanOrEqual(4);
    expect(reparsed.doNotRules.length).toBeGreaterThanOrEqual(4);

    // Write DESIGN.md + MOTION.md; second write on untouched placeholder must NOT set preservedVariants=true
    const outDir = createTempDir('sturdyui-contracts-out-');
    const motionContract = createDefaultMotionContract('wechat');

    const firstWrite = writeProjectDesignContracts({
      outputDir: outDir,
      designContract,
      motionContract,
    });
    expect(firstWrite.preservedVariants).toBe(false);
    expect(existsSync(firstWrite.designMdPath)).toBe(true);
    expect(existsSync(firstWrite.motionMdPath)).toBe(true);

    const untouchedRefresh = writeProjectDesignContracts({
      outputDir: outDir,
      designContract,
      motionContract,
    });
    expect(untouchedRefresh.preservedVariants).toBe(false);

    // Multi-line hand-written ## Variants must be preserved completely across refreshes
    const multiLineVariants = [
      '- **Campaign Promo Banner**: Uses warm gradient `#FF6B00 -> #FF9A2E` solely on holiday promo routes.',
      '- **VIP Gold Card**: Allows `#D4AF37` metallic hairline border on `/pages/vip`.',
      '- **Dark Splash**: Full-bleed `#0B1120` backdrop on launch screen only.',
    ].join('\n');
    const customized = readFileSync(firstWrite.designMdPath, 'utf8').replace(
      /- _Record intentional[\s\S]*$/,
      `${multiLineVariants}\n`
    );
    writeFileSync(firstWrite.designMdPath, customized, 'utf8');

    const secondWrite = writeProjectDesignContracts({
      outputDir: outDir,
      designContract,
      motionContract,
    });
    expect(secondWrite.preservedVariants).toBe(true);
    const refreshedText = readFileSync(secondWrite.designMdPath, 'utf8');
    expect(refreshedText).toContain('Campaign Promo Banner');
    expect(refreshedText).toContain('VIP Gold Card');
    expect(refreshedText).toContain('Dark Splash');
    expect(secondWrite.designContract.variantsMarkdown).toContain('Dark Splash');

    // Auto-discovery attaches both contracts inside harvestProjectProfile
    const discovered = discoverProjectContracts(outDir);
    expect(discovered.designContract?.projectName).toBe('RepayMiniapp');
    expect(discovered.motionContract?.id).toBe('wechat');
    expect(discovered.motionContract?.tempoMs.max).toBe(320);

    const harvestedWithContracts = await harvestProjectProfile({
      projectName: 'RepayMiniapp',
      repoRoot: outDir,
      mode: 'greenfield',
      targetDialect: 'weapp-taro',
    });
    expect(harvestedWithContracts.designContract?.projectName).toBe('RepayMiniapp');
    expect(harvestedWithContracts.motionContract?.id).toBe('wechat');
  });

  it('parses SPEC v2.0 MOTION.md presets and Hallmark-style DESIGN.md cleanly', () => {
    for (const preset of ['standard', 'wechat', 'linear', 'apple'] as const) {
      const c = createDefaultMotionContract(preset);
      const md = renderMotionMarkdown(c);
      const parsed = parseMotionMarkdown(md);
      expect(parsed.id).toBe(preset);
      expect(parsed.tempoMs.max).toBe(c.tempoMs.max);
      expect(parsed.scale.popoverEnter).toBe(c.scale.popoverEnter);
      expect(parsed.reducedMotion.core).toBe('reduce-to-fade');
      expect(parsed.primitives[0]).toContain(`${c.tempoMs.press}ms`);
      expect(parsed.primitives[0]).toContain(`<=${c.tempoMs.max}ms`);
    }

    // Custom primitives, doNotAnimate, escaped quotes, and tempo.max: 0ms edge case survive round-trip cleanly
    const customMotion = {
      ...createDefaultMotionContract('standard'),
      name: 'Acme "Ultra" Motion',
      primitives: ['custom-snap: bespoke 90ms press feedback'],
      doNotAnimate: ['Do NOT bounce checkout total'],
    };
    const customParsed = parseMotionMarkdown(renderMotionMarkdown(customMotion));
    expect(customParsed.name).toBe('Acme "Ultra" Motion');
    expect(customParsed.primitives).toEqual(['custom-snap: bespoke 90ms press feedback']);
    expect(customParsed.doNotAnimate).toEqual(['Do NOT bounce checkout total']);

    const zeroMaxParsed = parseMotionMarkdown(
      `---\nversion: "2.0"\nid: zero\ntempo:\n  panel: 0ms\n  max: 0ms\n---\n# Zero`
    );
    expect(zeroMaxParsed.tempoMs.max).toBe(1);

    const hallmarkStyleDesignMd = `# Design: Editorial Docs

## System
- Genre: editorial
- Surface Polarity: light

## Tokens
\`\`\`css
:root {
  --color-paper: #FAF8F5;
  --color-ink: #18181B;
  --color-accent: #C94718;
}
\`\`\`

## Controls
- Primary: Solid accent pill, height 44pt
- Secondary: Hairline outline, same radius

## Variants
- Marketing hero allows 48pt display headline.
`;
    const parsedHallmark = parseDesignMarkdown(hallmarkStyleDesignMd);
    expect(parsedHallmark.projectName).toBe('Editorial Docs');
    expect(parsedHallmark.genre).toBe('editorial');
    expect(parsedHallmark.colorTokens.map((t) => t.hex)).toEqual([
      '#FAF8F5',
      '#18181B',
      '#C94718',
    ]);
    expect(parsedHallmark.controls).toHaveLength(2);
    expect(parsedHallmark.variantsMarkdown).toContain('48pt display headline');
  });

  it('wires DESIGN.md & MOTION.md into h5-react, weapp-taro, and ios-swiftui codegen with 0 static audit blockers', async () => {
    const outDir = createTempDir('sturdyui-codegen-contracts-');
    const designContract = synthesizeDesignContract({
      projectName: 'LockedGreenfield',
    });
    const motionContract = createDefaultMotionContract('wechat');
    writeProjectDesignContracts({
      outputDir: outDir,
      designContract,
      motionContract,
    });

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
        palette: { bgPrimary: '#F7F8FA', brandAccent: '#1677FF' },
        cornerRadiusScalePt: [8],
        typographyScale: [
          { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.4 },
        ],
      },
      assets: {},
      rootNode: {
        id: 'root',
        name: 'Checkout',
        semanticRole: 'page-root',
        referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
        layout: {
          mode: 'flex-col',
          gapPt: 12,
          paddingPt: [16, 16, 16, 16],
          justify: 'start',
          align: 'stretch',
        },
        style: { fillTokenOrHex: '#F7F8FA' },
        elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
        children: [
          {
            id: 'amount',
            name: 'AmountMetric',
            semanticRole: 'price-metric',
            referenceBoxPt: { x: 16, y: 20, width: 120, height: 28 },
            layout: {
              mode: 'flex-row',
              gapPt: 0,
              paddingPt: [0, 0, 0, 0],
              justify: 'end',
              align: 'center',
            },
            style: {
              typography: {
                fontSizePt: 20,
                fontWeight: 700,
                lineHeightPt: 28,
                textAlign: 'right',
                sampleText: '¥1,280.00',
              },
            },
            elasticUX: createDefaultElasticUX({ shrinkPriority: 0 }),
            children: [],
          },
          {
            id: 'phone-input',
            name: 'PhoneInput',
            semanticRole: 'input-field',
            referenceBoxPt: { x: 16, y: 60, width: 343, height: 44 },
            layout: {
              mode: 'flex-row',
              gapPt: 0,
              paddingPt: [10, 12, 10, 12],
              justify: 'start',
              align: 'center',
            },
            style: {
              typography: {
                fontSizePt: 14,
                fontWeight: 400,
                lineHeightPt: 20,
                textAlign: 'left',
                sampleText: '请输入手机号',
              },
            },
            elasticUX: createDefaultElasticUX({
              minTouchTargetPt: { width: 44, height: 44 },
            }),
            children: [],
          },
          {
            id: 'submit-btn',
            name: 'SubmitButton',
            semanticRole: 'action-button',
            referenceBoxPt: { x: 16, y: 120, width: 343, height: 48 },
            layout: {
              mode: 'flex-row',
              gapPt: 8,
              paddingPt: [12, 16, 12, 16],
              justify: 'center',
              align: 'center',
            },
            style: { fillTokenOrHex: '#1677FF', cornerRadiusPt: [8, 8, 8, 8] },
            elasticUX: createDefaultElasticUX({
              minTouchTargetPt: { width: 44, height: 44 },
            }),
            children: [],
          },
        ],
      },
    });

    // 1. H5 React: consumes DESIGN.md tokens, guards hover, clamps mobile input >= 16px, adds tabular-nums & reduced-motion
    const h5Profile = await harvestProjectProfile({
      projectName: 'LockedGreenfield',
      repoRoot: outDir,
      mode: 'greenfield',
      targetDialect: 'h5-react',
    });
    const h5Bundle = await synthesizeDialectCode(intentDoc, h5Profile);
    const h5Css = h5Bundle.files[1]!.content;
    expect(h5Css).toContain('var(--color-brand-accent, #1677FF)');
    expect(h5Css).toContain('font-variant-numeric: tabular-nums');
    expect(h5Css).toContain('font-size: 16px');
    expect(h5Css).toContain('transition: transform 70ms');
    expect(h5Css).toContain('@media (hover: hover)');
    expect(h5Css).toContain('@media (prefers-reduced-motion: reduce)');
    const h5MotionAudit = auditMotionCraft(h5Bundle.files, { motionContract });
    expect(h5MotionAudit.summary.passed).toBe(true);
    expect(h5MotionAudit.summary.craftScore).toBe(100);

    // 2. WeApp Taro: zero hover, zero wildcards, passes BOTH Taro compatibility & Motion Craft audits with 0 blockers
    const taroProfile = await harvestProjectProfile({
      projectName: 'LockedGreenfield',
      repoRoot: outDir,
      mode: 'greenfield',
      targetDialect: 'weapp-taro',
    });
    const taroBundle = await synthesizeDialectCode(intentDoc, taroProfile);
    const taroCss = taroBundle.files[1]!.content;
    expect(taroCss).not.toContain(':hover');
    expect(taroCss).toContain('font-variant-numeric: tabular-nums');
    expect(taroCss).toContain('@media (prefers-reduced-motion: reduce)');
    const taroCompat = auditTaroCompatibility(taroBundle.files);
    expect(taroCompat.summary.blockerCount).toBe(0);
    const taroMotionAudit = auditMotionCraft(taroBundle.files, { motionContract });
    expect(taroMotionAudit.summary.passed).toBe(true);
    expect(taroMotionAudit.summary.craftScore).toBe(100);

    // 3. iOS SwiftUI: monospacedDigit + native_mapping header
    const iosProfile = await harvestProjectProfile({
      projectName: 'LockedGreenfield',
      repoRoot: outDir,
      mode: 'greenfield',
      targetDialect: 'ios-swiftui',
    });
    const iosBundle = await synthesizeDialectCode(intentDoc, iosProfile);
    expect(iosBundle.files[0]!.content).toContain('.monospacedDigit()');
    expect(iosBundle.files[0]!.content).toContain('Motion Contract: wechat');
  });

  it('converts 750rpx weapp-taro scales to logical pt, avoids 999pt pill as card radius, and preserves duplicate-hex semantic tokens', async () => {
    const dir = createTempDir('sturdyui-weapp-2x-tokens-');
    mkdirSync(join(dir, 'src/styles'), { recursive: true });
    writeFileSync(
      join(dir, 'src/styles/tokens.scss'),
      [
        '$color-brand-primary: #254382;',
        '$color-brand-gradient-start: #477acc;',
        '$color-brand-gradient-end: #284997;',
        '$color-neutral-text-on-primary: #ffffff;',
        '$color-neutral-surface: #ffffff;',
        '$color-neutral-text-primary: #000000;',
        '$color-neutral-scrim: rgba(0, 0, 0, 0.7);',
        '$color-neutral-toast-bg: rgba(34, 34, 34, 0.9);',
        '$space-sm: 16px;',
        '$space-xl: 32px;',
        '$radius-card: 24px;',
        '$radius-pill: 999px;',
        '$font-section: 32px;',
        '$font-body: 28px;',
      ].join('\n'),
      'utf8'
    );

    const profile = await harvestProjectProfile({
      projectName: 'WeApp2x',
      repoRoot: dir,
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });
    const contract = synthesizeDesignContract({
      projectName: 'WeApp2x',
      profile,
    });

    // Preserves BOTH #FFFFFF tokens and translucent scrim/toast tokens with accurate usage
    expect(contract.colorTokens.some((c) => c.tokenName === '$color-neutral-surface')).toBe(true);
    expect(contract.colorTokens.some((c) => c.tokenName === '$color-neutral-text-on-primary')).toBe(true);
    const scrimTok = contract.colorTokens.find((c) => c.tokenName === '$color-neutral-scrim');
    expect(scrimTok?.usage).toContain('rgba(0, 0, 0, 0.7)');
    const toastTok = contract.colorTokens.find((c) => c.tokenName === '$color-neutral-toast-bg');
    expect(toastTok?.usage).toContain('Overlay, scrim & toast');

    // Scales 2x 750rpx tokens to logical pt & never assigns 999pt pill radius to card
    expect(contract.cornerRadiusScalePt).toContain(12);
    const cardCtrl = contract.controls.find((c) => c.variant === 'card');
    expect(cardCtrl?.radiusPt).toBe(12);
    expect(cardCtrl?.fill).toBe('$color-neutral-surface');
    const primaryCtrl = contract.controls.find((c) => c.variant === 'primary');
    expect(primaryCtrl?.radiusPt).toBe(999);
    expect(primaryCtrl?.summary).toContain('$color-brand-gradient-start');
    expect(contract.typographyScale.some((t) => t.fontSizePt === 16)).toBe(true);
    expect(contract.typographyScale.some((t) => t.fontSizePt === 14)).toBe(true);
  });

  it('synthesizes zero-Figma DESIGN.md + MOTION.md contracts from natural-language brief & archetypes with optional accent override', async () => {
    // Word-boundary safety: 'video'/'guide'/'ride' must NOT trigger 'ide' -> linear-craft
    expect(inferDesignArchetypeFromBrief('Apple fitness video guide app')).toBe('apple-tactile');
    expect(inferDesignArchetypeFromBrief('Personal ride sharing bill tracker')).toBe('apple-tactile');
    expect(inferDesignArchetypeFromBrief('Linear dark IDE devtool workspace')).toBe('linear-craft');
    expect(inferDesignArchetypeFromBrief('微信小程序个人信贷还款工具')).toBe('wechat-utility');
    expect(inferDesignArchetypeFromBrief('通用工具清单', 'weapp-taro')).toBe('wechat-utility');
    expect(inferDesignArchetypeFromBrief('极简播客与深读收藏夹')).toBe('editorial-warm');

    // Default motion preset mapping across all 4 archetypes
    expect(getDefaultMotionPresetForArchetype('apple-tactile')).toBe('apple');
    expect(getDefaultMotionPresetForArchetype('linear-craft')).toBe('linear');
    expect(getDefaultMotionPresetForArchetype('wechat-utility')).toBe('wechat');
    expect(getDefaultMotionPresetForArchetype('editorial-warm')).toBe('standard');

    const inferredApple = synthesizeDesignContract({
      projectName: 'PulseBill',
      brief: '极简个人订阅与账单管家，Apple Tactile 消费级浅色克制风',
      accentHex: '#0F766E',
      targetPlatforms: ['h5-vue'],
    });
    expect(inferredApple.authorityRule).toBe('contract-is-source-of-truth');
    expect(inferredApple.surfacePolarity).toBe('light');
    expect(inferredApple.genre).toBe('consumer-mobile-tactile');
    expect(inferredApple.targetPlatforms).toEqual(['h5-vue']);
    expect(inferredApple.colorTokens.find((c) => c.role === 'brandAccent')?.hex).toBe('#0F766E');
    expect(inferredApple.controls.find((c) => c.variant === 'card')?.radiusPt).toBe(16);
    expect(inferredApple.layoutRules.some((r) => r.includes('PulseBill') || r.includes('极简个人订阅'))).toBe(true);

    const rendered = renderDesignMarkdown(inferredApple);
    const reparsed = parseDesignMarkdown(rendered);
    expect(reparsed.projectName).toBe('PulseBill');
    expect(reparsed.surfacePolarity).toBe('light');
    expect(reparsed.targetPlatforms).toEqual(['h5-vue']);
    expect(reparsed.colorTokens.some((c) => c.hex === '#0F766E')).toBe(true);

    const linearDark = synthesizeDesignContract({
      projectName: 'FocusDesk',
      archetype: 'linear-craft',
    });
    expect(linearDark.surfacePolarity).toBe('dark');
    expect(linearDark.controls.find((c) => c.variant === 'card')?.radiusPt).toBe(10);

    const warmEditorial = synthesizeDesignContract({
      projectName: 'PodShelf',
      brief: '极简播客与深读收藏夹',
    });
    expect(warmEditorial.genre).toBe('editorial-content');
    expect(warmEditorial.colorTokens.some((c) => c.hex === '#FAF8F5')).toBe(true);

    // Invalid accentHex must throw explicitly instead of silently falling back
    expect(() =>
      synthesizeDesignContract({
        projectName: 'BadAccentApp',
        archetype: 'apple-tactile',
        accentHex: 'not-a-valid-color',
      })
    ).toThrow(/Invalid accentHex/);

    // Authority invariant: when Figma intentDocs OR brownfield repo color tokens coexist with archetype/brief,
    // authorityRule MUST remain 'design-file-overrides-contract'
    const brownfieldProfile = await harvestProjectProfile({
      projectName: 'legacy-mini-project',
      repoRoot: resolveLegacyFixture(),
      mode: 'brownfield',
      targetDialect: 'weapp-taro',
    });
    const brownfieldWithArchetype = synthesizeDesignContract({
      projectName: 'legacy-mini-project',
      profile: brownfieldProfile,
      archetype: 'apple-tactile',
      brief: '存量改造项目',
    });
    expect(brownfieldWithArchetype.authorityRule).toBe('design-file-overrides-contract');

    const figmaIntent = DesignIntentDocumentSchema.parse({
      irVersion: '1.0.0',
      sourceMeta: {
        sourceType: 'figma',
        rawReferenceImagePath: 'ref.png',
        referenceViewportPt: { width: 375, height: 812 },
        quantizeMode: 'strict-system',
      },
      designLanguage: {
        spacingGridUnitPt: 4,
        palette: { bgPrimary: '#FFFFFF', brandAccent: '#1677FF' },
        cornerRadiusScalePt: [8, 12],
        typographyScale: [
          { role: 'body', fontSizePt: 14, fontWeight: 400, lineHeightRatio: 1.5 },
        ],
      },
      assets: {},
      rootNode: {
        id: 'root',
        name: 'Root',
        semanticRole: 'page-root',
        referenceBoxPt: { x: 0, y: 0, width: 375, height: 812 },
        layout: { mode: 'flex-col', gapPt: 8, paddingPt: [16, 16, 16, 16], justify: 'start', align: 'stretch' },
        style: { fillTokenOrHex: '#FFFFFF' },
        elasticUX: createDefaultElasticUX({ widthPolicy: 'fill-available' }),
        children: [],
      },
    });
    const figmaWithArchetype = synthesizeDesignContract({
      projectName: 'FigmaLedApp',
      intentDocs: [figmaIntent],
      archetype: 'apple-tactile',
      brief: '带 Figma 稿的项目',
    });
    expect(figmaWithArchetype.authorityRule).toBe('design-file-overrides-contract');

    // Mode 3: MoodboardVisualSeed merges extracted canvas/accent/secondary swatches & DNA note
    const moodboardContract = synthesizeDesignContract({
      projectName: 'OrbitMood',
      targetPlatforms: ['h5-vue'],
      moodboardSeed: {
        sourceImagePath: '/tmp/orbit-inspiration.png',
        surfacePolarity: 'light',
        suggestedCanvasHex: '#F6F7FB',
        suggestedCardHex: '#FFFFFF',
        suggestedAccentHex: '#AEB9FF',
        suggestedSecondaryAccentHex: '#EE9F42',
        suggestedInkHex: '#111215',
        extractedPaletteHexes: ['#F6F7FB', '#AEB9FF', '#EE9F42', '#111215'],
        colorfulnessScore: 0.42,
        recommendedArchetype: 'apple-tactile',
        recommendedMotionPreset: 'apple',
      },
    });
    expect(moodboardContract.authorityRule).toBe('contract-is-source-of-truth');
    expect(moodboardContract.colorTokens.find((c) => c.role === 'brandAccent')?.hex).toBe('#AEB9FF');
    expect(moodboardContract.colorTokens.find((c) => c.role === 'accentSecondary')?.hex).toBe('#EE9F42');
    expect(moodboardContract.colorTokens.find((c) => c.role === 'bgPrimary')?.hex).toBe('#F6F7FB');
    expect(
      moodboardContract.layoutRules.some((r) =>
        r.includes('Moodboard Visual DNA (orbit-inspiration.png)')
      )
    ).toBe(true);

    // Webpage Structural DNA: formats URL cleanly, adopts custom typography + card/button radii,
    // and ignores bare browser default fonts ("Times") so archetype typography is preserved.
    const webUrlContract = synthesizeDesignContract({
      projectName: 'StudioConsole',
      targetPlatforms: ['h5-react'],
      moodboardSeed: {
        sourceImagePath: 'https://example.com/pricing',
        surfacePolarity: 'dark',
        suggestedCanvasHex: '#0F1115',
        suggestedCardHex: '#181B22',
        suggestedAccentHex: '#3B82F6',
        suggestedInkHex: '#F3F4F6',
        extractedPaletteHexes: ['#0F1115', '#181B22', '#3B82F6'],
        colorfulnessScore: 0.31,
        recommendedArchetype: 'linear-craft',
        recommendedMotionPreset: 'linear',
        webpageLayoutDna: {
          viewportPt: { width: 1440, height: 900 },
          layoutArchetype: 'sidebar-dashboard',
          hasSidebar: true,
          hasTopNav: true,
          hasBottomTabBar: false,
          maxGridColumns: 3,
          headingFontFamily: '"Plus Jakarta Sans", sans-serif',
          bodyFontFamily: '"Inter", sans-serif',
          headingSizePx: 28,
          bodySizePx: 14,
          medianCardRadiusPx: 14,
          medianButtonRadiusPx: 10,
          surfaceStyle: 'crisp-borders',
          sectionSummary: [
            'Sidebar navigation (~220px wide)',
            'Top header / navigation bar',
            'Up to 3-column responsive grid',
          ],
        },
      },
    });
    expect(
      webUrlContract.layoutRules.some((r) =>
        r.includes('Moodboard Visual DNA (example.com/pricing)')
      )
    ).toBe(true);
    expect(
      webUrlContract.layoutRules.some((r) =>
        r.includes('Webpage Structural DNA (sidebar-dashboard · 1440x900)')
      )
    ).toBe(true);
    expect(webUrlContract.fontFamilies.display).toBe('"Plus Jakarta Sans", sans-serif');
    expect(webUrlContract.fontFamilies.body).toBe('"Inter", sans-serif');
    expect(webUrlContract.cornerRadiusScalePt).toContain(14);
    expect(webUrlContract.cornerRadiusScalePt).toContain(10);
    expect(webUrlContract.controls.find((c) => c.variant === 'card')?.radiusPt).toBe(14);
    expect(webUrlContract.controls.find((c) => c.variant === 'primary')?.radiusPt).toBe(10);

    // Bare HTML page with browser-default "Times" font must NOT override archetype typography
    const bareTimesContract = synthesizeDesignContract({
      projectName: 'BareHtmlRef',
      targetPlatforms: ['h5-vue'],
      moodboardSeed: {
        sourceImagePath: 'https://example.org/',
        surfacePolarity: 'light',
        suggestedCanvasHex: '#FFFFFF',
        suggestedCardHex: '#F7F8FA',
        suggestedAccentHex: '#1677FF',
        suggestedInkHex: '#111827',
        extractedPaletteHexes: ['#FFFFFF', '#1677FF'],
        colorfulnessScore: 0.25,
        recommendedArchetype: 'apple-tactile',
        recommendedMotionPreset: 'apple',
        webpageLayoutDna: {
          viewportPt: { width: 375, height: 812 },
          layoutArchetype: 'mobile-tab-app',
          hasSidebar: false,
          hasTopNav: false,
          hasBottomTabBar: true,
          maxGridColumns: 1,
          headingFontFamily: 'Times',
          bodyFontFamily: '"Times New Roman", serif',
          surfaceStyle: 'flat-minimal',
          sectionSummary: ['Fixed bottom tab / action bar'],
        },
      },
    });
    expect(bareTimesContract.fontFamilies.display).not.toContain('Times');
    expect(bareTimesContract.fontFamilies.body).not.toContain('Times');
    expect(
      bareTimesContract.layoutRules.some((r) =>
        r.includes('safe-area-inset-bottom')
      )
    ).toBe(true);
  });

  it('compiles extracted ScrollChoreographyDna into MOTION.md Section 6 and promotes showcase tone for multi-track sticky sites', () => {
    const contract = createDefaultMotionContract('apple', {
      choreographyDna: {
        scrollHeightRatio: 18.5,
        stickyTracks: [
          {
            selector: 'section#hero',
            id: 'hero',
            trackHeightVh: 2.8,
            startScrollPct: 0,
            endScrollPct: 15,
            hasCanvas: false,
            hasSvg: true,
            detectedPatterns: ['portal-clip-handoff'],
            sampledDeltaScore: 0.9,
          },
          {
            selector: 'section#core',
            id: 'core',
            trackHeightVh: 6.4,
            startScrollPct: 15,
            endScrollPct: 50,
            hasCanvas: true,
            hasSvg: true,
            detectedPatterns: ['canvas-continuous-scrub', 'continuous-transform-scrub'],
            sampledDeltaScore: 1,
          },
        ],
        resourceFingerprint: {
          cssRegisteredProperties: ['--accent', '--bg'],
          springLinearCurves: ['linear(0, 0.25 12%, 1.06 32%, 1)'],
          keyframeNames: ['soft-orbit'],
          usesLightDark: true,
          usesCornerShapeSuperellipse: true,
          variableFontAxes: ['ROND'],
          detectedEngines: ['vanilla-raf'],
          renderingPrimitives: ['canvas-bezier', 'clip-path-portal'],
          fixedNavigationRails: ['fixed-bottom:nav.rail(svg)'],
          webglAnd3dSignals: ['css-perspective', 'css-preserve-3d'],
          implementationSnippets: [
            {
              kind: 'css-3d-scene',
              label: '.stack-3d',
              summary: 'CSS 3D perspective / preserve-3d / Z-layer transform specification',
              codeExcerpt: '.stack-3d { perspective: 2200px; transform-style: preserve-3d; }',
            },
            {
              kind: 'webgl-shader',
              label: 'WebGL / GLSL Shader Excerpt',
              summary: 'Detected GPU shader uniforms and output stage',
              codeExcerpt: 'uniform float u_time; gl_FragColor = vec4(1.0);',
            },
          ],
        },
        choreographySummary: [
          'Document scroll depth: 18.5x viewport height (2 sticky choreography tracks)',
          'Track section#hero (2.8vh, 0%..15%): portal-clip-handoff [delta=0.9]',
        ],
      },
    });
    expect(contract.tone).toBe('showcase');
    expect(contract.choreographySummary?.length).toBeGreaterThanOrEqual(4);
    expect(contract.implementationSnippets).toHaveLength(2);

    const md = renderMotionMarkdown(contract);
    expect(md).toContain('## 6. Continuous Scroll & Asset Choreography Blueprint');
    expect(md).toContain('### Reference Motion & 3D Implementation Blueprints');
    expect(md).toContain('transform-style: preserve-3d');
    expect(md).toContain('gl_FragColor');
    expect(md).toContain('portal-clip-handoff');
    expect(md).toContain('1 - Math.exp(-lambda * dt)');
    expect(md).toContain('NEVER mutate style.width/height');

    // Verify lossless round-trip through parseMotionMarkdown (both summary bullets and implementation blueprints)
    const reparsed = parseMotionMarkdown(md);
    expect(reparsed.tone).toBe('showcase');
    expect(reparsed.choreographySummary).toBeDefined();
    expect(reparsed.choreographySummary?.length).toBe(
      contract.choreographySummary?.length
    );
    expect(reparsed.implementationSnippets).toHaveLength(2);
    expect(reparsed.implementationSnippets?.[0]?.kind).toBe('css-3d-scene');
    expect(reparsed.implementationSnippets?.[1]?.codeExcerpt).toContain('gl_FragColor');
    expect(reparsed.choreographySummary?.some((l) => l.includes('portal-clip-handoff'))).toBe(true);

    // Edge cases: snippets-only Section 6 (no choreographySummary) and CSS selectors containing '*'
    const snippetsOnlyContract = {
      ...createDefaultMotionContract('standard'),
      implementationSnippets: [
        {
          kind: 'css-3d-scene' as const,
          label: '.stack > *',
          summary: 'Wildcard child 3D layer rule',
          codeExcerpt: '.stack > * { transform: translateZ(20px); }',
        },
        {
          kind: 'keyframes' as const,
          label: '*::before',
          summary: 'Universal pseudo-element layer',
          codeExcerpt: '*::before { opacity: 0.9; }',
        },
      ],
    };
    const snippetsOnlyMd = renderMotionMarkdown(snippetsOnlyContract);
    const snippetsOnlyReparsed = parseMotionMarkdown(snippetsOnlyMd);
    expect(snippetsOnlyReparsed.choreographySummary).toBeUndefined();
    expect(snippetsOnlyReparsed.implementationSnippets).toHaveLength(2);
    expect(snippetsOnlyReparsed.implementationSnippets?.[0]?.label).toBe('.stack > *');
    expect(snippetsOnlyReparsed.implementationSnippets?.[1]?.label).toBe('*::before');

    // Runtime GPU capture, external 3D assets, WGSL shader fence, and interactive states round-trip
    const gpuAndInteractiveContract = createDefaultMotionContract('standard', {
      choreographyDna: {
        scrollHeightRatio: 4.5,
        stickyTracks: [],
        resourceFingerprint: {
          cssRegisteredProperties: [],
          springLinearCurves: [],
          keyframeNames: [],
          usesLightDark: false,
          usesCornerShapeSuperellipse: false,
          variableFontAxes: [],
          detectedEngines: ['webgpu'],
          renderingPrimitives: ['preserve-3d-stack'],
          fixedNavigationRails: [],
          runtimeGpuCapture: {
            contextKinds: ['webgpu'],
            shaderCount: 1,
            vertexShadersCaptured: 0,
            fragmentShadersCaptured: 1,
            uniformNames: ['u_time', 'u_scroll'],
            external3dAssets: ['glb:scene.glb', 'hdr:env.hdr'],
          },
          microCraftDna: {
            loadedFontFamilies: ['Google Sans Flex (400 800)'],
            headingFontWeight: 700,
            headingLetterSpacingEm: -0.055,
            variableFontRules: ['"ROND" 100'],
            superellipseValues: ['superellipse(1.2)', 'superellipse(1.7)'],
            globalCornerShape: 'superellipse(1.2)',
            radiusCompensationFactor: 1.53,
            dampingTimeConstantsMs: [160, 220],
            usesGaussianProximity: true,
            usesShapeMorphTransition: true,
            themeTransitionMs: 700,
          },
          implementationSnippets: [
            {
              kind: 'webgl-shader',
              label: 'Runtime WebGPU WGSL Shader',
              summary: 'Intercepted WGSL fragment shader',
              codeExcerpt:
                '@group(0) @binding(0) var<uniform> u_time : f32; @fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(u_time, 0.5, 1.0, 1.0); }',
            },
            {
              kind: 'webgl-shader',
              label: 'Runtime WGSL Uniform Block Only',
              summary: 'Isolated var<uniform> WGSL excerpt',
              codeExcerpt: 'struct Params { t: f32 }; var<uniform> params: Params;',
            },
          ],
        },
        choreographySummary: ['Document scroll depth: 4.5x viewport height (0 sticky choreography tracks)'],
        interactiveStates: [
          {
            triggerSelector: 'button#tab-metrics',
            triggerLabel: 'Metrics',
            kind: 'tab-switch',
            domMutationsSummary: 'switched ARIA tab & active panel',
            waapiAnimations: ['transition:transform (240ms, cubic-bezier(0.22, 1, 0.36, 1))'],
          },
        ],
        ambientMotionDensity: {
          animatedSvgPathCount: 14,
          scrollMutatingElementCount: 48,
          organicClipPathTransitions: 2,
          crossChapterAccentShifts: 3,
          staggeredLetterParallaxCount: 9,
          hasPointerParallax: true,
          densityScore: 96,
        },
      },
    });
    const gpuMd = renderMotionMarkdown(gpuAndInteractiveContract);
    expect(gpuMd).toContain('Runtime GPU pipeline: webgpu (1 shaders: 0 vert / 1 frag, uniforms: u_time, u_scroll)');
    expect(gpuMd).toContain('External 3D / runtime assets: glb:scene.glb, hdr:env.hdr');
    expect(gpuMd).toContain('Interactive state transitions (1): tab-switch (button#tab-metrics)');
    expect(gpuMd).toContain(
      'Micro-Craft DNA: H1 weight 700, tracking -0.055em · corners superellipse(1.2) (1.53x radius comp) · inertia tau=160/220ms · M3 border-radius spring morph · Gaussian proximity falloff · tonal dissolve 700ms'
    );
    expect(gpuMd).toContain(
      'Background choreography density (96/100): 14 animated SVG paths, 48 mutating scroll layers, 2 organic clip-path wavefronts, 3 cross-chapter accent shifts, 9 staggered letter spans'
    );
    expect(gpuMd).toContain('```wgsl\n@group(0) @binding(0) var<uniform> u_time');
    expect(gpuMd).toContain('```wgsl\nstruct Params { t: f32 }; var<uniform> params: Params;');
    expect(gpuMd).not.toContain('```glsl\n@group(0)');
    expect(gpuMd).not.toContain('```glsl\nstruct Params');
    const gpuReparsed = parseMotionMarkdown(gpuMd);
    expect(gpuReparsed.choreographySummary?.some((l) => l.includes('Runtime GPU pipeline:'))).toBe(true);
    expect(gpuReparsed.choreographySummary?.some((l) => l.includes('Interactive state transitions'))).toBe(true);
    expect(
      gpuReparsed.choreographySummary?.some((l) => l.includes('Background choreography density (96/100):'))
    ).toBe(true);
    expect(gpuReparsed.implementationSnippets?.[0]?.codeExcerpt).toContain('@fragment fn main');
  });
});
