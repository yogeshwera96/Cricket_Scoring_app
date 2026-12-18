import { ComputedDelivery } from '@/engine/scoringEngine';

export interface SyncAdapter {
  acquireLock: (matchId: string, lockToken: string) => Promise<{ acquired: boolean; conflictUserId?: string }>;
  pushDelivery: (params: {
    inningsId: string;
    matchId: string;
    delivery: ComputedDelivery;
  }) => Promise<string>;
}

export interface SyncQueueItem {
  clientEventId: string;
  inningsId: string;
  matchId: string;
  sequenceNumber: number;
  delivery: ComputedDelivery;
  retryCount: number;
}

export interface SyncResult {
  syncedIds: string[];
  conflictIds: string[];
  failedIds: string[];
  conflictDetected: boolean;
}

export const MAX_SYNC_RETRIES = 5;

/**
 * Pure, idempotent offline synchronization processor.
 * - Deduplicates by clientEventId within the batch.
 * - Checks single-writer scorer lock per match before pushing deliveries.
 * - Marks conflicts instead of silently overwriting another scorer's deliveries.
 */
export async function processSyncQueue(
  items: SyncQueueItem[],
  lockToken: string,
  adapter: SyncAdapter,
): Promise<SyncResult> {
  const syncedIds: string[] = [];
  const conflictIds: string[] = [];
  const failedIds: string[] = [];
  const seenEventIds = new Set<string>();
  const lockCache = new Map<string, boolean>();

  const ordered = [...items].sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  for (const item of ordered) {
    if (seenEventIds.has(item.clientEventId)) {
      continue;
    }
    seenEventIds.add(item.clientEventId);

    if (item.retryCount >= MAX_SYNC_RETRIES) {
      failedIds.push(item.clientEventId);
      continue;
    }

    let hasLock = lockCache.get(item.matchId);
    if (hasLock === undefined) {
      try {
        const lockRes = await adapter.acquireLock(item.matchId, lockToken);
        hasLock = lockRes.acquired;
        lockCache.set(item.matchId, hasLock);
      } catch {
        failedIds.push(item.clientEventId);
        continue;
      }
    }

    if (!hasLock) {
      conflictIds.push(item.clientEventId);
      continue;
    }

    try {
      await adapter.pushDelivery({
        inningsId: item.inningsId,
        matchId: item.matchId,
        delivery: item.delivery,
      });
      syncedIds.push(item.clientEventId);
    } catch {
      failedIds.push(item.clientEventId);
    }
  }

  return {
    syncedIds,
    conflictIds,
    failedIds,
    conflictDetected: conflictIds.length > 0,
  };
}
