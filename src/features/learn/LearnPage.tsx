import { useEffect, useMemo, useRef, useState } from 'react';
import { progressStore } from '../../core/storage';
import { LessonBlockView } from '../latex/lessons/LessonBlockView';
import {
  ALL_LESSONS,
  getLessonsByLevel,
  getLevelTodo,
  LESSON_LEVELS,
} from '../latex/lessons/lessonCatalog';
import {
  areAllTryItsSolved,
  computeLevelProgress,
  getCompletedLessonIds,
  getTryItSavedState,
  recordLessonCompletionIfNew,
  saveTryItState,
} from '../latex/lessons/progression';
import {
  PixelBadge,
  PixelButton,
  PixelIcon,
  PixelProgressBar,
} from '../../ui/pixel';

/**
 * Tab "Học" — Document Viewer metaphor inside MonitorView:
 * Left: Level folder tree (L1–L6 folders + lesson files, unlocking at >=80%).
 * Right: Flat Paper (#FAF8F5) reading surface (>=16px, Night Skies #000181 ink)
 * with KaTeX math demos and side-by-side TryIt exercises.
 */
export function LearnPage({
  onProgressChanged,
}: {
  onProgressChanged?: () => void;
}) {
  const [completedIds, setCompletedIds] = useState<Set<string>>(() =>
    getCompletedLessonIds(progressStore),
  );
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    () => getLessonsByLevel(1)[0]?.id ?? '',
  );
  const [tryItVersion, setTryItVersion] = useState(0);
  const lessonStartedAtRef = useRef<number>(Date.now());

  const levelProgressList = useMemo(
    () =>
      computeLevelProgress(
        LESSON_LEVELS,
        getLessonsByLevel,
        completedIds,
        getLevelTodo,
      ),
    [completedIds],
  );

  const activeLevelInfo =
    levelProgressList.find((item) => item.meta.level === selectedLevel) ??
    levelProgressList[0];

  const activeLevelLessons = useMemo(
    () => getLessonsByLevel(activeLevelInfo.meta.level),
    [activeLevelInfo.meta.level],
  );

  const activeLesson =
    activeLevelLessons.find((l) => l.id === selectedLessonId) ??
    activeLevelLessons[0] ??
    null;

  useEffect(() => {
    lessonStartedAtRef.current = Date.now();
  }, [activeLesson?.id]);

  const activeTryItStates = useMemo(() => {
    if (!activeLesson) {
      return new Map<number, { value: string; solved: boolean }>();
    }
    const map = new Map<number, { value: string; solved: boolean }>();
    activeLesson.blocks.forEach((block, index) => {
      if (block.type === 'tryIt') {
        const saved = getTryItSavedState(progressStore, activeLesson.id, index);
        if (saved) {
          map.set(index, saved);
        }
      }
    });
    return map;
    // tryItVersion refreshes saved TryIt state
  }, [activeLesson, tryItVersion]);

  const handleSelectLevel = (level: number) => {
    const info = levelProgressList.find((item) => item.meta.level === level);
    if (!info || !info.unlocked) return;
    setSelectedLevel(level);
    const first = getLessonsByLevel(level)[0];
    setSelectedLessonId(first?.id ?? '');
  };

  const handleTryItChange = (
    blockIndex: number,
    value: string,
    solved: boolean,
  ) => {
    if (!activeLesson) return;
    saveTryItState(progressStore, activeLesson.id, blockIndex, {
      value,
      solved,
    });
    setTryItVersion((v) => v + 1);

    if (solved && areAllTryItsSolved(progressStore, activeLesson)) {
      const durationMs = Math.max(0, Date.now() - lessonStartedAtRef.current);
      const added = recordLessonCompletionIfNew(
        progressStore,
        activeLesson.id,
        durationMs,
      );
      if (added) {
        setCompletedIds(getCompletedLessonIds(progressStore));
        onProgressChanged?.();
      }
    }
  };

  const handleManualComplete = () => {
    if (!activeLesson) return;
    const durationMs = Math.max(0, Date.now() - lessonStartedAtRef.current);
    const added = recordLessonCompletionIfNew(
      progressStore,
      activeLesson.id,
      durationMs,
    );
    if (added) {
      setCompletedIds(getCompletedLessonIds(progressStore));
      onProgressChanged?.();
    }
  };

  const unlockedLessonsFlat = useMemo(() => {
    return levelProgressList
      .filter((lp) => lp.unlocked)
      .flatMap((lp) => getLessonsByLevel(lp.meta.level));
  }, [levelProgressList]);

  const currentFlatIndex = activeLesson
    ? unlockedLessonsFlat.findIndex((l) => l.id === activeLesson.id)
    : -1;
  const nextUnlockedLesson =
    currentFlatIndex >= 0
      ? (unlockedLessonsFlat[currentFlatIndex + 1] ?? null)
      : null;

  const isCurrentLessonDone = activeLesson
    ? completedIds.has(activeLesson.id)
    : false;
  const allTryItsDone = activeLesson
    ? areAllTryItsSolved(progressStore, activeLesson)
    : false;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[270px_minmax(0,1fr)] items-start">
      {/* Left: Document Viewer Level Folder Tree */}
      <aside
        aria-label="Cây thư mục cấp độ L1–L6"
        className="border-2 border-[#000181] bg-[#FAF8F5] p-3"
      >
        <div className="mb-3 border-b-2 border-[#000181] pb-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-pixel inline-flex items-center gap-1.5 text-sm font-bold text-[#000181]">
              <PixelIcon name="folder" size={16} />
              <span>Thư mục bài học</span>
            </span>
            <span className="font-pixel text-xs font-bold text-[#006EE9] tabular-nums">
              {completedIds.size}/{ALL_LESSONS.length}
            </span>
          </div>
          <PixelProgressBar
            value={completedIds.size}
            max={Math.max(1, ALL_LESSONS.length)}
            segments={10}
            compact
            label="Tổng tiến độ học LaTeX"
          />
        </div>

        <ul className="space-y-1.5">
          {levelProgressList.map((info) => {
            const isSelected = info.meta.level === activeLevelInfo.meta.level;
            const levelLessons = getLessonsByLevel(info.meta.level);
            const pct = Math.round(info.completionRatio * 100);

            return (
              <li
                key={info.meta.level}
                className="border-2 border-[#000181] bg-[#FAF8F5]"
              >
                <button
                  type="button"
                  disabled={!info.unlocked}
                  onClick={() => handleSelectLevel(info.meta.level)}
                  className={`flex w-full items-start justify-between gap-2 px-2.5 py-2 text-left disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer ${
                    isSelected
                      ? 'bg-[#83E7FF] text-[#000181]'
                      : 'bg-[#FAF8F5] text-[#000181] hover:bg-[#D0FFA4]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PixelIcon
                        name={info.unlocked ? 'folder' : 'lock'}
                        size={16}
                      />
                      <span className="font-pixel text-sm font-bold truncate">
                        {info.meta.code} · {info.meta.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#000181]">
                      {info.unlocked
                        ? `${info.completedCount}/${info.totalCount} bài (${pct}%)`
                        : 'Cần ≥80% cấp trước để mở'}
                    </p>
                  </div>
                  {info.completionRatio >= 0.8 && (
                    <PixelIcon name="check" size={16} />
                  )}
                </button>

                {isSelected && info.unlocked && levelLessons.length > 0 && (
                  <ul className="border-t-2 border-[#000181] bg-[#FAF8F5] p-1.5 space-y-1">
                    {levelLessons.map((lesson, idx) => {
                      const done = completedIds.has(lesson.id);
                      const current = activeLesson?.id === lesson.id;
                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.id)}
                            className={`flex w-full items-center gap-2 border px-2 py-1.5 text-left text-sm cursor-pointer ${
                              current
                                ? 'border-[#000181] bg-[#006EE9] font-semibold text-[#FAF8F5]'
                                : 'border-transparent text-[#000181] hover:border-[#000181] hover:bg-[#D0FFA4]'
                            }`}
                          >
                            <PixelIcon
                              name={done ? 'check' : 'file'}
                              size={16}
                            />
                            <span className="truncate">
                              {idx + 1}. {lesson.title}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Right: Crisp Flat Paper Document Reading Pane (>=16px) */}
      <section className="min-w-0 space-y-4">
        {activeLesson ? (
          <>
            <div className="border-2 border-[#000181] bg-[#FAF8F5] p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#000181] pb-3">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <PixelBadge tone="blue">{activeLevelInfo.meta.code}</PixelBadge>
                    <PixelBadge tone="sunny">{activeLevelInfo.meta.title}</PixelBadge>
                  </div>
                  <h2 className="font-pixel text-2xl font-bold text-[#000181]">
                    {activeLesson.title}
                  </h2>
                  <p className="mt-1 text-base text-[#000181]">
                    {activeLesson.summary}
                  </p>
                </div>

                {isCurrentLessonDone ? (
                  <PixelBadge tone="lime">
                    <PixelIcon name="check" size={16} />
                    <span>Đã hoàn thành</span>
                  </PixelBadge>
                ) : (
                  <PixelBadge tone="violet">
                    <PixelIcon name="file" size={16} />
                    <span>Đang đọc</span>
                  </PixelBadge>
                )}
              </div>

              {/* Readable >=16px lesson body */}
              <article className="readable-surface mt-5 space-y-6">
                {activeLesson.blocks.map((block, index) => {
                  const saved = activeTryItStates.get(index);
                  return (
                    <LessonBlockView
                      key={`${activeLesson.id}-${index}`}
                      lessonId={activeLesson.id}
                      blockIndex={index}
                      block={block}
                      tryItInitialValue={saved?.value}
                      tryItSolved={saved?.solved}
                      onTryItChange={handleTryItChange}
                    />
                  );
                })}
              </article>
            </div>

            {/* Bottom action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#000181] bg-[#FAF8F5] px-4 py-3">
              <p className="text-sm font-medium text-[#000181]">
                {isCurrentLessonDone
                  ? 'Bài học đã được lưu vào bảng tiến độ văn phòng.'
                  : allTryItsDone
                    ? 'Tất cả bài thực hành đã khớp cấu trúc AST.'
                    : 'Hoàn thành các bài thực hành trên để tự động đánh dấu xong.'}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isCurrentLessonDone && (
                  <PixelButton
                    variant="secondary"
                    size="sm"
                    onClick={handleManualComplete}
                  >
                    <PixelIcon name="check" size={16} />
                    <span>Đánh dấu đã học</span>
                  </PixelButton>
                )}

                {nextUnlockedLesson && (
                  <PixelButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setSelectedLevel(nextUnlockedLesson.level);
                      setSelectedLessonId(nextUnlockedLesson.id);
                    }}
                  >
                    <span>Bài tiếp theo →</span>
                  </PixelButton>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="border-2 border-[#000181] bg-[#FAF8F5] p-6 text-base text-[#000181]">
            Chọn một thư mục cấp độ đã mở bên trái để bắt đầu đọc tài liệu.
          </div>
        )}
      </section>
    </div>
  );
}
