/**
 * Core interfaces for the browser-side Web Worker LaTeX compiler and swappable WASM adapters.
 */

export type LatexEngineKind = 'pdflatex' | 'xelatex';

export type CompilerBackendId =
  | 'busytex-wasm'
  | 'swiftlatex-wasm'
  | 'local-fallback';

export interface VirtualProjectFile {
  name: string;
  /** UTF-8 text for .tex/.bib or base64 data URL for uploaded images. */
  content: string;
  kind: 'tex' | 'bib' | 'image';
}

export type CompilerFiles = Record<string, string>;

export interface CompileOptions {
  mainFile: string;
  engine: LatexEngineKind;
  /** Preferred adapter id; automatically falls back to local-fallback if WASM unavailable. */
  adapterId?: CompilerBackendId;
  /** Enable automatic multi-pass for \\label/\\ref and BibTeX \\cite. */
  autoMultiPass?: boolean;
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface CompilerDiagnostic {
  id: string;
  severity: DiagnosticSeverity;
  code:
    | 'missing-brace'
    | 'undefined-control-sequence'
    | 'overfull-hbox'
    | 'missing-package'
    | 'undefined-reference'
    | 'undefined-citation'
    | 'general-error';
  file: string;
  line: number | null;
  message: string;
  raw: string;
}

export interface ParsedPreviewBlock {
  type:
    | 'title'
    | 'meta'
    | 'abstract'
    | 'section'
    | 'subsection'
    | 'paragraph'
    | 'math'
    | 'theorem'
    | 'list'
    | 'table'
    | 'figure'
    | 'bibliography';
  text?: string;
  label?: string;
  items?: string[];
  rows?: string[][];
  caption?: string;
  imageDataUrl?: string;
}

export interface CompileResult {
  success: boolean;
  backendUsed: CompilerBackendId;
  fallbackReason?: string;
  passesRun: number;
  durationMs: number;
  pdfBytes: Uint8Array | null;
  previewBlocks: ParsedPreviewBlock[];
  diagnostics: CompilerDiagnostic[];
  rawLog: string;
}

export type CompilerProgressPhase =
  | 'loading-engine'
  | 'compiling-pass-1'
  | 'running-bibtex'
  | 'compiling-pass-2'
  | 'rendering-pdf'
  | 'done';

export interface LatexCompiler {
  readonly id: CompilerBackendId;
  readonly label: string;
  compile(
    files: CompilerFiles,
    opts: CompileOptions,
    onPhase?: (phase: CompilerProgressPhase) => void,
  ): Promise<CompileResult>;
}
