import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { renderKatexSafe } from '../../core/latex/normalizeMathAST';
import { progressStore } from '../../core/storage';
import { KatexFormula } from '../latex/components/KatexFormula';
import {
  getLessonsByLevel,
  getLevelTodo,
  LESSON_LEVELS,
} from '../latex/lessons/lessonCatalog';
import {
  computeLevelProgress,
  getCompletedLessonIds,
} from '../latex/lessons/progression';
import {
  FORMULA_PRACTICE_ITEMS,
  PASSAGE_PRACTICE_ITEMS,
  type PracticeItem,
} from './practiceCatalog';
import {
  computeTypingAccuracy,
  computeWpm,
  getPracticeBest,
  matchesPracticeTarget,
  recordPracticeCompletion,
  type AccuracyBreakdown,
  type PracticeBestRecord,
} from './practiceMetrics';
import {
  PixelBadge,
  PixelButton,
  PixelIcon,
  PixelModal,
  PixelProgressBar,
  PixelTabs,
} from '../../ui/pixel';

type PracticeMode = 'single' | 'timed' | 'passage';

interface CompletedAttempt {
  item: PracticeItem;
  typed: string;
  wpm: number;
  accuracyReport: AccuracyBreakdown;
  deletes: number;
  durationMs: number;
}

function PassagePreview({ source }: { source: string }) {
  const lines = source.split('\n');
  return (
    <div className="space-y-2 text-base text-[#000181]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-2" />;
        const sectionMatch = trimmed.match(/^\\section\*?\{([^}]+)\}/);
        if (sectionMatch) {
          return (
            <h4 key={i} className="text-lg font-bold text-[#000181]">
              {sectionMatch[1]}
            </h4>
          );
        }
        const titleMatch = trimmed.match(/^\\title\{([^}]+)\}/);
        if (titleMatch) {
          return (
            <h3 key={i} className="text-xl font-bold text-[#000181] text-center">
              {titleMatch[1]}
            </h3>
          );
        }
        const parts = trimmed.split(/(\$[^$]+\$)/g);
        return (
          <p key={i} className="font-mono text-base text-[#000181] break-words">
            {parts.map((part, idx) =>
              part.startsWith('$') && part.endsWith('$') ? (
                <span key={idx} className="mx-0.5 inline-block align-middle">
                  <KatexFormula latex={part.slice(1, -1)} display={false} />
                </span>
              ) : (
                <span key={idx}>{part}</span>
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Real-time character feedback strip:
 * - Correctly typed chars -> Powdered Lime (#D0FFA4) background
 * - Mismatched chars -> wavy Error underline (#E5174F)
 * - Untyped remaining chars -> plain Night Skies text
 */
function LiveTypingFeedback({
  target,
  typed,
}: {
  target: string;
  typed: string;
}) {
  const targetChars = Array.from(target);
  const typedChars = Array.from(typed);

  return (
    <div
      aria-label="Phản hồi gõ ký tự trực tiếp"
      className="border-2 border-[#000181] bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-base leading-relaxed whitespace-pre-wrap break-all"
    >
      {typedChars.length === 0 ? (
        <span className="text-[#000181]/60">
          Ký tự đúng sẽ tô nền xanh Lime, ký tự sai sẽ gạch lượn đỏ khi bạn bắt đầu gõ.
        </span>
      ) : (
        typedChars.map((ch, idx) => {
          const expected = targetChars[idx];
          const isCorrect = expected !== undefined && ch === expected;
          return (
            <span
              key={idx}
              className={
                isCorrect
                  ? 'bg-[#D0FFA4] text-[#000181]'
                  : 'practice-char-error font-semibold'
              }
            >
              {ch}
            </span>
          );
        })
      )}
    </div>
  );
}

/**
 * Tab "Ôn tập" — Typing Practice App inside MonitorView:
 * - Compiler-like split (top target, left >=16px textarea with auto-close disabled, right live preview)
 * - Real-time Lime (correct) & wavy #E5174F (error) character feedback
 * - Completion dialog ("Hoàn tất") with WPM, accuracy, deletes, time, and diff on canonical answer
 */
export function PracticePage({
  isActive = true,
  onProgressChanged,
}: {
  isActive?: boolean;
  onProgressChanged?: () => void;
}) {
  const [mode, setMode] = useState<PracticeMode>('single');
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [itemIndex, setItemIndex] = useState<number>(0);

  const [typed, setTyped] = useState('');
  const [deletes, setDeletes] = useState(0);
  const [accumulatedMs, setAccumulatedMs] = useState<number>(0);
  const [segmentStartedAt, setSegmentStartedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastAttempt, setLastAttempt] = useState<CompletedAttempt | null>(null);
  const [completionDialogOpen, setCompletionDialogOpen] = useState(false);
  const [bestVersion, setBestVersion] = useState(0);

  // Timed 60s mode
  const [timedActive, setTimedActive] = useState(false);
  const [timedRemainingSec, setTimedRemainingSec] = useState(60);
  const [timedSolvedCount, setTimedSolvedCount] = useState(0);
  const [timedCorrectChars, setTimedCorrectChars] = useState(0);
  const [timedDeletes, setTimedDeletes] = useState(0);
  const [timedFinished, setTimedFinished] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const unlockedLevels = useMemo(() => {
    const completed = getCompletedLessonIds(progressStore);
    const levels = computeLevelProgress(
      LESSON_LEVELS,
      getLessonsByLevel,
      completed,
      getLevelTodo,
    );
    const unlocked = levels
      .filter((l) => l.unlocked)
      .map((l) => l.meta.level);
    return unlocked.length > 0 ? unlocked : [1];
  }, []);

  const pool = useMemo<PracticeItem[]>(() => {
    if (mode === 'passage') return PASSAGE_PRACTICE_ITEMS;
    if (mode === 'timed') {
      const unlockedSet = new Set(unlockedLevels);
      const list = FORMULA_PRACTICE_ITEMS.filter((item) =>
        unlockedSet.has(item.level),
      );
      return list.length > 0 ? list : FORMULA_PRACTICE_ITEMS.slice(0, 10);
    }
    return FORMULA_PRACTICE_ITEMS.filter(
      (item) => item.level === selectedLevel,
    );
  }, [mode, selectedLevel, unlockedLevels]);

  const currentItem = pool[itemIndex % Math.max(1, pool.length)] ?? pool[0];

  const currentBest: PracticeBestRecord | null = useMemo(() => {
    if (!currentItem) return null;
    return getPracticeBest(progressStore, currentItem.id);
    // bestVersion refreshes stored best after completion
  }, [currentItem, bestVersion]);

  // Pause elapsed WPM clock when tab becomes hidden; resume smoothly on return
  useEffect(() => {
    if (!isActive) {
      if (segmentStartedAt !== null) {
        const now = Date.now();
        setAccumulatedMs((prev) => prev + Math.max(0, now - segmentStartedAt));
        setSegmentStartedAt(null);
        setNowMs(now);
      }
      return;
    }
    if (
      isActive &&
      segmentStartedAt === null &&
      lastAttempt === null &&
      (accumulatedMs > 0 || typed.length > 0)
    ) {
      const now = Date.now();
      setSegmentStartedAt(now);
      setNowMs(now);
    }
  }, [isActive, segmentStartedAt, lastAttempt, accumulatedMs, typed.length]);

  useEffect(() => {
    if (!isActive || segmentStartedAt === null || lastAttempt !== null) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isActive, segmentStartedAt, lastAttempt]);

  useEffect(() => {
    if (!isActive || mode !== 'timed' || !timedActive) return;
    const id = window.setInterval(() => {
      setTimedRemainingSec((prev) => {
        if (prev <= 1) {
          setTimedActive(false);
          setTimedFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isActive, mode, timedActive]);

  const resetEditor = () => {
    setTyped('');
    setDeletes(0);
    setAccumulatedMs(0);
    setSegmentStartedAt(null);
    setLastAttempt(null);
    setCompletionDialogOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const switchMode = (nextMode: PracticeMode) => {
    setMode(nextMode);
    setItemIndex(0);
    setTimedActive(false);
    setTimedFinished(false);
    setTimedRemainingSec(60);
    setTimedSolvedCount(0);
    setTimedCorrectChars(0);
    setTimedDeletes(0);
    resetEditor();
  };

  const startTimedRun = () => {
    setTimedActive(true);
    setTimedFinished(false);
    setTimedRemainingSec(60);
    setTimedSolvedCount(0);
    setTimedCorrectChars(0);
    setTimedDeletes(0);
    setItemIndex(Math.floor(Math.random() * Math.max(1, pool.length)));
    resetEditor();
  };

  const pickNextItem = () => {
    if (mode === 'timed') {
      const nextIdx =
        pool.length <= 1
          ? 0
          : (itemIndex + 1 + Math.floor(Math.random() * (pool.length - 1))) %
            pool.length;
      setItemIndex(nextIdx);
    } else {
      setItemIndex((prev) => (prev + 1) % Math.max(1, pool.length));
    }
    resetEditor();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      setDeletes((d) => d + 1);
      if (mode === 'timed' && timedActive) {
        setTimedDeletes((d) => d + 1);
      }
    }
  };

  const handleInputChange = (nextValue: string) => {
    if (!currentItem) return;
    if (mode === 'timed' && !timedActive) {
      if (timedFinished) return;
      setTimedActive(true);
    }

    const now = Date.now();
    const activeSegmentStart = segmentStartedAt ?? now;
    if (segmentStartedAt === null) {
      setSegmentStartedAt(now);
      setNowMs(now);
    }

    setTyped(nextValue);

    if (matchesPracticeTarget(nextValue, currentItem)) {
      const durationMs = Math.max(
        500,
        accumulatedMs + Math.max(0, now - activeSegmentStart),
      );
      const accuracyReport = computeTypingAccuracy(
        currentItem.target,
        nextValue,
        deletes,
      );
      const wpm = computeWpm(accuracyReport.correctChars, durationMs);

      recordPracticeCompletion(
        progressStore,
        currentItem.id,
        wpm,
        accuracyReport.accuracy,
        durationMs,
        now,
      );
      setBestVersion((v) => v + 1);
      onProgressChanged?.();

      if (mode === 'timed') {
        setTimedSolvedCount((c) => c + 1);
        setTimedCorrectChars((c) => c + accuracyReport.correctChars);
        pickNextItem();
      } else {
        setAccumulatedMs(durationMs);
        setSegmentStartedAt(null);
        setLastAttempt({
          item: currentItem,
          typed: nextValue,
          wpm,
          accuracyReport,
          deletes,
          durationMs,
        });
        setCompletionDialogOpen(true);
      }
    }
  };

  const livePreview = useMemo(() => {
    if (!currentItem || currentItem.kind !== 'math') return null;
    return renderKatexSafe(typed, true);
  }, [typed, currentItem]);

  const elapsedMs =
    accumulatedMs +
    (segmentStartedAt !== null ? Math.max(0, nowMs - segmentStartedAt) : 0);
  const liveAcc = currentItem
    ? computeTypingAccuracy(currentItem.target, typed, deletes)
    : null;
  const liveWpm =
    liveAcc && elapsedMs > 800
      ? computeWpm(liveAcc.correctChars, elapsedMs)
      : 0;
  const timedSummaryWpm = computeWpm(timedCorrectChars, 60_000);

  return (
    <div className="space-y-4">
      {/* Mode & Level toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#000181] bg-[#FAF8F5] p-3">
        <PixelTabs<PracticeMode>
          activeId={mode}
          onSelect={switchMode}
          ariaLabel="Chế độ ôn tập LaTeX"
          tabs={[
            { id: 'single', label: 'Từng câu', icon: 'keyboard' },
            { id: 'timed', label: '60 giây liên tục', icon: 'clock' },
            { id: 'passage', label: 'Đoạn dài nhiều dòng', icon: 'file' },
          ]}
        />

        {mode === 'single' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {LESSON_LEVELS.map((lvl) => {
              const unlocked = unlockedLevels.includes(lvl.level);
              const selected = selectedLevel === lvl.level;
              return (
                <button
                  key={lvl.level}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    setSelectedLevel(lvl.level);
                    setItemIndex(0);
                    resetEditor();
                  }}
                  className={`font-pixel inline-flex items-center gap-1 border-2 border-[#000181] px-2.5 py-1 text-sm font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-[#006EE9] text-[#FAF8F5]'
                      : 'bg-[#FAF8F5] text-[#000181] hover:bg-[#D0FFA4]'
                  }`}
                >
                  {!unlocked && <PixelIcon name="lock" size={16} />}
                  <span>{lvl.code}</span>
                </button>
              );
            })}
          </div>
        )}

        {mode === 'timed' && (
          <div className="flex flex-wrap items-center gap-2">
            <PixelBadge tone={timedRemainingSec <= 10 ? 'error' : 'violet'}>
              <PixelIcon name="clock" size={16} />
              <span>{timedRemainingSec}s</span>
            </PixelBadge>
            <PixelBadge tone="lime">Đã xong: {timedSolvedCount}</PixelBadge>
            <PixelButton variant="primary" size="sm" onClick={startTimedRun}>
              {timedActive ? 'Chạy lại 60s' : 'Bắt đầu 60s'}
            </PixelButton>
          </div>
        )}

        {mode === 'passage' && (
          <div className="flex items-center gap-2">
            <span className="font-pixel text-sm font-bold text-[#000181]">
              Đoạn {(itemIndex % pool.length) + 1}/{pool.length}
            </span>
            <PixelButton variant="secondary" size="sm" onClick={pickNextItem}>
              Đổi đoạn khác
            </PixelButton>
          </div>
        )}
      </div>

      {currentItem && (
        <>
          {/* TOP TARGET BOX */}
          <div className="border-2 border-[#000181] bg-[#FAF8F5] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-pixel text-lg font-bold text-[#000181]">
                  {currentItem.title}
                </h2>
                <PixelBadge tone="violet">L{currentItem.level}</PixelBadge>
                <PixelBadge tone="sunny">
                  Độ khó {currentItem.difficulty}/5
                </PixelBadge>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-pixel text-sm font-semibold text-[#000181]">
                {currentBest && (
                  <PixelBadge tone="lime">
                    Kỷ lục: {currentBest.bestWpm} WPM · {currentBest.bestAccuracy}%
                  </PixelBadge>
                )}
                <span>
                  Câu {(itemIndex % pool.length) + 1}/{pool.length}
                </span>
              </div>
            </div>

            <div className="readable-surface border-2 border-[#000181] bg-[#FAF8F5] p-5">
              {currentItem.kind === 'math' ? (
                <div className="flex min-h-[4rem] items-center justify-center overflow-x-auto">
                  <KatexFormula latex={currentItem.target} display={true} />
                </div>
              ) : (
                <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-base leading-relaxed text-[#000181]">
                  {currentItem.target}
                </pre>
              )}
            </div>
          </div>

          {/* LIVE CHARACTER FEEDBACK STRIP (Lime = correct, wavy #E5174F = error) */}
          <LiveTypingFeedback target={currentItem.target} typed={typed} />

          {/* COMPILER-STYLE SPLIT: Left LaTeX Input | Right Live Preview */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left Editor */}
            <div className="border-2 border-[#000181] bg-[#FAF8F5] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-pixel text-sm font-bold text-[#000181]">
                <span>Trình gõ LaTeX (tắt auto-close)</span>
                <span className="tabular-nums">
                  WPM: {liveWpm.toFixed(1)} · Xóa: {deletes} ·{' '}
                  {(elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              <textarea
                ref={textareaRef}
                value={typed}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={currentItem.multiline ? 9 : 5}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                disabled={mode === 'timed' && timedFinished}
                placeholder={
                  currentItem.kind === 'math'
                    ? 'Gõ mã LaTeX khớp công thức đích bên trên...'
                    : 'Chép lại đoạn mã LaTeX bên trên...'
                }
                aria-label="Ô nhập mã LaTeX ôn tập"
                className="readable-surface w-full resize-y border-2 border-[#000181] bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-base leading-relaxed text-[#000181] placeholder:text-[#000181]/50 focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <PixelButton variant="secondary" size="sm" onClick={resetEditor}>
                  Làm lại
                </PixelButton>
                <div className="flex items-center gap-2">
                  <PixelButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setItemIndex(
                        (prev) => (prev - 1 + pool.length) % pool.length,
                      );
                      resetEditor();
                    }}
                  >
                    ← Câu trước
                  </PixelButton>
                  <PixelButton variant="primary" size="sm" onClick={pickNextItem}>
                    Bỏ qua →
                  </PixelButton>
                </div>
              </div>
            </div>

            {/* Right Live Preview */}
            <div className="border-2 border-[#000181] bg-[#FAF8F5] p-4">
              <div className="mb-2 flex items-center justify-between font-pixel text-sm font-bold text-[#000181]">
                <span>
                  {currentItem.kind === 'math'
                    ? 'Xem trước KaTeX'
                    : 'Xem trước tài liệu'}
                </span>
                {liveAcc && typed.length > 0 && (
                  <span>Khớp: {liveAcc.accuracy}%</span>
                )}
              </div>

              <div className="readable-surface flex min-h-[10.5rem] flex-col justify-center overflow-x-auto border-2 border-[#000181] bg-[#FAF8F5] p-4">
                {typed.trim() === '' ? (
                  <p className="text-center text-base text-[#000181]/60">
                    Bản xem trước trực tiếp hiển thị tại đây khi bạn gõ.
                  </p>
                ) : currentItem.kind === 'math' ? (
                  livePreview?.error ? (
                    <p
                      role="alert"
                      className="text-center font-mono text-sm font-semibold text-[#E5174F]"
                    >
                      Cú pháp chưa hoàn chỉnh — tiếp tục gõ hoặc kiểm tra dấu ngoặc.
                    </p>
                  ) : (
                    <div
                      className="flex items-center justify-center"
                      dangerouslySetInnerHTML={{
                        __html: livePreview?.html ?? '',
                      }}
                    />
                  )
                ) : (
                  <PassagePreview source={typed} />
                )}
              </div>

              {liveAcc && (
                <div className="mt-3">
                  <PixelProgressBar
                    value={liveAcc.accuracy}
                    max={100}
                    segments={10}
                    label="Độ chính xác ký tự hiện tại"
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* COMPLETION DIALOG: "Hoàn tất" with WPM & Accuracy + canonical error diff */}
      <PixelModal
        open={completionDialogOpen && lastAttempt !== null}
        title="Hoàn tất"
        accent="lime"
        onClose={() => setCompletionDialogOpen(false)}
      >
        {lastAttempt && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="border-2 border-[#000181] bg-[#D0FFA4] p-2.5 text-center">
                <p className="font-pixel text-xs font-bold">WPM</p>
                <p className="font-pixel text-2xl font-bold tabular-nums">
                  {lastAttempt.wpm.toFixed(1)}
                </p>
              </div>
              <div className="border-2 border-[#000181] bg-[#83E7FF] p-2.5 text-center">
                <p className="font-pixel text-xs font-bold">Chính xác</p>
                <p className="font-pixel text-2xl font-bold tabular-nums">
                  {lastAttempt.accuracyReport.accuracy}%
                </p>
              </div>
              <div className="border-2 border-[#000181] bg-[#E8A0FF] p-2.5 text-center">
                <p className="font-pixel text-xs font-bold">Số lần xóa</p>
                <p className="font-pixel text-2xl font-bold tabular-nums">
                  {lastAttempt.deletes}
                </p>
              </div>
              <div className="border-2 border-[#000181] bg-[#FAF8F5] p-2.5 text-center">
                <p className="font-pixel text-xs font-bold">Thời gian</p>
                <p className="font-pixel text-2xl font-bold tabular-nums">
                  {(lastAttempt.durationMs / 1000).toFixed(1)}s
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 font-pixel text-sm font-bold text-[#000181]">
                So sánh trên đáp án chuẩn (nền Lime = đúng, gạch lượn đỏ = sai/thiếu):
              </p>
              <div className="border-2 border-[#000181] bg-[#FAF8F5] p-3 font-mono text-base whitespace-pre-wrap break-all">
                {lastAttempt.accuracyReport.segments.map((seg, idx) => {
                  if (seg.kind === 'equal') {
                    return (
                      <span key={idx} className="bg-[#D0FFA4] text-[#000181]">
                        {seg.text}
                      </span>
                    );
                  }
                  return (
                    <span key={idx} className="practice-char-error font-semibold">
                      {seg.text}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <PixelButton variant="secondary" onClick={resetEditor}>
                Gõ lại câu này
              </PixelButton>
              <PixelButton variant="primary" onClick={pickNextItem}>
                Câu tiếp theo →
              </PixelButton>
            </div>
          </div>
        )}
      </PixelModal>

      {/* TIMED 60s COMPLETION DIALOG */}
      <PixelModal
        open={mode === 'timed' && timedFinished}
        title="Hoàn tất lượt 60 giây"
        accent="violet"
        onClose={() => setTimedFinished(false)}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="border-2 border-[#000181] bg-[#D0FFA4] p-3">
              <p className="font-pixel text-xs font-bold">Số công thức</p>
              <p className="font-pixel text-2xl font-bold">{timedSolvedCount}</p>
            </div>
            <div className="border-2 border-[#000181] bg-[#83E7FF] p-3">
              <p className="font-pixel text-xs font-bold">Tốc độ WPM</p>
              <p className="font-pixel text-2xl font-bold">
                {timedSummaryWpm.toFixed(1)}
              </p>
            </div>
            <div className="border-2 border-[#000181] bg-[#E8A0FF] p-3">
              <p className="font-pixel text-xs font-bold">Số lần xóa</p>
              <p className="font-pixel text-2xl font-bold">{timedDeletes}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <PixelButton variant="primary" onClick={startTimedRun}>
              Chơi lại 60 giây
            </PixelButton>
          </div>
        </div>
      </PixelModal>
    </div>
  );
}
