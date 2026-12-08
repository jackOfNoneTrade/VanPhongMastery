import type { ProgressStore } from '../../../core/storage';
import { ComingSoonView } from '../components/ComingSoonView';
import { getLatexTabMeta } from '../routes';

interface ChallengesPageProps {
  store: ProgressStore;
}

export function ChallengesPage({ store }: ChallengesPageProps) {
  return <ComingSoonView tab={getLatexTabMeta('challenges')} store={store} />;
}
