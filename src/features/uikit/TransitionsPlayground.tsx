import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PixelBadge, PixelButton, PixelIcon } from '../../ui/pixel';
import {
  PixelDissolve,
  TRANSITION_DURATIONS,
  scaleDuration,
  useTransition,
} from '../../ui/transitions';

type DemoScenario = 'idle' | 'A-zoom' | 'A-boot' | 'B-leave' | 'B-zoom' | 'C-leave' | 'C-enter' | 'D-slide';

const DEMO_TABS = [
  { id: 'learn', label: 'Học', bg: '#006EE9', fg: '#FAF8F5', dx: -80 },
  { id: 'practice', label: 'Ôn tập', bg: '#E8A0FF', fg: '#000181', dx: 0 },
  { id: 'compiler', label: 'Compiler', bg: '#D0FFA4', fg: '#000181', dx: 80 },
] as const;

/**
 * Interactive Transitions showcase inside /ui-kit:
 * - Replay buttons for A (Home->Monitor), B (Monitor->Home), C (Tab switch), D (Taskbar indicator)
 * - Global debug speed slider (0.25x - 2.0x)
 * - Simulated prefers-reduced-motion checkbox synced with TransitionController
 */
export function TransitionsPlayground() {
  const {
    snapshot,
    setSpeedMultiplier,
    setSimulatedReducedMotion,
  } = useTransition();

  const [scenario, setScenario] = useState<DemoScenario>('idle');
  const [runKey, setRunKey] = useState(0);
  const [demoTabIdx, setDemoTabIdx] = useState(0);
  const [demoFromIdx, setDemoFromIdx] = useState(0);
  const [flashingIdx, setFlashingIdx] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const speed = snapshot.speedMultiplier;
  const reduced = snapshot.reducedMotion;

  const replayA = () => {
    clearTimer();
    setRunKey((k) => k + 1);
    if (reduced) {
      setScenario('idle');
      setFlashingIdx(demoTabIdx);
      timerRef.current = window.setTimeout(() => setFlashingIdx(null), 90);
      return;
    }
    setScenario('A-zoom');
    const zoomMs = scaleDuration(TRANSITION_DURATIONS.homeToMonitorZoomMs, speed);
    const bootMs = scaleDuration(TRANSITION_DURATIONS.homeToMonitorBootMs, speed);
    timerRef.current = window.setTimeout(() => {
      setScenario('A-boot');
      timerRef.current = window.setTimeout(() => {
        setScenario('idle');
      }, bootMs + 40);
    }, zoomMs);
  };

  const replayB = () => {
    clearTimer();
    setRunKey((k) => k + 1);
    if (reduced) {
      setScenario('idle');
      return;
    }
    setScenario('B-leave');
    const leaveMs = scaleDuration(TRANSITION_DURATIONS.monitorToHomeLeaveMs, speed);
    const zoomOutMs = scaleDuration(TRANSITION_DURATIONS.monitorToHomeZoomMs, speed);
    timerRef.current = window.setTimeout(() => {
      setScenario('B-zoom');
      timerRef.current = window.setTimeout(() => {
        setScenario('idle');
      }, zoomOutMs + 40);
    }, leaveMs);
  };

  const replayC = () => {
    clearTimer();
    const fromIdx = demoTabIdx;
    const nextIdx = (demoTabIdx + 1) % DEMO_TABS.length;
    setDemoFromIdx(fromIdx);
    setRunKey((k) => k + 1);

    if (reduced) {
      setDemoTabIdx(nextIdx);
      setScenario('idle');
      setFlashingIdx(nextIdx);
      timerRef.current = window.setTimeout(() => setFlashingIdx(null), 90);
      return;
    }

    setScenario('C-leave');
    const leaveMs = scaleDuration(TRANSITION_DURATIONS.tabLeaveMs, speed);
    const enterMs = scaleDuration(TRANSITION_DURATIONS.tabEnterMs, speed);
    timerRef.current = window.setTimeout(() => {
      setDemoTabIdx(nextIdx);
      setScenario('C-enter');
      timerRef.current = window.setTimeout(() => {
        setScenario('idle');
      }, enterMs + 40);
    }, leaveMs);
  };

  const replayD = () => {
    clearTimer();
    const nextIdx = (demoTabIdx + 1) % DEMO_TABS.length;
    setDemoTabIdx(nextIdx);
    setRunKey((k) => k + 1);
    if (reduced) {
      setFlashingIdx(nextIdx);
      timerRef.current = window.setTimeout(() => setFlashingIdx(null), 90);
      setScenario('idle');
      return;
    }
    setScenario('D-slide');
    const slideMs = scaleDuration(TRANSITION_DURATIONS.taskbarIndicatorMs, speed);
    timerRef.current = window.setTimeout(() => setScenario('idle'), slideMs + 40);
  };

  const activeTab = DEMO_TABS[demoTabIdx];
  const fromTab = DEMO_TABS[demoFromIdx];

  const zoomInMs = scaleDuration(TRANSITION_DURATIONS.homeToMonitorZoomMs, speed);
  const bootMs = scaleDuration(TRANSITION_DURATIONS.homeToMonitorBootMs, speed);
  const leaveHomeMs = scaleDuration(TRANSITION_DURATIONS.monitorToHomeLeaveMs, speed);
  const zoomOutMs = scaleDuration(TRANSITION_DURATIONS.monitorToHomeZoomMs, speed);
  const tabLeaveMs = scaleDuration(TRANSITION_DURATIONS.tabLeaveMs, speed);
  const tabEnterMs = scaleDuration(TRANSITION_DURATIONS.tabEnterMs, speed);
  const dissolveMs = scaleDuration(TRANSITION_DURATIONS.dissolveMs, speed);
  const loaderMs = scaleDuration(TRANSITION_DURATIONS.titlebarLoaderMs, speed);
  const indicatorMs = reduced
    ? 0
    : scaleDuration(TRANSITION_DURATIONS.taskbarIndicatorMs, speed);

  const isOfficeStage = scenario === 'A-zoom' || scenario === 'B-zoom';

  return (
    <section
      aria-label="Transitions Playground"
      className="border-2 border-[#000181] bg-[#FAF8F5] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] pb-2">
        <h2 className="font-pixel text-lg font-bold text-[#000181]">
          Transitions — Hệ thống chuyển cảnh Pixel (A / B / C / D)
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <PixelBadge tone="blue">steps() GPU only</PixelBadge>
          <PixelBadge tone="lime">Tốc độ: {speed.toFixed(2)}×</PixelBadge>
        </div>
      </div>

      {/* Controls: Replay A, B, C, D + Speed slider + Simulated reduced-motion */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 border-2 border-[#000181] bg-[#FAF8F5] p-3.5">
          <p className="font-pixel text-sm font-bold text-[#000181]">
            Phát lại từng kiểu chuyển:
          </p>
          <div className="flex flex-wrap gap-2">
            <PixelButton variant="primary" size="sm" onClick={replayA}>
              Phát A (Home → Máy)
            </PixelButton>
            <PixelButton variant="secondary" size="sm" onClick={replayB}>
              Phát B (Máy → Home)
            </PixelButton>
            <PixelButton variant="secondary" size="sm" onClick={replayC}>
              Phát C (Đổi tab)
            </PixelButton>
            <PixelButton variant="secondary" size="sm" onClick={replayD}>
              Phát D (Chỉ báo taskbar)
            </PixelButton>
          </div>
          <p className="text-xs text-[#000181]">
            Phím tắt thật toàn app: <code>Alt+1/2/3</code> đổi tab,{' '}
            <code>Esc</code> về Home, <code>Space</code> hoặc bấm bất kỳ đâu để bỏ qua zoom A.
          </p>
        </div>

        <div className="space-y-3 border-2 border-[#000181] bg-[#FAF8F5] p-3.5">
          <label className="block space-y-1">
            <div className="flex items-center justify-between font-pixel text-sm font-bold text-[#000181]">
              <span>Hệ số tốc độ debug (0.25× – 2×)</span>
              <span className="font-mono text-xs text-[#006EE9]">
                {speed.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={2}
              step={0.25}
              value={speed}
              onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
              aria-label="Hệ số tốc độ animation"
              className="w-full accent-[#006EE9] cursor-pointer"
            />
            <div className="flex justify-between font-mono text-[11px] text-[#000181]">
              <span>0.25× (chậm)</span>
              <span>1.00× (chuẩn)</span>
              <span>2.00× (nhanh)</span>
            </div>
          </label>

          <label className="flex items-center gap-2.5 border-t-2 border-[#000181] pt-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={snapshot.simulatedReducedMotion}
              onChange={(e) => setSimulatedReducedMotion(e.target.checked)}
              className="h-4 w-4 accent-[#006EE9]"
            />
            <span className="font-pixel text-sm font-bold text-[#000181]">
              Giả lập prefers-reduced-motion (đổi tức thì + nháy taskbar 1 khung)
            </span>
          </label>
        </div>
      </div>

      {/* Live Mini-Stage Preview */}
      <div className="overflow-hidden border-4 border-[#000181] bg-[#000181] p-2">
        <div className="os-desktop-wallpaper relative flex h-60 flex-col justify-between overflow-hidden border-2 border-[#FAF8F5]/30 p-2.5">
          {isOfficeStage ? (
            /* Mini Office zoom stage for A & B */
            <div
              key={`office-${scenario}-${runKey}`}
              className={`flex flex-1 flex-col justify-between border-2 border-[#000181] bg-[#83E7FF] p-3 ${
                scenario === 'A-zoom' ? 'office-zoom-in' : 'office-zoom-out'
              }`}
              style={
                {
                  transformOrigin: '50% 60%',
                  '--tx-duration': `${scenario === 'A-zoom' ? zoomInMs : zoomOutMs}ms`,
                } as CSSProperties
              }
            >
              <div className="flex justify-between">
                <span className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-0.5 font-pixel text-xs font-bold">
                  Cửa sổ văn phòng
                </span>
                <span className="border-2 border-[#000181] bg-[#D0FFA4] px-2 py-0.5 font-pixel text-xs font-bold">
                  Bảng tiến độ
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t-2 border-[#000181] bg-[#E8A0FF] p-2 text-center font-pixel text-xs font-bold">
                <span className="border-2 border-[#000181] bg-[#FAF8F5] py-1">Học</span>
                <span className="border-2 border-[#000181] bg-[#D0FFA4] py-1">Ôn tập</span>
                <span className="border-2 border-[#000181] bg-[#FAF8F5] py-1">Compiler</span>
              </div>
            </div>
          ) : (
            /* Mini Monitor Window stage for A-boot, B-leave, C, D */
            <div
              className={`relative flex flex-1 flex-col border-2 border-[#000181] bg-[#FAF8F5] shadow-[3px_3px_0_#000181] ${
                scenario === 'A-boot' ? 'monitor-window-boot' : ''
              }`}
              style={
                scenario === 'A-boot'
                  ? ({ '--tx-duration': `${bootMs}ms` } as CSSProperties)
                  : undefined
              }
            >
              <div
                className="flex items-center justify-between border-b-2 border-[#000181] px-2.5 py-1 font-pixel text-xs font-bold"
                style={{ backgroundColor: activeTab.bg, color: activeTab.fg }}
              >
                <div className="flex items-center gap-2">
                  <span>Cửa sổ: {activeTab.label}</span>
                  {(scenario === 'C-enter' || scenario === 'A-boot') && !reduced && (
                    <div
                      key={`demo-loader-${runKey}`}
                      className="inline-flex border border-[#000181] bg-[#FAF8F5] p-0.5"
                    >
                      <div
                        className="titlebar-loader-4 grid grid-cols-4 gap-0.5"
                        style={
                          { '--tx-loader-duration': `${loaderMs}ms` } as CSSProperties
                        }
                      >
                        <span className="h-2 w-2 bg-[#000181]" />
                        <span className="h-2 w-2 bg-[#000181]" />
                        <span className="h-2 w-2 bg-[#000181]" />
                        <span className="h-2 w-2 bg-[#000181]" />
                      </div>
                    </div>
                  )}
                </div>
                <span>_ □ ✕</span>
              </div>

              <div className="relative flex flex-1 items-center justify-center p-3 text-center">
                <p className="font-mono text-sm text-[#000181]">
                  Nội dung tĩnh 1:1 ({activeTab.label}) — không bị scale/mờ khi chuyển tab
                </p>

                {scenario === 'A-boot' && !reduced && (
                  <PixelDissolve
                    key={`demo-a-boot-${runKey}`}
                    mode="in"
                    durationMs={dissolveMs}
                  />
                )}
                {scenario === 'B-leave' && !reduced && (
                  <PixelDissolve
                    key={`demo-b-leave-${runKey}`}
                    mode="out"
                    durationMs={leaveHomeMs}
                  />
                )}
                {scenario === 'C-enter' && !reduced && (
                  <PixelDissolve
                    key={`demo-c-enter-${runKey}`}
                    mode="in"
                    durationMs={dissolveMs}
                  />
                )}
              </div>

              {/* Animated Frame Shell for C */}
              {(scenario === 'C-leave' || scenario === 'C-enter') && !reduced && (
                <div
                  key={`demo-shell-${scenario}-${runKey}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-40 border-4 border-[#000181] bg-[#FAF8F5] ${
                    scenario === 'C-leave'
                      ? 'window-shrink-to-taskbar'
                      : 'window-expand-from-taskbar'
                  }`}
                  style={
                    {
                      '--tx-dx': `${scenario === 'C-leave' ? fromTab.dx : activeTab.dx}px`,
                      '--tx-dy': '105px',
                      '--tx-duration': `${scenario === 'C-leave' ? tabLeaveMs : tabEnterMs}ms`,
                    } as CSSProperties
                  }
                >
                  <div
                    className="border-b-2 border-[#000181] px-2 py-0.5 font-pixel text-xs font-bold"
                    style={{
                      backgroundColor:
                        scenario === 'C-leave' ? fromTab.bg : activeTab.bg,
                      color: scenario === 'C-leave' ? fromTab.fg : activeTab.fg,
                    }}
                  >
                    {scenario === 'C-leave' ? fromTab.label : activeTab.label}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mini Taskbar with D Sliding Indicator */}
          <div className="mt-2 flex items-center justify-between bg-[#000181] px-2 py-1 text-[#FAF8F5]">
            <div className="relative flex items-center gap-2 pb-1">
              {DEMO_TABS.map((t, idx) => {
                const isActive = idx === demoTabIdx;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setDemoTabIdx(idx);
                      if (reduced) {
                        setFlashingIdx(idx);
                        clearTimer();
                        timerRef.current = window.setTimeout(
                          () => setFlashingIdx(null),
                          90,
                        );
                      }
                    }}
                    className={`w-20 border-2 px-2 py-0.5 text-center font-pixel text-xs font-bold cursor-pointer ${
                      flashingIdx === idx ? 'taskbar-reduced-flash' : ''
                    }`}
                    style={{
                      backgroundColor: isActive ? t.bg : '#FAF8F5',
                      color: isActive ? t.fg : '#000181',
                      borderColor: isActive ? '#FAF8F5' : '#000181',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}

              {/* D: GPU transform sliding indicator (steps(4)) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 h-1 w-20 bg-[#D0FFA4]"
                style={{
                  transform: `translate3d(${demoTabIdx * 88}px, 0, 0)`,
                  transitionProperty: 'transform',
                  transitionDuration: `${indicatorMs}ms`,
                  transitionTimingFunction: 'steps(4, end)',
                }}
              />
            </div>

            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#D0FFA4]">
              <PixelIcon name="clock" size={16} />
              <span>{scenario}</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
