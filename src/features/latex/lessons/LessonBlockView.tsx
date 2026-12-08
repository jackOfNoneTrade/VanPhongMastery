import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import type { LessonBlock } from '../../../core/types';
import { KatexFormula } from '../components/KatexFormula';
import { MarkdownText } from './MarkdownText';
import { TryItBlockView } from './TryItBlockView';

interface LessonBlockViewProps {
  lessonId: string;
  blockIndex: number;
  block: LessonBlock;
  tryItInitialValue?: string;
  tryItSolved?: boolean;
  onTryItChange?: (blockIndex: number, value: string, solved: boolean) => void;
}

function CodeBlockView({ latex, caption }: { latex: string; caption?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  return (
    <figure className="overflow-hidden border-2 border-[#000181] bg-[#FAF8F5]">
      <div className="flex items-center justify-between gap-3 border-b-2 border-[#000181] bg-[#83E7FF] px-4 py-2">
        <figcaption className="font-pixel text-sm font-bold text-[#000181] truncate">
          {caption ?? 'Mã nguồn LaTeX'}
        </figcaption>
        <button
          type="button"
          onClick={handleCopy}
          className="font-pixel inline-flex items-center gap-1.5 border-2 border-[#000181] bg-[#FAF8F5] px-2.5 py-0.5 text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#000181]" aria-hidden="true" />
              <span>Đã sao chép</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-base leading-relaxed text-[#000181]">
        <code>{latex}</code>
      </pre>
    </figure>
  );
}

/**
 * Dispatches each structured lesson block to its matching renderer.
 */
export function LessonBlockView({
  lessonId,
  blockIndex,
  block,
  tryItInitialValue,
  tryItSolved,
  onTryItChange,
}: LessonBlockViewProps) {
  switch (block.type) {
    case 'text':
      return <MarkdownText markdown={block.markdown} />;

    case 'code':
      return <CodeBlockView latex={block.latex} caption={block.caption} />;

    case 'mathDemo':
      return (
        <figure className="border-2 border-[#000181] bg-[#FAF8F5] p-5">
          <div className="overflow-x-auto border border-[#000181] bg-[#FAF8F5] px-4 py-3">
            <div className="mx-auto flex min-h-[3.25rem] w-max min-w-full items-center justify-center">
              <KatexFormula latex={block.latex} display={block.display ?? true} />
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-1.5 border-t-2 border-[#000181] pt-3">
            <code className="overflow-x-auto font-mono text-sm font-medium text-[#000181]">
              {block.latex}
            </code>
            {block.caption && (
              <figcaption className="text-sm leading-relaxed text-[#000181]">
                {block.caption}
              </figcaption>
            )}
          </div>
        </figure>
      );

    case 'tryIt':
      return (
        <TryItBlockView
          key={`${lessonId}-${blockIndex}`}
          lessonId={lessonId}
          blockIndex={blockIndex}
          block={block}
          initialValue={tryItInitialValue ?? block.starter}
          initiallySolved={tryItSolved ?? false}
          onStateChange={(value, solved) =>
            onTryItChange?.(blockIndex, value, solved)
          }
        />
      );
  }
}
