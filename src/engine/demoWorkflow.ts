import type { DatasetRecord, SceneConfig, SyntheticImageRecord, VisualTask } from '../shared/types';
import { generateSceneMetadata } from './imageFactory';
import { renderSceneToDataURL } from './sceneRenderer';
import { generateTasksForImage } from './taskGenerator';

export interface SampleWorkflowOutput {
  dataset: DatasetRecord;
  image: SyntheticImageRecord;
  tasks: VisualTask[];
}

export async function runSampleBenchmarkWorkflow(): Promise<SampleWorkflowOutput> {
  // 1. Ensure or create dedicated reproducible Hackathon Demo dataset
  const dsRes = await fetch('/api/datasets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: '10x12 Solar Benchmark Demo (Seed 202604)',
      description:
        'Reproducible 120-panel synthetic solar farm inspection benchmark generated with fixed seed 202604 across all 6 challenge categories.',
      family: 'solar_farm',
    }),
  });
  if (!dsRes.ok) {
    throw new Error('Failed to create sample benchmark dataset.');
  }
  const dataset = (await dsRes.json()) as DatasetRecord;

  // 2. Step 1 & 2: Generate 10x12 (120 panels) synthetic solar farm with known defects & challenging conditions
  const config: SceneConfig = {
    family: 'solar_farm',
    rows: 10,
    cols: 12,
    panelAspectRatio: 1.4,
    panelSpacing: 8,
    sectionsCount: 4,
    orientation: 'landscape',
    layout: 'grid',
    conditions: ['mixed_defects', 'partial_shadows', 'uneven_illumination', 'partial_occlusion'],
    resolutionWidth: 1280,
    resolutionHeight: 960,
    difficulty: 'Expert',
    seed: 202604,
    defectDistribution: 'uniform',
    visualComplexity: 'medium',
    defectDensity: 0.14,
  };

  const { metadata, groundTruth } = generateSceneMetadata(config, `img_demo_10x12_202604_${Date.now().toString().slice(-4)}`);
  const imageBase64 = renderSceneToDataURL(metadata);

  const imagePayload: SyntheticImageRecord = {
    imageId: metadata.imageId,
    datasetId: dataset.datasetId,
    family: metadata.family,
    seed: metadata.seed,
    width: metadata.width,
    height: metadata.height,
    rows: metadata.rows,
    cols: metadata.cols,
    totalPanels: metadata.totalPanels,
    metadata,
    groundTruth,
    imageBase64,
    createdAt: new Date().toISOString(),
  };

  const imgRes = await fetch('/api/images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(imagePayload),
  });
  if (!imgRes.ok) {
    throw new Error('Failed to persist sample synthetic image.');
  }
  const savedImage = (await imgRes.json()) as SyntheticImageRecord;

  // 3. Step 3, 4, 5: Generate >= 10 visual questions, calculate independent reference answers, & validate
  const generatedTasks = generateTasksForImage(metadata, dataset.datasetId, { maxTasks: 14 });

  const taskRes = await fetch('/api/tasks/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks: generatedTasks }),
  });
  if (!taskRes.ok) {
    throw new Error('Failed to persist generated benchmark tasks.');
  }
  const savedTasks = (await taskRes.json()) as VisualTask[];

  return {
    dataset,
    image: savedImage,
    tasks: savedTasks,
  };
}
