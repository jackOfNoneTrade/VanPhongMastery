import { Check, Lock } from 'lucide-react';
import type { LevelProgressStatus } from './progression';

interface LessonsSidebarProps {
  levelStatuses: readonly LevelProgressStatus[];
  activeLessonId: string;
  completedLessonIds: ReadonlySet<string>;
  onSelectLesson: (lessonId: string) => void;
}

/**
 * Level-grouped sidebar displaying L1–L6 progression, unlock rules, and lesson selection.
 */
export function LessonsSidebar({
  levelStatuses,
  activeLessonId,
  completedLessonIds,
  onSelectLesson,
}: LessonsSidebarProps) {
  const totalAvailable = levelStatuses.reduce(
    (sum, item) => sum + item.totalCount,
    0,
  );
  const totalCompleted = levelStatuses.reduce(
    (sum, item) => sum + item.completedCount,
    0,
  );
  const overallPercent =
    totalAvailable > 0 ? Math.round((totalCompleted / totalAvailable) * 100) : 0;

  return (
    <aside aria-label="Lộ trình bài học LaTeX" className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Lộ trình LaTeX
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {totalCompleted}/{totalAvailable} bài
          </span>
        </div>
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={overallPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tiến độ hoàn thành bài học"
        >
          <div
            className="h-full bg-teal-700 transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${overallPercent / 100})` }}
          />
        </div>
      </div>

      <div className="space-y-3">
        {levelStatuses.map((status, index) => {
          const prevCode = index > 0 ? levelStatuses[index - 1].meta.code : null;
          const isStub = status.totalCount === 0;

          return (
            <div
              key={status.meta.level}
              data-testid={`level-group-${status.meta.level}`}
              className="rounded-lg border border-slate-200 bg-white p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    <span>{status.meta.code}</span>
                    <span aria-hidden="true" className="mx-1.5 text-slate-400">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {isStub
                        ? 'Sắp có'
                        : `${status.completedCount}/${status.totalCount}`}
                    </span>
                  </p>
                  <h3 className="mt-0.5 text-sm font-semibold text-slate-900">
                    {status.meta.title}
                  </h3>
                </div>

                {!status.unlocked && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 whitespace-nowrap shrink-0"
                    title={
                      prevCode
                        ? `Hoàn thành ít nhất 80% ${prevCode} để mở khóa`
                        : 'Đang khóa'
                    }
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Khóa</span>
                  </span>
                )}
              </div>

              {isStub ? (
                <div className="mt-2.5 border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-500">
                  <p>Nội dung đang biên soạn.</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {status.meta.topics.join(' · ')}
                  </p>
                </div>
              ) : !status.unlocked ? (
                <div className="mt-2.5 border-t border-slate-100 pt-2.5 space-y-1.5">
                  <p className="text-xs text-slate-500">
                    Hoàn thành ít nhất 80% {prevCode} để mở khóa.
                  </p>
                  <ul className="space-y-1">
                    {status.lessons.map((lesson) => (
                      <li
                        key={lesson.id}
                        className="flex items-center gap-2 px-2 py-1 text-xs text-slate-400"
                      >
                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{lesson.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5">
                  {status.lessons.map((lesson) => {
                    const isActive = lesson.id === activeLessonId;
                    const isDone = completedLessonIds.has(lesson.id);

                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson.id)}
                          aria-current={isActive ? 'true' : undefined}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-teal-50 text-teal-800'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span className="leading-snug">{lesson.title}</span>
                          {isDone && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-teal-700"
                              aria-label="Đã hoàn thành"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
