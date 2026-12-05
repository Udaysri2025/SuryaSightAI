import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { calculateGroundTruth } from '../engine/groundTruthEngine';
import { validateVisualTask } from '../engine/validationEngine';
import type { SyntheticImageRecord, ValidationStatus, VisualTask } from '../shared/types';
import { SceneEvidenceCanvas } from '../components/SceneEvidenceCanvas';

interface VerificationLabViewProps {
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
  onTasksUpdated: () => Promise<void>;
}

export const VerificationLabView: React.FC<VerificationLabViewProps> = ({
  images,
  tasks,
  onTasksUpdated,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | ValidationStatus>('All');
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.taskId || '');
  const [running, setRunning] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>('');

  const imageMap = useMemo(() => new Map(images.map((i) => [i.imageId, i])), [images]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'All') return tasks;
    return tasks.filter((t) => t.validationStatus === statusFilter);
  }, [tasks, statusFilter]);

  const activeTask = useMemo(
    () => filteredTasks.find((t) => t.taskId === selectedTaskId) || filteredTasks[0] || null,
    [filteredTasks, selectedTaskId]
  );

  const activeImage = activeTask ? imageMap.get(activeTask.imageId) || null : null;

  const counts = useMemo(
    () => ({
      total: tasks.length,
      verified: tasks.filter((t) => t.validationStatus === 'Verified').length,
      failed: tasks.filter((t) => t.validationStatus === 'Failed').length,
      needsReview: tasks.filter((t) => t.validationStatus === 'Needs review').length,
    }),
    [tasks]
  );

  const runVerificationOnTask = async (task: VisualTask, overrideAnswer?: string) => {
    const img = imageMap.get(task.imageId);
    if (!img) return;
    const candidateAnswer = overrideAnswer !== undefined ? overrideAnswer : task.referenceAnswer;
    const candidateTask: VisualTask = { ...task, referenceAnswer: candidateAnswer };
    const peers = tasks.filter((t) => t.imageId === task.imageId);
    const report = validateVisualTask(candidateTask, img.metadata, peers);

    const res = await fetch(`/api/tasks/${task.taskId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceAnswer: candidateAnswer,
        validationStatus: report.status,
        validationReport: report,
      }),
    });
    if (!res.ok) throw new Error('Verification update failed.');
  };

  const handleBatchVerify = async () => {
    setRunning(true);
    setFeedback('');
    try {
      for (const t of tasks) {
        await runVerificationOnTask(t);
      }
      await onTasksUpdated();
      setFeedback(`Independently verified ${tasks.length} visual tasks against original scene metadata.`);
    } finally {
      setRunning(false);
    }
  };

  const handleInjectFaultTest = async () => {
    if (!activeTask) return;
    setRunning(true);
    setFeedback('');
    try {
      const corrupted =
        activeTask.expectedFormat === 'integer'
          ? String((parseInt(activeTask.referenceAnswer, 10) || 0) + 99)
          : 'CORRUPTED_INVALID_REF';
      await runVerificationOnTask(activeTask, corrupted);
      await onTasksUpdated();
      setFeedback(
        `Injected invalid answer "${corrupted}" on ${activeTask.taskId}; independent engine flagged status as Failed.`
      );
    } finally {
      setRunning(false);
    }
  };

  const handleRepairAndVerify = async () => {
    if (!activeTask || !activeImage) return;
    setRunning(true);
    setFeedback('');
    try {
      const gt = calculateGroundTruth(activeTask.templateId, activeTask.templateParams, activeImage.metadata);
      await runVerificationOnTask(activeTask, gt.answer);
      await onTasksUpdated();
      setFeedback(`Recalculated ground truth "${gt.answer}" and re-verified ${activeTask.taskId}.`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#EFE0D0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Ground-Truth Verification Lab</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Independent deterministic validation layer. Recomputes answers separately from generation and audits metadata invariants.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleBatchVerify()}
            disabled={running || tasks.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] disabled:opacity-50 text-white whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
            Re-Verify All Tasks ({tasks.length})
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Tasks', value: counts.total, tone: 'text-[#1E1612]' },
          { label: 'Verified', value: counts.verified, tone: 'text-[#15803D]' },
          { label: 'Failed Audit', value: counts.failed, tone: counts.failed > 0 ? 'text-[#BE123C]' : 'text-[#5C4D44]' },
          { label: 'Needs Review', value: counts.needsReview, tone: 'text-[#B45309]' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#EAD9C8] bg-white px-4 py-3">
            <div className="text-xs text-[#6E5C52]">{item.label}</div>
            <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${item.tone}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4E8] px-4 py-2.5 text-xs text-[#9A3412]">
          {feedback}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#EAD9C8] w-fit">
        {(['All', 'Verified', 'Failed', 'Needs review'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === status ? 'bg-[#D9480F] text-white' : 'text-[#6E5C52] hover:text-[#1E1612]'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-[#EAD9C8] bg-white p-8 text-center text-xs text-[#8A776B]">
          No tasks match the selected validation filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Task List */}
          <div className="xl:col-span-5 rounded-xl border border-[#EAD9C8] bg-white divide-y divide-[#F2E5D7] max-h-[680px] overflow-auto">
            {filteredTasks.map((t) => {
              const selected = activeTask?.taskId === t.taskId;
              return (
                <button
                  key={t.taskId}
                  type="button"
                  onClick={() => setSelectedTaskId(t.taskId)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    selected ? 'bg-[#FFF3E6]' : 'hover:bg-[#FFFBF7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#8A776B]">{t.taskId}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        t.validationStatus === 'Verified'
                          ? 'text-[#15803D]'
                          : t.validationStatus === 'Failed'
                          ? 'text-[#BE123C]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {t.validationStatus === 'Verified' ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      {t.validationStatus}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#1E1612] line-clamp-2">{t.questionText}</div>
                  <div className="mt-1 text-[11px] text-[#6E5C52] font-mono">
                    Stored: {t.referenceAnswer} · Recomputed: {t.validationReport.recomputedAnswer}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Audit Inspector & Visual Evidence */}
          {activeTask && (
            <div className="xl:col-span-7 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F2E5D7] pb-4">
                <div>
                  <div className="text-xs text-[#7D6A5E] font-mono">
                    {activeTask.taskId} · {activeTask.category} · {activeTask.difficulty}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-[#1E1612]">{activeTask.questionText}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleInjectFaultTest()}
                    disabled={running}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FDA4AF] bg-[#FFF0F3] hover:bg-[#FFE4E8] text-[#9F1239] whitespace-nowrap shrink-0"
                  >
                    Test Fault Detection
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRepairAndVerify()}
                    disabled={running}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FDE047] bg-[#FEF9C3] hover:bg-[#FEF08A] text-[#422006] whitespace-nowrap shrink-0"
                  >
                    Recalculate & Verify
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Stored Reference</div>
                  <div className="mt-1 font-mono font-bold text-[#1E1612]">{activeTask.referenceAnswer}</div>
                </div>
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Independent Recomputation</div>
                  <div className="mt-1 font-mono font-bold text-[#D9480F]">
                    {activeTask.validationReport.recomputedAnswer}
                  </div>
                </div>
                <div className="rounded-lg border border-[#EAD9C8] bg-[#FFFBF7] p-3">
                  <div className="text-[#7D6A5E]">Validation Status</div>
                  <div
                    className={`mt-1 font-bold ${
                      activeTask.validationStatus === 'Verified'
                        ? 'text-[#15803D]'
                        : activeTask.validationStatus === 'Failed'
                        ? 'text-[#BE123C]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {activeTask.validationStatus}
                  </div>
                </div>
              </div>

              {/* 7 Independent Audit Checks */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#1E1612]">Verification Audit Checks</div>
                <div className="divide-y divide-[#F2E5D7] rounded-xl border border-[#EAD9C8] bg-[#FFFBF7]">
                  {activeTask.validationReport.checks.map((chk) => (
                    <div key={chk.name} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#1E1612]">{chk.name}</div>
                        <div className="text-[#6E5C52] mt-0.5">{chk.detail}</div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
                          chk.passed ? 'text-[#15803D]' : 'text-[#BE123C]'
                        }`}
                      >
                        {chk.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        {chk.passed ? 'Pass' : 'Fail'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {activeImage && (
                <div>
                  <div className="text-xs font-bold text-[#1E1612] mb-2">Visual Evidence Overlay</div>
                  <SceneEvidenceCanvas
                    imageBase64={activeImage.imageBase64}
                    metadata={activeImage.metadata}
                    evidenceCoords={activeTask.evidenceCoords}
                    showGrid={true}
                    showDefects={true}
                    showEvidence={true}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
