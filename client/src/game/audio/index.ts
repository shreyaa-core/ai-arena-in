import type { Vec3 } from "../core/types.ts";

export type AudioCue =
  | "gunshot"
  | "reload"
  | "footstep"
  | "hit_confirm"
  | "elimination"
  | "vehicle_engine"
  | "pickup";

export interface AudioEvent {
  cue: AudioCue;
  position?: Vec3;
  volume?: number;
  weaponId?: string;
}

export interface AudioSystemAdapter {
  play(event: AudioEvent): void;
  setMuted(muted: boolean): void;
  setMasterVolume(volume: number): void;
}
