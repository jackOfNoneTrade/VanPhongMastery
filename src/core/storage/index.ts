export type { ProgressEntry, ProgressStore } from './progressStore';
export {
  LocalStorageProgressStore,
  createLocalStorageProgressStore,
  type StorageLike,
} from './localStorageProgressStore';
export { recordActivityResult, listActivityResults } from './activityLog';
export {
  exportProgressJson,
  importProgressJson,
  type ProgressBackupPayload,
} from './exportImport';

import { createLocalStorageProgressStore } from './localStorageProgressStore';

/**
 * Default application-wide ProgressStore instance backed by LocalStorage.
 */
export const progressStore = createLocalStorageProgressStore();
