import { memo, useRef } from 'react';
import { TRANSITION_DURATIONS } from './config';

export interface PixelDissolveProps {
  /** 'in' reveals content by dissolving covering cells away; 'out' masks content by filling cells in. */
  mode: 'in' | 'out';
  /** Total dissolve duration in ms (clamped to <= 250ms at 1x speed). */
  durationMs?: number;
  /** Fill color matching the window surface (defaults to Paper #FAF8F5). */
  color?: string;
  /** Called once when the last pixel cell completes its dissolve. */
  onComplete?: () => void;
  className?: string;
}

const COLS = 16;
const ROWS = 9;
const CELL_COUNT = COLS * ROWS; // 144 cells
const DELAY_BUCKETS = 12;

/**
 * Deterministic pre-seeded 16x9 delay table (fixed across renders, never random at render time).
 * Uses a fixed Park-Miller LCG Fisher-Yates shuffle over 144 cells mapped into 12 delay buckets.
 */
function buildDeterministicDelayBuckets(): readonly number[] {
  const indices = Array.from({ length: CELL_COUNT }, (_, i) => i);
  let seed = 19980421;
  for (let i = indices.length - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  const buckets = new Array<number>(CELL_COUNT);
  for (let order = 0; order < CELL_COUNT; order++) {
    const cellIdx = indices[order];
    buckets[cellIdx] = Math.floor((order * DELAY_BUCKETS) / CELL_COUNT);
  }
  return buckets;
}

export const PIXEL_DISSOLVE_BUCKETS: readonly number[] =
  buildDeterministicDelayBuckets();

const LAST_CELL_INDEX = PIXEL_DISSOLVE_BUCKETS.lastIndexOf(DELAY_BUCKETS - 1);

/**
 * 16x9 pixel-dissolve overlay using strictly GPU opacity + steps(1, end).
 * Mount only while transitioning; unmount immediately when idle.
 */
export const PixelDissolve = memo(function PixelDissolve({
  mode,
  durationMs = TRANSITION_DURATIONS.dissolveMs,
  color = '#FAF8F5',
  onComplete,
  className = '',
}: PixelDissolveProps) {
  const completedRef = useRef(false);
  const safeDuration = Math.max(40, durationMs);
  const cellAnimMs = Math.max(16, Math.round(safeDuration / DELAY_BUCKETS));
  const maxDelaySpan = Math.max(0, safeDuration - cellAnimMs);
  const animName =
    mode === 'in' ? 'pixel-dissolve-cell-in' : 'pixel-dissolve-cell-out';

  const handleLastCellEnd = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
  };

  return (
    <div
      aria-hidden="true"
      data-testid={`pixel-dissolve-${mode}`}
      className={`pointer-events-none absolute inset-0 z-30 grid overflow-hidden ${className}`}
      style={{
        gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
        willChange: 'opacity',
      }}
    >
      {PIXEL_DISSOLVE_BUCKETS.map((bucket, idx) => {
        const delayMs = Math.round(
          (bucket / Math.max(1, DELAY_BUCKETS - 1)) * maxDelaySpan,
        );
        return (
          <span
            key={idx}
            onAnimationEnd={idx === LAST_CELL_INDEX ? handleLastCellEnd : undefined}
            style={{
              backgroundColor: color,
              animationName: animName,
              animationDuration: `${cellAnimMs}ms`,
              animationDelay: `${delayMs}ms`,
              animationTimingFunction: 'steps(1, end)',
              animationFillMode: 'both',
            }}
          />
        );
      })}
    </div>
  );
});
