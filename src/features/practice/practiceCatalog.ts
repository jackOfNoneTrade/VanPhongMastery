import formulasData from '../../content/latex/practice/formulas.json';
import passagesData from '../../content/latex/practice/passages.json';

export type PracticeItemKind = 'math' | 'passage';

export interface PracticeItem {
  id: string;
  level: number;
  kind: PracticeItemKind;
  title: string;
  target: string;
  answers: string[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  multiline?: boolean;
}

export const FORMULA_PRACTICE_ITEMS: PracticeItem[] =
  formulasData as PracticeItem[];

export const PASSAGE_PRACTICE_ITEMS: PracticeItem[] =
  passagesData as PracticeItem[];

export const ALL_PRACTICE_ITEMS: PracticeItem[] = [
  ...FORMULA_PRACTICE_ITEMS,
  ...PASSAGE_PRACTICE_ITEMS,
];

export function getFormulasByLevels(unlockedLevels: number[]): PracticeItem[] {
  const allowed = new Set(unlockedLevels);
  return FORMULA_PRACTICE_ITEMS.filter((item) => allowed.has(item.level));
}

export function getPassagesByLevels(unlockedLevels: number[]): PracticeItem[] {
  const allowed = new Set(unlockedLevels);
  return PASSAGE_PRACTICE_ITEMS.filter((item) => allowed.has(item.level));
}
