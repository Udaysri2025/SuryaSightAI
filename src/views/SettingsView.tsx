import React, { useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { FAMILY_REGISTRY } from '../engine/familyRegistry';
import type { AppSettings, DatasetRecord } from '../shared/types';

interface SettingsViewProps {
  settings: AppSettings;
  datasets: DatasetRecord[];
  models: Array<{ id: string; label: string }>;
  geminiKeyConfigured: boolean;
  onSettingsSaved: (updated: AppSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  datasets,
  models,
  geminiKeyConfigured,
  onSettingsSaved,
}) => {
  const [form, setForm] = useState<AppSettings>(settings);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      const updated = (await res.json()) as AppSettings;
      onSettingsSaved(updated);
      setSavedMsg('Workspace preferences saved.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#EFE0D0] pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Settings & Domain Registry</h1>
        <p className="mt-1 text-sm text-[#6E5C52]">
          Configure workspace defaults, inspect server-side Gemini API status, and review extensible image family modules.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-6 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-[#1E1612]">Workspace Preferences</h2>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1">Workspace Name</label>
            <input
              type="text"
              value={form.workspaceName}
              onChange={(e) => setForm((p) => ({ ...p, workspaceName: e.target.value }))}
              className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1">Default Benchmark Dataset</label>
            <select
              value={form.defaultDatasetId}
              onChange={(e) => setForm((p) => ({ ...p, defaultDatasetId: e.target.value }))}
              className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
            >
              {datasets.map((d) => (
                <option key={d.datasetId} value={d.datasetId}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2E26] mb-1">Default Evaluation Model</label>
            <select
              value={form.defaultModelId}
              onChange={(e) => setForm((p) => ({ ...p, defaultModelId: e.target.value }))}
              className="w-full rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-3 py-2 text-xs text-[#1E1612]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#3B2E26] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.autoVerifyOnGenerate}
              onChange={(e) => setForm((p) => ({ ...p, autoVerifyOnGenerate: e.target.checked }))}
              className="accent-[#D9480F]"
            />
            Automatically run secondary verification on generated tasks
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D9480F] hover:bg-[#B83B0A] text-white"
          >
            <Save className="w-3.5 h-3.5" />
            Save Preferences
          </button>
        </form>

        <div className="lg:col-span-6 rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#1E1612]">Runtime Environment & API Integration</h2>
          <div className="rounded-xl border border-[#EAD9C8] bg-[#FFFBF7] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#6E5C52]">Server-side Gemini API Key</span>
              <span className={geminiKeyConfigured ? 'text-[#15803D] font-bold' : 'text-[#B45309] font-bold'}>
                {geminiKeyConfigured ? 'Configured in Secrets' : 'Not Configured'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E5C52]">SQLite Persistence Engine</span>
              <span className="text-[#15803D] font-mono font-semibold">data/suryasight.db (WAL)</span>
            </div>
            <p className="pt-2 text-[#6E5C52] leading-relaxed">
              API keys are managed exclusively via the platform&apos;s Settings &gt; Secrets panel and accessed only on
              the backend server. Ground-truth metadata is never forwarded to evaluated vision models.
            </p>
          </div>
        </div>
      </div>

      {/* Extensible Image Family Registry */}
      <div className="rounded-xl border border-[#EAD9C8] bg-white p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[#1E1612]">Extensible Image Family Plugin Registry</h2>
          <p className="text-xs text-[#6E5C52]">
            Modular architecture allowing new synthetic visual domains to register scene generators, metadata schemas,
            question templates, and independent verification rules.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EAD9C8] text-[#7D6A5E]">
              <tr>
                <th className="py-2 pr-4 font-semibold">Family Module</th>
                <th className="py-2 pr-4 font-semibold">Scope & Capabilities</th>
                <th className="py-2 pr-4 font-semibold">Supported Labels</th>
                <th className="py-2 font-semibold text-right">Implementation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5E8DA]">
              {FAMILY_REGISTRY.map((fam) => (
                <tr key={fam.id}>
                  <td className="py-2.5 pr-4 font-semibold text-[#1E1612] whitespace-nowrap">{fam.name}</td>
                  <td className="py-2.5 pr-4 text-[#5C4D44] max-w-md">{fam.description}</td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-[#6E5C52]">
                    {fam.supportedDefects.join(', ')}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <span className={fam.implemented ? 'text-[#15803D] font-bold' : 'text-[#8A776B]'}>
                      {fam.statusLabel}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
