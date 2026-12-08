/**
 * Core domain types shared across VanPhongMastery modules.
 */

export type SkillId = 'latex';

export type LatexTabId =
  | 'lessons'
  | 'flashcards'
  | 'typing'
  | 'compiler'
  | 'challenges';

export type ActivityType =
  | 'lesson'
  | 'flashcard'
  | 'typing'
  | 'compiler'
  | 'challenge';

/**
 * Standardized record written to ProgressStore whenever a user completes an activity.
 */
export interface ActivityResult {
  type: ActivityType;
  itemId: string;
  /** Normalized score in the range [0, 100]. */
  score: number;
  /** Completion time in milliseconds (>= 0). */
  durationMs: number;
  /** Unix epoch timestamp in milliseconds. */
  timestamp: number;
}

export interface LatexTabMeta {
  id: LatexTabId;
  label: string;
  activityType: ActivityType;
  description: string;
  implemented: boolean;
}

export interface TextBlock {
  type: 'text';
  markdown: string;
}

export interface CodeBlock {
  type: 'code';
  latex: string;
  caption?: string;
}

export interface MathDemoBlock {
  type: 'mathDemo';
  latex: string;
  display?: boolean;
  caption?: string;
}

export interface TryItBlock {
  type: 'tryIt';
  starter: string;
  goalLatex: string;
  hint: string;
  prompt?: string;
}

export type LessonBlock = TextBlock | CodeBlock | MathDemoBlock | TryItBlock;

export interface LessonContent {
  id: string;
  level: number;
  title: string;
  summary: string;
  blocks: LessonBlock[];
}

export interface LessonLevelMeta {
  level: number;
  code: string;
  title: string;
  summary: string;
  topics: string[];
}

export interface LessonLevelFile {
  level: number;
  todo?: string;
  lessons: LessonContent[];
}

export type FlashcardKind = 'symbol2cmd' | 'cmd2symbol' | 'cloze';

export interface FlashcardItem {
  id: string;
  level: number;
  kind: FlashcardKind;
  front: string;
  back: string;
  tags: string[];
}

export interface TypingFormulaItem {
  id: string;
  level: number;
  target: string;
  answers: string[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  title?: string;
  multiline?: boolean;
}

export interface ChallengeContent {
  id: string;
  title: string;
  prompt: string;
  targetTex: string;
  timeLimitSec: number;
}
