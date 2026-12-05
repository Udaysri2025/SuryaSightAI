import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, Play, PlaySquare, Swords, XCircle } from 'lucide-react';
import type { EvaluationRecord, SyntheticImageRecord, VisualTask } from '../shared/types';

interface ModelOption {
  id: string;
  label: string;
  provider: string;
  tier: string;
  isDemo: boolean;
  description: string;
}

interface ModelEvaluationViewProps {
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
  evaluations: EvaluationRecord[];
  models: ModelOption[];
  geminiKeyConfigured: boolean;
  onEvaluationSaved: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

interface ArenaRow {
  task: VisualTask;
  evalA: EvaluationRecord;
  evalB: EvaluationRecord;
}

export const ModelEvaluationView: React.FC<ModelEvaluationViewProps> = ({
  images,
  tasks,
  evaluations,
  models,
  geminiKeyConfigured,
  onEvaluationSaved,
  onNavigate,
}) => {
  const [labMode, setLabMode] = useState<'single' | 'arena'>('single');
  const [selectedModelId, setSelectedModelId] = useState<string>(models[0]?.id || 'gemini-4-hydrogen');
  const [arenaModelA, setArenaModelA] = useState<string>('gemini-4-hydrogen');
  const [arenaModelB, setArenaModelB] = useState<string>('gemini-3.1-flash-lite');
  const [selectedImageId, setSelectedImageId] = useState<string>(images[0]?.imageId || '');
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.taskId || '');
  const [runningSingle, setRunningSingle] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [arenaRunning, setArenaRunning] = useState<boolean>(false);
  const [arenaRows, setArenaRows] = useState<ArenaRow[]>([]);
  const [latestResult, setLatestResult] = useState<EvaluationRecord | null>(evaluations[0] || null);
  const [showPromptPreview, setShowPromptPreview] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const activeImage = useMemo(
    () => images.find((img) => img.imageId === selectedImageId) || images[0] || null,
    [images, selectedImageId]
  );

  const imageTasks = useMemo(
    () => (activeImage ? tasks.filter((t) => t.imageId === activeImage.imageId) : []),
    [tasks, activeImage]
  );

  const activeTask = useMemo(
    () => imageTasks.find((t) => t.taskId === selectedTaskId) || imageTasks[0] || null,
    [imageTasks, selectedTaskId]
  );

  const activeModelMeta = models.find((m) => m.id === selectedModelId);

  const evaluateSingleTask = async (taskId: string, modelId: string): Promise<EvaluationRecord> => {
    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, modelId }),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Evaluation request failed.');
    }
    return (await res.json()) as EvaluationRecord;
  };

  const handleRunSingle = async () => {
    if (!activeTask) return;
    setRunningSingle(true);
    setErrorMsg('');
    try {
      const record = await evaluateSingleTask(activeTask.taskId, selectedModelId);
      setLatestResult(record);
      await onEvaluationSaved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setRunningSingle(false);
    }
  };

  const handleRunBatch = async () => {
    if (imageTasks.length === 0) return;
    setErrorMsg('');
    setBatchProgress({ current: 0, total: imageTasks.length });
    try {
      for (let i = 0; i < imageTasks.length; i++) {
        const record = await evaluateSingleTask(imageTasks[i].taskId, selectedModelId);
        setLatestResult(record);
        setBatchProgress({ current: i + 1, total: imageTasks.length });
      }
      await onEvaluationSaved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch evaluation encountered an error.');
    } finally {
      setBatchProgress(null);
    }
  };

  const handleRunArena = async (maxTasks = 5) => {
    if (imageTasks.length === 0) return;
    setArenaRunning(true);
    setErrorMsg('');
    setArenaRows([]);
    try {
      const subset = imageTasks.slice(0, maxTasks);
      const collected: ArenaRow[] = [];
      for (const t of subset) {
        const [evalA, evalB] = await Promise.all([
          evaluateSingleTask(t.taskId, arenaModelA),
          evaluateSingleTask(t.taskId, arenaModelB),
        ]);
        collected.push({ task: t, evalA, evalB });
        setArenaRows([...collected]);
      }
      await onEvaluationSaved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Arena run encountered an error.');
    } finally {
      setArenaRunning(false);
    }
  };

  const arenaSummary = useMemo(() => {
    if (arenaRows.length === 0) return null;
    let aWins = 0;
    let bWins = 0;
    let bothPass = 0;
    let bothFail = 0;
    let latA = 0;
    let latB = 0;
    for (const r of arenaRows) {
      latA += r.evalA.latencyMs;
      latB += r.evalB.latencyMs;
      if (r.evalA.isCorrect && !r.evalB.isCorrect) aWins++;
      else if (!r.evalA.isCorrect && r.evalB.isCorrect) bWins++;
      else if (r.evalA.isCorrect && r.evalB.isCorrect) bothPass++;
      else bothFail++;
    }
    return {
      aWins,
      bWins,
      bothPass,
      bothFail,
      accA: Math.round(((aWins + bothPass) / arenaRows.length) * 100),
      accB: Math.round(((bWins + bothPass) / arenaRows.length) * 100),
      avgLatA: Math.round(latA / arenaRows.length),
      avgLatB: Math.round(latB / arenaRows.length),
    };
  }, [arenaRows]);

  if (images.length === 0 || tasks.length === 0) {
    return (
      <div className="rounded-xl border border-[#EAD9C8] bg-white p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-[#1E1612]">No Image-Task Pairs Ready for Evaluation</h2>
        <p className="text-sm text-[#6E5C52] max-w-md mx-auto">
          Generate a synthetic image and visual tasks first (or load the 10×12 Demo Benchmark from Overview) to evaluate
          multimodal AI models.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white"
        >
          Return to Overview
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#EFE0D0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Multimodal Model Evaluation Lab</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Submit synthetic image-question pairs to Gemini vision models or benchmark two models head-to-head.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#EAD9C8] w-fit shrink-0">
          <button
            type="button"
            onClick={() => setLabMode('single')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              labMode === 'single' ? 'bg-[#D9480F] text-white' : 'text-[#6E5C52] hover:text-[#1E1612]'
            }`}
          >
            Single & Batch Lab
          </button>
          <button
            type="button"
            onClick={() => setLabMode('arena')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              labMode === 'arena' ? 'bg-[#FFE4E8] text-[#9F1239]' : 'text-[#6E5C52] hover:text-[#1E1612]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Head-to-Head Arena
          </button>
        </div>
      </div>

      {!geminiKeyConfigured && !activeModelMeta?.isDemo && (
        <div className="rounded-xl border border-[#FDE047] bg-[#FEF9C3] px-4 py-3 text-xs text-[#422006]">
          Server-side <span className="font-mono">GEMINI_API_KEY</span> is not currently configured in Settings &gt;
          Secrets. Live Gemini requests will report an API key error; you can configure your key in Secrets or select{' '}
          <span className="font-semibold">Demo Mode (Sample Baseline)</span> to test the scoring pipeline.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#FDA4AF] bg-[#FFF0F3] px-4 py-3 text-xs text-[#9F1239]">
          {errorMsg}
        </div>
      )}

      {labMode === 'arena' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#EAD9C8] bg-white p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-[#3B2E26] mb-1">Benchmark Image</label>
              <select
                value={activeImage?.imageId || ''}
                onChange={(e) => setSelectedImageId(e.target.value)}
                className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612] font-mono"
              >
                {images.map((img) => (
                  <option key={img.imageId} value={img.imageId}>
                    {img.imageId} ({img.rows}×{img.cols})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#D9480F] mb-1">Model A (Contender)</label>
              <select
                value={arenaModelA}
                onChange={(e) => setArenaModelA(e.target.value)}
                className="w-full rounded-lg border border-[#FDBA74] bg-[#FFF4E8] px-3 py-2 text-xs text-[#1E1612]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#BE123C] mb-1">Model B (Baseline)</label>
              <select
                value={arenaModelB}
                onChange={(e) => setArenaModelB(e.target.value)}
                className="w-full rounded-lg border border-[#FDA4AF] bg-[#FFF0F3] px-3 py-2 text-xs text-[#1E1612]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => void handleRunArena(Math.min(6, imageTasks.length))}
                disabled={arenaRunning || imageTasks.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] disabled:opacity-50 text-white whitespace-nowrap"
              >
                <Swords className="w-3.5 h-3.5" />
                {arenaRunning ? 'Running…' : `Run Arena (${Math.min(6, imageTasks.length)})`}
              </button>
            </div>
          </div>

          {arenaSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4E8] px-4 py-3">
                <div className="text-xs text-[#9A3412] truncate">{arenaModelA}</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E1612]">
                  {arenaSummary.accA}% · {arenaSummary.avgLatA} ms
                </div>
              </div>
              <div className="rounded-xl border border-[#FDA4AF] bg-[#FFF0F3] px-4 py-3">
                <div className="text-xs text-[#9F1239] truncate">{arenaModelB}</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E1612]">
                  {arenaSummary.accB}% · {arenaSummary.avgLatB} ms
                </div>
              </div>
              <div className="rounded-xl border border-[#EAD9C8] bg-white px-4 py-3">
                <div className="text-xs text-[#6E5C52]">Model A / B Solo Wins</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E1612]">
                  {arenaSummary.aWins} / {arenaSummary.bWins}
                </div>
              </div>
              <div className="rounded-xl border border-[#EAD9C8] bg-white px-4 py-3">
                <div className="text-xs text-[#6E5C52]">Both Pass / Both Fail</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E1612]">
                  {arenaSummary.bothPass} / {arenaSummary.bothFail}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
            <h2 className="text-sm font-bold text-[#1E1612] mb-3">Side-by-Side Task Comparison</h2>
            {arenaRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EAD9C8] text-[#7D6A5E]">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Task & Difficulty</th>
                      <th className="py-2 pr-3 font-semibold">Reference</th>
                      <th className="py-2 pr-3 font-semibold">{arenaModelA}</th>
                      <th className="py-2 font-semibold">{arenaModelB}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5E8DA]">
                    {arenaRows.map((row) => (
                      <tr key={row.task.taskId}>
                        <td className="py-3 pr-3 max-w-sm">
                          <div className="font-semibold text-[#1E1612]">{row.task.questionText}</div>
                          <div className="text-[11px] text-[#7D6A5E] mt-0.5">
                            {row.task.category} · {row.task.difficulty}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono font-bold text-[#15803D]">{row.task.referenceAnswer}</td>
                        <td className="py-3 pr-3 font-mono">
                          <span className={row.evalA.isCorrect ? 'text-[#15803D] font-semibold' : 'text-[#BE123C]'}>
                            {row.evalA.parsedAnswer || 'Error'}
                          </span>
                          <div className="text-[11px] text-[#8A776B]">{row.evalA.latencyMs} ms</div>
                        </td>
                        <td className="py-3 font-mono">
                          <span className={row.evalB.isCorrect ? 'text-[#15803D] font-semibold' : 'text-[#BE123C]'}>
                            {row.evalB.parsedAnswer || 'Error'}
                          </span>
                          <div className="text-[11px] text-[#8A776B]">{row.evalB.latencyMs} ms</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[#8A776B]">
                Select two models above and click &quot;Run Arena&quot; to compare visual reasoning side-by-side on the exact same scene.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRunSingle()}
              disabled={runningSingle || batchProgress !== null || !activeTask}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] disabled:opacity-50 text-white whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {runningSingle ? 'Evaluating…' : 'Submit Single Evaluation'}
            </button>
            <button
              type="button"
              onClick={() => void handleRunBatch()}
              disabled={runningSingle || batchProgress !== null || imageTasks.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE047] text-[#422006] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <PlaySquare className="w-3.5 h-3.5" />
              {batchProgress
                ? `Evaluating ${batchProgress.current}/${batchProgress.total}…`
                : `Evaluate All Tasks (${imageTasks.length})`}
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left Selection & Image Preview */}
            <div className="xl:col-span-5 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">Vision Model</label>
                <select
                  value={selectedModelId}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.provider})
                    </option>
                  ))}
                </select>
                {activeModelMeta && (
                  <p className="mt-1 text-[11px] text-[#6E5C52]">
                    {activeModelMeta.description}{' '}
                    {activeModelMeta.isDemo ? 'Results are marked explicitly as Demo Baseline.' : ''}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">Synthetic Image</label>
                <select
                  value={activeImage?.imageId || ''}
                  onChange={(e) => setSelectedImageId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612] font-mono"
                >
                  {images.map((img) => (
                    <option key={img.imageId} value={img.imageId}>
                      {img.imageId} ({img.rows}×{img.cols}, seed {img.seed})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">
                  Visual Question ({imageTasks.length} available)
                </label>
                <select
                  value={activeTask?.taskId || ''}
                  onChange={(e) => setSelectedTaskId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
                >
                  {imageTasks.map((t) => (
                    <option key={t.taskId} value={t.taskId}>
                      [{t.difficulty}] {t.questionText}
                    </option>
                  ))}
                </select>
              </div>

              {activeImage && (
                <div className="overflow-hidden rounded-xl border border-[#EAD9C8] bg-[#F5EBE0]">
                  <img
                    src={activeImage.imageBase64}
                    alt={`Evaluation target ${activeImage.imageId}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto block"
                  />
                </div>
              )}

              {activeTask && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPromptPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D9480F] hover:text-[#9A3412]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {showPromptPreview
                      ? 'Hide Model Payload Preview'
                      : 'Inspect Model Payload (Zero Ground-Truth Leak)'}
                  </button>
                  {showPromptPreview && (
                    <div className="mt-2 rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3 text-[11px] font-mono text-[#3B2E26] space-y-1.5">
                      <div className="text-[#8A776B]">Payload sent to {selectedModelId}:</div>
                      <div>1. Image PNG ({activeImage?.width}×{activeImage?.height})</div>
                      <div>2. Question: &quot;{activeTask.questionText}&quot;</div>
                      <div>3. Expected JSON schema: &#123; answer, explanation, confidence &#125;</div>
                      <div className="text-[#15803D] font-semibold">
                        Ground truth & panel metadata are strictly withheld.
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Result Comparison & History */}
            <div className="xl:col-span-7 space-y-5">
              {latestResult ? (
                <div className="rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E5D7] pb-3">
                    <div>
                      <div className="text-xs text-[#6E5C52] font-mono">
                        {latestResult.modelId} · {latestResult.latencyMs} ms ·{' '}
                        {latestResult.isDemo ? 'Demo Baseline (Simulated)' : 'Live Gemini Vision API'}
                      </div>
                      <h2 className="mt-1 text-sm font-bold text-[#1E1612]">{latestResult.questionText}</h2>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                        latestResult.status === 'api_error'
                          ? 'text-[#B45309]'
                          : latestResult.isCorrect
                          ? 'text-[#15803D]'
                          : 'text-[#BE123C]'
                      }`}
                    >
                      {latestResult.status === 'api_error' ? (
                        <AlertCircle className="w-4 h-4" />
                      ) : latestResult.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      {latestResult.status === 'api_error'
                        ? 'API Error'
                        : latestResult.isCorrect
                        ? 'Exact / Normalized Match'
                        : 'Incorrect Prediction'}
                    </span>
                  </div>

                  {latestResult.errorMessage && (
                    <div className="rounded-lg border border-[#FDA4AF] bg-[#FFF0F3] px-3 py-2 text-xs text-[#9F1239]">
                      {latestResult.errorMessage}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                      <div className="text-[#7D6A5E]">Model Answer</div>
                      <div className="mt-1 font-mono font-bold text-[#1E1612]">
                        {latestResult.parsedAnswer || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                      <div className="text-[#7D6A5E]">Verified Reference</div>
                      <div className="mt-1 font-mono font-bold text-[#15803D]">
                        {latestResult.referenceAnswer}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                      <div className="text-[#7D6A5E]">Self-Reported Confidence</div>
                      <div className="mt-1 font-mono text-[#3B2E26]">
                        {latestResult.selfReportedConfidence !== null
                          ? `${Math.round(latestResult.selfReportedConfidence * 100)}% (uncalibrated)`
                          : 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3 text-xs space-y-1">
                    <div className="text-[#7D6A5E]">Model Visual Explanation</div>
                    <div className="text-[#1E1612] leading-relaxed">
                      {latestResult.parsedExplanation || 'No explanation returned.'}
                    </div>
                    {!latestResult.isCorrect && latestResult.failureCategory !== 'none' && (
                      <div className="pt-1 text-[#BE123C] font-mono text-[11px] font-semibold">
                        Failure Classification: {latestResult.failureCategory.replace(/_/g, ' ')}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-[#EAD9C8] bg-white p-6 text-xs text-[#6E5C52]">
                  Select a model and question on the left, then submit an evaluation to inspect structured responses and
                  ground-truth scoring.
                </div>
              )}

              {/* Evaluation History */}
              <div className="rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1E1612]">Evaluation History ({evaluations.length})</h2>
                </div>
                {evaluations.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#EAD9C8] text-[#7D6A5E]">
                        <tr>
                          <th className="py-2 pr-3 font-semibold">Model</th>
                          <th className="py-2 pr-3 font-semibold">Question</th>
                          <th className="py-2 pr-3 font-semibold">Pred</th>
                          <th className="py-2 pr-3 font-semibold">Ref</th>
                          <th className="py-2 pr-3 font-semibold text-right">Latency</th>
                          <th className="py-2 font-semibold text-right">Outcome</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F5E8DA]">
                        {evaluations.slice(0, 20).map((ev) => (
                          <tr
                            key={ev.evaluationId}
                            onClick={() => setLatestResult(ev)}
                            className="hover:bg-[#FFF6EC] cursor-pointer"
                          >
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-[#4A3A30] whitespace-nowrap">
                              {ev.modelId}
                              {ev.isDemo ? ' (Demo)' : ''}
                            </td>
                            <td className="py-2.5 pr-3 text-[#1E1612] max-w-[220px] truncate">{ev.questionText}</td>
                            <td className="py-2.5 pr-3 font-mono text-[#3B2E26] max-w-[100px] truncate">
                              {ev.parsedAnswer || '—'}
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-[#15803D] max-w-[100px] truncate">
                              {ev.referenceAnswer}
                            </td>
                            <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-[#6E5C52]">
                              {ev.latencyMs} ms
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap font-semibold">
                              <span
                                className={
                                  ev.status === 'api_error'
                                    ? 'text-[#B45309]'
                                    : ev.isCorrect
                                    ? 'text-[#15803D]'
                                    : 'text-[#BE123C]'
                                }
                              >
                                {ev.status === 'api_error' ? 'Error' : ev.isCorrect ? 'Correct' : 'Incorrect'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-6 text-center text-xs text-[#8A776B]">No evaluations stored yet.</div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
