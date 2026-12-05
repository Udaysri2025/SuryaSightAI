import JSZip from 'jszip';
import type { DatasetRecord, EvaluationRecord, SyntheticImageRecord, VisualTask } from '../shared/types';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTasksCsv(tasks: VisualTask[]): string {
  const headers = [
    'task_id',
    'image_id',
    'dataset_id',
    'category',
    'difficulty',
    'expected_format',
    'question_text',
    'reference_answer',
    'validation_status',
    'recomputed_answer',
    'created_at',
  ];
  const rows = tasks.map((t) =>
    [
      t.taskId,
      t.imageId,
      t.datasetId,
      t.category,
      t.difficulty,
      t.expectedFormat,
      t.questionText,
      t.referenceAnswer,
      t.validationStatus,
      t.validationReport.recomputedAnswer,
      t.createdAt,
    ]
      .map(csvEscape)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function exportDatasetAsJson(
  dataset: DatasetRecord,
  images: SyntheticImageRecord[],
  tasks: VisualTask[],
  evaluations: EvaluationRecord[]
): void {
  const payload = {
    schemaVersion: '1.0.0',
    platform: 'SuryaSight AI',
    exportedAt: new Date().toISOString(),
    dataset,
    images,
    tasks,
    evaluations,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_benchmark.json`);
}

export function exportDatasetAsCsv(dataset: DatasetRecord, tasks: VisualTask[]): void {
  const csv = buildTasksCsv(tasks);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_tasks.csv`);
}

export async function exportDatasetAsZip(
  dataset: DatasetRecord,
  images: SyntheticImageRecord[],
  tasks: VisualTask[],
  evaluations: EvaluationRecord[]
): Promise<void> {
  const zip = new JSZip();
  const safeName = dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'dataset';

  const imgFolder = zip.folder('images');
  const metaFolder = zip.folder('metadata');

  for (const img of images) {
    const base64Data = img.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    imgFolder?.file(`${img.imageId}.png`, base64Data, { base64: true });
    metaFolder?.file(
      `${img.imageId}_metadata.json`,
      JSON.stringify({ metadata: img.metadata, groundTruth: img.groundTruth }, null, 2)
    );
  }

  zip.file(
    'benchmark_manifest.json',
    JSON.stringify(
      {
        schemaVersion: '1.0.0',
        platform: 'SuryaSight AI',
        exportedAt: new Date().toISOString(),
        dataset,
        imageCount: images.length,
        taskCount: tasks.length,
        evaluationCount: evaluations.length,
      },
      null,
      2
    )
  );
  zip.file('tasks.csv', buildTasksCsv(tasks));
  zip.file('tasks.json', JSON.stringify(tasks, null, 2));
  zip.file('evaluations.json', JSON.stringify(evaluations, null, 2));
  zip.file(
    'SCHEMA.md',
    [
      '# SuryaSight AI Benchmark Export Schema (v1.0.0)',
      '',
      '- `benchmark_manifest.json`: Dataset summary and counts.',
      '- `images/<imageId>.png`: Procedurally generated synthetic PNG images.',
      '- `metadata/<imageId>_metadata.json`: Full deterministic panel coordinates, defect labels, occlusion ratios, and separated ground-truth summary.',
      '- `tasks.csv` / `tasks.json`: Generated visual questions, categories, difficulty levels, reference answers, and validation reports.',
      '- `evaluations.json`: Stored multimodal evaluation runs with model IDs, responses, latency, and error classifications.',
    ].join('\n')
  );

  const content = await zip.generateAsync({ type: 'blob' });
  triggerDownload(content, `${safeName}_bundle.zip`);
}
