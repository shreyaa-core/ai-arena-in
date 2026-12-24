import type { ServerGameMode } from "../schemas/index.ts";

export interface MatchmakeRequest {
  userId: string | null;
  mode: ServerGameMode;
  region?: string;
  preferredTeam?: "ALPHA" | "BRAVO";
}

export interface MatchmakeTicket {
  ticketId: string;
  roomCode: string | null;
  mode: ServerGameMode;
  queuedAtMs: number;
  status: "queued" | "matched" | "cancelled";
}

export function pickBalancedSquadTeam(
  alphaCount: number,
  bravoCount: number,
  maxPlayers: number,
  requested?: "ALPHA" | "BRAVO",
): "ALPHA" | "BRAVO" {
  const cap = Math.ceil(maxPlayers / 2);
  if (requested === "ALPHA" && alphaCount < cap) return "ALPHA";
  if (requested === "BRAVO" && bravoCount < cap) return "BRAVO";
  return alphaCount <= bravoCount ? "ALPHA" : "BRAVO";
}
