import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { progressStore, recordActivityResult } from '../../core/storage';
import {
  PixelBadge,
  PixelButton,
  PixelIcon,
  PixelTabs,
} from '../../ui/pixel';
import {
  CodeMirrorEditor,
  type CodeMirrorEditorHandle,
} from './CodeMirrorEditor';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import { COMPILER_TEMPLATES } from './templates';
import type {
  CompileResult,
  CompilerBackendId,
  CompilerFiles,
  CompilerProgressPhase,
  LatexEngineKind,
  VirtualProjectFile,
} from './types';
import { WorkerLatexCompiler } from './workerClient';

const PHASE_LABEL_VI: Record<CompilerProgressPhase, string> = {
  'loading-engine': 'Đang tải engine WASM...',
  'compiling-pass-1': 'Đang biên dịch (lượt 1)...',
  'running-bibtex': 'Đang chạy BibTeX...',
  'compiling-pass-2': 'Đang biên dịch lượt 2 (\\ref/\\cite)...',
  'rendering-pdf': 'Đang tạo PDF...',
  done: 'Hoàn tất',
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Tab "Compiler" — Retro IDE metaphor inside MonitorView.
 * Crisp flat Paper (#FAF8F5) + Night Skies (#000181) IDE toolbar, multi-file tabs,
 * 16px CodeMirror 6 sTeX editor, Web Worker compiler, PDF.js canvas + KaTeX preview,
 * clickable Error Panel jumping to line, and Raw Log tab.
 */
export function CompilerPage({
  isActive = true,
  onProgressChanged,
  onStatusChange,
}: {
  isActive?: boolean;
  onProgressChanged?: () => void;
  onStatusChange?: (status: {
    compiling: boolean;
    finishedInBackground: boolean;
    hasErrors: boolean;
  }) => void;
}) {
  const [templateId, setTemplateId] = useState<string>(COMPILER_TEMPLATES[0].id);
  const [files, setFiles] = useState<VirtualProjectFile[]>(
    () => COMPILER_TEMPLATES[0].files,
  );
  const [activeFileName, setActiveFileName] = useState<string>('main.tex');
  const [engine, setEngine] = useState<LatexEngineKind>(
    COMPILER_TEMPLATES[0].engine,
  );
  const [adapterId, setAdapterId] = useState<CompilerBackendId>('busytex-wasm');

  const [compiling, setCompiling] = useState(false);
  const [phase, setPhase] = useState<CompilerProgressPhase>('done');
  const [result, setResult] = useState<CompileResult | null>(null);

  const [previewMode, setPreviewMode] = useState<'katex' | 'pdf'>('katex');
  const [bottomTab, setBottomTab] = useState<'errors' | 'rawlog'>('errors');
  const [newFileName, setNewFileName] = useState('');
  const [showAddFile, setShowAddFile] = useState(false);

  const editorRef = useRef<CodeMirrorEditorHandle | null>(null);
  const compilerRef = useRef<WorkerLatexCompiler | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const activeFile = useMemo(
    () => files.find((f) => f.name === activeFileName) ?? files[0],
    [files, activeFileName],
  );

  useEffect(() => {
    return () => {
      compilerRef.current?.dispose();
      compilerRef.current = null;
    };
  }, []);

  const runCompile = useCallback(
    async (
      sourceFiles: VirtualProjectFile[] = files,
      selectedEngine: LatexEngineKind = engine,
      selectedAdapter: CompilerBackendId = adapterId,
      notifyBackgroundDone = true,
    ) => {
      if (!compilerRef.current) {
        compilerRef.current = new WorkerLatexCompiler();
      }
      setCompiling(true);
      setPhase('loading-engine');
      onStatusChange?.({
        compiling: true,
        finishedInBackground: false,
        hasErrors: false,
      });

      const fileMap: CompilerFiles = {};
      for (const f of sourceFiles) {
        fileMap[f.name] = f.content;
      }

      let hasErrors = false;
      try {
        const res = await compilerRef.current.compile(
          fileMap,
          {
            mainFile: 'main.tex',
            engine: selectedEngine,
            adapterId: selectedAdapter,
            autoMultiPass: true,
          },
          (nextPhase) => setPhase(nextPhase),
        );
        setResult(res);
        hasErrors = res.diagnostics.some((d) => d.severity === 'error');

        recordActivityResult(progressStore, {
          type: 'compiler',
          itemId: `compile:${templateId}`,
          score: res.success ? 100 : 50,
          durationMs: res.durationMs,
          timestamp: Date.now(),
        });
        onProgressChanged?.();
      } finally {
        setCompiling(false);
        setPhase('done');
        onStatusChange?.({
          compiling: false,
          finishedInBackground: notifyBackgroundDone && !isActiveRef.current,
          hasErrors,
        });
      }
    },
    [files, engine, adapterId, templateId, onProgressChanged, onStatusChange],
  );

  useEffect(() => {
    void runCompile(
      COMPILER_TEMPLATES[0].files,
      COMPILER_TEMPLATES[0].engine,
      'busytex-wasm',
      false,
    );
    // Initial auto-compile on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTemplateSwitch = (nextTemplateId: string) => {
    const tpl = COMPILER_TEMPLATES.find((t) => t.id === nextTemplateId);
    if (!tpl) return;
    setTemplateId(tpl.id);
    setFiles(tpl.files.map((f) => ({ ...f })));
    setActiveFileName('main.tex');
    setEngine(tpl.engine);
    void runCompile(tpl.files, tpl.engine, adapterId);
  };

  const handleFileContentChange = (nextContent: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.name === activeFile.name ? { ...f, content: nextContent } : f,
      ),
    );
  };

  const handleAddTextFile = () => {
    const cleaned = newFileName.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleaned) return;
    const finalName =
      cleaned.endsWith('.tex') || cleaned.endsWith('.bib')
        ? cleaned
        : `${cleaned}.tex`;
    if (files.some((f) => f.name === finalName)) {
      setActiveFileName(finalName);
      setShowAddFile(false);
      setNewFileName('');
      return;
    }
    const kind = finalName.endsWith('.bib') ? 'bib' : 'tex';
    const created: VirtualProjectFile = {
      name: finalName,
      kind,
      content:
        kind === 'bib'
          ? '@article{key2026,\n  author = {Tác giả},\n  title = {Tiêu đề},\n  year = {2026}\n}\n'
          : `% Tệp phụ ${finalName}\n`,
    };
    setFiles((prev) => [...prev, created]);
    setActiveFileName(finalName);
    setShowAddFile(false);
    setNewFileName('');
  };

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const safeName = file.name.replace(/\s+/g, '_');
      setFiles((prev) => [
        ...prev.filter((f) => f.name !== safeName),
        { name: safeName, kind: 'image', content: dataUrl },
      ]);
      setActiveFileName(safeName);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleExportPdf = () => {
    if (!result?.pdfBytes) return;
    const bytes = new Uint8Array(result.pdfBytes);
    downloadBlob(
      new Blob([bytes], { type: 'application/pdf' }),
      'vanphong-document.pdf',
    );
  };

  const handleExportTex = () => {
    const main = files.find((f) => f.name === 'main.tex') ?? files[0];
    if (!main) return;
    downloadBlob(
      new Blob([main.content], { type: 'text/plain;charset=utf-8' }),
      main.name,
    );
  };

  const handleJumpToDiagnostic = (file: string, line: number | null) => {
    if (files.some((f) => f.name === file)) {
      setActiveFileName(file);
    }
    if (line !== null) {
      window.setTimeout(() => editorRef.current?.jumpToLine(line), 20);
    }
  };

  const errorCount =
    result?.diagnostics.filter((d) => d.severity === 'error').length ?? 0;
  const warningCount =
    result?.diagnostics.filter((d) => d.severity === 'warning').length ?? 0;

  return (
    <div className="space-y-4">
      {/* Top IDE Control Bar */}
      <div className="border-2 border-[#000181] bg-[#FAF8F5] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 font-pixel text-sm font-bold text-[#000181]">
              <span>Mẫu:</span>
              <select
                value={templateId}
                onChange={(e) => handleTemplateSwitch(e.target.value)}
                aria-label="Chọn mẫu tài liệu LaTeX"
                className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1 font-sans text-sm font-medium text-[#000181]"
              >
                {COMPILER_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 font-pixel text-sm font-bold text-[#000181]">
              <span>Engine:</span>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as LatexEngineKind)}
                aria-label="Chọn engine LaTeX"
                className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1 font-mono text-sm text-[#000181]"
              >
                <option value="xelatex">XeLaTeX</option>
                <option value="pdflatex">pdfLaTeX</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 font-pixel text-sm font-bold text-[#000181]">
              <span>Adapter:</span>
              <select
                value={adapterId}
                onChange={(e) =>
                  setAdapterId(e.target.value as CompilerBackendId)
                }
                aria-label="Chọn WASM adapter"
                className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1 font-mono text-sm text-[#000181]"
              >
                <option value="busytex-wasm">BusyTeX WASM</option>
                <option value="swiftlatex-wasm">SwiftLaTeX WASM</option>
                <option value="local-fallback">Fallback cục bộ</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PixelButton variant="secondary" size="sm" onClick={handleExportTex}>
              Xuất .tex
            </PixelButton>
            <PixelButton
              variant="secondary"
              size="sm"
              disabled={!result?.pdfBytes}
              onClick={handleExportPdf}
            >
              Xuất .pdf
            </PixelButton>
            <PixelButton
              variant="primary"
              size="sm"
              disabled={compiling}
              onClick={() => void runCompile()}
            >
              <PixelIcon name="play" size={16} />
              <span>
                {compiling ? PHASE_LABEL_VI[phase] : 'Biên dịch (Ctrl+Enter)'}
              </span>
            </PixelButton>
          </div>
        </div>

        {/* Status & Fallback Notice */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#000181] pt-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {compiling ? (
              <PixelBadge tone="sunny">{PHASE_LABEL_VI[phase]}</PixelBadge>
            ) : result ? (
              <>
                <PixelBadge tone={errorCount > 0 ? 'error' : 'lime'}>
                  {errorCount > 0 ? `${errorCount} lỗi` : 'Biên dịch thành công'}
                </PixelBadge>
                {warningCount > 0 && (
                  <PixelBadge tone="violet">{warningCount} cảnh báo</PixelBadge>
                )}
                <span className="font-mono text-xs font-semibold text-[#000181]">
                  {result.passesRun} lượt · {result.durationMs}ms
                </span>
              </>
            ) : null}
          </div>

          {result?.fallbackReason && (
            <p className="text-xs font-medium text-[#000181]">
              Lưu ý: {result.fallbackReason}
            </p>
          )}
        </div>
      </div>

      {/* Main Split IDE: Left Multi-file + CodeMirror | Right Preview */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* LEFT: Project Files + CodeMirror 6 */}
        <div className="border-2 border-[#000181] bg-[#FAF8F5]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] bg-[#83E7FF] px-2.5 py-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {files.map((file) => {
                const isActive = file.name === activeFile.name;
                return (
                  <button
                    key={file.name}
                    type="button"
                    onClick={() => setActiveFileName(file.name)}
                    className={`inline-flex items-center gap-1.5 border-2 border-[#000181] px-2.5 py-1 font-mono text-xs font-bold cursor-pointer ${
                      isActive
                        ? 'bg-[#006EE9] text-[#FAF8F5]'
                        : 'bg-[#FAF8F5] text-[#000181] hover:bg-[#D0FFA4]'
                    }`}
                  >
                    <PixelIcon name="file" size={16} />
                    <span>{file.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddFile((v) => !v)}
                className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1 font-pixel text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
              >
                + Tệp
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="border-2 border-[#000181] bg-[#FAF8F5] px-2 py-1 font-pixel text-xs font-bold text-[#000181] hover:bg-[#D0FFA4] cursor-pointer"
              >
                + Ảnh
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </div>
          </div>

          {showAddFile && (
            <div className="flex items-center gap-2 border-b-2 border-[#000181] bg-[#FAF8F5] px-3 py-2">
              <input
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddTextFile();
                }}
                placeholder="section2.tex hoặc extra.bib"
                className="flex-1 border-2 border-[#000181] bg-[#FAF8F5] px-2.5 py-1 font-mono text-sm text-[#000181] focus:outline-none"
              />
              <PixelButton variant="primary" size="sm" onClick={handleAddTextFile}>
                Tạo tệp
              </PixelButton>
            </div>
          )}

          {activeFile.kind === 'image' ? (
            <div className="readable-surface flex h-[500px] flex-col items-center justify-center gap-3 p-6">
              <img
                src={activeFile.content}
                alt={activeFile.name}
                className="max-h-72 border-2 border-[#000181] object-contain"
              />
              <p className="font-mono text-sm text-[#000181]">
                Chèn ảnh:{' '}
                <code>{`\\includegraphics[width=0.75\\linewidth]{${activeFile.name}}`}</code>
              </p>
            </div>
          ) : (
            <CodeMirrorEditor
              ref={editorRef}
              value={activeFile.content}
              onChange={handleFileContentChange}
              onCompileShortcut={() => void runCompile()}
            />
          )}
        </div>

        {/* RIGHT: PDF.js Canvas / KaTeX Preview */}
        <div className="border-2 border-[#000181] bg-[#FAF8F5]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] bg-[#83E7FF] px-2.5 py-1.5">
            <span className="font-pixel text-sm font-bold text-[#000181]">
              Bản xem trước tài liệu
            </span>
            <PixelTabs<'katex' | 'pdf'>
              activeId={previewMode}
              onSelect={setPreviewMode}
              ariaLabel="Chuyển kiểu xem bản biên dịch"
              tabs={[
                { id: 'katex', label: 'Bản đọc KaTeX' },
                { id: 'pdf', label: 'PDF.js Canvas' },
              ]}
            />
          </div>

          <PdfCanvasViewer
            pdfBytes={result?.pdfBytes ?? null}
            previewBlocks={result?.previewBlocks ?? []}
            viewMode={previewMode}
          />
        </div>
      </div>

      {/* Bottom Diagnostics + Raw Log Panel */}
      <div className="border-2 border-[#000181] bg-[#FAF8F5] p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <PixelTabs<'errors' | 'rawlog'>
            activeId={bottomTab}
            onSelect={setBottomTab}
            ariaLabel="Bảng lỗi và Raw Log"
            tabs={[
              {
                id: 'errors',
                label: `Lỗi & Cảnh báo (${result?.diagnostics.length ?? 0})`,
              },
              { id: 'rawlog', label: 'Raw Log' },
            ]}
          />
          <span className="text-xs font-medium text-[#000181]">
            Bấm vào mục lỗi để nhảy trực tiếp tới dòng tương ứng trong trình soạn thảo.
          </span>
        </div>

        {bottomTab === 'errors' ? (
          result && result.diagnostics.length > 0 ? (
            <ul className="space-y-2">
              {result.diagnostics.map((diag) => (
                <li key={diag.id}>
                  <button
                    type="button"
                    onClick={() => handleJumpToDiagnostic(diag.file, diag.line)}
                    className="flex w-full items-start justify-between gap-3 border-2 border-[#000181] bg-[#FAF8F5] px-3 py-2 text-left hover:bg-[#D0FFA4] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <PixelBadge
                          tone={diag.severity === 'error' ? 'error' : 'violet'}
                        >
                          {diag.severity === 'error' ? 'Lỗi' : 'Cảnh báo'}
                        </PixelBadge>
                        <span className="font-mono text-xs font-bold text-[#006EE9]">
                          {diag.file}
                          {diag.line !== null ? `:${diag.line}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#000181]">
                        {diag.message}
                      </p>
                    </div>
                    <span className="font-pixel text-xs font-bold text-[#006EE9] shrink-0">
                      Tới dòng →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="border-2 border-[#000181] bg-[#D0FFA4] px-3.5 py-2.5 font-pixel text-sm font-bold text-[#000181]">
              Không có lỗi hoặc cảnh báo nào trong lần biên dịch gần nhất.
            </div>
          )
        ) : (
          <pre className="max-h-56 overflow-auto border-2 border-[#000181] bg-[#000181] p-3.5 font-mono text-xs leading-relaxed text-[#FAF8F5]">
            {result?.rawLog ?? 'Chưa có nhật ký biên dịch.'}
          </pre>
        )}
      </div>
    </div>
  );
}
