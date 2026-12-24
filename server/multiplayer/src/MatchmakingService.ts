import crypto from "node:crypto";
import { ArenaMatchEngine } from "./ArenaMatchEngine.ts";
import {
  type CompetitiveGameMode,
  type ScoreboardEntry,
  type VerifiedMatchResult,
  GAME_MODE_RULES,
} from "./GameModeRules.ts";

export interface QueueEntry {
  ticketId: string;
  sessionId: string;
  alias: string;
  userId: string | null;
  mode: CompetitiveGameMode;
  enqueuedAtMs: number;
  timeoutAtMs: number;
}

export interface MatchAssignment {
  ticketId: string;
  roomCode: string;
  mode: CompetitiveGameMode;
  team: "ALPHA" | "BRAVO";
}

/**
 * Server-side matchmaking queue & room lifecycle manager supporting:
 * Solo, Squad (up to 5v5), Team Deathmatch (up to 5v5), and Training.
 */
export class MatchmakingService {
  private readonly queues = new Map<CompetitiveGameMode, QueueEntry[]>();
  private readonly rooms = new Map<string, ArenaMatchEngine>();
  private readonly queueTimeoutMs: number;

  constructor(queueTimeoutMs = 30_000) {
    this.queueTimeoutMs = queueTimeoutMs;
    this.queues.set("solo", []);
    this.queues.set("squad", []);
    this.queues.set("tdm", []);
    this.queues.set("training", []);
  }

  enqueue(
    sessionId: string,
    alias: string,
    mode: CompetitiveGameMode,
    userId: string | null = null,
    nowMs = Date.now(),
  ): { ticket: QueueEntry; assignment: MatchAssignment | null } {
    this.leaveQueue(sessionId);
    const ticket: QueueEntry = {
      ticketId: crypto.randomUUID(),
      sessionId,
      alias,
      userId,
      mode,
      enqueuedAtMs: nowMs,
      timeoutAtMs: nowMs + this.queueTimeoutMs,
    };

    // Try assigning immediately into an open waiting room for this mode
    const assignment = this.tryAssignToRoom(ticket, nowMs);
    if (assignment) {
      return { ticket, assignment };
    }

    const q = this.queues.get(mode) ?? [];
    q.push(ticket);
    this.queues.set(mode, q);
    return { ticket, assignment: null };
  }

  leaveQueue(sessionId: string): boolean {
    let removed = false;
    for (const [mode, q] of this.queues.entries()) {
      const next = q.filter((e) => e.sessionId !== sessionId);
      if (next.length !== q.length) {
        removed = true;
        this.queues.set(mode, next);
      }
    }
    return removed;
  }

  getQueueSize(mode: CompetitiveGameMode): number {
    return this.queues.get(mode)?.length ?? 0;
  }

  handleDisconnect(sessionId: string, nowMs = Date.now()): void {
    this.leaveQueue(sessionId);
    for (const room of this.rooms.values()) {
      room.handleDisconnect(sessionId, nowMs);
    }
  }

  /**
   * Expires timed-out tickets from all queues.
   */
  pruneTimedOutTickets(nowMs = Date.now()): QueueEntry[] {
    const expired: QueueEntry[] = [];
    for (const [mode, q] of this.queues.entries()) {
      const keep: QueueEntry[] = [];
      for (const entry of q) {
        if (nowMs >= entry.timeoutAtMs) expired.push(entry);
        else keep.push(entry);
      }
      this.queues.set(mode, keep);
    }
    return expired;
  }

  findAvailableRoom(mode: CompetitiveGameMode): ArenaMatchEngine | null {
    const rules = GAME_MODE_RULES[mode];
    for (const room of this.rooms.values()) {
      if (
        room.mode === mode &&
        room.status === "waiting" &&
        room.playerCount < rules.maxPlayers
      ) {
        return room;
      }
    }
    return null;
  }

  private tryAssignToRoom(ticket: QueueEntry, nowMs: number): MatchAssignment | null {
    const rules = GAME_MODE_RULES[ticket.mode];
    let room = this.findAvailableRoom(ticket.mode);

    if (!room) {
      const code = crypto.randomBytes(3).toString("hex").toUpperCase();
      room = new ArenaMatchEngine(code, ticket.mode, {
        maxPlayers: rules.maxPlayers,
        minPlayersToStart: rules.minPlayersToStart,
        respawnDelaySec: rules.respawnDelaySec,
        scoreLimit: rules.killTarget,
        matchDurationSec: rules.matchDurationSec,
      });
      this.rooms.set(code, room);
    }

    const joined = room.join(ticket.sessionId, ticket.alias, ticket.userId, nowMs);
    if (!joined.ok || !joined.player) return null;

    // Balance team assignment for team-based modes (max 5 per team)
    if (rules.teamBased) {
      const snap = room.getSnapshot();
      const alphaCount = snap.players.filter(
        (p) => p.sessionId !== ticket.sessionId && p.team === "ALPHA",
      ).length;
      const bravoCount = snap.players.filter(
        (p) => p.sessionId !== ticket.sessionId && p.team === "BRAVO",
      ).length;
      joined.player.team = alphaCount <= bravoCount ? "ALPHA" : "BRAVO";
    }

    return {
      ticketId: ticket.ticketId,
      roomCode: room.roomCode,
      mode: ticket.mode,
      team: joined.player.team,
    };
  }

  getRoom(roomCode: string): ArenaMatchEngine | null {
    return this.rooms.get(roomCode.toUpperCase()) ?? null;
  }

  startIfReady(roomCode: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.status !== "waiting") return false;
    const rules = GAME_MODE_RULES[room.mode as CompetitiveGameMode];
    if (!rules || room.playerCount < rules.minPlayersToStart) return false;
    return room.startMatch().ok;
  }

  /**
   * Builds a server-verified match result ready for persistence into
   * the existing AI Arena profile and leaderboard APIs.
   */
  buildVerifiedResult(roomCode: string): VerifiedMatchResult | null {
    const room = this.getRoom(roomCode);
    if (!room) return null;
    const snap = room.getSnapshot();
    const mode = room.mode as CompetitiveGameMode;
    const rules = GAME_MODE_RULES[mode];

    const scoreboard: ScoreboardEntry[] = snap.players
      .map((p) => ({
        sessionId: p.sessionId,
        alias: p.alias,
        team: p.team,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
      }))
      .sort((a, b) => b.kills - a.kills || b.score - a.score);

    const alphaKills = scoreboard
      .filter((p) => p.team === "ALPHA")
      .reduce((acc, p) => acc + p.kills, 0);
    const bravoKills = scoreboard
      .filter((p) => p.team === "BRAVO")
      .reduce((acc, p) => acc + p.kills, 0);

    const winnerTeam = rules.teamBased
      ? alphaKills === bravoKills
        ? null
        : alphaKills > bravoKills
          ? "ALPHA"
          : "BRAVO"
      : scoreboard[0]?.team ?? null;

    return {
      roomCode: snap.roomCode,
      mode,
      winnerTeam,
      winnerSessionId: scoreboard[0]?.sessionId ?? null,
      teamScores: { ALPHA: alphaKills, BRAVO: bravoKills },
      durationSec: Math.round(snap.matchTimeSec),
      scoreboard,
      verifiedByServer: true,
      endedAtIso: new Date().toISOString(),
    };
  }
}
