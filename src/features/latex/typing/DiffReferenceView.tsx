import type { DiffSegment } from './metrics';

interface DiffReferenceViewProps {
  segments: readonly DiffSegment[];
  title?: string;
}

/**
 * Highlights character-level differences directly on the canonical target LaTeX.
 */
export function DiffReferenceView({
  segments,
  title = 'Đáp án chuẩn (đối chiếu ký tự)',
}: DiffReferenceViewProps) {
  const hasErrors = segments.some((seg) => seg.kind !== 'equal');

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800">{title}</p>
        {hasErrors ? (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border border-red-300 bg-red-100" />
              <span>Thiếu / khác chuẩn</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border border-amber-300 bg-amber-100" />
              <span>Ký tự thừa đã gõ</span>
            </span>
          </div>
        ) : (
          <span className="text-xs font-medium text-teal-700">
            Khớp chính xác từng ký tự
          </span>
        )}
      </div>

      <pre
        data-testid="typing-diff-reference"
        className="mt-2.5 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-slate-200 bg-white px-3.5 py-3 font-mono text-[13px] leading-relaxed text-slate-900"
      >
        {segments.map((seg, index) => {
          if (seg.kind === 'equal') {
            return <span key={index}>{seg.text}</span>;
          }
          if (seg.kind === 'missing') {
            return (
              <mark
                key={index}
                title="Ký tự thiếu hoặc khác đáp án chuẩn"
                className="rounded-xs bg-red-100 px-0.5 text-red-800 underline decoration-red-500 decoration-2 underline-offset-2"
              >
                {seg.text}
              </mark>
            );
          }
          return (
            <del
              key={index}
              title="Ký tự thừa bạn đã gõ"
              className="rounded-xs bg-amber-100 px-0.5 text-amber-900 line-through"
            >
              {seg.text}
            </del>
          );
        })}
      </pre>
    </div>
  );
}
