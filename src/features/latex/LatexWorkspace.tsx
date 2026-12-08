import type { ProgressStore } from '../../core/storage';
import type { LatexTabId } from '../../core/types';
import { ChallengesPage } from './challenges/ChallengesPage';
import { CompilerPage } from './compiler/CompilerPage';
import { FlashcardsPage } from './flashcards/FlashcardsPage';
import { LessonsPage } from './lessons/LessonsPage';
import { TypingPage } from './typing/TypingPage';

interface LatexWorkspaceProps {
  activeTab: LatexTabId;
  store: ProgressStore;
}

/**
 * Renders the active LaTeX feature module page for the current route tab.
 */
export function LatexWorkspace({ activeTab, store }: LatexWorkspaceProps) {
  switch (activeTab) {
    case 'lessons':
      return <LessonsPage store={store} />;
    case 'flashcards':
      return <FlashcardsPage store={store} />;
    case 'typing':
      return <TypingPage store={store} />;
    case 'compiler':
      return <CompilerPage store={store} />;
    case 'challenges':
      return <ChallengesPage store={store} />;
  }
}
