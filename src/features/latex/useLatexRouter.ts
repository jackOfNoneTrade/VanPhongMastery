import { useCallback, useEffect, useState } from 'react';
import type { LatexTabId } from '../../core/types';
import { buildLatexTabHash, parseLatexTabFromHash } from './routes';

/**
 * Synchronizes the active LaTeX tab with window.location.hash.
 */
export function useLatexRouter() {
  const [activeTab, setActiveTab] = useState<LatexTabId>(() =>
    parseLatexTabFromHash(window.location.hash),
  );

  useEffect(() => {
    const syncFromHash = () => {
      setActiveTab(parseLatexTabFromHash(window.location.hash));
    };

    if (!window.location.hash) {
      window.history.replaceState(null, '', buildLatexTabHash(activeTab));
    }

    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [activeTab]);

  const navigate = useCallback((nextTab: LatexTabId) => {
    const nextHash = buildLatexTabHash(nextTab);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setActiveTab(nextTab);
  }, []);

  return { activeTab, navigate };
}
