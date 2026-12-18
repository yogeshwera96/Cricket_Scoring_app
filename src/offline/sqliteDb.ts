import * as SQLite from 'expo-sqlite';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getOfflineDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  const db = await SQLite.openDatabaseAsync('inningspro_offline.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS local_matches (
      match_id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      scorer_lock_token TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS local_deliveries (
      client_event_id TEXT PRIMARY KEY,
      innings_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      retry_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS local_wagon_shots (
      client_event_id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      innings_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

export async function saveLocalMatchSnapshot(
  matchId: string,
  payload: unknown,
  lockToken?: string,
): Promise<void> {
  const db = await getOfflineDb();
  await db.runAsync(
    `INSERT INTO local_matches (match_id, payload_json, scorer_lock_token, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(match_id) DO UPDATE SET
       payload_json = excluded.payload_json,
       scorer_lock_token = COALESCE(excluded.scorer_lock_token, local_matches.scorer_lock_token),
       updated_at = excluded.updated_at`,
    matchId,
    JSON.stringify(payload),
    lockToken ?? null,
    new Date().toISOString(),
  );
}

export async function enqueueLocalDelivery(params: {
  clientEventId: string;
  inningsId: string;
  matchId: string;
  sequenceNumber: number;
  payload: unknown;
}): Promise<void> {
  const db = await getOfflineDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO local_deliveries
      (client_event_id, innings_id, match_id, sequence_number, payload_json, sync_status, retry_count, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', 0, ?)`,
    params.clientEventId,
    params.inningsId,
    params.matchId,
    params.sequenceNumber,
    JSON.stringify(params.payload),
    new Date().toISOString(),
  );
}

export async function getPendingDeliveries(matchId?: string) {
  const db = await getOfflineDb();
  const query = matchId
    ? `SELECT * FROM local_deliveries WHERE match_id = ? AND sync_status IN ('pending', 'failed') ORDER BY sequence_number ASC`
    : `SELECT * FROM local_deliveries WHERE sync_status IN ('pending', 'failed') ORDER BY created_at ASC, sequence_number ASC`;

  return matchId
    ? db.getAllAsync<LocalDeliveryRow>(query, matchId)
    : db.getAllAsync<LocalDeliveryRow>(query);
}

export async function markDeliveryStatus(
  clientEventId: string,
  status: 'pending' | 'synced' | 'conflict' | 'failed',
  errorMessage?: string | null,
): Promise<void> {
  const db = await getOfflineDb();
  await db.runAsync(
    `UPDATE local_deliveries
     SET sync_status = ?,
         retry_count = CASE WHEN ? = 'failed' THEN retry_count + 1 ELSE retry_count END,
         error_message = ?
     WHERE client_event_id = ?`,
    status,
    status,
    errorMessage ?? null,
    clientEventId,
  );
}

export interface LocalDeliveryRow {
  client_event_id: string;
  innings_id: string;
  match_id: string;
  sequence_number: number;
  payload_json: string;
  sync_status: 'pending' | 'synced' | 'conflict' | 'failed';
  retry_count: number;
  error_message: string | null;
  created_at: string;
}
