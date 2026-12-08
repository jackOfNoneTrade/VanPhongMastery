import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PixelIcon } from './PixelIcon';
import { PixelBadge, PixelButton, PixelProgressBar } from './PixelPrimitives';
import {
  TRANSITION_DURATIONS,
  scaleDuration,
  useTransition,
} from '../transitions';

export type MonitorAppId = 'learn' | 'practice' | 'compiler';

export interface OfficeSummaryStats {
  completedLessons: number;
  totalLessons: number;
  bestWpm: number;
  practicedItems: number;
  totalPracticeItems: number;
}

interface OfficeSceneProps {
  stats: OfficeSummaryStats;
  /** Non-null when returning from a monitor to position employee at that desk. */
  returningFrom?: MonitorAppId | null;
  onEnterApp: (app: MonitorAppId) => void;
  onOpenUiKit: () => void;
  onOpenSettings: () => void;
}

interface DeskConfig {
  id: MonitorAppId;
  name: string;
  subtitle: string;
  ariaLabel: string;
  workerOffsetPercent: number;
  zoomOrigin: string;
  accentHex: string;
}

const DESKS: readonly DeskConfig[] = [
  {
    id: 'learn',
    name: 'Học',
    subtitle: 'Trình xem tài liệu L1–L6',
    ariaLabel: 'Đi tới bàn Học và mở máy tính học LaTeX',
    workerOffsetPercent: -30,
    zoomOrigin: '20% 60%',
    accentHex: '#006EE9',
  },
  {
    id: 'practice',
    name: 'Ôn tập',
    subtitle: 'Luyện gõ công thức WPM',
    ariaLabel: 'Đi tới bàn Ôn tập và mở ứng dụng luyện gõ LaTeX',
    workerOffsetPercent: 0,
    zoomOrigin: '50% 60%',
    accentHex: '#E8A0FF',
  },
  {
    id: 'compiler',
    name: 'Compiler',
    subtitle: 'IDE biên dịch LaTeX',
    ariaLabel: 'Đi tới bàn Compiler và mở trình biên dịch LaTeX',
    workerOffsetPercent: 30,
    zoomOrigin: '80% 60%',
    accentHex: '#D0FFA4',
  },
];

/**
 * Pure SVG pixel workstation illustration (desk, monitor, chair, and desk-specific prop).
 * Uses strictly the 6 office palette colors with integer pixel grid coordinates.
 */
function DeskIllustration({
  deskId,
  lit,
}: {
  deskId: MonitorAppId;
  lit: boolean;
}) {
  const screenFill = lit ? '#D0FFA4' : '#FAF8F5';

  return (
    <svg
      viewBox="0 0 96 68"
      width="192"
      height="136"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pixel-art mx-auto block"
    >
      {/* Desk-specific prop beside/on desk */}
      {deskId === 'learn' && (
        /* Bookshelf next to Learn desk */
        <g>
          <rect x="2" y="10" width="22" height="54" fill="#000181" />
          <rect x="4" y="12" width="18" height="14" fill="#FAF8F5" />
          <rect x="6" y="16" width="4" height="10" fill="#006EE9" />
          <rect x="11" y="14" width="4" height="12" fill="#E8A0FF" />
          <rect x="16" y="17" width="4" height="9" fill="#D0FFA4" />
          <rect x="4" y="28" width="18" height="14" fill="#FAF8F5" />
          <rect x="6" y="31" width="5" height="11" fill="#D0FFA4" />
          <rect x="12" y="33" width="4" height="9" fill="#006EE9" />
          <rect x="17" y="30" width="3" height="12" fill="#83E7FF" />
          <rect x="4" y="44" width="18" height="16" fill="#FAF8F5" />
          <rect x="6" y="48" width="14" height="4" fill="#E8A0FF" />
          <rect x="6" y="54" width="10" height="4" fill="#006EE9" />
        </g>
      )}

      {deskId === 'practice' && (
        /* Stopwatch on left edge of Practice desk */
        <g>
          <rect x="8" y="22" width="12" height="2" fill="#000181" />
          <rect x="12" y="20" width="4" height="2" fill="#000181" />
          <rect x="6" y="24" width="16" height="14" fill="#000181" />
          <rect x="8" y="26" width="12" height="10" fill="#FAF8F5" />
          <rect x="13" y="28" width="2" height="4" fill="#000181" />
          <rect x="15" y="31" width="3" height="2" fill="#E5174F" />
        </g>
      )}

      {deskId === 'compiler' && (
        /* Pixel printer on right edge of Compiler desk */
        <g>
          <rect x="74" y="20" width="14" height="6" fill="#FAF8F5" />
          <rect x="76" y="22" width="10" height="1" fill="#000181" />
          <rect x="76" y="24" width="7" height="1" fill="#000181" />
          <rect x="70" y="26" width="22" height="12" fill="#000181" />
          <rect x="72" y="28" width="4" height="2" fill="#D0FFA4" />
          <rect x="73" y="34" width="16" height="4" fill="#FAF8F5" />
        </g>
      )}

      {/* Monitor bezel (Night Skies) */}
      <rect x="30" y="8" width="36" height="24" fill="#000181" />
      {/* Monitor screen (lights up Powdered Lime on hover/focus) */}
      <rect x="33" y="11" width="30" height="16" fill={screenFill} />
      {/* Tiny pixel content lines on screen */}
      <rect x="36" y="14" width="14" height="2" fill="#000181" />
      <rect x="36" y="18" width="22" height="2" fill="#006EE9" />
      <rect x="36" y="22" width="16" height="2" fill="#000181" />
      {/* Power LED */}
      <rect x="61" y="29" width="2" height="2" fill="#D0FFA4" />
      {/* Monitor stand */}
      <rect x="44" y="32" width="8" height="4" fill="#000181" />
      <rect x="38" y="36" width="20" height="2" fill="#000181" />

      {/* Mechanical keyboard on desk */}
      <rect x="32" y="38" width="30" height="3" fill="#000181" />
      <rect x="34" y="39" width="26" height="1" fill={deskId === 'practice' ? '#D0FFA4' : '#FAF8F5'} />

      {/* Desk top & legs (Night Skies) */}
      <rect x="24" y="40" width="66" height="5" fill="#000181" />
      <rect x="26" y="45" width="5" height="19" fill="#000181" />
      <rect x="83" y="45" width="5" height="19" fill="#000181" />
      {/* Desk front panel highlight */}
      <rect x="31" y="45" width="52" height="3" fill="#006EE9" />

      {/* Blue Raspberry office chair in front of desk */}
      <rect x="40" y="44" width="18" height="10" fill="#006EE9" />
      <rect x="40" y="44" width="18" height="2" fill="#000181" />
      <rect x="40" y="52" width="18" height="2" fill="#000181" />
      <rect x="38" y="54" width="22" height="4" fill="#006EE9" />
      <rect x="38" y="54" width="22" height="1" fill="#000181" />
      <rect x="47" y="58" width="4" height="5" fill="#000181" />
      <rect x="41" y="63" width="16" height="2" fill="#000181" />
    </svg>
  );
}

/**
 * Cute 16x24 pixel office worker sprite (idle breathing or walking steps).
 */
function PixelEmployeeSprite({ walking }: { walking: boolean }) {
  return (
    <svg
      viewBox="0 0 16 24"
      width="48"
      height="72"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pixel-art block ${walking ? 'pixel-worker-walk' : 'pixel-worker-idle'}`}
    >
      {/* Hair (Night Skies) */}
      <rect x="4" y="1" width="8" height="3" fill="#000181" />
      <rect x="3" y="3" width="2" height="3" fill="#000181" />
      {/* Face (Paper) */}
      <rect x="5" y="4" width="7" height="5" fill="#FAF8F5" />
      {/* Eyes */}
      <rect x="6" y="6" width="1" height="2" fill="#000181" />
      <rect x="10" y="6" width="1" height="2" fill="#000181" />
      {/* Shirt (Blue Raspberry) + tie (Lime) */}
      <rect x="3" y="9" width="10" height="7" fill="#006EE9" />
      <rect x="7" y="9" width="2" height="5" fill="#D0FFA4" />
      {/* Arms */}
      <rect x="2" y="10" width="1" height="5" fill="#000181" />
      <rect x="13" y="10" width="1" height="5" fill="#000181" />
      {/* Pants (Night Skies) */}
      <rect x="4" y="16" width="3" height="5" fill="#000181" />
      <rect x="9" y="16" width="3" height="5" fill="#000181" />
      {/* Shoes */}
      <rect x="3" y="21" width="4" height="2" fill="#000181" />
      <rect x="9" y="21" width="4" height="2" fill="#000181" />
    </svg>
  );
}

/**
 * Side-view Pixel Office Home scene:
 * - Sunny Skies wall + sky/cloud window + progress whiteboard + potted Lime plant + coffee machine
 * - Violet carpet floor with 3 interactive pixel desks (Học / Ôn tập / Compiler)
 * - Idle pixel worker who walks to clicked desk before 600ms steps(8) zoom into MonitorView
 * - Click anywhere or press Space while walking/zooming to skip straight into MonitorView
 * - Mobile (<720px): scrollable vertical list of 3 desk cards
 */
export function OfficeScene({
  stats,
  returningFrom = null,
  onEnterApp,
  onOpenUiKit,
  onOpenSettings,
}: OfficeSceneProps) {
  const { snapshot, notifyAnimationEnd, skipToEnd } = useTransition();
  const [hoveredDesk, setHoveredDesk] = useState<MonitorAppId | null>(null);
  const [workerDesk, setWorkerDesk] = useState<MonitorAppId>(
    returningFrom ?? 'learn',
  );
  const [walkingToDesk, setWalkingToDesk] = useState<MonitorAppId | null>(null);
  const walkTimerRef = useRef<number | null>(null);
  const officeHeadingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (returningFrom) {
      setWorkerDesk(returningFrom);
    }
  }, [returningFrom]);

  // Focus office title heading when returning to Home
  useEffect(() => {
    if (snapshot.phase === 'idle' && snapshot.currentRoute === 'office' && returningFrom) {
      officeHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [snapshot.phase, snapshot.currentRoute, returningFrom]);

  useEffect(() => {
    return () => {
      if (walkTimerRef.current !== null) {
        window.clearTimeout(walkTimerRef.current);
      }
    };
  }, []);

  // Allow Space to skip worker walk immediately too
  useEffect(() => {
    if (!walkingToDesk) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (walkTimerRef.current !== null) {
          window.clearTimeout(walkTimerRef.current);
          walkTimerRef.current = null;
        }
        const dest = walkingToDesk;
        setWalkingToDesk(null);
        onEnterApp(dest);
        skipToEnd();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walkingToDesk, onEnterApp, skipToEnd]);

  const isZoomingIn =
    snapshot.kind === 'home-to-monitor' && snapshot.phase === 'leaving';
  const isZoomingOut =
    snapshot.kind === 'monitor-to-home' && snapshot.phase === 'entering';

  const zoomDeskId: MonitorAppId =
    isZoomingIn &&
    (snapshot.targetRoute === 'learn' ||
      snapshot.targetRoute === 'practice' ||
      snapshot.targetRoute === 'compiler')
      ? snapshot.targetRoute
      : isZoomingOut &&
          (snapshot.fromRoute === 'learn' ||
            snapshot.fromRoute === 'practice' ||
            snapshot.fromRoute === 'compiler')
        ? snapshot.fromRoute
        : returningFrom ?? workerDesk;

  const handleSelectDesk = (deskId: MonitorAppId) => {
    if (isZoomingIn || walkingToDesk) return;

    if (snapshot.reducedMotion) {
      setWorkerDesk(deskId);
      onEnterApp(deskId);
      return;
    }

    const needsWalk = workerDesk !== deskId;
    setWorkerDesk(deskId);

    if (needsWalk) {
      setWalkingToDesk(deskId);
      const walkMs = scaleDuration(
        TRANSITION_DURATIONS.workerWalkMs,
        snapshot.speedMultiplier,
      );
      walkTimerRef.current = window.setTimeout(() => {
        walkTimerRef.current = null;
        setWalkingToDesk(null);
        onEnterApp(deskId);
      }, walkMs);
    } else {
      onEnterApp(deskId);
    }
  };

  // Click anywhere during walk or zoom-in to skip immediately into monitor
  const handleSkipClick = () => {
    if (walkingToDesk) {
      if (walkTimerRef.current !== null) {
        window.clearTimeout(walkTimerRef.current);
        walkTimerRef.current = null;
      }
      const dest = walkingToDesk;
      setWalkingToDesk(null);
      onEnterApp(dest);
      skipToEnd();
      return;
    }
    if (isZoomingIn) {
      skipToEnd();
    }
  };

  const activeWorkerConfig =
    DESKS.find((d) => d.id === workerDesk) ?? DESKS[0];
  const zoomTargetConfig =
    DESKS.find((d) => d.id === zoomDeskId) ?? DESKS[0];
  const walkMs = scaleDuration(
    TRANSITION_DURATIONS.workerWalkMs,
    snapshot.speedMultiplier,
  );
  const zoomStyle = {
    transformOrigin: zoomTargetConfig.zoomOrigin,
    '--tx-duration': `${snapshot.phaseDurationMs}ms`,
  } as CSSProperties;

  return (
    <div
      className="min-h-screen w-full overflow-x-clip bg-[#83E7FF] text-[#000181]"
      onClickCapture={isZoomingIn || walkingToDesk ? handleSkipClick : undefined}
    >
      {/* Top compact office header bar */}
      <header className="border-b-4 border-[#000181] bg-[#FAF8F5] px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center border-2 border-[#000181] bg-[#006EE9] text-[#FAF8F5]">
              <PixelIcon name="book" size={16} />
            </span>
            <div>
              <h1
                ref={officeHeadingRef}
                tabIndex={-1}
                className="font-pixel text-xl font-bold leading-tight text-[#000181] focus:outline-none"
              >
                VanPhongMastery — Văn phòng LaTeX
              </h1>
              <p className="text-sm text-[#000181]">
                Chọn một bàn máy tính bên dưới để ngồi vào làm việc
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PixelButton variant="secondary" size="sm" onClick={onOpenUiKit}>
              <PixelIcon name="star" size={16} />
              <span>UI Kit</span>
            </PixelButton>
            <PixelButton variant="secondary" size="sm" onClick={onOpenSettings}>
              <PixelIcon name="gear" size={16} />
              <span>Tiến độ JSON</span>
            </PixelButton>
          </div>
        </div>
      </header>

      {/* DESKTOP SIDE-VIEW PIXEL OFFICE (>= 720px) */}
      <main className="mx-auto max-w-6xl px-4 py-5">
        <div
          className={`hidden md:block overflow-hidden border-4 border-[#000181] shadow-[6px_6px_0_#000181] ${
            isZoomingIn
              ? 'office-zoom-in'
              : isZoomingOut
                ? 'office-zoom-out'
                : ''
          }`}
          style={zoomStyle}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget) return;
            if (isZoomingIn) {
              notifyAnimationEnd('leaving', snapshot.transitionId);
            } else if (isZoomingOut) {
              notifyAnimationEnd('entering', snapshot.transitionId);
            }
          }}
        >
          {/* BACK WALL: Sunny Skies (#83E7FF) */}
          <div className="relative bg-[#83E7FF] px-8 pt-6 pb-8">
            <div className="grid grid-cols-12 items-start gap-6">
              {/* Wall Window with Sky & Pixel Clouds */}
              <div className="col-span-4">
                <div className="border-4 border-[#000181] bg-[#FAF8F5] p-1.5 shadow-[4px_4px_0_#000181]">
                  <div className="relative h-36 overflow-hidden border-2 border-[#000181] bg-[#83E7FF]">
                    {/* Pixel clouds */}
                    <svg
                      viewBox="0 0 160 72"
                      shapeRendering="crispEdges"
                      aria-hidden="true"
                      className="pixel-art pixel-cloud-drift h-full w-full"
                    >
                      <g fill="#FAF8F5">
                        <rect x="14" y="14" width="24" height="6" />
                        <rect x="10" y="20" width="34" height="8" />
                        <rect x="92" y="10" width="28" height="6" />
                        <rect x="86" y="16" width="42" height="8" />
                        <rect x="48" y="38" width="22" height="6" />
                        <rect x="44" y="44" width="32" height="6" />
                      </g>
                    </svg>
                    {/* Window crossbars */}
                    <div className="pointer-events-none absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-[#000181]" />
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[#000181]" />
                  </div>
                </div>
                <p className="mt-1.5 text-center font-pixel text-xs font-semibold text-[#000181]">
                  Cửa sổ văn phòng
                </p>
              </div>

              {/* Wall Progress Whiteboard */}
              <div className="col-span-5">
                <section
                  aria-label="Bảng trắng tiến độ tổng"
                  className="border-4 border-[#000181] bg-[#FAF8F5] p-4 shadow-[4px_4px_0_#000181]"
                >
                  <div className="mb-2 flex items-center justify-between border-b-2 border-[#000181] pb-1.5">
                    <span className="font-pixel text-sm font-bold text-[#000181]">
                      Bảng tiến độ tổng
                    </span>
                    <PixelBadge tone="lime">LaTeX</PixelBadge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1.5">
                      <p className="font-pixel text-xs text-[#000181]">Bài xong</p>
                      <p className="font-pixel text-lg font-bold text-[#006EE9] tabular-nums">
                        {stats.completedLessons}/{stats.totalLessons}
                      </p>
                    </div>
                    <div className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1.5">
                      <p className="font-pixel text-xs text-[#000181]">Best WPM</p>
                      <p className="font-pixel text-lg font-bold text-[#000181] tabular-nums">
                        {stats.bestWpm > 0 ? stats.bestWpm.toFixed(1) : '—'}
                      </p>
                    </div>
                    <div className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1.5">
                      <p className="font-pixel text-xs text-[#000181]">Đề đã gõ</p>
                      <p className="font-pixel text-lg font-bold text-[#000181] tabular-nums">
                        {stats.practicedItems}/{stats.totalPracticeItems}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <PixelProgressBar
                      value={stats.completedLessons}
                      max={Math.max(1, stats.totalLessons)}
                      segments={10}
                      label="Tiến độ hoàn thành bài học"
                    />
                  </div>
                </section>
              </div>

              {/* Potted Pixel Plant + Coffee Machine */}
              <div className="col-span-3 flex items-end justify-end gap-4 pt-6">
                {/* Coffee machine */}
                <div className="flex flex-col items-center">
                  <svg
                    viewBox="0 0 28 36"
                    width="56"
                    height="72"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                    className="pixel-art"
                  >
                    {/* Steam */}
                    <g className="pixel-steam" fill="#FAF8F5">
                      <rect x="12" y="2" width="2" height="4" />
                      <rect x="16" y="4" width="2" height="4" />
                    </g>
                    {/* Machine top & body */}
                    <rect x="4" y="8" width="20" height="24" fill="#000181" />
                    <rect x="6" y="10" width="16" height="5" fill="#006EE9" />
                    <rect x="19" y="12" width="2" height="2" fill="#D0FFA4" />
                    {/* Cup bay */}
                    <rect x="8" y="17" width="12" height="11" fill="#FAF8F5" />
                    {/* Mug */}
                    <rect x="11" y="22" width="6" height="6" fill="#E8A0FF" />
                    <rect x="17" y="23" width="2" height="3" fill="#000181" />
                    {/* Counter shelf */}
                    <rect x="2" y="32" width="24" height="4" fill="#000181" />
                  </svg>
                  <span className="mt-1 font-pixel text-xs font-semibold text-[#000181]">
                    Cà phê
                  </span>
                </div>

                {/* Potted Lime plant */}
                <div className="flex flex-col items-center">
                  <svg
                    viewBox="0 0 24 36"
                    width="48"
                    height="72"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                    className="pixel-art"
                  >
                    {/* Powdered Lime leaves with Night Skies outlines */}
                    <rect x="10" y="2" width="4" height="10" fill="#D0FFA4" />
                    <rect x="4" y="6" width="6" height="6" fill="#D0FFA4" />
                    <rect x="14" y="6" width="6" height="6" fill="#D0FFA4" />
                    <rect x="6" y="12" width="12" height="6" fill="#D0FFA4" />
                    {/* Leaf stems/outlines */}
                    <rect x="11" y="6" width="2" height="14" fill="#000181" />
                    <rect x="6" y="10" width="5" height="2" fill="#000181" />
                    <rect x="13" y="10" width="5" height="2" fill="#000181" />
                    {/* Pot */}
                    <rect x="4" y="20" width="16" height="4" fill="#000181" />
                    <rect x="6" y="24" width="12" height="10" fill="#E8A0FF" />
                    <rect x="6" y="24" width="12" height="2" fill="#000181" />
                    <rect x="6" y="32" width="12" height="2" fill="#000181" />
                  </svg>
                  <span className="mt-1 font-pixel text-xs font-semibold text-[#000181]">
                    Cây xanh
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Wall baseboard trim */}
          <div className="h-2 w-full bg-[#000181]" />

          {/* FLOOR CARPET: Violet (#E8A0FF) + 3 Desks + Pixel Worker */}
          <div className="relative bg-[#E8A0FF] px-6 pt-6 pb-20">
            {/* Subtle pixel carpet grid dots */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(#000181 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* 3 Interactive Workstations side-by-side */}
            <div className="relative z-10 grid grid-cols-3 gap-6">
              {DESKS.map((desk) => {
                const isLit =
                  hoveredDesk === desk.id ||
                  (isZoomingIn && zoomDeskId === desk.id) ||
                  walkingToDesk === desk.id;
                return (
                  <button
                    key={desk.id}
                    type="button"
                    aria-label={desk.ariaLabel}
                    disabled={isZoomingIn}
                    onMouseEnter={() => setHoveredDesk(desk.id)}
                    onMouseLeave={() => setHoveredDesk(null)}
                    onFocus={() => setHoveredDesk(desk.id)}
                    onBlur={() => setHoveredDesk(null)}
                    onClick={() => handleSelectDesk(desk.id)}
                    className="desk-card group flex flex-col items-center border-2 border-transparent p-2 text-center focus-visible:border-[#000181] focus-visible:bg-[#FAF8F5]/40 cursor-pointer disabled:cursor-wait"
                  >
                    {/* Desk nameplate — bounces 2px via steps() on hover/focus */}
                    <div
                      className="desk-nameplate mb-2 inline-flex items-center gap-2 border-2 border-[#000181] px-3 py-1 shadow-[3px_3px_0_#000181]"
                      style={{
                        backgroundColor: isLit ? '#D0FFA4' : '#FAF8F5',
                        color: '#000181',
                      }}
                    >
                      <PixelIcon
                        name={
                          desk.id === 'learn'
                            ? 'book'
                            : desk.id === 'practice'
                              ? 'keyboard'
                              : 'printer'
                        }
                        size={16}
                      />
                      <span className="font-pixel text-base font-bold">
                        {desk.name}
                      </span>
                    </div>

                    <DeskIllustration deskId={desk.id} lit={isLit} />

                    <span className="mt-2 inline-block border-2 border-[#000181] bg-[#FAF8F5] px-2.5 py-0.5 text-xs font-semibold text-[#000181]">
                      {desk.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pixel Employee standing on the Violet floor — walks via GPU transform */}
            <div className="pointer-events-none absolute inset-x-6 bottom-3 z-20 flex justify-center">
              <div
                className="w-full"
                style={{
                  transform: `translate3d(${activeWorkerConfig.workerOffsetPercent}%, 0, 0)`,
                  transitionProperty: 'transform',
                  transitionDuration: walkingToDesk ? `${walkMs}ms` : '0ms',
                  transitionTimingFunction: 'steps(6, end)',
                  willChange: walkingToDesk ? 'transform' : undefined,
                }}
              >
                <div className="mx-auto w-fit">
                  <PixelEmployeeSprite walking={Boolean(walkingToDesk)} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MOBILE VIEW (< 720px): Whiteboard + 3 Desks as a scrollable vertical list */}
        <div
          className={`space-y-4 md:hidden ${
            isZoomingIn
              ? 'office-zoom-in'
              : isZoomingOut
                ? 'office-zoom-out'
                : ''
          }`}
          style={zoomStyle}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget) return;
            if (isZoomingIn) {
              notifyAnimationEnd('leaving', snapshot.transitionId);
            } else if (isZoomingOut) {
              notifyAnimationEnd('entering', snapshot.transitionId);
            }
          }}
        >
          <section
            aria-label="Bảng trắng tiến độ tổng"
            className="border-4 border-[#000181] bg-[#FAF8F5] p-4 shadow-[4px_4px_0_#000181]"
          >
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#000181] pb-1.5">
              <span className="font-pixel text-base font-bold text-[#000181]">
                Bảng tiến độ văn phòng
              </span>
              <PixelBadge tone="lime">
                {stats.completedLessons}/{stats.totalLessons} bài
              </PixelBadge>
            </div>
            <div className="mb-3 flex items-center justify-between text-sm font-semibold text-[#000181]">
              <span>Best WPM: {stats.bestWpm > 0 ? stats.bestWpm.toFixed(1) : '—'}</span>
              <span>
                Đề ôn tập: {stats.practicedItems}/{stats.totalPracticeItems}
              </span>
            </div>
            <PixelProgressBar
              value={stats.completedLessons}
              max={Math.max(1, stats.totalLessons)}
              segments={10}
              label="Tiến độ bài học"
            />
          </section>

          <div className="space-y-4 border-4 border-[#000181] bg-[#E8A0FF] p-4 shadow-[4px_4px_0_#000181]">
            <p className="font-pixel text-sm font-bold text-[#000181]">
              Chọn bàn máy tính:
            </p>
            {DESKS.map((desk) => {
              const isLit = hoveredDesk === desk.id;
              return (
                <button
                  key={desk.id}
                  type="button"
                  aria-label={desk.ariaLabel}
                  onMouseEnter={() => setHoveredDesk(desk.id)}
                  onMouseLeave={() => setHoveredDesk(null)}
                  onFocus={() => setHoveredDesk(desk.id)}
                  onBlur={() => setHoveredDesk(null)}
                  onClick={() => handleSelectDesk(desk.id)}
                  className="desk-card flex w-full items-center justify-between gap-3 border-2 border-[#000181] bg-[#FAF8F5] p-3 text-left shadow-[4px_4px_0_#000181] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <span className="desk-nameplate inline-flex items-center gap-2 border-2 border-[#000181] bg-[#D0FFA4] px-2.5 py-0.5 font-pixel text-base font-bold text-[#000181]">
                      <PixelIcon
                        name={
                          desk.id === 'learn'
                            ? 'book'
                            : desk.id === 'practice'
                              ? 'keyboard'
                              : 'printer'
                        }
                        size={16}
                      />
                      <span>{desk.name}</span>
                    </span>
                    <p className="text-sm font-medium text-[#000181]">
                      {desk.subtitle}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <svg
                      viewBox="0 0 40 32"
                      width="64"
                      height="52"
                      shapeRendering="crispEdges"
                      aria-hidden="true"
                      className="pixel-art"
                    >
                      <rect x="4" y="2" width="32" height="22" fill="#000181" />
                      <rect
                        x="7"
                        y="5"
                        width="26"
                        height="14"
                        fill={isLit ? '#D0FFA4' : '#83E7FF'}
                      />
                      <rect x="10" y="8" width="14" height="2" fill="#000181" />
                      <rect x="10" y="12" width="20" height="2" fill="#006EE9" />
                      <rect x="30" y="21" width="3" height="2" fill="#D0FFA4" />
                      <rect x="16" y="24" width="8" height="4" fill="#000181" />
                      <rect x="10" y="28" width="20" height="2" fill="#000181" />
                    </svg>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
