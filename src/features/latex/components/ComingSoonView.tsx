import type { ProgressStore } from '../../../core/storage';
import { listActivityResults } from '../../../core/storage';
import type { LatexTabMeta } from '../../../core/types';

interface ComingSoonViewProps {
  tab: LatexTabMeta;
  store: ProgressStore;
}

/**
 * Placeholder view rendered for LaTeX tabs that are not yet implemented.
 */
export function ComingSoonView({ tab, store }: ComingSoonViewProps) {
  const completedCount = listActivityResults(store, tab.activityType).length;

  return (
    <section aria-labelledby={`tab-heading-${tab.id}`} className="py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-slate-500">
          <span>LaTeX</span>
          <span aria-hidden="true" className="mx-2 text-slate-400">
            /
          </span>
          <span>{tab.label}</span>
        </p>

        <h1
          id={`tab-heading-${tab.id}`}
          className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]"
        >
          {tab.label}
        </h1>

        <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
          {tab.description}
        </p>
      </div>

      <div className="mt-8 rounded-lg border border-slate-200 bg-white p-8 sm:p-10">
        <div className="max-w-xl">
          <p className="text-base font-semibold text-slate-900">Sắp có</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Phân mục này đang được chuẩn bị nội dung và bài luyện tập. Toàn bộ tiến độ hoàn thành sẽ được lưu cục bộ trên trình duyệt của bạn.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>Trạng thái: Sắp có</span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="tabular-nums">
              Đã ghi nhận: {completedCount} lượt
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
