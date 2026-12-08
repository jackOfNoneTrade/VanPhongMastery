import type { ProgressStore } from './progressStore';

export interface ProgressBackupPayload {
  schemaVersion: 1;
  app: 'VanPhongMastery';
  exportedAt: string;
  entries: Record<string, unknown>;
}

/**
 * Exports all entries stored in ProgressStore as a structured JSON string.
 */
export function exportProgressJson(store: ProgressStore): string {
  const entries: Record<string, unknown> = {};
  for (const item of store.list('')) {
    entries[item.key] = item.value;
  }
  const payload: ProgressBackupPayload = {
    schemaVersion: 1,
    app: 'VanPhongMastery',
    exportedAt: new Date().toISOString(),
    entries,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Validates and imports a ProgressStore backup JSON string into the given store.
 * Returns the count of restored entries or throws a descriptive Error on invalid JSON.
 */
export function importProgressJson(
  store: ProgressStore,
  rawJson: string,
): { importedCount: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Tệp JSON không hợp lệ.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('entries' in parsed) ||
    typeof (parsed as { entries: unknown }).entries !== 'object' ||
    (parsed as { entries: unknown }).entries === null ||
    Array.isArray((parsed as { entries: unknown }).entries)
  ) {
    throw new Error('Cấu trúc tệp sao lưu tiến độ không đúng định dạng.');
  }

  const record = (parsed as { entries: Record<string, unknown> }).entries;
  let importedCount = 0;
  for (const [key, value] of Object.entries(record)) {
    const trimmed = key.trim();
    if (!trimmed) continue;
    store.set(trimmed, value);
    importedCount += 1;
  }

  return { importedCount };
}
