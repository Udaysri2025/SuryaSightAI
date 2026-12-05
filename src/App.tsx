import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Command,
  Compass,
  Cpu,
  Database,
  FileQuestion,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { VfxPortalTransition } from './components/VfxPortalTransition';
import { runSampleBenchmarkWorkflow } from './engine/demoWorkflow';
import type {
  ActivityLogRecord,
  AppSettings,
  DatasetRecord,
  EvaluationRecord,
  SyntheticImageRecord,
  VisualTask,
} from './shared/types';
import { AnalyticsView } from './views/AnalyticsView';
import { BenchmarkExplorerView } from './views/BenchmarkExplorerView';
import { DatasetManagerView } from './views/DatasetManagerView';
import { ImageFactoryView } from './views/ImageFactoryView';
import { ModelEvaluationView } from './views/ModelEvaluationView';
import { OverviewView, type OverviewPayload } from './views/OverviewView';
import { SettingsView } from './views/SettingsView';
import { TaskGeneratorView } from './views/TaskGeneratorView';
import { VerificationLabView } from './views/VerificationLabView';

type NavId =
  | 'overview'
  | 'image-factory'
  | 'task-generator'
  | 'verification'
  | 'evaluation'
  | 'explorer'
  | 'analytics'
  | 'datasets'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'image-factory', label: 'Image Factory', icon: Grid3X3 },
  { id: 'task-generator', label: 'Task Generator', icon: FileQuestion },
  { id: 'verification', label: 'Verification Lab', icon: ShieldCheck },
  { id: 'evaluation', label: 'Model Evaluation', icon: Cpu },
  { id: 'explorer', label: 'Benchmark Explorer', icon: Compass },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'datasets', label: 'Dataset Manager', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface HealthPayload {
  ok: boolean;
  geminiKeyConfigured: boolean;
  models: Array<{
    id: string;
    label: string;
    provider: string;
    tier: string;
    isDemo: boolean;
    description: string;
  }>;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [cinemaVfx, setCinemaVfx] = useState<boolean>(true);
  const [vfxPulse, setVfxPulse] = useState<number>(0);

  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string>('');
  const [images, setImages] = useState<SyntheticImageRecord[]>([]);
  const [tasks, setTasks] = useState<VisualTask[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [activity, setActivity] = useState<ActivityLogRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    workspaceName: 'Solar Inspection Research Lab',
    defaultDatasetId: 'ds_default',
    defaultModelId: 'gemini-4-hydrogen',
    defaultResolution: '1024x768',
    autoVerifyOnGenerate: true,
  });
  const [health, setHealth] = useState<HealthPayload>({
    ok: true,
    geminiKeyConfigured: false,
    models: [],
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [runningSample, setRunningSample] = useState<boolean>(false);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [globalError, setGlobalError] = useState<string>('');

  const fetchAllData = useCallback(async (dsFilter?: string) => {
    try {
      const dsQuery = dsFilter ? `?datasetId=${encodeURIComponent(dsFilter)}` : '';
      const [hRes, sRes, dRes, iRes, tRes, eRes, oRes, aRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/settings'),
        fetch('/api/datasets'),
        fetch(`/api/images${dsQuery}`),
        fetch(`/api/tasks${dsQuery}`),
        fetch(`/api/evaluations${dsQuery}`),
        fetch(`/api/overview${dsQuery}`),
        fetch('/api/activity?limit=15'),
      ]);

      if (hRes.ok) setHealth((await hRes.json()) as HealthPayload);
      if (sRes.ok) setSettings((await sRes.json()) as AppSettings);
      if (dRes.ok) setDatasets((await dRes.json()) as DatasetRecord[]);
      if (iRes.ok) setImages((await iRes.json()) as SyntheticImageRecord[]);
      if (tRes.ok) setTasks((await tRes.json()) as VisualTask[]);
      if (eRes.ok) setEvaluations((await eRes.json()) as EvaluationRecord[]);
      if (oRes.ok) setOverview((await oRes.json()) as OverviewPayload);
      if (aRes.ok) setActivity((await aRes.json()) as ActivityLogRecord[]);
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to connect to SuryaSight backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData(activeDatasetId || undefined);
  }, [fetchAllData, activeDatasetId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleRunSampleWorkflow = async () => {
    setRunningSample(true);
    setGlobalError('');
    setVfxPulse((p) => p + 1);
    try {
      const out = await runSampleBenchmarkWorkflow();
      setActiveDatasetId(out.dataset.datasetId);
      await fetchAllData(out.dataset.datasetId);
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to run 10×12 sample benchmark.');
    } finally {
      setRunningSample(false);
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const activeDataset = datasets.find((d) => d.datasetId === activeDatasetId);

  const navigate = (tab: string) => {
    if (tab !== activeTab) {
      setActiveTab(tab as NavId);
      setVfxPulse((p) => p + 1);
    }
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden sunlit-ambient-bg text-[#18110E] flex flex-col">
      {/* Subtle 3px Solar Prism Accent Line */}
      <div
        className="h-[3px] w-full shrink-0 z-40"
        style={{
          background: 'linear-gradient(90deg, #F97316 0%, #FACC15 50%, #FB7185 100%)',
        }}
      />

      {/* Hollywood & Surya Chakra VFX Portal Overlay */}
      <VfxPortalTransition triggerKey={`${activeTab}_${vfxPulse}`} enabled={cinemaVfx} />

      {/* Top Navigation Header (Fixed at top of viewport) */}
      <header className="h-14 border-b border-[#18110E]/8 bg-white/90 backdrop-blur-md px-4 flex items-center justify-between gap-4 shrink-0 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-1.5 rounded-md text-[#6E5C52] hover:text-[#18110E] hover:bg-[#FFF2E5]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => navigate('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="22" height="22" rx="6" fill="#FFF3E6" stroke="#EA580C" strokeWidth="1.5" />
              <path d="M2 10H24M2 16H24M10 2V24M16 2V24" stroke="#F59E0B" strokeWidth="1.1" strokeOpacity="0.6" />
              <circle cx="13" cy="13" r="3" fill="#FB7185" />
            </svg>
            <span className="font-display text-sm font-bold tracking-tight text-[#18110E]">SuryaSight AI</span>
          </button>

          <span className="hidden sm:inline text-[#D9C5B4]" aria-hidden="true">
            /
          </span>
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-2 text-xs text-[#6E5C52] min-w-0">
            <span className="truncate max-w-[190px]">{settings.workspaceName}</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#EA580C] font-semibold whitespace-nowrap">{activeNav.label}</span>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !cinemaVfx;
              setCinemaVfx(next);
              if (next) setVfxPulse((p) => p + 1);
            }}
            title="Toggle Cinema VFX Portal Transitions"
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              cinemaVfx
                ? 'bg-[#FEF9C3] border-[#FACC15] text-[#422006]'
                : 'bg-white border-[#18110E]/10 text-[#6E5C52]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>VFX: {cinemaVfx ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#18110E]/10 bg-[#FFFAF5] hover:bg-[#FFF3E6] text-xs text-[#5C4D44] transition-colors whitespace-nowrap"
          >
            <Command className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Quick Jump</span>
            <span className="font-mono text-[10px] text-[#8A776B]">⌘K</span>
          </button>

          {/* Active Dataset Scope Filter */}
          <select
            aria-label="Filter by dataset"
            value={activeDatasetId}
            onChange={(e) => setActiveDatasetId(e.target.value)}
            className="hidden md:block rounded-lg border border-[#18110E]/10 bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#18110E] max-w-[190px] truncate focus:outline-none focus:border-[#EA580C]"
          >
            <option value="">All Workspace Datasets</option>
            {datasets.map((d) => (
              <option key={d.datasetId} value={d.datasetId}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Notifications Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Recent system activity"
              className="p-2 rounded-lg border border-[#18110E]/10 bg-white hover:bg-[#FFF3E6] text-[#5C4D44] hover:text-[#EA580C] transition-colors"
            >
              <Bell className="w-4 h-4" />
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#18110E]/10 bg-white shadow-xl p-3.5 z-50">
                <div className="flex items-center justify-between border-b border-[#18110E]/8 pb-2 mb-2">
                  <span className="text-xs font-semibold text-[#18110E]">System Activity</span>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-xs text-[#7D6A5E] hover:text-[#18110E]"
                  >
                    Close
                  </button>
                </div>
                {activity.length > 0 ? (
                  <div className="space-y-2 max-h-64 overflow-auto">
                    {activity.slice(0, 8).map((act) => (
                      <div key={act.id} className="text-xs border-b border-[#18110E]/6 pb-1.5 last:border-0">
                        <div className="text-[#2B201A]">{act.summary}</div>
                        <div className="text-[11px] font-mono text-[#8A776B]">
                          {new Date(act.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-[#8A776B] py-3">No activity events recorded yet.</div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="Open Settings"
            className="p-2 rounded-lg border border-[#18110E]/10 bg-white hover:bg-[#FFF0F4] text-[#5C4D44] hover:text-[#BE123C] transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* User Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotificationsOpen(false);
              }}
              aria-label="User profile"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#FDA4AF]/55 bg-[#FFF0F4] hover:bg-[#FFE2EA] text-xs font-medium text-[#9F1239] whitespace-nowrap transition-colors"
            >
              <User className="w-3.5 h-3.5 text-[#BE123C]" />
              <span className="hidden sm:inline">Researcher</span>
            </button>
            {profileOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#18110E]/10 bg-white shadow-xl p-3.5 z-50 text-xs space-y-2">
                <div className="font-semibold text-[#18110E]">Benchmark Researcher</div>
                <div className="text-[#6E5C52]">{settings.workspaceName}</div>
                <div className="border-t border-[#18110E]/8 pt-2 text-[#5C4D44]">
                  Active Scope: {activeDataset ? activeDataset.name : 'All Datasets'}
                </div>
                <div className="text-[#5C4D44]">
                  Gemini API: {health.geminiKeyConfigured ? 'Connected' : 'Not configured'}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Body Shell: Fixed Left Sidebar + Independent Scrollable Content Viewport */}
      <div className="flex-1 flex min-h-0 relative lg:overflow-hidden">
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden fixed inset-0 top-[59px] z-30 bg-[#18110E]/25"
          />
        )}

        {/* Left Sidebar Fixed to Screen */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed top-[59px] bottom-0 left-0 z-40 block shadow-2xl' : 'hidden'
          } lg:block lg:h-full lg:overflow-y-auto shrink-0 border-r border-[#18110E]/8 bg-white/95 backdrop-blur-sm transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div className="h-full flex flex-col justify-between p-2.5">
            <nav className="space-y-1" aria-label="Main navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                      active ? 'text-[#B83B0A]' : 'text-[#5C4D44] hover:text-[#18110E] hover:bg-[#FFF7EE]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeNavRail"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-xl bg-[#FFF2E5] border border-[#FDBA74] -z-0"
                      />
                    )}
                    <Icon className={`w-4 h-4 shrink-0 relative z-10 ${active ? 'text-[#EA580C]' : 'text-[#8A776B]'}`} />
                    {!sidebarCollapsed && <span className="truncate relative z-10">{item.label}</span>}
                  </button>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-[#18110E]/8 space-y-2">
              {!sidebarCollapsed && (
                <div className="px-2.5 py-2 rounded-xl bg-[#FFFAF5] border border-[#18110E]/8 text-[11px] text-[#6E5C52] leading-snug">
                  <div className="font-semibold text-[#18110E]">SuryaSight AI</div>
                  <div>Generate · Question · Verify · Evaluate</div>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="hidden lg:flex w-full items-center justify-center gap-1.5 py-1.5 rounded-xl border border-[#18110E]/10 text-xs text-[#6E5C52] hover:text-[#18110E] hover:bg-[#FFF4E8]"
              >
                {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                {!sidebarCollapsed && <span>Collapse Sidebar</span>}
              </button>
            </div>
          </div>
        </aside>

        {/* Scrollable Main Content Viewport with 3D Spatial Perspective Entrance */}
        <main className="flex-1 min-w-0 lg:h-full overflow-y-auto p-5 md:p-7" style={{ perspective: '1400px' }}>
          {globalError && (
            <div className="mb-5 rounded-xl border border-[#FDA4AF] bg-[#FFF0F3] px-4 py-3 text-xs text-[#9F1239] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span>{globalError}</span>
              </div>
              <button type="button" onClick={() => setGlobalError('')} className="underline font-medium">
                Dismiss
              </button>
            </div>
          )}

          <motion.div
            key={activeTab}
            initial={
              cinemaVfx
                ? { opacity: 0, scale: 0.972, y: 12, rotateX: 1.4, filter: 'blur(4px)' }
                : { opacity: 0, y: 6 }
            }
            animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
            transition={{ duration: cinemaVfx ? 0.36 : 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'overview' && (
              <OverviewView
                data={overview}
                images={images}
                loading={loading}
                geminiKeyConfigured={health.geminiKeyConfigured}
                onNavigate={navigate}
                onRunSampleWorkflow={handleRunSampleWorkflow}
                onPipelineCompleted={async (dsId) => {
                  setActiveDatasetId(dsId);
                  setVfxPulse((p) => p + 1);
                  await fetchAllData(dsId);
                }}
                runningSample={runningSample}
              />
            )}

            {activeTab === 'image-factory' && (
              <ImageFactoryView
                datasets={datasets}
                activeDatasetId={activeDatasetId || settings.defaultDatasetId}
                onImageSaved={() => fetchAllData(activeDatasetId || undefined)}
                onNavigate={navigate}
              />
            )}

            {activeTab === 'task-generator' && (
              <TaskGeneratorView
                images={images}
                tasks={tasks}
                onTasksUpdated={() => fetchAllData(activeDatasetId || undefined)}
                onNavigate={navigate}
              />
            )}

            {activeTab === 'verification' && (
              <VerificationLabView
                images={images}
                tasks={tasks}
                onTasksUpdated={() => fetchAllData(activeDatasetId || undefined)}
              />
            )}

            {activeTab === 'evaluation' && (
              <ModelEvaluationView
                images={images}
                tasks={tasks}
                evaluations={evaluations}
                models={health.models}
                geminiKeyConfigured={health.geminiKeyConfigured}
                onEvaluationSaved={() => fetchAllData(activeDatasetId || undefined)}
                onNavigate={navigate}
              />
            )}

            {activeTab === 'explorer' && <BenchmarkExplorerView images={images} tasks={tasks} />}

            {activeTab === 'analytics' && <AnalyticsView datasets={datasets} models={health.models} />}

            {activeTab === 'datasets' && (
              <DatasetManagerView
                datasets={datasets}
                images={images}
                tasks={tasks}
                evaluations={evaluations}
                onRefreshAll={() => fetchAllData(activeDatasetId || undefined)}
                onRunSampleWorkflow={handleRunSampleWorkflow}
                runningSample={runningSample}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                datasets={datasets}
                models={health.models}
                geminiKeyConfigured={health.geminiKeyConfigured}
                onSettingsSaved={(updated) => setSettings(updated)}
              />
            )}
          </motion.div>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={navigate}
        onRunSampleWorkflow={handleRunSampleWorkflow}
        onSelectDataset={(id) => setActiveDatasetId(id)}
        datasets={datasets}
        images={images}
        tasks={tasks}
      />
    </div>
  );
}
