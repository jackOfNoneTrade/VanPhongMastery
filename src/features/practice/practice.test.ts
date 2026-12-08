import { describe, expect, it } from 'vitest';
import { normalizeMathAST } from '../../core/latex/normalizeMathAST';
import {
  LocalStorageProgressStore,
  listActivityResults,
  type StorageLike,
} from '../../core/storage';
import {
  FORMULA_PRACTICE_ITEMS,
  PASSAGE_PRACTICE_ITEMS,
} from './practiceCatalog';
import {
  computeTypingAccuracy,
  computeWpm,
  getPracticeBest,
  matchesPracticeTarget,
  normalizeLatexTokens,
  recordPracticeCompletion,
} from './practiceMetrics';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Practice catalog and pure grading logic', () => {
  it('seeds >= 40 math formulas and >= 8 multiline passages with valid KaTeX ASTs', () => {
    expect(FORMULA_PRACTICE_ITEMS.length).toBeGreaterThanOrEqual(40);
    expect(PASSAGE_PRACTICE_ITEMS.length).toBeGreaterThanOrEqual(8);

    const ids = new Set<string>();
    for (const item of [...FORMULA_PRACTICE_ITEMS, ...PASSAGE_PRACTICE_ITEMS]) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      if (item.kind === 'math') {
        expect(normalizeMathAST(item.target)).not.toBeNull();
        for (const alt of item.answers) {
          expect(normalizeMathAST(alt)).not.toBeNull();
        }
      }
    }
  });

  it('matches math items via normalized AST and accepts answers[]', () => {
    const item = {
      kind: 'math' as const,
      target: '\\frac{a}{b} + c',
      answers: ['\\dfrac{a}{b}+c'],
    };
    expect(matchesPracticeTarget('\\frac {a} {b} + c', item)).toBe(true);
    expect(matchesPracticeTarget('\\dfrac{a}{b} + c', item)).toBe(true);
    expect(matchesPracticeTarget('\\frac{b}{a} + c', item)).toBe(false);
  });

  it('normalizes whitespace and indentation for non-math LaTeX passages', () => {
    const passage = {
      kind: 'passage' as const,
      target:
        '\\begin{table}[htbp]\n  \\centering\n  \\caption{Kết quả}\n\\end{table}',
      answers: [],
    };
    expect(
      normalizeLatexTokens('\\usepackage[utf8] { inputenc }'),
    ).toBe('\\usepackage[utf8]{inputenc}');

    expect(
      matchesPracticeTarget(
        '\\begin{table}[htbp]\n\\centering\n\\caption{Kết quả}\n\\end{table}',
        passage,
      ),
    ).toBe(true);

    expect(
      matchesPracticeTarget(
        '\\begin{table}[htbp]\n\\centering\n\\caption{Sai}\n\\end{table}',
        passage,
      ),
    ).toBe(false);
  });

  it('computes WPM/accuracy and records best scores via ProgressStore', () => {
    const store = new LocalStorageProgressStore(createMemoryStorage(), 'p:v1:');
    const wpm = computeWpm(50, 30_000); // 10 words in 0.5 min = 20 WPM
    expect(wpm).toBe(20);

    const acc = computeTypingAccuracy('a^2 + b^2 = c^2', 'a^2 + b^2 = c^2');
    expect(acc.accuracy).toBe(100);

    recordPracticeCompletion(store, 'p-l1-01', 28.4, 96, 12_000, 1000);
    recordPracticeCompletion(store, 'p-l1-01', 22.0, 100, 15_000, 2000);

    const best = getPracticeBest(store, 'p-l1-01');
    expect(best?.bestWpm).toBe(28.4);
    expect(best?.bestAccuracy).toBe(100);
    expect(best?.attempts).toBe(2);

    const activities = listActivityResults(store, 'typing');
    expect(activities).toHaveLength(2);
  });
});
