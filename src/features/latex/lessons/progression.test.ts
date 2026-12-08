import { describe, expect, it } from 'vitest';
import { normalizeMathAST } from '../../../core/latex/normalizeMathAST';
import {
  LocalStorageProgressStore,
  listActivityResults,
  type StorageLike,
} from '../../../core/storage';
import type { LessonContent, LessonLevelMeta } from '../../../core/types';
import {
  ALL_LESSONS,
  getLessonsByLevel,
  getLevelTodo,
  LESSON_LEVELS,
} from './lessonCatalog';
import {
  areAllTryItsSolved,
  computeLevelProgress,
  getCompletedLessonIds,
  recordLessonCompletionIfNew,
  saveTryItState,
} from './progression';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe('Lesson progression & 80% level unlocking', () => {
  it('unlocks L1 by default and keeps L2 locked until >= 80% of L1 is completed', () => {
    const l1Lessons = getLessonsByLevel(1);
    expect(l1Lessons.length).toBeGreaterThanOrEqual(3);

    // 0% completed
    const initial = computeLevelProgress(
      LESSON_LEVELS,
      getLessonsByLevel,
      new Set(),
      getLevelTodo,
    );
    expect(initial[0].unlocked).toBe(true);
    expect(initial[1].unlocked).toBe(false);

    // 2 of 3 completed (66.7% < 80%) -> L2 still locked
    const partial = computeLevelProgress(
      LESSON_LEVELS,
      getLessonsByLevel,
      new Set([l1Lessons[0].id, l1Lessons[1].id]),
      getLevelTodo,
    );
    expect(partial[1].unlocked).toBe(false);

    // 3 of 3 completed (100% >= 80%) -> L2 unlocked, L3 still locked
    const completedL1 = computeLevelProgress(
      LESSON_LEVELS,
      getLessonsByLevel,
      new Set(l1Lessons.map((l) => l.id)),
      getLevelTodo,
    );
    expect(completedL1[1].unlocked).toBe(true);
    expect(completedL1[2].unlocked).toBe(false);
  });

  it('unlocks next level at exact 80% threshold (4/5 lessons)', () => {
    const syntheticLevels: LessonLevelMeta[] = [
      { level: 1, code: 'L1', title: 'One', summary: '', topics: [] },
      { level: 2, code: 'L2', title: 'Two', summary: '', topics: [] },
    ];
    const makeLessons = (lvl: number): LessonContent[] =>
      Array.from({ length: 5 }, (_, i) => ({
        id: `l${lvl}-${i}`,
        level: lvl,
        title: `Lesson ${i}`,
        summary: '',
        blocks: [],
      }));

    const l1 = makeLessons(1);
    const l2 = makeLessons(2);
    const getter = (lvl: number) => (lvl === 1 ? l1 : l2);

    const at60 = computeLevelProgress(
      syntheticLevels,
      getter,
      new Set(['l1-0', 'l1-1', 'l1-2']),
    );
    expect(at60[1].unlocked).toBe(false);

    const at80 = computeLevelProgress(
      syntheticLevels,
      getter,
      new Set(['l1-0', 'l1-1', 'l1-2', 'l1-3']),
    );
    expect(at80[1].unlocked).toBe(true);
  });

  it('records ActivityResult through ProgressStore once per lesson and tracks TryIt completion', () => {
    const store = new LocalStorageProgressStore(createMemoryStorage(), 'test:v1:');
    const lesson = ALL_LESSONS[0];
    const tryItIndex = lesson.blocks.findIndex((b) => b.type === 'tryIt');
    expect(tryItIndex).toBeGreaterThanOrEqual(0);

    expect(areAllTryItsSolved(store, lesson)).toBe(false);
    saveTryItState(store, lesson.id, tryItIndex, {
      value: 'E = mc^2',
      solved: true,
    });
    expect(areAllTryItsSolved(store, lesson)).toBe(true);

    expect(recordLessonCompletionIfNew(store, lesson.id, 12500, 1700000001000)).toBe(true);
    expect(recordLessonCompletionIfNew(store, lesson.id, 5000, 1700000009000)).toBe(false);

    const logged = listActivityResults(store, 'lesson');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toEqual({
      type: 'lesson',
      itemId: lesson.id,
      score: 100,
      durationMs: 12500,
      timestamp: 1700000001000,
    });
    expect(getCompletedLessonIds(store).has(lesson.id)).toBe(true);
  });

  it('validates all L1-L6 JSON lessons have valid content and KaTeX ASTs', () => {
    expect(LESSON_LEVELS).toHaveLength(6);

    for (const levelNum of [1, 2, 3, 4, 5, 6]) {
      expect(getLessonsByLevel(levelNum).length).toBeGreaterThanOrEqual(2);
    }

    for (const lesson of ALL_LESSONS) {
      expect(lesson.id).toBeTruthy();
      expect(lesson.blocks.length).toBeGreaterThan(0);
      for (const block of lesson.blocks) {
        if (block.type === 'mathDemo') {
          expect(normalizeMathAST(block.latex)).not.toBeNull();
        }
        if (block.type === 'tryIt') {
          expect(normalizeMathAST(block.goalLatex)).not.toBeNull();
        }
      }
    }
  });
});
