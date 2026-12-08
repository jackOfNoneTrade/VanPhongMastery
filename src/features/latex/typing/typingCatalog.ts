import l1Raw from '../../../content/latex/typing/l1.json';
import l2Raw from '../../../content/latex/typing/l2.json';
import l3Raw from '../../../content/latex/typing/l3.json';
import l4Raw from '../../../content/latex/typing/l4.json';
import multilineRaw from '../../../content/latex/typing/multiline.json';
import type { TypingFormulaItem } from '../../../core/types';

export interface TypingLevelMeta {
  level: number;
  code: string;
  label: string;
}

export const TYPING_LEVELS: readonly TypingLevelMeta[] = [
  { level: 1, code: 'L1', label: 'Cơ bản' },
  { level: 2, code: 'L2', label: 'Ký tự toán' },
  { level: 3, code: 'L3', label: 'Biểu thức & Ma trận' },
  { level: 4, code: 'L4', label: 'Nâng cao' },
];

const LEVEL_ITEMS: Record<number, readonly TypingFormulaItem[]> = {
  1: l1Raw as TypingFormulaItem[],
  2: l2Raw as TypingFormulaItem[],
  3: l3Raw as TypingFormulaItem[],
  4: l4Raw as TypingFormulaItem[],
};

export const SINGLE_TYPING_ITEMS: readonly TypingFormulaItem[] = [
  ...LEVEL_ITEMS[1],
  ...LEVEL_ITEMS[2],
  ...LEVEL_ITEMS[3],
  ...LEVEL_ITEMS[4],
];

export const MULTILINE_TYPING_ITEMS: readonly TypingFormulaItem[] =
  multilineRaw as TypingFormulaItem[];

export const ALL_TYPING_ITEMS: readonly TypingFormulaItem[] = [
  ...SINGLE_TYPING_ITEMS,
  ...MULTILINE_TYPING_ITEMS,
];

export function getSingleItemsByLevel(
  level: number,
): readonly TypingFormulaItem[] {
  return LEVEL_ITEMS[level] ?? [];
}

export function getSingleItemsForLevels(
  levels: readonly number[],
): TypingFormulaItem[] {
  const allowed = new Set(levels);
  return SINGLE_TYPING_ITEMS.filter((item) => allowed.has(item.level));
}

export function pickRandomTypingItem(
  pool: readonly TypingFormulaItem[],
  excludeId?: string,
  rng: () => number = Math.random,
): TypingFormulaItem | null {
  if (pool.length === 0) {
    return null;
  }
  const candidates =
    pool.length > 1 && excludeId
      ? pool.filter((item) => item.id !== excludeId)
      : pool;
  const index = Math.floor(rng() * candidates.length);
  return candidates[Math.min(index, candidates.length - 1)] ?? candidates[0];
}
