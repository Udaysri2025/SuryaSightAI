import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  ActivityLogRecord,
  AppSettings,
  DatasetRecord,
  EvaluationRecord,
  GroundTruthRecord,
  ImageMetadata,
  SyntheticImageRecord,
  ValidationReport,
  VisualTask,
} from '../src/shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'suryasight.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS datasets (
    dataset_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    family TEXT NOT NULL DEFAULT 'solar_farm',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS images (
    image_id TEXT PRIMARY KEY,
    dataset_id TEXT NOT NULL,
    family TEXT NOT NULL,
    seed INTEGER NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    cols INTEGER NOT NULL,
    total_panels INTEGER NOT NULL,
    metadata_json TEXT NOT NULL,
    ground_truth_json TEXT NOT NULL,
    image_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (dataset_id) REFERENCES datasets(dataset_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tasks (
    task_id TEXT PRIMARY KEY,
    image_id TEXT NOT NULL,
    dataset_id TEXT NOT NULL,
    template_id TEXT NOT NULL,
    template_params_json TEXT NOT NULL,
    question_text TEXT NOT NULL,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    expected_format TEXT NOT NULL,
    reference_answer TEXT NOT NULL,
    evidence_coords_json TEXT NOT NULL,
    validation_status TEXT NOT NULL,
    validation_report_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (image_id) REFERENCES images(image_id) ON DELETE CASCADE,
    FOREIGN KEY (dataset_id) REFERENCES datasets(dataset_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS evaluations (
    evaluation_id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    image_id TEXT NOT NULL,
    dataset_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    model_version TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    question_text TEXT NOT NULL,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    prompt_sent TEXT NOT NULL,
    raw_response TEXT NOT NULL,
    parsed_answer TEXT NOT NULL,
    parsed_explanation TEXT NOT NULL,
    self_reported_confidence REAL,
    reference_answer TEXT NOT NULL,
    is_correct INTEGER NOT NULL,
    correctness_score REAL NOT NULL,
    failure_category TEXT NOT NULL,
    latency_ms INTEGER NOT NULL,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(task_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    action_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    details_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL
  );
`);

const DEFAULT_SETTINGS: AppSettings = {
  workspaceName: 'Solar Inspection Research Lab',
  defaultDatasetId: 'ds_default',
  defaultModelId: 'gemini-4-hydrogen',
  defaultResolution: '1024x768',
  autoVerifyOnGenerate: true,
};

function ensureDefaultWorkspace(): void {
  const existing = db.prepare('SELECT dataset_id FROM datasets LIMIT 1').get();
  if (!existing) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO datasets (dataset_id, name, description, family, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      'ds_default',
      'Solar Inspection Baseline',
      'Primary benchmark collection for synthetic photovoltaic inspection tasks.',
      'solar_farm',
      now,
      now
    );
  }
  const settingsRow = db.prepare('SELECT value_json FROM settings WHERE key = ?').get('app_settings');
  if (!settingsRow) {
    db.prepare('INSERT INTO settings (key, value_json) VALUES (?, ?)').run(
      'app_settings',
      JSON.stringify(DEFAULT_SETTINGS)
    );
  }
}

ensureDefaultWorkspace();

export function logActivity(
  actionType: ActivityLogRecord['actionType'],
  summary: string,
  details: Record<string, string | number | boolean> = {}
): ActivityLogRecord {
  const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_logs (id, action_type, summary, details_json, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, actionType, summary, JSON.stringify(details), createdAt);
  return { id, actionType, summary, details, createdAt };
}

export function getActivityLogs(limit = 30): ActivityLogRecord[] {
  const rows = db
    .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{
    id: string;
    action_type: ActivityLogRecord['actionType'];
    summary: string;
    details_json: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    actionType: r.action_type,
    summary: r.summary,
    details: JSON.parse(r.details_json) as Record<string, string | number | boolean>,
    createdAt: r.created_at,
  }));
}

export function getSettings(): AppSettings {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get('app_settings') as
    | { value_json: string }
    | undefined;
  if (!row) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value_json) as Partial<AppSettings>) };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const merged = { ...getSettings(), ...patch };
  db.prepare(
    `INSERT INTO settings (key, value_json) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`
  ).run('app_settings', JSON.stringify(merged));
  return merged;
}

export function listDatasets(): DatasetRecord[] {
  const rows = db
    .prepare(
      `SELECT d.*,
        (SELECT COUNT(*) FROM images i WHERE i.dataset_id = d.dataset_id) AS image_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.dataset_id = d.dataset_id) AS task_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.dataset_id = d.dataset_id AND t.validation_status = 'Verified') AS verified_count
       FROM datasets d
       ORDER BY d.updated_at DESC`
    )
    .all() as Array<{
    dataset_id: string;
    name: string;
    description: string;
    family: DatasetRecord['family'];
    image_count: number;
    task_count: number;
    verified_count: number;
    created_at: string;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    datasetId: r.dataset_id,
    name: r.name,
    description: r.description,
    family: r.family,
    imageCount: r.image_count,
    taskCount: r.task_count,
    verifiedCount: r.verified_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function createDataset(input: {
  datasetId?: string;
  name: string;
  description?: string;
  family?: DatasetRecord['family'];
}): DatasetRecord {
  const datasetId = input.datasetId || `ds_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO datasets (dataset_id, name, description, family, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(datasetId, input.name.trim(), (input.description || '').trim(), input.family || 'solar_farm', now, now);
  logActivity('dataset_created', `Created dataset "${input.name.trim()}"`, { datasetId });
  return {
    datasetId,
    name: input.name.trim(),
    description: (input.description || '').trim(),
    family: input.family || 'solar_farm',
    imageCount: 0,
    taskCount: 0,
    verifiedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function renameDataset(datasetId: string, name: string, description?: string): DatasetRecord | null {
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM datasets WHERE dataset_id = ?').get(datasetId) as
    | { dataset_id: string; name: string; description: string; family: DatasetRecord['family']; created_at: string }
    | undefined;
  if (!existing) return null;
  db.prepare(
    `UPDATE datasets SET name = ?, description = ?, updated_at = ? WHERE dataset_id = ?`
  ).run(name.trim(), description !== undefined ? description.trim() : existing.description, now, datasetId);
  const all = listDatasets();
  return all.find((d) => d.datasetId === datasetId) || null;
}

export function deleteDataset(datasetId: string): boolean {
  const result = db.prepare('DELETE FROM datasets WHERE dataset_id = ?').run(datasetId);
  return result.changes > 0;
}

export function saveImageRecord(record: SyntheticImageRecord): SyntheticImageRecord {
  const existing = db.prepare('SELECT image_id FROM images WHERE image_id = ?').get(record.imageId);
  if (existing) {
    db.prepare(
      `UPDATE images SET dataset_id = ?, metadata_json = ?, ground_truth_json = ?, image_base64 = ? WHERE image_id = ?`
    ).run(
      record.datasetId,
      JSON.stringify(record.metadata),
      JSON.stringify(record.groundTruth),
      record.imageBase64,
      record.imageId
    );
  } else {
    db.prepare(
      `INSERT INTO images (
        image_id, dataset_id, family, seed, width, height, rows, cols, total_panels,
        metadata_json, ground_truth_json, image_base64, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.imageId,
      record.datasetId,
      record.family,
      record.seed,
      record.width,
      record.height,
      record.rows,
      record.cols,
      record.totalPanels,
      JSON.stringify(record.metadata),
      JSON.stringify(record.groundTruth),
      record.imageBase64,
      record.createdAt
    );
  }
  db.prepare('UPDATE datasets SET updated_at = ? WHERE dataset_id = ?').run(
    new Date().toISOString(),
    record.datasetId
  );
  return record;
}

function mapImageRow(r: {
  image_id: string;
  dataset_id: string;
  family: SyntheticImageRecord['family'];
  seed: number;
  width: number;
  height: number;
  rows: number;
  cols: number;
  total_panels: number;
  metadata_json: string;
  ground_truth_json: string;
  image_base64: string;
  created_at: string;
}): SyntheticImageRecord {
  return {
    imageId: r.image_id,
    datasetId: r.dataset_id,
    family: r.family,
    seed: r.seed,
    width: r.width,
    height: r.height,
    rows: r.rows,
    cols: r.cols,
    totalPanels: r.total_panels,
    metadata: JSON.parse(r.metadata_json) as ImageMetadata,
    groundTruth: JSON.parse(r.ground_truth_json) as GroundTruthRecord,
    imageBase64: r.image_base64,
    createdAt: r.created_at,
  };
}

export function listImages(datasetId?: string): SyntheticImageRecord[] {
  const rows = datasetId
    ? (db.prepare('SELECT * FROM images WHERE dataset_id = ? ORDER BY created_at DESC').all(datasetId) as Parameters<
        typeof mapImageRow
      >[0][])
    : (db.prepare('SELECT * FROM images ORDER BY created_at DESC').all() as Parameters<typeof mapImageRow>[0][]);
  return rows.map(mapImageRow);
}

export function getImageById(imageId: string): SyntheticImageRecord | null {
  const row = db.prepare('SELECT * FROM images WHERE image_id = ?').get(imageId) as
    | Parameters<typeof mapImageRow>[0]
    | undefined;
  return row ? mapImageRow(row) : null;
}

export function deleteImage(imageId: string): boolean {
  const result = db.prepare('DELETE FROM images WHERE image_id = ?').run(imageId);
  return result.changes > 0;
}

function mapTaskRow(r: {
  task_id: string;
  image_id: string;
  dataset_id: string;
  template_id: string;
  template_params_json: string;
  question_text: string;
  category: VisualTask['category'];
  difficulty: VisualTask['difficulty'];
  expected_format: VisualTask['expectedFormat'];
  reference_answer: string;
  evidence_coords_json: string;
  validation_status: VisualTask['validationStatus'];
  validation_report_json: string;
  created_at: string;
}): VisualTask {
  return {
    taskId: r.task_id,
    imageId: r.image_id,
    datasetId: r.dataset_id,
    templateId: r.template_id,
    templateParams: JSON.parse(r.template_params_json) as Record<string, string | number>,
    questionText: r.question_text,
    category: r.category,
    difficulty: r.difficulty,
    expectedFormat: r.expected_format,
    referenceAnswer: r.reference_answer,
    evidenceCoords: JSON.parse(r.evidence_coords_json) as VisualTask['evidenceCoords'],
    validationStatus: r.validation_status,
    validationReport: JSON.parse(r.validation_report_json) as ValidationReport,
    createdAt: r.created_at,
  };
}

export function saveTasksBatch(tasks: VisualTask[]): VisualTask[] {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO tasks (
      task_id, image_id, dataset_id, template_id, template_params_json, question_text,
      category, difficulty, expected_format, reference_answer, evidence_coords_json,
      validation_status, validation_report_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction((items: VisualTask[]) => {
    for (const t of items) {
      insert.run(
        t.taskId,
        t.imageId,
        t.datasetId,
        t.templateId,
        JSON.stringify(t.templateParams),
        t.questionText,
        t.category,
        t.difficulty,
        t.expectedFormat,
        t.referenceAnswer,
        JSON.stringify(t.evidenceCoords),
        t.validationStatus,
        JSON.stringify(t.validationReport),
        t.createdAt
      );
    }
  });
  tx(tasks);
  if (tasks.length > 0) {
    db.prepare('UPDATE datasets SET updated_at = ? WHERE dataset_id = ?').run(
      new Date().toISOString(),
      tasks[0].datasetId
    );
  }
  return tasks;
}

export function listTasks(filters?: { datasetId?: string; imageId?: string }): VisualTask[] {
  if (filters?.imageId) {
    const rows = db
      .prepare('SELECT * FROM tasks WHERE image_id = ? ORDER BY created_at DESC')
      .all(filters.imageId) as Parameters<typeof mapTaskRow>[0][];
    return rows.map(mapTaskRow);
  }
  if (filters?.datasetId) {
    const rows = db
      .prepare('SELECT * FROM tasks WHERE dataset_id = ? ORDER BY created_at DESC')
      .all(filters.datasetId) as Parameters<typeof mapTaskRow>[0][];
    return rows.map(mapTaskRow);
  }
  const rows = db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all() as Parameters<typeof mapTaskRow>[0][];
  return rows.map(mapTaskRow);
}

export function getTaskById(taskId: string): VisualTask | null {
  const row = db.prepare('SELECT * FROM tasks WHERE task_id = ?').get(taskId) as
    | Parameters<typeof mapTaskRow>[0]
    | undefined;
  return row ? mapTaskRow(row) : null;
}

export function updateTaskValidation(
  taskId: string,
  referenceAnswer: string,
  validationStatus: VisualTask['validationStatus'],
  validationReport: ValidationReport
): VisualTask | null {
  db.prepare(
    `UPDATE tasks SET reference_answer = ?, validation_status = ?, validation_report_json = ? WHERE task_id = ?`
  ).run(referenceAnswer, validationStatus, JSON.stringify(validationReport), taskId);
  return getTaskById(taskId);
}

export function deleteTask(taskId: string): boolean {
  const result = db.prepare('DELETE FROM tasks WHERE task_id = ?').run(taskId);
  return result.changes > 0;
}

function mapEvaluationRow(r: {
  evaluation_id: string;
  task_id: string;
  image_id: string;
  dataset_id: string;
  model_id: string;
  model_version: string;
  is_demo: number;
  question_text: string;
  category: EvaluationRecord['category'];
  difficulty: EvaluationRecord['difficulty'];
  prompt_sent: string;
  raw_response: string;
  parsed_answer: string;
  parsed_explanation: string;
  self_reported_confidence: number | null;
  reference_answer: string;
  is_correct: number;
  correctness_score: number;
  failure_category: EvaluationRecord['failureCategory'];
  latency_ms: number;
  status: EvaluationRecord['status'];
  error_message: string | null;
  created_at: string;
}): EvaluationRecord {
  return {
    evaluationId: r.evaluation_id,
    taskId: r.task_id,
    imageId: r.image_id,
    datasetId: r.dataset_id,
    modelId: r.model_id,
    modelVersion: r.model_version,
    isDemo: r.is_demo === 1,
    questionText: r.question_text,
    category: r.category,
    difficulty: r.difficulty,
    promptSent: r.prompt_sent,
    rawResponse: r.raw_response,
    parsedAnswer: r.parsed_answer,
    parsedExplanation: r.parsed_explanation,
    selfReportedConfidence: r.self_reported_confidence,
    referenceAnswer: r.reference_answer,
    isCorrect: r.is_correct === 1,
    correctnessScore: r.correctness_score,
    failureCategory: r.failure_category,
    latencyMs: r.latency_ms,
    status: r.status,
    errorMessage: r.error_message || undefined,
    createdAt: r.created_at,
  };
}

export function saveEvaluation(record: EvaluationRecord): EvaluationRecord {
  db.prepare(
    `INSERT INTO evaluations (
      evaluation_id, task_id, image_id, dataset_id, model_id, model_version, is_demo,
      question_text, category, difficulty, prompt_sent, raw_response, parsed_answer,
      parsed_explanation, self_reported_confidence, reference_answer, is_correct,
      correctness_score, failure_category, latency_ms, status, error_message, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.evaluationId,
    record.taskId,
    record.imageId,
    record.datasetId,
    record.modelId,
    record.modelVersion,
    record.isDemo ? 1 : 0,
    record.questionText,
    record.category,
    record.difficulty,
    record.promptSent,
    record.rawResponse,
    record.parsedAnswer,
    record.parsedExplanation,
    record.selfReportedConfidence,
    record.referenceAnswer,
    record.isCorrect ? 1 : 0,
    record.correctnessScore,
    record.failureCategory,
    record.latencyMs,
    record.status,
    record.errorMessage || null,
    record.createdAt
  );
  return record;
}

export function listEvaluations(filters?: {
  datasetId?: string;
  modelId?: string;
  includeDemo?: boolean;
}): EvaluationRecord[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];
  if (filters?.datasetId) {
    conditions.push('dataset_id = ?');
    params.push(filters.datasetId);
  }
  if (filters?.modelId) {
    conditions.push('model_id = ?');
    params.push(filters.modelId);
  }
  if (filters?.includeDemo === false) {
    conditions.push('is_demo = 0');
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM evaluations ${where} ORDER BY created_at DESC`)
    .all(...params) as Parameters<typeof mapEvaluationRow>[0][];
  return rows.map(mapEvaluationRow);
}

export function clearAllEvaluations(): number {
  const res = db.prepare('DELETE FROM evaluations').run();
  return res.changes;
}
