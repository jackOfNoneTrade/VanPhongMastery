import { useEffect, useRef, useState } from 'react';
import { KatexFormula } from '../latex/components/KatexFormula';
import type { ParsedPreviewBlock } from './types';

// Resolve pdf.js worker URL via Vite static asset bundling
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

interface PdfCanvasViewerProps {
  pdfBytes: Uint8Array | null;
  previewBlocks: ParsedPreviewBlock[];
  viewMode: 'pdf' | 'katex';
}

function RichTextWithMath({ text }: { text: string }) {
  const segments = text.split(/(\$[^$]+\$)/g);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.startsWith('$') && seg.endsWith('$') ? (
          <span key={idx} className="mx-0.5 inline-block align-middle">
            <KatexFormula latex={seg.slice(1, -1)} display={false} />
          </span>
        ) : (
          <span key={idx}>{seg}</span>
        ),
      )}
    </>
  );
}

/**
 * Dual-mode academic preview:
 * - "pdf": renders genuine compiled PDF bytes onto crisp <canvas> via lazy-loaded pdfjs-dist
 * - "katex": renders crisp >=16px Vietnamese academic paper layout with live KaTeX math formulas
 */
export function PdfCanvasViewer({
  pdfBytes,
  previewBlocks,
  viewMode,
}: PdfCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    setPageNum(1);
  }, [pdfBytes]);

  useEffect(() => {
    if (viewMode !== 'pdf' || !pdfBytes || !canvasRef.current) {
      return;
    }

    let cancelled = false;
    setRendering(true);
    setPdfError(null);

    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(pdfBytes),
        });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        setTotalPages(pdfDoc.numPages);
        const targetPage = Math.max(1, Math.min(pageNum, pdfDoc.numPages));
        const page = await pdfDoc.getPage(targetPage);
        if (cancelled || !canvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        }).promise;
      } catch (err) {
        if (!cancelled) {
          setPdfError(
            err instanceof Error
              ? err.message
              : 'Không thể hiển thị PDF bằng pdf.js.',
          );
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pageNum, scale, viewMode]);

  if (viewMode === 'katex') {
    return (
      <div className="readable-surface h-[520px] overflow-y-auto border-t-0 bg-[#FAF8F5] p-5 sm:p-7">
        <div className="mx-auto max-w-[680px] border-2 border-[#000181] bg-[#FAF8F5] px-7 py-8">
          {previewBlocks.length === 0 ? (
            <p className="text-center text-base text-[#000181]/60">
              Nhấn Biên dịch (Ctrl+Enter) để xem tài liệu.
            </p>
          ) : (
            <div className="space-y-4 text-base leading-relaxed text-[#000181]">
              {previewBlocks.map((block, idx) => {
                switch (block.type) {
                  case 'title':
                    return (
                      <h1
                        key={idx}
                        className="text-center text-2xl font-bold text-slate-900"
                      >
                        {block.text}
                      </h1>
                    );
                  case 'meta':
                    return (
                      <p
                        key={idx}
                        className="text-center text-sm text-slate-600"
                      >
                        {block.text}
                      </p>
                    );
                  case 'abstract':
                    return (
                      <div
                        key={idx}
                        className="mx-4 border-y border-slate-200 py-3 text-sm text-slate-700"
                      >
                        <p className="mb-1 text-center font-semibold uppercase tracking-wide text-slate-900">
                          Tóm tắt
                        </p>
                        <p>
                          <RichTextWithMath text={block.text ?? ''} />
                        </p>
                      </div>
                    );
                  case 'section':
                    return (
                      <h2
                        key={idx}
                        className="pt-2 text-lg font-bold text-slate-900"
                      >
                        {block.text}
                      </h2>
                    );
                  case 'subsection':
                    return (
                      <h3
                        key={idx}
                        className="pt-1 text-base font-bold text-slate-800"
                      >
                        {block.text}
                      </h3>
                    );
                  case 'math':
                    return (
                      <div
                        key={idx}
                        className="my-3 flex justify-center overflow-x-auto py-1"
                      >
                        <KatexFormula latex={block.text ?? ''} display={true} />
                      </div>
                    );
                  case 'theorem':
                    return (
                      <div
                        key={idx}
                        className="border-l-4 border-slate-800 bg-slate-50 px-4 py-3 text-base"
                      >
                        <span className="font-bold text-slate-900">
                          {block.label}.{' '}
                        </span>
                        <span className="italic text-slate-800">
                          <RichTextWithMath text={block.text ?? ''} />
                        </span>
                      </div>
                    );
                  case 'list':
                    return (
                      <ul
                        key={idx}
                        className="list-disc space-y-1 pl-6 text-base text-slate-800"
                      >
                        {(block.items ?? []).map((item, i) => (
                          <li key={i}>
                            <RichTextWithMath text={item} />
                          </li>
                        ))}
                      </ul>
                    );
                  case 'table':
                    return (
                      <figure key={idx} className="my-4">
                        {block.caption && (
                          <figcaption className="mb-2 text-center text-sm font-semibold text-slate-700">
                            Bảng: {block.caption}
                          </figcaption>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full border-y-2 border-slate-900 text-left text-sm">
                            <tbody>
                              {(block.rows ?? []).map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className={
                                    rIdx === 0
                                      ? 'border-b border-slate-700 font-semibold'
                                      : ''
                                  }
                                >
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="px-3 py-1.5">
                                      <RichTextWithMath text={cell} />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </figure>
                    );
                  case 'figure':
                    return (
                      <figure key={idx} className="my-4 text-center">
                        {block.imageDataUrl ? (
                          <img
                            src={block.imageDataUrl}
                            alt={block.caption ?? block.text ?? 'Hình minh họa'}
                            className="mx-auto max-h-56 border border-slate-200 object-contain"
                          />
                        ) : (
                          <div className="mx-auto border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                            Ảnh đính kèm: {block.text}
                          </div>
                        )}
                        {block.caption && (
                          <figcaption className="mt-2 text-sm text-slate-600">
                            Hình: {block.caption}
                          </figcaption>
                        )}
                      </figure>
                    );
                  case 'bibliography':
                    return (
                      <div key={idx} className="border-t border-slate-300 pt-4">
                        <h2 className="mb-2 text-base font-bold text-slate-900">
                          Tài liệu tham khảo
                        </h2>
                        <ul className="space-y-1.5 text-sm text-slate-700">
                          {(block.items ?? []).map((ref, i) => (
                            <li key={i}>{ref}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  default:
                    return (
                      <p key={idx} className="text-base text-slate-800">
                        <RichTextWithMath text={block.text ?? ''} />
                      </p>
                    );
                }
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[520px] flex-col border border-slate-300 bg-[#e2e8f0]">
      {/* PDF toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
        <div className="flex items-center gap-2 font-mono">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            className="border border-slate-300 px-2 py-0.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            ←
          </button>
          <span>
            Trang {pageNum}/{totalPages}
          </span>
          <button
            type="button"
            disabled={pageNum >= totalPages}
            onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
            className="border border-slate-300 px-2 py-0.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            →
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, +(s - 0.15).toFixed(2)))}
            className="border border-slate-300 px-2 py-0.5 hover:bg-slate-100 cursor-pointer"
          >
            -
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.0, +(s + 0.15).toFixed(2)))}
            className="border border-slate-300 px-2 py-0.5 hover:bg-slate-100 cursor-pointer"
          >
            +
          </button>
        </div>
      </div>

      {/* PDF Canvas area */}
      <div className="flex flex-1 items-start justify-center overflow-auto p-4">
        {pdfError ? (
          <div className="border border-rose-300 bg-white p-4 text-sm text-rose-700">
            Lỗi hiển thị PDF.js: {pdfError}
          </div>
        ) : !pdfBytes ? (
          <div className="mt-16 text-sm text-slate-600">
            Nhấn <strong>Biên dịch (Ctrl+Enter)</strong> để tạo trang PDF.
          </div>
        ) : (
          <div className="relative bg-white shadow-md">
            <canvas ref={canvasRef} className="block" />
            {rendering && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-mono text-slate-700">
                Đang dựng trang PDF...
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
