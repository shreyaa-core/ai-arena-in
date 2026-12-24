import type { Vec3 } from "../core/types.ts";

export type VfxEvent =
  | { type: "muzzle_flash"; position: Vec3; direction: Vec3; weaponId: string }
  | { type: "bullet_tracer"; start: Vec3; end: Vec3 }
  | { type: "impact_spark"; position: Vec3; normal: Vec3; hitPlayer: boolean }
  | { type: "shell_casing"; position: Vec3; velocity: Vec3 }
  | { type: "elimination_shockwave"; position: Vec3 };

export interface VfxEmitterAdapter {
  emit(event: VfxEvent): void;
}
