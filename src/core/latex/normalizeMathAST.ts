import katex from 'katex';

interface KaTeXParseNode {
  type?: string;
  mode?: string;
  loc?: unknown;
  semisimple?: unknown;
  implicit?: unknown;
  text?: string;
  name?: string;
  body?: unknown;
  [key: string]: unknown;
}

interface KaTeXWithInternalParse {
  __parse?: (expression: string, settings?: Record<string, unknown>) => KaTeXParseNode[];
}

const COMMAND_ALIASES: Record<string, string> = {
  '\\le': '\\leq',
  '\\ge': '\\geq',
  '\\ne': '\\neq',
  '\\to': '\\rightarrow',
  '\\gets': '\\leftarrow',
  '\\land': '\\wedge',
  '\\lor': '\\vee',
  '\\lnot': '\\neg',
  '\\emptyset': '\\varnothing',
};

const IGNORED_NODE_TYPES = new Set(['spacing', 'kern']);

const IGNORED_KEYS = new Set(['loc', 'semisimple', 'implicit', 'noSuccessor']);

function stripLineComments(latex: string): string {
  // Remove unescaped LaTeX comments (% to end of line) while preserving \%.
  return latex
    .split('\n')
    .map((line) => line.replace(/(^|[^\\])%.*$/, '$1'))
    .join('\n');
}

function normalizeTextValue(value: string): string {
  return COMMAND_ALIASES[value] ?? value;
}

function normalizeNode(node: unknown): unknown {
  if (node === null || node === undefined) {
    return null;
  }

  if (typeof node === 'string') {
    return normalizeTextValue(node);
  }

  if (typeof node !== 'object') {
    return node;
  }

  if (Array.isArray(node)) {
    const cleaned: unknown[] = [];
    for (const item of node) {
      const normalized = normalizeNode(item);
      if (normalized === null) {
        continue;
      }
      // Flatten ordgroup directly inside a sibling list.
      if (
        typeof normalized === 'object' &&
        !Array.isArray(normalized) &&
        (normalized as KaTeXParseNode).type === 'ordgroup' &&
        Array.isArray((normalized as KaTeXParseNode).body)
      ) {
        cleaned.push(...((normalized as KaTeXParseNode).body as unknown[]));
      } else {
        cleaned.push(normalized);
      }
    }
    return cleaned;
  }

  const record = node as KaTeXParseNode;

  if (record.type && IGNORED_NODE_TYPES.has(record.type)) {
    return null;
  }

  // Collapse single-child ordgroup so {x} and x share the exact same AST.
  if (record.type === 'ordgroup' && Array.isArray(record.body)) {
    const normalizedBody = normalizeNode(record.body) as unknown[];
    if (normalizedBody.length === 0) {
      return null;
    }
    if (normalizedBody.length === 1) {
      return normalizedBody[0];
    }
    return { type: 'ordgroup', body: normalizedBody };
  }

  // Collapse whitespace inside textord/text groups in math mode.
  if (record.type === 'textord' && typeof record.text === 'string' && record.text.trim() === '') {
    return null;
  }

  const result: Record<string, unknown> = {};
  const sortedKeys = Object.keys(record).sort();

  for (const key of sortedKeys) {
    if (IGNORED_KEYS.has(key)) {
      continue;
    }
    const rawValue = record[key];
    if (rawValue === undefined) {
      continue;
    }
    if (key === 'text' && typeof rawValue === 'string') {
      result[key] = normalizeTextValue(rawValue);
      continue;
    }
    if (key === 'name' && typeof rawValue === 'string') {
      result[key] = normalizeTextValue(rawValue);
      continue;
    }
    const normalizedValue = normalizeNode(rawValue);
    if (normalizedValue !== null) {
      result[key] = normalizedValue;
    }
  }

  return result;
}

function normalizeViaMathML(latex: string): string {
  const rendered = katex.renderToString(latex, {
    output: 'mathml',
    throwOnError: true,
    strict: false,
  });

  return rendered
    .replace(/<annotation\b[^>]*>[\s\S]*?<\/annotation>/gi, '')
    .replace(/<mspace\b[^>]*\/>/gi, '')
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a LaTeX math expression into a canonical serialized AST string.
 * Uses KaTeX's internal parse tree (`katex.__parse`) as primary engine and
 * falls back to normalized MathML if `__parse` is unavailable.
 * Returns `null` when the expression is empty or fails to parse.
 */
export function normalizeMathAST(latex: string): string | null {
  const cleaned = stripLineComments(latex).trim();
  if (!cleaned) {
    return null;
  }

  const katexInternal = katex as unknown as KaTeXWithInternalParse;

  if (typeof katexInternal.__parse === 'function') {
    try {
      // Validate full rendering semantics first so unsupported commands throw consistently.
      katex.renderToString(cleaned, {
        output: 'mathml',
        throwOnError: true,
        strict: false,
      });

      const tree = katexInternal.__parse(cleaned, {
        strict: false,
        throwOnError: true,
      });
      const normalized = normalizeNode(tree);
      return JSON.stringify(normalized);
    } catch {
      return null;
    }
  }

  try {
    return normalizeViaMathML(cleaned);
  } catch {
    return null;
  }
}

/**
 * Compares two LaTeX math expressions by their normalized AST representations.
 */
export function areMathExpressionsEqual(inputLatex: string, goalLatex: string): boolean {
  const a = normalizeMathAST(inputLatex);
  const b = normalizeMathAST(goalLatex);
  return a !== null && b !== null && a === b;
}

export interface KatexRenderResult {
  html: string;
  error: string | null;
}

/**
 * Safely renders a LaTeX expression to KaTeX HTML for UI previews.
 */
export function renderKatexSafe(latex: string, displayMode = false): KatexRenderResult {
  const cleaned = stripLineComments(latex).trim();
  if (!cleaned) {
    return { html: '', error: null };
  }

  try {
    const html = katex.renderToString(cleaned, {
      displayMode,
      throwOnError: true,
      strict: false,
    });
    return { html, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cú pháp LaTeX không hợp lệ.';
    return { html: '', error: message };
  }
}
