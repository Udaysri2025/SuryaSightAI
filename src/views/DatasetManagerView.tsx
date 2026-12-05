import React, { useRef, useState } from 'react';
import { Download, FileJson, FolderPlus, Package, Play, Trash2, Upload } from 'lucide-react';
import { exportDatasetAsCsv, exportDatasetAsJson, exportDatasetAsZip } from '../engine/datasetExporter';
import type { DatasetRecord, EvaluationRecord, SyntheticImageRecord, VisualTask } from '../shared/types';

interface DatasetManagerViewProps {
  datasets: DatasetRecord[];
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
  evaluations: EvaluationRecord[];
  onRefreshAll: () => Promise<void>;
  onRunSampleWorkflow: () => Promise<void>;
  runningSample: boolean;
}

export const DatasetManagerView: React.FC<DatasetManagerViewProps> = ({
  datasets,
  images,
  tasks,
  evaluations,
  onRefreshAll,
  onRunSampleWorkflow,
  runningSample,
}) => {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busyMsg, setBusyMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setErrorMsg('');
    const res = await fetch('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, description: newDesc }),
    });
    if (!res.ok) {
      setErrorMsg('Failed to create dataset.');
      return;
    }
    setNewName('');
    setNewDesc('');
    await onRefreshAll();
    setBusyMsg('Dataset created.');
  };

  const handleRename = async (datasetId: string) => {
    if (!editName.trim()) return;
    const res = await fetch(`/api/datasets/${datasetId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName }),
    });
    if (res.ok) {
      setEditingId(null);
      await onRefreshAll();
    }
  };

  const handleDelete = async (datasetId: string) => {
    const res = await fetch(`/api/datasets/${datasetId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Could not delete dataset.');
      return;
    }
    await onRefreshAll();
  };

  const logExport = async (datasetId: string, format: string) => {
    await fetch('/api/activity/log-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ datasetId, format }),
    });
  };

  const handleExportJson = async (ds: DatasetRecord) => {
    const dsImgs = images.filter((i) => i.datasetId === ds.datasetId);
    const dsTasks = tasks.filter((t) => t.datasetId === ds.datasetId);
    const dsEvals = evaluations.filter((e) => e.datasetId === ds.datasetId);
    exportDatasetAsJson(ds, dsImgs, dsTasks, dsEvals);
    await logExport(ds.datasetId, 'JSON');
  };

  const handleExportCsv = async (ds: DatasetRecord) => {
    const dsTasks = tasks.filter((t) => t.datasetId === ds.datasetId);
    exportDatasetAsCsv(ds, dsTasks);
    await logExport(ds.datasetId, 'CSV');
  };

  const handleExportZip = async (ds: DatasetRecord) => {
    setBusyMsg(`Packaging ZIP archive for "${ds.name}"…`);
    const dsImgs = images.filter((i) => i.datasetId === ds.datasetId);
    const dsTasks = tasks.filter((t) => t.datasetId === ds.datasetId);
    const dsEvals = evaluations.filter((e) => e.datasetId === ds.datasetId);
    await exportDatasetAsZip(ds, dsImgs, dsTasks, dsEvals);
    await logExport(ds.datasetId, 'ZIP');
    setBusyMsg(`Exported "${ds.name}" ZIP bundle.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await fetch('/api/datasets/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Import failed.');
      }
      const out = (await res.json()) as { importedImages: number; importedTasks: number };
      await onRefreshAll();
      setBusyMsg(`Imported ${out.importedImages} images and ${out.importedTasks} tasks.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid benchmark JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#EFE0D0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Dataset Manager & Export</h1>
          <p className="mt-1 text-sm text-[#6E5C52]">
            Create, rename, import, and export reproducible benchmark datasets as JSON, CSV, or complete ZIP bundles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE047] text-[#422006] whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Benchmark JSON
          </button>
          <button
            type="button"
            onClick={() => void onRunSampleWorkflow()}
            disabled={runningSample}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {runningSample ? 'Generating 10×12 Demo…' : 'Generate 10×12 Demo Dataset'}
          </button>
        </div>
      </div>

      {busyMsg && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
          {busyMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[#FDA4AF] bg-[#FFF0F3] px-4 py-2.5 text-xs text-[#9F1239]">
          {errorMsg}
        </div>
      )}

      {/* Create Dataset Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border border-[#EAD9C8] bg-white p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-[#3B2E26] mb-1">New Dataset Name</label>
          <input
            type="text"
            placeholder="e.g., Desert Utility Array v2"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
            className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
          />
        </div>
        <div className="md:col-span-6">
          <label className="block text-xs font-semibold text-[#3B2E26] mb-1">Description</label>
          <input
            type="text"
            placeholder="Benchmark scope, defect distribution, or visual conditions"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Create
          </button>
        </div>
      </form>

      {/* Dataset List */}
      <div className="space-y-3">
        {datasets.map((ds) => {
          const isEditing = editingId === ds.datasetId;
          return (
            <div
              key={ds.datasetId}
              className="rounded-xl border border-[#EAD9C8] bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <div className="flex items-center gap-2 max-w-md">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 rounded-lg border border-[#D9480F] bg-[#FFFBF7] px-2.5 py-1 text-sm text-[#1E1612]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRename(ds.datasetId)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-[#D9480F] text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-2.5 py-1 text-xs rounded-lg border border-[#E6D4C2] text-[#5C4D44]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <h2 className="text-base font-bold text-[#1E1612] truncate">{ds.name}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ds.datasetId);
                        setEditName(ds.name);
                      }}
                      className="text-xs font-medium text-[#8A776B] hover:text-[#D9480F]"
                    >
                      Rename
                    </button>
                  </div>
                )}
                <p className="mt-1 text-xs text-[#6E5C52]">{ds.description || 'No description provided.'}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-mono text-[#7D6A5E] tabular-nums">
                  <span>{ds.datasetId}</span>
                  <span>·</span>
                  <span>{ds.imageCount || 0} images</span>
                  <span>·</span>
                  <span>{ds.taskCount || 0} tasks</span>
                  <span>·</span>
                  <span>{ds.verifiedCount || 0} verified</span>
                  <span>·</span>
                  <span>Updated {new Date(ds.updatedAt).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleExportJson(ds)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] hover:bg-[#FFF3E6] text-[#3B2E26] whitespace-nowrap"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportCsv(ds)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FDE047] bg-[#FEF9C3] hover:bg-[#FEF08A] text-[#422006] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportZip(ds)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#FDA4AF] bg-[#FFE4E8] hover:bg-[#FECDD3] text-[#9F1239] whitespace-nowrap"
                >
                  <Package className="w-3.5 h-3.5" />
                  ZIP Bundle
                </button>
                {ds.datasetId !== 'ds_default' && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(ds.datasetId)}
                    title="Delete Dataset"
                    className="p-1.5 rounded-lg border border-[#EAD9C8] text-[#8A776B] hover:text-[#BE123C] hover:border-[#FDA4AF]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
