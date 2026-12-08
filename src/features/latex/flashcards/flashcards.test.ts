import { describe, expect, it } from 'vitest';
import { normalizeMathAST } from '../../../core/latex/normalizeMathAST';
import {
  LocalStorageProgressStore,
  listActivityResults,
  type StorageLike,
} from '../../../core/storage';
import {
  ALL_FLASHCARDS,
  buildCmd2SymbolChoices,
  getFlashcardsByLevel,
  gradeTypedFlashcardAnswer,
} from './cardCatalog';
import {
  getFlashcardSettings,
  getFlashcardStats,
  saveFlashcardSettings,
  submitFlashcardReview,
} from './flashcardsStorage';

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

describe('Flashcards seed dataset (L1–L3)', () => {
  it('contains >= 120 unique cards covering symbol2cmd, cmd2symbol, and cloze across L1-L3', () => {
    expect(ALL_FLASHCARDS.length).toBeGreaterThanOrEqual(120);
    expect(getFlashcardsByLevel(1).length).toBeGreaterThanOrEqual(30);
    expect(getFlashcardsByLevel(2).length).toBeGreaterThanOrEqual(40);
    expect(getFlashcardsByLevel(3).length).toBeGreaterThanOrEqual(40);

    const ids = new Set<string>();
    const kinds = new Set<string>();

    for (const card of ALL_FLASHCARDS) {
      expect(card.id).toBeTruthy();
      expect(ids.has(card.id)).toBe(false);
      ids.add(card.id);
      kinds.add(card.kind);
      expect(Array.isArray(card.tags)).toBe(true);
      expect(card.tags.length).toBeGreaterThan(0);

      if (card.kind === 'symbol2cmd') {
        expect(normalizeMathAST(card.front)).not.toBeNull();
        expect(normalizeMathAST(card.back)).not.toBeNull();
      } else if (card.kind === 'cmd2symbol') {
        expect(normalizeMathAST(card.back)).not.toBeNull();
      } else if (card.kind === 'cloze') {
        expect(card.front).toContain('____');
      }
    }

    expect(kinds).toEqual(new Set(['symbol2cmd', 'cmd2symbol', 'cloze']));
  });
});

describe('Flashcard grading and choice generation', () => {
  it('grades symbol2cmd and math cloze cards via normalizeMathAST', () => {
    const fracCard = ALL_FLASHCARDS.find((c) => c.id === 'c-l1-23')!;
    expect(gradeTypedFlashcardAnswer(fracCard, '\\frac{a}{b}')).toBe(true);
    expect(gradeTypedFlashcardAnswer(fracCard, '\\frac {a} {b}')).toBe(true);
    expect(gradeTypedFlashcardAnswer(fracCard, '\\frac a b')).toBe(true);
    expect(gradeTypedFlashcardAnswer(fracCard, '\\frac{b}{a}')).toBe(false);

    const leqCloze = ALL_FLASHCARDS.find((c) => c.id === 'c-l2-37')!;
    expect(gradeTypedFlashcardAnswer(leqCloze, '\\leq')).toBe(true);
    expect(gradeTypedFlashcardAnswer(leqCloze, '\\le')).toBe(true);
    expect(gradeTypedFlashcardAnswer(leqCloze, '\\geq')).toBe(false);

    const docCloze = ALL_FLASHCARDS.find((c) => c.id === 'c-l1-01')!;
    expect(gradeTypedFlashcardAnswer(docCloze, 'documentclass')).toBe(true);
    expect(gradeTypedFlashcardAnswer(docCloze, '\\documentclass')).toBe(true);
    expect(gradeTypedFlashcardAnswer(docCloze, 'usepackage')).toBe(false);
  });

  it('builds 4 unique choices with exactly 1 correct answer for cmd2symbol cards', () => {
    const cmdCards = ALL_FLASHCARDS.filter((c) => c.kind === 'cmd2symbol');
    for (const card of cmdCards) {
      const options = buildCmd2SymbolChoices(card, ALL_FLASHCARDS);
      expect(options).toHaveLength(4);
      expect(options.filter((o) => o.isCorrect)).toHaveLength(1);
      const uniqueIds = new Set(options.map((o) => o.id));
      expect(uniqueIds.size).toBe(4);
    }
  });
});

describe('Flashcards storage via ProgressStore', () => {
  it('persists SRS state, configurable maxNewPerDay, stats, and ActivityResult logs', () => {
    const store = new LocalStorageProgressStore(createMemoryStorage(), 'test:v1:');
    const now = new Date('2026-05-10T11:00:00').getTime();

    expect(getFlashcardSettings(store).maxNewPerDay).toBe(15);
    saveFlashcardSettings(store, { maxNewPerDay: 20 });
    expect(getFlashcardSettings(store).maxNewPerDay).toBe(20);

    const next = submitFlashcardReview(store, {
      cardId: 'c-l1-21',
      rating: 'easy',
      wasCorrect: true,
      durationMs: 2500,
      now,
    });
    expect(next.phase).toBe('review');
    expect(next.intervalDays).toBe(4);

    const stats = getFlashcardStats(
      store,
      ALL_FLASHCARDS.map((c) => c.id),
      now,
    );
    expect(stats.phases.masteredCount).toBe(1);
    expect(stats.streakDays).toBe(1);
    expect(stats.accuracy7d).toBe(100);
    expect(stats.reviewsToday).toBe(1);

    const activities = listActivityResults(store, 'flashcard');
    expect(activities).toHaveLength(1);
    expect(activities[0].itemId).toBe('c-l1-21');
    expect(activities[0].score).toBe(100);
  });
});
