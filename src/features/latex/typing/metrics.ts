import { areMathExpressionsEqual } from '../../../core/latex/normalizeMathAST';
import type { TypingFormulaItem } from '../../../core/types';

export type DiffKind = 'equal' | 'missing' | 'extra';

export interface DiffSegment {
  kind: DiffKind;
  text: string;
}

export interface AccuracyBreakdown {
  /** Accuracy percentage in [0, 100], rounded to 1 decimal place. */
  accuracy: number;
  correctChars: number;
  missingChars: number;
  extraChars: number;
  referenceLength: number;
  segments: DiffSegment[];
}

export interface TypingAttemptEvaluation extends AccuracyBreakdown {
  matched: boolean;
  wpm: number;
  deleteCount: number;
  durationMs: number;
}

/**
 * Computes a deterministic character-level diff between the canonical reference
 * string and what the user typed using Longest Common Subsequence (LCS).
 * - 'equal': characters aligned between reference and typed
 * - 'missing': characters present in reference but omitted/mistyped
 * - 'extra': characters typed that do not exist at that position in reference
 */
export function diffCharacters(
  reference: string,
  typed: string,
): DiffSegment[] {
  const a = Array.from(reference);
  const b = Array.from(typed);
  const m = a.length;
  const n = b.length;

  // Allocate flat DP table for fast LCS calculation.
  const cols = n + 1;
  const dp = new Uint16Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i -= 1) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'equal', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      raw.push({ kind: 'missing', text: a[i] });
      i += 1;
    } else {
      raw.push({ kind: 'extra', text: b[j] });
      j += 1;
    }
  }

  while (i < m) {
    raw.push({ kind: 'missing', text: a[i] });
    i += 1;
  }

  while (j < n) {
    raw.push({ kind: 'extra', text: b[j] });
    j += 1;
  }

  // Coalesce consecutive segments of identical kind.
  const merged: DiffSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === seg.kind) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }

  return merged;
}

/**
 * Calculates Words Per Minute using the standard formula:
 * WPM = (correctChars / 5) / minutes.
 */
export function computeWpm(correctChars: number, durationMs: number): number {
  if (!Number.isFinite(correctChars) || !Number.isFinite(durationMs)) {
    return 0;
  }
  if (correctChars <= 0 || durationMs <= 0) {
    return 0;
  }
  const minutes = durationMs / 60_000;
  const wpm = correctChars / 5 / minutes;
  return Math.round(wpm * 10) / 10;
}

/**
 * Computes character-level diff accuracy against the canonical reference string,
 * factoring in any delete/backspace corrections made during typing.
 */
export function computeTypingAccuracy(
  reference: string,
  typed: string,
  deleteCount = 0,
): AccuracyBreakdown {
  const segments = diffCharacters(reference, typed);
  let correctChars = 0;
  let missingChars = 0;
  let extraChars = 0;

  for (const seg of segments) {
    const len = Array.from(seg.text).length;
    if (seg.kind === 'equal') {
      correctChars += len;
    } else if (seg.kind === 'missing') {
      missingChars += len;
    } else {
      extraChars += len;
    }
  }

  const referenceLength = Array.from(reference).length;
  const typedLength = Array.from(typed).length;
  const safeDeletes = Math.max(0, Math.floor(deleteCount));

  if (referenceLength === 0 || typedLength === 0) {
    return {
      accuracy: 0,
      correctChars,
      missingChars,
      extraChars,
      referenceLength,
      segments,
    };
  }

  const denominator = Math.max(referenceLength, typedLength) + safeDeletes;
  const rawPct = denominator > 0 ? (correctChars / denominator) * 100 : 0;
  const accuracy = Math.max(0, Math.min(100, Math.round(rawPct * 10) / 10));

  return {
    accuracy,
    correctChars,
    missingChars,
    extraChars,
    referenceLength,
    segments,
  };
}

/**
 * Checks whether the typed LaTeX matches the target formula or any alternative
 * answer via normalized Math AST comparison.
 */
export function matchesTypingGoal(
  typed: string,
  item: Pick<TypingFormulaItem, 'target' | 'answers'>,
): boolean {
  if (areMathExpressionsEqual(typed, item.target)) {
    return true;
  }
  for (const alt of item.answers) {
    if (areMathExpressionsEqual(typed, alt)) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates a completed or timed-out typing attempt against the canonical target.
 */
export function evaluateTypingAttempt(
  item: Pick<TypingFormulaItem, 'target' | 'answers'>,
  typed: string,
  durationMs: number,
  deleteCount: number,
): TypingAttemptEvaluation {
  const matched = matchesTypingGoal(typed, item);
  const breakdown = computeTypingAccuracy(item.target, typed, deleteCount);
  const wpm = computeWpm(breakdown.correctChars, durationMs);

  return {
    ...breakdown,
    matched,
    wpm,
    deleteCount: Math.max(0, Math.floor(deleteCount)),
    durationMs: Math.max(0, Math.round(durationMs)),
  };
}
