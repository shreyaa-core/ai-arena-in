import type { Vec3State } from "../../src/schemas/index.ts";
import {
  SERVER_WEAPON_SPECS,
  validateAndResolveServerShot,
} from "../../src/combat/AuthoritativeCombat.ts";
import { validateMovementStep } from "../../src/simulation/index.ts";

export interface MultiplayerConfig {
  maxPlayers: number;
  minPlayersToStart: number;
  tickRateHz: number;
  reconnectGraceSec: number;
  respawnDelaySec: number;
  scoreLimit: number;
  matchDurationSec: number;
  maxMessagesPerSec: number;
}

export const DEFAULT_MULTIPLAYER_CONFIG: MultiplayerConfig = {
  maxPlayers: 10,
  minPlayersToStart: 2,
  tickRateHz: 30,
  reconnectGraceSec: 20,
  respawnDelaySec: 3.0,
  scoreLimit: 15,
  matchDurationSec: 420,
  maxMessagesPerSec: 60,
};

const NEON_DISTRICT_SPAWNS: readonly { team: "ALPHA" | "BRAVO"; pos: Vec3State }[] = [
  { team: "ALPHA", pos: { x: -34, y: 0, z: 32 } },
  { team: "BRAVO", pos: { x: 34, y: 0, z: -32 } },
  { team: "ALPHA", pos: { x: -18, y: 0, z: 36 } },
  { team: "BRAVO", pos: { x: 18, y: 0, z: -36 } },
  { team: "ALPHA", pos: { x: 0, y: 0, z: 40 } },
  { team: "BRAVO", pos: { x: 0, y: 4.2, z: -30 } },
  { team: "ALPHA", pos: { x: -34, y: 0, z: 12 } },
  { team: "BRAVO", pos: { x: 34, y: 0, z: 8 } },
  { team: "ALPHA", pos: { x: -12, y: 0, z: 16 } },
  { team: "BRAVO", pos: { x: 14, y: 0, z: -14 } },
];

export interface AuthoritativePlayer {
  sessionId: string;
  userId: string | null;
  alias: string;
  team: "ALPHA" | "BRAVO";
  pos: Vec3State;
  rotY: number;
  pitch: number;
  hp: number;
  shield: number;
  alive: boolean;
  ready: boolean;
  kills: number;
  deaths: number;
  score: number;
  equippedWeaponId: string;
  ownedWeapons: Set<string>;
  ammoInMag: number;
  isReloading: boolean;
  reloadTimerSec: number;
  lastShotAtMs: number;
  lastProcessedSeq: number;
  lastMoveAtMs: number;
  respawnTimerSec: number;
  connected: boolean;
  disconnectExpiresAtMs: number | null;
  msgWindowStartMs: number;
  msgCountInWindow: number;
}

export interface RoomSummary {
  roomCode: string;
  mode: string;
  status: "waiting" | "active" | "finished";
  playerCount: number;
  maxPlayers: number;
}

export interface MatchSnapshotPayload {
  roomCode: string;
  tick: number;
  status: "waiting" | "active" | "finished";
  matchTimeSec: number;
  winnerSessionId: string | null;
  winnerTeam: "ALPHA" | "BRAVO" | null;
  players: Array<{
    sessionId: string;
    alias: string;
    team: "ALPHA" | "BRAVO";
    pos: Vec3State;
    rotY: number;
    hp: number;
    shield: number;
    alive: boolean;
    ready: boolean;
    kills: number;
    deaths: number;
    score: number;
    weaponId: string;
    ammoInMag: number;
    isReloading: boolean;
    lastProcessedSeq: number;
    connected: boolean;
  }>;
}

/**
 * Pure TypeScript 10-player authoritative match engine.
 * Runs at a configurable fixed tick rate (default 30 Hz) and is hosted
 * inside a Colyseus Room (`ArenaMatchRoom`) or tested directly in-process.
 */
export class ArenaMatchEngine {
  readonly roomCode: string;
  readonly mode: string;
  readonly config: MultiplayerConfig;
  status: "waiting" | "active" | "finished" = "waiting";
  tick = 0;
  matchTimeSec = 0;
  winnerSessionId: string | null = null;
  winnerTeam: "ALPHA" | "BRAVO" | null = null;

  private readonly players = new Map<string, AuthoritativePlayer>();
  private readonly defaultWeapons = ["assault", "smg", "sniper", "shotgun", "pistol"];
  private readonly magSizes: Record<string, number> = {
    assault: 30,
    smg: 36,
    sniper: 5,
    shotgun: 8,
    pistol: 15,
  };

  constructor(
    roomCode: string,
    mode = "squad",
    config: Partial<MultiplayerConfig> = {},
  ) {
    this.roomCode = roomCode;
    this.mode = mode;
    this.config = { ...DEFAULT_MULTIPLAYER_CONFIG, ...config };
  }

  get playerCount(): number {
    return this.players.size;
  }

  getSummary(): RoomSummary {
    return {
      roomCode: this.roomCode,
      mode: this.mode,
      status: this.status,
      playerCount: this.players.size,
      maxPlayers: this.config.maxPlayers,
    };
  }

  private checkRateLimit(player: AuthoritativePlayer, nowMs: number): boolean {
    if (nowMs - player.msgWindowStartMs >= 1000) {
      player.msgWindowStartMs = nowMs;
      player.msgCountInWindow = 0;
    }
    player.msgCountInWindow += 1;
    return player.msgCountInWindow <= this.config.maxMessagesPerSec;
  }

  join(
    sessionId: string,
    alias: string,
    userId: string | null = null,
    nowMs = Date.now(),
  ): { ok: boolean; error?: string; player?: AuthoritativePlayer } {
    const existing = this.players.get(sessionId);
    if (existing) {
      existing.connected = true;
      existing.disconnectExpiresAtMs = null;
      return { ok: true, player: existing };
    }

    if (this.players.size >= this.config.maxPlayers) {
      return { ok: false, error: `Room full (max ${this.config.maxPlayers} players).` };
    }

    const spawnIdx = this.players.size % NEON_DISTRICT_SPAWNS.length;
    const spawn = NEON_DISTRICT_SPAWNS[spawnIdx];

    const player: AuthoritativePlayer = {
      sessionId,
      userId,
      alias: String(alias || "Operator").trim().slice(0, 24) || "Operator",
      team: spawn.team,
      pos: { ...spawn.pos },
      rotY: 0,
      pitch: 0,
      hp: 100,
      shield: 50,
      alive: true,
      ready: false,
      kills: 0,
      deaths: 0,
      score: 0,
      equippedWeaponId: "assault",
      ownedWeapons: new Set(this.defaultWeapons),
      ammoInMag: this.magSizes.assault,
      isReloading: false,
      reloadTimerSec: 0,
      lastShotAtMs: 0,
      lastProcessedSeq: 0,
      lastMoveAtMs: nowMs,
      respawnTimerSec: 0,
      connected: true,
      disconnectExpiresAtMs: null,
      msgWindowStartMs: nowMs,
      msgCountInWindow: 0,
    };

    this.players.set(sessionId, player);
    return { ok: true, player };
  }

  leave(sessionId: string): boolean {
    return this.players.delete(sessionId);
  }

  handleDisconnect(sessionId: string, nowMs = Date.now()): void {
    const p = this.players.get(sessionId);
    if (!p) return;
    p.connected = false;
    p.disconnectExpiresAtMs = nowMs + this.config.reconnectGraceSec * 1000;
  }

  reconnect(sessionId: string, nowMs = Date.now()): boolean {
    const p = this.players.get(sessionId);
    if (!p) return false;
    if (p.disconnectExpiresAtMs !== null && nowMs > p.disconnectExpiresAtMs) {
      this.players.delete(sessionId);
      return false;
    }
    p.connected = true;
    p.disconnectExpiresAtMs = null;
    return true;
  }

  setReady(sessionId: string, ready: boolean): boolean {
    const p = this.players.get(sessionId);
    if (!p) return false;
    p.ready = ready;
    return true;
  }

  startMatch(): { ok: boolean; error?: string } {
    if (this.players.size < this.config.minPlayersToStart) {
      return {
        ok: false,
        error: `Need at least ${this.config.minPlayersToStart} players to start.`,
      };
    }
    this.status = "active";
    this.matchTimeSec = 0;
    this.winnerSessionId = null;
    this.winnerTeam = null;
    return { ok: true };
  }

  handleInput(
    sessionId: string,
    seq: number,
    nextPos: Vec3State,
    rotY: number,
    pitch: number,
    nowMs = Date.now(),
  ): { accepted: boolean; reason?: string; position?: Vec3State } {
    const p = this.players.get(sessionId);
    if (!p) return { accepted: false, reason: "not_in_room" };
    if (!this.checkRateLimit(p, nowMs)) return { accepted: false, reason: "rate_limited" };
    if (!p.alive || this.status !== "active") return { accepted: false, reason: "inactive" };
    if (seq <= p.lastProcessedSeq) return { accepted: false, reason: "stale_seq" };

    const dtSec = Math.max(0.02, (nowMs - p.lastMoveAtMs) / 1000);
    const res = validateMovementStep(p.pos, nextPos, dtSec);
    p.lastMoveAtMs = nowMs;

    if (!res.accepted) {
      return { accepted: false, reason: "speed_exceeded", position: { ...p.pos } };
    }

    p.pos = res.position;
    p.rotY = Number(rotY) || 0;
    p.pitch = Number(pitch) || 0;
    p.lastProcessedSeq = seq;
    return { accepted: true, position: { ...p.pos } };
  }

  switchWeapon(sessionId: string, weaponId: string, nowMs = Date.now()): boolean {
    const p = this.players.get(sessionId);
    if (!p || !this.checkRateLimit(p, nowMs)) return false;
    if (!p.ownedWeapons.has(weaponId) || !SERVER_WEAPON_SPECS[weaponId]) return false;
    p.equippedWeaponId = weaponId;
    p.isReloading = false;
    p.reloadTimerSec = 0;
    p.ammoInMag = this.magSizes[weaponId] ?? 30;
    return true;
  }

  startReload(sessionId: string, nowMs = Date.now()): boolean {
    const p = this.players.get(sessionId);
    if (!p || !this.checkRateLimit(p, nowMs) || !p.alive || p.isReloading) return false;
    p.isReloading = true;
    p.reloadTimerSec = 1.6;
    return true;
  }

  handleShot(
    sessionId: string,
    weaponId: string,
    origin: Vec3State,
    direction: Vec3State,
    nowMs = Date.now(),
  ) {
    const shooter = this.players.get(sessionId);
    if (!shooter) {
      return { accepted: false as const, reason: "not_in_room" };
    }
    if (!this.checkRateLimit(shooter, nowMs)) {
      return { accepted: false as const, reason: "rate_limited" };
    }
    if (this.status !== "active") {
      return { accepted: false as const, reason: "match_not_active" };
    }
    if (this.mode === "training") {
      return {
        accepted: true as const,
        hit: false,
        targetSessionId: null,
        hitZone: "none" as const,
        rawDamage: 0,
        hpDamage: 0,
        shieldAbsorbed: 0,
        remainingHp: 0,
        remainingShield: 0,
        eliminated: false,
      };
    }

    const targets = Array.from(this.players.values())
      .filter((t) => t.sessionId !== sessionId && (this.mode !== "squad" || t.team !== shooter.team))
      .map((t) => ({
        sessionId: t.sessionId,
        alive: t.alive,
        position: t.pos,
        hp: t.hp,
        shield: t.shield,
      }));

    const outcome = validateAndResolveServerShot(
      shooter,
      weaponId,
      origin,
      direction,
      targets,
      nowMs,
    );

    if (outcome.accepted && outcome.hit && outcome.targetSessionId) {
      const target = this.players.get(outcome.targetSessionId);
      if (target) {
        target.hp = outcome.remainingHp;
        target.shield = outcome.remainingShield;
        if (outcome.eliminated && target.alive) {
          target.alive = false;
          target.deaths += 1;
          target.respawnTimerSec = this.config.respawnDelaySec;
          shooter.kills += 1;
          shooter.score += outcome.hitZone === "head" ? 150 : 100;

          if (shooter.kills >= this.config.scoreLimit) {
            this.finishMatch(shooter.sessionId, shooter.team);
          }
        }
      }
    }

    return outcome;
  }

  step(dtSec: number, nowMs = Date.now()): void {
    this.tick += 1;
    const dt = Math.min(0.1, Math.max(0.001, dtSec));

    if (this.status === "active") {
      this.matchTimeSec += dt;
      if (this.matchTimeSec >= this.config.matchDurationSec) {
        const sorted = Array.from(this.players.values()).sort((a, b) => b.kills - a.kills);
        const top = sorted[0];
        this.finishMatch(top?.sessionId ?? null, top?.team ?? null);
      }
    }

    for (const [id, p] of this.players.entries()) {
      // Remove players whose reconnection grace period expired
      if (!p.connected && p.disconnectExpiresAtMs !== null && nowMs > p.disconnectExpiresAtMs) {
        this.players.delete(id);
        continue;
      }

      if (p.isReloading) {
        p.reloadTimerSec -= dt;
        if (p.reloadTimerSec <= 0) {
          p.isReloading = false;
          p.reloadTimerSec = 0;
          p.ammoInMag = this.magSizes[p.equippedWeaponId] ?? 30;
        }
      }

      if (!p.alive && this.status === "active") {
        p.respawnTimerSec -= dt;
        if (p.respawnTimerSec <= 0) {
          const spawnIdx = Math.floor(Math.random() * NEON_DISTRICT_SPAWNS.length);
          p.pos = { ...NEON_DISTRICT_SPAWNS[spawnIdx].pos };
          p.hp = 100;
          p.shield = 50;
          p.alive = true;
          p.ammoInMag = this.magSizes[p.equippedWeaponId] ?? 30;
          p.isReloading = false;
          p.respawnTimerSec = 0;
        }
      }
    }
  }

  private finishMatch(winnerSessionId: string | null, winnerTeam: "ALPHA" | "BRAVO" | null): void {
    this.status = "finished";
    this.winnerSessionId = winnerSessionId;
    this.winnerTeam = winnerTeam;
  }

  getSnapshot(): MatchSnapshotPayload {
    return {
      roomCode: this.roomCode,
      tick: this.tick,
      status: this.status,
      matchTimeSec: Number(this.matchTimeSec.toFixed(2)),
      winnerSessionId: this.winnerSessionId,
      winnerTeam: this.winnerTeam,
      players: Array.from(this.players.values()).map((p) => ({
        sessionId: p.sessionId,
        alias: p.alias,
        team: p.team,
        pos: { ...p.pos },
        rotY: p.rotY,
        hp: p.hp,
        shield: p.shield,
        alive: p.alive,
        ready: p.ready,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
        weaponId: p.equippedWeaponId,
        ammoInMag: p.ammoInMag,
        isReloading: p.isReloading,
        lastProcessedSeq: p.lastProcessedSeq,
        connected: p.connected,
      })),
    };
  }
}
