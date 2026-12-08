import { createCompilerAdapter } from './adapters';
import type { WorkerOutboundMessage } from './compiler.worker';
import type {
  CompileOptions,
  CompileResult,
  CompilerFiles,
  CompilerProgressPhase,
  LatexCompiler,
} from './types';

/**
 * Main-thread LatexCompiler client that lazily boots a dedicated Web Worker
 * on first compile so the compiler engine never blocks initial page load or UI thread.
 */
export class WorkerLatexCompiler implements LatexCompiler {
  readonly id = 'busytex-wasm' as const;
  readonly label = 'Web Worker LaTeX Compiler';

  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    {
      resolve: (res: CompileResult) => void;
      reject: (err: Error) => void;
      onPhase?: (phase: CompilerProgressPhase) => void;
    }
  >();

  private ensureWorker(): Worker | null {
    if (this.worker) {
      return this.worker;
    }
    if (typeof Worker === 'undefined') {
      return null;
    }
    try {
      const worker = new Worker(
        new URL('./compiler.worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
        const msg = event.data;
        const entry = this.pending.get(msg.requestId);
        if (!entry) return;

        if (msg.type === 'phase') {
          entry.onPhase?.(msg.phase);
        } else if (msg.type === 'result') {
          this.pending.delete(msg.requestId);
          entry.resolve(msg.result);
        } else if (msg.type === 'error') {
          this.pending.delete(msg.requestId);
          entry.reject(new Error(msg.error));
        }
      };
      worker.onerror = (err) => {
        for (const [, entry] of this.pending) {
          entry.reject(new Error(err.message || 'Lỗi Web Worker biên dịch LaTeX.'));
        }
        this.pending.clear();
        this.worker = null;
      };
      this.worker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  async compile(
    files: CompilerFiles,
    opts: CompileOptions,
    onPhase?: (phase: CompilerProgressPhase) => void,
  ): Promise<CompileResult> {
    const worker = this.ensureWorker();
    if (!worker) {
      const adapter = createCompilerAdapter(opts.adapterId);
      return adapter.compile(files, opts, onPhase);
    }

    const requestId = this.nextId++;
    return new Promise<CompileResult>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, onPhase });
      worker.postMessage({
        type: 'compile',
        requestId,
        files,
        opts,
      });
    });
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
