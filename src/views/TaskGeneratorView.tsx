import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { generateTasksForImage } from '../engine/taskGenerator';
import type {
  ChallengeCategory,
  DifficultyLevel,
  SyntheticImageRecord,
  VisualTask,
} from '../shared/types';
import { SceneEvidenceCanvas } from '../components/SceneEvidenceCanvas';

interface TaskGeneratorViewProps {
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
  onTasksUpdated: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

const ALL_CATEGORIES: ChallengeCategory[] = [
  'Visual Counting',
  'Defect Localization',
  'Visual Comparison',
  'Visual Classification',
  'Multi-step Reasoning',
  'Challenging Conditions',
];

const ALL_DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard', 'Expert'];

export const TaskGeneratorView: React.FC<TaskGeneratorViewProps> = ({
  images,
  tasks,
  onTasksUpdated,
  onNavigate,
}) => {
  const [selectedImageId, setSelectedImageId] = useState<string>(images[0]?.imageId || '');
  const [selectedCategories, setSelectedCategories] = useState<ChallengeCategory[]>(ALL_CATEGORIES);
  const [selectedDifficulties, setSelectedDifficulties] = useState<DifficultyLevel[]>(ALL_DIFFICULTIES);
  const [maxTasks, setMaxTasks] = useState<number>(14);
  const [previewTasks, setPreviewTasks] = useState<VisualTask[]>([]);
  const [inspectedTask, setInspectedTask] = useState<VisualTask | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>('');

  const activeImage = useMemo(
    () => images.find((img) => img.imageId === selectedImageId) || images[0] || null,
    [images, selectedImageId]
  );

  const storedForImage = useMemo(
    () => (activeImage ? tasks.filter((t) => t.imageId === activeImage.imageId) : []),
    [tasks, activeImage]
  );

  const toggleCat = (cat: ChallengeCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const toggleDiff = (diff: DifficultyLevel) => {
    setSelectedDifficulties((prev) =>
      prev.includes(diff) ? (prev.length > 1 ? prev.filter((d) => d !== diff) : prev) : [...prev, diff]
    );
  };

  const handleGeneratePreview = () => {
    if (!activeImage) return;
    const generated = generateTasksForImage(activeImage.metadata, activeImage.datasetId, {
      categories: selectedCategories,
      difficulties: selectedDifficulties,
      maxTasks,
    });
    setPreviewTasks(generated);
    setInspectedTask(generated[0] || null);
    setNotice(`Generated ${generated.length} verifiable candidate questions from scene metadata.`);
  };

  const handleSaveBatch = async () => {
    if (previewTasks.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch('/api/tasks/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: previewTasks }),
      });
      if (!res.ok) throw new Error('Failed to save tasks.');
      await onTasksUpdated();
      setNotice(`Saved ${previewTasks.length} verified tasks to database.`);
      setPreviewTasks([]);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
    await onTasksUpdated();
  };

  if (images.length === 0) {
    return (
      <div className="rounded-xl border border-[#EAD9C8] bg-white p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-[#1E1612]">No Synthetic Images Available</h2>
        <p className="text-sm text-[#6E5C52] max-w-md mx-auto">
          Generate at least one synthetic solar inspection image in the Image Factory before generating visual tasks.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('image-factory')}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white"
        >
          Go to Image Factory
        </button>
      </div>
    );
  }

  const displayTasks = previewTasks.length > 0 ? previewTasks : storedForImage;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#EFE0D0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Visual Task Generator</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Automatically synthesize grounded visual-understanding questions across 6 challenge categories and 4 difficulty levels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleGeneratePreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE047] text-[#422006] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Generate Questions
          </button>
          {previewTasks.length > 0 && (
            <button
              type="button"
              onClick={() => void handleSaveBatch()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : `Persist ${previewTasks.length} Tasks`}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4E8] px-4 py-2.5 text-xs text-[#9A3412]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Controls */}
        <div className="xl:col-span-4 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1.5">Source Synthetic Image</label>
            <select
              value={activeImage?.imageId || ''}
              onChange={(e) => {
                setSelectedImageId(e.target.value);
                setPreviewTasks([]);
                setInspectedTask(null);
              }}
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
            <label className="block text-xs font-semibold text-[#3B2E26] mb-2">Challenge Categories (6)</label>
            <div className="space-y-1.5">
              {ALL_CATEGORIES.map((cat) => (
                <label key={cat} className="flex items-center gap-2 text-xs text-[#3B2E26] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(cat)}
                    onChange={() => toggleCat(cat)}
                    className="accent-[#D9480F]"
                  />
                  {cat}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-2">Difficulty Levels</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_DIFFICULTIES.map((diff) => {
                const active = selectedDifficulties.includes(diff);
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => toggleDiff(diff)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#FFE4E8] border-[#FB7185] text-[#9F1239]'
                        : 'bg-[#FFFBF7] border-[#EAD9C8] text-[#6E5C52]'
                    }`}
                  >
                    {diff}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1">
              Max Tasks per Image ({maxTasks})
            </label>
            <input
              type="range"
              min={4}
              max={18}
              value={maxTasks}
              onChange={(e) => setMaxTasks(Number(e.target.value))}
              className="w-full accent-[#D9480F]"
            />
          </div>

          {activeImage && (
            <div className="border-t border-[#F2E5D7] pt-4">
              <SceneEvidenceCanvas
                imageBase64={activeImage.imageBase64}
                metadata={activeImage.metadata}
                evidenceCoords={inspectedTask?.evidenceCoords || []}
                showEvidence={Boolean(inspectedTask)}
              />
            </div>
          )}
        </div>

        {/* Task Table */}
        <div className="xl:col-span-8 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1E1612]">
              {previewTasks.length > 0
                ? `Unsaved Candidate Tasks (${previewTasks.length})`
                : `Stored Visual Tasks for Image (${storedForImage.length})`}
            </h2>
            <span className="text-xs text-[#7D6A5E]">Click any row to highlight visual evidence</span>
          </div>

          {displayTasks.length > 0 ? (
            <div className="divide-y divide-[#F2E5D7]">
              {displayTasks.map((t) => {
                const isSelected = inspectedTask?.taskId === t.taskId;
                return (
                  <div
                    key={t.taskId}
                    onClick={() => setInspectedTask(t)}
                    className={`py-3 px-3 rounded-lg cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#FFF3E6]' : 'hover:bg-[#FFFBF7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#1E1612]">{t.questionText}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6E5C52]">
                          <span className="font-mono text-[#8A776B]">{t.taskId}</span>
                          <span>·</span>
                          <span>{t.category}</span>
                          <span>·</span>
                          <span>{t.difficulty}</span>
                          <span>·</span>
                          <span>Format: {t.expectedFormat}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-[11px] text-[#7D6A5E]">Reference Answer</div>
                          <div className="text-xs font-mono font-bold text-[#15803D]">{t.referenceAnswer}</div>
                        </div>
                        {previewTasks.length === 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteTask(t.taskId);
                            }}
                            title="Delete task"
                            className="p-1.5 rounded text-[#8A776B] hover:text-[#BE123C] hover:bg-[#FFF0F3]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-[#8A776B]">
              Click "Generate Questions" to create grounded tasks from this scene&apos;s metadata.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
