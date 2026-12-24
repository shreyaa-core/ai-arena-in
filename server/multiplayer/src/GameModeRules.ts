export type CompetitiveGameMode = "solo" | "squad" | "tdm" | "training";

export interface GameModeRuleSet {
  id: CompetitiveGameMode;
  label: string;
  maxPlayers: number;
  minPlayersToStart: number;
  teamBased: boolean;
  maxTeamSize: number;
  competitiveDamage: boolean;
  allowRespawn: boolean;
  respawnDelaySec: number;
  killTarget: number;
  matchDurationSec: number;
  description: string;
}

export const GAME_MODE_RULES: Record<CompetitiveGameMode, GameModeRuleSet> = {
  solo: {
    id: "solo",
    label: "Solo",
    maxPlayers: 10,
    minPlayersToStart: 2,
    teamBased: false,
    maxTeamSize: 1,
    competitiveDamage: true,
    allowRespawn: false,
    respawnDelaySec: 0,
    killTarget: 9,
    matchDurationSec: 360,
    description: "Every operator for themselves. Individual score and elimination.",
  },
  squad: {
    id: "squad",
    label: "Squad",
    maxPlayers: 10,
    minPlayersToStart: 2,
    teamBased: true,
    maxTeamSize: 5,
    competitiveDamage: true,
    allowRespawn: true,
    respawnDelaySec: 4.0,
    killTarget: 25,
    matchDurationSec: 480,
    description: "Two squads of up to 5 players competing with team scoring.",
  },
  tdm: {
    id: "tdm",
    label: "Team Deathmatch",
    maxPlayers: 10,
    minPlayersToStart: 2,
    teamBased: true,
    maxTeamSize: 5,
    competitiveDamage: true,
    allowRespawn: true,
    respawnDelaySec: 2.5,
    killTarget: 30,
    matchDurationSec: 420,
    description: "Fast-paced team combat to the kill target with instant respawns.",
  },
  training: {
    id: "training",
    label: "Training",
    maxPlayers: 10,
    minPlayersToStart: 1,
    teamBased: false,
    maxTeamSize: 10,
    competitiveDamage: false,
    allowRespawn: true,
    respawnDelaySec: 1.0,
    killTarget: 999,
    matchDurationSec: 1800,
    description: "No competitive damage. Practice movement, aiming, and weapons.",
  },
};

export interface ScoreboardEntry {
  sessionId: string;
  alias: string;
  team: "ALPHA" | "BRAVO";
  kills: number;
  deaths: number;
  score: number;
}

export interface VerifiedMatchResult {
  roomCode: string;
  mode: CompetitiveGameMode;
  winnerTeam: "ALPHA" | "BRAVO" | null;
  winnerSessionId: string | null;
  teamScores: { ALPHA: number; BRAVO: number };
  durationSec: number;
  scoreboard: ScoreboardEntry[];
  verifiedByServer: true;
  endedAtIso: string;
}
