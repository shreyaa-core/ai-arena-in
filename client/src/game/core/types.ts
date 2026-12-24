/**
 * Core shared types for the AI Arena modular game engine.
 * Zero dependencies — all other modules may import from core/.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type GameMode =
  | "solo-survival"
  | "squad"
  | "mission"
  | "training-ground"
  | "battle-royale"
  | "ranked";

export type MatchStatus = "waiting" | "countdown" | "active" | "finished";

export type SquadTeam = "ALPHA" | "BRAVO" | `SOLO-${number}`;

export type TimeOfDayMode = "morning" | "day" | "evening" | "night";

export type CameraMode = "tps" | "fps";

export type AnimationState =
  | "idle"
  | "walk"
  | "run"
  | "sprint"
  | "walk_backward"
  | "strafe_left"
  | "strafe_right"
  | "turn"
  | "crouch"
  | "crouch_walk"
  | "jump"
  | "fall"
  | "land"
  | "aim"
  | "shoot"
  | "reload"
  | "hit"
  | "dead";

export interface InputFrame {
  seq: number;
  dt: number;
  moveX: number;
  moveZ: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  isAiming: boolean;
}

export interface PlayerSnapshot {
  id: string;
  userId: string | null;
  alias: string;
  squadTeam: SquadTeam;
  archetype: string;
  avatarTop: string;
  weaponId: string;
  pos: Vec3;
  vel: Vec3;
  rotY: number;
  pitch: number;
  animState: AnimationState;
  isAiming: boolean;
  isShooting: boolean;
  isCrouched: boolean;
  hp: number;
  shield: number;
  kills: number;
  alive: boolean;
  ready: boolean;
  lastProcessedSeq: number;
}

export interface VehicleSnapshot {
  id: string;
  kind: "suv" | "interceptor";
  pos: Vec3;
  rotY: number;
  speed: number;
  driverId: string | null;
}

export interface MatchSnapshot {
  roomCode: string;
  mode: GameMode;
  status: MatchStatus;
  maxPlayers: number;
  zoneRadius: number;
  zoneCenter: { x: number; z: number };
  matchTimeSec: number;
  players: Record<string, PlayerSnapshot>;
  vehicles: Record<string, VehicleSnapshot>;
}
