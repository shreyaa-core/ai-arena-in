import type { ServerGameMode } from "../schemas/index.ts";

export interface MatchRoomConfig {
  maxPlayers: number;
  minPlayersToStart: number;
  mode: ServerGameMode;
  isPrivate: boolean;
  tickRateHz: number;
  reconnectGraceSec: number;
}

export const DEFAULT_MATCH_ROOM_CONFIG: MatchRoomConfig = {
  maxPlayers: 10,
  minPlayersToStart: 2,
  mode: "solo-survival",
  isPrivate: false,
  tickRateHz: 20,
  reconnectGraceSec: 20,
};

export interface RoomLifecycleHooks {
  onCreate(config: MatchRoomConfig): void;
  onJoin(sessionId: string, options: Record<string, unknown>): Promise<void> | void;
  onLeave(sessionId: string, consented: boolean): Promise<void> | void;
  onDispose(): Promise<void> | void;
}
