import type {
  ChallengeCategory,
  DefectType,
  DifficultyLevel,
  ExpectedAnswerFormat,
  ImageMetadata,
  VisualTask,
} from '../shared/types';
import { calculateGroundTruth } from './groundTruthEngine';
import { validateVisualTask } from './validationEngine';

interface QuestionBlueprint {
  templateId: string;
  params: Record<string, string | number>;
  questionText: string;
  category: ChallengeCategory;
  difficulty: DifficultyLevel;
  expectedFormat: ExpectedAnswerFormat;
  applicable: (meta: ImageMetadata) => boolean;
}

export function generateTasksForImage(
  metadata: ImageMetadata,
  datasetId: string,
  options?: {
    categories?: ChallengeCategory[];
    difficulties?: DifficultyLevel[];
    maxTasks?: number;
  }
): VisualTask[] {
  const defectCounts: Record<Exclude<DefectType, 'none'>, number> = {
    dust: 0,
    cracked: 0,
    broken: 0,
    discoloration: 0,
  };
  for (const p of metadata.panels) {
    if (p.defectType !== 'none') defectCounts[p.defectType]++;
  }

  const uniqueDefects = (Object.keys(defectCounts) as Array<Exclude<DefectType, 'none'>>).filter(
    (d) => defectCounts[d] === 1
  );
  const presentDefects = (Object.keys(defectCounts) as Array<Exclude<DefectType, 'none'>>).filter(
    (d) => defectCounts[d] > 0
  );

  const secA = metadata.sections[0]?.sectionId || 'SEC-A';
  const secB = metadata.sections[1]?.sectionId || 'SEC-B';

  const blueprints: QuestionBlueprint[] = [
    // Category A: Visual Counting
    {
      templateId: 'count_visible_panels',
      params: {},
      questionText: 'How many solar panels are sufficiently visible (not heavily occluded) in this image?',
      category: 'Visual Counting',
      difficulty: 'Easy',
      expectedFormat: 'integer',
      applicable: () => true,
    },
    {
      templateId: 'count_total_defective',
      params: {},
      questionText: 'How many defective panels (across all defect types) are present in the array?',
      category: 'Visual Counting',
      difficulty: 'Easy',
      expectedFormat: 'integer',
      applicable: () => true,
    },
    {
      templateId: 'count_defect_by_type',
      params: { defectType: 'dust' },
      questionText: 'How many panels show visible dust accumulation?',
      category: 'Visual Counting',
      difficulty: 'Easy',
      expectedFormat: 'integer',
      applicable: () => defectCounts.dust > 0 || metadata.config.conditions.includes('mixed_defects'),
    },
    {
      templateId: 'count_defect_by_type',
      params: { defectType: 'cracked' },
      questionText: 'How many panels have visible glass cracks?',
      category: 'Visual Counting',
      difficulty: 'Medium',
      expectedFormat: 'integer',
      applicable: () => defectCounts.cracked > 0 || metadata.config.conditions.includes('cracked'),
    },
    {
      templateId: 'count_shaded_panels',
      params: {},
      questionText: 'How many panels are partially or fully covered by cast shadows?',
      category: 'Visual Counting',
      difficulty: 'Medium',
      expectedFormat: 'integer',
      applicable: () => metadata.shadows.length > 0,
    },

    // Category B: Defect Localization
    ...uniqueDefects.slice(0, 2).map(
      (dtype): QuestionBlueprint => ({
        templateId: 'localize_single_defect_panel',
        params: { defectType: dtype },
        questionText: `Which panel coordinate (R<row>-C<col>) contains the ${dtype} panel?`,
        category: 'Defect Localization',
        difficulty: 'Medium',
        expectedFormat: 'panel_id',
        applicable: () => true,
      })
    ),
    {
      templateId: 'localize_all_defect_panels',
      params: { defectType: presentDefects[0] || 'broken' },
      questionText: `List all panel IDs (R<row>-C<col>) exhibiting ${presentDefects[0] || 'broken'} defects.`,
      category: 'Defect Localization',
      difficulty: 'Hard',
      expectedFormat: 'panel_id_list',
      applicable: () => presentDefects.length > 0 && defectCounts[presentDefects[0]] >= 2,
    },
    {
      templateId: 'localize_most_damaged_section',
      params: {},
      questionText: 'Which section ID contains the highest total count of defective panels?',
      category: 'Defect Localization',
      difficulty: 'Medium',
      expectedFormat: 'section_id',
      applicable: () => metadata.sections.length >= 2,
    },

    // Category C: Visual Comparison
    {
      templateId: 'compare_more_defective_section',
      params: { sectionA: secA, sectionB: secB },
      questionText: `Between ${secA} and ${secB}, which section has more defective panels?`,
      category: 'Visual Comparison',
      difficulty: 'Medium',
      expectedFormat: 'section_id',
      applicable: () =>
        metadata.sections.length >= 2 &&
        metadata.sections[0].defectivePanels !== metadata.sections[1].defectivePanels,
    },
    {
      templateId: 'compare_more_shaded_section',
      params: {},
      questionText: 'Which section has the greatest number of shaded panels?',
      category: 'Visual Comparison',
      difficulty: 'Hard',
      expectedFormat: 'section_id',
      applicable: () =>
        metadata.sections.length >= 2 &&
        metadata.shadows.length > 0 &&
        metadata.sections.some((s) => s.shadedPanels > 0),
    },
    {
      templateId: 'compare_lowest_defect_pct_section',
      params: {},
      questionText: 'Which section exhibits the lowest defect percentage?',
      category: 'Visual Comparison',
      difficulty: 'Hard',
      expectedFormat: 'section_id',
      applicable: () => metadata.sections.length >= 2,
    },

    // Category D: Visual Classification
    {
      templateId: 'classify_distinct_defect_types',
      params: {},
      questionText: 'Identify all distinct defect categories visible across the solar panels.',
      category: 'Visual Classification',
      difficulty: 'Medium',
      expectedFormat: 'defect_type_list',
      applicable: () => presentDefects.length > 0,
    },
    {
      templateId: 'classify_defect_breakdown',
      params: {},
      questionText: 'Count the number of panels belonging to each defect category (dust, cracked, broken, discoloration).',
      category: 'Visual Classification',
      difficulty: 'Hard',
      expectedFormat: 'defect_breakdown',
      applicable: () => presentDefects.length >= 2,
    },

    // Category E: Multi-step Visual Reasoning
    {
      templateId: 'multistep_highest_defect_ratio_section',
      params: {},
      questionText: 'Which section has the highest defect ratio (defective panels / total panels in section)?',
      category: 'Multi-step Reasoning',
      difficulty: 'Hard',
      expectedFormat: 'section_id',
      applicable: () => metadata.sections.length >= 2,
    },
    {
      templateId: 'multistep_defect_count_range',
      params: {},
      questionText: 'Calculate the difference between the highest and lowest section defect counts.',
      category: 'Multi-step Reasoning',
      difficulty: 'Hard',
      expectedFormat: 'integer',
      applicable: () => metadata.sections.length >= 2,
    },
    {
      templateId: 'multistep_inspection_priority_section',
      params: {},
      questionText:
        'Using severity weights (broken=3, cracked=2, discoloration=1.5, dust=1), which section requires the highest inspection priority?',
      category: 'Multi-step Reasoning',
      difficulty: 'Expert',
      expectedFormat: 'section_id',
      applicable: () => metadata.sections.length >= 2 && presentDefects.length > 0,
    },

    // Category F: Challenging Visual Conditions
    {
      templateId: 'challenging_visible_under_occlusion',
      params: {},
      questionText: 'How many panels remain at least 50% visible despite any physical occlusion in the scene?',
      category: 'Challenging Conditions',
      difficulty: 'Expert',
      expectedFormat: 'integer',
      applicable: () => metadata.occlusions.length > 0,
    },
    {
      templateId: 'challenging_defects_vs_shadows',
      params: {},
      questionText:
        'Distinguishing actual panel defects from cast shadows or uneven lighting, how many panels have genuine physical defects?',
      category: 'Challenging Conditions',
      difficulty: 'Expert',
      expectedFormat: 'integer',
      applicable: () => metadata.shadows.length > 0 || metadata.lightingConditions.unevenIllumination,
    },
    {
      templateId: 'challenging_clean_shaded_count',
      params: {},
      questionText: 'How many clean (non-defective) panels are partially covered by cast shadows?',
      category: 'Challenging Conditions',
      difficulty: 'Expert',
      expectedFormat: 'integer',
      applicable: () => metadata.shadows.length > 0,
    },
  ];

  const allowedCategories = options?.categories;
  const allowedDifficulties = options?.difficulties;

  const filtered = blueprints.filter((bp) => {
    if (!bp.applicable(metadata)) return false;
    if (allowedCategories && allowedCategories.length > 0 && !allowedCategories.includes(bp.category)) return false;
    if (allowedDifficulties && allowedDifficulties.length > 0 && !allowedDifficulties.includes(bp.difficulty)) return false;
    return true;
  });

  const selected = options?.maxTasks ? filtered.slice(0, options.maxTasks) : filtered;
  const createdTasks: VisualTask[] = [];

  for (let i = 0; i < selected.length; i++) {
    const bp = selected[i];
    const gt = calculateGroundTruth(bp.templateId, bp.params, metadata);
    const taskId = `tsk_${metadata.seed}_${String(i + 1).padStart(2, '0')}_${bp.templateId.slice(0, 8)}`;
    const draftTask: VisualTask = {
      taskId,
      imageId: metadata.imageId,
      datasetId,
      templateId: bp.templateId,
      templateParams: bp.params,
      questionText: bp.questionText,
      category: bp.category,
      difficulty: bp.difficulty,
      expectedFormat: bp.expectedFormat,
      referenceAnswer: gt.answer,
      evidenceCoords: gt.evidenceCoords,
      validationStatus: 'Needs review',
      validationReport: {
        status: 'Needs review',
        recomputedAnswer: gt.answer,
        matchesStoredAnswer: true,
        checks: [],
        errors: [],
        verifiedAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    };

    const report = validateVisualTask(draftTask, metadata, createdTasks);
    draftTask.validationStatus = report.status;
    draftTask.validationReport = report;
    createdTasks.push(draftTask);
  }

  return createdTasks;
}
