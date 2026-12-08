import rawTabs from '../../content/latex/tabs.json';
import type { LatexTabId, LatexTabMeta } from '../../core/types';

export const DEFAULT_LATEX_TAB: LatexTabId = 'lessons';

export const LATEX_TABS: readonly LatexTabMeta[] = rawTabs as LatexTabMeta[];

const VALID_TAB_IDS = new Set<string>(LATEX_TABS.map((tab) => tab.id));

/**
 * Type guard checking whether a raw string matches a registered LaTeX tab id.
 */
export function isLatexTabId(value: string): value is LatexTabId {
  return VALID_TAB_IDS.has(value);
}

/**
 * Parses a URL hash such as "#/latex/typing" or "#typing" into a valid LatexTabId.
 * Falls back to DEFAULT_LATEX_TAB for empty or unrecognized hashes.
 */
export function parseLatexTabFromHash(hash: string): LatexTabId {
  const cleaned = hash
    .trim()
    .replace(/^#/, '')
    .split('?')[0]
    .replace(/^\/+|\/+$/g, '');

  if (!cleaned) {
    return DEFAULT_LATEX_TAB;
  }

  const segments = cleaned.split('/').filter(Boolean);
  const candidate =
    segments[0] === 'latex' && segments.length >= 2 ? segments[1] : segments[0];

  if (candidate && isLatexTabId(candidate)) {
    return candidate;
  }

  return DEFAULT_LATEX_TAB;
}

/**
 * Builds the canonical hash route for a LaTeX tab.
 */
export function buildLatexTabHash(tab: LatexTabId): string {
  return `#/latex/${tab}`;
}

/**
 * Returns metadata for a given LaTeX tab id.
 */
export function getLatexTabMeta(tab: LatexTabId): LatexTabMeta {
  return LATEX_TABS.find((item) => item.id === tab) ?? LATEX_TABS[0];
}
