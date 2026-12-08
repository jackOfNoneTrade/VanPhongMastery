import { describe, expect, it } from 'vitest';
import { parseTexLog } from './logParser';

describe('parseTexLog — TeX/LaTeX diagnostic extraction', () => {
  it('parses Missing } inserted errors with line number', () => {
    const log = [
      '! Missing } inserted.',
      '<inserted text> ',
      'l.18 \\frac{a}{b',
    ].join('\n');

    const diags = parseTexLog(log, 'main.tex');
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('error');
    expect(diags[0].code).toBe('missing-brace');
    expect(diags[0].line).toBe(18);
  });

  it('parses Undefined control sequence errors with snippet and line number', () => {
    const log = [
      '! Undefined control sequence.',
      'l.24 \\bogusmacro{x}',
    ].join('\n');

    const diags = parseTexLog(log);
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('error');
    expect(diags[0].code).toBe('undefined-control-sequence');
    expect(diags[0].line).toBe(24);
    expect(diags[0].message).toContain('\\bogusmacro{x}');
  });

  it('parses Overfull \\hbox warnings with width and line number', () => {
    const log =
      'Overfull \\hbox (14.23pt too wide) in paragraph at lines 41--44';
    const diags = parseTexLog(log);
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('warning');
    expect(diags[0].code).toBe('overfull-hbox');
    expect(diags[0].line).toBe(41);
    expect(diags[0].message).toContain('14.23pt too wide');
  });

  it('parses missing package File `foo.sty\' not found errors', () => {
    const log = [
      "! LaTeX Error: File `superfancy.sty' not found.",
      'Type X to quit or <RETURN> to proceed,',
      'l.5 \\usepackage{superfancy}',
    ].join('\n');

    const diags = parseTexLog(log);
    expect(diags).toHaveLength(1);
    expect(diags[0].severity).toBe('error');
    expect(diags[0].code).toBe('missing-package');
    expect(diags[0].line).toBe(5);
    expect(diags[0].message).toContain('superfancy.sty');
  });

  it('parses Undefined reference and citation warnings on input line', () => {
    const log = [
      "LaTeX Warning: Reference `eq:missing' on page 1 undefined on input line 32.",
      "LaTeX Warning: Citation `unknown2026' on page 1 undefined on input line 35.",
    ].join('\n');

    const diags = parseTexLog(log);
    expect(diags).toHaveLength(2);
    expect(diags[0].code).toBe('undefined-reference');
    expect(diags[0].line).toBe(32);
    expect(diags[1].code).toBe('undefined-citation');
    expect(diags[1].line).toBe(35);
  });
});
