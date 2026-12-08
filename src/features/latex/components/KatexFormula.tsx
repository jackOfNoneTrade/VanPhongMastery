import 'katex/dist/katex.min.css';
import { renderKatexSafe } from '../../../core/latex/normalizeMathAST';

interface KatexFormulaProps {
  latex: string;
  display?: boolean;
  className?: string;
}

/**
 * Renders a LaTeX math expression with KaTeX and reports syntax errors gracefully.
 */
export function KatexFormula({
  latex,
  display = false,
  className = '',
}: KatexFormulaProps) {
  const { html, error } = renderKatexSafe(latex, display);

  if (error) {
    return (
      <span
        role="alert"
        className={`text-xs font-mono text-red-700 ${className}`.trim()}
      >
        Lỗi cú pháp: {error}
      </span>
    );
  }

  if (!html) {
    return null;
  }

  if (display) {
    return (
      <div
        className={`overflow-x-auto py-1 text-slate-900 ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`inline-block align-baseline text-slate-900 ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
