import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProgressStore } from '../../../core/storage';
import { LessonBlockView } from './LessonBlockView';
import {
  ALL_LESSONS,
  getLessonById,
  getLessonsByLevel,
  getLevelTodo,
  LESSON_LEVELS,
} from './lessonCatalog';
import { LessonsSidebar } from './LessonsSidebar';
import {
  areAllTryItsSolved,
  computeLevelProgress,
  getCompletedLessonIds,
  getTryItBlockIndices,
  getTryItSavedState,
  recordLessonCompletionIfNew,
  saveTryItState,
} from './progression';

interface LessonsPageProps {
  store: ProgressStore;
}

/**
 * Interactive LaTeX Lessons module with level-grouped sidebar, KaTeX demos,
 * AST-graded TryIt exercises, and 80% progressive level unlocking.
 */
export function LessonsPage({ store }: LessonsPageProps) {
  const [progressVersion, setProgressVersion] = useState(0);
  const [activeLessonId, setActiveLessonId] = useState<string>(
    () => ALL_LESSONS[0]?.id ?? '',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const lessonStartedAtRef = useRef<number>(Date.now());

  const completedLessonIds = useMemo(
    () => getCompletedLessonIds(store),
    [store, progressVersion],
  );

  const levelStatuses = useMemo(
    () =>
      computeLevelProgress(
        LESSON_LEVELS,
        getLessonsByLevel,
        completedLessonIds,
        getLevelTodo,
      ),
    [completedLessonIds],
  );

  const unlockedLessons = useMemo(
    () =>
      levelStatuses
        .filter((status) => status.unlocked)
        .flatMap((status) => status.lessons),
    [levelStatuses],
  );

  const activeLesson =
    getLessonById(activeLessonId) ?? unlockedLessons[0] ?? ALL_LESSONS[0];

  const activeLevelMeta = LESSON_LEVELS.find(
    (level) => level.level === activeLesson?.level,
  );

  useEffect(() => {
    lessonStartedAtRef.current = Date.now();
  }, [activeLesson?.id]);

  const activeIndex = unlockedLessons.findIndex(
    (lesson) => lesson.id === activeLesson?.id,
  );
  const prevLesson = activeIndex > 0 ? unlockedLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < unlockedLessons.length - 1
      ? unlockedLessons[activeIndex + 1]
      : null;

  const tryItIndices = activeLesson ? getTryItBlockIndices(activeLesson) : [];
  const solvedTryItCount = activeLesson
    ? tryItIndices.filter(
        (idx) => getTryItSavedState(store, activeLesson.id, idx)?.solved === true,
      ).length
    : 0;
  const isLessonCompleted = activeLesson
    ? completedLessonIds.has(activeLesson.id)
    : false;

  const handleSelectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setMobileMenuOpen(false);
  };

  const handleTryItChange = (
    blockIndex: number,
    value: string,
    solved: boolean,
  ) => {
    if (!activeLesson) {
      return;
    }

    saveTryItState(store, activeLesson.id, blockIndex, { value, solved });

    if (solved && areAllTryItsSolved(store, activeLesson)) {
      const elapsed = Date.now() - lessonStartedAtRef.current;
      recordLessonCompletionIfNew(store, activeLesson.id, elapsed);
    }

    setProgressVersion((v) => v + 1);
  };

  if (!activeLesson) {
    return (
      <section className="py-12">
        <p className="text-sm text-slate-600">Chưa có bài học nào.</p>
      </section>
    );
  }

  return (
    <div className="py-8 sm:py-10">
      {/* Mobile collapsible roadmap trigger */}
      <div className="mb-6 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          aria-expanded={mobileMenuOpen}
          className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <BookOpen className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <span className="truncate">
              {activeLevelMeta?.code} · {activeLesson.title}
            </span>
          </span>
          {mobileMenuOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          )}
        </button>

        {mobileMenuOpen && (
          <div className="mt-3">
            <LessonsSidebar
              levelStatuses={levelStatuses}
              activeLessonId={activeLesson.id}
              completedLessonIds={completedLessonIds}
              onSelectLesson={handleSelectLesson}
            />
          </div>
        )}
      </div>

      <div className="flex items-start gap-8">
        {/* Desktop level-grouped sidebar */}
        <div className="hidden lg:block w-72 shrink-0 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">
          <LessonsSidebar
            levelStatuses={levelStatuses}
            activeLessonId={activeLesson.id}
            completedLessonIds={completedLessonIds}
            onSelectLesson={handleSelectLesson}
          />
        </div>

        {/* Main lesson content */}
        <article
          aria-labelledby="active-lesson-title"
          className="min-w-0 flex-1 max-w-3xl"
        >
          <header className="border-b border-slate-200 pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-500">
                <span>{activeLevelMeta?.code ?? `L${activeLesson.level}`}</span>
                <span aria-hidden="true" className="mx-2 text-slate-400">
                  /
                </span>
                <span>{activeLevelMeta?.title ?? 'Bài học'}</span>
              </p>

              <div
                className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${
                  isLessonCompleted ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                {isLessonCompleted && (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isLessonCompleted
                    ? 'Đã hoàn thành bài học'
                    : `Thực hành: ${solvedTryItCount}/${tryItIndices.length}`}
                </span>
              </div>
            </div>

            <h1
              id="active-lesson-title"
              className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]"
            >
              {activeLesson.title}
            </h1>

            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">
              {activeLesson.summary}
            </p>
          </header>

          <div className="mt-7 space-y-6">
            {activeLesson.blocks.map((block, index) => {
              const savedTryIt =
                block.type === 'tryIt'
                  ? getTryItSavedState(store, activeLesson.id, index)
                  : null;

              return (
                <LessonBlockView
                  key={`${activeLesson.id}-${index}`}
                  lessonId={activeLesson.id}
                  blockIndex={index}
                  block={block}
                  tryItInitialValue={savedTryIt?.value}
                  tryItSolved={savedTryIt?.solved}
                  onTryItChange={handleTryItChange}
                />
              );
            })}
          </div>

          <nav
            aria-label="Điều hướng bài học"
            className="mt-10 flex items-center justify-between gap-4 border-t border-slate-200 pt-6"
          >
            <div>
              {prevLesson && (
                <button
                  type="button"
                  onClick={() => handleSelectLesson(prevLesson.id)}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bài trước</span>
                </button>
              )}
            </div>

            <div>
              {nextLesson && (
                <button
                  type="button"
                  onClick={() => handleSelectLesson(nextLesson.id)}
                  className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
                >
                  <span>Bài tiếp theo</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </nav>
        </article>
      </div>
    </div>
  );
}
