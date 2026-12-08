import {
  computeDayStreak,
  computeSevenDayAccuracy,
  countCardsByPhase,
  createInitialSrsCard,
  DEFAULT_MAX_NEW_PER_DAY,
  reviewSrsCard,
  toLocalDateKey,
  type SrsCardState,
  type SrsPhaseCounts,
  type SrsRating,
} from '../../../core/srs';
import {
  listActivityResults,
  recordActivityResult,
  type ProgressStore,
} from '../../../core/storage';

const CARD_STATE_PREFIX = 'latex:srs:card:';
const SETTINGS_KEY = 'latex:srs:settings';
const DAILY_NEW_KEY = 'latex:srs:daily';

export interface FlashcardSettings {
  maxNewPerDay: number;
}

interface DailyNewTracker {
  dateKey: string;
  count: number;
}

export interface FlashcardStats {
  phases: SrsPhaseCounts;
  streakDays: number;
  accuracy7d: number | null;
  reviewsToday: number;
}

export interface SubmitReviewInput {
  cardId: string;
  rating: SrsRating;
  wasCorrect: boolean;
  durationMs: number;
  now?: number;
}

const RATING_SCORES: Record<SrsRating, number> = {
  again: 0,
  hard: 70,
  good: 90,
  easy: 100,
};

function buildCardKey(cardId: string): string {
  return `${CARD_STATE_PREFIX}${cardId}`;
}

export function loadAllSrsStates(
  store: ProgressStore,
): Record<string, SrsCardState> {
  const states: Record<string, SrsCardState> = {};
  for (const entry of store.list<SrsCardState>(CARD_STATE_PREFIX)) {
    if (entry.value && entry.value.id) {
      states[entry.value.id] = entry.value;
    }
  }
  return states;
}

export function getFlashcardSettings(store: ProgressStore): FlashcardSettings {
  const saved = store.get<FlashcardSettings>(SETTINGS_KEY);
  const raw = saved?.maxNewPerDay;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 100) {
    return { maxNewPerDay: Math.round(raw) };
  }
  return { maxNewPerDay: DEFAULT_MAX_NEW_PER_DAY };
}

export function saveFlashcardSettings(
  store: ProgressStore,
  settings: FlashcardSettings,
): FlashcardSettings {
  const clamped = Math.max(1, Math.min(100, Math.round(settings.maxNewPerDay)));
  const normalized: FlashcardSettings = { maxNewPerDay: clamped };
  store.set<FlashcardSettings>(SETTINGS_KEY, normalized);
  return normalized;
}

export function getNewIntroducedToday(
  store: ProgressStore,
  now = Date.now(),
): number {
  const tracker = store.get<DailyNewTracker>(DAILY_NEW_KEY);
  const todayKey = toLocalDateKey(now);
  if (tracker && tracker.dateKey === todayKey && Number.isFinite(tracker.count)) {
    return Math.max(0, tracker.count);
  }
  return 0;
}

/**
 * Applies an SM-2 rating to a card, updates daily new-card tracking, and logs
 * an ActivityResult through ProgressStore.
 */
export function submitFlashcardReview(
  store: ProgressStore,
  input: SubmitReviewInput,
): SrsCardState {
  const now = input.now ?? Date.now();
  const current =
    store.get<SrsCardState>(buildCardKey(input.cardId)) ??
    createInitialSrsCard(input.cardId, now);

  if (current.phase === 'new') {
    const todayKey = toLocalDateKey(now);
    const prevCount = getNewIntroducedToday(store, now);
    store.set<DailyNewTracker>(DAILY_NEW_KEY, {
      dateKey: todayKey,
      count: prevCount + 1,
    });
  }

  const nextState = reviewSrsCard(current, input.rating, now);
  store.set<SrsCardState>(buildCardKey(input.cardId), nextState);

  const score =
    !input.wasCorrect || input.rating === 'again'
      ? 0
      : RATING_SCORES[input.rating];

  recordActivityResult(store, {
    type: 'flashcard',
    itemId: input.cardId,
    score,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    timestamp: now,
  });

  return nextState;
}

/**
 * Aggregates flashcard statistics (phase counts, day streak, 7-day accuracy, today count).
 */
export function getFlashcardStats(
  store: ProgressStore,
  cardIds: readonly string[],
  now = Date.now(),
): FlashcardStats {
  const states = loadAllSrsStates(store);
  const phases = countCardsByPhase(cardIds, states);
  const activities = listActivityResults(store, 'flashcard');

  const streakDays = computeDayStreak(
    activities.map((a) => a.timestamp),
    now,
  );
  const accuracy7d = computeSevenDayAccuracy(activities, now);

  const todayKey = toLocalDateKey(now);
  const reviewsToday = activities.filter(
    (a) => toLocalDateKey(a.timestamp) === todayKey,
  ).length;

  return {
    phases,
    streakDays,
    accuracy7d,
    reviewsToday,
  };
}
