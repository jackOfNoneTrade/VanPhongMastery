import { describe, expect, it } from 'vitest';
import {
  areMathExpressionsEqual,
  normalizeMathAST,
  renderKatexSafe,
} from './normalizeMathAST';

describe('normalizeMathAST', () => {
  it('treats whitespace differences as equivalent (required core cases)', () => {
    expect(areMathExpressionsEqual('\\frac{a}{b}', '\\frac {a} {b}')).toBe(true);
    expect(areMathExpressionsEqual('a+b', 'a + b')).toBe(true);
    expect(normalizeMathAST('\\frac{a}{b}')).toBe(normalizeMathAST('\\frac {a} {b}'));
    expect(normalizeMathAST('a+b')).toBe(normalizeMathAST('a + b'));
  });

  it('distinguishes superscript from subscript (a^2 !== a_2)', () => {
    expect(areMathExpressionsEqual('a^2', 'a_2')).toBe(false);
    expect(normalizeMathAST('a^2')).not.toBe(normalizeMathAST('a_2'));
  });

  it('normalizes brace grouping, command aliases, spacing commands, and line comments', () => {
    expect(areMathExpressionsEqual('x^{2}', 'x^2')).toBe(true);
    expect(areMathExpressionsEqual('\\frac12', '\\frac{1}{2}')).toBe(true);
    expect(areMathExpressionsEqual('a \\le b', 'a \\leq b')).toBe(true);
    expect(areMathExpressionsEqual('a \\ne b', 'a \\neq b')).toBe(true);
    expect(areMathExpressionsEqual('x \\to 0', 'x \\rightarrow 0')).toBe(true);
    expect(areMathExpressionsEqual('P \\land Q', 'P \\wedge Q')).toBe(true);
    expect(areMathExpressionsEqual('a \\, + \\; b', 'a + b')).toBe(true);
    expect(areMathExpressionsEqual('S = a + b + c % tong', 'S = a + b + c')).toBe(true);
  });

  it('returns null and false for empty or invalid LaTeX', () => {
    expect(normalizeMathAST('')).toBeNull();
    expect(normalizeMathAST('   ')).toBeNull();
    expect(normalizeMathAST('\\frac{a}{')).toBeNull();
    expect(normalizeMathAST('\\unknowncmdxyz')).toBeNull();
    expect(areMathExpressionsEqual('\\frac{a}{', '\\frac{a}{b}')).toBe(false);
  });

  it('renders valid LaTeX safely and reports errors on invalid input', () => {
    const ok = renderKatexSafe('E = mc^2', true);
    expect(ok.error).toBeNull();
    expect(ok.html).toContain('katex');

    const bad = renderKatexSafe('\\frac{1}{', true);
    expect(bad.error).not.toBeNull();
    expect(bad.html).toBe('');
  });
});
