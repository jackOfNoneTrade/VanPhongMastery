import { Check, CornerDownLeft, Eye, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { renderKatexSafe } from '../../../core/latex/normalizeMathAST';
import {
  buildDailySrsQueue,
  createInitialSrsCard,
  formatNextIntervalPreview,
  type SrsRating,
} from '../../../core/srs';
import type { ProgressStore } from '../../../core/storage';
import type { FlashcardItem, FlashcardKind } from '../../../core/types';
import { KatexFormula } from '../components/KatexFormula';
import {
  ALL_FLASHCARDS,
  buildCmd2SymbolChoices,
  FLASHCARD_LEVELS,
  getFlashcardById,
  getFlashcardsByLevel,
  gradeTypedFlashcardAnswer,
  isMathClozeCard,
} from './cardCatalog';
import {
  getFlashcardSettings,
  getFlashcardStats,
  getNewIntroducedToday,
  loadAllSrsStates,
  saveFlashcardSettings,
  submitFlashcardReview,
} from './flashcardsStorage';

interface FlashcardsPageProps {
  store: ProgressStore;
}

const KIND_LABELS: Record<FlashcardKind, string> = {
  symbol2cmd: 'Ký hiệu → Gõ lệnh',
  cmd2symbol: 'Lệnh → Chọn ký hiệu',
  cloze: 'Điền chỗ trống',
};

const RATING_BUTTONS: ReadonlyArray<{
  rating: SrsRating;
  keyHint: string;
  label: string;
}> = [
  { rating: 'again', keyHint: '1', label: 'Lại' },
  { rating: 'hard', keyHint: '2', label: 'Khó' },
  { rating: 'good', keyHint: '3', label: 'Tốt' },
  { rating: 'easy', keyHint: '4', label: 'Dễ' },
];

const CHOICE_KEYS = ['A', 'B', 'C', 'D'] as const;

function formatTimeUntil(targetMs: number, now: number): string {
  const diffMs = Math.max(0, targetMs - now);
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins < 60) {
    return `${totalMins} phút nữa`;
  }
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours} giờ ${mins} phút nữa` : `${hours} giờ nữa`;
  }
  const days = Math.ceil(hours / 24);
  return `${days} ngày nữa`;
}

/**
 * Interactive SM-2 Spaced Repetition Flashcard trainer for LaTeX L1–L3.
 * Supports symbol2cmd, cmd2symbol, and cloze cards with AST grading and 1–4 hotkeys.
 */
export function FlashcardsPage({ store }: FlashcardsPageProps) {
  const [levelFilter, setLevelFilter] = useState<number | 'all'>('all');
  const [version, setVersion] = useState<number>(0);
  const [maxNewInput, setMaxNewInput] = useState<number>(
    () => getFlashcardSettings(store).maxNewPerDay,
  );

  // Per-card review state
  const [typedAnswer, setTypedAnswer] = useState<string>('');
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [graded, setGraded] = useState<{
    correct: boolean;
    gaveUp: boolean;
  } | null>(null);

  const cardShownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  const now = useMemo(() => Date.now(), [version, levelFilter]);

  const filteredCards = useMemo(
    () => getFlashcardsByLevel(levelFilter),
    [levelFilter],
  );
  const filteredIds = useMemo(
    () => filteredCards.map((c) => c.id),
    [filteredCards],
  );

  const srsStates = useMemo(() => loadAllSrsStates(store), [store, version]);
  const newIntroducedToday = useMemo(
    () => getNewIntroducedToday(store, now),
    [store, now],
  );

  const dailyQueue = useMemo(
    () =>
      buildDailySrsQueue(filteredIds, srsStates, {
        now,
        maxNewPerDay: maxNewInput,
        newIntroducedToday,
      }),
    [filteredIds, srsStates, now, maxNewInput, newIntroducedToday],
  );

  const stats = useMemo(
    () => getFlashcardStats(store, filteredIds, now),
    [store, filteredIds, now],
  );

  const activeCardId = dailyQueue.queue[0] ?? null;
  const activeCard: FlashcardItem | null = activeCardId
    ? (getFlashcardById(activeCardId) ?? null)
    : null;

  const activeSrsState = useMemo(() => {
    if (!activeCard) {
      return null;
    }
    return srsStates[activeCard.id] ?? createInitialSrsCard(activeCard.id, now);
  }, [activeCard, srsStates, now]);

  const choices = useMemo(() => {
    if (!activeCard || activeCard.kind !== 'cmd2symbol') {
      return [];
    }
    return buildCmd2SymbolChoices(activeCard, ALL_FLASHCARDS);
  }, [activeCard]);

  // Reset per-card input state whenever the active card changes.
  useEffect(() => {
    setTypedAnswer('');
    setSelectedChoiceId(null);
    setGraded(null);
    cardShownAtRef.current = Date.now();
    if (activeCard && activeCard.kind !== 'cmd2symbol') {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [activeCard?.id, version]);

  const handleMaxNewChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      return;
    }
    const saved = saveFlashcardSettings(store, { maxNewPerDay: parsed });
    setMaxNewInput(saved.maxNewPerDay);
    setVersion((v) => v + 1);
  };

  const handleSubmitTyped = (event?: FormEvent) => {
    if (event) {
      event.preventDefault();
    }
    if (!activeCard || graded !== null) {
      return;
    }
    const isCorrect = gradeTypedFlashcardAnswer(activeCard, typedAnswer);
    setGraded({ correct: isCorrect, gaveUp: false });
    inputRef.current?.blur();
  };

  const handleGiveUp = useCallback(() => {
    if (!activeCard || graded !== null) {
      return;
    }
    setGraded({ correct: false, gaveUp: true });
    inputRef.current?.blur();
  }, [activeCard, graded]);

  const handleSelectChoice = useCallback(
    (optionId: string, isCorrect: boolean) => {
      if (!activeCard || graded !== null) {
        return;
      }
      setSelectedChoiceId(optionId);
      setGraded({ correct: isCorrect, gaveUp: false });
    },
    [activeCard, graded],
  );

  const handleRate = useCallback(
    (rating: SrsRating) => {
      if (!activeCard || graded === null) {
        return;
      }
      const durationMs = Math.max(200, Date.now() - cardShownAtRef.current);
      submitFlashcardReview(store, {
        cardId: activeCard.id,
        rating,
        wasCorrect: graded.correct,
        durationMs,
      });
      setVersion((v) => v + 1);
    },
    [activeCard, graded, store],
  );

  // Keyboard shortcuts: 1–4 for SM-2 ratings after grading, Esc to reveal, A–D for cmd2symbol.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        !(target as HTMLInputElement).disabled;

      if (event.key === 'Escape' && graded === null && activeCard) {
        event.preventDefault();
        handleGiveUp();
        return;
      }

      if (isEditingInput) {
        return;
      }

      if (graded !== null) {
        if (event.key === '1') {
          event.preventDefault();
          handleRate('again');
        } else if (event.key === '2') {
          event.preventDefault();
          handleRate('hard');
        } else if (event.key === '3') {
          event.preventDefault();
          handleRate('good');
        } else if (event.key === '4') {
          event.preventDefault();
          handleRate('easy');
        } else if (event.key === 'Enter') {
          event.preventDefault();
          handleRate(graded.correct ? 'good' : 'again');
        }
        return;
      }

      if (activeCard && activeCard.kind === 'cmd2symbol') {
        const idx = CHOICE_KEYS.findIndex(
          (letter) => letter.toLowerCase() === event.key.toLowerCase(),
        );
        if (idx >= 0 && choices[idx]) {
          event.preventDefault();
          handleSelectChoice(choices[idx].id, choices[idx].isCorrect);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCard, choices, graded, handleGiveUp, handleRate, handleSelectChoice]);

  // Live preview for typed cards
  const typedPreviewLatex = useMemo(() => {
    if (!activeCard || !typedAnswer.trim()) {
      return '';
    }
    if (activeCard.kind === 'symbol2cmd') {
      return typedAnswer;
    }
    if (activeCard.kind === 'cloze' && isMathClozeCard(activeCard)) {
      return activeCard.front.replace('____', typedAnswer.trim());
    }
    return '';
  }, [activeCard, typedAnswer]);

  const livePreview = useMemo(
    () => renderKatexSafe(typedPreviewLatex, true),
    [typedPreviewLatex],
  );

  const clozeMathAnswer = useMemo(() => {
    if (!activeCard || activeCard.kind !== 'cloze') {
      return null;
    }
    return isMathClozeCard(activeCard)
      ? activeCard.front.replace('____', activeCard.back)
      : null;
  }, [activeCard]);

  return (
    <section aria-labelledby="flashcards-page-title" className="py-8 sm:py-10">
      {/* Header + level filter + daily new card setting */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span>LaTeX</span>
            <span aria-hidden="true" className="mx-2 text-slate-400">
              /
            </span>
            <span>Flashcard</span>
          </p>
          <h1
            id="flashcards-page-title"
            className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900"
          >
            Flashcard SRS
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Lọc theo cấp độ"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setLevelFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                levelFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả
            </button>
            {FLASHCARD_LEVELS.map((lv) => (
              <button
                key={lv.level}
                type="button"
                onClick={() => setLevelFilter(lv.level)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  levelFilter === lv.level
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lv.code}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
            <span className="whitespace-nowrap">Thẻ mới/ngày</span>
            <input
              type="number"
              min={1}
              max={100}
              value={maxNewInput}
              onChange={(event) => handleMaxNewChange(event.target.value)}
              aria-label="Số thẻ mới tối đa mỗi ngày"
              className="w-14 rounded border border-slate-200 px-1.5 py-0.5 text-center font-mono text-xs font-medium text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Hairline statistics strip */}
      <dl
        data-testid="flashcard-stats-bar"
        className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200"
      >
        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Mới</dt>
          <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
            {stats.phases.newCount}
          </dd>
        </div>
        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Đang học</dt>
          <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
            {stats.phases.learningCount}
          </dd>
        </div>
        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Thuộc</dt>
          <dd className="mt-0.5 text-lg font-semibold text-teal-700 tabular-nums">
            {stats.phases.masteredCount}
          </dd>
        </div>
        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Chuỗi ngày</dt>
          <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
            {stats.streakDays} ngày
          </dd>
        </div>
        <div className="bg-white px-4 py-3 col-span-2 sm:col-span-1">
          <dt className="text-xs text-slate-500">Chính xác 7 ngày</dt>
          <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
            {stats.accuracy7d !== null ? `${stats.accuracy7d}%` : '—'}
          </dd>
        </div>
      </dl>

      {/* Queue summary line */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
          <span>
            Hàng đợi hôm nay:{' '}
            <strong className="font-semibold text-slate-900">
              {dailyQueue.queue.length}
            </strong>{' '}
            thẻ
          </span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span>Đang học: {dailyQueue.dueLearningCount}</span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span>Cần ôn: {dailyQueue.dueReviewCount}</span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span>Mới hôm nay: {dailyQueue.newAvailableCount}</span>
        </div>

        <span className="tabular-nums">
          Đã ôn hôm nay: {stats.reviewsToday} lượt
        </span>
      </div>

      {/* Active card or empty queue */}
      {!activeCard || !activeSrsState ? (
        <div
          data-testid="flashcard-empty-queue"
          className="mt-6 rounded-lg border border-slate-200 bg-white p-8 sm:p-10 text-center"
        >
          <p className="text-lg font-semibold text-slate-900">
            Xong lượt ôn hôm nay
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Bạn đã hoàn thành toàn bộ thẻ đến hạn và hạn mức thẻ mới trong ngày (
            {stats.reviewsToday} lượt ôn).
          </p>
          {dailyQueue.nextDueAt && (
            <p className="mt-3 text-xs font-medium text-teal-700 tabular-nums">
              Thẻ tiếp theo đến hạn sau: {formatTimeUntil(dailyQueue.nextDueAt, now)}
            </p>
          )}
        </div>
      ) : (
        <div
          data-testid="flashcard-active-card"
          data-card-id={activeCard.id}
          data-card-kind={activeCard.kind}
          className="mt-6 rounded-lg border border-slate-200 bg-white p-6 sm:p-8"
        >
          {/* Card metadata header */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-slate-800">
                L{activeCard.level}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span>{KIND_LABELS[activeCard.kind]}</span>
              {activeCard.tags[1] && (
                <>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="text-slate-700">{activeCard.tags[1]}</span>
                </>
              )}
            </div>

            <span className="tabular-nums text-slate-400">
              {activeSrsState.phase === 'new'
                ? 'Thẻ mới'
                : activeSrsState.phase === 'learning'
                  ? 'Đang học'
                  : `Ôn tập (${activeSrsState.intervalDays} ngày)`}
            </span>
          </div>

          {/* Prompt area by card kind */}
          {activeCard.kind === 'symbol2cmd' && (
            <div className="mt-6">
              <div className="overflow-x-auto rounded-md bg-slate-50 px-5 py-8">
                <div className="mx-auto flex min-h-[4.5rem] w-max min-w-full items-center justify-center text-2xl sm:text-3xl">
                  <KatexFormula latex={activeCard.front} display={true} />
                </div>
              </div>

              <form onSubmit={handleSubmitTyped} className="mt-5 space-y-3">
                <label
                  htmlFor="flashcard-answer-input"
                  className="block text-xs font-medium text-slate-600"
                >
                  Gõ lệnh LaTeX tương ứng (Enter để kiểm tra, Esc để hiện đáp án)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    ref={inputRef}
                    id="flashcard-answer-input"
                    type="text"
                    value={typedAnswer}
                    onChange={(event) => setTypedAnswer(event.target.value)}
                    disabled={graded !== null}
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    placeholder="Ví dụ: \alpha hoặc \frac{a}{b}"
                    className="flex-1 rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:bg-slate-50"
                  />

                  {graded === null && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                      >
                        <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Kiểm tra</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGiveUp}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hiện đáp án</span>
                      </button>
                    </div>
                  )}
                </div>

                {typedAnswer.trim() !== '' && graded === null && (
                  <div className="flex min-h-[3.25rem] items-center justify-center rounded-md border border-slate-200 bg-slate-50/70 px-4 py-2.5">
                    {livePreview.error ? (
                      <span className="text-xs font-mono text-slate-500">
                        Đang nhập...
                      </span>
                    ) : (
                      <div
                        className="text-slate-900"
                        dangerouslySetInnerHTML={{ __html: livePreview.html }}
                      />
                    )}
                  </div>
                )}
              </form>
            </div>
          )}

          {activeCard.kind === 'cmd2symbol' && (
            <div className="mt-6">
              <div className="rounded-md bg-slate-50 px-5 py-7 text-center">
                <p className="text-xs text-slate-500">
                  Chọn ký hiệu hoặc công thức khớp với lệnh sau
                </p>
                <code className="mt-2.5 block overflow-x-auto font-mono text-lg sm:text-xl font-medium text-slate-900">
                  {activeCard.front}
                </code>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {choices.map((option, idx) => {
                  const isSelected = selectedChoiceId === option.id;
                  let borderClasses =
                    'border-slate-200 bg-white hover:border-teal-600 hover:bg-slate-50/60';
                  if (graded !== null) {
                    if (option.isCorrect) {
                      borderClasses = 'border-teal-700 bg-teal-50/70';
                    } else if (isSelected && !option.isCorrect) {
                      borderClasses = 'border-red-400 bg-red-50/70';
                    } else {
                      borderClasses = 'border-slate-200 bg-white opacity-60';
                    }
                  }

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={graded !== null}
                      onClick={() =>
                        handleSelectChoice(option.id, option.isCorrect)
                      }
                      data-testid={`cmd2symbol-choice-${idx}`}
                      data-correct={option.isCorrect ? 'true' : 'false'}
                      className={`flex min-h-[5.25rem] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors disabled:cursor-default ${borderClasses}`}
                    >
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 font-mono text-xs font-medium text-slate-600">
                        {CHOICE_KEYS[idx]}
                      </span>
                      <div className="flex-1 overflow-x-auto text-center">
                        <KatexFormula latex={option.latex} display={false} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCard.kind === 'cloze' && (
            <div className="mt-6">
              <div className="rounded-md bg-slate-50 px-5 py-6">
                <p className="text-xs text-slate-500">
                  Điền phần còn thiếu vào vị trí trống
                  {activeCard.tags[1] ? ` (${activeCard.tags[1]})` : ''}:
                </p>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-mono text-base sm:text-lg leading-relaxed text-slate-900">
                  {activeCard.front.split('____').map((part, idx, arr) => (
                    <span key={idx}>
                      {part}
                      {idx < arr.length - 1 && (
                        <span className="mx-0.5 inline-block rounded border border-teal-600/40 bg-teal-50 px-2 py-0.5 font-mono text-sm font-semibold text-teal-800">
                          {graded !== null ? activeCard.back : '____'}
                        </span>
                      )}
                    </span>
                  ))}
                </pre>
              </div>

              <form onSubmit={handleSubmitTyped} className="mt-5 space-y-3">
                <label
                  htmlFor="flashcard-answer-input"
                  className="block text-xs font-medium text-slate-600"
                >
                  Nhập phần điền vào chỗ trống (Enter để kiểm tra, Esc để hiện đáp án)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    ref={inputRef}
                    id="flashcard-answer-input"
                    type="text"
                    value={typedAnswer}
                    onChange={(event) => setTypedAnswer(event.target.value)}
                    disabled={graded !== null}
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    placeholder="Gõ lệnh hoặc ký hiệu còn thiếu..."
                    className="flex-1 rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:bg-slate-50"
                  />

                  {graded === null && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                      >
                        <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Kiểm tra</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGiveUp}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hiện đáp án</span>
                      </button>
                    </div>
                  )}
                </div>

                {typedPreviewLatex && graded === null && (
                  <div className="flex min-h-[3.25rem] items-center justify-center rounded-md border border-slate-200 bg-slate-50/70 px-4 py-2.5">
                    {livePreview.error ? (
                      <span className="text-xs font-mono text-slate-500">
                        Đang nhập...
                      </span>
                    ) : (
                      <div
                        className="text-slate-900"
                        dangerouslySetInnerHTML={{ __html: livePreview.html }}
                      />
                    )}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Grading feedback + SM-2 rating controls (shortcuts 1–4) */}
          {graded !== null && (
            <div
              data-testid="flashcard-grading-panel"
              className="mt-6 border-t border-slate-200 pt-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {graded.correct ? (
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Chính xác</span>
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700">
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>{graded.gaveUp ? 'Đã hiện đáp án' : 'Chưa khớp'}</span>
                  </p>
                )}

                <span className="text-xs text-slate-500">
                  Phím tắt <kbd className="font-mono font-medium">1</kbd>–
                  <kbd className="font-mono font-medium">4</kbd> để chấm
                </span>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium text-slate-500">Đáp án chuẩn:</span>
                  <code className="font-mono text-sm font-semibold text-slate-900">
                    {activeCard.back}
                  </code>
                </div>
                {clozeMathAnswer && (
                  <div className="pt-1">
                    <KatexFormula latex={clozeMathAnswer} display={false} />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {RATING_BUTTONS.map((btn) => {
                  const previewInterval = formatNextIntervalPreview(
                    activeSrsState,
                    btn.rating,
                    now,
                  );
                  const isSuggested =
                    (graded.correct && btn.rating === 'good') ||
                    (!graded.correct && btn.rating === 'again');

                  return (
                    <button
                      key={btn.rating}
                      type="button"
                      onClick={() => handleRate(btn.rating)}
                      data-testid={`srs-rate-${btn.rating}`}
                      className={`flex flex-col items-center justify-center rounded-md border px-3 py-2.5 text-center transition-colors ${
                        isSuggested
                          ? 'border-teal-700 bg-teal-700 text-white hover:bg-teal-800'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-semibold">
                        <span className="mr-1 font-mono opacity-75">
                          [{btn.keyHint}]
                        </span>
                        {btn.label}
                      </span>
                      <span
                        className={`mt-0.5 text-[11px] tabular-nums ${
                          isSuggested ? 'text-teal-100' : 'text-slate-500'
                        }`}
                      >
                        {previewInterval}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
