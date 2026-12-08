/**
 * Pure simplified SM-2 Spaced Repetition System (SRS) engine.
 * Supports four ratings: Again, Hard, Good, Easy.
 */

export type SrsCardPhase = 'new' | 'learning' | 'review';
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface SrsCardState {
  id: string;
  phase: SrsCardPhase;
  step: number;
  ease: number;
  intervalDays: number;
  dueAt: number;
  lapses: number;
  relearning?: boolean;
}

export const DEFAULT_SRS_EASE = 2.5;
export const MIN_SRS_EASE = 1.3;
export const LEARNING_STEPS_MINUTES = [1, 10] as const;
export const GRADUATING_INTERVAL_DAYS = 1;
export const EASY_INTERVAL_DAYS = 4;
export const DEFAULT_MAX_NEW_PER_DAY = 15;
export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

function roundEase(value: number): number {
  return Math.max(MIN_SRS_EASE, Math.round(value * 100) / 100);
}

export function createInitialSrsCard(id: string, now = Date.now()): SrsCardState {
  return {
    id,
    phase: 'new',
    step: 0,
    ease: DEFAULT_SRS_EASE,
    intervalDays: 0,
    dueAt: now,
    lapses: 0,
    relearning: false,
  };
}

/**
 * Computes the next SM-2 state for a card given a rating and current timestamp.
 * Pure function: returns a new SrsCardState without mutating the input.
 */
export function reviewSrsCard(
  card: SrsCardState,
  rating: SrsRating,
  now: number,
): SrsCardState {
  if (card.phase === 'new' || card.phase === 'learning') {
    const currentStep = Math.max(
      0,
      Math.min(card.step, LEARNING_STEPS_MINUTES.length - 1),
    );

    if (rating === 'again') {
      return {
        ...card,
        phase: 'learning',
        step: 0,
        dueAt: now + LEARNING_STEPS_MINUTES[0] * MINUTE_MS,
      };
    }

    if (rating === 'hard') {
      return {
        ...card,
        phase: 'learning',
        step: currentStep,
        dueAt: now + LEARNING_STEPS_MINUTES[currentStep] * MINUTE_MS,
      };
    }

    if (rating === 'good') {
      const nextStep = currentStep + 1;
      if (nextStep < LEARNING_STEPS_MINUTES.length) {
        return {
          ...card,
          phase: 'learning',
          step: nextStep,
          dueAt: now + LEARNING_STEPS_MINUTES[nextStep] * MINUTE_MS,
        };
      }
      const graduatedDays =
        card.relearning && card.intervalDays >= 1
          ? card.intervalDays
          : GRADUATING_INTERVAL_DAYS;
      return {
        ...card,
        phase: 'review',
        step: 0,
        intervalDays: graduatedDays,
        dueAt: now + graduatedDays * DAY_MS,
        relearning: false,
      };
    }

    // rating === 'easy'
    const easyDays = Math.max(EASY_INTERVAL_DAYS, card.intervalDays || 0);
    return {
      ...card,
      phase: 'review',
      step: 0,
      intervalDays: easyDays,
      dueAt: now + easyDays * DAY_MS,
      relearning: false,
    };
  }

  // Review phase
  const currentIvl = Math.max(1, card.intervalDays);

  if (rating === 'again') {
    const halved = Math.max(1, Math.round(currentIvl * 0.5));
    const lastStep = LEARNING_STEPS_MINUTES.length - 1;
    return {
      ...card,
      phase: 'learning',
      step: lastStep,
      ease: roundEase(card.ease - 0.2),
      intervalDays: halved,
      dueAt: now + LEARNING_STEPS_MINUTES[lastStep] * MINUTE_MS,
      lapses: card.lapses + 1,
      relearning: true,
    };
  }

  if (rating === 'hard') {
    const nextIvl = Math.max(currentIvl + 1, Math.round(currentIvl * 1.2));
    return {
      ...card,
      phase: 'review',
      ease: roundEase(card.ease - 0.15),
      intervalDays: nextIvl,
      dueAt: now + nextIvl * DAY_MS,
      relearning: false,
    };
  }

  if (rating === 'good') {
    const nextIvl = Math.max(currentIvl + 1, Math.round(currentIvl * card.ease));
    return {
      ...card,
      phase: 'review',
      intervalDays: nextIvl,
      dueAt: now + nextIvl * DAY_MS,
      relearning: false,
    };
  }

  // rating === 'easy'
  const nextIvl = Math.max(
    currentIvl + 1,
    Math.round(currentIvl * card.ease * 1.3),
  );
  return {
    ...card,
    phase: 'review',
    ease: roundEase(card.ease + 0.15),
    intervalDays: nextIvl,
    dueAt: now + nextIvl * DAY_MS,
    relearning: false,
  };
}

/**
 * Formats the next interval preview for a rating button in Vietnamese.
 */
export function formatNextIntervalPreview(
  card: SrsCardState,
  rating: SrsRating,
  now: number,
): string {
  const next = reviewSrsCard(card, rating, now);
  const deltaMs = Math.max(0, next.dueAt - now);

  if (next.phase === 'learning' || deltaMs < DAY_MS) {
    const mins = Math.max(1, Math.round(deltaMs / MINUTE_MS));
    return `${mins} phút`;
  }

  const days = Math.max(1, next.intervalDays);
  if (days < 30) {
    return `${days} ngày`;
  }
  const months = Math.round((days / 30) * 10) / 10;
  return `${months} tháng`;
}

export interface DailyQueueOptions {
  now: number;
  maxNewPerDay?: number;
  newIntroducedToday?: number;
  lookaheadMs?: number;
}

export interface DailyQueueResult {
  queue: string[];
  dueLearningCount: number;
  dueReviewCount: number;
  newAvailableCount: number;
  nextDueAt: number | null;
}

function getEndOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/**
 * Builds today's SRS review queue:
 * 1. Learning cards due now
 * 2. Review cards due today
 * 3. Up to (maxNewPerDay - newIntroducedToday) new cards
 * 4. Learning cards coming due within lookahead window (default 20 min)
 */
export function buildDailySrsQueue(
  cardIds: readonly string[],
  states: Readonly<Record<string, SrsCardState>>,
  options: DailyQueueOptions,
): DailyQueueResult {
  const {
    now,
    maxNewPerDay = DEFAULT_MAX_NEW_PER_DAY,
    newIntroducedToday = 0,
    lookaheadMs = 20 * MINUTE_MS,
  } = options;

  const endOfDay = getEndOfLocalDay(now);
  const learningNow: SrsCardState[] = [];
  const learningSoon: SrsCardState[] = [];
  const reviewDue: SrsCardState[] = [];
  const newIds: string[] = [];
  let nextDueAt: number | null = null;

  const trackNextDue = (due: number) => {
    if (nextDueAt === null || due < nextDueAt) {
      nextDueAt = due;
    }
  };

  for (const id of cardIds) {
    const state = states[id];
    if (!state || state.phase === 'new') {
      newIds.push(id);
      continue;
    }

    if (state.phase === 'learning') {
      if (state.dueAt <= now) {
        learningNow.push(state);
      } else if (state.dueAt <= now + lookaheadMs) {
        learningSoon.push(state);
      } else {
        trackNextDue(state.dueAt);
      }
      continue;
    }

    // Review card
    if (state.dueAt <= endOfDay) {
      reviewDue.push(state);
    } else {
      trackNextDue(state.dueAt);
    }
  }

  learningNow.sort((a, b) => a.dueAt - b.dueAt);
  reviewDue.sort((a, b) => a.dueAt - b.dueAt);
  learningSoon.sort((a, b) => a.dueAt - b.dueAt);

  const remainingNewQuota = Math.max(0, maxNewPerDay - newIntroducedToday);
  const cappedNew = newIds.slice(0, remainingNewQuota);

  const queue = [
    ...learningNow.map((c) => c.id),
    ...reviewDue.map((c) => c.id),
    ...cappedNew,
    ...learningSoon.map((c) => c.id),
  ];

  return {
    queue,
    dueLearningCount: learningNow.length + learningSoon.length,
    dueReviewCount: reviewDue.length,
    newAvailableCount: cappedNew.length,
    nextDueAt,
  };
}

/**
 * Formats a timestamp as local YYYY-MM-DD key.
 */
export function toLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes consecutive calendar days with at least one review activity.
 * Counts streak ending today, or ending yesterday if today has no reviews yet.
 */
export function computeDayStreak(
  activityTimestamps: readonly number[],
  now = Date.now(),
): number {
  if (activityTimestamps.length === 0) {
    return 0;
  }

  const activeDays = new Set(activityTimestamps.map((ts) => toLocalDateKey(ts)));
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);

  if (!activeDays.has(toLocalDateKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDays.has(toLocalDateKey(cursor.getTime()))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeDays.has(toLocalDateKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Computes 7-day flashcard accuracy percentage (percentage of reviews with score >= 60).
 * Returns null when there are no reviews in the 7-day window.
 */
export function computeSevenDayAccuracy(
  reviews: ReadonlyArray<{ score: number; timestamp: number }>,
  now = Date.now(),
): number | null {
  const cutoff = now - 7 * DAY_MS;
  const recent = reviews.filter(
    (item) => item.timestamp >= cutoff && item.timestamp <= now,
  );
  if (recent.length === 0) {
    return null;
  }
  const passed = recent.filter((item) => item.score >= 60).length;
  return Math.round((passed / recent.length) * 100);
}

export interface SrsPhaseCounts {
  newCount: number;
  learningCount: number;
  masteredCount: number;
  totalCount: number;
}

export function countCardsByPhase(
  cardIds: readonly string[],
  states: Readonly<Record<string, SrsCardState>>,
): SrsPhaseCounts {
  let newCount = 0;
  let learningCount = 0;
  let masteredCount = 0;

  for (const id of cardIds) {
    const phase = states[id]?.phase ?? 'new';
    if (phase === 'new') {
      newCount += 1;
    } else if (phase === 'learning') {
      learningCount += 1;
    } else {
      masteredCount += 1;
    }
  }

  return {
    newCount,
    learningCount,
    masteredCount,
    totalCount: cardIds.length,
  };
}
