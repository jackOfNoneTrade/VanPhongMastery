import { describe, expect, it } from 'vitest';
import { exportProgressJson, importProgressJson } from './exportImport';
import {
  LocalStorageProgressStore,
  type StorageLike,
} from './localStorageProgressStore';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe('ProgressStore JSON export / import', () => {
  it('round-trips all stored entries cleanly between stores', () => {
    const source = new LocalStorageProgressStore(createMemoryStorage(), 'src:');
    source.set('lesson:done:l1', { completed: true });
    source.set('practice:best:p-l1-01', { bestWpm: 42.5, bestAccuracy: 98 });

    const exported = exportProgressJson(source);
    const target = new LocalStorageProgressStore(createMemoryStorage(), 'dst:');
    const { importedCount } = importProgressJson(target, exported);

    expect(importedCount).toBe(2);
    expect(target.get('lesson:done:l1')).toEqual({ completed: true });
    expect(target.get('practice:best:p-l1-01')).toEqual({
      bestWpm: 42.5,
      bestAccuracy: 98,
    });
  });

  it('throws on malformed or invalid backup payloads', () => {
    const target = new LocalStorageProgressStore(createMemoryStorage(), 'dst:');
    expect(() => importProgressJson(target, '{broken')).toThrow();
    expect(() => importProgressJson(target, '{"foo": 123}')).toThrow();
  });
});
