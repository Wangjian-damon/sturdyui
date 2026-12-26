import {
  DesignIntentDocumentSchema,
  ProjectProfileSchema,
  type ComponentManifestEntry,
  type DesignIntentDocument,
  type IntentNode,
  type MotionContract,
  type ProjectProfile,
  type ProjectTokenMap,
  type TargetDialect,
} from '@sturdyui/protocol';
import {
  createDefaultMotionContract,
  designContractToStyleTokens,
} from '../design-motion-contracts';
import { snapColorToToken, snapNumericToToken } from '../token-snapper';

export interface SnappedTokenReportEntry {
  originalValue: string;
  mappedToken: string;
  delta: number;
}

export interface GeneratedCodeBundle {
  dialect: TargetDialect;
  files: Array<{ relativePath: string; content: string }>;
  snappedTokenReport: SnappedTokenReportEntry[];
}

interface SnapTracker {
  report: SnappedTokenReportEntry[];
  seen: Set<string>;
  snapColor(hex?: string): string | undefined;
  snapSpace(pt: number): string;
  snapRadius(pt: number): string;
  snapFontSize(pt: number): string;
}

function resolveEffectiveTokenMap(profile: ProjectProfile): ProjectTokenMap {
  if (!profile.designContract || profile.designContract.colorTokens.length === 0) {
    return profile.tokenMap;
  }

  const baseTokens = profile.tokenMap.tokens;
  const designTokens = designContractToStyleTokens(profile.designContract);

  // In brownfield repos with existing LESS/SCSS variables, NEVER merge undeclared @var/$var
  // from DESIGN.md (would cause preprocessor NameError). Only supplement css-var tokens when safe.
  if (baseTokens.length > 0) {
    if (profile.tokenMap.syntaxKind !== 'css-var') {
      return profile.tokenMap;
    }
    const existingNames = new Set(baseTokens.map((t) => t.tokenName));
    const merged = [
      ...baseTokens,
      ...designTokens.filter(
        (t) => !existingNames.has(t.tokenName) && t.tokenName.startsWith('--')
      ),
    ];
    return { syntaxKind: 'css-var', tokens: merged };
  }

  // Greenfield repo with DESIGN.md but no stylesheet variables yet:
  // Emit standard CSS custom properties with safe hex fallback (`var(--token, #HEX)`),
  // filtering strictly to valid `--*` token names to prevent invalid mixed/bare CSS syntax.
  const cssVarTokens = designTokens
    .filter((t) => t.normalizedHex)
    .map((t) => {
      if (t.tokenName.startsWith('--')) return t;
      const safeName = `--color-${t.tokenName
        .replace(/^[@$]+/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .toLowerCase()}`;
      return { ...t, tokenName: safeName };
    });

  return {
    syntaxKind: 'css-var',
    tokens: cssVarTokens,
  };
}

function createSnapTracker(tokenMap: ProjectTokenMap): SnapTracker {
  const report: SnappedTokenReportEntry[] = [];
  const seen = new Set<string>();

  const record = (originalValue: string, mappedToken: string, delta: number) => {
    const key = `${originalValue}->${mappedToken}`;
    if (!seen.has(key)) {
      seen.add(key);
      report.push({ originalValue, mappedToken, delta });
    }
  };

  const tokenByName = new Map(
    tokenMap.tokens.map((tok) => [tok.tokenName, tok])
  );

  const formatTokenRef = (tokenName: string, fallbackValue: string): string => {
    if (tokenMap.syntaxKind === 'css-var' && tokenName.startsWith('--')) {
      const entry = tokenByName.get(tokenName);
      const safeFallback = entry?.normalizedHex ?? entry?.rawValue ?? fallbackValue;
      return safeFallback ? `var(${tokenName}, ${safeFallback})` : `var(${tokenName})`;
    }
    // Tailwind class names (e.g. color-primary, space-md) are not valid raw CSS property values;
    // resolve to the token's underlying CSS value while preserving the token match in snappedTokenReport.
    if (
      tokenMap.syntaxKind === 'tailwind-class' ||
      tokenMap.syntaxKind === 'swift-token'
    ) {
      const entry = tokenByName.get(tokenName);
      if (entry?.normalizedHex) return entry.normalizedHex;
      if (entry?.numericPtValue !== undefined) return `${entry.numericPtValue}px`;
      return entry?.rawValue ?? fallbackValue;
    }
    return tokenName;
  };

  return {
    report,
    seen,
    snapColor(hex?: string): string | undefined {
      if (!hex) return undefined;
      const res = snapColorToToken(hex, tokenMap);
      if (res.matched) {
        record(res.originalValue, res.mappedToken, res.delta);
        return formatTokenRef(res.mappedToken, res.originalValue);
      }
      return hex;
    },
    snapSpace(pt: number): string {
      const res = snapNumericToToken(pt, 'spacing', tokenMap);
      if (res.matched) {
        record(res.originalValue, res.mappedToken, res.delta);
        return formatTokenRef(res.mappedToken, `${pt}px`);
      }
      return `${pt}px`;
    },
    snapRadius(pt: number): string {
      const res = snapNumericToToken(pt, 'radius', tokenMap);
      if (res.matched) {
        record(res.originalValue, res.mappedToken, res.delta);
        return formatTokenRef(res.mappedToken, `${pt}px`);
      }
      return `${pt}px`;
    },
    snapFontSize(pt: number): string {
      const res = snapNumericToToken(pt, 'font-size', tokenMap);
      if (res.matched) {
        record(res.originalValue, res.mappedToken, res.delta);
        return formatTokenRef(res.mappedToken, `${pt}px`);
      }
      return `${pt}px`;
    },
  };
}

function toSafeIdentifier(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  const pascal = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
  return pascal && /^[A-Z]/.test(pascal) ? pascal : `Sturdy${pascal || 'Screen'}`;
}

function escapeJsxText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[{}]/g, '');
}

function escapeSwiftString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function findMatchingManifestComponent(
  node: IntentNode,
  profile: ProjectProfile
): ComponentManifestEntry | undefined {
  const entries = Object.values(profile.componentManifest.entries);
  if (entries.length === 0) return undefined;

  if (node.figmaComponentKey) {
    const byKey = entries.find((e) => e.figmaComponentKey === node.figmaComponentKey);
    if (byKey) return byKey;
  }

  // Match section-card against high-usage brownfield Card component (e.g. ActionCard)
  if (node.semanticRole === 'section-card') {
    const cardCandidates = entries
      .filter((e) => /card/i.test(e.componentName) && 'title' in e.props)
      .sort((a, b) => b.usageCountInRepo - a.usageCountInRepo);
    if (cardCandidates[0]) return cardCandidates[0];
  }

  return undefined;
}

function findFirstTextByRole(
  node: IntentNode,
  roles: readonly string[]
): string | undefined {
  if (roles.includes(node.semanticRole) && node.style.typography?.sampleText) {
    return node.style.typography.sampleText;
  }
  for (const child of node.children) {
    const found = findFirstTextByRole(child, roles);
    if (found) return found;
  }
  return undefined;
}

function toCssClassName(nodeId: string): string {
  return `sturdy-${nodeId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function generateCssRule(
  node: IntentNode,
  tracker: SnapTracker,
  useRpx: boolean,
  motionContract: MotionContract,
  animatedClasses: string[],
  hostTopNavPt = 0
): string {
  const unit = (pt: number) => (useRpx ? `${Math.round(pt * 2)}rpx` : `${pt}px`);
  const formatSnappedPx = (snapped: string, fallbackPt: number): string => {
    const pxMatch = /^(-?\d+(?:\.\d+)?)px$/i.exec(snapped.trim());
    if (pxMatch) {
      return unit(Number(pxMatch[1]));
    }
    return snapped.endsWith('px') ? unit(fallbackPt) : snapped;
  };
  const spaceVal = (pt: number) => formatSnappedPx(tracker.snapSpace(pt), pt);
  const radiusVal = (pt: number) => formatSnappedPx(tracker.snapRadius(pt), pt);

  const decls: string[] = ['box-sizing: border-box;'];

  if (node.layout.mode === 'grid') {
    decls.push('display: grid;');
    decls.push(
      `grid-template-columns: repeat(${node.layout.gridColumns ?? 2}, minmax(0, 1fr));`
    );
  } else if (node.layout.mode === 'absolute-overlay') {
    decls.push('position: relative;');
  } else {
    decls.push('display: flex;');
    decls.push(
      `flex-direction: ${node.layout.mode === 'flex-row' ? 'row' : 'column'};`
    );
  }

  if (node.layout.gapPt > 0) {
    decls.push(`gap: ${spaceVal(node.layout.gapPt)};`);
  }

  const [ptTop, ptRight, ptBottom, ptLeft] = node.layout.paddingPt;
  const effectiveTop =
    node.semanticRole === 'page-root' ? Math.max(ptTop, hostTopNavPt) : ptTop;
  if (effectiveTop > 0 || ptRight > 0 || ptBottom > 0 || ptLeft > 0) {
    decls.push(
      `padding: ${spaceVal(effectiveTop)} ${spaceVal(ptRight)} ${spaceVal(ptBottom)} ${spaceVal(ptLeft)};`
    );
  }

  const justifyMap = {
    start: 'flex-start',
    center: 'center',
    end: 'flex-end',
    'space-between': 'space-between',
  };
  const alignMap = {
    start: 'flex-start',
    center: 'center',
    end: 'flex-end',
    stretch: 'stretch',
    baseline: 'baseline',
  };
  decls.push(`justify-content: ${justifyMap[node.layout.justify]};`);
  decls.push(`align-items: ${alignMap[node.layout.align]};`);

  const fill = tracker.snapColor(node.style.fillTokenOrHex);
  const textColor = tracker.snapColor(node.style.textColorTokenOrHex);
  const borderColor = tracker.snapColor(node.style.borderColorTokenOrHex);
  if (fill) decls.push(`background-color: ${fill};`);
  if (textColor) decls.push(`color: ${textColor};`);
  if (borderColor && node.style.borderWidthPt) {
    decls.push(`border: ${unit(node.style.borderWidthPt)} solid ${borderColor};`);
  }
  if (node.style.cornerRadiusPt) {
    const r0 = node.style.cornerRadiusPt[0];
    if (r0 > 0) decls.push(`border-radius: ${radiusVal(r0)};`);
  }

  if (node.style.typography) {
    // MOTION.md Law 3: prevent iOS Safari focus zoom on mobile web inputs by clamping font-size >= 16px
    const effectiveFontSizePt =
      !useRpx && node.semanticRole === 'input-field'
        ? Math.max(16, node.style.typography.fontSizePt)
        : node.style.typography.fontSizePt;
    const effectiveLineHeightPt = Math.max(
      effectiveFontSizePt,
      node.style.typography.lineHeightPt
    );
    const fs = tracker.snapFontSize(effectiveFontSizePt);
    decls.push(`font-size: ${formatSnappedPx(fs, effectiveFontSizePt)};`);
    decls.push(`font-weight: ${node.style.typography.fontWeight};`);
    decls.push(`line-height: ${unit(effectiveLineHeightPt)};`);
    decls.push(`text-align: ${node.style.typography.textAlign};`);
  }

  // MOTION.md Law 2: lock dynamic numbers / currency figures against horizontal jitter
  if (node.semanticRole === 'price-metric') {
    decls.push('font-variant-numeric: tabular-nums;');
  }

  // Elastic UX rules
  if (node.elasticUX.widthPolicy === 'fill-available') {
    decls.push('flex: 1 1 auto;');
    decls.push('min-width: 0;');
  } else if (node.elasticUX.shrinkPriority === 0) {
    decls.push('flex-shrink: 0;');
    if (node.style.typography) {
      decls.push('white-space: nowrap;');
    }
  }

  if (node.elasticUX.textBehavior) {
    const ov = node.elasticUX.textBehavior.overflow;
    if (ov === 'ellipsis-1-line') {
      decls.push('overflow: hidden;');
      decls.push('text-overflow: ellipsis;');
      decls.push('white-space: nowrap;');
    } else if (ov === 'clamp-2-lines' || ov === 'clamp-3-lines') {
      const lines = ov === 'clamp-2-lines' ? 2 : 3;
      decls.push('display: -webkit-box;');
      decls.push(`-webkit-line-clamp: ${lines};`);
      decls.push('-webkit-box-orient: vertical;');
      decls.push('overflow: hidden;');
    } else {
      decls.push('overflow-wrap: anywhere;');
    }
  }

  if (node.elasticUX.minTouchTargetPt) {
    decls.push(`min-width: ${unit(node.elasticUX.minTouchTargetPt.width)};`);
    decls.push(`min-height: ${unit(node.elasticUX.minTouchTargetPt.height)};`);
  }

  if (node.elasticUX.pinning === 'fixed-bottom') {
    decls.push('position: fixed;');
    decls.push('left: 0;');
    decls.push('right: 0;');
    decls.push('bottom: 0;');
    decls.push(
      `padding-bottom: calc(${spaceVal(ptBottom)} + env(safe-area-inset-bottom));`
    );
  } else if (node.elasticUX.pinning === 'sticky-top') {
    decls.push('position: sticky;');
    decls.push('top: 0;');
    decls.push('z-index: 10;');
  }

  const className = toCssClassName(node.id);
  const extraBlocks: string[] = [];

  // MOTION.md Law 1-3: compositor-only tactile press detent, desktop-guarded hover, and focus-visible ring
  if (node.semanticRole === 'action-button') {
    decls.push(
      `transition: transform ${motionContract.tempoMs.press}ms ${motionContract.easing.press}, opacity ${motionContract.tempoMs.micro}ms ${motionContract.easing.enter};`
    );
    animatedClasses.push(`.${className}`);
    extraBlocks.push(
      `.${className}:active {\n  transform: scale(${motionContract.scale.press});\n}`
    );
    if (!useRpx) {
      extraBlocks.push(
        `.${className}:focus-visible {\n  outline: 2px solid currentColor;\n  outline-offset: 2px;\n}`
      );
      extraBlocks.push(
        `@media (hover: hover) {\n  .${className}:hover {\n    opacity: 0.92;\n  }\n}`
      );
    } else {
      extraBlocks.push(`.${className}::after {\n  border: none;\n}`);
    }
  } else if (!useRpx && node.semanticRole === 'input-field') {
    extraBlocks.push(
      `.${className}:focus-visible {\n  outline: 2px solid currentColor;\n  outline-offset: 2px;\n}`
    );
  }

  const mainRule = `.${className} {\n  ${decls.join('\n  ')}\n}`;
  return extraBlocks.length > 0
    ? `${mainRule}\n\n${extraBlocks.join('\n\n')}`
    : mainRule;
}

function generateReactOrTaroBundle(
  intentDoc: DesignIntentDocument,
  profile: ProjectProfile,
  dialect: 'h5-react' | 'weapp-taro'
): GeneratedCodeBundle {
  const effectiveTokenMap = resolveEffectiveTokenMap(profile);
  const tracker = createSnapTracker(effectiveTokenMap);
  const motionContract =
    profile.motionContract ??
    createDefaultMotionContract(dialect === 'weapp-taro' ? 'wechat' : 'standard');
  const componentName = toSafeIdentifier(intentDoc.rootNode.name);
  const isTaro = dialect === 'weapp-taro';
  const styleExt =
    effectiveTokenMap.syntaxKind === 'less-var'
      ? 'less'
      : effectiveTokenMap.syntaxKind === 'scss-var'
        ? 'scss'
        : 'css';
  const styleFilename = `${componentName}.${styleExt}`;

  const cssRules: string[] = [];
  const animatedClasses: string[] = [];
  const usedManifestComponents = new Map<string, ComponentManifestEntry>();
  const hostTopNavPt = profile.hostWrapper?.reservedTopNavHeightPt ?? 0;

  const collectCss = (node: IntentNode) => {
    cssRules.push(
      generateCssRule(
        node,
        tracker,
        isTaro,
        motionContract,
        animatedClasses,
        hostTopNavPt
      )
    );
    for (const child of node.children) {
      collectCss(child);
    }
  };
  collectCss(intentDoc.rootNode);

  // MOTION.md Law 5: explicit class-scoped prefers-reduced-motion fallback (0 wildcards, WXSS-safe)
  if (animatedClasses.length > 0) {
    const uniqueAnimated = [...new Set(animatedClasses)];
    cssRules.push(
      `@media (prefers-reduced-motion: reduce) {\n  ${uniqueAnimated.join(',\n  ')} {\n    transition-duration: 0.01ms !important;\n    animation-duration: 0.01ms !important;\n  }\n  ${uniqueAnimated.map((c) => `${c}:active`).join(',\n  ')} {\n    transform: none;\n  }\n}`
    );
  }

  const renderNodeJsx = (node: IntentNode, indent: string): string => {
    const className = toCssClassName(node.id);
    const matchedComp = findMatchingManifestComponent(node, profile);

    if (matchedComp) {
      usedManifestComponents.set(matchedComp.componentName, matchedComp);
      const title =
        findFirstTextByRole(node, ['text-heading', 'text-body']) ?? node.name;
      const rightMetric = findFirstTextByRole(node, ['price-metric', 'tag-pill']);
      const metricProp =
        rightMetric && 'rightMetric' in matchedComp.props
          ? ` rightMetric="${escapeJsxText(rightMetric)}"`
          : '';
      return `${indent}<${matchedComp.componentName} data-sturdy-id="${node.id}" data-sturdy-opaque="true" title="${escapeJsxText(title)}"${metricProp} />`;
    }

    if (node.semanticRole === 'icon' || node.semanticRole === 'avatar-media') {
      const asset = node.assetId ? intentDoc.assets[node.assetId] : undefined;
      const src = asset?.localPath ?? '';
      if (isTaro) {
        return `${indent}<View className="${className}" data-sturdy-id="${node.id}"><Image src="${src}" mode="aspectFit" /></View>`;
      }
      return `${indent}<span className="${className}" data-sturdy-id="${node.id}" role="img" aria-label="${escapeJsxText(node.name)}"><img src="${src}" alt="${escapeJsxText(node.name)}" width={${Math.round(node.referenceBoxPt.width)}} height={${Math.round(node.referenceBoxPt.height)}} /></span>`;
    }

    if (node.style.typography && node.children.length === 0) {
      const text = escapeJsxText(node.style.typography.sampleText);
      const tag = isTaro ? 'Text' : node.semanticRole === 'text-heading' ? 'h2' : 'span';
      return `${indent}<${tag} className="${className}" data-sturdy-id="${node.id}">${text}</${tag}>`;
    }

    const containerTag = isTaro
      ? node.semanticRole === 'action-button'
        ? 'Button'
        : 'View'
      : node.semanticRole === 'action-button'
        ? 'button'
        : node.semanticRole === 'sticky-footer'
          ? 'footer'
          : node.semanticRole === 'nav-bar'
            ? 'header'
            : node.semanticRole === 'page-root'
              ? 'main'
              : node.semanticRole === 'section-card'
                ? 'section'
                : 'div';

    const roleAttr =
      node.semanticRole === 'section-card'
        ? ' data-sturdy-role="card"'
        : node.semanticRole === 'list-row'
          ? ' data-sturdy-role="list-row"'
          : '';

    const extraClass =
      node.semanticRole === 'page-root' && profile.hostWrapper?.rootClassName
        ? ` ${profile.hostWrapper.rootClassName}`
        : '';

    const childrenCode = node.children
      .map((child) => renderNodeJsx(child, `${indent}  `))
      .join('\n');

    if (!childrenCode) {
      return `${indent}<${containerTag} className="${className}${extraClass}" data-sturdy-id="${node.id}"${roleAttr} />`;
    }
    return `${indent}<${containerTag} className="${className}${extraClass}" data-sturdy-id="${node.id}"${roleAttr}>\n${childrenCode}\n${indent}</${containerTag}>`;
  };

  const jsxBody = renderNodeJsx(intentDoc.rootNode, '    ');

  const imports: string[] = ["import React from 'react';"];
  if (isTaro) {
    imports.push("import { View, Text, Button, Image } from '@tarojs/components';");
  }
  for (const globalImport of profile.hostWrapper?.globalStyleImports ?? []) {
    imports.push(`import '${globalImport}';`);
  }
  imports.push(`import './${styleFilename}';`);

  for (const comp of usedManifestComponents.values()) {
    const spec =
      comp.exportKind === 'default' ? comp.componentName : `{ ${comp.componentName} }`;
    imports.push(`import ${spec} from '../../${comp.importPath}';`);
  }

  const stateBanner =
    profile.mode === 'greenfield'
      ? `\nexport type ViewState = 'loading' | 'empty' | 'error' | 'ready';\nexport interface ${componentName}Props {\n  state?: ViewState;\n}\n`
      : `\nexport interface ${componentName}Props {}\n`;

  const stateGuard =
    profile.mode === 'greenfield'
      ? `  const state = props.state ?? 'ready';\n  if (state === 'loading') return <${isTaro ? 'View' : 'div'} data-sturdy-state="loading">Loading...</${isTaro ? 'View' : 'div'}>;\n  if (state === 'empty') return <${isTaro ? 'View' : 'div'} data-sturdy-state="empty">No Data</${isTaro ? 'View' : 'div'}>;\n  if (state === 'error') return <${isTaro ? 'View' : 'div'} data-sturdy-state="error">Load Failed</${isTaro ? 'View' : 'div'}>;\n`
      : '';

  const taroNoteHeader = isTaro
    ? '// @sturdyui-taro-note: ensure virtualHost: true in custom components\n'
    : '';

  const tsxContent = `${taroNoteHeader}${imports.join('\n')}
${stateBanner}
export const ${componentName}: React.FC<${componentName}Props> = (${profile.mode === 'greenfield' ? 'props' : '_props'}) => {
${stateGuard}  return (
${jsxBody}
  );
};
`;

  const styleHeader =
    styleExt === 'less'
      ? `// Auto-generated by @sturdyui/project-profiler (${dialect})\n`
      : `/* Auto-generated by @sturdyui/project-profiler (${dialect}) */\n`;

  return {
    dialect,
    files: [
      {
        relativePath: `src/generated/${componentName}${isTaro ? '.taro' : ''}.tsx`,
        content: tsxContent,
      },
      {
        relativePath: `src/generated/${styleFilename}`,
        content: `${styleHeader}\n${cssRules.join('\n\n')}\n`,
      },
    ],
    snappedTokenReport: tracker.report,
  };
}

function generateSwiftUIBundle(
  intentDoc: DesignIntentDocument,
  profile: ProjectProfile
): GeneratedCodeBundle {
  const tracker = createSnapTracker(resolveEffectiveTokenMap(profile));
  const motionContract =
    profile.motionContract ?? createDefaultMotionContract('apple');
  const viewName = `${toSafeIdentifier(intentDoc.rootNode.name)}View`;

  const stickyFooters = intentDoc.rootNode.children.filter(
    (c) => c.semanticRole === 'sticky-footer' || c.elasticUX.pinning === 'fixed-bottom'
  );
  const bodyChildren = intentDoc.rootNode.children.filter(
    (c) => !stickyFooters.includes(c)
  );

  const renderSwiftNode = (node: IntentNode, indent: string): string => {
    // Record color/spacing snaps for report consistency
    tracker.snapColor(node.style.fillTokenOrHex);
    tracker.snapColor(node.style.textColorTokenOrHex);
    if (node.layout.gapPt > 0) tracker.snapSpace(node.layout.gapPt);

    const modifiers: string[] = [];
    const [ptT, ptR, ptB, ptL] = node.layout.paddingPt;
    if (ptT > 0 || ptR > 0 || ptB > 0 || ptL > 0) {
      modifiers.push(
        `.padding(EdgeInsets(top: ${ptT}, leading: ${ptL}, bottom: ${ptB}, trailing: ${ptR}))`
      );
    }
    if (node.elasticUX.widthPolicy === 'fill-available') {
      modifiers.push('.frame(maxWidth: .infinity, alignment: .leading)');
    }
    if (node.semanticRole === 'price-metric') {
      modifiers.push('.monospacedDigit()');
    }
    if (node.elasticUX.shrinkPriority === 0 && node.semanticRole === 'price-metric') {
      modifiers.push('.layoutPriority(1)');
      modifiers.push('.fixedSize(horizontal: true, vertical: false)');
    }
    if (node.elasticUX.textBehavior) {
      const ov = node.elasticUX.textBehavior.overflow;
      if (ov === 'ellipsis-1-line') {
        modifiers.push('.lineLimit(1)');
        modifiers.push('.truncationMode(.tail)');
      } else if (ov === 'clamp-2-lines') {
        modifiers.push('.lineLimit(2)');
        modifiers.push('.truncationMode(.tail)');
      } else if (ov === 'clamp-3-lines') {
        modifiers.push('.lineLimit(3)');
        modifiers.push('.truncationMode(.tail)');
      }
    }
    if (node.elasticUX.minTouchTargetPt) {
      modifiers.push(
        `.frame(minWidth: ${node.elasticUX.minTouchTargetPt.width}, minHeight: ${node.elasticUX.minTouchTargetPt.height})`
      );
    }
    if (node.style.fillTokenOrHex) {
      modifiers.push(`.background(Color(hex: "${node.style.fillTokenOrHex}"))`);
    }
    if (node.style.cornerRadiusPt && node.style.cornerRadiusPt[0] > 0) {
      modifiers.push(`.cornerRadius(${node.style.cornerRadiusPt[0]})`);
    }
    modifiers.push(`.accessibilityIdentifier("${node.id}")`);

    const modBlock = modifiers.map((m) => `\n${indent}${m}`).join('');

    if (node.style.typography && node.children.length === 0) {
      const text = escapeSwiftString(node.style.typography.sampleText);
      const weight =
        node.style.typography.fontWeight >= 700
          ? '.bold'
          : node.style.typography.fontWeight >= 600
            ? '.semibold'
            : '.regular';
      return `${indent}Text("${text}")\n${indent}.font(.system(size: ${node.style.typography.fontSizePt}, weight: ${weight}))${modBlock}`;
    }

    if (node.semanticRole === 'icon') {
      return `${indent}Image("${node.assetId ?? node.id}")\n${indent}.resizable()\n${indent}.scaledToFit()\n${indent}.frame(width: ${node.referenceBoxPt.width}, height: ${node.referenceBoxPt.height})${modBlock}`;
    }

    if (node.semanticRole === 'action-button') {
      const labelText =
        findFirstTextByRole(node, ['text-heading', 'text-body']) ?? node.name;
      return `${indent}Button(action: {}) {\n${indent}  Text("${escapeSwiftString(labelText)}")\n${indent}    .frame(maxWidth: .infinity)\n${indent}}${modBlock}`;
    }

    const containerKind =
      node.layout.mode === 'grid'
        ? `LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: ${node.layout.gapPt}), count: ${node.layout.gridColumns ?? 2}), spacing: ${node.layout.gapPt})`
        : node.layout.mode === 'absolute-overlay'
          ? 'ZStack(alignment: .topLeading)'
          : node.layout.mode === 'flex-row'
            ? `HStack(alignment: .center, spacing: ${node.layout.gapPt})`
            : `VStack(alignment: .leading, spacing: ${node.layout.gapPt})`;

    const useSpacer =
      node.layout.mode === 'flex-row' &&
      node.layout.justify === 'space-between' &&
      node.children.length === 2;

    const childLines = useSpacer
      ? [
          renderSwiftNode(node.children[0]!, `${indent}  `),
          `${indent}  Spacer(minLength: ${Math.max(8, node.layout.gapPt)})`,
          renderSwiftNode(node.children[1]!, `${indent}  `),
        ]
      : node.children.map((c) => renderSwiftNode(c, `${indent}  `));

    return `${indent}${containerKind} {\n${childLines.join('\n')}\n${indent}}${modBlock}`;
  };

  const footerSection =
    stickyFooters.length > 0
      ? `\n    .safeAreaInset(edge: .bottom) {\n${stickyFooters.map((f) => renderSwiftNode(f, '      ')).join('\n')}\n    }`
      : '';

  const swiftContent = `import SwiftUI

// Motion Contract: ${motionContract.id} (${motionContract.nativeMapping.ios})
public struct ${viewName}: View {
  public init() {}

  public var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: ${intentDoc.rootNode.layout.gapPt}) {
${bodyChildren.map((c) => renderSwiftNode(c, '        ')).join('\n')}
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }${footerSection}
    .accessibilityIdentifier("${intentDoc.rootNode.id}")
  }
}
`;

  return {
    dialect: 'ios-swiftui',
    files: [
      {
        relativePath: `Sources/Generated/${viewName}.swift`,
        content: swiftContent,
      },
    ],
    snappedTokenReport: tracker.report,
  };
}

export async function synthesizeDialectCode(
  intentDocInput: DesignIntentDocument,
  profileInput: ProjectProfile
): Promise<GeneratedCodeBundle> {
  const intentDoc = DesignIntentDocumentSchema.parse(intentDocInput);
  const profile = ProjectProfileSchema.parse(profileInput);

  switch (profile.targetDialect) {
    case 'ios-swiftui':
      return generateSwiftUIBundle(intentDoc, profile);
    case 'weapp-taro':
    case 'weapp-native':
      return generateReactOrTaroBundle(intentDoc, profile, 'weapp-taro');
    case 'h5-react':
    case 'h5-vue':
    default:
      return generateReactOrTaroBundle(intentDoc, profile, 'h5-react');
  }
}
