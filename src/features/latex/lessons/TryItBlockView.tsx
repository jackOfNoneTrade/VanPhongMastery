import { Check, HelpCircle, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  areMathExpressionsEqual,
  renderKatexSafe,
} from '../../../core/latex/normalizeMathAST';
import type { TryItBlock } from '../../../core/types';
import { KatexFormula } from '../components/KatexFormula';

interface TryItBlockViewProps {
  lessonId: string;
  blockIndex: number;
  block: TryItBlock;
  initialValue: string;
  initiallySolved: boolean;
  onStateChange: (value: string, solved: boolean) => void;
}

/**
 * Interactive side-by-side LaTeX input + live KaTeX preview graded by normalized AST.
 */
export function TryItBlockView({
  lessonId,
  blockIndex,
  block,
  initialValue,
  initiallySolved,
  onStateChange,
}: TryItBlockViewProps) {
  const [value, setValue] = useState(initialValue);
  const [solved, setSolved] = useState(initiallySolved);
  const [showHint, setShowHint] = useState(false);

  const inputId = `tryit-${lessonId}-${blockIndex}`;
  const preview = renderKatexSafe(value, true);

  const handleChange = (nextValue: string) => {
    setValue(nextValue);
    const matched = areMathExpressionsEqual(nextValue, block.goalLatex);
    const nextSolved = solved || matched;
    if (nextSolved !== solved) {
      setSolved(nextSolved);
    }
    onStateChange(nextValue, nextSolved);
  };

  const handleReset = () => {
    setValue(block.starter);
    const matched = areMathExpressionsEqual(block.starter, block.goalLatex);
    onStateChange(block.starter, solved || matched);
  };

  const isCurrentlyMatching = areMathExpressionsEqual(value, block.goalLatex);

  return (
    <div
      data-testid={`tryit-block-${blockIndex}`}
      className="border-2 border-[#000181] bg-[#FAF8F5] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-pixel text-xs font-bold text-[#006EE9]">
            Thực hành trực tiếp
          </p>
          <p className="text-base font-semibold text-[#000181]">
            {block.prompt ?? 'Nhập mã LaTeX để tạo công thức khớp với kết quả mục tiêu bên dưới.'}
          </p>
        </div>

        <div
          className={`font-pixel inline-flex items-center gap-1.5 border-2 border-[#000181] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap shrink-0 ${
            solved
              ? 'bg-[#D0FFA4] text-[#000181]'
              : 'bg-[#FAF8F5] text-[#000181]'
          }`}
        >
          {solved && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{solved ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</span>
        </div>
      </div>

      {/* Target formula to match */}
      <div className="mt-4 border-2 border-[#000181] bg-[#FAF8F5] px-4 py-3">
        <p className="font-pixel text-xs font-bold text-[#000181]">
          Kết quả mục tiêu
        </p>
        <div className="mt-1.5 flex min-h-[2.75rem] items-center justify-center">
          <KatexFormula latex={block.goalLatex} display={true} />
        </div>
      </div>

      {/* Side-by-side editor and live KaTeX preview */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col">
          <label
            htmlFor={inputId}
            className="font-pixel text-xs font-bold text-[#000181]"
          >
            Nhập mã LaTeX
          </label>
          <textarea
            id={inputId}
            value={value}
            onChange={(event) => handleChange(event.target.value)}
            rows={3}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Gõ công thức LaTeX..."
            className="mt-1.5 w-full flex-1 resize-none border-2 border-[#000181] bg-[#FAF8F5] px-3 py-2.5 font-mono text-base text-[#000181] placeholder:text-[#000181]/50 focus:outline-none"
          />
        </div>

        <div className="flex flex-col">
          <span className="font-pixel text-xs font-bold text-[#000181]">
            Xem trước KaTeX
          </span>
          <div className="mt-1.5 flex min-h-[5.5rem] flex-1 items-center justify-center border-2 border-[#000181] bg-[#FAF8F5] px-3 py-2.5">
            {value.trim() === '' ? (
              <span className="text-sm text-[#000181]/60">
                Công thức sẽ hiển thị tại đây khi bạn gõ
              </span>
            ) : preview.error ? (
              <span
                role="alert"
                className="text-sm font-mono font-semibold text-[#E5174F] break-words text-center"
              >
                Cú pháp chưa hợp lệ — hãy kiểm tra lại ngoặc hoặc tên lệnh.
              </span>
            ) : (
              <div
                className="overflow-x-auto text-[#000181]"
                dangerouslySetInnerHTML={{ __html: preview.html }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Feedback and controls row */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#000181] pt-3">
        <div className="text-sm font-medium">
          {isCurrentlyMatching ? (
            <span className="inline-flex items-center gap-1.5 bg-[#D0FFA4] px-2 py-0.5 font-semibold text-[#000181]">
              <Check className="h-4 w-4" aria-hidden="true" />
              Chính xác — biểu thức khớp hoàn toàn với mục tiêu.
            </span>
          ) : value.trim() !== block.starter.trim() && !preview.error ? (
            <span className="text-[#000181]">
              Biểu thức hợp lệ nhưng chưa khớp mục tiêu.
            </span>
          ) : (
            <span className="text-[#000181]">
              So sánh theo cấu trúc công thức (bỏ qua khoảng trắng).
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            aria-expanded={showHint}
            className="font-pixel inline-flex items-center gap-1.5 border-2 border-[#000181] bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {showHint ? 'Ẩn gợi ý' : 'Gợi ý'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="font-pixel inline-flex items-center gap-1.5 border-2 border-[#000181] bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Đặt lại
          </button>
        </div>
      </div>

      {showHint && (
        <div className="mt-3 border-2 border-[#000181] bg-[#83E7FF] px-3.5 py-2.5 text-sm leading-relaxed text-[#000181]">
          <span className="font-bold">Gợi ý: </span>
          {block.hint}
        </div>
      )}
    </div>
  );
}
