import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  TransitionController,
  type TransitionSnapshot,
} from './TransitionController';
import {
  buildHashForRoute,
  parseRouteFromHash,
  ROUTE_LABELS_VI,
  type AppRoute,
  type TransitionKind,
} from './routes';

export interface TransitionContextValue {
  snapshot: TransitionSnapshot;
  navigate: (nextRoute: AppRoute) => TransitionKind;
  notifyAnimationEnd: (
    expectedPhase?: 'leaving' | 'entering',
    token?: number,
  ) => boolean;
  skipToEnd: () => boolean;
  setSpeedMultiplier: (speed: number) => void;
  setSimulatedReducedMotion: (enabled: boolean) => void;
  announcement: string;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

function readInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'office';
  const hash = window.location.hash;
  if (hash) return parseRouteFromHash(hash);
  return parseRouteFromHash(window.location.pathname);
}

function getOsReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function TransitionProvider({ children }: { children: ReactNode }) {
  const controllerRef = useRef<TransitionController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new TransitionController({
      initialRoute: readInitialRoute(),
      getSystemReducedMotion: getOsReducedMotion,
    });
  }
  const controller = controllerRef.current;

  const snapshot = useSyncExternalStore(
    useCallback((cb) => controller.subscribe(cb), [controller]),
    useCallback(() => controller.getSnapshot(), [controller]),
  );

  const [announcement, setAnnouncement] = useState('');
  const prevIdleRouteRef = useRef<AppRoute>(snapshot.currentRoute);
  const ignoringHashSyncRef = useRef(false);

  // Dispose timers on unmount
  useEffect(() => {
    return () => {
      controller.dispose();
    };
  }, [controller]);

  // Announce "Đã mở <tên tab>" via aria-live whenever a route transition settles
  useEffect(() => {
    if (
      snapshot.phase === 'idle' &&
      snapshot.currentRoute !== prevIdleRouteRef.current
    ) {
      prevIdleRouteRef.current = snapshot.currentRoute;
      setAnnouncement(`Đã mở ${ROUTE_LABELS_VI[snapshot.currentRoute]}`);
    }
  }, [snapshot.phase, snapshot.currentRoute]);

  // Programmatic navigation syncs canonical Vietnamese hash (#/, #/hoc, #/on-tap, #/compiler, #/ui-kit)
  const navigate = useCallback(
    (nextRoute: AppRoute): TransitionKind => {
      const kind = controller.navigate(nextRoute);
      const nextHash = buildHashForRoute(nextRoute);
      if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
        ignoringHashSyncRef.current = true;
        window.history.pushState(null, '', nextHash);
        window.setTimeout(() => {
          ignoringHashSyncRef.current = false;
        }, 0);
      }
      return kind;
    },
    [controller],
  );

  // Browser Back/Forward (hashchange / popstate) triggers matching A/B/C animation
  useEffect(() => {
    const syncFromBrowserLocation = () => {
      if (ignoringHashSyncRef.current) return;
      const source = window.location.hash || window.location.pathname;
      controller.navigateFromHash(source);
    };

    window.addEventListener('hashchange', syncFromBrowserLocation);
    window.addEventListener('popstate', syncFromBrowserLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromBrowserLocation);
      window.removeEventListener('popstate', syncFromBrowserLocation);
    };
  }, [controller]);

  // Global keyboard shortcuts: Alt+1/2/3 switch tabs, Esc returns Home, Space skips Home->Monitor zoom
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = controller.getSnapshot();

      // Skip Home->Monitor zoom immediately on Space
      if (
        event.code === 'Space' &&
        current.phase !== 'idle' &&
        current.kind === 'home-to-monitor'
      ) {
        event.preventDefault();
        controller.skipToEnd();
        return;
      }

      // Alt+1 / Alt+2 / Alt+3 switch directly between tabs
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key === '1') {
          event.preventDefault();
          navigate('learn');
          return;
        }
        if (event.key === '2') {
          event.preventDefault();
          navigate('practice');
          return;
        }
        if (event.key === '3') {
          event.preventDefault();
          navigate('compiler');
          return;
        }
      }

      // Esc returns to Home unless a dialog or Start menu is open
      if (event.key === 'Escape') {
        if (document.querySelector('[role="dialog"]')) return;
        if (document.querySelector('[role="menu"]')) return;
        if (current.currentRoute !== 'office' || current.targetRoute !== 'office') {
          navigate('office');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controller, navigate]);

  const notifyAnimationEnd = useCallback(
    (expectedPhase?: 'leaving' | 'entering', token?: number) =>
      controller.notifyAnimationEnd(expectedPhase, token),
    [controller],
  );

  const skipToEnd = useCallback(() => controller.skipToEnd(), [controller]);

  const setSpeedMultiplier = useCallback(
    (speed: number) => controller.setSpeedMultiplier(speed),
    [controller],
  );

  const setSimulatedReducedMotion = useCallback(
    (enabled: boolean) => controller.setSimulatedReducedMotion(enabled),
    [controller],
  );

  const value = useMemo<TransitionContextValue>(
    () => ({
      snapshot,
      navigate,
      notifyAnimationEnd,
      skipToEnd,
      setSpeedMultiplier,
      setSimulatedReducedMotion,
      announcement,
    }),
    [
      snapshot,
      navigate,
      notifyAnimationEnd,
      skipToEnd,
      setSpeedMultiplier,
      setSimulatedReducedMotion,
      announcement,
    ],
  );

  return (
    <TransitionContext.Provider value={value}>
      {children}
      {/* Polite screen-reader live region announcing opened tab */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="transition-announcer"
        className="sr-only"
      >
        {announcement}
      </div>
    </TransitionContext.Provider>
  );
}

export function useTransition(): TransitionContextValue {
  const ctx = useContext(TransitionContext);
  if (!ctx) {
    throw new Error('useTransition must be used within a TransitionProvider');
  }
  return ctx;
}
