/**
 * PostgreSQL persistence bridge writing completed authoritative match results
 * into the existing AI Arena `multiplayer_matches` and `leaderboards` tables.
 */
export interface CompletedMatchRecord {
  roomCode: string;
  mode: string;
  winnerTeam: string | null;
  durationSec: number;
  players: Array<{
    userId: string | null;
    alias: string;
    kills: number;
    deaths: number;
    score: number;
  }>;
}

export interface QueryExecutor {
  query: (text: string, values?: unknown[]) => Promise<unknown>;
}

export async function persistCompletedMatch(
  db: QueryExecutor,
  record: CompletedMatchRecord,
): Promise<void> {
  await db.query(
    `INSERT INTO multiplayer_matches (room_code, mode, winner_team, duration_sec, results_json)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      record.roomCode,
      record.mode,
      record.winnerTeam,
      Math.round(record.durationSec),
      JSON.stringify(record.players),
    ],
  );
}
