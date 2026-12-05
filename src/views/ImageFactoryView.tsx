import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Save, Sparkles } from 'lucide-react';
import { FAMILY_REGISTRY } from '../engine/familyRegistry';
import { generateSceneMetadata } from '../engine/imageFactory';
import { getDefaultSceneConfig, renderSceneToDataURL } from '../engine/sceneRenderer';
import { generateTasksForImage } from '../engine/taskGenerator';
import type {
  DatasetRecord,
  DefectDistribution,
  DifficultyLevel,
  ImageFamilyId,
  PanelOrientation,
  SceneConfig,
  SceneLayout,
  SyntheticImageRecord,
  VisualComplexity,
  VisualCondition,
} from '../shared/types';
import { SceneEvidenceCanvas } from '../components/SceneEvidenceCanvas';
import { SuryaHoloStage3D } from '../components/SuryaHoloStage3D';

interface ImageFactoryViewProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onImageSaved: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

const CONDITION_OPTIONS: Array<{ id: VisualCondition; label: string }> = [
  { id: 'clean', label: 'Clean Panels' },
  { id: 'dust', label: 'Dust Accumulation' },
  { id: 'cracked', label: 'Cracked Panels' },
  { id: 'broken', label: 'Broken Panels' },
  { id: 'discoloration', label: 'Discoloration' },
  { id: 'partial_shadows', label: 'Partial Shadows' },
  { id: 'uneven_illumination', label: 'Uneven Illumination' },
  { id: 'partial_occlusion', label: 'Partial Occlusion' },
  { id: 'mixed_defects', label: 'Mixed Visual Defects' },
];

const RESOLUTIONS = [
  { label: '800 × 600', w: 800, h: 600 },
  { label: '1024 × 768', w: 1024, h: 768 },
  { label: '1280 × 960', w: 1280, h: 960 },
  { label: '1600 × 1200', w: 1600, h: 1200 },
];

const SCENE_PRESETS: Array<{ label: string; apply: (prev: SceneConfig) => SceneConfig }> = [
  {
    label: '10×12 Benchmark (Seed 202604)',
    apply: () => ({
      ...getDefaultSceneConfig(),
      rows: 10,
      cols: 12,
      sectionsCount: 4,
      seed: 202604,
      defectDensity: 0.14,
      conditions: ['mixed_defects', 'partial_shadows', 'uneven_illumination', 'partial_occlusion'],
    }),
  },
  {
    label: 'Dust & Glare Storm',
    apply: (p) => ({
      ...p,
      rows: 8,
      cols: 10,
      sectionsCount: 3,
      layout: 'staggered',
      orientation: 'tilted',
      conditions: ['dust', 'uneven_illumination', 'partial_shadows'],
      defectDensity: 0.28,
      visualComplexity: 'high',
      difficulty: 'Hard',
    }),
  },
  {
    label: 'Edge Crack Stress Test',
    apply: (p) => ({
      ...p,
      rows: 8,
      cols: 12,
      sectionsCount: 4,
      layout: 'corridor',
      orientation: 'landscape',
      conditions: ['cracked', 'broken', 'partial_occlusion'],
      defectDistribution: 'edge_weighted',
      defectDensity: 0.22,
      difficulty: 'Expert',
    }),
  },
  {
    label: 'Dense 14×16 Utility Grid',
    apply: (p) => ({
      ...p,
      rows: 14,
      cols: 16,
      sectionsCount: 6,
      layout: 'grid',
      orientation: 'landscape',
      conditions: ['mixed_defects', 'partial_shadows'],
      defectDistribution: 'clustered',
      defectDensity: 0.16,
      difficulty: 'Expert',
    }),
  },
];

export const ImageFactoryView: React.FC<ImageFactoryViewProps> = ({
  datasets,
  activeDatasetId,
  onImageSaved,
  onNavigate,
}) => {
  const [config, setConfig] = useState<SceneConfig>(() => getDefaultSceneConfig());
  const [targetDatasetId, setTargetDatasetId] = useState<string>(activeDatasetId || 'ds_default');
  const [batchCount, setBatchCount] = useState<number>(1);
  const [autoGenTasks, setAutoGenTasks] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showMetaTab, setShowMetaTab] = useState<'preview' | '3dholo' | 'metadata' | 'groundtruth'>('preview');

  useEffect(() => {
    if (activeDatasetId) setTargetDatasetId(activeDatasetId);
  }, [activeDatasetId]);

  const preview = useMemo(() => {
    const { metadata, groundTruth } = generateSceneMetadata(config);
    const dataUrl = renderSceneToDataURL(metadata);
    return { metadata, groundTruth, dataUrl };
  }, [config]);

  const toggleCondition = (cond: VisualCondition) => {
    setConfig((prev) => {
      if (cond === 'clean') {
        return { ...prev, conditions: ['clean'], defectDensity: 0 };
      }
      const withoutClean = prev.conditions.filter((c) => c !== 'clean');
      const exists = withoutClean.includes(cond);
      const next = exists ? withoutClean.filter((c) => c !== cond) : [...withoutClean, cond];
      return {
        ...prev,
        conditions: next.length > 0 ? next : ['clean'],
        defectDensity: next.length > 0 ? Math.max(0.1, prev.defectDensity || 0.14) : 0,
      };
    });
  };

  const handleRandomizeSeed = () => {
    setConfig((prev) => ({
      ...prev,
      seed: Math.floor(100000 + Math.random() * 899999),
    }));
  };

  const handleDownloadPreview = () => {
    const a = document.createElement('a');
    a.href = preview.dataUrl;
    a.download = `${preview.metadata.imageId}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleGenerateAndSave = async () => {
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      let savedImages = 0;
      let savedTasks = 0;

      for (let i = 0; i < batchCount; i++) {
        const batchConfig: SceneConfig = {
          ...config,
          seed: config.seed + i,
        };
        const { metadata, groundTruth } = generateSceneMetadata(batchConfig);
        const imageBase64 = renderSceneToDataURL(metadata);
        const record: SyntheticImageRecord = {
          imageId: metadata.imageId,
          datasetId: targetDatasetId,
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

        const res = await fetch('/api/images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        });
        if (!res.ok) {
          throw new Error('Failed to save generated image to database.');
        }
        savedImages++;

        if (autoGenTasks) {
          const tasks = generateTasksForImage(metadata, targetDatasetId);
          if (tasks.length > 0) {
            const tres = await fetch('/api/tasks/batch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tasks }),
            });
            if (!tres.ok) throw new Error('Failed to persist generated visual tasks.');
            savedTasks += tasks.length;
          }
        }
      }

      await onImageSaved();
      setStatusMsg(
        `Saved ${savedImages} synthetic image${savedImages > 1 ? 's' : ''}${
          autoGenTasks ? ` and ${savedTasks} verified visual tasks` : ''
        } to dataset.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setSaving(false);
    }
  };

  const [reproStatus, setReproStatus] = useState<string>('');

  const handleVerifyDeterminism = () => {
    const run1 = generateSceneMetadata(config);
    const run2 = generateSceneMetadata(config);
    const diffSeed = generateSceneMetadata({ ...config, seed: config.seed + 1 });
    const exactMatch = run1.metadata.metadataHash === run2.metadata.metadataHash;
    const distinctNext = run1.metadata.metadataHash !== diffSeed.metadata.metadataHash;
    setReproStatus(
      `Seed ${config.seed} hash ${run1.metadata.metadataHash}: reproducible=${String(exactMatch)} · Seed ${
        config.seed + 1
      } hash ${diffSeed.metadata.metadataHash}: distinct=${String(distinctNext)}`
    );
  };

  const cleanPanels = preview.metadata.totalPanels - preview.groundTruth.totalDefective;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#18110E]/8 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18110E]">Synthetic Image Factory</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Configure deterministic procedural solar inspection scenes with exact panel coordinates and separated ground truth.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleVerifyDeterminism}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#FFF0F4] hover:bg-[#FFE2EA] border border-[#FDA4AF] text-[#9F1239] whitespace-nowrap shrink-0"
          >
            Verify Seed Reproducibility
          </button>
          <button
            type="button"
            onClick={handleDownloadPreview}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FACC15] text-[#422006] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={() => void handleGenerateAndSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#EA580C] hover:bg-[#D9480F] active:scale-[0.98] disabled:opacity-50 text-white whitespace-nowrap shrink-0 transition-all"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Persisting Scene…' : batchCount > 1 ? `Generate & Save Batch (${batchCount})` : 'Generate & Save Image'}
          </button>
        </div>
      </div>

      {/* One-Click Scenario Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[#5C4D44] mr-1">Instant Presets:</span>
        {SCENE_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setConfig((prev) => preset.apply(prev))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#18110E]/10 bg-white hover:bg-[#FFF4E8] hover:border-[#FDBA74] text-[#3B2E26] transition-colors whitespace-nowrap"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {reproStatus && (
        <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4E8] px-4 py-2.5 text-xs font-mono text-[#9A3412]">
          {reproStatus}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-3 text-xs text-[#166534] flex items-center justify-between gap-4">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => onNavigate('verification')}
            className="underline font-semibold hover:text-[#14532D] whitespace-nowrap shrink-0"
          >
            Open Verification Lab
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[#FDA4AF] bg-[#FFF0F3] px-4 py-3 text-xs text-[#9F1239]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Configuration Panel */}
        <div className="xl:col-span-4 porcelain-card rounded-2xl p-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">Target Dataset</label>
            <select
              value={targetDatasetId}
              onChange={(e) => setTargetDatasetId(e.target.value)}
              className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612] focus:outline-none focus:border-[#D9480F]"
            >
              {datasets.map((d) => (
                <option key={d.datasetId} value={d.datasetId}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">A. Image Family</label>
            <select
              value={config.family}
              onChange={(e) => setConfig((p) => ({ ...p, family: e.target.value as ImageFamilyId }))}
              className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612] focus:outline-none focus:border-[#D9480F]"
            >
              {FAMILY_REGISTRY.filter((f) => f.implemented).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#8A776B]">
              Future domains (Agriculture, Roads, Industrial, Buildings, Traffic) are registered as planned extensions.
            </p>
          </div>

          <div className="space-y-3 border-t border-[#F2E5D7] pt-4">
            <div className="text-xs font-bold text-[#1E1612]">B. Scene Geometry</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Rows ({config.rows})</label>
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={config.rows}
                  onChange={(e) => setConfig((p) => ({ ...p, rows: Number(e.target.value) }))}
                  className="w-full accent-[#D9480F]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Columns ({config.cols})</label>
                <input
                  type="range"
                  min={2}
                  max={16}
                  value={config.cols}
                  onChange={(e) => setConfig((p) => ({ ...p, cols: Number(e.target.value) }))}
                  className="w-full accent-[#D9480F]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Sections ({config.sectionsCount})</label>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={config.sectionsCount}
                  onChange={(e) => setConfig((p) => ({ ...p, sectionsCount: Number(e.target.value) }))}
                  className="w-full accent-[#D9480F]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Spacing ({config.panelSpacing}px)</label>
                <input
                  type="range"
                  min={4}
                  max={24}
                  value={config.panelSpacing}
                  onChange={(e) => setConfig((p) => ({ ...p, panelSpacing: Number(e.target.value) }))}
                  className="w-full accent-[#D9480F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Orientation</label>
                <select
                  value={config.orientation}
                  onChange={(e) => setConfig((p) => ({ ...p, orientation: e.target.value as PanelOrientation }))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2 py-1.5 text-xs text-[#1E1612]"
                >
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                  <option value="tilted">Tilted</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Layout</label>
                <select
                  value={config.layout}
                  onChange={(e) => setConfig((p) => ({ ...p, layout: e.target.value as SceneLayout }))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2 py-1.5 text-xs text-[#1E1612]"
                >
                  <option value="grid">Grid</option>
                  <option value="staggered">Staggered</option>
                  <option value="corridor">Corridor</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Aspect</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.7}
                  max={2.2}
                  value={config.panelAspectRatio}
                  onChange={(e) => setConfig((p) => ({ ...p, panelAspectRatio: Number(e.target.value) || 1.4 }))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2 py-1.5 text-xs text-[#1E1612] font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#F2E5D7] pt-4">
            <div className="text-xs font-bold text-[#1E1612]">C. Visual Conditions & Defects</div>
            <div className="grid grid-cols-2 gap-1.5">
              {CONDITION_OPTIONS.map((c) => {
                const active = config.conditions.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCondition(c.id)}
                    className={`px-2.5 py-1.5 text-left text-xs rounded-lg border font-medium transition-colors truncate ${
                      active
                        ? 'bg-[#FFE4E8] border-[#FB7185] text-[#9F1239]'
                        : 'bg-[#FFFBF7] border-[#EAD9C8] text-[#5C4D44] hover:text-[#1E1612]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 border-t border-[#F2E5D7] pt-4">
            <div className="text-xs font-bold text-[#1E1612]">D. Generation Settings</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Resolution</label>
                <select
                  value={`${config.resolutionWidth}x${config.resolutionHeight}`}
                  onChange={(e) => {
                    const [w, h] = e.target.value.split('x').map(Number);
                    setConfig((p) => ({ ...p, resolutionWidth: w, resolutionHeight: h }));
                  }}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612] font-mono"
                >
                  {RESOLUTIONS.map((r) => (
                    <option key={r.label} value={`${r.w}x${r.h}`}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Difficulty</label>
                <select
                  value={config.difficulty}
                  onChange={(e) => setConfig((p) => ({ ...p, difficulty: e.target.value as DifficultyLevel }))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612]"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                  <option value="Expert">Expert</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Defect Distribution</label>
                <select
                  value={config.defectDistribution}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, defectDistribution: e.target.value as DefectDistribution }))
                  }
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612]"
                >
                  <option value="uniform">Uniform</option>
                  <option value="clustered">Clustered</option>
                  <option value="edge_weighted">Edge-weighted</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Visual Complexity</label>
                <select
                  value={config.visualComplexity}
                  onChange={(e) => setConfig((p) => ({ ...p, visualComplexity: e.target.value as VisualComplexity }))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Random Seed</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={config.seed}
                    onChange={(e) => setConfig((p) => ({ ...p, seed: Number(e.target.value) || 1 }))}
                    className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612] font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleRandomizeSeed}
                    title="Randomize Seed"
                    className="px-2.5 py-1.5 rounded-md border border-[#E6D4C2] bg-[#FFF4E8] hover:bg-[#FFE4CC] text-[#9A3412]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5C52] mb-1">Batch Count ({batchCount})</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={batchCount}
                  onChange={(e) => setBatchCount(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
                  className="w-full rounded-md border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612] font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#6E5C52] mb-1">
                Defect Density ({Math.round(config.defectDensity * 100)}%)
              </label>
              <input
                type="range"
                min={0}
                max={40}
                value={Math.round(config.defectDensity * 100)}
                onChange={(e) => setConfig((p) => ({ ...p, defectDensity: Number(e.target.value) / 100 }))}
                className="w-full accent-[#D9480F]"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-[#3B2E26] cursor-pointer">
              <input
                type="checkbox"
                checked={autoGenTasks}
                onChange={(e) => setAutoGenTasks(e.target.checked)}
                className="rounded border-[#D9C5B4] accent-[#D9480F]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[#D9480F]" />
              Auto-generate & verify visual tasks upon save
            </label>
          </div>
        </div>

        {/* Right Preview & Metadata Stage */}
        <div className="xl:col-span-8 porcelain-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#18110E]/8 pb-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FFFAF5] border border-[#18110E]/10">
              <button
                type="button"
                onClick={() => setShowMetaTab('preview')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showMetaTab === 'preview' ? 'bg-[#EA580C] text-white' : 'text-[#6E5C52] hover:text-[#18110E]'
                }`}
              >
                Rendered Scene
              </button>
              <button
                type="button"
                onClick={() => setShowMetaTab('3dholo')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showMetaTab === '3dholo' ? 'bg-[#EA580C] text-white' : 'text-[#6E5C52] hover:text-[#18110E]'
                }`}
              >
                3D Holo-Twin
              </button>
              <button
                type="button"
                onClick={() => setShowMetaTab('metadata')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showMetaTab === 'metadata' ? 'bg-[#EA580C] text-white' : 'text-[#6E5C52] hover:text-[#18110E]'
                }`}
              >
                Scene Metadata
              </button>
              <button
                type="button"
                onClick={() => setShowMetaTab('groundtruth')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showMetaTab === 'groundtruth' ? 'bg-[#EA580C] text-white' : 'text-[#6E5C52] hover:text-[#18110E]'
                }`}
              >
                Isolated Ground Truth
              </button>
            </div>

            <div className="text-xs font-mono text-[#5C4D44] tabular-nums">
              {preview.metadata.rows}×{preview.metadata.cols} ({preview.metadata.totalPanels} panels) ·{' '}
              {preview.groundTruth.totalDefective} defective · Seed {preview.metadata.seed}
            </div>
          </div>

          {/* Live Proportional Scene Telemetry Bar */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#5C4D44]">
              <span>
                Clean {cleanPanels} · Dust {preview.groundTruth.defectCounts.dust} · Cracked{' '}
                {preview.groundTruth.defectCounts.cracked} · Broken {preview.groundTruth.defectCounts.broken} · Discolored{' '}
                {preview.groundTruth.defectCounts.discoloration}
              </span>
              <span>
                Shaded {preview.metadata.panels.filter((p) => p.shadedRatio > 0.25).length} · Occluded{' '}
                {preview.metadata.panels.filter((p) => p.occlusionRatio > 0).length}
              </span>
            </div>
            <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#F3E8DC]">
              <div
                style={{ width: `${(cleanPanels / Math.max(1, preview.metadata.totalPanels)) * 100}%` }}
                className="bg-[#16A34A]/70 transition-all duration-200"
                title={`Clean: ${cleanPanels}`}
              />
              <div
                style={{
                  width: `${(preview.groundTruth.defectCounts.dust / Math.max(1, preview.metadata.totalPanels)) * 100}%`,
                }}
                className="bg-[#FACC15] transition-all duration-200"
                title={`Dust: ${preview.groundTruth.defectCounts.dust}`}
              />
              <div
                style={{
                  width: `${(preview.groundTruth.defectCounts.cracked / Math.max(1, preview.metadata.totalPanels)) * 100}%`,
                }}
                className="bg-[#0284C7] transition-all duration-200"
                title={`Cracked: ${preview.groundTruth.defectCounts.cracked}`}
              />
              <div
                style={{
                  width: `${(preview.groundTruth.defectCounts.broken / Math.max(1, preview.metadata.totalPanels)) * 100}%`,
                }}
                className="bg-[#F43F5E] transition-all duration-200"
                title={`Broken: ${preview.groundTruth.defectCounts.broken}`}
              />
              <div
                style={{
                  width: `${
                    (preview.groundTruth.defectCounts.discoloration / Math.max(1, preview.metadata.totalPanels)) * 100
                  }%`,
                }}
                className="bg-[#EA580C] transition-all duration-200"
                title={`Discoloration: ${preview.groundTruth.defectCounts.discoloration}`}
              />
            </div>
          </div>

          {showMetaTab === 'preview' && (
            <SceneEvidenceCanvas
              imageBase64={preview.dataUrl}
              metadata={preview.metadata}
              initialSplitLens={false}
              showGrid={false}
              showDefects={false}
            />
          )}

          {showMetaTab === '3dholo' && <SuryaHoloStage3D metadata={preview.metadata} heightClass="h-[460px]" />}

          {showMetaTab === 'metadata' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Image ID</div>
                  <div className="mt-1 font-mono text-[#1E1612] truncate">{preview.metadata.imageId}</div>
                </div>
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Hash Checksum</div>
                  <div className="mt-1 font-mono text-[#1E1612]">{preview.metadata.metadataHash}</div>
                </div>
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Shadows / Occlusions</div>
                  <div className="mt-1 font-mono text-[#1E1612]">
                    {preview.metadata.shadows.length} / {preview.metadata.occlusions.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Sun Azimuth</div>
                  <div className="mt-1 font-mono text-[#1E1612]">
                    {preview.metadata.lightingConditions.sunAzimuthDeg}°
                  </div>
                </div>
              </div>
              <pre className="max-h-[480px] overflow-auto rounded-xl border border-[#EAD9C8] bg-[#FFFBF7] p-4 text-[11px] font-mono text-[#2B201A]">
                {JSON.stringify(
                  {
                    ...preview.metadata,
                    panels: preview.metadata.panels.slice(0, 12),
                    _note: `Showing first 12 of ${preview.metadata.panels.length} panel coordinate records`,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}

          {showMetaTab === 'groundtruth' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#FDE047] bg-[#FEF9C3] px-3.5 py-2.5 text-xs text-[#422006]">
                Strictly isolated record: this ground-truth structure is stored independently and never forwarded to
                evaluated vision-language models.
              </div>
              <pre className="max-h-[480px] overflow-auto rounded-xl border border-[#EAD9C8] bg-[#FFFBF7] p-4 text-[11px] font-mono text-[#2B201A]">
                {JSON.stringify(preview.groundTruth, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
