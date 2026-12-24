import type { CameraMode, GameMode, Vec3 } from "../core/types.ts";

export interface KillFeedEntry {
  id: string;
  attackerAlias: string;
  targetAlias: string;
  weaponId: string;
  timestampMs: number;
}

export interface MinimapBlip {
  id: string;
  pos: Vec3;
  kind: "self" | "ally" | "enemy" | "vehicle" | "pickup";
}

/**
 * Read-only HUD snapshot emitted at a throttled rate (e.g. 10–15 Hz)
 * so React UI never re-renders on every WebGL frame.
 */
export interface HudSnapshot {
  mode: GameMode;
  cameraMode: CameraMode;
  hp: number;
  shield: number;
  ammoInMag: number;
  reserveAmmo: number;
  activeWeaponId: string;
  isScoped: boolean;
  aliveCount: number;
  kills: number;
  zoneRadius: number;
  measuredFps: number;
  killFeed: KillFeedEntry[];
  blips: MinimapBlip[];
}
