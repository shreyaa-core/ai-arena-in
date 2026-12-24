import type { Vec3 } from "../core/types.ts";

export interface GroundSample {
  y: number;
  surface: "ground" | "road" | "bridge" | "ramp" | "structure";
}

export interface RaycastHit {
  point: Vec3;
  normal: Vec3;
  distance: number;
  entityId?: string;
}

export interface PhysicsWorldAdapter {
  sampleGround(x: number, z: number): GroundSample;
  raycast(origin: Vec3, direction: Vec3, maxDistance: number): RaycastHit | null;
}
