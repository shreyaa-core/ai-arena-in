import type { GameMode, InputFrame, MatchSnapshot, PlayerSnapshot } from "../core/types.ts";
import type { ShotIntent } from "../combat/index.ts";

export type ConnectionState = "disconnected" | "connecting" | "connected" | "reconnecting";

export interface JoinMatchOptions {
  mode: GameMode;
  token: string | null;
  alias: string;
  archetype: string;
  avatarTop: string;
  weaponId: string;
}

/**
 * Transport-agnostic multiplayer contract implemented by Colyseus (competitive)
 * or legacy Socket.IO (fallback during migration).
 */
export interface MultiplayerTransport {
  readonly kind: "colyseus" | "socketio";
  getConnectionState(): ConnectionState;
  joinOrCreate(options: JoinMatchOptions): Promise<MatchSnapshot>;
  sendInput(input: InputFrame): void;
  sendShot(intent: ShotIntent): void;
  sendReload(weaponId: string): void;
  sendReady(ready: boolean): void;
  sendChat(message: string): void;
  onStateChange(handler: (snapshot: MatchSnapshot) => void): () => void;
  disconnect(): Promise<void>;
}

export interface TimedPlayerSnapshot {
  timestampMs: number;
  snapshot: PlayerSnapshot;
}

/**
 * Timestamped snapshot buffer for smooth remote entity interpolation.
 */
export class SnapshotBuffer {
  private readonly samples: TimedPlayerSnapshot[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 32) {
    this.maxSamples = maxSamples;
  }

  push(timestampMs: number, snapshot: PlayerSnapshot): void {
    this.samples.push({ timestampMs, snapshot });
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getInterpolationPair(renderTimeMs: number): [TimedPlayerSnapshot, TimedPlayerSnapshot] | null {
    if (this.samples.length < 2) return null;
    for (let i = this.samples.length - 2; i >= 0; i--) {
      const a = this.samples[i];
      const b = this.samples[i + 1];
      if (a.timestampMs <= renderTimeMs && renderTimeMs <= b.timestampMs) {
        return [a, b];
      }
    }
    const last = this.samples[this.samples.length - 1];
    return [this.samples[this.samples.length - 2], last];
  }

  clear(): void {
    this.samples.length = 0;
  }
}

export * from "./Reconciliation.ts";
export * from "./LatencyMonitor.ts";
export * from "./GameModes.ts";
export * from "./MatchLaunchOrchestrator.ts";
