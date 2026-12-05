import type { DefectType, ImageMetadata, PanelRecord, SceneConfig } from '../shared/types';
import { SeededRNG } from './prng';

function drawSubstrate(
  ctx: CanvasRenderingContext2D,
  metadata: ImageMetadata,
  rng: SeededRNG
): void {
  const { width, height, family } = metadata;

  // Sunlit terrain by family (warm desert sand, sunlit architectural roof, brushed aluminum lab bench)
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (family === 'solar_farm') {
    grad.addColorStop(0, '#EFE3D3');
    grad.addColorStop(1, '#DFCEB8');
  } else if (family === 'pv_array') {
    grad.addColorStop(0, '#EAE5DF');
    grad.addColorStop(1, '#D8CFC6');
  } else {
    grad.addColorStop(0, '#E8ECEF');
    grad.addColorStop(1, '#D5DCE3');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle substrate grid / expansion joints
  ctx.strokeStyle = 'rgba(120, 90, 60, 0.08)';
  ctx.lineWidth = 1;
  const step = family === 'solar_section' ? 40 : 28;
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Subtle deterministic mineral/gravel speckles
  const speckleCount = Math.min(900, Math.floor((width * height) / 1400));
  for (let i = 0; i < speckleCount; i++) {
    const sx = rng.range(0, width);
    const sy = rng.range(0, height);
    const alpha = rng.range(0.05, 0.14);
    ctx.fillStyle = i % 2 === 0 ? `rgba(140, 105, 72, ${alpha})` : `rgba(255, 252, 245, ${alpha + 0.1})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
}

function drawDefectOverlay(
  ctx: CanvasRenderingContext2D,
  panel: PanelRecord,
  defectType: DefectType,
  rng: SeededRNG
): void {
  const { x, y, width, height } = panel;
  if (defectType === 'none') return;

  if (defectType === 'dust') {
    // Warm ochre/sand particulate haze across panel surface
    const dustGrad = ctx.createLinearGradient(x, y, x + width, y + height);
    dustGrad.addColorStop(0, 'rgba(212, 169, 106, 0.62)');
    dustGrad.addColorStop(0.55, 'rgba(184, 140, 82, 0.72)');
    dustGrad.addColorStop(1, 'rgba(222, 182, 122, 0.56)');
    ctx.fillStyle = dustGrad;
    ctx.fillRect(x + 2, y + 2, width - 4, height - 4);

    // Granular dust drifts
    const specks = Math.max(18, Math.floor((width * height) / 90));
    for (let i = 0; i < specks; i++) {
      const dx = x + 3 + rng.range(0, Math.max(2, width - 6));
      const dy = y + 3 + rng.range(0, Math.max(2, height - 6));
      const r = rng.range(0.8, 2.2);
      ctx.fillStyle = `rgba(245, 220, 175, ${rng.range(0.28, 0.6)})`;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (defectType === 'cracked') {
    // Impact point + jagged radiating white/cyan fracture lines + dark dead cell area
    const ix = x + width * rng.range(0.3, 0.7);
    const iy = y + height * rng.range(0.3, 0.7);

    // Subtle darkened zone around crack
    ctx.fillStyle = 'rgba(2, 6, 18, 0.45)';
    ctx.beginPath();
    ctx.arc(ix, iy, Math.min(width, height) * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Radiating crack branches
    const branches = 7;
    for (let b = 0; b < branches; b++) {
      const baseAngle = (b / branches) * Math.PI * 2 + rng.range(-0.25, 0.25);
      let cx = ix;
      let cy = iy;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const segs = 4;
      for (let s = 1; s <= segs; s++) {
        const len = (Math.min(width, height) * 0.52) / segs;
        const angle = baseAngle + rng.range(-0.45, 0.45);
        cx = Math.max(x + 2, Math.min(x + width - 2, cx + Math.cos(angle) * len));
        cy = Math.max(y + 2, Math.min(y + height - 2, cy + Math.sin(angle) * len));
        ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.lineWidth = Math.max(1.2, width * 0.025);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Impact node
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(ix, iy, Math.max(2, width * 0.045), 0, Math.PI * 2);
    ctx.fill();
  } else if (defectType === 'broken') {
    // Severe shattered/missing structural break exposing pale backing & dark void
    ctx.fillStyle = 'rgba(9, 11, 16, 0.86)';
    ctx.beginPath();
    ctx.moveTo(x + width * 0.15, y + 2);
    ctx.lineTo(x + width - 2, y + 2);
    ctx.lineTo(x + width - 2, y + height * 0.72);
    ctx.lineTo(x + width * 0.48, y + height * 0.85);
    ctx.lineTo(x + width * 0.22, y + height * 0.45);
    ctx.closePath();
    ctx.fill();

    // Exposed silver/white Tedlar backing shard
    ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
    ctx.beginPath();
    ctx.moveTo(x + width * 0.42, y + height * 0.25);
    ctx.lineTo(x + width * 0.78, y + height * 0.18);
    ctx.lineTo(x + width * 0.68, y + height * 0.58);
    ctx.closePath();
    ctx.fill();

    // Copper busbar exposed line
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = Math.max(1.4, width * 0.03);
    ctx.beginPath();
    ctx.moveTo(x + width * 0.25, y + height * 0.3);
    ctx.lineTo(x + width * 0.85, y + height * 0.62);
    ctx.stroke();

    // Crimson outline hint on break perimeter for clear visual distinction
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 1.5, y + 1.5, width - 3, height - 3);
  } else if (defectType === 'discoloration') {
    // Amber/brown thermal hotspot & EVA yellowing blotches
    const cx = x + width * rng.range(0.35, 0.65);
    const cy = y + height * rng.range(0.35, 0.65);
    const rad = Math.max(width, height) * 0.52;
    const hotGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    hotGrad.addColorStop(0, 'rgba(217, 119, 6, 0.88)');
    hotGrad.addColorStop(0.55, 'rgba(180, 83, 9, 0.72)');
    hotGrad.addColorStop(1, 'rgba(120, 53, 15, 0.18)');
    ctx.fillStyle = hotGrad;
    ctx.fillRect(x + 2, y + 2, width - 4, height - 4);

    // Secondary hotspot lobe
    const cx2 = x + width * rng.range(0.25, 0.75);
    const cy2 = y + height * rng.range(0.25, 0.75);
    const g2 = ctx.createRadialGradient(cx2, cy2, 1, cx2, cy2, rad * 0.55);
    g2.addColorStop(0, 'rgba(245, 158, 11, 0.72)');
    g2.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(x + 2, y + 2, width - 4, height - 4);
  }
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  panel: PanelRecord,
  family: ImageMetadata['family'],
  rng: SeededRNG
): void {
  const { x, y, width, height, illuminationFactor, defectType } = panel;

  // Drop shadow underneath mounting rack
  ctx.fillStyle = 'rgba(2, 6, 15, 0.55)';
  ctx.fillRect(x + 2, y + 3, width, height);

  // Outer aluminum frame
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x, y, width, height);

  // Inner silicon cell substrate modulated by illuminationFactor
  const baseR = Math.min(255, Math.round(18 * illuminationFactor));
  const baseG = Math.min(255, Math.round(40 * illuminationFactor));
  const baseB = Math.min(255, Math.round(88 * illuminationFactor));
  const topR = Math.min(255, Math.round(28 * illuminationFactor));
  const topG = Math.min(255, Math.round(62 * illuminationFactor));
  const topB = Math.min(255, Math.round(126 * illuminationFactor));

  const cellGrad = ctx.createLinearGradient(x, y, x + width, y + height);
  cellGrad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
  cellGrad.addColorStop(1, `rgb(${baseR}, ${baseG}, ${baseB})`);
  const pad = Math.max(1.5, Math.min(3, width * 0.04));
  ctx.fillStyle = cellGrad;
  ctx.fillRect(x + pad, y + pad, width - pad * 2, height - pad * 2);

  // Silicon sub-cell grid lines
  const subCols = family === 'solar_section' ? 6 : 4;
  const subRows = family === 'solar_section' ? 4 : 3;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 0.7;
  for (let c = 1; c < subCols; c++) {
    const gx = x + pad + ((width - pad * 2) * c) / subCols;
    ctx.beginPath();
    ctx.moveTo(gx, y + pad);
    ctx.lineTo(gx, y + height - pad);
    ctx.stroke();
  }
  for (let r = 1; r < subRows; r++) {
    const gy = y + pad + ((height - pad * 2) * r) / subRows;
    ctx.beginPath();
    ctx.moveTo(x + pad, gy);
    ctx.lineTo(x + width - pad, gy);
    ctx.stroke();
  }

  // Subtle specular sheen on clean silicon
  if (defectType === 'none' && illuminationFactor > 1.02) {
    const glare = ctx.createLinearGradient(x, y, x + width * 0.7, y + height * 0.7);
    glare.addColorStop(0, 'rgba(224, 242, 254, 0.16)');
    glare.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = glare;
    ctx.fillRect(x + pad, y + pad, width - pad * 2, height - pad * 2);
  }

  // Draw defect pattern if present
  drawDefectOverlay(ctx, panel, defectType, rng);

  // Crisp inner bevel border
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

export function renderSceneToDataURL(metadata: ImageMetadata): string {
  const canvas = document.createElement('canvas');
  canvas.width = metadata.width;
  canvas.height = metadata.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context for synthetic rendering.');
  }

  const rng = new SeededRNG(metadata.seed ^ 0x517cc1b7);

  // 1. Draw substrate
  drawSubstrate(ctx, metadata, rng);

  // 2. Draw section framing brackets and banners
  for (const sec of metadata.sections) {
    const { x, y, width, height } = sec.bounds;
    ctx.strokeStyle = 'rgba(217, 72, 15, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x, y, width, height);
    ctx.setLineDash([]);

    // Section header tag above each section
    const tagW = 62;
    const tagH = 18;
    const tagX = x + 4;
    const tagY = Math.max(4, y - tagH - 4);
    ctx.fillStyle = 'rgba(255, 250, 244, 0.94)';
    ctx.fillRect(tagX, tagY, tagW, tagH);
    ctx.strokeStyle = 'rgba(217, 72, 15, 0.72)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX, tagY, tagW, tagH);
    ctx.fillStyle = '#9A3412';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sec.sectionId, tagX + tagW / 2, tagY + tagH / 2 + 0.5);
  }

  // 2b. Draw galvanized steel mounting rails along each panel row
  const rowsSeen = new Map<number, { minX: number; maxX: number; cy: number }>();
  for (const p of metadata.panels) {
    const existing = rowsSeen.get(p.row);
    if (!existing) {
      rowsSeen.set(p.row, { minX: p.x - 6, maxX: p.x + p.width + 6, cy: p.y + p.height / 2 });
    } else {
      existing.minX = Math.min(existing.minX, p.x - 6);
      existing.maxX = Math.max(existing.maxX, p.x + p.width + 6);
    }
  }
  for (const rail of rowsSeen.values()) {
    ctx.fillStyle = 'rgba(100, 116, 139, 0.32)';
    ctx.fillRect(rail.minX, rail.cy - 4, rail.maxX - rail.minX, 8);
  }

  // 3. Draw all PV panels
  for (const panel of metadata.panels) {
    drawPanel(ctx, panel, metadata.family, rng);
  }

  // 4. Draw partial cast shadows (soft translucent cloud/structure shadows)
  for (const shadow of metadata.shadows) {
    ctx.save();
    ctx.translate(shadow.x, shadow.y);
    ctx.rotate(shadow.rotation);
    const shGrad = ctx.createRadialGradient(0, 0, shadow.rx * 0.25, 0, 0, Math.max(shadow.rx, shadow.ry));
    shGrad.addColorStop(0, `rgba(3, 6, 14, ${shadow.opacity})`);
    shGrad.addColorStop(0.75, `rgba(3, 6, 14, ${shadow.opacity * 0.72})`);
    shGrad.addColorStop(1, 'rgba(3, 6, 14, 0)');
    ctx.fillStyle = shGrad;
    ctx.scale(1, shadow.ry / shadow.rx);
    ctx.beginPath();
    ctx.arc(0, 0, shadow.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Draw uneven solar irradiance glare gradient if enabled
  if (metadata.lightingConditions.unevenIllumination) {
    const sunGrad = ctx.createRadialGradient(
      metadata.width * 0.88,
      metadata.height * 0.14,
      20,
      metadata.width * 0.5,
      metadata.height * 0.5,
      metadata.width * 0.85
    );
    sunGrad.addColorStop(0, 'rgba(254, 243, 199, 0.14)');
    sunGrad.addColorStop(0.45, 'rgba(254, 243, 199, 0.04)');
    sunGrad.addColorStop(1, 'rgba(2, 6, 23, 0.22)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, metadata.width, metadata.height);
  }

  // 6. Draw physical occlusions (boom arm / foliage / tarp overhang)
  for (const occ of metadata.occlusions) {
    if (occ.points.length < 3) continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(occ.points[0].x, occ.points[0].y);
    for (let i = 1; i < occ.points.length; i++) {
      ctx.lineTo(occ.points[i].x, occ.points[i].y);
    }
    ctx.closePath();
    if (occ.type === 'foliage') {
      ctx.fillStyle = '#1b3424';
      ctx.fill();
      ctx.strokeStyle = '#365f44';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (occ.type === 'boom_arm') {
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#27303f';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Draw crisp row (R1..Rn) and column (C1..Cn) coordinate markers along edges for unambiguous visual localization
  const rowLabels = new Map<number, number>();
  const colLabels = new Map<number, number>();
  for (const p of metadata.panels) {
    if (!rowLabels.has(p.row)) rowLabels.set(p.row, p.y + p.height / 2);
    if (!colLabels.has(p.col)) colLabels.set(p.col, p.x + p.width / 2);
  }

  const fontSize = metadata.cols > 12 || metadata.rows > 12 ? 10 : 11;
  ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;

  // Left row axis with crisp marker plates
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const minPanelX = Math.min(...metadata.panels.map((p) => p.x));
  for (const [rowNum, cy] of rowLabels.entries()) {
    const bx = Math.max(4, minPanelX - 34);
    ctx.fillStyle = 'rgba(255, 250, 244, 0.9)';
    ctx.fillRect(bx, cy - 8, 26, 16);
    ctx.strokeStyle = 'rgba(217, 72, 15, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, cy - 8, 26, 16);
    ctx.fillStyle = '#2A1F18';
    ctx.fillText(`R${rowNum}`, bx + 13, cy + 0.5);
  }

  // Top column axis with crisp marker plates
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const minPanelY = Math.min(...metadata.panels.map((p) => p.y));
  const colY = Math.max(12, minPanelY - 34);
  for (const [colNum, cx] of colLabels.entries()) {
    ctx.fillStyle = 'rgba(255, 250, 244, 0.9)';
    ctx.fillRect(cx - 13, colY - 8, 26, 16);
    ctx.strokeStyle = 'rgba(217, 72, 15, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 13, colY - 8, 26, 16);
    ctx.fillStyle = '#2A1F18';
    ctx.fillText(`C${colNum}`, cx, colY + 0.5);
  }

  // 8. Bottom-right compact scene key legend
  const legendItems: Array<{ label: string; color: string }> = [
    { label: 'Clean', color: '#1e4286' },
    { label: 'Dust', color: '#c9a472' },
    { label: 'Cracked', color: '#38bdf8' },
    { label: 'Broken', color: '#ef4444' },
    { label: 'Discolored', color: '#d97706' },
  ];
  const lxStart = metadata.width - 375;
  const ly = metadata.height - 26;
  ctx.fillStyle = 'rgba(255, 250, 244, 0.92)';
  ctx.fillRect(lxStart - 8, ly - 6, 368, 22);
  ctx.strokeStyle = 'rgba(180, 145, 115, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(lxStart - 8, ly - 6, 368, 22);

  let curX = lxStart;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.fillRect(curX, ly, 9, 9);
    ctx.fillStyle = '#2A1F18';
    ctx.fillText(item.label, curX + 13, ly + 4.5);
    curX += item.label.length * 6.5 + 24;
  }

  // Bottom-left seed tag
  ctx.fillStyle = '#4A3A30';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${metadata.family.toUpperCase()} | ${metadata.rows}x${metadata.cols} (${metadata.totalPanels} panels) | SEED ${metadata.seed}`,
    16,
    metadata.height - 18
  );

  return canvas.toDataURL('image/png');
}

export function getDefaultSceneConfig(overrides?: Partial<SceneConfig>): SceneConfig {
  return {
    family: 'solar_farm',
    rows: 6,
    cols: 8,
    panelAspectRatio: 1.45,
    panelSpacing: 10,
    sectionsCount: 4,
    orientation: 'landscape',
    layout: 'grid',
    conditions: ['mixed_defects', 'partial_shadows'],
    resolutionWidth: 1024,
    resolutionHeight: 768,
    difficulty: 'Medium',
    seed: 202604,
    defectDistribution: 'uniform',
    visualComplexity: 'medium',
    defectDensity: 0.14,
    ...overrides,
  };
}
