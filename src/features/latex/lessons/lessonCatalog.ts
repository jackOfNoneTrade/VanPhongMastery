import l1Raw from '../../../content/latex/lessons/l1.json';
import l2Raw from '../../../content/latex/lessons/l2.json';
import l3Raw from '../../../content/latex/lessons/l3.json';
import l4Raw from '../../../content/latex/lessons/l4.json';
import l5Raw from '../../../content/latex/lessons/l5.json';
import l6Raw from '../../../content/latex/lessons/l6.json';
import levelsRaw from '../../../content/latex/lessons/levels.json';
import type {
  LessonContent,
  LessonLevelFile,
  LessonLevelMeta,
} from '../../../core/types';

export const LESSON_LEVELS: readonly LessonLevelMeta[] =
  levelsRaw as LessonLevelMeta[];

export const LESSON_LEVEL_FILES: readonly LessonLevelFile[] = [
  l1Raw,
  l2Raw,
  l3Raw,
  l4Raw,
  l5Raw,
  l6Raw,
] as LessonLevelFile[];

export const ALL_LESSONS: readonly LessonContent[] = LESSON_LEVEL_FILES.flatMap(
  (file) => file.lessons,
);

export function getLessonsByLevel(level: number): readonly LessonContent[] {
  return LESSON_LEVEL_FILES.find((file) => file.level === level)?.lessons ?? [];
}

export function getLevelTodo(level: number): string | undefined {
  return LESSON_LEVEL_FILES.find((file) => file.level === level)?.todo;
}

export function getLessonById(id: string): LessonContent | undefined {
  return ALL_LESSONS.find((lesson) => lesson.id === id);
}
