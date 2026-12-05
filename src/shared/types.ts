export type ImageFamilyId = 'solar_farm' | 'pv_array' | 'solar_section';

export type FutureImageFamilyId =
  | 'agricultural_fields'
  | 'road_infrastructure'
  | 'industrial_manufacturing'
  | 'buildings'
  | 'traffic_scenes';

export type DefectType = 'none' | 'dust' | 'cracked' | 'broken' | 'discoloration';

export type VisualCondition =
  | 'clean'
  | 'dust'
  | 'cracked'
  | 'broken'
  | 'discoloration'
  | 'partial_shadows'
  | 'uneven_illumination'
  | 'partial_occlusion'
  | 'mixed_defects';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard' | 'Expert';

export type ChallengeCategory =
  | 'Visual Counting'
  | 'Defect Localization'
  | 'Visual Comparison'
  | 'Visual Classification'
  | 'Multi-step Reasoning'
  | 'Challenging Conditions';

export type ValidationStatus = 'Verified' | 'Failed' | 'Needs review';

export type ExpectedAnswerFormat =
  | 'integer'
  | 'decimal'
  | 'panel_id'
  | 'panel_id_list'
  | 'section_id'
  | 'defect_type_list'
  | 'defect_breakdown';

export type SceneLayout = 'grid' | 'staggered' | 'corridor';
export type PanelOrientation = 'landscape' | 'portrait' | 'tilted';
export type DefectDistribution = 'uniform' | 'clustered' | 'edge_weighted';
export type VisualComplexity = 'low' | 'medium' | 'high';

export interface SceneConfig {
  family: ImageFamilyId;
  rows: number;
  cols: number;
  panelAspectRatio: number; // width / height
  panelSpacing: number; // pixels
  sectionsCount: number;
  orientation: PanelOrientation;
  layout: SceneLayout;
  conditions: VisualCondition[];
  resolutionWidth: number;
  resolutionHeight: number;
  difficulty: DifficultyLevel;
  seed: number;
  defectDistribution: DefectDistribution;
  visualComplexity: VisualComplexity;
  defectDensity: number; // 0.04 to 0.45
}

export interface PanelRecord {
  panelId: string; // e.g., R1-C4
  row: number; // 1-indexed
  col: number; // 1-indexed
  sectionId: string; // e.g., SEC-A
  x: number;
  y: number;
  width: number;
  height: number;
  defectType: DefectType;
  defectSeverity: number; // 0 to 1
  shadedRatio: number; // 0 to 1
  occlusionRatio: number; // 0 to 1
  visibilityStatus: 'visible' | 'partially_occluded' | 'heavily_occluded';
  illuminationFactor: number; // 0.5 to 1.25
}

export interface SectionSummary {
  sectionId: string;
  label: string;
  totalPanels: number;
  defectivePanels: number;
  defectRatioPct: number;
  shadedPanels: number;
  occludedPanels: number;
  weightedPriorityScore: number;
  defectBreakdown: Record<Exclude<DefectType, 'none'>, number>;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface ShadowRegion {
  id: string;
  type: 'cloud' | 'structure';
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
  opacity: number;
}

export interface OcclusionRegion {
  id: string;
  label: string;
  type: 'boom_arm' | 'foliage' | 'tarp_overhang';
  points: Array<{ x: number; y: number }>;
  affectedPanelIds: string[];
}

export interface ImageMetadata {
  imageId: string;
  family: ImageFamilyId;
  seed: number;
  width: number;
  height: number;
  rows: number;
  cols: number;
  totalPanels: number;
  sections: SectionSummary[];
  panels: PanelRecord[];
  shadows: ShadowRegion[];
  occlusions: OcclusionRegion[];
  lightingConditions: {
    sunAzimuthDeg: number;
    sunElevationDeg: number;
    unevenIllumination: boolean;
    ambientLevel: number;
  };
  config: SceneConfig;
  metadataHash: string;
}

// Strictly withheld from evaluated AI models; used solely by verification & scoring
export interface GroundTruthRecord {
  imageId: string;
  seed: number;
  totalDefective: number;
  totalVisiblePanels: number;
  defectCounts: Record<Exclude<DefectType, 'none'>, number>;
  defectivePanelIds: string[];
  shadedCleanPanelIds: string[];
  sectionSummaries: SectionSummary[];
  reproducibilityChecksum: string;
}

export interface ValidationCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidationReport {
  status: ValidationStatus;
  recomputedAnswer: string;
  matchesStoredAnswer: boolean;
  checks: ValidationCheckItem[];
  errors: string[];
  verifiedAt: string;
}

export interface VisualTask {
  taskId: string;
  imageId: string;
  datasetId: string;
  templateId: string;
  templateParams: Record<string, string | number>;
  questionText: string;
  category: ChallengeCategory;
  difficulty: DifficultyLevel;
  expectedFormat: ExpectedAnswerFormat;
  referenceAnswer: string;
  evidenceCoords: Array<{
    panelId?: string;
    sectionId?: string;
    row?: number;
    col?: number;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
  }>;
  validationStatus: ValidationStatus;
  validationReport: ValidationReport;
  createdAt: string;
}

export interface SyntheticImageRecord {
  imageId: string;
  datasetId: string;
  family: ImageFamilyId;
  seed: number;
  width: number;
  height: number;
  rows: number;
  cols: number;
  totalPanels: number;
  metadata: ImageMetadata;
  groundTruth: GroundTruthRecord;
  imageBase64: string; // data:image/png;base64,...
  createdAt: string;
}

export interface DatasetRecord {
  datasetId: string;
  name: string;
  description: string;
  family: ImageFamilyId;
  imageCount?: number;
  taskCount?: number;
  verifiedCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type EvaluationStatus = 'completed' | 'invalid_response' | 'api_error' | 'demo_baseline';

export type FailureCategory =
  | 'none'
  | 'incorrect_counting'
  | 'wrong_localization'
  | 'defect_category_confusion'
  | 'shadow_defect_confusion'
  | 'multistep_calculation_error'
  | 'invalid_or_unsupported_format';

export interface EvaluationRecord {
  evaluationId: string;
  taskId: string;
  imageId: string;
  datasetId: string;
  modelId: string;
  modelVersion: string;
  isDemo: boolean;
  questionText: string;
  category: ChallengeCategory;
  difficulty: DifficultyLevel;
  promptSent: string;
  rawResponse: string;
  parsedAnswer: string;
  parsedExplanation: string;
  selfReportedConfidence: number | null;
  referenceAnswer: string;
  isCorrect: boolean;
  correctnessScore: number; // 0 or 1 (strictly no partial credit marked as fully correct)
  failureCategory: FailureCategory;
  latencyMs: number;
  status: EvaluationStatus;
  errorMessage?: string;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  actionType:
    | 'dataset_created'
    | 'image_generated'
    | 'tasks_generated'
    | 'verification_run'
    | 'evaluation_completed'
    | 'dataset_exported'
    | 'dataset_imported'
    | 'demo_loaded';
  summary: string;
  details: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface AppSettings {
  workspaceName: string;
  defaultDatasetId: string;
  defaultModelId: string;
  defaultResolution: string;
  autoVerifyOnGenerate: boolean;
}

export interface FamilyPluginDescriptor {
  id: ImageFamilyId | FutureImageFamilyId;
  name: string;
  description: string;
  implemented: boolean;
  statusLabel: string;
  supportedDefects: string[];
  supportedCategories: number;
}
