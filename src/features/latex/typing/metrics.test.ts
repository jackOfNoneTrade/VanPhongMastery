import { describe, expect, it } from 'vitest';
import {
  computeTypingAccuracy,
  computeWpm,
  diffCharacters,
  evaluateTypingAttempt,
  matchesTypingGoal,
} from './metrics';

describe('computeWpm', () => {
  it('computes WPM = (correctChars / 5) / minutes accurately', () => {
    // 50 correct chars in 1 minute (60_000ms) -> 10 WPM
    expect(computeWpm(50, 60_000)).toBe(10);
    // 25 correct chars in 15 seconds (15_000ms = 0.25 min) -> 20 WPM
    expect(computeWpm(25, 15_000)).toBe(20);
    // 12 correct chars in 10 seconds -> (12/5) / (1/6) = 14.4 WPM
    expect(computeWpm(12, 10_000)).toBe(14.4);
  });

  it('guards against zero or negative values', () => {
    expect(computeWpm(0, 10_000)).toBe(0);
    expect(computeWpm(20, 0)).toBe(0);
    expect(computeWpm(-5, 10_000)).toBe(0);
    expect(computeWpm(20, -100)).toBe(0);
  });
});

describe('diffCharacters', () => {
  it('returns a single equal segment for identical strings', () => {
    expect(diffCharacters('\\frac{a}{b}', '\\frac{a}{b}')).toEqual([
      { kind: 'equal', text: '\\frac{a}{b}' },
    ]);
  });

  it('highlights missing braces when typing shorthand \\frac12 against \\frac{1}{2}', () => {
    const segments = diffCharacters('\\frac{1}{2}', '\\frac12');
    expect(segments).toEqual([
      { kind: 'equal', text: '\\frac' },
      { kind: 'missing', text: '{' },
      { kind: 'equal', text: '1' },
      { kind: 'missing', text: '}{' },
      { kind: 'equal', text: '2' },
      { kind: 'missing', text: '}' },
    ]);
  });

  it('highlights substitutions as missing + extra segments', () => {
    const segments = diffCharacters('a+b', 'a-b');
    expect(segments).toEqual([
      { kind: 'equal', text: 'a' },
      { kind: 'missing', text: '+' },
      { kind: 'extra', text: '-' },
      { kind: 'equal', text: 'b' },
    ]);
  });
});

describe('computeTypingAccuracy', () => {
  it('returns 100% for exact match with zero deletes', () => {
    const res = computeTypingAccuracy('x^{2}', 'x^{2}', 0);
    expect(res.accuracy).toBe(100);
    expect(res.correctChars).toBe(5);
    expect(res.missingChars).toBe(0);
    expect(res.extraChars).toBe(0);
  });

  it('reduces accuracy based on character diff and backspace/delete count', () => {
    // 3 chars matched out of 5 reference chars (x^2 vs x^{2}), 0 deletes -> 60%
    const missingBraces = computeTypingAccuracy('x^{2}', 'x^2', 0);
    expect(missingBraces.correctChars).toBe(3);
    expect(missingBraces.missingChars).toBe(2);
    expect(missingBraces.accuracy).toBe(60);

    // Exact final string (10 chars) with 2 backspaces -> 10 / 12 = 83.3%
    const withDeletes = computeTypingAccuracy('a + b = c1', 'a + b = c1', 2);
    expect(withDeletes.accuracy).toBe(83.3);
  });

  it('returns 0% for empty input', () => {
    expect(computeTypingAccuracy('x^{2}', '', 0).accuracy).toBe(0);
  });
});

describe('matchesTypingGoal & evaluateTypingAttempt', () => {
  it('matches target or alternative answers via AST normalization', () => {
    const item = {
      target: '\\frac{a}{b}',
      answers: ['\\frac a b'],
    };

    expect(matchesTypingGoal('\\frac {a} {b}', item)).toBe(true);
    expect(matchesTypingGoal('\\frac a b', item)).toBe(true);
    expect(matchesTypingGoal('\\frac{b}{a}', item)).toBe(false);
    expect(matchesTypingGoal('a_2', { target: 'a^2', answers: [] })).toBe(false);
  });

  it('returns full evaluation bundle for a completed attempt', () => {
    const evaluation = evaluateTypingAttempt(
      { target: 'a + b = c', answers: ['a+b=c'] },
      'a+b=c',
      6000,
      1,
    );
    expect(evaluation.matched).toBe(true);
    expect(evaluation.correctChars).toBe(5);
    expect(evaluation.wpm).toBe(10);
    expect(evaluation.deleteCount).toBe(1);
    expect(evaluation.accuracy).toBe(50);
  });
});
