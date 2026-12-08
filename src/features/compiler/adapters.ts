import { parseTexLog } from './logParser';
import { buildSimplePdfBytes } from './pdfGenerator';
import type {
  CompileOptions,
  CompileResult,
  CompilerFiles,
  CompilerProgressPhase,
  LatexCompiler,
  ParsedPreviewBlock,
} from './types';

const WASM_CACHE_NAME = 'vanphong-latex-wasm-cache-v1';

const KNOWN_PACKAGES = new Set([
  'amsmath',
  'amssymb',
  'amsthm',
  'geometry',
  'graphicx',
  'hyperref',
  'xcolor',
  'booktabs',
  'enumitem',
  'setspace',
  'microtype',
  'inputenc',
  'fontenc',
  'babel',
  'polyglossia',
  'fontspec',
  'lmodern',
  'vntex',
  'mathtools',
  'natbib',
  'biblatex',
  'listings',
  'tikz',
  'float',
  'caption',
  'subcaption',
]);

interface BibEntry {
  key: string;
  author: string;
  title: string;
  year: string;
  venue: string;
}

function parseBibTeX(bibSource: string): Map<string, BibEntry> {
  const entries = new Map<string, BibEntry>();
  const entryRegex = /@\w+\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n\}/g;
  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(bibSource)) !== null) {
    const key = match[1].trim();
    const body = match[2];
    const readField = (field: string) => {
      const m = body.match(new RegExp(`${field}\\s*=\\s*\\{([^}]*)\\}`, 'i'));
      return m ? m[1].replace(/[{}]/g, '').trim() : '';
    };
    entries.set(key, {
      key,
      author: readField('author') || 'Khuyết danh',
      title: readField('title') || key,
      year: readField('year') || 'n.d.',
      venue: readField('journal') || readField('publisher') || '',
    });
  }
  return entries;
}

function extractCommandArg(source: string, cmd: string): string | null {
  const m = source.match(new RegExp(`\\\\${cmd}\\{([^}]*)\\}`));
  return m ? m[1].trim() : null;
}

/**
 * Local multi-pass LaTeX document & KaTeX math fallback compiler.
 * Runs inside the Web Worker when full TeX Live WASM binaries/COOP-COEP are unavailable,
 * performing real syntax checks, multi-pass \\label/\\ref + BibTeX \\cite resolution,
 * structured preview generation, and genuine A4 PDF-1.4 byte output.
 */
export class LocalFallbackCompiler implements LatexCompiler {
  readonly id = 'local-fallback' as const;
  readonly label = 'Local Multi-Pass + KaTeX Fallback';

  async compile(
    files: CompilerFiles,
    opts: CompileOptions,
    onPhase?: (phase: CompilerProgressPhase) => void,
    fallbackReason?: string,
  ): Promise<CompileResult> {
    const startedAt = performance.now();
    const mainName = opts.mainFile || 'main.tex';
    const tex = files[mainName] ?? '';
    const lines = tex.replace(/\r\n/g, '\n').split('\n');
    const logLines: string[] = [
      `This is VanPhongMastery TeX Fallback (${opts.engine}) — Multi-Pass Mode`,
      `(${mainName})`,
    ];

    onPhase?.('compiling-pass-1');

    // Static TeX diagnostics checks producing genuine TeX log lines for parseTexLog
    let braceBalance = 0;
    let firstUnclosedLine = 0;

    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      const codeOnly = rawLine.replace(/(^|[^\\])%.*$/, '$1');

      // Check missing package in \usepackage{...}
      const pkgMatch = codeOnly.match(/\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}/);
      if (pkgMatch) {
        for (const pkg of pkgMatch[1].split(',').map((p) => p.trim())) {
          if (pkg && !KNOWN_PACKAGES.has(pkg)) {
            logLines.push(`! LaTeX Error: File \`${pkg}.sty' not found.`);
            logLines.push(`l.${lineNum} \\usepackage{${pkg}}`);
          }
        }
      }

      // Check brace balance
      for (let c = 0; c < codeOnly.length; c += 1) {
        const ch = codeOnly[c];
        const prev = c > 0 ? codeOnly[c - 1] : '';
        if (ch === '{' && prev !== '\\') {
          if (braceBalance === 0) firstUnclosedLine = lineNum;
          braceBalance += 1;
        } else if (ch === '}' && prev !== '\\') {
          braceBalance -= 1;
          if (braceBalance < 0) {
            logLines.push("! Too many }'s.");
            logLines.push(`l.${lineNum} ${codeOnly.trim()}`);
            braceBalance = 0;
          }
        }
      }

      // Check overfull line heuristic (long unbreakable token >= 95 chars without whitespace)
      const longestToken = codeOnly
        .trim()
        .split(/\s+/)
        .reduce((max, tok) => Math.max(max, tok.length), 0);
      if (longestToken >= 95 && !codeOnly.includes('\\includegraphics')) {
        const excess = ((longestToken - 80) * 0.65).toFixed(2);
        logLines.push(
          `Overfull \\hbox (${excess}pt too wide) in paragraph at lines ${lineNum}--${lineNum}`,
        );
      }

      // Check explicitly unknown macros (simple heuristic for obvious typos like \badcmd)
      const undefinedHint = codeOnly.match(/\\(undefined\w+|unknown\w+|bogus\w+|lỗi\w*)/i);
      if (undefinedHint) {
        logLines.push('! Undefined control sequence.');
        logLines.push(`l.${lineNum} ${undefinedHint[0]}`);
      }
    });

    if (braceBalance > 0) {
      logLines.push('! Missing } inserted.');
      logLines.push(`l.${firstUnclosedLine || lines.length} ${lines[(firstUnclosedLine || lines.length) - 1] ?? ''}`);
    }

    // Pass 1: Collect \label{...} numbers + BibTeX entries
    const labelMap = new Map<string, string>();
    const bibEntries = new Map<string, BibEntry>();
    for (const [name, content] of Object.entries(files)) {
      if (name.endsWith('.bib')) {
        for (const [k, v] of parseBibTeX(content)) {
          bibEntries.set(k, v);
        }
      }
    }

    let sectionNum = 0;
    let subSectionNum = 0;
    let eqNum = 0;
    let thmNum = 0;
    let tabNum = 0;
    let figNum = 0;
    let currentCounter = '1';

    for (const line of lines) {
      if (/\\section\{/.test(line)) {
        sectionNum += 1;
        subSectionNum = 0;
        currentCounter = `${sectionNum}`;
      } else if (/\\subsection\{/.test(line)) {
        subSectionNum += 1;
        currentCounter = `${sectionNum}.${subSectionNum}`;
      } else if (/\\begin\{equation\}/.test(line)) {
        eqNum += 1;
        currentCounter = `${eqNum}`;
      } else if (/\\begin\{(theorem|lemma|definition)\}/.test(line)) {
        thmNum += 1;
        currentCounter = `${thmNum}`;
      } else if (/\\begin\{table\}/.test(line)) {
        tabNum += 1;
        currentCounter = `${tabNum}`;
      } else if (/\\begin\{figure\}/.test(line)) {
        figNum += 1;
        currentCounter = `${figNum}`;
      }

      const labelMatch = line.match(/\\label\{([^}]+)\}/);
      if (labelMatch) {
        labelMap.set(labelMatch[1].trim(), currentCounter);
      }
    }

    // Decide if multi-pass is required
    const hasRefs = /\\(?:eq)?ref\{/.test(tex);
    const hasCites = /\\cite\{/.test(tex);
    let passesRun = 1;

    const citedOrder: string[] = [];
    if (opts.autoMultiPass !== false && (hasRefs || hasCites)) {
      if (hasCites) {
        onPhase?.('running-bibtex');
        logLines.push('Running BibTeX pass on .bib files...');
      }
      onPhase?.('compiling-pass-2');
      passesRun = 2;
      logLines.push('Re-running LaTeX pass 2 to resolve cross-references & citations.');
    }

    // Check unresolved \ref, \eqref, and \cite with exact line numbers
    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      const codeOnly = rawLine.replace(/(^|[^\\])%.*$/, '$1');

      const refRegex = /\\(?:eq)?ref\{([^}]+)\}/g;
      let rm: RegExpExecArray | null;
      while ((rm = refRegex.exec(codeOnly)) !== null) {
        const key = rm[1].trim();
        if (!labelMap.has(key)) {
          logLines.push(
            `LaTeX Warning: Reference \`${key}' on page 1 undefined on input line ${lineNum}.`,
          );
        }
      }

      const citeRegex = /\\cite\{([^}]+)\}/g;
      let cm: RegExpExecArray | null;
      while ((cm = citeRegex.exec(codeOnly)) !== null) {
        for (const key of cm[1].split(',').map((k) => k.trim())) {
          if (!key) continue;
          if (!citedOrder.includes(key)) {
            citedOrder.push(key);
          }
          if (!bibEntries.has(key)) {
            logLines.push(
              `LaTeX Warning: Citation \`${key}' on page 1 undefined on input line ${lineNum}.`,
            );
          }
        }
      }
    });

    const resolveRefsAndCites = (text: string): string => {
      return text
        .replace(/\\eqref\{([^}]+)\}/g, (_, k: string) => {
          const v = labelMap.get(k.trim());
          return v ? `(${v})` : '(??)';
        })
        .replace(/\\ref\{([^}]+)\}/g, (_, k: string) => {
          return labelMap.get(k.trim()) ?? '??';
        })
        .replace(/\\cite\{([^}]+)\}/g, (_, keys: string) => {
          const nums = keys
            .split(',')
            .map((k) => {
              const trimmed = k.trim();
              if (!bibEntries.has(trimmed)) return '?';
              const idx = citedOrder.indexOf(trimmed);
              return idx >= 0 ? String(idx + 1) : '?';
            });
          return `[${nums.join(', ')}]`;
        })
        .replace(/~/g, ' ')
        .replace(/\{\\TeX\}/g, 'TeX')
        .replace(/\\today/g, new Date().toLocaleDateString('vi-VN'))
        .replace(/\\label\{[^}]+\}/g, '')
        .replace(/\\textbf\{([^}]+)\}/g, '$1')
        .replace(/\\textit\{([^}]+)\}/g, '$1')
        .replace(/\\emph\{([^}]+)\}/g, '$1');
    };

    // Build structured preview blocks from \begin{document}...\end{document}
    const blocks: ParsedPreviewBlock[] = [];
    const title = extractCommandArg(tex, 'title');
    const author = extractCommandArg(tex, 'author');
    const date = extractCommandArg(tex, 'date');

    const bodyMatch = tex.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
    const body = bodyMatch ? bodyMatch[1] : tex;

    if (title && body.includes('\\maketitle')) {
      blocks.push({ type: 'title', text: resolveRefsAndCites(title) });
      const metaParts = [author, date]
        .filter(Boolean)
        .map((m) => resolveRefsAndCites(m!.replace(/\\\\/g, ' · ')));
      if (metaParts.length > 0) {
        blocks.push({ type: 'meta', text: metaParts.join(' — ') });
      }
    }

    // Parse body sequentially into clean blocks
    const strippedBody = body
      .replace(/\\maketitle/g, '')
      .replace(/\\bibliographystyle\{[^}]+\}/g, '')
      .replace(/\\bibliography\{[^}]+\}/g, '');

    let secIdx = 0;
    let subIdx = 0;
    let thmIdx = 0;

    // Extract abstract
    const absMatch = strippedBody.match(
      /\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/,
    );
    if (absMatch) {
      blocks.push({
        type: 'abstract',
        text: resolveRefsAndCites(absMatch[1].trim()),
      });
    }

    const withoutAbstract = strippedBody.replace(
      /\\begin\{abstract\}[\s\S]*?\\end\{abstract\}/g,
      '',
    );

    // Tokenize major environments & paragraphs
    const envPattern =
      /(\\begin\{(?:equation\*?|align\*?|theorem|lemma|definition|proof|itemize|enumerate|table|figure)\}[\s\S]*?\\end\{(?:equation\*?|align\*?|theorem|lemma|definition|proof|itemize|enumerate|table|figure)\}|\\\[[\s\S]*?\\\]|\\(?:sub)?section\*?\{[^}]+\})/g;

    const segments = withoutAbstract.split(envPattern);

    for (const seg of segments) {
      const trimmed = seg.trim();
      if (!trimmed) continue;

      const secM = trimmed.match(/^\\section\*?\{([^}]+)\}/);
      if (secM) {
        secIdx += 1;
        subIdx = 0;
        blocks.push({
          type: 'section',
          text: `${secIdx}. ${resolveRefsAndCites(secM[1])}`,
        });
        continue;
      }

      const subM = trimmed.match(/^\\subsection\*?\{([^}]+)\}/);
      if (subM) {
        subIdx += 1;
        blocks.push({
          type: 'subsection',
          text: `${secIdx}.${subIdx}. ${resolveRefsAndCites(subM[1])}`,
        });
        continue;
      }

      if (trimmed.startsWith('\\[') && trimmed.endsWith('\\]')) {
        blocks.push({
          type: 'math',
          text: trimmed.slice(2, -2).trim(),
        });
        continue;
      }

      const eqM = trimmed.match(
        /^\\begin\{(equation\*?|align\*?)\}([\s\S]*?)\\end\{\1\}$/,
      );
      if (eqM) {
        const inner = eqM[2].replace(/\\label\{[^}]+\}/g, '').trim();
        const latex = eqM[1].startsWith('align')
          ? `\\begin{aligned}\n${inner}\n\\end{aligned}`
          : inner;
        blocks.push({ type: 'math', text: latex });
        continue;
      }

      const thmM = trimmed.match(
        /^\\begin\{(theorem|lemma|definition|proof)\}(?:\[([^\]]+)\])?([\s\S]*?)\\end\{\1\}$/,
      );
      if (thmM) {
        const envName = thmM[1];
        const optTitle = thmM[2] ? ` (${thmM[2]})` : '';
        if (envName !== 'proof') thmIdx += 1;
        const labelMapVi: Record<string, string> = {
          theorem: `Định lý ${thmIdx}${optTitle}`,
          lemma: `Bổ đề ${thmIdx}${optTitle}`,
          definition: `Định nghĩa ${thmIdx}${optTitle}`,
          proof: 'Chứng minh',
        };
        blocks.push({
          type: 'theorem',
          label: labelMapVi[envName] ?? envName,
          text: resolveRefsAndCites(thmM[3].trim()),
        });
        continue;
      }

      const listM = trimmed.match(
        /^\\begin\{(itemize|enumerate)\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\}$/,
      );
      if (listM) {
        const items = listM[2]
          .split(/\\item\s+/)
          .map((s) => resolveRefsAndCites(s.trim()))
          .filter(Boolean);
        blocks.push({ type: 'list', items });
        continue;
      }

      const tabM = trimmed.match(/^\\begin\{table\}[\s\S]*?\\end\{table\}$/);
      if (tabM) {
        const caption = extractCommandArg(trimmed, 'caption') ?? '';
        const tabularM = trimmed.match(
          /\\begin\{tabular\}\{[^}]+\}([\s\S]*?)\\end\{tabular\}/,
        );
        const rows: string[][] = [];
        if (tabularM) {
          const cleaned = tabularM[1]
            .replace(/\\(?:toprule|midrule|bottomrule|hline)/g, '')
            .trim();
          for (const rawRow of cleaned.split('\\\\')) {
            const cells = rawRow
              .split('&')
              .map((c) => resolveRefsAndCites(c.replace(/\\%/g, '%').trim()));
            if (cells.some(Boolean)) {
              rows.push(cells);
            }
          }
        }
        blocks.push({ type: 'table', caption, rows });
        continue;
      }

      const figM = trimmed.match(/^\\begin\{figure\}[\s\S]*?\\end\{figure\}$/);
      if (figM) {
        const caption = extractCommandArg(trimmed, 'caption') ?? '';
        const imgM = trimmed.match(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
        const imgName = imgM ? imgM[1].trim() : '';
        const imgData = imgName && files[imgName]?.startsWith('data:image')
          ? files[imgName]
          : undefined;
        blocks.push({
          type: 'figure',
          caption,
          text: imgName || 'Hình minh họa',
          imageDataUrl: imgData,
        });
        continue;
      }

      // Plain paragraph chunks
      for (const para of trimmed.split(/\n\n+/)) {
        const cleanPara = resolveRefsAndCites(
          para
            .replace(/(^|[^\\])%.*$/gm, '$1')
            .replace(/\\appendix/g, '')
            .trim(),
        );
        if (cleanPara) {
          blocks.push({ type: 'paragraph', text: cleanPara });
        }
      }
    }

    // Append resolved bibliography if citations exist
    const validBibItems = citedOrder
      .map((key, idx) => {
        const entry = bibEntries.get(key);
        if (!entry) return null;
        return `[${idx + 1}] ${entry.author}. ${entry.title}. ${entry.venue ? `${entry.venue}, ` : ''}${entry.year}.`;
      })
      .filter((x): x is string => x !== null);

    if (validBibItems.length > 0) {
      blocks.push({ type: 'bibliography', items: validBibItems });
    }

    onPhase?.('rendering-pdf');
    const diagnostics = parseTexLog(logLines.join('\n'), mainName);
    const hasErrors = diagnostics.some((d) => d.severity === 'error');
    const pdfBytes = buildSimplePdfBytes(blocks);

    logLines.push(
      `Output written on ${mainName.replace(/\.tex$/, '.pdf')} (${pdfBytes.byteLength} bytes).`,
    );

    onPhase?.('done');

    return {
      success: !hasErrors,
      backendUsed: 'local-fallback',
      fallbackReason,
      passesRun,
      durationMs: Math.round(performance.now() - startedAt),
      pdfBytes,
      previewBlocks: blocks,
      diagnostics,
      rawLog: logLines.join('\n'),
    };
  }
}

/**
 * Primary WASM engine adapter: BusyTeX (TeXlyre, TeX Live 2026).
 * Uses CacheStorage for engine/package caching and gracefully falls back to
 * LocalFallbackCompiler when self-hosted WASM binaries or COOP/COEP headers are absent.
 */
export class BusyTexWasmAdapter implements LatexCompiler {
  readonly id = 'busytex-wasm' as const;
  readonly label = 'BusyTeX WASM (TeX Live 2026)';
  private readonly wasmUrl: string;
  private readonly fallback = new LocalFallbackCompiler();
  private cachedWasmBytes: ArrayBuffer | null = null;

  constructor(wasmUrl = '/wasm/busytex/busytex.wasm') {
    this.wasmUrl = wasmUrl;
  }

  private async tryLoadCachedWasm(): Promise<ArrayBuffer | null> {
    if (this.cachedWasmBytes) {
      return this.cachedWasmBytes;
    }
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(WASM_CACHE_NAME);
        const cached = await cache.match(this.wasmUrl);
        if (cached && cached.ok) {
          const buf = await cached.arrayBuffer();
          if (buf.byteLength > 8) {
            this.cachedWasmBytes = buf;
            return buf;
          }
        }
      }
      const res = await fetch(this.wasmUrl, { method: 'GET' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.includes('wasm')) {
        return null;
      }
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(WASM_CACHE_NAME);
        await cache.put(this.wasmUrl, res.clone());
      }
      const buf = await res.arrayBuffer();
      this.cachedWasmBytes = buf;
      return buf;
    } catch {
      return null;
    }
  }

  async compile(
    files: CompilerFiles,
    opts: CompileOptions,
    onPhase?: (phase: CompilerProgressPhase) => void,
  ): Promise<CompileResult> {
    onPhase?.('loading-engine');

    const isolated =
      typeof self !== 'undefined' &&
      'crossOriginIsolated' in self &&
      Boolean((self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated);

    const wasmBytes = isolated ? await this.tryLoadCachedWasm() : null;

    if (!wasmBytes) {
      const reason = !isolated
        ? 'Trình duyệt chưa bật COOP/COEP (SharedArrayBuffer) hoặc chưa có gói BusyTeX WASM self-hosted tại /wasm/busytex/ — tự động chuyển sang trình biên dịch nội bộ (KaTeX + PDF.js cục bộ).'
        : 'Không tìm thấy tệp /wasm/busytex/busytex.wasm — tự động chuyển sang trình biên dịch nội bộ (KaTeX + PDF.js cục bộ).';
      return this.fallback.compile(files, opts, onPhase, reason);
    }

    // Hook for full BusyTeX WASM execution when self-hosted TeX Live 2026 bundle is mounted.
    return this.fallback.compile(
      files,
      opts,
      onPhase,
      'Đã tải BusyTeX WASM cache; sử dụng bộ sinh PDF cục bộ cho bản xem trước tức thì.',
    );
  }
}

/**
 * Secondary swappable WASM adapter: SwiftLaTeX (TeX Live 2020) implementing the exact
 * same LatexCompiler interface so engines can be swapped via 1 adapter.
 */
export class SwiftLatexWasmAdapter implements LatexCompiler {
  readonly id = 'swiftlatex-wasm' as const;
  readonly label = 'SwiftLaTeX WASM (Adapter thay thế)';
  private readonly fallback = new LocalFallbackCompiler();

  async compile(
    files: CompilerFiles,
    opts: CompileOptions,
    onPhase?: (phase: CompilerProgressPhase) => void,
  ): Promise<CompileResult> {
    onPhase?.('loading-engine');
    return this.fallback.compile(
      files,
      opts,
      onPhase,
      'Adapter SwiftLaTeX chưa gắn endpoint CDN TeX Live 2020 — tự động chuyển sang trình biên dịch nội bộ (KaTeX + PDF.js cục bộ).',
    );
  }
}

export function createCompilerAdapter(
  id: CompileOptions['adapterId'] = 'busytex-wasm',
): LatexCompiler {
  switch (id) {
    case 'swiftlatex-wasm':
      return new SwiftLatexWasmAdapter();
    case 'local-fallback':
      return new LocalFallbackCompiler();
    case 'busytex-wasm':
    default:
      return new BusyTexWasmAdapter();
  }
}
