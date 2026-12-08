/// <reference lib="webworker" />

import { createCompilerAdapter } from './adapters';
import type {
  CompileOptions,
  CompileResult,
  CompilerBackendId,
  CompilerFiles,
  CompilerProgressPhase,
  LatexCompiler,
} from './types';

interface CompileRequestMessage {
  type: 'compile';
  requestId: number;
  files: CompilerFiles;
  opts: CompileOptions;
}

export type WorkerOutboundMessage =
  | { type: 'phase'; requestId: number; phase: CompilerProgressPhase }
  | { type: 'result'; requestId: number; result: CompileResult }
  | { type: 'error'; requestId: number; error: string };

// Cache compiler adapter instances inside the worker to retain loaded WASM/packages
const adapterCache = new Map<CompilerBackendId, LatexCompiler>();

function getAdapter(id: CompilerBackendId): LatexCompiler {
  const existing = adapterCache.get(id);
  if (existing) {
    return existing;
  }
  const created = createCompilerAdapter(id);
  adapterCache.set(id, created);
  return created;
}

self.onmessage = async (event: MessageEvent<CompileRequestMessage>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'compile') {
    return;
  }

  try {
    const adapterId = msg.opts.adapterId ?? 'busytex-wasm';
    const adapter = getAdapter(adapterId);

    const result = await adapter.compile(msg.files, msg.opts, (phase) => {
      const phaseMsg: WorkerOutboundMessage = {
        type: 'phase',
        requestId: msg.requestId,
        phase,
      };
      self.postMessage(phaseMsg);
    });

    const response: WorkerOutboundMessage = {
      type: 'result',
      requestId: msg.requestId,
      result,
    };

    if (result.pdfBytes) {
      // Transfer buffer copy so worker keeps zero detached state
      const copy = new Uint8Array(result.pdfBytes);
      response.result = { ...result, pdfBytes: copy };
      self.postMessage(response, [copy.buffer]);
    } else {
      self.postMessage(response);
    }
  } catch (err) {
    const errorMsg: WorkerOutboundMessage = {
      type: 'error',
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(errorMsg);
  }
};
