import type { DefectType, ImageMetadata, PanelRecord, VisualTask } from '../shared/types';

export interface GroundTruthCalculation {
  answer: string;
  evidenceCoords: VisualTask['evidenceCoords'];
}

function panelToEvidence(p: PanelRecord, label?: string): VisualTask['evidenceCoords'][number] {
  return {
    panelId: p.panelId,
    sectionId: p.sectionId,
    row: p.row,
    col: p.col,
    x: p.x,
    y: p.y,
    width: p.width,
    height: p.height,
    label: label || `${p.panelId} (${p.defectType})`,
  };
}

export function calculateGroundTruth(
  templateId: string,
  params: Record<string, string | number>,
  metadata: ImageMetadata
): GroundTruthCalculation {
  const panels = metadata.panels;

  switch (templateId) {
    case 'count_visible_panels': {
      const visible = panels.filter((p) => p.visibilityStatus !== 'heavily_occluded');
      return {
        answer: String(visible.length),
        evidenceCoords: [],
      };
    }

    case 'count_total_defective': {
      const defective = panels.filter((p) => p.defectType !== 'none');
      return {
        answer: String(defective.length),
        evidenceCoords: defective.map((p) => panelToEvidence(p)),
      };
    }

    case 'count_defect_by_type': {
      const targetType = String(params.defectType || 'dust') as DefectType;
      const matched = panels.filter((p) => p.defectType === targetType);
      return {
        answer: String(matched.length),
        evidenceCoords: matched.map((p) => panelToEvidence(p)),
      };
    }

    case 'count_shaded_panels': {
      const shaded = panels.filter((p) => p.shadedRatio >= 0.25);
      return {
        answer: String(shaded.length),
        evidenceCoords: shaded.map((p) => panelToEvidence(p, `${p.panelId} (shaded ${Math.round(p.shadedRatio * 100)}%)`)),
      };
    }

    case 'localize_single_defect_panel': {
      const targetType = String(params.defectType || 'cracked') as DefectType;
      const matched = panels.filter((p) => p.defectType === targetType);
      if (matched.length === 0) {
        return { answer: 'None', evidenceCoords: [] };
      }
      // If template expects single unique panel, return first; taskGenerator enforces uniqueness
      const target = matched[0];
      return {
        answer: target.panelId,
        evidenceCoords: [panelToEvidence(target)],
      };
    }

    case 'localize_all_defect_panels': {
      const targetType = String(params.defectType || 'cracked') as DefectType;
      const matched = panels
        .filter((p) => p.defectType === targetType)
        .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
      return {
        answer: matched.length > 0 ? matched.map((p) => p.panelId).join(', ') : 'None',
        evidenceCoords: matched.map((p) => panelToEvidence(p)),
      };
    }

    case 'localize_most_damaged_section': {
      const sorted = [...metadata.sections].sort((a, b) =>
        b.defectivePanels !== a.defectivePanels
          ? b.defectivePanels - a.defectivePanels
          : a.sectionId.localeCompare(b.sectionId)
      );
      const top = sorted[0];
      return {
        answer: top ? top.sectionId : 'SEC-A',
        evidenceCoords: top
          ? [
              {
                sectionId: top.sectionId,
                x: top.bounds.x,
                y: top.bounds.y,
                width: top.bounds.width,
                height: top.bounds.height,
                label: `${top.sectionId}: ${top.defectivePanels} defective panels`,
              },
            ]
          : [],
      };
    }

    case 'compare_more_defective_section': {
      const secA = String(params.sectionA || 'SEC-A');
      const secB = String(params.sectionB || 'SEC-B');
      const a = metadata.sections.find((s) => s.sectionId === secA);
      const b = metadata.sections.find((s) => s.sectionId === secB);
      const winner = !a || !b ? secA : a.defectivePanels >= b.defectivePanels ? a.sectionId : b.sectionId;
      const ev = [a, b]
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => ({
          sectionId: s.sectionId,
          x: s.bounds.x,
          y: s.bounds.y,
          width: s.bounds.width,
          height: s.bounds.height,
          label: `${s.sectionId}: ${s.defectivePanels} defective`,
        }));
      return { answer: winner, evidenceCoords: ev };
    }

    case 'compare_more_shaded_section': {
      const sorted = [...metadata.sections].sort((a, b) =>
        b.shadedPanels !== a.shadedPanels ? b.shadedPanels - a.shadedPanels : a.sectionId.localeCompare(b.sectionId)
      );
      const top = sorted[0];
      return {
        answer: top ? top.sectionId : 'SEC-A',
        evidenceCoords: top
          ? [
              {
                sectionId: top.sectionId,
                x: top.bounds.x,
                y: top.bounds.y,
                width: top.bounds.width,
                height: top.bounds.height,
                label: `${top.sectionId}: ${top.shadedPanels} shaded panels`,
              },
            ]
          : [],
      };
    }

    case 'compare_lowest_defect_pct_section': {
      const sorted = [...metadata.sections].sort((a, b) =>
        a.defectRatioPct !== b.defectRatioPct
          ? a.defectRatioPct - b.defectRatioPct
          : a.sectionId.localeCompare(b.sectionId)
      );
      const low = sorted[0];
      return {
        answer: low ? low.sectionId : 'SEC-A',
        evidenceCoords: low
          ? [
              {
                sectionId: low.sectionId,
                x: low.bounds.x,
                y: low.bounds.y,
                width: low.bounds.width,
                height: low.bounds.height,
                label: `${low.sectionId}: ${low.defectRatioPct}% defect ratio`,
              },
            ]
          : [],
      };
    }

    case 'classify_distinct_defect_types': {
      const types = new Set<string>();
      const ev: VisualTask['evidenceCoords'] = [];
      for (const p of panels) {
        if (p.defectType !== 'none') {
          if (!types.has(p.defectType)) {
            ev.push(panelToEvidence(p));
          }
          types.add(p.defectType);
        }
      }
      const sorted = [...types].sort();
      return {
        answer: sorted.length > 0 ? sorted.join(', ') : 'None',
        evidenceCoords: ev,
      };
    }

    case 'classify_defect_breakdown': {
      const counts = { dust: 0, cracked: 0, broken: 0, discoloration: 0 };
      const ev: VisualTask['evidenceCoords'] = [];
      for (const p of panels) {
        if (p.defectType !== 'none') {
          counts[p.defectType]++;
          ev.push(panelToEvidence(p));
        }
      }
      return {
        answer: `dust=${counts.dust}, cracked=${counts.cracked}, broken=${counts.broken}, discoloration=${counts.discoloration}`,
        evidenceCoords: ev,
      };
    }

    case 'multistep_highest_defect_ratio_section': {
      const sorted = [...metadata.sections].sort((a, b) =>
        b.defectRatioPct !== a.defectRatioPct
          ? b.defectRatioPct - a.defectRatioPct
          : a.sectionId.localeCompare(b.sectionId)
      );
      const top = sorted[0];
      return {
        answer: top ? top.sectionId : 'SEC-A',
        evidenceCoords: metadata.sections.map((s) => ({
          sectionId: s.sectionId,
          x: s.bounds.x,
          y: s.bounds.y,
          width: s.bounds.width,
          height: s.bounds.height,
          label: `${s.sectionId}: ${s.defectivePanels}/${s.totalPanels} (${s.defectRatioPct}%)`,
        })),
      };
    }

    case 'multistep_defect_count_range': {
      if (metadata.sections.length === 0) return { answer: '0', evidenceCoords: [] };
      const counts = metadata.sections.map((s) => s.defectivePanels);
      const diff = Math.max(...counts) - Math.min(...counts);
      return {
        answer: String(diff),
        evidenceCoords: metadata.sections.map((s) => ({
          sectionId: s.sectionId,
          x: s.bounds.x,
          y: s.bounds.y,
          width: s.bounds.width,
          height: s.bounds.height,
          label: `${s.sectionId}: ${s.defectivePanels} defects`,
        })),
      };
    }

    case 'multistep_inspection_priority_section': {
      const sorted = [...metadata.sections].sort((a, b) =>
        b.weightedPriorityScore !== a.weightedPriorityScore
          ? b.weightedPriorityScore - a.weightedPriorityScore
          : a.sectionId.localeCompare(b.sectionId)
      );
      const top = sorted[0];
      return {
        answer: top ? top.sectionId : 'SEC-A',
        evidenceCoords: metadata.sections.map((s) => ({
          sectionId: s.sectionId,
          x: s.bounds.x,
          y: s.bounds.y,
          width: s.bounds.width,
          height: s.bounds.height,
          label: `${s.sectionId}: priority ${s.weightedPriorityScore}`,
        })),
      };
    }

    case 'challenging_visible_under_occlusion': {
      // Panels that are partially occluded (>=25%) yet still sufficiently visible (<72% occluded) OR total >=50% visible
      const sufficientlyVisible = panels.filter((p) => p.occlusionRatio < 0.5);
      const partiallyOccludedVisible = panels.filter((p) => p.occlusionRatio > 0.1 && p.occlusionRatio < 0.5);
      return {
        answer: String(sufficientlyVisible.length),
        evidenceCoords: partiallyOccludedVisible.map((p) =>
          panelToEvidence(p, `${p.panelId} (${Math.round((1 - p.occlusionRatio) * 100)}% visible)`)
        ),
      };
    }

    case 'challenging_defects_vs_shadows': {
      // Actual defective panels even if shaded (distinguish true defects from clean shaded panels)
      const shadedClean = panels.filter((p) => p.defectType === 'none' && p.shadedRatio >= 0.25);
      const actualDefects = panels.filter((p) => p.defectType !== 'none');
      return {
        answer: String(actualDefects.length),
        evidenceCoords: [
          ...actualDefects.map((p) => panelToEvidence(p, `${p.panelId} (True Defect: ${p.defectType})`)),
          ...shadedClean.slice(0, 6).map((p) => panelToEvidence(p, `${p.panelId} (Clean Shadow Only)`)),
        ],
      };
    }

    case 'challenging_clean_shaded_count': {
      const shadedClean = panels.filter((p) => p.defectType === 'none' && p.shadedRatio >= 0.25);
      return {
        answer: String(shadedClean.length),
        evidenceCoords: shadedClean.map((p) => panelToEvidence(p, `${p.panelId} (Clean Shaded)`)),
      };
    }

    default:
      return { answer: '', evidenceCoords: [] };
  }
}
