import type { Vec3 } from "../core/types.ts";

export interface ZoneDefinition {
  id: string;
  name: string;
  center: { x: number; z: number };
  radius: number;
}

export interface SpawnPoint {
  id: string;
  team: "ANY" | "ALPHA" | "BRAVO";
  position: Vec3;
  rotY: number;
}

export interface MapDefinition {
  id: string;
  name: string;
  halfExtent: number;
  zones: ZoneDefinition[];
  spawns: SpawnPoint[];
  initialZoneRadius: number;
}

export * from "./NeonDistrictMap.ts";
export * from "./NeonDistrict3D.tsx";
