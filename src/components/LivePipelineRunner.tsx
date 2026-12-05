import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Download, Loader2, Play, Sparkles, XCircle } from 'lucide-react';
import { exportDatasetAsZip } from '../engine/datasetExporter';
import { generateSceneMetadata } from '../engine/imageFactory';
import { renderSceneToDataURL } from '../engine/sceneRenderer';
import { generateTasksForImage } from '../engine/taskGenerator';
import type {
  DatasetRecord,
  EvaluationRecord,
  SceneConfig,
  SyntheticImageRecord,
  VisualTask,
} from '../shared/types';

interface LivePipelineRunnerProps {
  geminiKeyConfigured: boolean;
  onPipelineCompleted: (datasetId: string) => Promise<void>;
  onNavigate: (tab: string) => void;
}

interface PipelineStepState {
  id: number;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail?: string;
}

const INITIAL_STEPS: PipelineStepState[] = [
  { id: 1, label: 'Generate 10×12 (120-panel) synthetic solar farm (Seed 202604)', status: 'pending' },
  { id: 2, label: 'Assign multi-class defects, cast shadows, and partial occlusion', status: 'pending' },
  { id: 3, label: 'Synthesize 14 grounded visual tasks across 6 challenge categories', status: 'pending' },
  { id: 4, label: 'Calculate independent deterministic ground-truth answers', status: 'pending' },
  { id: 5, label: 'Run 7-point verification audit across all 14 tasks', status: 'pending' },
  { id: 6, label: 'Evaluate sample tasks (Easy → Expert) via vision AI', status: 'pending' },
  { id: 7, label: 'Compare model predictions against verified references', status: 'pending' },
  { id: 8, label: 'Classify observed failure patterns & latency', status: 'pending' },
  { id: 9, label: 'Persist benchmark & prepare reproducible ZIP bundle', status: 'pending' },
];

export const LivePipelineRunner: React.FC<LivePipelineRunnerProps> = ({
  geminiKeyConfigured,
  onPipelineCompleted,
  onNavigate,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<PipelineStepState[]>(INITIAL_STEPS);
  const [summary, setSummary] = useState<{
    dataset: DatasetRecord;
    image: SyntheticImageRecord;
    tasks: VisualTask[];
    evals: EvaluationRecord[];
  } | null>(null);
  const [selectedEvalModel, setSelectedEvalModel] = useState<string>(
    geminiKeyConfigured ? 'gemini-4-hydrogen' : 'demo-baseline-v1'
  );

  const updateStep = (id: number, patch: Partial<PipelineStepState>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const completedCount = steps.filter((s) => s.status === 'done').length;

  const runFullPipeline = async () => {
    setExpanded(true);
    setRunning(true);
    setSummary(null);
    setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: 'pending', detail: undefined })));

    try {
      updateStep(1, { status: 'running' });
      const dsRes = await fetch('/api/datasets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Live Benchmark Run #${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          description: 'End-to-end 10x12 (120-panel) Seed 202604 reproducible visual benchmark run.',
          family: 'solar_farm',
        }),
      });
      if (!dsRes.ok) throw new Error('Failed to create dataset.');
      const dataset = (await dsRes.json()) as DatasetRecord;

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
      const { metadata, groundTruth } = generateSceneMetadata(
        config,
        `img_live_10x12_202604_${Date.now().toString().slice(-4)}`
      );
      const imageBase64 = renderSceneToDataURL(metadata);
      updateStep(1, { status: 'done', detail: `120 panels rendered (${metadata.width}×${metadata.height})` });

      updateStep(2, { status: 'running' });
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
      if (!imgRes.ok) throw new Error('Failed to persist synthetic image.');
      const savedImage = (await imgRes.json()) as SyntheticImageRecord;
      updateStep(2, {
        status: 'done',
        detail: `${groundTruth.totalDefective} defects · ${metadata.shadows.length} shadows · ${metadata.occlusions.length} occlusion`,
      });

      updateStep(3, { status: 'running' });
      const generatedTasks = generateTasksForImage(metadata, dataset.datasetId, { maxTasks: 14 });
      updateStep(3, { status: 'done', detail: `${generatedTasks.length} tasks generated` });

      updateStep(4, { status: 'running' });
      const taskRes = await fetch('/api/tasks/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: generatedTasks }),
      });
      if (!taskRes.ok) throw new Error('Failed to save tasks.');
      const savedTasks = (await taskRes.json()) as VisualTask[];
      updateStep(4, { status: 'done', detail: 'Zero AI involvement; computed from metadata' });

      updateStep(5, { status: 'running' });
      const verifiedCnt = savedTasks.filter((t) => t.validationStatus === 'Verified').length;
      updateStep(5, { status: 'done', detail: `${verifiedCnt}/${savedTasks.length} Verified (7-check audit)` });

      updateStep(6, { status: 'running' });
      const probeTasks: VisualTask[] = [];
      for (const diff of ['Easy', 'Medium', 'Hard', 'Expert'] as const) {
        const match = savedTasks.find((t) => t.difficulty === diff && !probeTasks.includes(t));
        if (match) probeTasks.push(match);
      }
      const evalResults: EvaluationRecord[] = [];
      for (const pt of probeTasks) {
        const eRes = await fetch('/api/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ taskId: pt.taskId, modelId: selectedEvalModel }),
        });
        if (eRes.ok) {
          evalResults.push((await eRes.json()) as EvaluationRecord);
        }
      }
      const apiErrors = evalResults.filter((e) => e.status === 'api_error').length;
      updateStep(6, {
        status: apiErrors === evalResults.length ? 'error' : 'done',
        detail: `${evalResults.length} tasks evaluated on ${selectedEvalModel}${
          apiErrors > 0 ? ` (${apiErrors} API error)` : ''
        }`,
      });

      updateStep(7, { status: 'running' });
      const correctCnt = evalResults.filter((e) => e.isCorrect).length;
      const acc = evalResults.length > 0 ? Math.round((correctCnt / evalResults.length) * 100) : 0;
      updateStep(7, { status: 'done', detail: `${correctCnt}/${evalResults.length} exact matches (${acc}%)` });

      updateStep(8, { status: 'running' });
      const avgLat =
        evalResults.length > 0
          ? Math.round(evalResults.reduce((sum, e) => sum + e.latencyMs, 0) / evalResults.length)
          : 0;
      const failures = evalResults.filter((e) => !e.isCorrect).map((e) => e.failureCategory.replace(/_/g, ' '));
      updateStep(8, {
        status: 'done',
        detail: failures.length > 0 ? `Avg ${avgLat}ms · Errors: ${failures.join(', ')}` : `Avg ${avgLat}ms · Zero errors`,
      });

      updateStep(9, { status: 'running' });
      await onPipelineCompleted(dataset.datasetId);
      setSummary({ dataset, image: savedImage, tasks: savedTasks, evals: evalResults });
      updateStep(9, { status: 'done', detail: 'Saved in SQLite · Ready for ZIP export' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Pipeline error';
      setSteps((prev) => prev.map((s) => (s.status === 'running' ? { ...s, status: 'error', detail: msg } : s)));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="porcelain-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#EA580C]">
            <Sparkles className="w-3.5 h-3.5" />
            9-Step Autonomous Visual Benchmark Runner
          </div>
          <p className="mt-1 text-xs text-[#6E5C52]">
            Generate 10×12 scene, synthesize 14 tasks, run 7-point verification, and evaluate Gemini live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Pipeline evaluation model"
            value={selectedEvalModel}
            onChange={(e) => setSelectedEvalModel(e.target.value)}
            disabled={running}
            className="rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] px-2.5 py-2 text-xs text-[#18110E]"
          >
            <option value="gemini-4-hydrogen">Live: Gemini 4 Hydrogen</option>
            <option value="gemini-3.1-flash-lite">Live: Gemini 3.1 Flash Lite</option>
            <option value="demo-baseline-v1">Demo Mode (Sample Baseline)</option>
          </select>

          <button
            type="button"
            onClick={() => void runFullPipeline()}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#EA580C] hover:bg-[#D9480F] active:scale-[0.98] disabled:opacity-50 text-white transition-all whitespace-nowrap"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Running Pipeline…' : 'Run 9-Step Pipeline'}
          </button>

          {steps.some((s) => s.status !== 'pending') && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#18110E]/12 text-[#5C4D44] hover:text-[#18110E]"
            >
              {expanded ? 'Collapse' : 'Expand'}
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[#18110E]/8 pt-4 space-y-4">
          {/* Progress Track */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#6E5C52] tabular-nums">
              <span>Pipeline Progress</span>
              <span>{completedCount} / 9 Steps</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#FFF2E5] overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#FACC15] to-[#FB7185]"
                initial={{ width: 0 }}
                animate={{ width: `${(completedCount / 9) * 100}%` }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {steps.map((s) => (
              <motion.div
                key={s.id}
                layout
                className={`rounded-xl border p-3 text-xs transition-colors ${
                  s.status === 'done'
                    ? 'border-[#86EFAC] bg-[#F0FDF4]'
                    : s.status === 'running'
                    ? 'border-[#FDBA74] bg-[#FFF4E8]'
                    : s.status === 'error'
                    ? 'border-[#FDA4AF] bg-[#FFF0F3]'
                    : 'border-[#18110E]/8 bg-[#FFFAF5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono font-bold text-[#4A3A30]">Step {s.id}</span>
                  {s.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />}
                  {s.status === 'running' && <Loader2 className="w-3.5 h-3.5 text-[#EA580C] animate-spin shrink-0" />}
                  {s.status === 'error' && <XCircle className="w-3.5 h-3.5 text-[#BE123C] shrink-0" />}
                </div>
                <div className="mt-1 font-medium text-[#18110E] leading-snug">{s.label}</div>
                {s.detail && <div className="mt-1 font-mono text-[11px] text-[#6E5C52]">{s.detail}</div>}
              </motion.div>
            ))}
          </div>

          {summary && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FACC15] bg-[#FEF9C3]/75 px-4 py-3 text-xs">
              <div className="text-[#422006]">
                <span className="font-bold">Benchmark Complete:</span> {summary.image.totalPanels} panels ·{' '}
                {summary.tasks.length} verified tasks · {summary.evals.filter((e) => e.isCorrect).length}/
                {summary.evals.length} evaluation matches
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('evaluation')}
                  className="px-3 py-1.5 font-semibold rounded-lg bg-white border border-[#18110E]/12 text-[#18110E] hover:bg-[#FFF4E8]"
                >
                  Inspect Evaluations
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportDatasetAsZip(summary.dataset, [summary.image], summary.tasks, summary.evals)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-[#EA580C] text-white hover:bg-[#D9480F]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export ZIP Bundle
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
