import { getDatabase } from '../sqlite';
import { generateLocalId } from '../../utils/idGenerator';
import { enqueueSyncItem } from './syncQueueRepository';

export type LocalGameResult = {
  id: string;
  userId: string;
  gameId?: string | null;
  gameName: string;
  score: number;
  duration?: number | null;
  playedAt: string;
  syncStatus: 'PENDING' | 'SYNCED';
  createdAt: string;
};

export type LocalCognitiveScore = {
  id: string;
  userId: string;
  score: number;
  memory?: number | null;
  attention?: number | null;
  reaction?: number | null;
  recordedAt: string;
  syncStatus: 'PENDING' | 'SYNCED';
  createdAt: string;
};

/**
 * Save a game result locally and enqueue for synchronization.
 */
export async function saveGameResultLocally(data: {
  userId: string;
  gameName: string;
  gameId?: string | null;
  score: number;
  duration?: number | null;
  playedAt?: string;
}): Promise<LocalGameResult> {
  const db = await getDatabase();
  const id = generateLocalId('gr');
  const now = new Date().toISOString();
  const playedAt = data.playedAt || now;

  await db.runAsync(
    `INSERT INTO local_game_results (id, user_id, game_id, game_name, score, duration, played_at, sync_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    id,
    data.userId,
    data.gameId || null,
    data.gameName,
    data.score,
    data.duration ?? null,
    playedAt,
    now
  );

  // Enqueue for synchronization
  await enqueueSyncItem({
    userId: data.userId,
    entityType: 'GAME_RESULT',
    entityId: id,
    operation: 'CREATE',
    payload: {
      id,
      gameId: data.gameId || null,
      gameName: data.gameName,
      score: data.score,
      duration: data.duration ?? null,
      playedAt,
    },
  });

  return {
    id,
    userId: data.userId,
    gameId: data.gameId || null,
    gameName: data.gameName,
    score: data.score,
    duration: data.duration ?? null,
    playedAt,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

/**
 * Save a cognitive score locally and enqueue for synchronization.
 */
export async function saveCognitiveScoreLocally(data: {
  userId: string;
  score: number;
  memory?: number | null;
  attention?: number | null;
  reaction?: number | null;
  recordedAt?: string;
}): Promise<LocalCognitiveScore> {
  const db = await getDatabase();
  const id = generateLocalId('cs');
  const now = new Date().toISOString();
  const recordedAt = data.recordedAt || now;

  await db.runAsync(
    `INSERT INTO local_cognitive_scores (id, user_id, score, memory, attention, reaction, recorded_at, sync_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    id,
    data.userId,
    data.score,
    data.memory ?? null,
    data.attention ?? null,
    data.reaction ?? null,
    recordedAt,
    now
  );

  // Enqueue for synchronization
  await enqueueSyncItem({
    userId: data.userId,
    entityType: 'COGNITIVE_SCORE',
    entityId: id,
    operation: 'CREATE',
    payload: {
      id,
      score: data.score,
      memory: data.memory ?? null,
      attention: data.attention ?? null,
      reaction: data.reaction ?? null,
      recordedAt,
    },
  });

  return {
    id,
    userId: data.userId,
    score: data.score,
    memory: data.memory ?? null,
    attention: data.attention ?? null,
    reaction: data.reaction ?? null,
    recordedAt,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

/**
 * Get all local game results for a user.
 */
export async function getLocalGameResults(userId: string): Promise<LocalGameResult[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync(
    `SELECT id, user_id as userId, game_id as gameId, game_name as gameName, score, duration, played_at as playedAt, sync_status as syncStatus, created_at as createdAt
     FROM local_game_results
     WHERE user_id = ?
     ORDER BY played_at DESC`,
    userId
  );
  return rows as LocalGameResult[];
}

/** Cache game results pulled from the server, preserving unsynced local rows. */
export async function upsertServerGameResults(userId: string, results: any[]): Promise<void> {
  const db = await getDatabase();
  for (const result of results) {
    if (!result?.id) continue;
    const existing = await db.getFirstAsync<{ syncStatus: string; userId: string }>(
      `SELECT sync_status as syncStatus, user_id as userId FROM local_game_results WHERE id = ?`,
      result.id,
    );
    if (existing && existing.userId !== userId) continue;
    if (existing?.syncStatus === 'PENDING') continue;

    const playedAt = result.playedAt
      ? new Date(result.playedAt).toISOString()
      : new Date().toISOString();
    const createdAt = result.createdAt
      ? new Date(result.createdAt).toISOString()
      : playedAt;
    const gameName = result.game?.name || result.gameName || result.gameId || 'Game';

    await db.runAsync(
      `INSERT INTO local_game_results (id, user_id, game_id, game_name, score, duration, played_at, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?)
       ON CONFLICT(id) DO UPDATE SET
         game_id = excluded.game_id,
         game_name = excluded.game_name,
         score = excluded.score,
         duration = excluded.duration,
         played_at = excluded.played_at,
         sync_status = 'SYNCED'`,
      result.id,
      userId,
      result.gameId ?? result.game?.id ?? null,
      String(gameName),
      Number(result.score) || 0,
      result.duration ?? null,
      playedAt,
      createdAt,
    );
  }
}

/**
 * Get all local cognitive scores for a user.
 */
export async function getLocalCognitiveScores(userId: string): Promise<LocalCognitiveScore[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync(
    `SELECT id, user_id as userId, score, memory, attention, reaction, recorded_at as recordedAt, sync_status as syncStatus, created_at as createdAt
     FROM local_cognitive_scores
     WHERE user_id = ?
     ORDER BY recorded_at DESC`,
    userId
  );
  return rows as LocalCognitiveScore[];
}

/** Cache cognitive practice scores pulled from the server. */
export async function upsertServerCognitiveScores(userId: string, scores: any[]): Promise<void> {
  const db = await getDatabase();
  for (const score of scores) {
    if (!score?.id) continue;
    const existing = await db.getFirstAsync<{ syncStatus: string; userId: string }>(
      `SELECT sync_status as syncStatus, user_id as userId FROM local_cognitive_scores WHERE id = ?`,
      score.id,
    );
    if (existing && existing.userId !== userId) continue;
    if (existing?.syncStatus === 'PENDING') continue;

    const recordedAt = score.recordedAt
      ? new Date(score.recordedAt).toISOString()
      : new Date().toISOString();
    const createdAt = score.createdAt
      ? new Date(score.createdAt).toISOString()
      : recordedAt;

    await db.runAsync(
      `INSERT INTO local_cognitive_scores (id, user_id, score, memory, attention, reaction, recorded_at, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?)
       ON CONFLICT(id) DO UPDATE SET
         score = excluded.score,
         memory = excluded.memory,
         attention = excluded.attention,
         reaction = excluded.reaction,
         recorded_at = excluded.recorded_at,
         sync_status = 'SYNCED'`,
      score.id,
      userId,
      Number(score.score) || 0,
      score.memory ?? null,
      score.attention ?? null,
      score.reaction ?? null,
      recordedAt,
      createdAt,
    );
  }
}

/**
 * Mark a local game result as SYNCED.
 */
export async function markGameResultSynced(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE local_game_results SET sync_status = 'SYNCED' WHERE id = ?`, id);
}

/**
 * Mark a local cognitive score as SYNCED.
 */
export async function markCognitiveScoreSynced(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE local_cognitive_scores SET sync_status = 'SYNCED' WHERE id = ?`, id);
}
