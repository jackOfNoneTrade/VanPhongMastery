import type { ProgressStore } from '../../../core/storage';
import { ComingSoonView } from '../components/ComingSoonView';
import { getLatexTabMeta } from '../routes';

interface CompilerPageProps {
  store: ProgressStore;
}

export function CompilerPage({ store }: CompilerPageProps) {
  return <ComingSoonView tab={getLatexTabMeta('compiler')} store={store} />;
}
