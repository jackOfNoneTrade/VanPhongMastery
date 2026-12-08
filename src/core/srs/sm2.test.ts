import { describe, expect, it } from 'vitest';
import {
  buildDailySrsQueue,
  computeDayStreak,
  computeSevenDayAccuracy,
  countCardsByPhase,
  createInitialSrsCard,
  DAY_MS,
  MIN_SRS_EASE,
  MINUTE_MS,
  reviewSrsCard,
} from './index';

describe('SM-2 reviewSrsCard', () => {
  const T0 = 1_700_000_000_000;

  it('progresses a new card through learning steps and graduates on Good', () => {
    const initial = createInitialSrsCard('c1', T0);
    const afterFirstGood = reviewSrsCard(initial, 'good', T0);
    expect(afterFirstGood.phase).toBe('learning');
    expect(afterFirstGood.step).toBe(1);
    expect(afterFirstGood.dueAt).toBe(T0 + 10 * MINUTE_MS);

    const graduated = reviewSrsCard(afterFirstGood, 'good', T0 + 10 * MINUTE_MS);
    expect(graduated.phase).toBe('review');
    expect(graduated.intervalDays).toBe(1);
    expect(graduated.dueAt).toBe(T0 + 10 * MINUTE_MS + DAY_MS);
  });

  it('graduates immediately to 4 days on Easy and resets to step 0 on Again', () => {
    const initial = createInitialSrsCard('c2', T0);
    const easy = reviewSrsCard(initial, 'easy', T0);
    expect(easy.phase).toBe('review');
    expect(easy.intervalDays).toBe(4);

    const learningStep1 = reviewSrsCard(initial, 'good', T0);
    const again = reviewSrsCard(learningStep1, 'again', T0);
    expect(again.phase).toBe('learning');
    expect(again.step).toBe(0);
    expect(again.dueAt).toBe(T0 + MINUTE_MS);
  });

  it('scales review intervals and respects ease floor on lapses', () => {
    let card = {
      ...createInitialSrsCard('c3', T0),
      phase: 'review' as const,
      intervalDays: 10,
      ease: 2.5,
    };

    const good = reviewSrsCard(card, 'good', T0);
    expect(good.intervalDays).toBe(25);
    expect(good.ease).toBe(2.5);

    const hard = reviewSrsCard(card, 'hard', T0);
    expect(hard.intervalDays).toBe(12);
    expect(hard.ease).toBe(2.35);

    const easy = reviewSrsCard(card, 'easy', T0);
    expect(easy.intervalDays).toBe(33);
    expect(easy.ease).toBe(2.65);

    // Repeated lapses should never drop ease below 1.3
    card = { ...card, ease: 1.35 };
    const lapsed = reviewSrsCard(card, 'again', T0);
    expect(lapsed.phase).toBe('learning');
    expect(lapsed.relearning).toBe(true);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.intervalDays).toBe(5);
    expect(lapsed.ease).toBe(MIN_SRS_EASE);
  });
});

describe('Daily SRS queue & statistics', () => {
  const T0 = new Date('2026-05-10T10:00:00').getTime();

  it('orders due learning -> due review -> capped new -> soon learning', () => {
    const ids = ['new1', 'new2', 'new3', 'revDue', 'learnNow', 'learnSoon', 'future'];
    const states = {
      learnNow: {
        ...createInitialSrsCard('learnNow', T0),
        phase: 'learning' as const,
        dueAt: T0 - 5000,
      },
      revDue: {
        ...createInitialSrsCard('revDue', T0),
        phase: 'review' as const,
        intervalDays: 3,
        dueAt: T0 - 1000,
      },
      learnSoon: {
        ...createInitialSrsCard('learnSoon', T0),
        phase: 'learning' as const,
        dueAt: T0 + 5 * MINUTE_MS,
      },
      future: {
        ...createInitialSrsCard('future', T0),
        phase: 'review' as const,
        intervalDays: 7,
        dueAt: T0 + 5 * DAY_MS,
      },
    };

    const res = buildDailySrsQueue(ids, states, {
      now: T0,
      maxNewPerDay: 2,
      newIntroducedToday: 1,
    });

    expect(res.queue).toEqual(['learnNow', 'revDue', 'new1', 'learnSoon']);
    expect(res.newAvailableCount).toBe(1);
    expect(res.nextDueAt).toBe(T0 + 5 * DAY_MS);

    const phases = countCardsByPhase(ids, states);
    expect(phases).toEqual({
      newCount: 3,
      learningCount: 2,
      masteredCount: 2,
      totalCount: 7,
    });
  });

  it('computes consecutive day streak and 7-day accuracy', () => {
    const timestamps = [T0, T0 - DAY_MS, T0 - 2 * DAY_MS, T0 - 5 * DAY_MS];
    expect(computeDayStreak(timestamps, T0)).toBe(3);
    expect(computeDayStreak([T0 - DAY_MS, T0 - 2 * DAY_MS], T0)).toBe(2);
    expect(computeDayStreak([T0 - 3 * DAY_MS], T0)).toBe(0);

    const reviews = [
      { score: 90, timestamp: T0 - 1000 },
      { score: 100, timestamp: T0 - DAY_MS },
      { score: 0, timestamp: T0 - 2 * DAY_MS },
      { score: 70, timestamp: T0 - 6 * DAY_MS },
      // Older than 7 days -> excluded
      { score: 0, timestamp: T0 - 10 * DAY_MS },
    ];
    expect(computeSevenDayAccuracy(reviews, T0)).toBe(75);
    expect(computeSevenDayAccuracy([], T0)).toBeNull();
  });
});
