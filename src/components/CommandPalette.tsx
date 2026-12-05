import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  Cpu,
  Database,
  FileQuestion,
  Grid3X3,
  LayoutDashboard,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  BarChart3,
} from 'lucide-react';
import type { DatasetRecord, SyntheticImageRecord, VisualTask } from '../shared/types';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Modules' | 'Datasets' | 'Scenes' | 'Tasks';
  title: string;
  subtitle: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: string) => void;
  onRunSampleWorkflow: () => Promise<void>;
  onSelectDataset: (datasetId: string) => void;
  datasets: DatasetRecord[];
  images: SyntheticImageRecord[];
  tasks: VisualTask[];
}

const MODULE_META: Array<{ id: string; label: string; desc: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview Workbench', desc: 'Live 9-step runner, X-ray preview & metrics', icon: LayoutDashboard },
  { id: 'image-factory', label: 'Synthetic Image Factory', desc: 'Procedural solar arrays & seed determinism', icon: Grid3X3 },
  { id: 'task-generator', label: 'Visual Task Generator', desc: 'Generate 6-category grounded questions', icon: FileQuestion },
  { id: 'verification', label: 'Verification Lab', desc: '7-check independent ground-truth audit', icon: ShieldCheck },
  { id: 'evaluation', label: 'Model Evaluation & Arena', desc: 'Live Gemini Vision & head-to-head comparison', icon: Cpu },
  { id: 'explorer', label: 'Benchmark Explorer', desc: 'Blind challenge mode & visual evidence trace', icon: Compass },
  { id: 'analytics', label: 'Analytics & Calibration', desc: 'ECE calibration, accuracy & failure taxonomy', icon: BarChart3 },
  { id: 'datasets', label: 'Dataset Manager', desc: 'Import JSON & export reproducible ZIP bundles', icon: Database },
  { id: 'settings', label: 'Settings & Families', desc: 'Workspace config & domain registry', icon: Settings },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onRunSampleWorkflow,
  onSelectDataset,
  datasets,
  images,
  tasks,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [
      {
        id: 'act_sample',
        group: 'Actions',
        title: 'Load 10×12 Sample Benchmark (Seed 202604)',
        subtitle: 'Generates 120 panels + 14 verified visual tasks immediately',
        onSelect: () => {
          onClose();
          void onRunSampleWorkflow();
        },
      },
      {
        id: 'act_arena',
        group: 'Actions',
        title: 'Open Head-to-Head Model Arena',
        subtitle: 'Compare two multimodal models side-by-side',
        onSelect: () => {
          onClose();
          onNavigate('evaluation');
        },
      },
      {
        id: 'act_blind',
        group: 'Actions',
        title: 'Try Blind Visual Challenge Mode',
        subtitle: 'Test your own eyes against verified benchmark questions',
        onSelect: () => {
          onClose();
          onNavigate('explorer');
        },
      },
    ];

    for (const m of MODULE_META) {
      list.push({
        id: `mod_${m.id}`,
        group: 'Modules',
        title: m.label,
        subtitle: m.desc,
        onSelect: () => {
          onClose();
          onNavigate(m.id);
        },
      });
    }

    for (const ds of datasets.slice(0, 6)) {
      list.push({
        id: `ds_${ds.datasetId}`,
        group: 'Datasets',
        title: `Scope to "${ds.name}"`,
        subtitle: `${ds.imageCount || 0} images · ${ds.taskCount || 0} tasks`,
        onSelect: () => {
          onSelectDataset(ds.datasetId);
          onClose();
        },
      });
    }

    for (const img of images.slice(0, 6)) {
      list.push({
        id: `img_${img.imageId}`,
        group: 'Scenes',
        title: img.imageId,
        subtitle: `${img.rows}×${img.cols} (${img.totalPanels} panels) · Seed ${img.seed}`,
        onSelect: () => {
          onClose();
          onNavigate('explorer');
        },
      });
    }

    for (const t of tasks.slice(0, 8)) {
      list.push({
        id: `task_${t.taskId}`,
        group: 'Tasks',
        title: t.questionText,
        subtitle: `${t.category} · ${t.difficulty} · ${t.taskId}`,
        onSelect: () => {
          onClose();
          onNavigate('explorer');
        },
      });
    }

    if (!q) return list.slice(0, 12);
    return list
      .filter((item) => item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q))
      .slice(0, 14);
  }, [query, datasets, images, tasks, onClose, onNavigate, onRunSampleWorkflow, onSelectDataset]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#18110E]/35 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white border border-[#18110E]/10 shadow-[0_24px_60px_-15px_rgba(24,17,14,0.28)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#18110E]/8">
              <Search className="w-4 h-4 text-[#EA580C] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to module, seed, visual task, or action…"
                className="flex-1 bg-transparent text-sm text-[#18110E] placeholder:text-[#9A8577] focus:outline-none"
              />
              <span className="text-[11px] font-mono text-[#8A776B]">ESC</span>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
              {items.length > 0 ? (
                items.map((item, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                        selected ? 'bg-[#FFF3E6] text-[#18110E]' : 'text-[#4A3A30] hover:bg-[#FFF9F4]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold truncate">
                          {item.group === 'Actions' && <Sparkles className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />}
                          <span className="truncate">{item.title}</span>
                        </div>
                        <div className="text-[11px] text-[#7D6A5E] truncate mt-0.5">{item.subtitle}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[#8A776B]">
                        <span>{item.group}</span>
                        {selected && <ArrowRight className="w-3.5 h-3.5 text-[#EA580C]" />}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="py-10 text-center text-xs text-[#8A776B]">
                  No matching commands, scenes, or tasks.
                </div>
              )}
            </div>

            <div className="border-t border-[#18110E]/8 bg-[#FFFAF5] px-4 py-2 flex items-center justify-between text-[11px] text-[#7D6A5E] font-mono">
              <span>Navigate: ↑ ↓</span>
              <span>Execute: Enter</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
