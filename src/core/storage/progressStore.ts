/**
 * Generic persistence contract for user learning progress.
 * All feature modules must read and write progress exclusively through this interface.
 */

export interface ProgressEntry<T = unknown> {
  key: string;
  value: T;
}

export interface ProgressStore {
  get<T = unknown>(key: string): T | null;
  set<T = unknown>(key: string, value: T): void;
  list<T = unknown>(prefix?: string): Array<ProgressEntry<T>>;
}
