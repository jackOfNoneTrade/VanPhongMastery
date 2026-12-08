import l1CardsRaw from '../../../content/latex/cards/l1.json';
import l2CardsRaw from '../../../content/latex/cards/l2.json';
import l3CardsRaw from '../../../content/latex/cards/l3.json';
import {
  areMathExpressionsEqual,
  normalizeMathAST,
} from '../../../core/latex/normalizeMathAST';
import type { FlashcardItem } from '../../../core/types';

export const FLASHCARD_LEVELS = [
  { level: 1, code: 'L1', label: 'Cấu trúc & Cơ bản' },
  { level: 2, code: 'L2', label: 'Ký tự toán' },
  { level: 3, code: 'L3', label: 'Biểu thức' },
] as const;

export const ALL_FLASHCARDS: readonly FlashcardItem[] = [
  ...(l1CardsRaw as FlashcardItem[]),
  ...(l2CardsRaw as FlashcardItem[]),
  ...(l3CardsRaw as FlashcardItem[]),
];

export function getFlashcardsByLevel(
  levelFilter: number | 'all',
): readonly FlashcardItem[] {
  if (levelFilter === 'all') {
    return ALL_FLASHCARDS;
  }
  return ALL_FLASHCARDS.filter((card) => card.level === levelFilter);
}

export function getFlashcardById(id: string): FlashcardItem | undefined {
  return ALL_FLASHCARDS.find((card) => card.id === id);
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface SymbolChoiceOption {
  id: string;
  latex: string;
  isCorrect: boolean;
}

/**
 * Builds 4 deterministic, visually distinct KaTeX options for a cmd2symbol card.
 */
export function buildCmd2SymbolChoices(
  card: FlashcardItem,
  catalog: readonly FlashcardItem[] = ALL_FLASHCARDS,
): SymbolChoiceOption[] {
  const correctAst = normalizeMathAST(card.back);
  const seenAsts = new Set<string>(correctAst ? [correctAst] : [card.back]);
  const sameLevel: FlashcardItem[] = [];
  const otherLevels: FlashcardItem[] = [];

  for (const candidate of catalog) {
    if (candidate.id === card.id) {
      continue;
    }
    if (candidate.kind !== 'cmd2symbol' && candidate.kind !== 'symbol2cmd') {
      continue;
    }
    const ast = normalizeMathAST(candidate.back);
    if (!ast || seenAsts.has(ast)) {
      continue;
    }
    if (candidate.level === card.level) {
      sameLevel.push(candidate);
    } else {
      otherLevels.push(candidate);
    }
  }

  const seed = hashString(card.id);
  const scoreOrder = (item: FlashcardItem) => {
    const sharedTag = item.tags[0] === card.tags[0] ? 0 : 1;
    const jitter = hashString(`${card.id}:${item.id}`) % 997;
    return sharedTag * 1000 + jitter;
  };

  const ranked = [
    ...sameLevel.sort((a, b) => scoreOrder(a) - scoreOrder(b)),
    ...otherLevels.sort((a, b) => scoreOrder(a) - scoreOrder(b)),
  ];

  const distractors: SymbolChoiceOption[] = [];
  for (const candidate of ranked) {
    if (distractors.length >= 3) {
      break;
    }
    const ast = normalizeMathAST(candidate.back);
    if (!ast || seenAsts.has(ast)) {
      continue;
    }
    seenAsts.add(ast);
    distractors.push({
      id: candidate.id,
      latex: candidate.back,
      isCorrect: false,
    });
  }

  const allOptions: SymbolChoiceOption[] = [
    { id: card.id, latex: card.back, isCorrect: true },
    ...distractors,
  ];

  // Deterministic Fisher-Yates shuffle seeded by card id.
  let state = seed || 1;
  for (let i = allOptions.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = allOptions[i];
    allOptions[i] = allOptions[j];
    allOptions[j] = tmp;
  }

  return allOptions;
}

/**
 * Checks whether filling a cloze card produces a valid KaTeX math expression.
 */
export function isMathClozeCard(card: FlashcardItem): boolean {
  if (card.kind !== 'cloze') {
    return false;
  }
  const filled = card.front.replace('____', card.back);
  return normalizeMathAST(filled) !== null;
}

/**
 * Grades a typed flashcard answer (symbol2cmd or cloze).
 * Uses normalizeMathAST for math expressions so equivalent variants pass.
 */
export function gradeTypedFlashcardAnswer(
  card: FlashcardItem,
  rawInput: string,
): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return false;
  }

  if (card.kind === 'symbol2cmd') {
    return areMathExpressionsEqual(trimmed, card.back);
  }

  if (card.kind === 'cloze') {
    const filledTarget = card.front.replace('____', card.back);
    if (normalizeMathAST(filledTarget) !== null) {
      const filledUser = card.front.replace('____', trimmed);
      if (areMathExpressionsEqual(filledUser, filledTarget)) {
        return true;
      }
      // Also allow typing without leading backslash if the prompt already places \ before ____
      if (card.front.includes('\\____') && trimmed.startsWith('\\')) {
        const stripped = card.front.replace('____', trimmed.slice(1));
        if (areMathExpressionsEqual(stripped, filledTarget)) {
          return true;
        }
      }
      return false;
    }

    // Document-structure cloze (e.g. \____[12pt]{article} -> documentclass)
    const normalizeCommand = (s: string) => s.replace(/\s+/g, '');
    const expected = normalizeCommand(card.back);
    const actual = normalizeCommand(trimmed);
    if (actual === expected) {
      return true;
    }
    if (card.front.includes('\\____') && actual === `\\${expected}`) {
      return true;
    }
    return false;
  }

  return false;
}
