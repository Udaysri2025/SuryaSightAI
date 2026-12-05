import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Box, Play, ScanLine, Sparkles } from 'lucide-react';
import { LivePipelineRunner } from '../components/LivePipelineRunner';
import { SceneEvidenceCanvas } from '../components/SceneEvidenceCanvas';
import { SuryaHoloStage3D } from '../components/SuryaHoloStage3D';
import { generateSceneMetadata } from '../engine/imageFactory';
import { renderSceneToDataURL } from '../engine/sceneRenderer';
import type {
  ActivityLogRecord,
  DatasetRecord,
  EvaluationRecord,
  SceneConfig,
  SyntheticImageRecord,
} from '../shared/types';

export interface OverviewPayload {
  stats: {
    totalImages: number;
    totalTasks: number;
    verifiedAnswers: number;
    validationFailures: number;
    needsReviewCount: number;
    totalEvaluations: number;
    overallAccuracy: number;
    avgLatencyMs: number;
  };
  generationSeries: Array<{ date: string; images: number; tasks: number }>;
  categoryDistribution: Array<{ category: string; count: number }>;
  modelComparison: Array<{
    modelId: string;
    isDemo: boolean;
    total: number;
    accuracy: number;
    avgLatencyMs: number;
  }>;
  difficultyAccuracy: Array<{
    difficulty: string;
    total: number;
    correct: number;
    accuracy: number;
  }>;
  recentDatasets: DatasetRecord[];
  recentEvaluations: EvaluationRecord[];
  activity: ActivityLogRecord[];
}

interface OverviewViewProps {
  data: OverviewPayload | null;
  images: SyntheticImageRecord[];
  loading: boolean;
  geminiKeyConfigured: boolean;
  onNavigate: (tab: string) => void;
  onRunSampleWorkflow: () => Promise<void>;
  onPipelineCompleted: (datasetId: string) => Promise<void>;
  runningSample: boolean;
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid rgba(24, 17, 14, 0.12)',
  borderRadius: '10px',
  color: '#18110E',
  fontSize: '12px',
  boxShadow: '0 8px 24px rgba(24, 17, 14, 0.08)',
};

const HERO_PREVIEW_CONFIG: SceneConfig = {
  family: 'solar_farm',
  rows: 10,
  cols: 12,
  panelAspectRatio: 1.4,
  panelSpacing: 8,
  sectionsCount: 4,
  orientation: 'landscape',
  layout: 'grid',
  conditions: ['mixed_defects', 'partial_shadows', 'uneven_illumination', 'partial_occlusion'],
  resolutionWidth: 1024,
  resolutionHeight: 768,
  difficulty: 'Expert',
  seed: 202604,
  defectDistribution: 'uniform',
  visualComplexity: 'medium',
  defectDensity: 0.14,
};

export const OverviewView: React.FC<OverviewViewProps> = ({
  data,
  images,
  loading,
  geminiKeyConfigured,
  onNavigate,
  onRunSampleWorkflow,
  onPipelineCompleted,
  runningSample,
}) => {
  const stats = data?.stats || {
    totalImages: 0,
    totalTasks: 0,
    verifiedAnswers: 0,
    validationFailures: 0,
    needsReviewCount: 0,
    totalEvaluations: 0,
    overallAccuracy: 0,
    avgLatencyMs: 0,
  };

  const [opticalStageMode, setOpticalStageMode] = useState<'3d' | '2d'>('3d');

  // Interactive optical workbench specimen: latest persisted image or live deterministic 10x12 Seed 202604 preview
  const specimen = useMemo(() => {
    if (images.length > 0) {
      return {
        imageBase64: images[0].imageBase64,
        metadata: images[0].metadata,
        isLiveSamplePreview: false,
      };
    }
    const { metadata } = generateSceneMetadata(HERO_PREVIEW_CONFIG, 'preview_10x12_202604');
    const imageBase64 = renderSceneToDataURL(metadata);
    return {
      imageBase64,
      metadata,
      isLiveSamplePreview: true,
    };
  }, [images]);

  const isEmpty = stats.totalImages === 0 && stats.totalTasks === 0;

  const pipelineStages = [
    {
      step: '01. Generate',
      title: 'Synthetic Scenes',
      metric: `${stats.totalImages} scenes`,
      activeBg: 'bg-[#FFF3E6] hover:bg-[#FFE6CE] border-[#FDBA74]',
      accent: 'text-[#C2410C]',
      tab: 'image-factory',
    },
    {
      step: '02. Question',
      title: 'Visual Tasks',
      metric: `${stats.totalTasks} tasks`,
      activeBg: 'bg-[#FEF9C3] hover:bg-[#FEF08A] border-[#FACC15]',
      accent: 'text-[#854D0E]',
      tab: 'task-generator',
    },
    {
      step: '03. Verify',
      title: 'Deterministic Proof',
      metric: `${stats.verifiedAnswers} verified`,
      activeBg: 'bg-[#FFF0F4] hover:bg-[#FFE4EB] border-[#FDA4AF]',
      accent: 'text-[#BE123C]',
      tab: 'verification',
    },
    {
      step: '04. Evaluate',
      title: 'Vision Benchmark',
      metric: `${stats.totalEvaluations} runs · ${stats.overallAccuracy}%`,
      activeBg: 'bg-white hover:bg-[#FFFAF5] border-[#18110E]/12',
      accent: 'text-[#18110E]',
      tab: 'evaluation',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Split Asymmetric Interactive Workbench Hero */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Editorial Framing, Primary Actions, 4-Stage Stepper */}
        <div className="xl:col-span-6 porcelain-card rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#EA580C]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Synthetic Visual Intelligence & Benchmarking</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[#18110E] leading-[1.14]">
              Generate, verify, and benchmark multimodal reasoning.
            </h1>

            <p className="text-sm text-[#5C4D44] leading-relaxed max-w-xl">
              An automated visual task factory combining deterministic procedural solar farm imagery, independent
              ground-truth calculation, and calibrated Gemini vision evaluation.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void onRunSampleWorkflow()}
                disabled={runningSample}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#EA580C] hover:bg-[#D9480F] active:scale-[0.98] disabled:opacity-50 text-white transition-all whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {runningSample ? 'Generating 10×12 Demo…' : 'Load 10×12 Sample Benchmark'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('image-factory')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#FFF0F4] hover:bg-[#FFE2EA] border border-[#FDA4AF] text-[#9F1239] transition-colors whitespace-nowrap shrink-0"
              >
                Open Scene Factory
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FACC15] text-[#422006] transition-colors whitespace-nowrap shrink-0"
              >
                Try Blind Visual Challenge
              </button>
            </div>
          </div>

          {/* Interactive 4-Stage Pipeline Navigator */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#18110E]/8">
            {pipelineStages.map((stage) => (
              <button
                key={stage.step}
                type="button"
                onClick={() => onNavigate(stage.tab)}
                className={`text-left rounded-xl border p-3 transition-all active:scale-[0.98] ${stage.activeBg}`}
              >
                <div className={`text-[11px] font-mono font-semibold ${stage.accent}`}>{stage.step}</div>
                <div className="mt-1 text-xs font-bold text-[#18110E] truncate">{stage.title}</div>
                <div className="mt-1 text-[11px] font-mono text-[#5C4D44] tabular-nums truncate">
                  {loading ? '—' : stage.metric}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Live Interactive 3D Surya Holo-Stage & 2D X-Ray Workbench */}
        <div className="xl:col-span-6 porcelain-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#18110E]">
                {opticalStageMode === '3d' ? '3D Surya Chakra Holo-Stage (WebGL)' : '2D X-Ray Optical Workbench'}
              </div>
              <div className="text-[11px] font-mono text-[#7D6A5E] tabular-nums">
                {specimen.metadata.rows}×{specimen.metadata.cols} ({specimen.metadata.totalPanels} panels) · Seed{' '}
                {specimen.metadata.seed} · {specimen.isLiveSamplePreview ? 'Live Interactive Twin' : specimen.metadata.imageId}
              </div>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#FFFAF5] border border-[#18110E]/10 shrink-0">
              <button
                type="button"
                onClick={() => setOpticalStageMode('3d')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  opticalStageMode === '3d' ? 'bg-[#EA580C] text-white' : 'text-[#5C4D44] hover:text-[#18110E]'
                }`}
              >
                <Box className="w-3 h-3" />
                3D Holo-Stage
              </button>
              <button
                type="button"
                onClick={() => setOpticalStageMode('2d')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  opticalStageMode === '2d' ? 'bg-[#FFF0F4] text-[#9F1239] border border-[#FDA4AF]' : 'text-[#5C4D44] hover:text-[#18110E]'
                }`}
              >
                <ScanLine className="w-3 h-3" />
                2D X-Ray Lens
              </button>
            </div>
          </div>

          {opticalStageMode === '3d' ? (
            <SuryaHoloStage3D metadata={specimen.metadata} heightClass="h-[340px]" />
          ) : (
            <SceneEvidenceCanvas
              imageBase64={specimen.imageBase64}
              metadata={specimen.metadata}
              initialSplitLens={true}
              showGrid={true}
              showDefects={true}
              compactControls={true}
            />
          )}
        </div>
      </div>

      {/* Autonomous 9-Step Pipeline Execution Strip */}
      <LivePipelineRunner
        geminiKeyConfigured={geminiKeyConfigured}
        onPipelineCompleted={onPipelineCompleted}
        onNavigate={onNavigate}
      />

      {/* Unified Architectural 7-Metric Ledger */}
      <div className="porcelain-card rounded-2xl grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[#18110E]/8 overflow-hidden">
        {[
          { label: 'Generated Images', value: stats.totalImages },
          { label: 'Visual Tasks', value: stats.totalTasks },
          { label: 'Verified Answers', value: stats.verifiedAnswers },
          { label: 'Validation Failures', value: stats.validationFailures, warn: stats.validationFailures > 0 },
          { label: 'Model Evaluations', value: stats.totalEvaluations },
          { label: 'Overall Accuracy', value: `${stats.overallAccuracy}%` },
          { label: 'Avg Eval Latency', value: `${stats.avgLatencyMs} ms` },
        ].map((kpi) => (
          <div key={kpi.label} className="px-4 py-3.5 hover:bg-[#FFFAF5] transition-colors">
            <div className="text-[11px] text-[#6E5C52] truncate">{kpi.label}</div>
            <div
              className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                kpi.warn ? 'text-[#BE123C]' : 'text-[#18110E]'
              }`}
            >
              {loading ? '—' : kpi.value}
            </div>
          </div>
        ))}
      </div>

      {isEmpty && !loading && (
        <div className="rounded-2xl border border-[#FDBA74] bg-[#FFF4E8] px-5 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-sm font-bold text-[#18110E]">Database Ready — Load or Run the 10×12 Benchmark</h2>
            <p className="mt-1 text-xs text-[#5C4D44]">
              All metrics above reflect zero persisted records. Click &quot;Run 9-Step Pipeline&quot; above or load the
              reproducible 120-panel Seed 202604 demo to populate empirical evaluation charts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRunSampleWorkflow()}
            disabled={runningSample}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#EA580C] hover:bg-[#D9480F] text-white whitespace-nowrap shrink-0"
          >
            {runningSample ? 'Generating Demo…' : 'Load Demo Dataset'}
          </button>
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="porcelain-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#18110E]">Image & Task Generation Activity</h2>
            <p className="text-xs text-[#7D6A5E]">Daily count of persisted synthetic scenes and tasks</p>
          </div>
          <div className="h-56">
            {data && data.generationSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.generationSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                  <XAxis dataKey="date" stroke="#7D6A5E" fontSize={11} />
                  <YAxis stroke="#7D6A5E" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="images" name="Images" fill="#F97316" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="tasks" name="Visual Tasks" fill="#FB7185" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#8A776B]">
                No generation activity recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="porcelain-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#18110E]">Visual Challenge Category Distribution</h2>
            <p className="text-xs text-[#7D6A5E]">Generated tasks across the 6 reasoning taxonomies</p>
          </div>
          <div className="h-56">
            {stats.totalTasks > 0 && data ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.categoryDistribution} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" horizontal={false} />
                  <XAxis type="number" stroke="#7D6A5E" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="category" stroke="#4A3A30" fontSize={11} width={140} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Tasks" fill="#EAB308" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#8A776B]">
                Generate visual tasks to inspect category distribution.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="porcelain-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#18110E]">Model Performance Comparison</h2>
              <p className="text-xs text-[#7D6A5E]">Accuracy percentage across evaluated vision models</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('evaluation')}
              className="text-xs font-semibold text-[#EA580C] hover:text-[#B83B0A] whitespace-nowrap shrink-0"
            >
              Open Arena →
            </button>
          </div>
          <div className="h-52">
            {data && data.modelComparison.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.modelComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                  <XAxis dataKey="modelId" stroke="#4A3A30" fontSize={11} />
                  <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="accuracy" name="Accuracy %" radius={[4, 4, 0, 0]}>
                    {data.modelComparison.map((entry) => (
                      <Cell key={entry.modelId} fill={entry.isDemo ? '#FDA4AF' : '#EA580C'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#8A776B]">
                No model evaluations submitted yet. Run tasks in Model Evaluation Lab.
              </div>
            )}
          </div>
        </div>

        <div className="porcelain-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#18110E]">Difficulty-wise Accuracy</h2>
              <p className="text-xs text-[#7D6A5E]">Evaluation accuracy stratified from Easy to Expert</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-[#BE123C] hover:text-[#9F1239] whitespace-nowrap shrink-0"
            >
              Calibration & ECE →
            </button>
          </div>
          <div className="h-52">
            {stats.totalEvaluations > 0 && data ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.difficultyAccuracy}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                  <XAxis dataKey="difficulty" stroke="#4A3A30" fontSize={11} />
                  <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#FB7185" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#8A776B]">
                Difficulty accuracy populates after model evaluations complete.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="porcelain-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#18110E]">Recent Datasets</h2>
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="text-xs font-semibold text-[#EA580C] hover:text-[#B83B0A]"
            >
              Manage
            </button>
          </div>
          {data && data.recentDatasets.length > 0 ? (
            <div className="divide-y divide-[#18110E]/6">
              {data.recentDatasets.map((ds) => (
                <div key={ds.datasetId} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#18110E] truncate">{ds.name}</div>
                    <div className="text-xs text-[#6E5C52] font-mono tabular-nums">
                      {ds.imageCount || 0} images · {ds.taskCount || 0} tasks · {ds.verifiedCount || 0} verified
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#8A776B] py-4">No datasets found.</div>
          )}
        </div>

        <div className="porcelain-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#18110E]">Recent Evaluations</h2>
            <button
              type="button"
              onClick={() => onNavigate('evaluation')}
              className="text-xs font-semibold text-[#EA580C] hover:text-[#B83B0A]"
            >
              Inspect
            </button>
          </div>
          {data && data.recentEvaluations.length > 0 ? (
            <div className="divide-y divide-[#18110E]/6">
              {data.recentEvaluations.slice(0, 5).map((ev) => (
                <div key={ev.evaluationId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#18110E] truncate">{ev.questionText}</div>
                    <div className="text-[11px] text-[#6E5C52] font-mono tabular-nums">
                      {ev.modelId} · {ev.latencyMs} ms {ev.isDemo ? '· Demo Baseline' : ''}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                      ev.status === 'api_error'
                        ? 'text-[#B45309]'
                        : ev.isCorrect
                        ? 'text-[#15803D]'
                        : 'text-[#BE123C]'
                    }`}
                  >
                    {ev.status === 'api_error' ? 'Error' : ev.isCorrect ? 'Pass' : 'Fail'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#8A776B] py-4">No evaluation runs recorded yet.</div>
          )}
        </div>

        <div className="porcelain-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#18110E]">Latest System Activity</h2>
          </div>
          {data && data.activity.length > 0 ? (
            <div className="divide-y divide-[#18110E]/6">
              {data.activity.slice(0, 5).map((act) => (
                <div key={act.id} className="py-2.5">
                  <div className="text-xs text-[#2B201A]">{act.summary}</div>
                  <div className="mt-0.5 text-[11px] text-[#8A776B] font-mono tabular-nums">
                    {act.actionType.replace(/_/g, ' ')} · {new Date(act.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#8A776B] py-4">
              System activity logs will appear as you generate and evaluate benchmarks.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
