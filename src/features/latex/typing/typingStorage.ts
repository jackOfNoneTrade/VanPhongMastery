import { recordActivityResult, type ProgressStore } from '../../../core/storage';
import {
  getLessonsByLevel,
  getLevelTodo,
  LESSON_LEVELS,
} from '../lessons/lessonCatalog';
import {
  computeLevelProgress,
  getCompletedLessonIds,
  LEVEL_UNLOCK_THRESHOLD,
} from '../lessons/progression';
import { getSingleItemsByLevel, TYPING_LEVELS } from './typingCatalog';

const BEST_PREFIX = 'latex:typing:best:';

export interface TypingItemBest {
  itemId: string;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  lastUpdatedAt: number;
}

export interface SaveTypingAttemptInput {
  itemId: string;
  wpm: number;
  accuracy: number;
  durationMs: number;
  timestamp?: number;
}

export interface SaveTypingAttemptResult {
  best: TypingItemBest;
  isNewBestWpm: boolean;
  isNewBestAccuracy: boolean;
}

function buildBestKey(itemId: string): string {
  return `${BEST_PREFIX}${itemId}`;
}

export function getTypingItemBest(
  store: ProgressStore,
  itemId: string,
): TypingItemBest | null {
  return store.get<TypingItemBest>(buildBestKey(itemId));
}

export function listTypingBests(
  store: ProgressStore,
): Record<string, TypingItemBest> {
  const map: Record<string, TypingItemBest> = {};
  for (const entry of store.list<TypingItemBest>(BEST_PREFIX)) {
    if (entry.value && entry.value.itemId) {
      map[entry.value.itemId] = entry.value;
    }
  }
  return map;
}

/**
 * Persists best WPM and best accuracy for a typing item and records a standardized
 * ActivityResult through ProgressStore.
 */
export function saveTypingAttempt(
  store: ProgressStore,
  input: SaveTypingAttemptInput,
): SaveTypingAttemptResult {
  const timestamp = input.timestamp ?? Date.now();
  const prev = getTypingItemBest(store, input.itemId);

  const isNewBestWpm = prev === null || input.wpm > prev.bestWpm;
  const isNewBestAccuracy = prev === null || input.accuracy > prev.bestAccuracy;

  const best: TypingItemBest = {
    itemId: input.itemId,
    bestWpm: prev ? Math.max(prev.bestWpm, input.wpm) : input.wpm,
    bestAccuracy: prev
      ? Math.max(prev.bestAccuracy, input.accuracy)
      : input.accuracy,
    attempts: (prev?.attempts ?? 0) + 1,
    lastUpdatedAt: timestamp,
  };

  store.set<TypingItemBest>(buildBestKey(input.itemId), best);

  recordActivityResult(store, {
    type: 'typing',
    itemId: input.itemId,
    score: Math.max(0, Math.min(100, Math.round(input.accuracy))),
    durationMs: Math.max(0, Math.round(input.durationMs)),
    timestamp,
  });

  return { best, isNewBestWpm, isNewBestAccuracy };
}

/**
 * Records a completed 60-second timed session summary as an ActivityResult.
 */
export function recordTimedSessionActivity(
  store: ProgressStore,
  avgAccuracy: number,
  durationMs: number,
  timestamp = Date.now(),
): void {
  recordActivityResult(store, {
    type: 'typing',
    itemId: 'timed-60s',
    score: Math.max(0, Math.min(100, Math.round(avgAccuracy))),
    durationMs: Math.max(0, Math.round(durationMs)),
    timestamp,
  });
}

/**
 * Computes which typing levels are unlocked for the timed 60s random pool.
 * Level 1 is always unlocked. Level N > 1 unlocks when either:
 * - Level N is unlocked in the Lessons progression (>= 80% of level N-1 lessons), OR
 * - >= 80% of level N-1 single typing items have been completed.
 */
export function getUnlockedTypingLevels(store: ProgressStore): number[] {
  const completedLessons = getCompletedLessonIds(store);
  const lessonStatuses = computeLevelProgress(
    LESSON_LEVELS,
    getLessonsByLevel,
    completedLessons,
    getLevelTodo,
  );
  const lessonUnlockedSet = new Set(
    lessonStatuses.filter((s) => s.unlocked).map((s) => s.meta.level),
  );

  const bests = listTypingBests(store);
  const unlocked: number[] = [];

  for (let i = 0; i < TYPING_LEVELS.length; i += 1) {
    const level = TYPING_LEVELS[i].level;
    if (level === 1) {
      unlocked.push(1);
      continue;
    }

    const prevLevel = TYPING_LEVELS[i - 1].level;
    const prevUnlocked = unlocked.includes(prevLevel);
    const prevItems = getSingleItemsByLevel(prevLevel);
    const prevSolved = prevItems.filter((item) => Boolean(bests[item.id])).length;
    const typingRatio = prevItems.length > 0 ? prevSolved / prevItems.length : 0;

    if (
      lessonUnlockedSet.has(level) ||
      (prevUnlocked && typingRatio >= LEVEL_UNLOCK_THRESHOLD)
    ) {
      unlocked.push(level);
    }
  }

  return unlocked;
}
