import { describe, expect, it } from 'vitest';
import {
  LocalStorageProgressStore,
  listActivityResults,
  recordActivityResult,
  type StorageLike,
} from './index';
import type { ActivityResult } from '../types';

function createFakeStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map<string, string>(Object.entries(initial));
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

describe('LocalStorageProgressStore', () => {
  it('sets, gets, and lists namespaced entries without leaking foreign keys', () => {
    const rawStorage = createFakeStorage({
      'other-app:key': JSON.stringify({ ok: true }),
    });
    const store = new LocalStorageProgressStore(rawStorage, 'test:v1:');

    store.set('srs:card-1', { ease: 2.5, intervalDays: 1 });
    store.set('srs:card-2', { ease: 2.6, intervalDays: 4 });
    store.set('prefs:theme', 'light');

    expect(store.get('srs:card-1')).toEqual({ ease: 2.5, intervalDays: 1 });
    expect(store.get('missing')).toBeNull();
    expect(store.list('srs:')).toEqual([
      { key: 'srs:card-1', value: { ease: 2.5, intervalDays: 1 } },
      { key: 'srs:card-2', value: { ease: 2.6, intervalDays: 4 } },
    ]);
    expect(store.list()).toHaveLength(3);
  });

  it('returns null and skips corrupt JSON records safely', () => {
    const rawStorage = createFakeStorage({
      'test:v1:broken': '{not-valid-json',
      'test:v1:valid': JSON.stringify({ count: 3 }),
    });
    const store = new LocalStorageProgressStore(rawStorage, 'test:v1:');

    expect(store.get('broken')).toBeNull();
    expect(store.list()).toEqual([{ key: 'valid', value: { count: 3 } }]);
  });

  it('rejects empty keys', () => {
    const store = new LocalStorageProgressStore(createFakeStorage(), 'test:v1:');
    expect(() => store.set('   ', { a: 1 })).toThrow();
  });
});

describe('ActivityResult logging via ProgressStore', () => {
  it('records, filters, and sorts ActivityResult entries from newest to oldest', () => {
    const store = new LocalStorageProgressStore(createFakeStorage(), 'test:v1:');

    const first: ActivityResult = {
      type: 'typing',
      itemId: 'formula-1',
      score: 90,
      durationMs: 4200,
      timestamp: 1700000001000,
    };
    const second: ActivityResult = {
      type: 'typing',
      itemId: 'formula-2',
      score: 100,
      durationMs: 3100,
      timestamp: 1700000001000,
    };
    const third: ActivityResult = {
      type: 'flashcard',
      itemId: 'card-1',
      score: 80,
      durationMs: 1800,
      timestamp: 1700000005000,
    };

    const k1 = recordActivityResult(store, first);
    const k2 = recordActivityResult(store, second);
    recordActivityResult(store, third);

    expect(k1).not.toBe(k2);
    expect(listActivityResults(store)).toHaveLength(3);
    expect(listActivityResults(store)[0]).toEqual(third);
    expect(listActivityResults(store, 'typing')).toHaveLength(2);
    expect(listActivityResults(store, 'challenge')).toEqual([]);
  });

  it('validates ActivityResult fields before persisting', () => {
    const store = new LocalStorageProgressStore(createFakeStorage(), 'test:v1:');

    expect(() =>
      recordActivityResult(store, {
        type: 'lesson',
        itemId: '',
        score: 100,
        durationMs: 1000,
        timestamp: 1700000000000,
      }),
    ).toThrow();

    expect(() =>
      recordActivityResult(store, {
        type: 'lesson',
        itemId: 'l1',
        score: 120,
        durationMs: 1000,
        timestamp: 1700000000000,
      }),
    ).toThrow();

    expect(() =>
      recordActivityResult(store, {
        type: 'lesson',
        itemId: 'l1',
        score: 80,
        durationMs: -5,
        timestamp: 1700000000000,
      }),
    ).toThrow();
  });
});
