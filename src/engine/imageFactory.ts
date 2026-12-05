import type {
  DefectType,
  GroundTruthRecord,
  ImageMetadata,
  OcclusionRegion,
  PanelRecord,
  SceneConfig,
  SectionSummary,
  ShadowRegion,
} from '../shared/types';
import { fnv1aHash, SeededRNG } from './prng';

function rectEllipseOverlapRatio(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  shadow: ShadowRegion
): number {
  // Sample 5x5 grid points inside panel rectangle for accurate deterministic overlap estimation
  let hits = 0;
  const total = 25;
  const cos = Math.cos(-shadow.rotation);
  const sin = Math.sin(-shadow.rotation);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const px = rx + ((i + 0.5) / 5) * rw - shadow.x;
      const py = ry + ((j + 0.5) / 5) * rh - shadow.y;
      const tx = px * cos - py * sin;
      const ty = px * sin + py * cos;
      const norm = (tx * tx) / (shadow.rx * shadow.rx) + (ty * ty) / (shadow.ry * shadow.ry);
      if (norm <= 1.0) hits++;
    }
  }
  return hits / total;
}

function pointInPolygon(px: number, py: number, pts: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function rectPolygonOverlapRatio(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  pts: Array<{ x: number; y: number }>
): number {
  let hits = 0;
  const total = 25;
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const px = rx + ((i + 0.5) / 5) * rw;
      const py = ry + ((j + 0.5) / 5) * rh;
      if (pointInPolygon(px, py, pts)) hits++;
    }
  }
  return hits / total;
}

export function buildGroundTruthFromMetadata(metadata: ImageMetadata): GroundTruthRecord {
  const defectCounts: Record<Exclude<DefectType, 'none'>, number> = {
    dust: 0,
    cracked: 0,
    broken: 0,
    discoloration: 0,
  };
  const defectivePanelIds: string[] = [];
  const shadedCleanPanelIds: string[] = [];
  let totalVisiblePanels = 0;

  for (const p of metadata.panels) {
    if (p.visibilityStatus !== 'heavily_occluded') {
      totalVisiblePanels++;
    }
    if (p.defectType !== 'none') {
      defectCounts[p.defectType] += 1;
      defectivePanelIds.push(p.panelId);
    } else if (p.shadedRatio >= 0.25) {
      shadedCleanPanelIds.push(p.panelId);
    }
  }

  return {
    imageId: metadata.imageId,
    seed: metadata.seed,
    totalDefective: defectivePanelIds.length,
    totalVisiblePanels,
    defectCounts,
    defectivePanelIds,
    shadedCleanPanelIds,
    sectionSummaries: metadata.sections,
    reproducibilityChecksum: metadata.metadataHash,
  };
}

export function generateSceneMetadata(
  config: SceneConfig,
  customImageId?: string
): { metadata: ImageMetadata; groundTruth: GroundTruthRecord } {
  const rng = new SeededRNG(config.seed);
  const imageId = customImageId || `img_${config.family}_${config.seed}_${fnv1aHash(JSON.stringify(config)).slice(0, 6)}`;

  const marginLeft = Math.round(config.resolutionWidth * 0.085);
  const marginRight = Math.round(config.resolutionWidth * 0.055);
  const marginTop = Math.round(config.resolutionHeight * 0.12);
  const marginBottom = Math.round(config.resolutionHeight * 0.085);

  const availW = config.resolutionWidth - marginLeft - marginRight;
  const availH = config.resolutionHeight - marginTop - marginBottom;

  const sectionsCount = Math.max(1, Math.min(6, config.sectionsCount));
  // Partition columns into sections horizontally (or 2x2 grid if 4 sections and rows >= 4)
  const useGridSections = sectionsCount === 4 && config.rows >= 4 && config.cols >= 4;
  const sectionCols = useGridSections ? 2 : sectionsCount;
  const sectionRows = useGridSections ? 2 : 1;

  const sectionGapX = sectionCols > 1 ? Math.max(18, config.panelSpacing * 2.5) : 0;
  const sectionGapY = sectionRows > 1 ? Math.max(20, config.panelSpacing * 2.5) : 0;

  const totalGapX = (config.cols - 1) * config.panelSpacing + (sectionCols - 1) * sectionGapX;
  const totalGapY = (config.rows - 1) * config.panelSpacing + (sectionRows - 1) * sectionGapY;

  const maxPanelW = (availW - totalGapX) / config.cols;
  const maxPanelH = (availH - totalGapY) / config.rows;

  const effectiveAspect =
    config.orientation === 'portrait'
      ? 1 / Math.max(1.15, config.panelAspectRatio)
      : config.orientation === 'tilted'
      ? config.panelAspectRatio * 1.15
      : config.panelAspectRatio;

  let panelW = maxPanelW;
  let panelH = panelW / effectiveAspect;
  if (panelH > maxPanelH) {
    panelH = maxPanelH;
    panelW = panelH * effectiveAspect;
  }
  panelW = Math.max(16, Math.floor(panelW));
  panelH = Math.max(14, Math.floor(panelH));

  const totalGridW = config.cols * panelW + totalGapX;
  const totalGridH = config.rows * panelH + totalGapY;
  const originX = marginLeft + Math.floor((availW - totalGridW) / 2);
  const originY = marginTop + Math.floor((availH - totalGridH) / 2);

  // Determine section assignment per (row, col)
  const getSectionIndex = (r: number, c: number): number => {
    const colBucket = Math.min(sectionCols - 1, Math.floor(((c - 1) * sectionCols) / config.cols));
    const rowBucket = Math.min(sectionRows - 1, Math.floor(((r - 1) * sectionRows) / config.rows));
    return rowBucket * sectionCols + colBucket;
  };

  const sectionNames = ['SEC-A', 'SEC-B', 'SEC-C', 'SEC-D', 'SEC-E', 'SEC-F'];

  // Determine active defect pool from selected conditions
  const activeDefectPool: Array<Exclude<DefectType, 'none'>> = [];
  if (config.conditions.includes('mixed_defects')) {
    activeDefectPool.push('dust', 'cracked', 'broken', 'discoloration');
  } else {
    if (config.conditions.includes('dust')) activeDefectPool.push('dust');
    if (config.conditions.includes('cracked')) activeDefectPool.push('cracked');
    if (config.conditions.includes('broken')) activeDefectPool.push('broken');
    if (config.conditions.includes('discoloration')) activeDefectPool.push('discoloration');
  }
  const isCleanOnly = config.conditions.length === 1 && config.conditions[0] === 'clean';
  if (!isCleanOnly && activeDefectPool.length === 0) {
    // User chose shadows/occlusion/illumination + maybe implicit defects if density > 0
    if (config.defectDensity > 0) {
      activeDefectPool.push('cracked', 'dust');
    }
  }

  // Generate shadows if enabled
  const shadows: ShadowRegion[] = [];
  const hasShadows =
    config.conditions.includes('partial_shadows') || config.difficulty === 'Hard' || config.difficulty === 'Expert';
  if (hasShadows) {
    const shadowCount = config.visualComplexity === 'high' ? 3 : config.visualComplexity === 'medium' ? 2 : 1;
    for (let s = 0; s < shadowCount; s++) {
      shadows.push({
        id: `shd_${s + 1}`,
        type: s % 2 === 0 ? 'cloud' : 'structure',
        x: originX + rng.range(0.15, 0.85) * totalGridW,
        y: originY + rng.range(0.15, 0.85) * totalGridH,
        rx: rng.range(0.14, 0.28) * totalGridW,
        ry: rng.range(0.12, 0.24) * totalGridH,
        rotation: rng.range(-0.6, 0.6),
        opacity: rng.range(0.42, 0.58),
      });
    }
  }

  // Generate occlusions if enabled
  const occlusions: OcclusionRegion[] = [];
  const hasOcclusion = config.conditions.includes('partial_occlusion') || config.difficulty === 'Expert';
  if (hasOcclusion) {
    const occType: OcclusionRegion['type'] = rng.pick(['boom_arm', 'foliage', 'tarp_overhang']);
    const corner = rng.int(0, 3);
    const spanW = rng.range(0.18, 0.3) * totalGridW;
    const spanH = rng.range(0.16, 0.28) * totalGridH;
    let pts: Array<{ x: number; y: number }>;
    if (corner === 0) {
      pts = [
        { x: originX - 10, y: originY - 10 },
        { x: originX + spanW, y: originY - 10 },
        { x: originX + spanW * 0.6, y: originY + spanH },
        { x: originX - 10, y: originY + spanH * 0.75 },
      ];
    } else if (corner === 1) {
      const right = originX + totalGridW + 10;
      pts = [
        { x: right, y: originY - 10 },
        { x: right, y: originY + spanH * 0.8 },
        { x: right - spanW * 0.65, y: originY + spanH },
        { x: right - spanW, y: originY - 10 },
      ];
    } else {
      const bottom = originY + totalGridH + 10;
      pts = [
        { x: originX - 10, y: bottom },
        { x: originX - 10, y: bottom - spanH * 0.75 },
        { x: originX + spanW * 0.7, y: bottom - spanH },
        { x: originX + spanW, y: bottom },
      ];
    }
    occlusions.push({
      id: 'occ_1',
      label: occType === 'boom_arm' ? 'Inspection Boom Arm' : occType === 'foliage' ? 'Tree Canopy Overhang' : 'Maintenance Tarp',
      type: occType,
      points: pts,
      affectedPanelIds: [],
    });
  }

  // Build panels with deterministic coordinates
  const panels: PanelRecord[] = [];
  const uneven = config.conditions.includes('uneven_illumination') || config.difficulty === 'Hard' || config.difficulty === 'Expert';
  const sunAzimuthDeg = rng.int(110, 250);
  const sunElevationDeg = rng.int(32, 68);

  for (let r = 1; r <= config.rows; r++) {
    for (let c = 1; c <= config.cols; c++) {
      const secIdx = getSectionIndex(r, c);
      const colBucket = Math.min(sectionCols - 1, Math.floor(((c - 1) * sectionCols) / config.cols));
      const rowBucket = Math.min(sectionRows - 1, Math.floor(((r - 1) * sectionRows) / config.rows));
      const staggerOffset = config.layout === 'staggered' && r % 2 === 0 ? Math.floor(panelW * 0.22) : 0;
      const corridorGap =
        config.layout === 'corridor' && r > Math.floor(config.rows / 2) ? Math.max(12, config.panelSpacing * 2) : 0;

      const x = originX + (c - 1) * (panelW + config.panelSpacing) + colBucket * sectionGapX + staggerOffset;
      const y = originY + (r - 1) * (panelH + config.panelSpacing) + rowBucket * sectionGapY + corridorGap;

      let shadedRatio = 0;
      for (const sh of shadows) {
        shadedRatio = Math.max(shadedRatio, rectEllipseOverlapRatio(x, y, panelW, panelH, sh));
      }

      let occlusionRatio = 0;
      for (const occ of occlusions) {
        const ratio = rectPolygonOverlapRatio(x, y, panelW, panelH, occ.points);
        if (ratio > 0.1) {
          occ.affectedPanelIds.push(`R${r}-C${c}`);
        }
        occlusionRatio = Math.max(occlusionRatio, ratio);
      }

      const visibilityStatus: PanelRecord['visibilityStatus'] =
        occlusionRatio >= 0.72 ? 'heavily_occluded' : occlusionRatio >= 0.25 ? 'partially_occluded' : 'visible';

      const normX = (c - 1) / Math.max(1, config.cols - 1);
      const normY = (r - 1) / Math.max(1, config.rows - 1);
      const illuminationFactor = uneven
        ? Number((0.68 + 0.52 * (0.65 * normX + 0.35 * (1 - normY))).toFixed(2))
        : 1.0;

      panels.push({
        panelId: `R${r}-C${c}`,
        row: r,
        col: c,
        sectionId: sectionNames[secIdx],
        x,
        y,
        width: panelW,
        height: panelH,
        defectType: 'none',
        defectSeverity: 0,
        shadedRatio: Number(shadedRatio.toFixed(2)),
        occlusionRatio: Number(occlusionRatio.toFixed(2)),
        visibilityStatus,
        illuminationFactor,
      });
    }
  }

  // Assign defects deterministically to visible / partially occluded panels (never hide a critical defect under heavy occlusion)
  if (!isCleanOnly && activeDefectPool.length > 0) {
    const eligible = panels.filter((p) => p.visibilityStatus !== 'heavily_occluded');
    const targetDefectCount = Math.max(
      1,
      Math.min(eligible.length - 1, Math.round(panels.length * Math.max(0.05, config.defectDensity)))
    );

    let orderedCandidates: PanelRecord[];
    if (config.defectDistribution === 'clustered') {
      const anchor = rng.pick(eligible);
      orderedCandidates = [...eligible].sort((a, b) => {
        const da = Math.hypot(a.row - anchor.row, a.col - anchor.col) + rng.range(0, 1.4);
        const db = Math.hypot(b.row - anchor.row, b.col - anchor.col) + rng.range(0, 1.4);
        return da - db;
      });
    } else if (config.defectDistribution === 'edge_weighted') {
      orderedCandidates = [...eligible].sort((a, b) => {
        const ea = Math.min(a.row - 1, config.rows - a.row, a.col - 1, config.cols - a.col) + rng.range(0, 1.2);
        const eb = Math.min(b.row - 1, config.rows - b.row, b.col - 1, config.cols - b.col) + rng.range(0, 1.2);
        return ea - eb;
      });
    } else {
      orderedCandidates = rng.shuffle(eligible);
    }

    const chosen = orderedCandidates.slice(0, targetDefectCount);
    // Guarantee at least 1 unique cracked or broken panel when pool allows, enabling unambiguous localization tasks
    chosen.forEach((panel, idx) => {
      let dtype: Exclude<DefectType, 'none'>;
      if (idx === 0 && activeDefectPool.includes('cracked')) {
        dtype = 'cracked';
      } else if (idx === 1 && activeDefectPool.includes('broken')) {
        dtype = 'broken';
      } else {
        dtype = rng.pick(activeDefectPool);
      }
      panel.defectType = dtype;
      panel.defectSeverity = Number(rng.range(0.65, 0.98).toFixed(2));
    });
  }

  // Compute Section Summaries
  const severityWeights: Record<DefectType, number> = {
    none: 0,
    dust: 1,
    discoloration: 1.5,
    cracked: 2,
    broken: 3,
  };

  const sectionBuckets = new Map<string, PanelRecord[]>();
  for (let i = 0; i < sectionsCount; i++) {
    sectionBuckets.set(sectionNames[i], []);
  }
  for (const p of panels) {
    sectionBuckets.get(p.sectionId)?.push(p);
  }

  const sections: SectionSummary[] = [];
  for (const [secId, secPanels] of sectionBuckets.entries()) {
    if (secPanels.length === 0) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const breakdown: Record<Exclude<DefectType, 'none'>, number> = {
      dust: 0,
      cracked: 0,
      broken: 0,
      discoloration: 0,
    };
    let defectivePanels = 0;
    let shadedPanels = 0;
    let occludedPanels = 0;
    let priorityScore = 0;

    for (const p of secPanels) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + p.width);
      maxY = Math.max(maxY, p.y + p.height);
      if (p.defectType !== 'none') {
        defectivePanels++;
        breakdown[p.defectType]++;
        priorityScore += severityWeights[p.defectType];
      }
      if (p.shadedRatio >= 0.25) shadedPanels++;
      if (p.occlusionRatio >= 0.25) occludedPanels++;
    }

    sections.push({
      sectionId: secId,
      label: secId.replace('SEC-', 'Section '),
      totalPanels: secPanels.length,
      defectivePanels,
      defectRatioPct: Number(((defectivePanels / secPanels.length) * 100).toFixed(1)),
      shadedPanels,
      occludedPanels,
      weightedPriorityScore: Number(priorityScore.toFixed(1)),
      defectBreakdown: breakdown,
      bounds: {
        x: minX - 6,
        y: minY - 6,
        width: maxX - minX + 12,
        height: maxY - minY + 12,
      },
    });
  }

  const metadataCore = {
    imageId,
    family: config.family,
    seed: config.seed,
    width: config.resolutionWidth,
    height: config.resolutionHeight,
    rows: config.rows,
    cols: config.cols,
    totalPanels: panels.length,
    sections,
    panels,
    shadows,
    occlusions,
    lightingConditions: {
      sunAzimuthDeg,
      sunElevationDeg,
      unevenIllumination: uneven,
      ambientLevel: uneven ? 0.72 : 0.94,
    },
    config,
  };

  const metadataHash = fnv1aHash(JSON.stringify(metadataCore));
  const metadata: ImageMetadata = {
    ...metadataCore,
    metadataHash,
  };

  const groundTruth = buildGroundTruthFromMetadata(metadata);

  return { metadata, groundTruth };
}
