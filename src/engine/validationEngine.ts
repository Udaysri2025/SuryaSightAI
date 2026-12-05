import type {
  ImageMetadata,
  ValidationCheckItem,
  ValidationReport,
  VisualTask,
} from '../shared/types';
import { fnv1aHash } from './prng';

/**
 * Independent secondary verification pass.
 * Recomputes answers using separate logic paths (reducing directly over raw panel records)
 * rather than calling calculateGroundTruth(), guaranteeing true cross-verification.
 */
function independentSecondaryRecompute(task: VisualTask, metadata: ImageMetadata): string {
  const panels = metadata.panels;
  const p = task.templateParams;

  switch (task.templateId) {
    case 'count_visible_panels': {
      let c = 0;
      for (let i = 0; i < panels.length; i++) {
        if (panels[i].occlusionRatio < 0.72) c++;
      }
      return String(c);
    }
    case 'count_total_defective': {
      let c = 0;
      for (const pan of panels) {
        if (pan.defectType === 'dust' || pan.defectType === 'cracked' || pan.defectType === 'broken' || pan.defectType === 'discoloration') {
          c++;
        }
      }
      return String(c);
    }
    case 'count_defect_by_type': {
      const target = String(p.defectType || '');
      return String(panels.reduce((sum, pan) => (pan.defectType === target ? sum + 1 : sum), 0));
    }
    case 'count_shaded_panels': {
      return String(panels.reduce((sum, pan) => (pan.shadedRatio >= 0.25 ? sum + 1 : sum), 0));
    }
    case 'localize_single_defect_panel': {
      const target = String(p.defectType || '');
      const found = panels.find((pan) => pan.defectType === target);
      return found ? `R${found.row}-C${found.col}` : 'None';
    }
    case 'localize_all_defect_panels': {
      const target = String(p.defectType || '');
      const ids: string[] = [];
      for (let r = 1; r <= metadata.rows; r++) {
        for (let c = 1; c <= metadata.cols; c++) {
          const hit = panels.find((pan) => pan.row === r && pan.col === c && pan.defectType === target);
          if (hit) ids.push(hit.panelId);
        }
      }
      return ids.length > 0 ? ids.join(', ') : 'None';
    }
    case 'localize_most_damaged_section': {
      const map = new Map<string, number>();
      for (const pan of panels) {
        if (!map.has(pan.sectionId)) map.set(pan.sectionId, 0);
        if (pan.defectType !== 'none') map.set(pan.sectionId, (map.get(pan.sectionId) || 0) + 1);
      }
      let bestId = 'SEC-A';
      let bestVal = -1;
      for (const [sec, cnt] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (cnt > bestVal) {
          bestVal = cnt;
          bestId = sec;
        }
      }
      return bestId;
    }
    case 'compare_more_defective_section': {
      const secA = String(p.sectionA || 'SEC-A');
      const secB = String(p.sectionB || 'SEC-B');
      const cntA = panels.filter((pan) => pan.sectionId === secA && pan.defectType !== 'none').length;
      const cntB = panels.filter((pan) => pan.sectionId === secB && pan.defectType !== 'none').length;
      return cntA >= cntB ? secA : secB;
    }
    case 'compare_more_shaded_section': {
      const map = new Map<string, number>();
      for (const pan of panels) {
        if (!map.has(pan.sectionId)) map.set(pan.sectionId, 0);
        if (pan.shadedRatio >= 0.25) map.set(pan.sectionId, (map.get(pan.sectionId) || 0) + 1);
      }
      let bestId = 'SEC-A';
      let bestVal = -1;
      for (const [sec, cnt] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (cnt > bestVal) {
          bestVal = cnt;
          bestId = sec;
        }
      }
      return bestId;
    }
    case 'compare_lowest_defect_pct_section': {
      const secTotals = new Map<string, { tot: number; def: number }>();
      for (const pan of panels) {
        const entry = secTotals.get(pan.sectionId) || { tot: 0, def: 0 };
        entry.tot++;
        if (pan.defectType !== 'none') entry.def++;
        secTotals.set(pan.sectionId, entry);
      }
      let bestId = 'SEC-A';
      let bestPct = Infinity;
      for (const [sec, v] of [...secTotals.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const pct = Number(((v.def / v.tot) * 100).toFixed(1));
        if (pct < bestPct) {
          bestPct = pct;
          bestId = sec;
        }
      }
      return bestId;
    }
    case 'classify_distinct_defect_types': {
      const set = new Set<string>();
      panels.forEach((pan) => {
        if (pan.defectType !== 'none') set.add(pan.defectType);
      });
      return set.size > 0 ? [...set].sort().join(', ') : 'None';
    }
    case 'classify_defect_breakdown': {
      const d = panels.filter((pan) => pan.defectType === 'dust').length;
      const cr = panels.filter((pan) => pan.defectType === 'cracked').length;
      const br = panels.filter((pan) => pan.defectType === 'broken').length;
      const di = panels.filter((pan) => pan.defectType === 'discoloration').length;
      return `dust=${d}, cracked=${cr}, broken=${br}, discoloration=${di}`;
    }
    case 'multistep_highest_defect_ratio_section': {
      const secTotals = new Map<string, { tot: number; def: number }>();
      for (const pan of panels) {
        const entry = secTotals.get(pan.sectionId) || { tot: 0, def: 0 };
        entry.tot++;
        if (pan.defectType !== 'none') entry.def++;
        secTotals.set(pan.sectionId, entry);
      }
      let bestId = 'SEC-A';
      let bestPct = -1;
      for (const [sec, v] of [...secTotals.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const pct = Number(((v.def / v.tot) * 100).toFixed(1));
        if (pct > bestPct) {
          bestPct = pct;
          bestId = sec;
        }
      }
      return bestId;
    }
    case 'multistep_defect_count_range': {
      const map = new Map<string, number>();
      for (const pan of panels) {
        if (!map.has(pan.sectionId)) map.set(pan.sectionId, 0);
        if (pan.defectType !== 'none') map.set(pan.sectionId, (map.get(pan.sectionId) || 0) + 1);
      }
      const vals = [...map.values()];
      return vals.length > 0 ? String(Math.max(...vals) - Math.min(...vals)) : '0';
    }
    case 'multistep_inspection_priority_section': {
      const w: Record<string, number> = { none: 0, dust: 1, discoloration: 1.5, cracked: 2, broken: 3 };
      const map = new Map<string, number>();
      for (const pan of panels) {
        map.set(pan.sectionId, (map.get(pan.sectionId) || 0) + (w[pan.defectType] || 0));
      }
      let bestId = 'SEC-A';
      let bestScore = -1;
      for (const [sec, sc] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const rounded = Number(sc.toFixed(1));
        if (rounded > bestScore) {
          bestScore = rounded;
          bestId = sec;
        }
      }
      return bestId;
    }
    case 'challenging_visible_under_occlusion': {
      return String(panels.filter((pan) => pan.occlusionRatio < 0.5).length);
    }
    case 'challenging_defects_vs_shadows': {
      return String(panels.filter((pan) => pan.defectType !== 'none').length);
    }
    case 'challenging_clean_shaded_count': {
      return String(panels.filter((pan) => pan.defectType === 'none' && pan.shadedRatio >= 0.25).length);
    }
    default:
      return '';
  }
}

function validateAnswerFormat(answer: string, expectedFormat: VisualTask['expectedFormat']): boolean {
  const trimmed = answer.trim();
  if (!trimmed) return false;
  switch (expectedFormat) {
    case 'integer':
      return /^\d+$/.test(trimmed);
    case 'decimal':
      return /^\d+(\.\d+)?$/.test(trimmed);
    case 'panel_id':
      return /^R\d+-C\d+$/.test(trimmed);
    case 'panel_id_list':
      return trimmed === 'None' || trimmed.split(',').every((part) => /^R\d+-C\d+$/.test(part.trim()));
    case 'section_id':
      return /^SEC-[A-F]$/.test(trimmed);
    case 'defect_type_list':
      return (
        trimmed === 'None' ||
        trimmed.split(',').every((p) => ['dust', 'cracked', 'broken', 'discoloration'].includes(p.trim()))
      );
    case 'defect_breakdown':
      return /^dust=\d+, cracked=\d+, broken=\d+, discoloration=\d+$/.test(trimmed);
    default:
      return trimmed.length > 0;
  }
}

export function validateVisualTask(
  task: VisualTask,
  metadata: ImageMetadata,
  existingTasksForImage: VisualTask[] = []
): ValidationReport {
  const checks: ValidationCheckItem[] = [];
  const errors: string[] = [];

  // 1. Independent Answer Recomputation
  const recomputedAnswer = independentSecondaryRecompute(task, metadata);
  const matchesStoredAnswer = recomputedAnswer === task.referenceAnswer.trim();
  checks.push({
    name: 'Independent Answer Recomputation',
    passed: matchesStoredAnswer,
    detail: matchesStoredAnswer
      ? `Secondary calculator matched "${recomputedAnswer}".`
      : `Mismatch: stored "${task.referenceAnswer}" vs recomputed "${recomputedAnswer}".`,
  });
  if (!matchesStoredAnswer) {
    errors.push(`Reference answer mismatch (stored "${task.referenceAnswer}", recomputed "${recomputedAnswer}").`);
  }

  // 2. Answer Format Validation
  const formatValid = validateAnswerFormat(task.referenceAnswer, task.expectedFormat);
  checks.push({
    name: 'Answer Format Schema',
    passed: formatValid,
    detail: formatValid
      ? `Matches format "${task.expectedFormat}".`
      : `Invalid syntax for format "${task.expectedFormat}": "${task.referenceAnswer}".`,
  });
  if (!formatValid) {
    errors.push(`Answer "${task.referenceAnswer}" violates format "${task.expectedFormat}".`);
  }

  // 3. Metadata Consistency & Grid Invariants
  const gridMatches =
    metadata.totalPanels === metadata.panels.length &&
    metadata.rows * metadata.cols === metadata.panels.length;
  const sectionSum = metadata.sections.reduce((acc, s) => acc + s.totalPanels, 0);
  const metadataConsistent = gridMatches && sectionSum === metadata.totalPanels;
  checks.push({
    name: 'Metadata Integrity Check',
    passed: metadataConsistent,
    detail: metadataConsistent
      ? `Grid ${metadata.rows}x${metadata.cols} = ${metadata.totalPanels} panels; sections sum matches.`
      : `Grid/section mismatch: totalPanels=${metadata.totalPanels}, sectionSum=${sectionSum}.`,
  });
  if (!metadataConsistent) {
    errors.push('Scene metadata panel counts are inconsistent.');
  }

  // 4. Coordinate & Visual Evidence Bounds Validation
  let coordsValid = true;
  for (const ev of task.evidenceCoords) {
    if (ev.row !== undefined && (ev.row < 1 || ev.row > metadata.rows)) coordsValid = false;
    if (ev.col !== undefined && (ev.col < 1 || ev.col > metadata.cols)) coordsValid = false;
    if (ev.x < 0 || ev.y < 0 || ev.x + ev.width > metadata.width + 20 || ev.y + ev.height > metadata.height + 20) {
      coordsValid = false;
    }
  }
  checks.push({
    name: 'Coordinate & Bounds Check',
    passed: coordsValid,
    detail: coordsValid
      ? `${task.evidenceCoords.length} evidence bounds verified inside ${metadata.width}x${metadata.height}.`
      : 'One or more evidence coordinates fall outside grid/image boundaries.',
  });
  if (!coordsValid) {
    errors.push('Evidence coordinates out of bounds.');
  }

  // 5. Question-Image Visual Answerability Check
  let visuallyAnswerable = true;
  let answerabilityNote = 'Target visual evidence is unobstructed and distinguishable.';
  if (task.templateId === 'localize_single_defect_panel') {
    const targetType = String(task.templateParams.defectType || '');
    const matching = metadata.panels.filter((p) => p.defectType === targetType);
    if (matching.length !== 1) {
      visuallyAnswerable = false;
      answerabilityNote = `Singular localization ambiguous: found ${matching.length} "${targetType}" panels.`;
    } else if (matching[0].occlusionRatio >= 0.72) {
      visuallyAnswerable = false;
      answerabilityNote = `Target panel ${matching[0].panelId} is heavily occluded (${Math.round(
        matching[0].occlusionRatio * 100
      )}%).`;
    }
  } else if (task.templateId === 'count_shaded_panels' && metadata.shadows.length === 0) {
    visuallyAnswerable = false;
    answerabilityNote = 'Shadow question generated on scene without cast shadow regions.';
  }
  checks.push({
    name: 'Question-Image Visual Consistency',
    passed: visuallyAnswerable,
    detail: answerabilityNote,
  });
  if (!visuallyAnswerable) {
    errors.push(answerabilityNote);
  }

  // 6. Duplicate Task Detection
  const duplicateCount = existingTasksForImage.filter(
    (other) =>
      other.taskId !== task.taskId &&
      other.questionText.trim().toLowerCase() === task.questionText.trim().toLowerCase()
  ).length;
  const noDuplicates = duplicateCount === 0;
  checks.push({
    name: 'Duplicate Task Detection',
    passed: noDuplicates,
    detail: noDuplicates ? 'Unique question text for this image.' : `Found ${duplicateCount} duplicate question(s).`,
  });

  // 7. Seed Reproducibility Hash Check
  const { metadataHash: _, ...core } = metadata;
  const expectedHash = fnv1aHash(JSON.stringify(core));
  const seedReproducible = expectedHash === metadata.metadataHash;
  checks.push({
    name: 'Seed Reproducibility Check',
    passed: seedReproducible,
    detail: seedReproducible
      ? `Metadata hash ${metadata.metadataHash} verified against seed ${metadata.seed}.`
      : `Metadata hash mismatch (${expectedHash} vs ${metadata.metadataHash}).`,
  });
  if (!seedReproducible) {
    errors.push('Metadata reproducibility hash mismatch.');
  }

  const criticalFailed =
    !matchesStoredAnswer || !formatValid || !metadataConsistent || !coordsValid || !visuallyAnswerable || !seedReproducible;
  const status = criticalFailed ? 'Failed' : !noDuplicates ? 'Needs review' : 'Verified';

  return {
    status,
    recomputedAnswer,
    matchesStoredAnswer,
    checks,
    errors,
    verifiedAt: new Date().toISOString(),
  };
}
