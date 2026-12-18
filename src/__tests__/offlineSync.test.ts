import { describe, expect, it, vi } from 'vitest';
import { ComputedDelivery } from '@/engine/scoringEngine';
import { MAX_SYNC_RETRIES, processSyncQueue, SyncQueueItem } from '@/offline/syncEngine';

function makeDelivery(clientEventId: string, sequenceNumber: number): SyncQueueItem {
  const delivery: ComputedDelivery = {
    clientEventId,
    strikerId: 'P1',
    nonStrikerId: 'P2',
    bowlerId: 'B1',
    runsBatter: 1,
    runsExtras: 0,
    extraType: 'none',
    isWicket: false,
    sequenceNumber,
    overNumber: 0,
    ballInOver: sequenceNumber,
    legalBallNumber: sequenceNumber,
    totalRuns: 1,
    isLegalDelivery: true,
    isFour: false,
    isSix: false,
    isFreeHit: false,
    label: '1',
  };

  return {
    clientEventId,
    inningsId: 'inn-1',
    matchId: 'match-1',
    sequenceNumber,
    delivery,
    retryCount: 0,
  };
}

describe('Offline Synchronization Engine', () => {
  it('prevents duplicate deliveries by clientEventId and syncs in sequence order', async () => {
    const pushedOrder: number[] = [];
    const res = await processSyncQueue(
      [makeDelivery('ev-2', 2), makeDelivery('ev-1', 1), makeDelivery('ev-1', 1)],
      'lock-token-1',
      {
        acquireLock: async () => ({ acquired: true }),
        pushDelivery: async ({ delivery }) => {
          pushedOrder.push(delivery.sequenceNumber);
          return delivery.clientEventId;
        },
      },
    );

    expect(pushedOrder).toEqual([1, 2]);
    expect(res.syncedIds).toEqual(['ev-1', 'ev-2']);
    expect(res.conflictDetected).toBe(false);
  });

  it('detects scorer lock conflicts and refuses to overwrite another scorer', async () => {
    const pushSpy = vi.fn();
    const res = await processSyncQueue(
      [makeDelivery('ev-1', 1), makeDelivery('ev-2', 2)],
      'lock-token-2',
      {
        acquireLock: async () => ({ acquired: false, conflictUserId: 'other-scorer' }),
        pushDelivery: pushSpy,
      },
    );

    expect(pushSpy).not.toHaveBeenCalled();
    expect(res.conflictDetected).toBe(true);
    expect(res.conflictIds).toEqual(['ev-1', 'ev-2']);
    expect(res.syncedIds).toEqual([]);
  });

  it('handles transient push failures and respects MAX_SYNC_RETRIES', async () => {
    const maxedItem = makeDelivery('ev-max', 1);
    maxedItem.retryCount = MAX_SYNC_RETRIES;

    const transientItem = makeDelivery('ev-fail', 2);

    const res = await processSyncQueue([maxedItem, transientItem], 'lock-token-3', {
      acquireLock: async () => ({ acquired: true }),
      pushDelivery: async () => {
        throw new Error('Network timeout');
      },
    });

    expect(res.failedIds).toEqual(['ev-max', 'ev-fail']);
    expect(res.syncedIds).toEqual([]);
  });
});
