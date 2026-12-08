import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { PixelIcon, type PixelIconName } from './PixelIcon';
import { PixelProgressBar } from './PixelPrimitives';
import type { MonitorAppId } from './OfficeScene';
import {
  MONITOR_APP_SHORTCUTS,
  PixelDissolve,
  TRANSITION_DURATIONS,
  scaleDuration,
  useTransition,
} from '../transitions';

export type MonitorViewTab = MonitorAppId | 'ui-kit';

export interface CompilerTaskbarStatus {
  compiling: boolean;
  unreadDone: boolean;
  hasErrors: boolean;
}

interface MonitorViewProps {
  /** Whether MonitorView is currently the visible view (stays mounted when false to preserve state). */
  visible: boolean;
  activeTab: MonitorViewTab;
  completedLessons: number;
  totalLessons: number;
  soundEnabled: boolean;
  compilerStatus?: CompilerTaskbarStatus;
  onSelectTab: (tab: MonitorViewTab) => void;
  onExitMonitor: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
  panels: Record<MonitorViewTab, ReactNode>;
}

const APP_WINDOW_META: Record<
  MonitorViewTab,
  {
    title: string;
    shortLabel: string;
    barBg: string;
    barFg: string;
    icon: PixelIconName;
  }
> = {
  learn: {
    title: 'Học LaTeX — Trình xem tài liệu',
    shortLabel: 'Học',
    barBg: '#006EE9',
    barFg: '#FAF8F5',
    icon: 'book',
  },
  practice: {
    title: 'Ôn tập — Luyện gõ công thức',
    shortLabel: 'Ôn tập',
    barBg: '#E8A0FF',
    barFg: '#000181',
    icon: 'keyboard',
  },
  compiler: {
    title: 'Compiler — IDE LaTeX',
    shortLabel: 'Compiler',
    barBg: '#D0FFA4',
    barFg: '#000181',
    icon: 'printer',
  },
  'ui-kit': {
    title: 'UI Kit — Thư viện giao diện Văn phòng',
    shortLabel: 'UI Kit',
    barBg: '#83E7FF',
    barFg: '#000181',
    icon: 'star',
  },
};

const TASKBAR_APPS: readonly {
  id: MonitorAppId;
  label: string;
  icon: PixelIconName;
  activeBg: string;
  activeFg: string;
}[] = [
  {
    id: 'learn',
    label: 'Học',
    icon: 'book',
    activeBg: '#006EE9',
    activeFg: '#FAF8F5',
  },
  {
    id: 'practice',
    label: 'Ôn tập',
    icon: 'keyboard',
    activeBg: '#E8A0FF',
    activeFg: '#000181',
  },
  {
    id: 'compiler',
    label: 'Compiler',
    icon: 'printer',
    activeBg: '#D0FFA4',
    activeFg: '#000181',
  },
];

function formatClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Persistent tab pane wrapper:
 * - Never unmounts when inactive (preserves scrollTop, CodeMirror, PDF, typing input)
 * - Uses visibility: hidden + inert + aria-hidden when inactive
 * - Never receives CSS transform during tab switch so KaTeX/PDF/editor stay 1:1 sharp
 */
function PersistentTabPane({
  tabId,
  active,
  children,
}: {
  tabId: MonitorViewTab;
  active: boolean;
  children: ReactNode;
}) {
  const paneRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = paneRef.current;
    if (!el) return;
    el.inert = !active;
  }, [active]);

  return (
    <div
      ref={paneRef}
      data-testid={`tab-pane-${tabId}`}
      aria-hidden={!active}
      className="absolute inset-0 overflow-y-auto bg-[#FAF8F5] p-3 text-[#000181] sm:p-5"
      style={{
        visibility: active ? 'visible' : 'hidden',
        opacity: active ? 1 : 0,
        zIndex: active ? 10 : 0,
        pointerEvents: active ? 'auto' : 'none',
      }}
    >
      {children}
    </div>
  );
}

/**
 * MonitorView: Thick Night Skies monitor bezel with Lime power LED & pixel stand.
 * Implements pixel transitions:
 * - A (entering): Window boot frame + 16x9 PixelDissolve reveal
 * - B (leaving): 16x9 PixelDissolve out before reverse office zoom
 * - C (tab-switch): Lightweight animated window frame shrinks/expands toward exact
 *   taskbar button coordinates (steps(5)), 4-cell titlebar loader (~200ms),
 *   unscaled crisp inner content revealed via PixelDissolve
 * - D (taskbar indicator): GPU transform slide (steps(4)) between active tab buttons
 */
export function MonitorView({
  visible,
  activeTab,
  completedLessons,
  totalLessons,
  soundEnabled,
  compilerStatus,
  onSelectTab,
  onExitMonitor,
  onOpenSettings,
  onToggleSound,
  panels,
}: MonitorViewProps) {
  const { snapshot, notifyAnimationEnd } = useTransition();
  const [menuOpen, setMenuOpen] = useState(false);
  const [clockText, setClockText] = useState(() => formatClock(new Date()));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const windowRef = useRef<HTMLElement | null>(null);
  const titleHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const taskbarTrackRef = useRef<HTMLDivElement | null>(null);
  const taskbarBtnRefs = useRef<
    Partial<Record<MonitorViewTab, HTMLButtonElement | null>>
  >({});

  // Taskbar active indicator geometry (D) — animated strictly via transform steps(4)
  const [indicatorRect, setIndicatorRect] = useState<{
    x: number;
    width: number;
    visible: boolean;
  }>({ x: 0, width: 0, visible: false });

  // Measured vector from window center to source/target taskbar button (C)
  const [frameVector, setFrameVector] = useState<{ dx: number; dy: number }>({
    dx: 0,
    dy: 220,
  });

  // Dissolve state for tab-switch content reveal (unmounts automatically on complete)
  const [contentDissolveKey, setContentDissolveKey] = useState<number | null>(
    null,
  );

  // Sync inert on whole MonitorView when hidden in OfficeScene
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.inert = !visible;
  }, [visible]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Close Start menu on Escape before MonitorView/global Esc navigates to Home
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [menuOpen]);

  // Determine which tab's taskbar indicator should be active (target immediately on switch)
  const indicatorTab: MonitorViewTab =
    snapshot.phase !== 'idle' && snapshot.targetRoute !== 'office'
      ? snapshot.targetRoute
      : activeTab;

  const updateIndicatorRect = useCallback(() => {
    const track = taskbarTrackRef.current;
    const btn = taskbarBtnRefs.current[indicatorTab];
    if (!track || !btn) {
      setIndicatorRect((prev) =>
        prev.visible ? { ...prev, visible: false } : prev,
      );
      return;
    }
    const trackBox = track.getBoundingClientRect();
    const btnBox = btn.getBoundingClientRect();
    setIndicatorRect({
      x: Math.round(btnBox.left - trackBox.left),
      width: Math.max(1, Math.round(btnBox.width)),
      visible: true,
    });
  }, [indicatorTab]);

  useLayoutEffect(() => {
    if (!visible) return;
    updateIndicatorRect();
  }, [visible, updateIndicatorRect, activeTab, compilerStatus?.unreadDone]);

  useEffect(() => {
    if (!visible) return;
    const onResize = () => updateIndicatorRect();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [visible, updateIndicatorRect]);

  // Measure vector between window frame center and taskbar button center for C (leave/enter)
  const isTabLeaving =
    snapshot.kind === 'tab-switch' && snapshot.phase === 'leaving';
  const isTabEntering =
    snapshot.kind === 'tab-switch' && snapshot.phase === 'entering';
  const isBootEntering =
    snapshot.kind === 'home-to-monitor' && snapshot.phase === 'entering';
  const isMonitorLeaving =
    snapshot.kind === 'monitor-to-home' && snapshot.phase === 'leaving';

  useLayoutEffect(() => {
    if (!isTabLeaving && !isTabEntering) return;
    const winEl = windowRef.current;
    const anchorTab = isTabLeaving
      ? (snapshot.fromRoute as MonitorViewTab)
      : (snapshot.targetRoute as MonitorViewTab);
    const btnEl = taskbarBtnRefs.current[anchorTab];
    if (!winEl || !btnEl) {
      setFrameVector({ dx: 0, dy: 240 });
      return;
    }
    const winBox = winEl.getBoundingClientRect();
    const btnBox = btnEl.getBoundingClientRect();
    const dx = Math.round(
      btnBox.left + btnBox.width / 2 - (winBox.left + winBox.width / 2),
    );
    const dy = Math.round(
      btnBox.top + btnBox.height / 2 - (winBox.top + winBox.height / 2),
    );
    setFrameVector({ dx, dy });
  }, [isTabLeaving, isTabEntering, snapshot.fromRoute, snapshot.targetRoute]);

  // Trigger PixelDissolve overlay on tab-switch entering phase
  useEffect(() => {
    if (isTabEntering && !snapshot.reducedMotion) {
      setContentDissolveKey(snapshot.transitionId);
    } else if (snapshot.phase === 'idle' && snapshot.reducedMotion) {
      setContentDissolveKey(null);
    }
  }, [isTabEntering, snapshot.transitionId, snapshot.reducedMotion, snapshot.phase]);

  // Move keyboard/screen-reader focus to new window title heading after transition settles
  const lastFocusedRouteRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    if (snapshot.phase === 'idle' && snapshot.currentRoute !== 'office') {
      const key = `${snapshot.currentRoute}:${snapshot.transitionId}`;
      if (lastFocusedRouteRef.current !== key) {
        lastFocusedRouteRef.current = key;
        titleHeadingRef.current?.focus({ preventScroll: true });
      }
    }
  }, [visible, snapshot.phase, snapshot.currentRoute, snapshot.transitionId]);

  const displayedTitleTab: MonitorViewTab =
    isTabEntering && snapshot.targetRoute !== 'office'
      ? snapshot.targetRoute
      : activeTab;
  const meta = APP_WINDOW_META[displayedTitleTab];

  const shellTab: MonitorViewTab = isTabLeaving
    ? ((snapshot.fromRoute === 'office'
        ? activeTab
        : snapshot.fromRoute) as MonitorViewTab)
    : ((snapshot.targetRoute === 'office'
        ? activeTab
        : snapshot.targetRoute) as MonitorViewTab);
  const shellMeta = APP_WINDOW_META[shellTab];

  const dissolveDurationMs = scaleDuration(
    TRANSITION_DURATIONS.dissolveMs,
    snapshot.speedMultiplier,
  );
  const loaderDurationMs = scaleDuration(
    TRANSITION_DURATIONS.titlebarLoaderMs,
    snapshot.speedMultiplier,
  );
  const indicatorDurationMs = snapshot.reducedMotion
    ? 0
    : scaleDuration(
        TRANSITION_DURATIONS.taskbarIndicatorMs,
        snapshot.speedMultiplier,
      );

  const isTransitioning = snapshot.phase !== 'idle';

  return (
    <div
      ref={containerRef}
      aria-hidden={!visible}
      className="min-h-screen w-full bg-[#83E7FF] px-1.5 py-2 md:px-5 md:py-4"
      style={
        visible
          ? undefined
          : {
              position: 'fixed',
              inset: 0,
              visibility: 'hidden',
              pointerEvents: 'none',
              zIndex: -10,
            }
      }
    >
      <div className="mx-auto flex max-w-[1380px] flex-col items-center">
        {/* MONITOR BEZEL (Night Skies #000181; thin on <720px, thick on desktop) */}
        <div className="w-full border-4 border-[#000181] bg-[#000181] p-1.5 shadow-[8px_8px_0_#000181] md:p-4">
          {/* SCREEN GLASS / MINI-OS DESKTOP */}
          <div className="os-desktop-wallpaper relative flex flex-col border-2 border-[#FAF8F5]/30">
            {/* Desktop workspace area with FIXED window height (zero layout shift across tabs) */}
            <div className="relative flex flex-1 flex-col p-1.5 sm:p-3 md:p-4">
              <section
                ref={windowRef}
                aria-label={meta.title}
                className={`relative flex h-[calc(100vh-175px)] min-h-[520px] flex-col border-2 border-[#000181] bg-[#FAF8F5] shadow-[4px_4px_0_#000181] md:h-[calc(100vh-215px)] ${
                  isBootEntering ? 'monitor-window-boot' : ''
                }`}
                style={
                  isBootEntering
                    ? ({
                        '--tx-duration': `${snapshot.phaseDurationMs}ms`,
                      } as CSSProperties)
                    : undefined
                }
              >
                {/* WINDOW TITLE BAR (colored by tab + 4-cell loading bar on C) */}
                <header
                  className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] px-2.5 py-1.5 sm:px-3"
                  style={{ backgroundColor: meta.barBg, color: meta.barFg }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <PixelIcon name={meta.icon} size={16} />
                    <h1
                      ref={titleHeadingRef}
                      tabIndex={-1}
                      className="truncate font-pixel text-sm font-bold focus:outline-none sm:text-base"
                    >
                      {meta.title}
                    </h1>

                    {/* C: 4-cell stepped loading bar (~200ms) during tab switch */}
                    {(isTabEntering || isBootEntering) &&
                      !snapshot.reducedMotion && (
                        <div
                          key={`loader-${snapshot.transitionId}`}
                          aria-hidden="true"
                          data-testid="titlebar-loader-4"
                          className="ml-1 inline-flex items-center border-2 border-[#000181] bg-[#FAF8F5] p-0.5"
                        >
                          <div
                            className="titlebar-loader-4 grid grid-cols-4 gap-0.5"
                            style={
                              {
                                '--tx-loader-duration': `${loaderDurationMs}ms`,
                              } as CSSProperties
                            }
                          >
                            <span className="h-2.5 w-2.5 bg-[#000181]" />
                            <span className="h-2.5 w-2.5 bg-[#000181]" />
                            <span className="h-2.5 w-2.5 bg-[#000181]" />
                            <span className="h-2.5 w-2.5 bg-[#000181]" />
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Window controls: decorative Min/Max + working "Ra khỏi máy" & ✕ */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onExitMonitor}
                      aria-label="Ra khỏi máy"
                      title="Ra khỏi máy (Esc)"
                      className="font-pixel inline-flex items-center gap-1 border-2 border-[#000181] bg-[#FAF8F5] px-2 py-0.5 text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
                    >
                      <PixelIcon name="logout" size={16} />
                      <span className="hidden sm:inline">Ra khỏi máy</span>
                    </button>

                    {/* Decorative minimize */}
                    <span
                      aria-hidden="true"
                      className="hidden h-7 w-7 items-center justify-center border-2 border-[#000181] bg-[#FAF8F5] font-pixel text-sm font-bold text-[#000181] sm:inline-flex"
                    >
                      _
                    </span>
                    {/* Decorative maximize */}
                    <span
                      aria-hidden="true"
                      className="hidden h-7 w-7 items-center justify-center border-2 border-[#000181] bg-[#FAF8F5] font-pixel text-xs font-bold text-[#000181] sm:inline-flex"
                    >
                      □
                    </span>
                    {/* Working close button -> return to office */}
                    <button
                      type="button"
                      onClick={onExitMonitor}
                      aria-label="Đóng cửa sổ và ra khỏi máy"
                      title="Ra khỏi máy (Esc)"
                      className="inline-flex h-7 w-7 items-center justify-center border-2 border-[#000181] bg-[#E5174F] text-[#FAF8F5] hover:bg-[#000181] cursor-pointer"
                    >
                      <PixelIcon name="x" size={16} />
                    </button>
                  </div>
                </header>

                {/* APP BODY: Persistent mounted tabs (NO transform on inner content!) */}
                <div className="relative flex-1 overflow-hidden bg-[#FAF8F5]">
                  <PersistentTabPane
                    tabId="learn"
                    active={activeTab === 'learn'}
                  >
                    {panels.learn}
                  </PersistentTabPane>
                  <PersistentTabPane
                    tabId="practice"
                    active={activeTab === 'practice'}
                  >
                    {panels.practice}
                  </PersistentTabPane>
                  <PersistentTabPane
                    tabId="compiler"
                    active={activeTab === 'compiler'}
                  >
                    {panels.compiler}
                  </PersistentTabPane>
                  <PersistentTabPane
                    tabId="ui-kit"
                    active={activeTab === 'ui-kit'}
                  >
                    {panels['ui-kit']}
                  </PersistentTabPane>

                  {/* A: Boot PixelDissolve reveal */}
                  {isBootEntering && !snapshot.reducedMotion && (
                    <PixelDissolve
                      key={`boot-${snapshot.transitionId}`}
                      mode="in"
                      durationMs={dissolveDurationMs}
                      onComplete={() =>
                        notifyAnimationEnd('entering', snapshot.transitionId)
                      }
                    />
                  )}

                  {/* B: Leave Monitor PixelDissolve mask out */}
                  {isMonitorLeaving && !snapshot.reducedMotion && (
                    <PixelDissolve
                      key={`exit-${snapshot.transitionId}`}
                      mode="out"
                      durationMs={snapshot.phaseDurationMs}
                      onComplete={() =>
                        notifyAnimationEnd('leaving', snapshot.transitionId)
                      }
                    />
                  )}

                  {/* C: Reveal crisp unscaled tab content via PixelDissolve */}
                  {contentDissolveKey !== null &&
                    !isBootEntering &&
                    !isMonitorLeaving &&
                    !snapshot.reducedMotion && (
                      <PixelDissolve
                        key={`tab-dissolve-${contentDissolveKey}`}
                        mode="in"
                        durationMs={dissolveDurationMs}
                        onComplete={() => setContentDissolveKey(null)}
                      />
                    )}
                </div>

                {/* C: Lightweight animated Window Frame Shell (ONLY frame animates, never content!) */}
                {(isTabLeaving || isTabEntering) && !snapshot.reducedMotion && (
                  <div
                    key={`shell-${snapshot.phase}-${snapshot.transitionId}`}
                    aria-hidden="true"
                    data-testid={`window-frame-${snapshot.phase}`}
                    className={`pointer-events-none absolute inset-0 z-40 flex flex-col border-4 border-[#000181] bg-[#FAF8F5] shadow-[6px_6px_0_#000181] ${
                      isTabLeaving
                        ? 'window-shrink-to-taskbar'
                        : 'window-expand-from-taskbar'
                    }`}
                    style={
                      {
                        '--tx-dx': `${frameVector.dx}px`,
                        '--tx-dy': `${frameVector.dy}px`,
                        '--tx-duration': `${snapshot.phaseDurationMs}ms`,
                      } as CSSProperties
                    }
                    onAnimationEnd={(e) => {
                      if (e.target !== e.currentTarget) return;
                      notifyAnimationEnd(
                        isTabLeaving ? 'leaving' : 'entering',
                        snapshot.transitionId,
                      );
                    }}
                  >
                    <div
                      className="flex items-center gap-2 border-b-2 border-[#000181] px-3 py-1.5"
                      style={{
                        backgroundColor: shellMeta.barBg,
                        color: shellMeta.barFg,
                      }}
                    >
                      <PixelIcon name={shellMeta.icon} size={16} />
                      <span className="font-pixel text-sm font-bold">
                        {shellMeta.title}
                      </span>
                    </div>
                    <div className="flex-1 border-2 border-dashed border-[#000181]/25 m-3 bg-[#FAF8F5]" />
                  </div>
                )}
              </section>
            </div>

            {/* BOTTOM TASKBAR (Night Skies #000181) */}
            <footer className="relative flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#FAF8F5]/30 bg-[#000181] px-2 py-1.5 text-[#FAF8F5] sm:px-3">
              {/* Start Menu Popup */}
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Menu hệ thống"
                  className="absolute bottom-full left-2 z-50 mb-1.5 w-64 border-2 border-[#000181] bg-[#FAF8F5] p-2 text-[#000181] shadow-[4px_4px_0_#000181]"
                >
                  <div className="mb-1.5 border-b-2 border-[#000181] pb-1 font-pixel text-sm font-bold text-[#000181]">
                    Menu VanPhongOS
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onExitMonitor();
                      }}
                      className="flex w-full items-center gap-2 border border-transparent px-2.5 py-1.5 text-left font-pixel text-sm font-semibold hover:border-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
                    >
                      <PixelIcon name="logout" size={16} />
                      <span>Về văn phòng (Esc)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenSettings();
                      }}
                      className="flex w-full items-center gap-2 border border-transparent px-2.5 py-1.5 text-left font-pixel text-sm font-semibold hover:border-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
                    >
                      <PixelIcon name="gear" size={16} />
                      <span>Xuất / Nhập tiến độ</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleSound}
                      className="flex w-full items-center justify-between gap-2 border border-transparent px-2.5 py-1.5 text-left font-pixel text-sm font-semibold hover:border-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <PixelIcon
                          name={soundEnabled ? 'volume' : 'volumeOff'}
                          size={16}
                        />
                        <span>Âm thanh</span>
                      </span>
                      <span className="border border-[#000181] bg-[#83E7FF] px-1.5 py-0.5 text-xs">
                        {soundEnabled ? 'Bật' : 'Tắt'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectTab('ui-kit');
                      }}
                      className="flex w-full items-center gap-2 border border-transparent px-2.5 py-1.5 text-left font-pixel text-sm font-semibold hover:border-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
                    >
                      <PixelIcon name="star" size={16} />
                      <span>Xem UI Kit (#/ui-kit)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Left: Menu + 3 Direct App Switcher Buttons + D Sliding Indicator */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  title="Menu hệ thống (Esc để về văn phòng)"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="font-pixel inline-flex items-center gap-1.5 border-2 border-[#FAF8F5] bg-[#006EE9] px-2.5 py-1 text-sm font-bold text-[#FAF8F5] hover:bg-[#D0FFA4] hover:text-[#000181] cursor-pointer"
                >
                  <PixelIcon name="menu" size={16} />
                  <span>Menu</span>
                </button>

                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-5 w-[2px] bg-[#FAF8F5]/35 sm:inline-block"
                />

                {/* Taskbar buttons track with D sliding active indicator (steps(4), GPU transform) */}
                <div
                  ref={taskbarTrackRef}
                  className="relative flex flex-wrap items-center gap-1.5 pb-1.5"
                >
                  {TASKBAR_APPS.map((app) => {
                    const isActive = indicatorTab === app.id;
                    const isSameInFlight =
                      isTransitioning && snapshot.targetRoute === app.id;
                    const isFlashing =
                      snapshot.reducedMotionFlashRoute === app.id;
                    const shortcutHint = MONITOR_APP_SHORTCUTS[app.id].hint;

                    return (
                      <button
                        key={app.id}
                        ref={(el) => {
                          taskbarBtnRefs.current[app.id] = el;
                        }}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        aria-busy={isSameInFlight || undefined}
                        title={`${app.label} (${shortcutHint})`}
                        onClick={() => {
                          setMenuOpen(false);
                          onSelectTab(app.id);
                        }}
                        className={`font-pixel relative inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-sm font-bold cursor-pointer ${
                          isFlashing ? 'taskbar-reduced-flash' : ''
                        }`}
                        style={{
                          backgroundColor: isActive ? app.activeBg : '#FAF8F5',
                          color: isActive ? app.activeFg : '#000181',
                          borderColor: isActive ? '#FAF8F5' : '#000181',
                        }}
                      >
                        <PixelIcon name={app.icon} size={16} />
                        <span>{app.label}</span>

                        {/* Background Compiler status badge */}
                        {app.id === 'compiler' && compilerStatus?.compiling && (
                          <span
                            aria-label="Compiler đang biên dịch"
                            className="ml-0.5 border border-[#000181] bg-[#83E7FF] px-1 text-[10px] font-bold leading-tight text-[#000181]"
                          >
                            …
                          </span>
                        )}
                        {app.id === 'compiler' &&
                          !compilerStatus?.compiling &&
                          compilerStatus?.unreadDone && (
                            <span
                              data-testid="compiler-taskbar-badge"
                              aria-label={
                                compilerStatus.hasErrors
                                  ? 'Biên dịch xong có lỗi'
                                  : 'Biên dịch hoàn tất'
                              }
                              className={`ml-0.5 border border-[#000181] px-1 text-[10px] font-bold leading-tight ${
                                compilerStatus.hasErrors
                                  ? 'bg-[#E5174F] text-[#FAF8F5]'
                                  : 'bg-[#D0FFA4] text-[#000181]'
                              }`}
                            >
                              {compilerStatus.hasErrors ? '!' : '✓'}
                            </span>
                          )}
                      </button>
                    );
                  })}

                  {/* D: Sliding pixel indicator (GPU transform translateX + scaleX, steps(4)) */}
                  {indicatorRect.visible && (
                    <span
                      aria-hidden="true"
                      data-testid="taskbar-active-indicator"
                      className="pointer-events-none absolute bottom-0 left-0 h-1 origin-left bg-[#D0FFA4]"
                      style={{
                        width: '1px',
                        transform: `translate3d(${indicatorRect.x}px, 0, 0) scaleX(${indicatorRect.width})`,
                        transitionProperty: 'transform',
                        transitionDuration: `${indicatorDurationMs}ms`,
                        transitionTimingFunction: 'steps(4, end)',
                        willChange: isTransitioning ? 'transform' : undefined,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Right: Compact ProgressBar + Live Clock */}
              <div className="flex items-center gap-3">
                <div className="hidden w-36 items-center gap-1.5 bg-[#FAF8F5] px-2 py-0.5 text-[#000181] lg:flex">
                  <div className="w-full">
                    <PixelProgressBar
                      value={completedLessons}
                      max={Math.max(1, totalLessons)}
                      segments={8}
                      compact
                      label="Tiến độ học trên taskbar"
                    />
                  </div>
                </div>

                <div
                  aria-label="Đồng hồ hệ thống"
                  className="font-pixel inline-flex items-center gap-1.5 border-2 border-[#FAF8F5]/50 bg-[#000181] px-2.5 py-1 text-sm font-bold text-[#D0FFA4] tabular-nums"
                >
                  <PixelIcon name="clock" size={16} />
                  <span>{clockText}</span>
                </div>
              </div>
            </footer>
          </div>

          {/* MONITOR BEZEL CHIN: Brand label + Powdered Lime power LED */}
          <div className="mt-2 hidden items-center justify-between px-2 text-[#FAF8F5] md:flex">
            <span className="font-pixel text-xs font-bold text-[#83E7FF]">
              VanPhongMonitor · Model 98
            </span>
            <div className="flex items-center gap-2">
              <span className="font-pixel text-xs text-[#FAF8F5]">Nguồn</span>
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 border border-[#FAF8F5] bg-[#D0FFA4]"
              />
            </div>
          </div>
        </div>

        {/* MONITOR NECK & STAND (Desktop only) */}
        <div
          aria-hidden="true"
          className="hidden flex-col items-center md:flex"
        >
          <div className="h-5 w-24 border-x-4 border-[#000181] bg-[#000181]" />
          <div className="h-4 w-56 border-2 border-[#000181] bg-[#000181] shadow-[4px_4px_0_#006EE9]" />
        </div>
      </div>
    </div>
  );
}
