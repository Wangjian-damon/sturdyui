import { converter, differenceCiede2000, formatHex, parse } from 'culori';
import type {
  DesignLanguage,
  QuantizeMode,
  RawVisualDocument,
  RawVisualNode,
} from '@sturdyui/protocol';

const toLab = converter('lab');
const deltaE2000 = differenceCiede2000();

export interface ColorCluster {
  canonicalHex: string;
  members: string[];
  totalArea: number;
  count: number;
  channels: Set<'fill' | 'text' | 'border'>;
  isRootFill: boolean;
  isActionOrMetric: boolean;
  semanticSlot?: string;
}

export interface QuantizeStyleOptions {
  quantizeMode?: QuantizeMode;
  spacingGridUnitPt?: 4 | 8;
  ciedeThreshold?: number;
}

export interface QuantizedStyleSystem {
  quantizeMode: QuantizeMode;
  spacingGridUnitPt: 4 | 8;
  designLanguage: DesignLanguage;
  clusters: ColorCluster[];
  colorLookup: Map<string, string>;
  colorToSlot: Map<string, string>;
  resolveColor(rawHex?: string): string | undefined;
  quantizeSpacing(valuePt: number): number;
  quantizePadding(
    paddingPt: [number, number, number, number]
  ): [number, number, number, number];
  quantizeRadius(
    radiusPt: [number, number, number, number]
  ): [number, number, number, number];
}

interface RawColorAccumulator {
  hex: string;
  totalArea: number;
  count: number;
  channels: Set<'fill' | 'text' | 'border'>;
  isRootFill: boolean;
  isActionOrMetric: boolean;
}

interface TypographyObservation {
  fontSizePt: number;
  fontWeight: number;
  lineHeightPt: number;
  count: number;
}

export function normalizeHexColor(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') {
    return undefined;
  }
  const parsed = parse(raw.trim());
  if (!parsed) {
    return undefined;
  }
  const hex = formatHex(parsed);
  return hex ? hex.toUpperCase() : undefined;
}

export function quantizeSpacingValue(
  valuePt: number,
  mode: QuantizeMode,
  gridUnitPt: 4 | 8 = 4
): number {
  const safeValue = Math.max(0, Number.isFinite(valuePt) ? valuePt : 0);
  if (mode === 'artistic-freeform') {
    return Math.round(safeValue * 100) / 100;
  }
  if (safeValue === 0) {
    return 0;
  }
  if (safeValue < 6) {
    const halfGrid = gridUnitPt === 8 ? 4 : 2;
    return Math.max(halfGrid, Math.round(safeValue / halfGrid) * halfGrid);
  }
  return Math.max(gridUnitPt, Math.round(safeValue / gridUnitPt) * gridUnitPt);
}

function quantizeRadiusValue(valuePt: number, mode: QuantizeMode): number {
  const safeValue = Math.max(0, Number.isFinite(valuePt) ? valuePt : 0);
  if (mode === 'artistic-freeform') {
    return Math.round(safeValue * 100) / 100;
  }
  if (safeValue === 0) {
    return 0;
  }
  if (safeValue >= 999) {
    return 999;
  }
  if (safeValue < 6) {
    return Math.round(safeValue / 2) * 2;
  }
  return Math.round(safeValue / 4) * 4;
}

function getLabMetrics(hex: string): { l: number; chroma: number } {
  const lab = toLab(hex);
  const l = typeof lab.l === 'number' ? lab.l : 50;
  const a = typeof lab.a === 'number' ? lab.a : 0;
  const b = typeof lab.b === 'number' ? lab.b : 0;
  return { l, chroma: Math.hypot(a, b) };
}

function isLikelyActionOrMetricNode(node: RawVisualNode): boolean {
  const name = node.name.toLowerCase();
  if (/btn|button|cta|submit|pay|confirm|price|amount|badge|tag|pill|accent|primary/.test(name)) {
    return true;
  }
  const content = node.textPayload?.content ?? '';
  return /[¥$€£￥]\s*[\d,]+/.test(content);
}

function collectObservations(
  node: RawVisualNode,
  isRoot: boolean,
  colors: Map<string, RawColorAccumulator>,
  radii: Set<number>,
  typography: TypographyObservation[]
): void {
  const area = Math.max(1, node.boxPt.width * node.boxPt.height);
  const actionOrMetric = isLikelyActionOrMetricNode(node);

  const recordColor = (
    rawHex: string | undefined,
    channel: 'fill' | 'text' | 'border',
    rootFill: boolean
  ) => {
    const hex = normalizeHexColor(rawHex);
    if (!hex) return;
    const existing = colors.get(hex);
    if (existing) {
      existing.totalArea += area;
      existing.count += 1;
      existing.channels.add(channel);
      existing.isRootFill = existing.isRootFill || rootFill;
      existing.isActionOrMetric = existing.isActionOrMetric || actionOrMetric;
    } else {
      colors.set(hex, {
        hex,
        totalArea: area,
        count: 1,
        channels: new Set([channel]),
        isRootFill: rootFill,
        isActionOrMetric: actionOrMetric,
      });
    }
  };

  recordColor(node.rawStyle?.fillHex, 'fill', isRoot);
  recordColor(node.rawStyle?.textColorHex, 'text', false);
  recordColor(node.rawStyle?.borderColorHex, 'border', false);

  if (node.rawStyle?.cornerRadiusPt) {
    for (const r of node.rawStyle.cornerRadiusPt) {
      if (r > 0) {
        radii.add(r);
      }
    }
  }

  if (node.textPayload) {
    const lineHeightPt =
      node.textPayload.lineHeightPt ?? Math.round(node.textPayload.fontSizePt * 1.4);
    typography.push({
      fontSizePt: node.textPayload.fontSizePt,
      fontWeight: node.textPayload.fontWeight,
      lineHeightPt,
      count: 1,
    });
  }

  for (const child of node.children) {
    collectObservations(child, false, colors, radii, typography);
  }
}

function clusterColors(
  rawColors: Map<string, RawColorAccumulator>,
  mode: QuantizeMode,
  threshold: number
): {
  clusters: ColorCluster[];
  colorLookup: Map<string, string>;
} {
  const sorted = [...rawColors.values()].sort((a, b) => {
    if (b.totalArea !== a.totalArea) return b.totalArea - a.totalArea;
    if (b.count !== a.count) return b.count - a.count;
    return a.hex.localeCompare(b.hex);
  });

  const clusters: ColorCluster[] = [];
  const colorLookup = new Map<string, string>();

  for (const obs of sorted) {
    let matchedCluster: ColorCluster | undefined;
    if (mode === 'strict-system' && threshold > 0) {
      let bestDelta = Number.POSITIVE_INFINITY;
      for (const cluster of clusters) {
        const delta = deltaE2000(obs.hex, cluster.canonicalHex);
        // Protect figure-ground separation between root canvas (bgPrimary) and child card surfaces
        // (e.g. #F6F7F9 canvas vs #FFFFFF elevated card have ΔE00 ≈ 2.4 but are distinct surfaces)
        const crossesRootSurfaceBoundary =
          cluster.isRootFill !== obs.isRootFill &&
          cluster.channels.has('fill') &&
          obs.channels.has('fill');
        const effectiveThreshold = crossesRootSurfaceBoundary
          ? Math.min(threshold, 1.0)
          : threshold;
        if (delta <= effectiveThreshold && delta < bestDelta) {
          bestDelta = delta;
          matchedCluster = cluster;
        }
      }
    }

    if (matchedCluster) {
      matchedCluster.members.push(obs.hex);
      matchedCluster.totalArea += obs.totalArea;
      matchedCluster.count += obs.count;
      for (const ch of obs.channels) {
        matchedCluster.channels.add(ch);
      }
      matchedCluster.isRootFill = matchedCluster.isRootFill || obs.isRootFill;
      matchedCluster.isActionOrMetric =
        matchedCluster.isActionOrMetric || obs.isActionOrMetric;
      colorLookup.set(obs.hex, matchedCluster.canonicalHex);
    } else {
      const created: ColorCluster = {
        canonicalHex: obs.hex,
        members: [obs.hex],
        totalArea: obs.totalArea,
        count: obs.count,
        channels: new Set(obs.channels),
        isRootFill: obs.isRootFill,
        isActionOrMetric: obs.isActionOrMetric,
      };
      clusters.push(created);
      colorLookup.set(obs.hex, obs.hex);
    }
  }

  return { clusters, colorLookup };
}

function assignSemanticPaletteSlots(clusters: ColorCluster[]): {
  palette: Record<string, string>;
  colorToSlot: Map<string, string>;
} {
  const palette: Record<string, string> = {};
  const colorToSlot = new Map<string, string>();
  const assigned = new Set<ColorCluster>();

  const claim = (slot: string, cluster: ColorCluster | undefined) => {
    if (!cluster || assigned.has(cluster)) return;
    cluster.semanticSlot = slot;
    palette[slot] = cluster.canonicalHex;
    colorToSlot.set(cluster.canonicalHex, slot);
    assigned.add(cluster);
  };

  // 1. bgPrimary: root fill or largest neutral background fill
  const rootCluster = clusters.find((c) => c.isRootFill);
  claim('bgPrimary', rootCluster);

  // 2. surfaceCard: high-lightness fill surface distinct from bgPrimary
  const surfaceCluster = clusters
    .filter((c) => !assigned.has(c) && c.channels.has('fill'))
    .map((c) => ({ cluster: c, metrics: getLabMetrics(c.canonicalHex) }))
    .filter((x) => x.metrics.l >= 85 && x.metrics.chroma < 12)
    .sort((a, b) => b.cluster.totalArea - a.cluster.totalArea)[0]?.cluster;
  claim('surfaceCard', surfaceCluster);

  // 3. brandAccent: highest chroma cluster (preferring action/metric nodes)
  const accentCluster = clusters
    .filter((c) => !assigned.has(c))
    .map((c) => ({ cluster: c, metrics: getLabMetrics(c.canonicalHex) }))
    .filter((x) => x.metrics.chroma >= 18)
    .sort((a, b) => {
      const aBoost = a.cluster.isActionOrMetric ? 1 : 0;
      const bBoost = b.cluster.isActionOrMetric ? 1 : 0;
      if (bBoost !== aBoost) return bBoost - aBoost;
      if (b.metrics.chroma !== a.metrics.chroma) return b.metrics.chroma - a.metrics.chroma;
      return b.cluster.totalArea - a.cluster.totalArea;
    })[0]?.cluster;
  claim('brandAccent', accentCluster);

  // 4. textPrimary: darkest neutral text color
  const textCandidates = clusters
    .filter((c) => !assigned.has(c) && c.channels.has('text'))
    .map((c) => ({ cluster: c, metrics: getLabMetrics(c.canonicalHex) }))
    .filter((x) => x.metrics.l <= 75)
    .sort((a, b) => a.metrics.l - b.metrics.l);
  claim('textPrimary', textCandidates[0]?.cluster);
  claim('textSecondary', textCandidates[1]?.cluster);

  // 5. borderSubtle: border cluster
  const borderCluster = clusters
    .filter((c) => !assigned.has(c) && c.channels.has('border'))
    .sort((a, b) => b.totalArea - a.totalArea)[0];
  claim('borderSubtle', borderCluster);

  // 6. Remaining distinct clusters
  let extraIndex = 1;
  for (const cluster of clusters) {
    if (!assigned.has(cluster)) {
      claim(`accent${extraIndex}`, cluster);
      extraIndex += 1;
    }
  }

  return { palette, colorToSlot };
}

function buildTypographyScale(
  observations: TypographyObservation[],
  mode: QuantizeMode
): DesignLanguage['typographyScale'] {
  if (observations.length === 0) {
    return [
      {
        role: 'body',
        fontSizePt: 14,
        fontWeight: 400,
        lineHeightRatio: 1.4,
      },
    ];
  }

  const buckets: TypographyObservation[] = [];
  for (const obs of observations) {
    const found = buckets.find((b) =>
      mode === 'strict-system'
        ? Math.abs(b.fontSizePt - obs.fontSizePt) <= 1 &&
          Math.abs(b.fontWeight - obs.fontWeight) <= 100
        : b.fontSizePt === obs.fontSizePt && b.fontWeight === obs.fontWeight
    );
    if (found) {
      found.count += obs.count;
    } else {
      buckets.push({ ...obs });
    }
  }

  buckets.sort((a, b) => {
    if (b.fontSizePt !== a.fontSizePt) return b.fontSizePt - a.fontSizePt;
    return b.fontWeight - a.fontWeight;
  });

  const roleCounts = new Map<string, number>();
  return buckets.map((b) => {
    let baseRole = 'body';
    if (b.fontSizePt >= 22) {
      baseRole = 'display';
    } else if (b.fontSizePt >= 16 || (b.fontSizePt >= 15 && b.fontWeight >= 600)) {
      baseRole = 'heading';
    } else if (b.fontSizePt <= 12) {
      baseRole = 'caption';
    }
    const prev = roleCounts.get(baseRole) ?? 0;
    roleCounts.set(baseRole, prev + 1);
    const role = prev === 0 ? baseRole : `${baseRole}-${prev + 1}`;
    const lineHeightRatio = Math.max(
      1,
      Math.round((b.lineHeightPt / b.fontSizePt) * 100) / 100
    );
    return {
      role,
      fontSizePt: b.fontSizePt,
      fontWeight: b.fontWeight,
      lineHeightRatio,
    };
  });
}

export function buildQuantizedStyleSystem(
  rawDoc: RawVisualDocument,
  options: QuantizeStyleOptions = {}
): QuantizedStyleSystem {
  const quantizeMode: QuantizeMode = options.quantizeMode ?? 'strict-system';
  const spacingGridUnitPt: 4 | 8 = options.spacingGridUnitPt ?? 4;
  const ciedeThreshold = options.ciedeThreshold ?? 2.5;

  const rawColors = new Map<string, RawColorAccumulator>();
  const rawRadii = new Set<number>();
  const rawTypography: TypographyObservation[] = [];

  collectObservations(rawDoc.rootNode, true, rawColors, rawRadii, rawTypography);

  const { clusters, colorLookup } = clusterColors(
    rawColors,
    quantizeMode,
    ciedeThreshold
  );
  const { palette, colorToSlot } = assignSemanticPaletteSlots(clusters);

  const cornerRadiusScalePt = [
    ...new Set(
      [...rawRadii]
        .map((r) => quantizeRadiusValue(r, quantizeMode))
        .filter((r) => r > 0)
    ),
  ].sort((a, b) => a - b);

  const typographyScale = buildTypographyScale(rawTypography, quantizeMode);

  const designLanguage: DesignLanguage = {
    spacingGridUnitPt,
    palette,
    cornerRadiusScalePt,
    typographyScale,
  };

  return {
    quantizeMode,
    spacingGridUnitPt,
    designLanguage,
    clusters,
    colorLookup,
    colorToSlot,
    resolveColor(rawHex?: string): string | undefined {
      const normalized = normalizeHexColor(rawHex);
      if (!normalized) return undefined;
      return colorLookup.get(normalized) ?? normalized;
    },
    quantizeSpacing(valuePt: number): number {
      return quantizeSpacingValue(valuePt, quantizeMode, spacingGridUnitPt);
    },
    quantizePadding(
      paddingPt: [number, number, number, number]
    ): [number, number, number, number] {
      return [
        quantizeSpacingValue(paddingPt[0], quantizeMode, spacingGridUnitPt),
        quantizeSpacingValue(paddingPt[1], quantizeMode, spacingGridUnitPt),
        quantizeSpacingValue(paddingPt[2], quantizeMode, spacingGridUnitPt),
        quantizeSpacingValue(paddingPt[3], quantizeMode, spacingGridUnitPt),
      ];
    },
    quantizeRadius(
      radiusPt: [number, number, number, number]
    ): [number, number, number, number] {
      return [
        quantizeRadiusValue(radiusPt[0], quantizeMode),
        quantizeRadiusValue(radiusPt[1], quantizeMode),
        quantizeRadiusValue(radiusPt[2], quantizeMode),
        quantizeRadiusValue(radiusPt[3], quantizeMode),
      ];
    },
  };
}
