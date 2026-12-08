import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { DiffReferenceView } from './DiffReferenceView';
import type { TypingAttemptEvaluation } from './metrics';
import type { TypingItemBest } from './typingStorage';

interface TypingResultSummaryProps {
  evaluation: TypingAttemptEvaluation;
  best: TypingItemBest | null;
  isNewBestWpm: boolean;
  isNewBestAccuracy: boolean;
  hasNext: boolean;
  onRetry: () => void;
  onNext?: () => void;
}

function formatSeconds(durationMs: number): string {
  return `${(durationMs / 1000).toFixed(1)}s`;
}

/**
 * Displays completion metrics (WPM, accuracy, deletes, duration), best records,
 * and character error highlights on the canonical target answer.
 */
export function TypingResultSummary({
  evaluation,
  best,
  isNewBestWpm,
  isNewBestAccuracy,
  hasNext,
  onRetry,
  onNext,
}: TypingResultSummaryProps) {
  return (
    <div
      data-testid="typing-result-summary"
      className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>Hoàn thành công thức</span>
        </div>

        {best && (
          <p className="text-xs text-slate-500 tabular-nums">
            <span>Kỷ lục câu này: </span>
            <span className="font-medium text-slate-800">{best.bestWpm} WPM</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-400">
              ·
            </span>
            <span className="font-medium text-slate-800">{best.bestAccuracy}%</span>
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200">
        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Tốc độ (WPM)</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-semibold text-slate-900 tabular-nums">
              {evaluation.wpm}
            </span>
            {isNewBestWpm && (
              <span className="text-[11px] font-medium text-teal-700">
                Kỷ lục mới
              </span>
            )}
          </dd>
        </div>

        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Độ chính xác</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-semibold text-slate-900 tabular-nums">
              {evaluation.accuracy}%
            </span>
            {isNewBestAccuracy && (
              <span className="text-[11px] font-medium text-teal-700">
                Kỷ lục mới
              </span>
            )}
          </dd>
        </div>

        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Số lần xóa</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
            {evaluation.deleteCount}
          </dd>
        </div>

        <div className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">Thời gian</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
            {formatSeconds(evaluation.durationMs)}
          </dd>
        </div>
      </dl>

      <DiffReferenceView segments={evaluation.segments} />

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Làm lại</span>
        </button>

        {hasNext && onNext && (
          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
          >
            <span>Câu tiếp theo</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
