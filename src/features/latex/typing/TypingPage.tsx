import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { renderKatexSafe } from '../../../core/latex/normalizeMathAST';
import type { ProgressStore } from '../../../core/storage';
import type { TypingFormulaItem } from '../../../core/types';
import { KatexFormula } from '../components/KatexFormula';
import { DiffReferenceView } from './DiffReferenceView';
import {
  computeWpm,
  evaluateTypingAttempt,
  matchesTypingGoal,
  type TypingAttemptEvaluation,
} from './metrics';
import {
  getSingleItemsByLevel,
  getSingleItemsForLevels,
  MULTILINE_TYPING_ITEMS,
  pickRandomTypingItem,
  TYPING_LEVELS,
} from './typingCatalog';
import { TypingResultSummary } from './TypingResultSummary';
import {
  getUnlockedTypingLevels,
  listTypingBests,
  recordTimedSessionActivity,
  saveTypingAttempt,
  type TypingItemBest,
} from './typingStorage';

type TypingMode = 'single' | 'timed' | 'multiline';

const TIMED_DURATION_MS = 60_000;

interface CompletedAttemptState {
  evaluation: TypingAttemptEvaluation;
  isNewBestWpm: boolean;
  isNewBestAccuracy: boolean;
}

interface TimedSolvedEntry {
  item: TypingFormulaItem;
  evaluation: TypingAttemptEvaluation;
}

interface TimedSessionSummary {
  solved: TimedSolvedEntry[];
  lastIncomplete: {
    item: TypingFormulaItem;
    evaluation: TypingAttemptEvaluation;
  } | null;
  totalWpm: number;
  avgAccuracy: number;
  totalDeletes: number;
  elapsedMs: number;
}

interface TypingPageProps {
  store: ProgressStore;
}

const DIFFICULTY_LABELS: Record<number, string> = {
  1: 'Rất dễ',
  2: 'Cơ bản',
  3: 'Trung bình',
  4: 'Khó',
  5: 'Rất khó',
};

/**
 * Interactive LaTeX formula typing trainer supporting three modes:
 * (1) single formula by level, (2) continuous 60s timed sprint across unlocked levels,
 * and (3) multiline align/matrix/cases transcription.
 */
export function TypingPage({ store }: TypingPageProps) {
  const [mode, setMode] = useState<TypingMode>('single');
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [singleIndex, setSingleIndex] = useState<number>(0);
  const [multilineIndex, setMultilineIndex] = useState<number>(0);
  const [bestsVersion, setBestsVersion] = useState<number>(0);

  const [input, setInput] = useState<string>('');
  const [deleteCount, setDeleteCount] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [completedState, setCompletedState] =
    useState<CompletedAttemptState | null>(null);
  const [revealAnswer, setRevealAnswer] = useState<boolean>(false);

  // Mode 2 (Timed 60s) state
  const [timedItem, setTimedItem] = useState<TypingFormulaItem | null>(null);
  const [timedStartedAt, setTimedStartedAt] = useState<number | null>(null);
  const [timedRemainingMs, setTimedRemainingMs] =
    useState<number>(TIMED_DURATION_MS);
  const [timedSolved, setTimedSolved] = useState<TimedSolvedEntry[]>([]);
  const [timedSummary, setTimedSummary] = useState<TimedSessionSummary | null>(
    null,
  );
  const [timedItemStartedAt, setTimedItemStartedAt] = useState<number | null>(
    null,
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = useRef<string>(input);
  const deleteCountRef = useRef<number>(deleteCount);
  const timedSolvedRef = useRef<TimedSolvedEntry[]>(timedSolved);
  const timedItemRef = useRef<TypingFormulaItem | null>(timedItem);

  inputRef.current = input;
  deleteCountRef.current = deleteCount;
  timedSolvedRef.current = timedSolved;
  timedItemRef.current = timedItem;

  const bests: Record<string, TypingItemBest> = useMemo(
    () => listTypingBests(store),
    [store, bestsVersion],
  );

  const unlockedLevels = useMemo(
    () => getUnlockedTypingLevels(store),
    [store, bestsVersion],
  );

  const unlockedPool = useMemo(
    () => getSingleItemsForLevels(unlockedLevels),
    [unlockedLevels],
  );

  const levelItems = useMemo(
    () => getSingleItemsByLevel(selectedLevel),
    [selectedLevel],
  );

  const currentItem: TypingFormulaItem | null = useMemo(() => {
    if (mode === 'single') {
      return levelItems[singleIndex] ?? levelItems[0] ?? null;
    }
    if (mode === 'multiline') {
      return (
        MULTILINE_TYPING_ITEMS[multilineIndex] ??
        MULTILINE_TYPING_ITEMS[0] ??
        null
      );
    }
    return timedItem;
  }, [mode, levelItems, singleIndex, multilineIndex, timedItem]);

  const currentBest = currentItem ? (bests[currentItem.id] ?? null) : null;

  const resetAttempt = useCallback(() => {
    setInput('');
    setDeleteCount(0);
    setElapsedMs(0);
    setStartedAt(null);
    setCompletedState(null);
    setRevealAnswer(false);
  }, []);

  const resetTimedSession = useCallback(() => {
    setInput('');
    setDeleteCount(0);
    setTimedStartedAt(null);
    setTimedItemStartedAt(null);
    setTimedRemainingMs(TIMED_DURATION_MS);
    setTimedSolved([]);
    setTimedSummary(null);
    setRevealAnswer(false);
    setTimedItem(pickRandomTypingItem(unlockedPool));
  }, [unlockedPool]);

  const finishTimedSession = useCallback(
    (now = Date.now()) => {
      const start = timedStartedAt ?? now;
      const totalElapsed = Math.max(
        1000,
        Math.min(TIMED_DURATION_MS, now - start),
      );
      const solvedEntries = timedSolvedRef.current;
      const activeItem = timedItemRef.current;
      const activeTyped = inputRef.current;
      const activeDeletes = deleteCountRef.current;

      const lastIncomplete =
        activeItem && activeTyped.trim().length > 0
          ? {
              item: activeItem,
              evaluation: evaluateTypingAttempt(
                activeItem,
                activeTyped,
                Math.max(500, now - (timedItemStartedAt ?? start)),
                activeDeletes,
              ),
            }
          : null;

      const totalCorrectChars =
        solvedEntries.reduce((sum, e) => sum + e.evaluation.correctChars, 0) +
        (lastIncomplete ? lastIncomplete.evaluation.correctChars : 0);

      const totalDeletes =
        solvedEntries.reduce((sum, e) => sum + e.evaluation.deleteCount, 0) +
        (lastIncomplete ? lastIncomplete.evaluation.deleteCount : 0);

      const accuracyPool = [
        ...solvedEntries.map((e) => e.evaluation.accuracy),
        ...(lastIncomplete ? [lastIncomplete.evaluation.accuracy] : []),
      ];
      const avgAccuracy =
        accuracyPool.length > 0
          ? Math.round(
              (accuracyPool.reduce((a, b) => a + b, 0) / accuracyPool.length) *
                10,
            ) / 10
          : 0;

      const totalWpm = computeWpm(totalCorrectChars, totalElapsed);

      if (solvedEntries.length > 0 || lastIncomplete) {
        recordTimedSessionActivity(store, avgAccuracy, totalElapsed, now);
        setBestsVersion((v) => v + 1);
      }

      setTimedStartedAt(null);
      setTimedRemainingMs(0);
      setTimedSummary({
        solved: solvedEntries,
        lastIncomplete,
        totalWpm,
        avgAccuracy,
        totalDeletes,
        elapsedMs: totalElapsed,
      });
    },
    [store, timedStartedAt, timedItemStartedAt],
  );

  // Live elapsed timer for single & multiline modes
  useEffect(() => {
    if (mode === 'timed' || startedAt === null || completedState !== null) {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode, startedAt, completedState]);

  // Live 60s countdown timer for timed mode
  useEffect(() => {
    if (mode !== 'timed' || timedStartedAt === null || timedSummary !== null) {
      return;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const remaining = TIMED_DURATION_MS - (now - timedStartedAt);
      if (remaining <= 0) {
        window.clearInterval(timer);
        finishTimedSession(now);
      } else {
        setTimedRemainingMs(remaining);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode, timedStartedAt, timedSummary, finishTimedSession]);

  const handleModeChange = (nextMode: TypingMode) => {
    if (nextMode === mode) {
      return;
    }
    setMode(nextMode);
    if (nextMode === 'timed') {
      setInput('');
      setDeleteCount(0);
      setTimedStartedAt(null);
      setTimedItemStartedAt(null);
      setTimedRemainingMs(TIMED_DURATION_MS);
      setTimedSolved([]);
      setTimedSummary(null);
      setRevealAnswer(false);
      setTimedItem(pickRandomTypingItem(unlockedPool));
    } else {
      resetAttempt();
    }
  };

  const handleLevelChange = (level: number) => {
    setSelectedLevel(level);
    setSingleIndex(0);
    resetAttempt();
  };

  const handleSingleIndexChange = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= levelItems.length) {
      return;
    }
    setSingleIndex(nextIndex);
    resetAttempt();
  };

  const handleMultilineIndexChange = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= MULTILINE_TYPING_ITEMS.length) {
      return;
    }
    setMultilineIndex(nextIndex);
    resetAttempt();
  };

  // Track Backspace / Delete presses without intercepting or auto-closing brackets.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      setDeleteCount((count) => count + 1);
    }
  };

  const handleInputChange = (nextValue: string) => {
    if (!currentItem) {
      return;
    }
    if (mode !== 'timed' && completedState !== null) {
      return;
    }
    if (mode === 'timed' && timedSummary !== null) {
      return;
    }

    const now = Date.now();
    setInput(nextValue);

    if (mode === 'timed') {
      const effectiveSessionStart = timedStartedAt ?? now;
      const effectiveItemStart = timedItemStartedAt ?? now;

      if (timedStartedAt === null && nextValue.length > 0) {
        setTimedStartedAt(now);
        setTimedItemStartedAt(now);
      } else if (timedItemStartedAt === null && nextValue.length > 0) {
        setTimedItemStartedAt(now);
      }

      if (matchesTypingGoal(nextValue, currentItem)) {
        const itemDuration = Math.max(250, now - effectiveItemStart);
        const evaluation = evaluateTypingAttempt(
          currentItem,
          nextValue,
          itemDuration,
          deleteCountRef.current,
        );
        saveTypingAttempt(store, {
          itemId: currentItem.id,
          wpm: evaluation.wpm,
          accuracy: evaluation.accuracy,
          durationMs: evaluation.durationMs,
          timestamp: now,
        });
        setBestsVersion((v) => v + 1);
        setTimedSolved((prev) => [...prev, { item: currentItem, evaluation }]);
        setInput('');
        setDeleteCount(0);
        setTimedItemStartedAt(now);
        setTimedItem(pickRandomTypingItem(unlockedPool, currentItem.id));
        if (effectiveSessionStart === now) {
          setTimedStartedAt(now);
        }
      }
      return;
    }

    const effectiveStart = startedAt ?? now;
    if (startedAt === null && nextValue.length > 0) {
      setStartedAt(now);
    }

    if (matchesTypingGoal(nextValue, currentItem)) {
      const duration = Math.max(250, now - effectiveStart);
      setElapsedMs(duration);
      const evaluation = evaluateTypingAttempt(
        currentItem,
        nextValue,
        duration,
        deleteCountRef.current,
      );

      // Only persist personal bests when the user did not peek at the answer.
      if (!revealAnswer) {
        const saved = saveTypingAttempt(store, {
          itemId: currentItem.id,
          wpm: evaluation.wpm,
          accuracy: evaluation.accuracy,
          durationMs: evaluation.durationMs,
          timestamp: now,
        });
        setBestsVersion((v) => v + 1);
        setCompletedState({
          evaluation,
          isNewBestWpm: saved.isNewBestWpm,
          isNewBestAccuracy: saved.isNewBestAccuracy,
        });
      } else {
        setCompletedState({
          evaluation,
          isNewBestWpm: false,
          isNewBestAccuracy: false,
        });
      }
    }
  };

  const handleSkipTimedItem = () => {
    if (mode !== 'timed' || !currentItem || timedSummary !== null) {
      return;
    }
    setInput('');
    setDeleteCount(0);
    setTimedItemStartedAt(timedStartedAt !== null ? Date.now() : null);
    setTimedItem(pickRandomTypingItem(unlockedPool, currentItem.id));
    textareaRef.current?.focus();
  };

  const preview = useMemo(() => renderKatexSafe(input, true), [input]);

  const unlockedLabel = unlockedLevels.map((lv) => `L${lv}`).join(', ');
  const isMultiline = mode === 'multiline';

  const hasNextItem =
    mode === 'single'
      ? singleIndex < levelItems.length - 1
      : mode === 'multiline'
        ? multilineIndex < MULTILINE_TYPING_ITEMS.length - 1
        : false;

  const handleNextItem = () => {
    if (mode === 'single') {
      handleSingleIndexChange(singleIndex + 1);
    } else if (mode === 'multiline') {
      handleMultilineIndexChange(multilineIndex + 1);
    }
  };

  return (
    <section aria-labelledby="typing-page-title" className="py-8 sm:py-10">
      {/* Header & mode switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span>LaTeX</span>
            <span aria-hidden="true" className="mx-2 text-slate-400">
              /
            </span>
            <span>Gõ công thức</span>
          </p>
          <h1
            id="typing-page-title"
            className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900"
          >
            Gõ công thức
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ luyện gõ công thức"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              { id: 'single', label: 'Từng câu' },
              { id: 'timed', label: '60 giây' },
              { id: 'multiline', label: 'Đoạn dài' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeChange(tab.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode-specific selector / status bar */}
      {mode === 'single' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TYPING_LEVELS.map((lv) => {
              const active = selectedLevel === lv.level;
              const items = getSingleItemsByLevel(lv.level);
              const doneCount = items.filter((item) => Boolean(bests[item.id])).length;
              return (
                <button
                  key={lv.level}
                  type="button"
                  onClick={() => handleLevelChange(lv.level)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {lv.code} · {lv.label} ({doneCount}/{items.length})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
            <button
              type="button"
              onClick={() => handleSingleIndexChange(singleIndex - 1)}
              disabled={singleIndex === 0}
              aria-label="Câu trước"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[4.5rem] text-center font-medium">
              Câu {singleIndex + 1}/{levelItems.length}
            </span>
            <button
              type="button"
              onClick={() => handleSingleIndexChange(singleIndex + 1)}
              disabled={singleIndex >= levelItems.length - 1}
              aria-label="Câu sau"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {mode === 'timed' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 tabular-nums">
              <Clock className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>{(timedRemainingMs / 1000).toFixed(1)}s</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="tabular-nums">
              Đã xong:{' '}
              <strong className="font-semibold text-slate-900">
                {timedSolved.length}
              </strong>{' '}
              câu
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Phạm vi đã mở:{' '}
              <strong className="font-semibold text-teal-700">
                {unlockedLabel}
              </strong>{' '}
              ({unlockedPool.length} công thức)
            </span>
          </div>

          <div className="flex items-center gap-2">
            {timedStartedAt !== null && timedSummary === null && (
              <button
                type="button"
                onClick={() => finishTimedSession()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>Kết thúc</span>
              </button>
            )}
            <button
              type="button"
              onClick={resetTimedSession}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lượt mới</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'multiline' && (
        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          {MULTILINE_TYPING_ITEMS.map((item, idx) => {
            const active = idx === multilineIndex;
            const solved = Boolean(bests[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMultilineIndexChange(idx)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {idx + 1}. {item.title ?? item.id}
                {solved ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Mode 2 final summary screen */}
      {mode === 'timed' && timedSummary !== null ? (
        <div
          data-testid="timed-session-summary"
          className="mt-6 rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Tổng kết lượt 60 giây
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Phạm vi luyện tập: {unlockedLabel} · Thời lượng:{' '}
                {(timedSummary.elapsedMs / 1000).toFixed(1)}s
              </p>
            </div>
            <button
              type="button"
              onClick={resetTimedSession}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Luyện lại 60 giây</span>
            </button>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200">
            <div className="bg-white px-4 py-3">
              <dt className="text-xs text-slate-500">Số câu hoàn thành</dt>
              <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                {timedSummary.solved.length}
              </dd>
            </div>
            <div className="bg-white px-4 py-3">
              <dt className="text-xs text-slate-500">Tốc độ (WPM)</dt>
              <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                {timedSummary.totalWpm}
              </dd>
            </div>
            <div className="bg-white px-4 py-3">
              <dt className="text-xs text-slate-500">Độ chính xác TB</dt>
              <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                {timedSummary.avgAccuracy}%
              </dd>
            </div>
            <div className="bg-white px-4 py-3">
              <dt className="text-xs text-slate-500">Tổng số lần xóa</dt>
              <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                {timedSummary.totalDeletes}
              </dd>
            </div>
          </dl>

          {timedSummary.lastIncomplete && (
            <DiffReferenceView
              segments={timedSummary.lastIncomplete.evaluation.segments}
              title={`Câu đang gõ dở (${timedSummary.lastIncomplete.item.title ?? timedSummary.lastIncomplete.item.id})`}
            />
          )}

          {timedSummary.solved.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Các công thức đã hoàn thành
              </p>
              <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {timedSummary.solved.map((entry, idx) => (
                  <li
                    key={`${entry.item.id}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-mono text-slate-800 truncate max-w-md">
                      {entry.item.target}
                    </span>
                    <span className="text-slate-500 tabular-nums whitespace-nowrap">
                      {entry.evaluation.wpm} WPM · {entry.evaluation.accuracy}% ·{' '}
                      {(entry.evaluation.durationMs / 1000).toFixed(1)}s
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        currentItem && (
          <div className="mt-6 space-y-5">
            {/* Target formula focal stage */}
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-slate-800">
                    {currentItem.title ?? `Công thức ${currentItem.id}`}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span>L{currentItem.level}</span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span>
                    Độ khó: {DIFFICULTY_LABELS[currentItem.difficulty] ?? currentItem.difficulty}
                  </span>
                </div>

                {currentBest && (
                  <span
                    data-testid="typing-item-best"
                    className="tabular-nums text-slate-600"
                  >
                    Kỷ lục: {currentBest.bestWpm} WPM · {currentBest.bestAccuracy}%
                  </span>
                )}
              </div>

              <div
                data-testid="typing-target-formula"
                className="mt-4 overflow-x-auto rounded-md bg-slate-50 px-5 py-6"
              >
                <div className="mx-auto flex min-h-[4rem] w-max min-w-full items-center justify-center text-lg sm:text-xl">
                  <KatexFormula latex={currentItem.target} display={true} />
                </div>
              </div>
            </div>

            {/* Side-by-side input textarea and live KaTeX preview */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="latex-typing-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Nhập mã LaTeX
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Tắt tự đóng ngoặc
                  </span>
                </div>

                <textarea
                  ref={textareaRef}
                  id="latex-typing-input"
                  value={input}
                  onChange={(event) => handleInputChange(event.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={mode !== 'timed' && completedState !== null}
                  rows={isMultiline ? 7 : 4}
                  spellCheck={false}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  placeholder={
                    isMultiline
                      ? 'Gõ đoạn LaTeX nhiều dòng (Enter để xuống dòng)...'
                      : 'Gõ mã LaTeX cho công thức phía trên...'
                  }
                  className="mt-2.5 w-full flex-1 resize-y rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:bg-slate-50 disabled:text-slate-600"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-3 tabular-nums">
                    {mode !== 'timed' && (
                      <span>Thời gian: {(elapsedMs / 1000).toFixed(1)}s</span>
                    )}
                    <span>Xóa: {deleteCount}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {mode === 'timed' ? (
                      <button
                        type="button"
                        onClick={handleSkipTimedItem}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Bỏ qua</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setRevealAnswer((prev) => !prev)}
                          aria-expanded={revealAnswer}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {revealAnswer ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Ẩn đáp án</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xem đáp án</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetAttempt();
                            textareaRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đặt lại</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
                <span className="text-xs font-semibold text-slate-700">
                  Xem trước trực tiếp (KaTeX)
                </span>
                <div
                  data-testid="typing-live-preview"
                  className="mt-2.5 flex min-h-[7.5rem] flex-1 items-center justify-center overflow-x-auto rounded-md border border-slate-200 bg-slate-50/70 px-4 py-4"
                >
                  {input.trim() === '' ? (
                    <span className="text-xs text-slate-400">
                      Công thức bạn gõ sẽ hiển thị tại đây theo thời gian thực
                    </span>
                  ) : preview.error ? (
                    <span
                      role="alert"
                      className="text-xs font-mono text-red-700 text-center break-words"
                    >
                      Cú pháp chưa hoàn chỉnh — tiếp tục gõ hoặc kiểm tra dấu ngoặc.
                    </span>
                  ) : (
                    <div
                      className="mx-auto w-max min-w-full text-center text-slate-900"
                      dangerouslySetInnerHTML={{ __html: preview.html }}
                    />
                  )}
                </div>
              </div>
            </div>

            {revealAnswer && completedState === null && mode !== 'timed' && (
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Đáp án chuẩn tham khảo (lượt xem đáp án không lưu kỷ lục):
                </p>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800">
                  {currentItem.target}
                </pre>
              </div>
            )}

            {/* Completion metrics + character error highlight on canonical answer */}
            {mode !== 'timed' && completedState !== null && (
              <TypingResultSummary
                evaluation={completedState.evaluation}
                best={currentBest}
                isNewBestWpm={completedState.isNewBestWpm}
                isNewBestAccuracy={completedState.isNewBestAccuracy}
                hasNext={hasNextItem}
                onRetry={() => {
                  resetAttempt();
                  window.setTimeout(() => textareaRef.current?.focus(), 0);
                }}
                onNext={handleNextItem}
              />
            )}
          </div>
        )
      )}
    </section>
  );
}
