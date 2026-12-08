import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  exportProgressJson,
  importProgressJson,
  progressStore,
} from './core/storage';
import { ALL_LESSONS } from './features/latex/lessons/lessonCatalog';
import { getCompletedLessonIds } from './features/latex/lessons/progression';
import { ALL_PRACTICE_ITEMS } from './features/practice/practiceCatalog';
import { listPracticeBests } from './features/practice/practiceMetrics';
import {
  MonitorView,
  OfficeScene,
  PixelBadge,
  PixelButton,
  PixelModal,
  PixelToast,
  type CompilerTaskbarStatus,
  type MonitorAppId,
  type MonitorViewTab,
  type OfficeSummaryStats,
} from './ui/pixel';
import {
  TransitionProvider,
  useTransition,
} from './ui/transitions';

// Lazy-load feature apps on first Monitor open; once mounted they stay alive across tab switches
const LearnPage = lazy(() =>
  import('./features/learn/LearnPage').then((m) => ({ default: m.LearnPage })),
);
const PracticePage = lazy(() =>
  import('./features/practice/PracticePage').then((m) => ({
    default: m.PracticePage,
  })),
);
const CompilerPage = lazy(() =>
  import('./features/compiler/CompilerPage').then((m) => ({
    default: m.CompilerPage,
  })),
);
const UiKitPage = lazy(() =>
  import('./features/uikit/UiKitPage').then((m) => ({ default: m.UiKitPage })),
);

function TabFallback() {
  return (
    <div className="flex min-h-[280px] items-center justify-center border-2 border-[#000181] bg-[#FAF8F5]">
      <span className="font-pixel text-base font-bold text-[#000181]">
        Đang mở ứng dụng...
      </span>
    </div>
  );
}

function AppShell() {
  const { snapshot, navigate } = useTransition();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    () => progressStore.get<boolean>('ui:sound') ?? false,
  );
  const [toast, setToast] = useState<{
    message: string;
    tone: 'lime' | 'blue' | 'error';
  } | null>(null);
  const [progressVersion, setProgressVersion] = useState(0);

  // Track whether MonitorView has been mounted at least once (so all 3 tabs stay alive forever after)
  const [monitorMounted, setMonitorMounted] = useState<boolean>(
    () => snapshot.currentRoute !== 'office',
  );
  // Keep last active monitor tab while OfficeScene is shown
  const [lastMonitorTab, setLastMonitorTab] = useState<MonitorViewTab>(() =>
    snapshot.currentRoute === 'office' ? 'learn' : snapshot.currentRoute,
  );
  // Track which desk the user returned from so OfficeScene positions the worker there
  const [returningFrom, setReturningFrom] = useState<MonitorAppId | null>(null);

  // Background Compiler status for taskbar badge
  const [compilerStatus, setCompilerStatus] = useState<CompilerTaskbarStatus>({
    compiling: false,
    unreadDone: false,
    hasErrors: false,
  });

  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Determine which view is currently visible during each phase of A/B/C
  const showOffice =
    snapshot.currentRoute === 'office' &&
    !(snapshot.kind === 'monitor-to-home' && snapshot.phase === 'leaving');
  const isMonitorVisible = !showOffice;

  useEffect(() => {
    if (snapshot.currentRoute !== 'office') {
      setMonitorMounted(true);
      setLastMonitorTab(snapshot.currentRoute);
      setReturningFrom(null);
    } else if (
      snapshot.fromRoute === 'learn' ||
      snapshot.fromRoute === 'practice' ||
      snapshot.fromRoute === 'compiler'
    ) {
      setReturningFrom(snapshot.fromRoute);
    }
  }, [snapshot.currentRoute, snapshot.fromRoute]);

  // Also pre-mount MonitorView during A (home-to-monitor leaving zoom) so boot is instant
  useEffect(() => {
    if (snapshot.kind === 'home-to-monitor' && snapshot.targetRoute !== 'office') {
      setMonitorMounted(true);
      setLastMonitorTab(snapshot.targetRoute);
    }
  }, [snapshot.kind, snapshot.targetRoute]);

  const activeMonitorTab: MonitorViewTab =
    snapshot.currentRoute !== 'office' ? snapshot.currentRoute : lastMonitorTab;

  // Clear Compiler unread badge as soon as user views the Compiler tab
  useEffect(() => {
    if (isMonitorVisible && activeMonitorTab === 'compiler') {
      setCompilerStatus((prev) =>
        prev.unreadDone ? { ...prev, unreadDone: false } : prev,
      );
    }
  }, [isMonitorVisible, activeMonitorTab]);

  const stats: OfficeSummaryStats = useMemo(() => {
    const completedIds = getCompletedLessonIds(progressStore);
    const practiceBests = listPracticeBests(progressStore);
    const bestWpm = practiceBests.reduce(
      (max, item) => Math.max(max, item.bestWpm),
      0,
    );
    return {
      completedLessons: completedIds.size,
      totalLessons: ALL_LESSONS.length,
      bestWpm,
      practicedItems: practiceBests.length,
      totalPracticeItems: ALL_PRACTICE_ITEMS.length,
    };
    // progressVersion forces refresh when lessons/practice/import update ProgressStore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressVersion]);

  const bumpProgress = useCallback(() => {
    setProgressVersion((v) => v + 1);
  }, []);

  const handleCompilerStatusChange = useCallback(
    (status: {
      compiling: boolean;
      finishedInBackground: boolean;
      hasErrors: boolean;
    }) => {
      setCompilerStatus((prev) => ({
        compiling: status.compiling,
        unreadDone: status.compiling
          ? false
          : status.finishedInBackground
            ? true
            : prev.unreadDone,
        hasErrors: status.hasErrors,
      }));
    },
    [],
  );

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      progressStore.set('ui:sound', next);
      setToast({
        message: next ? 'Âm thanh: Bật' : 'Âm thanh: Tắt',
        tone: 'blue',
      });
      return next;
    });
  };

  const handleExportProgress = () => {
    const json = exportProgressJson(progressStore);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanphongmastery-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setToast({ message: 'Đã xuất tệp tiến độ JSON.', tone: 'lime' });
  };

  const handleImportProgressFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const { importedCount } = importProgressJson(progressStore, text);
        bumpProgress();
        setToast({
          message: `Đã nhập ${importedCount} bản ghi tiến độ.`,
          tone: 'lime',
        });
      } catch (err) {
        setToast({
          message:
            err instanceof Error ? err.message : 'Không thể đọc tệp JSON.',
          tone: 'error',
        });
      }
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  const isPracticeActive = isMonitorVisible && activeMonitorTab === 'practice';
  const isCompilerActive = isMonitorVisible && activeMonitorTab === 'compiler';

  const monitorPanels = useMemo(
    () => ({
      learn: (
        <Suspense fallback={<TabFallback />}>
          <LearnPage onProgressChanged={bumpProgress} />
        </Suspense>
      ),
      practice: (
        <Suspense fallback={<TabFallback />}>
          <PracticePage
            isActive={isPracticeActive}
            onProgressChanged={bumpProgress}
          />
        </Suspense>
      ),
      compiler: (
        <Suspense fallback={<TabFallback />}>
          <CompilerPage
            isActive={isCompilerActive}
            onProgressChanged={bumpProgress}
            onStatusChange={handleCompilerStatusChange}
          />
        </Suspense>
      ),
      'ui-kit': (
        <Suspense fallback={<TabFallback />}>
          <UiKitPage />
        </Suspense>
      ),
    }),
    [
      bumpProgress,
      isPracticeActive,
      isCompilerActive,
      handleCompilerStatusChange,
    ],
  );

  return (
    <>
      {showOffice && (
        <OfficeScene
          stats={stats}
          returningFrom={returningFrom}
          onEnterApp={(app) => navigate(app)}
          onOpenUiKit={() => navigate('ui-kit')}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {monitorMounted && (
        <MonitorView
          visible={isMonitorVisible}
          activeTab={activeMonitorTab}
          completedLessons={stats.completedLessons}
          totalLessons={stats.totalLessons}
          soundEnabled={soundEnabled}
          compilerStatus={compilerStatus}
          onSelectTab={(tab) => navigate(tab)}
          onExitMonitor={() => navigate('office')}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleSound={toggleSound}
          panels={monitorPanels}
        />
      )}

      {/* ProgressStore Export/Import & Sound Settings OS Dialog */}
      <PixelModal
        open={settingsOpen}
        title="Cài đặt & Tiến độ JSON"
        accent="blue"
        onClose={() => setSettingsOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-2 border-[#000181] bg-[#FAF8F5] p-3">
            <div>
              <p className="font-pixel text-base font-bold text-[#000181]">
                Trạng thái âm thanh
              </p>
              <p className="text-sm text-[#000181]">
                Lưu lựa chọn bật/tắt trong ProgressStore.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSound}
              className="cursor-pointer"
            >
              <PixelBadge tone={soundEnabled ? 'lime' : 'violet'}>
                {soundEnabled ? 'Đang bật' : 'Đang tắt'}
              </PixelBadge>
            </button>
          </div>

          <div className="space-y-3 border-2 border-[#000181] bg-[#FAF8F5] p-3.5">
            <p className="font-pixel text-base font-bold text-[#000181]">
              Sao lưu / Khôi phục tiến độ (ProgressStore JSON)
            </p>
            <p className="text-sm leading-relaxed text-[#000181]">
              Xuất toàn bộ bài học đã hoàn thành, kỷ lục WPM và lịch sử hoạt
              động ra tệp JSON hoặc nhập lại trên máy khác.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <PixelButton variant="primary" size="sm" onClick={handleExportProgress}>
                Xuất JSON tiến độ
              </PixelButton>
              <PixelButton
                variant="secondary"
                size="sm"
                onClick={() => importFileRef.current?.click()}
              >
                Nhập JSON tiến độ
              </PixelButton>
              <input
                ref={importFileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportProgressFile}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </PixelModal>

      <PixelToast
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'lime'}
        onDismiss={() => setToast(null)}
      />
    </>
  );
}

export function App() {
  return (
    <TransitionProvider>
      <AppShell />
    </TransitionProvider>
  );
}

export default App;
