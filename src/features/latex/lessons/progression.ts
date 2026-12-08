import {
  listActivityResults,
  recordActivityResult,
  type ProgressStore,
} from '../../../core/storage';
import type { LessonContent, LessonLevelMeta } from '../../../core/types';

export const LEVEL_UNLOCK_THRESHOLD = 0.8;

const TRY_IT_PREFIX = 'latex:lesson:tryit:';

export interface TryItSavedState {
  value: string;
  solved: boolean;
}

export interface LevelProgressStatus {
  meta: LessonLevelMeta;
  lessons: readonly LessonContent[];
  completedCount: number;
  totalCount: number;
  completionRatio: number;
  unlocked: boolean;
  todo?: string;
}

function buildTryItKey(lessonId: string, blockIndex: number): string {
  return `${TRY_IT_PREFIX}${lessonId}:${blockIndex}`;
}

export function getTryItSavedState(
  store: ProgressStore,
  lessonId: string,
  blockIndex: number,
): TryItSavedState | null {
  return store.get<TryItSavedState>(buildTryItKey(lessonId, blockIndex));
}

export function saveTryItState(
  store: ProgressStore,
  lessonId: string,
  blockIndex: number,
  state: TryItSavedState,
): void {
  store.set<TryItSavedState>(buildTryItKey(lessonId, blockIndex), state);
}

/**
 * Returns the set of lesson IDs completed by the learner according to ProgressStore.
 */
export function getCompletedLessonIds(store: ProgressStore): Set<string> {
  const results = listActivityResults(store, 'lesson');
  const ids = new Set<string>();
  for (const item of results) {
    if (item.score >= 80) {
      ids.add(item.itemId);
    }
  }
  return ids;
}

/**
 * Returns indices of tryIt blocks inside a lesson.
 */
export function getTryItBlockIndices(lesson: LessonContent): number[] {
  const indices: number[] = [];
  lesson.blocks.forEach((block, index) => {
    if (block.type === 'tryIt') {
      indices.push(index);
    }
  });
  return indices;
}

/**
 * Checks whether every tryIt block in a lesson has been solved in ProgressStore.
 */
export function areAllTryItsSolved(
  store: ProgressStore,
  lesson: LessonContent,
): boolean {
  const indices = getTryItBlockIndices(lesson);
  if (indices.length === 0) {
    return false;
  }
  return indices.every(
    (blockIndex) => getTryItSavedState(store, lesson.id, blockIndex)?.solved === true,
  );
}

/**
 * Records a lesson completion ActivityResult via ProgressStore once per lesson.
 * Returns true if a new ActivityResult was written, false if already completed.
 */
export function recordLessonCompletionIfNew(
  store: ProgressStore,
  lessonId: string,
  durationMs: number,
  now = Date.now(),
): boolean {
  const completed = getCompletedLessonIds(store);
  if (completed.has(lessonId)) {
    return false;
  }

  recordActivityResult(store, {
    type: 'lesson',
    itemId: lessonId,
    score: 100,
    durationMs: Math.max(0, Math.round(durationMs)),
    timestamp: now,
  });
  return true;
}

/**
 * Computes completion ratio and lock status for each level.
 * Level 1 is always unlocked; level N > 1 unlocks once level N - 1 reaches >= 80% completion.
 */
export function computeLevelProgress(
  levels: readonly LessonLevelMeta[],
  getLessons: (level: number) => readonly LessonContent[],
  completedLessonIds: ReadonlySet<string>,
  getTodo?: (level: number) => string | undefined,
): LevelProgressStatus[] {
  const statuses: LevelProgressStatus[] = [];

  for (let i = 0; i < levels.length; i += 1) {
    const meta = levels[i];
    const lessons = getLessons(meta.level);
    const totalCount = lessons.length;
    const completedCount = lessons.filter((lesson) =>
      completedLessonIds.has(lesson.id),
    ).length;
    const completionRatio = totalCount > 0 ? completedCount / totalCount : 0;

    let unlocked = false;
    if (i === 0) {
      unlocked = true;
    } else {
      const prev = statuses[i - 1];
      unlocked =
        prev.unlocked &&
        prev.totalCount > 0 &&
        prev.completionRatio >= LEVEL_UNLOCK_THRESHOLD;
    }

    statuses.push({
      meta,
      lessons,
      completedCount,
      totalCount,
      completionRatio,
      unlocked,
      todo: getTodo ? getTodo(meta.level) : undefined,
    });
  }

  return statuses;
}
