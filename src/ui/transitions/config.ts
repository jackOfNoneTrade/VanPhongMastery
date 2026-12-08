/**
 * Centralized timing and speed configuration for the pixel transition system.
 * Every duration is defined in milliseconds at 1x speed.
 */
export interface TransitionDurations {
  /** A: Employee walk step duration before camera zoom (when changing desk). */
  workerWalkMs: number;
  /** A: Office camera zoom-in into monitor center (steps(8)). */
  homeToMonitorZoomMs: number;
  /** A: Monitor boot window pop + pixel dissolve reveal (<= 300ms). */
  homeToMonitorBootMs: number;
  /** B: Monitor window pixel-dissolve close before zoom-out. */
  monitorToHomeLeaveMs: number;
  /** B: Office reverse camera zoom-out (total B = 500ms). */
  monitorToHomeZoomMs: number;
  /** C: Active window frame shrink into taskbar button (steps(5)). */
  tabLeaveMs: number;
  /** C: Target window frame expand from taskbar button (steps(5), total C <= 450ms). */
  tabEnterMs: number;
  /** C: 4-cell stepped loading bar in window titlebar. */
  titlebarLoaderMs: number;
  /** Shared 16x9 PixelDissolve overlay total duration (<= 250ms). */
  dissolveMs: number;
  /** D: Taskbar active indicator slide (steps(4)). */
  taskbarIndicatorMs: number;
  /** Reduced-motion 1-frame taskbar flash duration. */
  reducedMotionFlashMs: number;
  /** Safety timeout buffer added to animation duration so controller never stalls. */
  fallbackBufferMs: number;
}

export const TRANSITION_DURATIONS: Readonly<TransitionDurations> = {
  workerWalkMs: 280,
  homeToMonitorZoomMs: 600,
  homeToMonitorBootMs: 260,
  monitorToHomeLeaveMs: 200,
  monitorToHomeZoomMs: 300,
  tabLeaveMs: 180,
  tabEnterMs: 220,
  titlebarLoaderMs: 200,
  dissolveMs: 220,
  taskbarIndicatorMs: 180,
  reducedMotionFlashMs: 90,
  fallbackBufferMs: 100,
};

export const MIN_SPEED_MULTIPLIER = 0.25;
export const MAX_SPEED_MULTIPLIER = 2.0;

/**
 * Clamps the debug animation speed multiplier to [0.25, 2.0].
 * 0.25x = 4x slower (easier to inspect steps), 2x = 2x faster.
 */
export function clampSpeedMultiplier(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(MAX_SPEED_MULTIPLIER, Math.max(MIN_SPEED_MULTIPLIER, speed));
}

/**
 * Scales a base duration in milliseconds by the debug speed multiplier.
 * Higher speed multiplier means shorter wall-clock duration.
 */
export function scaleDuration(baseMs: number, speedMultiplier: number): number {
  const safeSpeed = clampSpeedMultiplier(speedMultiplier);
  return Math.max(16, Math.round(baseMs / safeSpeed));
}
