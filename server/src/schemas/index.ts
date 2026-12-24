/**
 * Authoritative Colyseus-ready state schemas for 10-player competitive matches.
 * Zero dependency on Express or Socket.IO.
 */

export interface Vec3State {
  x: number;
  y: number;
  z: number;
}

export type ServerGameMode =
  | "solo-survival"
  | "squad"
  | "mission"
  | "training-ground"
  | "battle-royale"
  | "ranked";

export type ServerMatchStatus = "waiting" | "countdown" | "active" | "finished";

export interface AuthoritativePlayerState {
  sessionId: string;
  userId: string | null;
  alias: string;
  squadTeam: string;
  archetype: string;
  avatarTop: string;
  weaponId: string;
  pos: Vec3State;
  vel: Vec3State;
  rotY: number;
  pitch: number;
  animState: string;
  isAiming: boolean;
  isShooting: boolean;
  isCrouched: boolean;
  hp: number;
  shield: number;
  kills: number;
  alive: boolean;
  ready: boolean;
  lastProcessedSeq: number;
  lastMoveAtMs: number;
}

export interface AuthoritativeVehicleState {
  id: string;
  kind: "suv" | "interceptor";
  pos: Vec3State;
  rotY: number;
  speed: number;
  driverSessionId: string | null;
}

export interface AuthoritativeMatchState {
  roomCode: string;
  mode: ServerGameMode;
  status: ServerMatchStatus;
  maxPlayers: number;
  zoneRadius: number;
  zoneCenter: { x: number; z: number };
  matchTimeSec: number;
  players: Map<string, AuthoritativePlayerState>;
  vehicles: Map<string, AuthoritativeVehicleState>;
}
