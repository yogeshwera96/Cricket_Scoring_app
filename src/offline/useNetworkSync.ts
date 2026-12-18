import { useCallback, useEffect, useState } from 'react';
import * as Network from 'expo-network';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/services/supabase';
import { matchService } from '@/services/matchService';
import { ComputedDelivery } from '@/engine/scoringEngine';
import {
  enqueueLocalDelivery,
  getPendingDeliveries,
  markDeliveryStatus,
} from '@/offline/sqliteDb';
import { processSyncQueue, SyncQueueItem } from '@/offline/syncEngine';

export type SyncBannerState = 'synced' | 'offline' | 'syncing' | 'conflict' | 'error';

export function useNetworkSync(matchId: string) {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncState, setSyncState] = useState<SyncBannerState>('synced');
  const [lockToken] = useState(() => Crypto.randomUUID());

  const refreshPendingCount = useCallback(async () => {
    try {
      const rows = await getPendingDeliveries(matchId);
      setPendingCount(rows.length);
      return rows;
    } catch {
      return [];
    }
  }, [matchId]);

  const flushQueue = useCallback(async () => {
    const net = await Network.getNetworkStateAsync();
    const online = Boolean(net.isConnected && net.isInternetReachable !== false);
    setIsOnline(online);

    const rows = await refreshPendingCount();
    if (!online) {
      setSyncState('offline');
      return;
    }
    if (rows.length === 0) {
      setSyncState('synced');
      return;
    }

    setSyncState('syncing');
    const items: SyncQueueItem[] = rows.map((r) => ({
      clientEventId: r.client_event_id,
      inningsId: r.innings_id,
      matchId: r.match_id,
      sequenceNumber: r.sequence_number,
      delivery: JSON.parse(r.payload_json) as ComputedDelivery,
      retryCount: r.retry_count,
    }));

    const result = await processSyncQueue(items, lockToken, {
      acquireLock: async (mId, token) => {
        const { data, error } = await supabase.rpc('acquire_scorer_lock', {
          p_match_id: mId,
          p_lock_token: token,
        });
        if (error) throw error;
        const parsed = data as { acquired: boolean; conflict_user_id?: string };
        return { acquired: parsed.acquired, conflictUserId: parsed.conflict_user_id };
      },
      pushDelivery: (params) => matchService.recordDeliveryRpc(params),
    });

    for (const id of result.syncedIds) await markDeliveryStatus(id, 'synced');
    for (const id of result.conflictIds) {
      await markDeliveryStatus(id, 'conflict', 'Another scorer holds the active match lock');
    }
    for (const id of result.failedIds) {
      await markDeliveryStatus(id, 'failed', 'Sync retry failed');
    }

    const remaining = await refreshPendingCount();
    if (result.conflictDetected) setSyncState('conflict');
    else if (result.failedIds.length > 0) setSyncState('error');
    else if (remaining.length === 0) setSyncState('synced');
  }, [lockToken, refreshPendingCount]);

  useEffect(() => {
    flushQueue();
    const timer = setInterval(flushQueue, 15000);
    return () => clearInterval(timer);
  }, [flushQueue]);

  const queueAndSyncDelivery = async (params: {
    inningsId: string;
    delivery: ComputedDelivery;
  }) => {
    await enqueueLocalDelivery({
      clientEventId: params.delivery.clientEventId,
      inningsId: params.inningsId,
      matchId,
      sequenceNumber: params.delivery.sequenceNumber,
      payload: params.delivery,
    });
    await flushQueue();
  };

  return {
    isOnline,
    pendingCount,
    syncState,
    queueAndSyncDelivery,
    flushQueue,
  };
}
