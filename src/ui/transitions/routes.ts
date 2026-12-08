import type { MonitorAppId } from '../pixel/OfficeScene';
import type { MonitorViewTab } from '../pixel/MonitorView';

export type AppRoute = 'office' | MonitorViewTab;

export type TransitionKind =
  | 'none'
  | 'home-to-monitor'
  | 'monitor-to-home'
  | 'tab-switch';

export const ROUTE_TO_HASH: Readonly<Record<AppRoute, string>> = {
  office: '#/',
  learn: '#/hoc',
  practice: '#/on-tap',
  compiler: '#/compiler',
  'ui-kit': '#/ui-kit',
};

export const ROUTE_LABELS_VI: Readonly<Record<AppRoute, string>> = {
  office: 'Văn phòng',
  learn: 'Học',
  practice: 'Ôn tập',
  compiler: 'Compiler',
  'ui-kit': 'UI Kit',
};

export const MONITOR_APP_SHORTCUTS: Readonly<
  Record<MonitorAppId, { key: string; hint: string }>
> = {
  learn: { key: '1', hint: 'Alt+1' },
  practice: { key: '2', hint: 'Alt+2' },
  compiler: { key: '3', hint: 'Alt+3' },
};

/**
 * Parses a URL hash or pathname into a canonical AppRoute.
 * Supports canonical Vietnamese routes (#/, #/hoc, #/on-tap, #/compiler, #/ui-kit)
 * as well as legacy aliases (#/learn, #/lessons, #/practice, #/typing).
 */
export function parseRouteFromHash(hashOrPath: string): AppRoute {
  const cleaned = hashOrPath
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .split('?')[0]
    .replace(/^\/+|\/+$/g, '');

  if (!cleaned) return 'office';

  if (cleaned === 'hoc' || cleaned === 'learn' || cleaned === 'lessons') {
    return 'learn';
  }
  if (cleaned === 'on-tap' || cleaned === 'practice' || cleaned === 'typing') {
    return 'practice';
  }
  if (cleaned === 'compiler') {
    return 'compiler';
  }
  if (cleaned === 'ui-kit') {
    return 'ui-kit';
  }
  return 'office';
}

/**
 * Converts an AppRoute into its canonical hash route string.
 */
export function buildHashForRoute(route: AppRoute): string {
  return ROUTE_TO_HASH[route];
}

/**
 * Resolves which transition animation (A, B, C, or none) applies between two routes.
 */
export function resolveTransitionKind(
  from: AppRoute,
  to: AppRoute,
): TransitionKind {
  if (from === to) return 'none';
  if (from === 'office' && to !== 'office') return 'home-to-monitor';
  if (from !== 'office' && to === 'office') return 'monitor-to-home';
  return 'tab-switch';
}

/**
 * Type guard checking if a route is one of the 3 core monitor apps.
 */
export function isMonitorAppRoute(route: AppRoute): route is MonitorAppId {
  return route === 'learn' || route === 'practice' || route === 'compiler';
}
