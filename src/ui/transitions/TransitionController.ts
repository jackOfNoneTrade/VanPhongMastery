import {
  TRANSITION_DURATIONS,
  clampSpeedMultiplier,
  scaleDuration,
  type TransitionDurations,
} from './config';
import {
  parseRouteFromHash,
  resolveTransitionKind,
  type AppRoute,
  type TransitionKind,
} from './routes';

export type TransitionPhase = 'idle' | 'leaving' | 'entering';

export interface TransitionSnapshot {
  phase: TransitionPhase;
  /** The route currently displayed as active. */
  currentRoute: AppRoute;
  /** The route we are transitioning toward (equals currentRoute when idle). */
  targetRoute: AppRoute;
  /** The route we started leaving from during a transition. */
  fromRoute: AppRoute;
  /** Active transition type (A = home-to-monitor, B = monitor-to-home, C = tab-switch). */
  kind: TransitionKind;
  /** Monotonic id incremented on every transition start or phase change. */
  transitionId: number;
  /** Whether duplicate clicks on the active target are locked. */
  isLocked: boolean;
  /** Non-null briefly when reduced-motion flashes a taskbar button for 1 frame. */
  reducedMotionFlashRoute: AppRoute | null;
  /** Current speed multiplier (0.25x - 2.0x). */
  speedMultiplier: number;
  /** Whether simulated reduced-motion mode is enabled (for UI Kit testing). */
  simulatedReducedMotion: boolean;
  /** Effective reduced-motion state (OS preference OR simulated toggle). */
  reducedMotion: boolean;
  /** Scaled duration in ms for the current phase (0 when idle). */
  phaseDurationMs: number;
}

export interface TransitionTimerAdapter {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
}

export interface TransitionControllerOptions {
  initialRoute?: AppRoute;
  durations?: TransitionDurations;
  speedMultiplier?: number;
  simulatedReducedMotion?: boolean;
  getSystemReducedMotion?: () => boolean;
  timers?: TransitionTimerAdapter;
}

type Listener = (snapshot: TransitionSnapshot) => void;

const DEFAULT_TIMERS: TransitionTimerAdapter = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};

/**
 * Pure TypeScript finite state machine for pixel transitions:
 *   idle -> leaving -> entering -> idle
 *
 * Guarantees:
 * - Interruptible: requesting a DIFFERENT target mid-transition immediately finalizes
 *   the current step and jumps straight to the new target (no queue, no stutter).
 * - Locked against duplicate clicks on the same in-flight target.
 * - Completes via animationend OR automatic fallback timeout (phaseDuration + 100ms).
 * - Supports skipToEnd() (click/Space during Home->Monitor zoom).
 * - Supports reduced-motion instant switching with a 1-frame taskbar flash.
 */
export class TransitionController {
  private phase: TransitionPhase = 'idle';
  private currentRoute: AppRoute;
  private targetRoute: AppRoute;
  private fromRoute: AppRoute;
  private kind: TransitionKind = 'none';
  private transitionId = 0;
  private reducedMotionFlashRoute: AppRoute | null = null;
  private speedMultiplier: number;
  private simulatedReducedMotion: boolean;
  private phaseDurationMs = 0;

  private readonly durations: TransitionDurations;
  private readonly getSystemReducedMotion: () => boolean;
  private readonly timers: TransitionTimerAdapter;

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();
  private cachedSnapshot: TransitionSnapshot;

  constructor(options: TransitionControllerOptions = {}) {
    const initial = options.initialRoute ?? 'office';
    this.currentRoute = initial;
    this.targetRoute = initial;
    this.fromRoute = initial;
    this.durations = options.durations ?? TRANSITION_DURATIONS;
    this.speedMultiplier = clampSpeedMultiplier(options.speedMultiplier ?? 1);
    this.simulatedReducedMotion = options.simulatedReducedMotion ?? false;
    this.getSystemReducedMotion =
      options.getSystemReducedMotion ?? (() => false);
    this.timers = options.timers ?? DEFAULT_TIMERS;
    this.cachedSnapshot = this.buildSnapshot();
  }

  getSnapshot(): TransitionSnapshot {
    return this.cachedSnapshot;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setSpeedMultiplier(speed: number): void {
    const next = clampSpeedMultiplier(speed);
    if (next === this.speedMultiplier) return;
    this.speedMultiplier = next;
    this.emit();
  }

  setSimulatedReducedMotion(enabled: boolean): void {
    if (this.simulatedReducedMotion === enabled) return;
    this.simulatedReducedMotion = enabled;
    this.emit();
  }

  isReducedMotion(): boolean {
    return this.simulatedReducedMotion || this.getSystemReducedMotion();
  }

  /**
   * Resolves a hash string (e.g. from hashchange / popstate) and navigates with
   * the corresponding transition type (A, B, or C).
   */
  navigateFromHash(hash: string): TransitionKind {
    const nextRoute = parseRouteFromHash(hash);
    return this.navigate(nextRoute);
  }

  /**
   * Requests navigation to a new route.
   * - If already idle at `nextRoute`, returns `'none'`.
   * - If currently transitioning toward the SAME `nextRoute`, ignores click (locked).
   * - If currently transitioning toward a DIFFERENT route, interrupts immediately:
   *   cancels active timers, finalizes the active step, and transitions straight to `nextRoute`.
   */
  navigate(nextRoute: AppRoute, options?: { skipWalk?: boolean }): TransitionKind {
    // Lock duplicate requests to the active in-flight target
    if (this.phase !== 'idle' && nextRoute === this.targetRoute) {
      return 'none';
    }

    // Already idle on requested route
    if (this.phase === 'idle' && nextRoute === this.currentRoute) {
      return 'none';
    }

    // Interruption handling: finalize the current in-flight step immediately
    if (this.phase !== 'idle') {
      this.clearPhaseTimer();
      // If we were already entering targetRoute, snap currentRoute to targetRoute
      // so the new transition originates cleanly from what is on screen.
      if (this.phase === 'entering') {
        this.currentRoute = this.targetRoute;
      }
      this.phase = 'idle';
      this.kind = 'none';
      this.phaseDurationMs = 0;

      if (nextRoute === this.currentRoute) {
        this.targetRoute = this.currentRoute;
        this.fromRoute = this.currentRoute;
        this.emit();
        return 'none';
      }
    }

    const kind = resolveTransitionKind(this.currentRoute, nextRoute);
    if (kind === 'none') {
      return 'none';
    }

    // Reduced motion: skip zoom/dissolve, switch immediately, 1-frame taskbar flash
    if (this.isReducedMotion()) {
      this.clearPhaseTimer();
      this.fromRoute = this.currentRoute;
      this.currentRoute = nextRoute;
      this.targetRoute = nextRoute;
      this.phase = 'idle';
      this.kind = 'none';
      this.phaseDurationMs = 0;
      this.transitionId += 1;
      this.triggerReducedMotionFlash(nextRoute);
      this.emit();
      return kind;
    }

    // Start leaving phase
    this.fromRoute = this.currentRoute;
    this.targetRoute = nextRoute;
    this.kind = kind;
    this.phase = 'leaving';
    this.transitionId += 1;
    this.phaseDurationMs = this.computePhaseDuration(
      kind,
      'leaving',
      options?.skipWalk ?? false,
    );

    const activeToken = this.transitionId;
    this.scheduleFallback('leaving', activeToken, this.phaseDurationMs);
    this.emit();
    return kind;
  }

  /**
   * Called by the UI when CSS `animationend` fires for the active phase.
   * Advances `leaving -> entering` or `entering -> idle`.
   */
  notifyAnimationEnd(
    expectedPhase?: 'leaving' | 'entering',
    token?: number,
  ): boolean {
    if (this.phase === 'idle') return false;
    if (expectedPhase && this.phase !== expectedPhase) return false;
    if (token !== undefined && token !== this.transitionId) return false;

    this.advancePhase();
    return true;
  }

  /**
   * Immediately completes the current transition (e.g., Space or click during
   * Home->Monitor zoom).
   */
  skipToEnd(): boolean {
    if (this.phase === 'idle') return false;
    this.clearPhaseTimer();
    this.currentRoute = this.targetRoute;
    this.phase = 'idle';
    this.kind = 'none';
    this.phaseDurationMs = 0;
    this.emit();
    return true;
  }

  dispose(): void {
    this.clearPhaseTimer();
    this.clearFlashTimer();
    this.listeners.clear();
  }

  private advancePhase(): void {
    this.clearPhaseTimer();

    if (this.phase === 'leaving') {
      this.currentRoute = this.targetRoute;
      this.phase = 'entering';
      this.transitionId += 1;
      this.phaseDurationMs = this.computePhaseDuration(
        this.kind,
        'entering',
        false,
      );
      const activeToken = this.transitionId;
      this.scheduleFallback('entering', activeToken, this.phaseDurationMs);
      this.emit();
      return;
    }

    if (this.phase === 'entering') {
      this.currentRoute = this.targetRoute;
      this.phase = 'idle';
      this.kind = 'none';
      this.phaseDurationMs = 0;
      this.emit();
    }
  }

  private computePhaseDuration(
    kind: TransitionKind,
    phase: 'leaving' | 'entering',
    skipWalk: boolean,
  ): number {
    let baseMs = 200;
    if (kind === 'home-to-monitor') {
      baseMs =
        phase === 'leaving'
          ? this.durations.homeToMonitorZoomMs +
            (skipWalk ? 0 : 0)
          : this.durations.homeToMonitorBootMs;
    } else if (kind === 'monitor-to-home') {
      baseMs =
        phase === 'leaving'
          ? this.durations.monitorToHomeLeaveMs
          : this.durations.monitorToHomeZoomMs;
    } else if (kind === 'tab-switch') {
      baseMs =
        phase === 'leaving'
          ? this.durations.tabLeaveMs
          : this.durations.tabEnterMs;
    }
    return scaleDuration(baseMs, this.speedMultiplier);
  }

  private scheduleFallback(
    expectedPhase: 'leaving' | 'entering',
    token: number,
    phaseDurationMs: number,
  ): void {
    this.clearPhaseTimer();
    const waitMs = phaseDurationMs + this.durations.fallbackBufferMs;
    this.phaseTimer = this.timers.setTimeout(() => {
      this.phaseTimer = null;
      this.notifyAnimationEnd(expectedPhase, token);
    }, waitMs);
  }

  private triggerReducedMotionFlash(route: AppRoute): void {
    this.clearFlashTimer();
    this.reducedMotionFlashRoute = route;
    this.flashTimer = this.timers.setTimeout(() => {
      this.flashTimer = null;
      this.reducedMotionFlashRoute = null;
      this.emit();
    }, this.durations.reducedMotionFlashMs);
  }

  private clearPhaseTimer(): void {
    if (this.phaseTimer !== null) {
      this.timers.clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }

  private clearFlashTimer(): void {
    if (this.flashTimer !== null) {
      this.timers.clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
  }

  private buildSnapshot(): TransitionSnapshot {
    const reducedMotion = this.isReducedMotion();
    return {
      phase: this.phase,
      currentRoute: this.currentRoute,
      targetRoute: this.targetRoute,
      fromRoute: this.fromRoute,
      kind: this.kind,
      transitionId: this.transitionId,
      isLocked: this.phase !== 'idle',
      reducedMotionFlashRoute: this.reducedMotionFlashRoute,
      speedMultiplier: this.speedMultiplier,
      simulatedReducedMotion: this.simulatedReducedMotion,
      reducedMotion,
      phaseDurationMs: this.phaseDurationMs,
    };
  }

  private emit(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.cachedSnapshot);
    }
  }
}
