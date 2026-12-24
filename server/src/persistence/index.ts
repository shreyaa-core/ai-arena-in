import type { ServerGameMode } from "../schemas/index.ts";

/**
 * Persistence contract mapping completed Colyseus matches to existing PostgreSQL tables
 * (`multiplayer_matches`, `leaderboards`, `reward_transactions`).
 */
export interface MatchPlayerResult {
  userId: string | null;
  alias: string;
  squadTeam: string;
  kills: number;
  placement: number;
  xpEarned: number;
  coinsEarned: number;
}

export interface MatchResultRecord {
  roomCode: string;
  mode: ServerGameMode;
  startedAtIso: string;
  endedAtIso: string;
  winnerTeam: string | null;
  players: MatchPlayerResult[];
}

export interface MatchPersistenceAdapter {
  saveCompletedMatch(record: MatchResultRecord): Promise<void>;
}
