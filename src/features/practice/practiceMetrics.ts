import { areMathExpressionsEqual } from '../../core/latex/normalizeMathAST';
import {
  recordActivityResult,
  type ProgressStore,
} from '../../core/storage';
import {
  computeTypingAccuracy,
  computeWpm,
  diffCharacters,
  type AccuracyBreakdown,
  type DiffSegment,
} from '../latex/typing/metrics';
import type { PracticeItem } from './practiceCatalog';

export {
  computeTypingAccuracy,
  computeWpm,
  diffCharacters,
  type AccuracyBreakdown,
  type DiffSegment,
};

export interface PracticeBestRecord {
  itemId: string;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  lastUpdatedAt: number;
}

const PRACTICE_BEST_PREFIX = 'practice:best:';

/**
 * Normalizes a non-math LaTeX passage into whitespace-insensitive tokens so
 * multiline formatting differences (indentation, extra spaces around braces/equals)
 * do not penalize semantically identical code.
 */
export function normalizeLatexTokens(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/%[^\n]*/g, '') // ignore TeX line comments
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}[\]()=,&;:])\s*/g, '$1')
    .trim();
}

/**
 * Checks whether user input satisfies a PracticeItem:
 * - Math items: normalized KaTeX AST match against `target` or any entry in `answers[]`.
 * - Non-math passage items: normalized token equality against `target` or `answers[]`.
 */
export function matchesPracticeTarget(
  input: string,
  item: Pick<PracticeItem, 'kind' | 'target' | 'answers'>,
): boolean {
  const trimmed = input.trim();
  if (!trimmed) {
    return false;
  }

  const candidates = [item.target, ...(item.answers ?? [])];
  if (item.kind === 'math') {
    return candidates.some((candidate) =>
      areMathExpressionsEqual(trimmed, candidate),
    );
  }

  const normalizedInput = normalizeLatexTokens(trimmed);
  if (!normalizedInput) {
    return false;
  }
  return candidates.some(
    (candidate) => normalizeLatexTokens(candidate) === normalizedInput,
  );
}

/**
 * Saves an updated best WPM & accuracy record for a practice item through ProgressStore,
 * and logs an ActivityResult with type='typing'.
 */
export function recordPracticeCompletion(
  store: ProgressStore,
  itemId: string,
  wpm: number,
  accuracy: number,
  durationMs: number,
  timestamp = Date.now(),
): PracticeBestRecord {
  const key = `${PRACTICE_BEST_PREFIX}${itemId}`;
  const prev = store.get<PracticeBestRecord>(key);

  const next: PracticeBestRecord = {
    itemId,
    bestWpm: Math.max(prev?.bestWpm ?? 0, Math.round(wpm * 10) / 10),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, Math.round(accuracy)),
    attempts: (prev?.attempts ?? 0) + 1,
    lastUpdatedAt: timestamp,
  };

  store.set(key, next);
  recordActivityResult(store, {
    type: 'typing',
    itemId,
    score: Math.max(0, Math.min(100, Math.round(accuracy))),
    durationMs: Math.max(0, Math.round(durationMs)),
    timestamp,
  });

  return next;
}

export function getPracticeBest(
  store: ProgressStore,
  itemId: string,
): PracticeBestRecord | null {
  return store.get<PracticeBestRecord>(`${PRACTICE_BEST_PREFIX}${itemId}`);
}

export function listPracticeBests(
  store: ProgressStore,
): PracticeBestRecord[] {
  return store
    .list<PracticeBestRecord>(PRACTICE_BEST_PREFIX)
    .map((entry) => entry.value);
}
