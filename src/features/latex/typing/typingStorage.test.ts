import { describe, expect, it } from 'vitest';
import { normalizeMathAST } from '../../../core/latex/normalizeMathAST';
import {
  LocalStorageProgressStore,
  listActivityResults,
  type StorageLike,
} from '../../../core/storage';
import { getLessonsByLevel } from '../lessons/lessonCatalog';
import { recordLessonCompletionIfNew } from '../lessons/progression';
import {
  ALL_TYPING_ITEMS,
  getSingleItemsByLevel,
  MULTILINE_TYPING_ITEMS,
  SINGLE_TYPING_ITEMS,
} from './typingCatalog';
import {
  getTypingItemBest,
  getUnlockedTypingLevels,
  saveTypingAttempt,
} from './typingStorage';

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

describe('Typing seed dataset validation', () => {
  it('seeds at least 40 unique formulas and multiline passages that all parse in KaTeX', () => {
    expect(ALL_TYPING_ITEMS.length).toBeGreaterThanOrEqual(40);
    expect(SINGLE_TYPING_ITEMS.length).toBeGreaterThanOrEqual(40);
    expect(MULTILINE_TYPING_ITEMS.length).toBeGreaterThanOrEqual(4);

    const ids = new Set<string>();
    for (const item of ALL_TYPING_ITEMS) {
      expect(item.id).toBeTruthy();
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.level).toBeGreaterThanOrEqual(1);
      expect(item.difficulty).toBeGreaterThanOrEqual(1);
      expect(item.difficulty).toBeLessThanOrEqual(5);
      expect(Array.isArray(item.answers)).toBe(true);
      expect(normalizeMathAST(item.target)).not.toBeNull();
      for (const alt of item.answers) {
        expect(normalizeMathAST(alt)).not.toBeNull();
      }
    }
  });
});

describe('Typing best persistence & unlocked levels via ProgressStore', () => {
  it('keeps max WPM and max accuracy independently per item and logs ActivityResult', () => {
    const store = new LocalStorageProgressStore(createMemoryStorage(), 'test:v1:');

    const first = saveTypingAttempt(store, {
      itemId: 't-l1-01',
      wpm: 28.5,
      accuracy: 92,
      durationMs: 4000,
      timestamp: 1700000001000,
    });
    expect(first.isNewBestWpm).toBe(true);
    expect(first.isNewBestAccuracy).toBe(true);

    // Higher WPM, lower accuracy
    const second = saveTypingAttempt(store, {
      itemId: 't-l1-01',
      wpm: 36.2,
      accuracy: 85,
      durationMs: 3200,
      timestamp: 1700000002000,
    });
    expect(second.isNewBestWpm).toBe(true);
    expect(second.isNewBestAccuracy).toBe(false);

    // Lower WPM, higher accuracy
    const third = saveTypingAttempt(store, {
      itemId: 't-l1-01',
      wpm: 31.0,
      accuracy: 100,
      durationMs: 3500,
      timestamp: 1700000003000,
    });
    expect(third.isNewBestWpm).toBe(false);
    expect(third.isNewBestAccuracy).toBe(true);

    const best = getTypingItemBest(store, 't-l1-01');
    expect(best).toEqual({
      itemId: 't-l1-01',
      bestWpm: 36.2,
      bestAccuracy: 100,
      attempts: 3,
      lastUpdatedAt: 1700000003000,
    });

    const activities = listActivityResults(store, 'typing');
    expect(activities).toHaveLength(3);
    expect(activities[0].score).toBe(100);
  });

  it('unlocks L1 initially and unlocks L2 when L1 lessons or typing reach >= 80%', () => {
    const store = new LocalStorageProgressStore(createMemoryStorage(), 'test:v1:');
    expect(getUnlockedTypingLevels(store)).toEqual([1]);

    // Completing all L1 lessons unlocks L2 for Timed 60s
    for (const lesson of getLessonsByLevel(1)) {
      recordLessonCompletionIfNew(store, lesson.id, 1000);
    }
    expect(getUnlockedTypingLevels(store)).toEqual([1, 2]);

    // Completing >= 80% of L2 typing unlocks L3
    const l2Items = getSingleItemsByLevel(2);
    const needed = Math.ceil(l2Items.length * 0.8);
    for (let i = 0; i < needed; i += 1) {
      saveTypingAttempt(store, {
        itemId: l2Items[i].id,
        wpm: 30,
        accuracy: 95,
        durationMs: 3000,
      });
    }
    expect(getUnlockedTypingLevels(store)).toEqual([1, 2, 3]);
  });
});
