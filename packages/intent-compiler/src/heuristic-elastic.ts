import {
  createDefaultElasticUX,
  DesignIntentDocumentSchema,
  RawVisualDocumentSchema,
  type BoundingBoxPt,
  type DesignIntentDocument,
  type ElasticUXContract,
  type IntentNode,
  type NodeLayout,
  type NodeStyle,
  type QuantizeMode,
  type RawVisualDocument,
  type RawVisualNode,
  type SemanticRole,
} from '@sturdyui/protocol';
import {
  buildQuantizedStyleSystem,
  type QuantizedStyleSystem,
} from './style-quantizer';

export interface HeuristicCompileOptions {
  quantizeMode?: QuantizeMode;
  spacingGridUnitPt?: 4 | 8;
}

const PRICE_TEXT_REGEX =
  /([¥$€£￥]\s*[\d,]+(?:\.\d+)?)|(^[\d,]+(?:\.\d+)?\s*(?:元|USD|CNY|%|pt|件|期)$)/i;
const BUTTON_NAME_REGEX = /(btn|button|cta|submit|pay|confirm|action)/i;
const NAV_NAME_REGEX = /(nav|topbar|appbar|headerbar|navigation)/i;
const FOOTER_NAME_REGEX = /(footer|bottom|submitbar|actionbar|tabbar)/i;
const TAG_NAME_REGEX = /(tag|pill|badge|status|chip|label-badge)/i;
const INPUT_NAME_REGEX = /(input|field|searchbox|textfield|textarea)/i;
const INTERACTIVE_ICON_REGEX =
  /(back|close|chevron|arrow|search|menu|more|edit|delete|remove|share|help|info|btn|button|action|icon-nav|dismiss)/i;

function computeOverlapArea(a: BoundingBoxPt, b: BoundingBoxPt): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

function hasSignificantSiblingOverlap(children: RawVisualNode[]): boolean {
  for (let i = 0; i < children.length; i += 1) {
    for (let j = i + 1; j < children.length; j += 1) {
      const a = children[i]!.boxPt;
      const b = children[j]!.boxPt;
      const minArea = Math.min(a.width * a.height, b.width * b.height);
      if (minArea <= 0) continue;
      if (computeOverlapArea(a, b) / minArea > 0.15) {
        return true;
      }
    }
  }
  return false;
}

function hasOutOfBoundsBreakoutChild(parent: RawVisualNode): boolean {
  const p = parent.boxPt;
  return parent.children.some((child) => {
    const c = child.boxPt;
    return (
      c.x < p.x - 4 ||
      c.y < p.y - 4 ||
      c.x + c.width > p.x + p.width + 4 ||
      c.y + c.height > p.y + p.height + 4
    );
  });
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function detectMultiColumnGrid(
  children: RawVisualNode[]
): { columns: number; gapPt: number } | undefined {
  if (children.length < 4) {
    return undefined;
  }

  // Group children into horizontal rows by overlapping y-bands
  const sortedByY = [...children].sort((a, b) => a.boxPt.y - b.boxPt.y);
  const rows: RawVisualNode[][] = [];

  for (const child of sortedByY) {
    const cCenterY = child.boxPt.y + child.boxPt.height / 2;
    const targetRow = rows.find((row) => {
      const ref = row[0]!.boxPt;
      const refCenterY = ref.y + ref.height / 2;
      const tolerance = Math.max(10, Math.min(ref.height, child.boxPt.height) * 0.5);
      return Math.abs(cCenterY - refCenterY) <= tolerance;
    });
    if (targetRow) {
      targetRow.push(child);
    } else {
      rows.push([child]);
    }
  }

  if (rows.length < 2) {
    return undefined;
  }

  const rowLengths = rows.map((r) => r.length);
  const maxCols = Math.max(...rowLengths);
  if (maxCols < 2) {
    return undefined;
  }

  // All full rows (except possibly the final partial row) must match maxCols
  for (let i = 0; i < rows.length - 1; i += 1) {
    if (rows[i]!.length !== maxCols) {
      return undefined;
    }
  }

  const hGaps: number[] = [];
  const vGaps: number[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.boxPt.x - b.boxPt.x);
    for (let i = 1; i < row.length; i += 1) {
      const gap = row[i]!.boxPt.x - (row[i - 1]!.boxPt.x + row[i - 1]!.boxPt.width);
      if (gap >= 0) hGaps.push(gap);
    }
  }
  for (let r = 1; r < rows.length; r += 1) {
    const prevBottom = Math.max(...rows[r - 1]!.map((n) => n.boxPt.y + n.boxPt.height));
    const nextTop = Math.min(...rows[r]!.map((n) => n.boxPt.y));
    const gap = nextTop - prevBottom;
    if (gap >= 0) vGaps.push(gap);
  }

  const allGaps = [...hGaps, ...vGaps];
  return {
    columns: maxCols,
    gapPt: allGaps.length > 0 ? median(allGaps) : 8,
  };
}

function inferPaddingFromBoxes(
  parent: RawVisualNode,
  styleSys: QuantizedStyleSystem
): [number, number, number, number] {
  if (parent.layoutHint?.paddingPt) {
    return styleSys.quantizePadding(parent.layoutHint.paddingPt);
  }
  if (parent.children.length === 0) {
    return [0, 0, 0, 0];
  }
  const p = parent.boxPt;
  const minX = Math.min(...parent.children.map((c) => c.boxPt.x));
  const minY = Math.min(...parent.children.map((c) => c.boxPt.y));
  const maxR = Math.max(...parent.children.map((c) => c.boxPt.x + c.boxPt.width));
  const maxB = Math.max(...parent.children.map((c) => c.boxPt.y + c.boxPt.height));

  const top = Math.max(0, minY - p.y);
  const right = Math.max(0, p.x + p.width - maxR);
  const bottom = Math.max(0, p.y + p.height - maxB);
  const left = Math.max(0, minX - p.x);

  return styleSys.quantizePadding([top, right, bottom, left]);
}

export function inferNodeLayout(
  rawNode: RawVisualNode,
  styleSys: QuantizedStyleSystem
): NodeLayout {
  const paddingPt = inferPaddingFromBoxes(rawNode, styleSys);
  const hint = rawNode.layoutHint;

  if (rawNode.children.length === 0) {
    return {
      mode: hint?.direction === 'row' ? 'flex-row' : 'flex-col',
      gapPt: styleSys.quantizeSpacing(hint?.gapPt ?? 0),
      paddingPt,
      justify: hint?.justify ?? 'start',
      align: hint?.align ?? 'stretch',
    };
  }

  // Artistic freeform preserves overlapping / breakout layout as absolute-overlay
  if (
    styleSys.quantizeMode === 'artistic-freeform' &&
    !hint?.direction &&
    (hasSignificantSiblingOverlap(rawNode.children) ||
      hasOutOfBoundsBreakoutChild(rawNode))
  ) {
    return {
      mode: 'absolute-overlay',
      gapPt: styleSys.quantizeSpacing(hint?.gapPt ?? 0),
      paddingPt,
      justify: hint?.justify ?? 'start',
      align: hint?.align ?? 'start',
    };
  }

  // Explicit hint direction takes precedence unless grid is clearly inferred without direction hint
  if (!hint?.direction) {
    const grid = detectMultiColumnGrid(rawNode.children);
    if (grid) {
      return {
        mode: 'grid',
        gapPt: styleSys.quantizeSpacing(hint?.gapPt ?? grid.gapPt),
        paddingPt,
        justify: hint?.justify ?? 'start',
        align: hint?.align ?? 'stretch',
        gridColumns: grid.columns,
      };
    }
  }

  // Determine row vs col
  let mode: 'flex-row' | 'flex-col' = 'flex-col';
  if (hint?.direction === 'row') {
    mode = 'flex-row';
  } else if (hint?.direction === 'col') {
    mode = 'flex-col';
  } else if (rawNode.children.length >= 2) {
    const byX = [...rawNode.children].sort((a, b) => a.boxPt.x - b.boxPt.x);
    let horizontalPairs = 0;
    for (let i = 1; i < byX.length; i += 1) {
      const prev = byX[i - 1]!.boxPt;
      const curr = byX[i]!.boxPt;
      const yOverlap =
        Math.min(prev.y + prev.height, curr.y + curr.height) - Math.max(prev.y, curr.y);
      const minH = Math.max(1, Math.min(prev.height, curr.height));
      if (curr.x >= prev.x + prev.width - 2 && yOverlap / minH >= 0.35) {
        horizontalPairs += 1;
      }
    }
    if (horizontalPairs === byX.length - 1) {
      mode = 'flex-row';
    }
  }

  // Infer gapPt if not explicitly hinted
  let rawGap = hint?.gapPt;
  if (rawGap === undefined && rawNode.children.length >= 2) {
    if (mode === 'flex-row') {
      const sorted = [...rawNode.children].sort((a, b) => a.boxPt.x - b.boxPt.x);
      const gaps = sorted
        .slice(1)
        .map((n, idx) => n.boxPt.x - (sorted[idx]!.boxPt.x + sorted[idx]!.boxPt.width))
        .filter((g) => g >= 0);
      rawGap = gaps.length > 0 ? median(gaps) : 0;
    } else {
      const sorted = [...rawNode.children].sort((a, b) => a.boxPt.y - b.boxPt.y);
      const gaps = sorted
        .slice(1)
        .map((n, idx) => n.boxPt.y - (sorted[idx]!.boxPt.y + sorted[idx]!.boxPt.height))
        .filter((g) => g >= 0);
      rawGap = gaps.length > 0 ? median(gaps) : 0;
    }
  }

  return {
    mode,
    gapPt: styleSys.quantizeSpacing(rawGap ?? 0),
    paddingPt,
    justify: hint?.justify ?? 'start',
    align: hint?.align ?? (mode === 'flex-row' ? 'center' : 'stretch'),
  };
}

function containsActionOrPrice(node: RawVisualNode): boolean {
  if (BUTTON_NAME_REGEX.test(node.name)) return true;
  if (node.textPayload && PRICE_TEXT_REGEX.test(node.textPayload.content)) return true;
  return node.children.some((c) => containsActionOrPrice(c));
}

function isStickyFooterCandidate(
  node: RawVisualNode,
  isDirectRootChild: boolean,
  viewportPt: { width: number; height: number }
): boolean {
  if (!isDirectRootChild) return false;
  const bottomGap = viewportPt.height - (node.boxPt.y + node.boxPt.height);
  const wideEnough = node.boxPt.width >= viewportPt.width * 0.85;
  if (bottomGap > 36 || !wideEnough) return false;
  return containsActionOrPrice(node) || FOOTER_NAME_REGEX.test(node.name);
}

function isNavBarCandidate(
  node: RawVisualNode,
  isDirectRootChild: boolean,
  viewportPt: { width: number; height: number }
): boolean {
  if (!isDirectRootChild) return false;
  if (node.boxPt.y > 16 || node.boxPt.height > 120) return false;
  if (node.boxPt.width < viewportPt.width * 0.85) return false;
  if (NAV_NAME_REGEX.test(node.name)) return true;
  const hasIcon = node.children.some((c) => c.kind === 'icon');
  const hasCenteredTitle = node.children.some(
    (c) => c.kind === 'text' && c.textPayload?.textAlign === 'center'
  );
  return hasIcon && hasCenteredTitle;
}

export function inferSemanticRole(
  node: RawVisualNode,
  context: {
    isRoot: boolean;
    isDirectRootChild: boolean;
    parentRole?: SemanticRole;
    layoutMode: NodeLayout['mode'];
    viewportPt: { width: number; height: number };
  }
): SemanticRole {
  if (context.isRoot) return 'page-root';
  if (isStickyFooterCandidate(node, context.isDirectRootChild, context.viewportPt)) {
    return 'sticky-footer';
  }
  if (isNavBarCandidate(node, context.isDirectRootChild, context.viewportPt)) {
    return 'nav-bar';
  }

  if (node.kind === 'input' || INPUT_NAME_REGEX.test(node.name)) {
    return 'input-field';
  }
  if (node.kind === 'icon') {
    return 'icon';
  }
  if (node.kind === 'image') {
    return 'avatar-media';
  }

  if (node.kind === 'text') {
    const content = node.textPayload?.content.trim() ?? '';
    const fontSize = node.textPayload?.fontSizePt ?? 14;
    const fontWeight = node.textPayload?.fontWeight ?? 400;

    if (
      PRICE_TEXT_REGEX.test(content) ||
      /(price|amount|money|total|due|fee|metric)/i.test(node.name)
    ) {
      return 'price-metric';
    }
    if (TAG_NAME_REGEX.test(node.name)) {
      return 'tag-pill';
    }
    if (
      context.parentRole === 'nav-bar' ||
      fontSize >= 17 ||
      (fontSize >= 15 && fontWeight >= 600) ||
      /(title|heading|header)/i.test(node.name)
    ) {
      return 'text-heading';
    }
    if (fontSize <= 12 || /(caption|hint|sub|meta|time|date|tip|desc)/i.test(node.name)) {
      return 'text-caption';
    }
    return 'text-body';
  }

  // Containers / shapes
  if (
    BUTTON_NAME_REGEX.test(node.name) ||
    (context.parentRole === 'sticky-footer' &&
      node.boxPt.height >= 28 &&
      node.boxPt.height <= 64 &&
      Boolean(node.rawStyle?.fillHex))
  ) {
    return 'action-button';
  }

  if (
    TAG_NAME_REGEX.test(node.name) &&
    node.boxPt.height <= 36 &&
    node.boxPt.width <= 140
  ) {
    return 'tag-pill';
  }

  if (
    context.layoutMode === 'grid' ||
    /(list|grid|items|feed)/i.test(node.name)
  ) {
    return 'list-container';
  }

  if (
    /(row|item|line|cell)/i.test(node.name) ||
    (context.layoutMode === 'flex-row' && context.parentRole === 'section-card')
  ) {
    return 'list-row';
  }

  if (
    /(card|section|panel|block|box|banner|poster)/i.test(node.name) ||
    Boolean(node.rawStyle?.cornerRadiusPt) ||
    Boolean(node.rawStyle?.fillHex)
  ) {
    return 'section-card';
  }

  return context.layoutMode === 'flex-row' ? 'list-row' : 'section-card';
}

function buildNodeStyle(
  rawNode: RawVisualNode,
  styleSys: QuantizedStyleSystem
): NodeStyle {
  const style: NodeStyle = {};
  const fill = styleSys.resolveColor(rawNode.rawStyle?.fillHex);
  const text = styleSys.resolveColor(rawNode.rawStyle?.textColorHex);
  const border = styleSys.resolveColor(rawNode.rawStyle?.borderColorHex);

  if (fill) style.fillTokenOrHex = fill;
  if (text) style.textColorTokenOrHex = text;
  if (border) style.borderColorTokenOrHex = border;
  if (rawNode.rawStyle?.borderWidthPt !== undefined) {
    style.borderWidthPt = rawNode.rawStyle.borderWidthPt;
  }
  if (rawNode.rawStyle?.cornerRadiusPt) {
    style.cornerRadiusPt = styleSys.quantizeRadius(rawNode.rawStyle.cornerRadiusPt);
  }
  if (rawNode.textPayload) {
    style.typography = {
      fontSizePt: rawNode.textPayload.fontSizePt,
      fontWeight: rawNode.textPayload.fontWeight,
      lineHeightPt:
        rawNode.textPayload.lineHeightPt ??
        Math.round(rawNode.textPayload.fontSizePt * 1.4),
      textAlign: rawNode.textPayload.textAlign ?? 'left',
      sampleText: rawNode.textPayload.content,
    };
  }
  return style;
}

function subtreeHasRole(node: IntentNode, roles: ReadonlySet<SemanticRole>): boolean {
  if (roles.has(node.semanticRole)) return true;
  return node.children.some((c) => subtreeHasRole(c, roles));
}

const FLUID_TEXT_ROLES: ReadonlySet<SemanticRole> = new Set([
  'text-heading',
  'text-body',
  'text-caption',
]);

const RIGID_RIGHT_ROLES: ReadonlySet<SemanticRole> = new Set([
  'price-metric',
  'tag-pill',
  'action-button',
  'icon',
]);

function applyDefaultElasticContract(
  node: IntentNode,
  parentRole: SemanticRole | undefined,
  viewportPt: { width: number; height: number }
): void {
  const role = node.semanticRole;
  const box = node.referenceBoxPt;
  let contract: ElasticUXContract = createDefaultElasticUX();

  if (role === 'page-root') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'grow-with-content',
    });
  } else if (role === 'nav-bar') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'fixed-pt',
      pinning: 'sticky-top',
      safeAreaEdges: ['top'],
    });
  } else if (role === 'sticky-footer') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'grow-with-content',
      pinning: 'fixed-bottom',
      safeAreaEdges: ['bottom'],
    });
  } else if (role === 'section-card' || role === 'list-container' || role === 'list-row') {
    contract = createDefaultElasticUX({
      widthPolicy:
        box.width >= viewportPt.width * 0.7 || parentRole === 'page-root' || parentRole === 'section-card'
          ? 'fill-available'
          : 'hug-content',
      heightPolicy: 'grow-with-content',
    });
  } else if (role === 'action-button') {
    contract = createDefaultElasticUX({
      widthPolicy:
        parentRole === 'sticky-footer' && box.width >= viewportPt.width * 0.65
          ? 'fill-available'
          : 'hug-content',
      heightPolicy: 'fixed-pt',
      shrinkPriority: 0,
      minTouchTargetPt: { width: 44, height: 44 },
    });
  } else if (role === 'input-field') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'fixed-pt',
      shrinkPriority: 1,
      minTouchTargetPt: { width: 44, height: 44 },
    });
  } else if (role === 'icon') {
    const isInteractive =
      parentRole === 'nav-bar' ||
      parentRole === 'action-button' ||
      parentRole === 'sticky-footer' ||
      INTERACTIVE_ICON_REGEX.test(node.name) ||
      INTERACTIVE_ICON_REGEX.test(node.id);
    contract = createDefaultElasticUX({
      widthPolicy: 'fixed-pt',
      heightPolicy: 'fixed-pt',
      shrinkPriority: 0,
      ...(isInteractive ? { minTouchTargetPt: { width: 44, height: 44 } } : {}),
    });
  } else if (role === 'avatar-media') {
    contract = createDefaultElasticUX({
      widthPolicy: 'aspect-ratio',
      heightPolicy: 'fixed-pt',
      shrinkPriority: 0,
    });
  } else if (role === 'price-metric' || role === 'tag-pill') {
    contract = createDefaultElasticUX({
      widthPolicy: 'hug-content',
      heightPolicy: 'grow-with-content',
      shrinkPriority: 0,
      textBehavior: {
        overflow: 'ellipsis-1-line',
        crossAxisAlignOnWrap: 'keep-center',
      },
    });
  } else if (role === 'text-heading') {
    contract = createDefaultElasticUX({
      widthPolicy: parentRole === 'action-button' || parentRole === 'nav-bar' ? 'hug-content' : 'fill-available',
      heightPolicy: 'grow-with-content',
      shrinkPriority: parentRole === 'action-button' ? 0 : 1,
      textBehavior: {
        overflow:
          parentRole === 'nav-bar' || parentRole === 'action-button'
            ? 'ellipsis-1-line'
            : 'clamp-2-lines',
        crossAxisAlignOnWrap:
          parentRole === 'nav-bar' || parentRole === 'action-button'
            ? 'keep-center'
            : 'keep-top',
      },
    });
  } else if (role === 'text-body') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'grow-with-content',
      shrinkPriority: 2,
      textBehavior: {
        overflow: 'multi-line-wrap',
        crossAxisAlignOnWrap: 'keep-top',
      },
    });
  } else if (role === 'text-caption') {
    contract = createDefaultElasticUX({
      widthPolicy: 'fill-available',
      heightPolicy: 'grow-with-content',
      shrinkPriority: 2,
      textBehavior: {
        overflow: 'clamp-2-lines',
        crossAxisAlignOnWrap: 'keep-top',
      },
    });
  }

  node.elasticUX = contract;
}

function applyRowAntiSqueezeRules(node: IntentNode): void {
  if (node.layout.mode === 'flex-row' && node.children.length >= 2) {
    const sorted = [...node.children].sort(
      (a, b) => a.referenceBoxPt.x - b.referenceBoxPt.x
    );
    const leftChild = sorted[0]!;
    const rightChild = sorted[sorted.length - 1]!;

    const padLeft = node.layout.paddingPt[3];
    const padRight = node.layout.paddingPt[1];
    const innerWidth = Math.max(1, node.referenceBoxPt.width - padLeft - padRight);
    const occupiedWidth = sorted.reduce((sum, c) => sum + c.referenceBoxPt.width, 0);
    const freeWidth = Math.max(0, innerWidth - occupiedWidth);
    const freeRatio = freeWidth / innerWidth;

    const leftIsTextual = subtreeHasRole(leftChild, FLUID_TEXT_ROLES);
    const rightIsRigid =
      subtreeHasRole(rightChild, RIGID_RIGHT_ROLES) ||
      rightChild.style.typography?.textAlign === 'right';

    if (leftIsTextual && rightIsRigid && freeRatio >= 0.15) {
      node.layout.justify = 'space-between';

      // Left side: fluid & shrinkable with safe line clamp/ellipsis
      leftChild.elasticUX = {
        ...leftChild.elasticUX,
        widthPolicy: 'fill-available',
        shrinkPriority: Math.max(2, leftChild.elasticUX.shrinkPriority),
        ...(leftChild.style.typography
          ? {
              textBehavior: {
                overflow:
                  leftChild.semanticRole === 'text-caption'
                    ? 'ellipsis-1-line'
                    : 'clamp-2-lines',
                crossAxisAlignOnWrap: 'keep-top',
              },
            }
          : {}),
      };

      // Also ensure primary heading/text inside a fluid left container gets truncation
      if (!leftChild.style.typography) {
        for (const grand of leftChild.children) {
          if (FLUID_TEXT_ROLES.has(grand.semanticRole)) {
            grand.elasticUX = {
              ...grand.elasticUX,
              widthPolicy: 'fill-available',
              shrinkPriority: Math.max(2, grand.elasticUX.shrinkPriority),
              textBehavior: {
                overflow:
                  grand.semanticRole === 'text-caption'
                    ? 'ellipsis-1-line'
                    : 'clamp-2-lines',
                crossAxisAlignOnWrap: 'keep-top',
              },
            };
          }
        }
      }

      // Right side: rigid, zero compression
      rightChild.elasticUX = {
        ...rightChild.elasticUX,
        widthPolicy: 'hug-content',
        shrinkPriority: 0,
        ...(rightChild.style.typography
          ? {
              textBehavior: {
                overflow: 'ellipsis-1-line',
                crossAxisAlignOnWrap: 'keep-center',
              },
            }
          : {}),
      };
    }
  }

  for (const child of node.children) {
    applyRowAntiSqueezeRules(child);
  }
}

function applyStickyFooterCompensation(
  rootNode: IntentNode,
  styleSys: QuantizedStyleSystem
): void {
  const stickyFooters = rootNode.children.filter(
    (c) => c.semanticRole === 'sticky-footer' || c.elasticUX.pinning === 'fixed-bottom'
  );
  if (stickyFooters.length === 0) return;

  const maxFooterHeight = Math.max(
    ...stickyFooters.map((f) => f.referenceBoxPt.height)
  );
  const minRequired = maxFooterHeight + 16;
  const requiredBottomPadding =
    styleSys.quantizeMode === 'artistic-freeform'
      ? minRequired
      : Math.ceil(minRequired / styleSys.spacingGridUnitPt) *
        styleSys.spacingGridUnitPt;
  const [top, right, bottom, left] = rootNode.layout.paddingPt;
  rootNode.layout.paddingPt = [
    top,
    right,
    Math.max(bottom, requiredBottomPadding),
    left,
  ];
}

function compileNodeTree(
  rawNode: RawVisualNode,
  styleSys: QuantizedStyleSystem,
  context: {
    isRoot: boolean;
    isDirectRootChild: boolean;
    parentRole?: SemanticRole;
    viewportPt: { width: number; height: number };
  }
): IntentNode {
  const layout = inferNodeLayout(rawNode, styleSys);
  const semanticRole = inferSemanticRole(rawNode, {
    ...context,
    layoutMode: layout.mode,
  });
  const style = buildNodeStyle(rawNode, styleSys);

  const intentNode: IntentNode = {
    id: rawNode.id,
    name: rawNode.name,
    semanticRole,
    referenceBoxPt: rawNode.boxPt,
    layout,
    style,
    ...(rawNode.assetId ? { assetId: rawNode.assetId } : {}),
    ...(rawNode.figmaComponentKey
      ? { figmaComponentKey: rawNode.figmaComponentKey }
      : {}),
    elasticUX: createDefaultElasticUX(),
    children: [],
  };

  applyDefaultElasticContract(intentNode, context.parentRole, context.viewportPt);

  intentNode.children = rawNode.children.map((child) =>
    compileNodeTree(child, styleSys, {
      isRoot: false,
      isDirectRootChild: context.isRoot,
      parentRole: semanticRole,
      viewportPt: context.viewportPt,
    })
  );

  return intentNode;
}

export function compileHeuristicIntent(
  rawDocInput: RawVisualDocument,
  options: HeuristicCompileOptions = {}
): DesignIntentDocument {
  const rawDoc = RawVisualDocumentSchema.parse(rawDocInput);
  const quantizeMode: QuantizeMode = options.quantizeMode ?? 'strict-system';
  const spacingGridUnitPt: 4 | 8 = options.spacingGridUnitPt ?? 4;

  const styleSys = buildQuantizedStyleSystem(rawDoc, {
    quantizeMode,
    spacingGridUnitPt,
  });

  const rootNode = compileNodeTree(rawDoc.rootNode, styleSys, {
    isRoot: true,
    isDirectRootChild: false,
    viewportPt: rawDoc.viewportPt,
  });

  applyRowAntiSqueezeRules(rootNode);
  applyStickyFooterCompensation(rootNode, styleSys);

  return DesignIntentDocumentSchema.parse({
    irVersion: '1.0.0',
    sourceMeta: {
      sourceType: rawDoc.sourceType,
      rawReferenceImagePath: rawDoc.rawReferenceImagePath,
      referenceViewportPt: rawDoc.viewportPt,
      quantizeMode,
    },
    designLanguage: styleSys.designLanguage,
    assets: rawDoc.assets,
    rootNode,
  });
}
