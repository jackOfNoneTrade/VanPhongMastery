import { describe, expect, it } from 'vitest';
import {
  buildLatexTabHash,
  DEFAULT_LATEX_TAB,
  getLatexTabMeta,
  isLatexTabId,
  LATEX_TABS,
  parseLatexTabFromHash,
} from './routes';

describe('LaTeX tab router', () => {
  it('defines all five required Vietnamese tabs in order', () => {
    expect(LATEX_TABS.map((t) => t.id)).toEqual([
      'lessons',
      'flashcards',
      'typing',
      'compiler',
      'challenges',
    ]);
    expect(LATEX_TABS.map((t) => t.label)).toEqual([
      'Học',
      'Flashcard',
      'Gõ công thức',
      'Compiler',
      'Thử thách',
    ]);
  });

  it('parses canonical and shorthand hashes and falls back safely', () => {
    expect(parseLatexTabFromHash('#/latex/flashcards')).toBe('flashcards');
    expect(parseLatexTabFromHash('#/latex/typing?demo=1')).toBe('typing');
    expect(parseLatexTabFromHash('#compiler/')).toBe('compiler');
    expect(parseLatexTabFromHash('#/latex/challenges')).toBe('challenges');
    expect(parseLatexTabFromHash('')).toBe(DEFAULT_LATEX_TAB);
    expect(parseLatexTabFromHash('#/latex/unknown')).toBe(DEFAULT_LATEX_TAB);
  });

  it('builds canonical hash strings and validates ids', () => {
    expect(buildLatexTabHash('typing')).toBe('#/latex/typing');
    expect(isLatexTabId('compiler')).toBe(true);
    expect(isLatexTabId('word')).toBe(false);
    expect(getLatexTabMeta('challenges').label).toBe('Thử thách');
  });
});
