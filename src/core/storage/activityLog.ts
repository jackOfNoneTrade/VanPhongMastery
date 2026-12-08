import type { ActivityResult, ActivityType } from '../types';
import type { ProgressStore } from './progressStore';

const ACTIVITY_PREFIX = 'activity:';
let monotonicSeq = 0;

/**
 * Validates and persists a single ActivityResult via ProgressStore.
 * Returns the storage key used to record the entry.
 */
export function recordActivityResult(
  store: ProgressStore,
  result: ActivityResult,
): string {
  const itemId = result.itemId.trim();
  if (!itemId) {
    throw new Error('ActivityResult.itemId must be a non-empty string.');
  }
  if (!Number.isFinite(result.score) || result.score < 0 || result.score > 100) {
    throw new Error('ActivityResult.score must be a finite number between 0 and 100.');
  }
  if (!Number.isFinite(result.durationMs) || result.durationMs < 0) {
    throw new Error('ActivityResult.durationMs must be a non-negative finite number.');
  }
  if (!Number.isFinite(result.timestamp) || result.timestamp <= 0) {
    throw new Error('ActivityResult.timestamp must be a positive finite epoch timestamp.');
  }

  monotonicSeq = (monotonicSeq + 1) % 100000;
  const paddedTs = String(Math.floor(result.timestamp)).padStart(15, '0');
  const paddedSeq = String(monotonicSeq).padStart(5, '0');
  const key = `${ACTIVITY_PREFIX}${result.type}:${paddedTs}:${paddedSeq}`;

  const normalized: ActivityResult = {
    type: result.type,
    itemId,
    score: result.score,
    durationMs: result.durationMs,
    timestamp: result.timestamp,
  };

  store.set<ActivityResult>(key, normalized);
  return key;
}

/**
 * Lists stored ActivityResult entries, optionally filtered by ActivityType,
 * ordered from newest to oldest.
 */
export function listActivityResults(
  store: ProgressStore,
  type?: ActivityType,
): ActivityResult[] {
  const prefix = type ? `${ACTIVITY_PREFIX}${type}:` : ACTIVITY_PREFIX;
  return store
    .list<ActivityResult>(prefix)
    .map((entry) => entry.value)
    .sort((a, b) => b.timestamp - a.timestamp);
}
