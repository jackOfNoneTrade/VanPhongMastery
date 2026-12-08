import type { ProgressEntry, ProgressStore } from './progressStore';

/**
 * Minimal subset of Web Storage API required by LocalStorageProgressStore.
 * Allows deterministic injection in unit tests without a browser DOM.
 */
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DEFAULT_NAMESPACE = 'vanphongmastery:v1:';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function resolveBrowserLocalStorage(): StorageLike {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      const probeKey = `${DEFAULT_NAMESPACE}__probe__`;
      globalThis.localStorage.setItem(probeKey, '1');
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Fall back to in-memory storage when localStorage is blocked or unavailable.
  }
  return createMemoryStorage();
}

/**
 * LocalStorage-backed implementation of ProgressStore with key namespacing
 * and safe JSON serialization.
 */
export class LocalStorageProgressStore implements ProgressStore {
  private readonly storage: StorageLike;
  private readonly namespace: string;

  constructor(storage?: StorageLike, namespace = DEFAULT_NAMESPACE) {
    this.storage = storage ?? resolveBrowserLocalStorage();
    this.namespace = namespace;
  }

  private toFullKey(key: string): string {
    const trimmed = key.trim();
    if (!trimmed) {
      throw new Error('ProgressStore key must be a non-empty string.');
    }
    return `${this.namespace}${trimmed}`;
  }

  get<T = unknown>(key: string): T | null {
    try {
      const raw = this.storage.getItem(this.toFullKey(key));
      if (raw === null) {
        return null;
      }
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  set<T = unknown>(key: string, value: T): void {
    const fullKey = this.toFullKey(key);
    const serialized = JSON.stringify(value);
    try {
      this.storage.setItem(fullKey, serialized);
    } catch {
      // Ignore storage quota or private-mode write failures safely.
    }
  }

  list<T = unknown>(prefix = ''): Array<ProgressEntry<T>> {
    const entries: Array<ProgressEntry<T>> = [];
    const targetPrefix = `${this.namespace}${prefix}`;

    try {
      for (let i = 0; i < this.storage.length; i += 1) {
        const fullKey = this.storage.key(i);
        if (!fullKey || !fullKey.startsWith(targetPrefix)) {
          continue;
        }
        const raw = this.storage.getItem(fullKey);
        if (raw === null) {
          continue;
        }
        try {
          const value = JSON.parse(raw) as T;
          entries.push({
            key: fullKey.slice(this.namespace.length),
            value,
          });
        } catch {
          // Skip malformed records rather than failing the whole listing.
        }
      }
    } catch {
      return [];
    }

    return entries.sort((a, b) => a.key.localeCompare(b.key));
  }
}

export function createLocalStorageProgressStore(
  storage?: StorageLike,
  namespace?: string,
): ProgressStore {
  return new LocalStorageProgressStore(storage, namespace);
}
