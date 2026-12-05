import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, EyeOff, Search, XCircle } from 'lucide-react';
import { buildTasksCsv } from '../engine/datasetExporter';
import type {
  ChallengeCategory,
  DifficultyLevel,
  ImageFamilyId,
  SyntheticImageRecord,
  ValidationStatus,
  VisualTask,
} from '../shared/types';
import { SceneEvidenceCanvas } from '../components/SceneEvidenceCanvas';

interface BenchmarkExplorerViewProps {
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
}

export const BenchmarkExplorerView: React.FC<BenchmarkExplorerViewProps> = ({ images, tasks }) => {
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<'All' | ImageFamilyId>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ChallengeCategory>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | DifficultyLevel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ValidationStatus>('All');
  const [selectedImageId, setSelectedImageId] = useState<string>(images[0]?.imageId || '');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');

  // Interactive Blind Visual Challenge Mode
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [userGuess, setUserGuess] = useState<string>('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [guessResult, setGuessResult] = useState<Record<string, { guess: string; matched: boolean }>>({});

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const imgById = new Map(images.map((i) => [i.imageId, i]));
    return tasks.filter((t) => {
      const img = imgById.get(t.imageId);
      if (familyFilter !== 'All' && img?.family !== familyFilter) return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (difficultyFilter !== 'All' && t.difficulty !== difficultyFilter) return false;
      if (statusFilter !== 'All' && t.validationStatus !== statusFilter) return false;
      if (q) {
        const match =
          t.taskId.toLowerCase().includes(q) ||
          t.imageId.toLowerCase().includes(q) ||
          t.questionText.toLowerCase().includes(q) ||
          String(img?.seed || '').includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [tasks, images, search, familyFilter, categoryFilter, difficultyFilter, statusFilter]);

  const filteredImages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return images.filter((img) => {
      if (familyFilter !== 'All' && img.family !== familyFilter) return false;
      if (q) {
        const match = img.imageId.toLowerCase().includes(q) || String(img.seed).includes(q);
        const hasMatchingTask = filteredTasks.some((t) => t.imageId === img.imageId);
        if (!match && !hasMatchingTask) return false;
      }
      return true;
    });
  }, [images, familyFilter, search, filteredTasks]);

  const activeImage = useMemo(
    () => filteredImages.find((i) => i.imageId === selectedImageId) || filteredImages[0] || null,
    [filteredImages, selectedImageId]
  );

  const imageTasks = useMemo(
    () => (activeImage ? filteredTasks.filter((t) => t.imageId === activeImage.imageId) : []),
    [filteredTasks, activeImage]
  );

  const activeTask = useMemo(
    () => imageTasks.find((t) => t.taskId === selectedTaskId) || imageTasks[0] || null,
    [imageTasks, selectedTaskId]
  );

  const isRevealed = activeTask ? !blindMode || Boolean(revealedIds[activeTask.taskId]) : true;

  const handleCheckGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
    const matched = norm(userGuess) === norm(activeTask.referenceAnswer);
    setGuessResult((prev) => ({ ...prev, [activeTask.taskId]: { guess: userGuess, matched } }));
    setRevealedIds((prev) => ({ ...prev, [activeTask.taskId]: true }));
  };

  const handleExportSelectedTasks = () => {
    const csv = buildTasksCsv(filteredTasks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suryasight_filtered_tasks_${filteredTasks.length}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#18110E]/8 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18110E]">Benchmark Explorer</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Trace every task to its deterministic seed, test your own visual accuracy in Blind Mode, or inspect evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#18110E]/10">
            <button
              type="button"
              onClick={() => setBlindMode(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                !blindMode ? 'bg-[#EA580C] text-white' : 'text-[#5C4D44] hover:text-[#18110E]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Evidence Inspector
            </button>
            <button
              type="button"
              onClick={() => {
                setBlindMode(true);
                setUserGuess('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                blindMode ? 'bg-[#FEF9C3] text-[#422006] border border-[#FACC15]' : 'text-[#5C4D44] hover:text-[#18110E]'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              Blind Visual Challenge
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportSelectedTasks}
            disabled={filteredTasks.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#FFF0F4] hover:bg-[#FFE2EA] border border-[#FDA4AF] text-[#9F1239] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV ({filteredTasks.length})
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="porcelain-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8A776B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search Image ID, Task ID, Seed…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] pl-8 pr-3 py-1.5 text-xs text-[#18110E] focus:outline-none focus:border-[#EA580C]"
          />
        </div>
        <select
          value={familyFilter}
          onChange={(e) => setFamilyFilter(e.target.value as typeof familyFilter)}
          className="rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#18110E]"
        >
          <option value="All">All Image Families</option>
          <option value="solar_farm">Solar Farm</option>
          <option value="pv_array">PV Panel Array</option>
          <option value="solar_section">Solar Section</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
          className="rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#18110E]"
        >
          <option value="All">All Challenge Categories</option>
          <option value="Visual Counting">Visual Counting</option>
          <option value="Defect Localization">Defect Localization</option>
          <option value="Visual Comparison">Visual Comparison</option>
          <option value="Visual Classification">Visual Classification</option>
          <option value="Multi-step Reasoning">Multi-step Reasoning</option>
          <option value="Challenging Conditions">Challenging Conditions</option>
        </select>
        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as typeof difficultyFilter)}
          className="rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#18110E]"
        >
          <option value="All">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
          <option value="Expert">Expert</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-lg border border-[#18110E]/12 bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#18110E]"
        >
          <option value="All">All Validation Statuses</option>
          <option value="Verified">Verified</option>
          <option value="Failed">Failed</option>
          <option value="Needs review">Needs review</option>
        </select>
      </div>

      {filteredImages.length === 0 ? (
        <div className="porcelain-card rounded-2xl p-8 text-center text-xs text-[#8A776B]">
          No synthetic scenes match your current search or filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Scene Gallery List */}
          <div className="xl:col-span-4 space-y-2.5 max-h-[720px] overflow-auto pr-1">
            {filteredImages.map((img) => {
              const selected = activeImage?.imageId === img.imageId;
              const tCount = filteredTasks.filter((t) => t.imageId === img.imageId).length;
              return (
                <button
                  key={img.imageId}
                  type="button"
                  onClick={() => {
                    setSelectedImageId(img.imageId);
                    setSelectedTaskId('');
                    setUserGuess('');
                  }}
                  className={`w-full text-left rounded-2xl border p-3 transition-all flex gap-3 items-center ${
                    selected
                      ? 'border-[#EA580C] bg-[#FFF4E8] shadow-xs'
                      : 'border-[#18110E]/8 bg-white hover:border-[#FDBA74]'
                  }`}
                >
                  <img
                    src={img.imageBase64}
                    alt={img.imageId}
                    referrerPolicy="no-referrer"
                    className="w-20 h-14 object-cover rounded-lg border border-[#18110E]/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-[#18110E] truncate">{img.imageId}</div>
                    <div className="mt-1 text-[11px] text-[#6E5C52] font-mono tabular-nums">
                      {img.rows}×{img.cols} ({img.totalPanels} panels) · Seed {img.seed}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8A776B]">
                      {img.family.replace('_', ' ')} · {tCount} matching tasks
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Inspector */}
          {activeImage && (
            <div className="xl:col-span-8 porcelain-card rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#18110E]/8 pb-3">
                <div>
                  <div className="font-mono text-sm font-bold text-[#18110E]">{activeImage.imageId}</div>
                  <div className="text-xs text-[#6E5C52] font-mono tabular-nums">
                    Seed {activeImage.seed} · {activeImage.width}×{activeImage.height} · Hash{' '}
                    {activeImage.metadata.metadataHash}
                  </div>
                </div>
                <a
                  href={`/api/images/${activeImage.imageId}/download`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FACC15] bg-[#FEF9C3] hover:bg-[#FEF08A] text-[#422006] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Image PNG
                </a>
              </div>

              <SceneEvidenceCanvas
                imageBase64={activeImage.imageBase64}
                metadata={activeImage.metadata}
                evidenceCoords={isRevealed ? activeTask?.evidenceCoords || [] : []}
                showDefects={isRevealed}
                showEvidence={isRevealed && Boolean(activeTask)}
              />

              {/* Blind Mode Interactive Challenge Bar */}
              {blindMode && activeTask && (
                <div className="rounded-xl border border-[#FACC15] bg-[#FEF9C3]/65 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#422006]">
                      Blind Challenge: Test Your Eyes vs. Verified Ground Truth
                    </div>
                    <div className="text-[11px] font-mono text-[#713F12]">
                      Format: {activeTask.expectedFormat}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-[#18110E]">{activeTask.questionText}</div>
                  <form onSubmit={handleCheckGuess} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={userGuess}
                      onChange={(e) => setUserGuess(e.target.value)}
                      placeholder="Enter your answer (e.g. 4, R3-C7, SEC-B)…"
                      className="flex-1 min-w-[200px] rounded-lg border border-[#18110E]/15 bg-white px-3 py-2 text-xs font-mono text-[#18110E] focus:outline-none focus:border-[#EA580C]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#EA580C] hover:bg-[#D9480F] text-white whitespace-nowrap"
                    >
                      Verify My Answer
                    </button>
                    {!isRevealed && (
                      <button
                        type="button"
                        onClick={() => setRevealedIds((p) => ({ ...p, [activeTask.taskId]: true }))}
                        className="px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-[#18110E]/15 text-[#4A3A30] hover:text-[#18110E]"
                      >
                        Reveal Evidence
                      </button>
                    )}
                  </form>

                  {guessResult[activeTask.taskId] && (
                    <div
                      className={`flex items-center gap-2 text-xs font-semibold ${
                        guessResult[activeTask.taskId].matched ? 'text-[#15803D]' : 'text-[#BE123C]'
                      }`}
                    >
                      {guessResult[activeTask.taskId].matched ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {guessResult[activeTask.taskId].matched
                          ? `Exact match! Verified answer is ${activeTask.referenceAnswer}. Evidence highlighted above.`
                          : `You answered "${guessResult[activeTask.taskId].guess || '—'}". Verified reference is "${activeTask.referenceAnswer}". Inspect the highlighted evidence above.`}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Associated Questions */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#18110E]">
                  Associated Visual Tasks ({imageTasks.length})
                </div>
                {imageTasks.length > 0 ? (
                  <div className="divide-y divide-[#18110E]/6 rounded-xl border border-[#18110E]/8 bg-[#FFFAF5]">
                    {imageTasks.map((t) => {
                      const taskVisible = !blindMode || Boolean(revealedIds[t.taskId]);
                      return (
                        <div
                          key={t.taskId}
                          onClick={() => {
                            setSelectedTaskId(t.taskId);
                            setUserGuess('');
                          }}
                          className={`px-3.5 py-2.5 cursor-pointer flex items-center justify-between gap-4 transition-colors ${
                            activeTask?.taskId === t.taskId ? 'bg-[#FFF3E6]' : 'hover:bg-[#FFF9F2]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#18110E]">{t.questionText}</div>
                            <div className="mt-0.5 text-[11px] text-[#6E5C52]">
                              {t.category} · {t.difficulty} · {t.validationStatus}
                            </div>
                          </div>
                          <div className="font-mono text-xs font-bold whitespace-nowrap shrink-0">
                            {taskVisible ? (
                              <span className="text-[#15803D]">{t.referenceAnswer}</span>
                            ) : (
                              <span className="text-[#8A776B]">Hidden (Blind Mode)</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs text-[#8A776B]">No tasks match filters for this image.</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
