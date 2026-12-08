import { describe, expect, it, vi } from 'vitest';
import {
  TRANSITION_DURATIONS,
  scaleDuration,
} from './config';
import {
  buildHashForRoute,
  parseRouteFromHash,
  resolveTransitionKind,
} from './routes';
import { TransitionController } from './TransitionController';

describe('Transition hash routes & kind resolution', () => {
  it('parses canonical Vietnamese hash routes and legacy aliases accurately', () => {
    expect(parseRouteFromHash('#/')).toBe('office');
    expect(parseRouteFromHash('')).toBe('office');
    expect(parseRouteFromHash('#/hoc')).toBe('learn');
    expect(parseRouteFromHash('#/on-tap')).toBe('practice');
    expect(parseRouteFromHash('#/compiler')).toBe('compiler');
    expect(parseRouteFromHash('#/ui-kit')).toBe('ui-kit');
    expect(parseRouteFromHash('#/learn')).toBe('learn');
    expect(parseRouteFromHash('#/practice')).toBe('practice');
  });

  it('builds canonical hash strings for each route', () => {
    expect(buildHashForRoute('office')).toBe('#/');
    expect(buildHashForRoute('learn')).toBe('#/hoc');
    expect(buildHashForRoute('practice')).toBe('#/on-tap');
    expect(buildHashForRoute('compiler')).toBe('#/compiler');
    expect(buildHashForRoute('ui-kit')).toBe('#/ui-kit');
  });

  it('maps route pairs to A (home-to-monitor), B (monitor-to-home), C (tab-switch), or none', () => {
    expect(resolveTransitionKind('office', 'learn')).toBe('home-to-monitor');
    expect(resolveTransitionKind('practice', 'office')).toBe('monitor-to-home');
    expect(resolveTransitionKind('learn', 'compiler')).toBe('tab-switch');
    expect(resolveTransitionKind('compiler', 'compiler')).toBe('none');
  });
});

describe('TransitionController state machine', () => {
  it('completes normal transitions (A, C, B) through idle -> leaving -> entering -> idle via animationend', () => {
    vi.useFakeTimers();
    const ctrl = new TransitionController({ initialRoute: 'office' });

    // A: Home -> Learn
    expect(ctrl.navigate('learn')).toBe('home-to-monitor');
    let snap = ctrl.getSnapshot();
    expect(snap.phase).toBe('leaving');
    expect(snap.currentRoute).toBe('office');
    expect(snap.targetRoute).toBe('learn');
    expect(snap.isLocked).toBe(true);

    // Duplicate click on same target is locked/ignored
    expect(ctrl.navigate('learn')).toBe('none');

    // animationend for leaving -> entering
    expect(ctrl.notifyAnimationEnd('leaving', snap.transitionId)).toBe(true);
    snap = ctrl.getSnapshot();
    expect(snap.phase).toBe('entering');
    expect(snap.currentRoute).toBe('learn');
    expect(snap.targetRoute).toBe('learn');

    // animationend for entering -> idle
    expect(ctrl.notifyAnimationEnd('entering', snap.transitionId)).toBe(true);
    snap = ctrl.getSnapshot();
    expect(snap.phase).toBe('idle');
    expect(snap.currentRoute).toBe('learn');
    expect(snap.isLocked).toBe(false);

    // C: Learn -> Practice (total duration <= 450ms at 1x speed)
    expect(ctrl.navigate('practice')).toBe('tab-switch');
    const leaveMs = ctrl.getSnapshot().phaseDurationMs;
    ctrl.notifyAnimationEnd('leaving');
    const enterMs = ctrl.getSnapshot().phaseDurationMs;
    expect(leaveMs + enterMs).toBeLessThanOrEqual(450);
    ctrl.notifyAnimationEnd('entering');
    expect(ctrl.getSnapshot().phase).toBe('idle');
    expect(ctrl.getSnapshot().currentRoute).toBe('practice');

    // B: Practice -> Home via hash navigation (e.g. browser Back)
    expect(ctrl.navigateFromHash('#/')).toBe('monitor-to-home');
    expect(ctrl.getSnapshot().phase).toBe('leaving');
    ctrl.notifyAnimationEnd('leaving');
    expect(ctrl.getSnapshot().phase).toBe('entering');
    expect(ctrl.getSnapshot().currentRoute).toBe('office');
    ctrl.notifyAnimationEnd('entering');
    expect(ctrl.getSnapshot().phase).toBe('idle');

    ctrl.dispose();
    vi.useRealTimers();
  });

  it('interrupts mid-transition cleanly without queuing when user picks a different tab', () => {
    vi.useFakeTimers();
    const ctrl = new TransitionController({ initialRoute: 'learn' });

    // Start Learn -> Practice
    expect(ctrl.navigate('practice')).toBe('tab-switch');
    expect(ctrl.getSnapshot().phase).toBe('leaving');
    expect(ctrl.getSnapshot().targetRoute).toBe('practice');

    // Interrupt mid-leaving by clicking Compiler -> immediately redirects to Compiler
    expect(ctrl.navigate('compiler')).toBe('tab-switch');
    let snap = ctrl.getSnapshot();
    expect(snap.phase).toBe('leaving');
    expect(snap.fromRoute).toBe('learn');
    expect(snap.targetRoute).toBe('compiler');

    // Advance to entering Compiler, then interrupt again toward Practice
    ctrl.notifyAnimationEnd('leaving', snap.transitionId);
    expect(ctrl.getSnapshot().phase).toBe('entering');
    expect(ctrl.getSnapshot().currentRoute).toBe('compiler');

    expect(ctrl.navigate('practice')).toBe('tab-switch');
    snap = ctrl.getSnapshot();
    expect(snap.phase).toBe('leaving');
    expect(snap.fromRoute).toBe('compiler');
    expect(snap.targetRoute).toBe('practice');

    ctrl.notifyAnimationEnd('leaving', snap.transitionId);
    ctrl.notifyAnimationEnd('entering');
    expect(ctrl.getSnapshot().phase).toBe('idle');
    expect(ctrl.getSnapshot().currentRoute).toBe('practice');

    ctrl.dispose();
    vi.useRealTimers();
  });

  it('recovers automatically via fallback timeout (duration + 100ms) if animationend never fires', () => {
    vi.useFakeTimers();
    const ctrl = new TransitionController({ initialRoute: 'learn' });

    ctrl.navigate('compiler');
    const leaveDuration = ctrl.getSnapshot().phaseDurationMs;
    expect(ctrl.getSnapshot().phase).toBe('leaving');

    // Just before fallback expires: still leaving
    vi.advanceTimersByTime(leaveDuration + TRANSITION_DURATIONS.fallbackBufferMs - 5);
    expect(ctrl.getSnapshot().phase).toBe('leaving');

    // Fallback fires -> advances to entering
    vi.advanceTimersByTime(10);
    expect(ctrl.getSnapshot().phase).toBe('entering');
    expect(ctrl.getSnapshot().currentRoute).toBe('compiler');

    // Entering fallback fires -> settles to idle
    const enterDuration = ctrl.getSnapshot().phaseDurationMs;
    vi.advanceTimersByTime(enterDuration + TRANSITION_DURATIONS.fallbackBufferMs + 5);
    expect(ctrl.getSnapshot().phase).toBe('idle');
    expect(ctrl.getSnapshot().isLocked).toBe(false);

    ctrl.dispose();
    vi.useRealTimers();
  });

  it('supports skipToEnd, debug speed multiplier, and reduced-motion instant switch with 1-frame flash', () => {
    vi.useFakeTimers();
    const ctrl = new TransitionController({ initialRoute: 'office' });

    // Speed multiplier 0.5x doubles phase duration
    ctrl.setSpeedMultiplier(0.5);
    expect(ctrl.navigate('learn')).toBe('home-to-monitor');
    expect(ctrl.getSnapshot().phaseDurationMs).toBe(
      scaleDuration(TRANSITION_DURATIONS.homeToMonitorZoomMs, 0.5),
    );

    // Space / click skips Home->Monitor zoom immediately
    expect(ctrl.skipToEnd()).toBe(true);
    expect(ctrl.getSnapshot().phase).toBe('idle');
    expect(ctrl.getSnapshot().currentRoute).toBe('learn');

    // Simulated reduced-motion switches instantaneously and flashes taskbar for 1 frame
    ctrl.setSimulatedReducedMotion(true);
    expect(ctrl.navigateFromHash('#/on-tap')).toBe('tab-switch');
    expect(ctrl.getSnapshot().phase).toBe('idle');
    expect(ctrl.getSnapshot().currentRoute).toBe('practice');
    expect(ctrl.getSnapshot().reducedMotionFlashRoute).toBe('practice');

    vi.advanceTimersByTime(TRANSITION_DURATIONS.reducedMotionFlashMs + 10);
    expect(ctrl.getSnapshot().reducedMotionFlashRoute).toBeNull();

    ctrl.dispose();
    vi.useRealTimers();
  });
});
