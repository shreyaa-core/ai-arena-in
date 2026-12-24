import type { ObstacleCollider } from "../movement/index.ts";
import type { MapDefinition, SpawnPoint, ZoneDefinition } from "./index.ts";

export const NEON_DISTRICT_HALF_EXTENT = 52;

/**
 * All 7 named tactical areas of NEON DISTRICT (compact 10-player arena, 104m x 104m).
 */
export const NEON_DISTRICT_ZONES: readonly ZoneDefinition[] = [
  { id: "central-plaza", name: "Central Combat Plaza", center: { x: 0, z: 0 }, radius: 14 },
  { id: "industrial-warehouse", name: "Industrial Warehouse", center: { x: -28, z: -2 }, radius: 12 },
  { id: "residential-buildings", name: "Residential Buildings", center: { x: 28, z: -4 }, radius: 13 },
  { id: "rooftop-zone", name: "Rooftop Combat Zone", center: { x: 0, z: -28 }, radius: 14 },
  { id: "underground-passage", name: "Underground Passage", center: { x: 0, z: 20 }, radius: 12 },
  { id: "training-area", name: "Training Area", center: { x: -26, z: 26 }, radius: 11 },
  { id: "tactical-cover", name: "Tactical Cover Lanes", center: { x: 22, z: 22 }, radius: 12 },
];

/**
 * 10 balanced competitive spawn locations (5 ALPHA, 5 BRAVO).
 */
export const NEON_DISTRICT_SPAWNS: readonly SpawnPoint[] = [
  // ALPHA team (South-West & South lanes)
  { id: "a1", team: "ALPHA", position: { x: -34, y: 0, z: 32 }, rotY: 0.6 },
  { id: "a2", team: "ALPHA", position: { x: -18, y: 0, z: 36 }, rotY: 0.25 },
  { id: "a3", team: "ALPHA", position: { x: 0, y: 0, z: 40 }, rotY: 0 },
  { id: "a4", team: "ALPHA", position: { x: -34, y: 0, z: 12 }, rotY: 1.2 },
  { id: "a5", team: "ALPHA", position: { x: -12, y: 0, z: 16 }, rotY: 0.4 },
  // BRAVO team (North-East & North lanes)
  { id: "b1", team: "BRAVO", position: { x: 34, y: 0, z: -32 }, rotY: -2.4 },
  { id: "b2", team: "BRAVO", position: { x: 18, y: 0, z: -36 }, rotY: -2.8 },
  { id: "b3", team: "BRAVO", position: { x: 0, y: 4.2, z: -30 }, rotY: Math.PI },
  { id: "b4", team: "BRAVO", position: { x: 34, y: 0, z: 8 }, rotY: -1.6 },
  { id: "b5", team: "BRAVO", position: { x: 14, y: 0, z: -14 }, rotY: -2.6 },
];

/**
 * Single-source-of-truth solid colliders matching rendered walls, enterable
 * warehouse shell (leaving open east/west doorways!), residential blocks,
 * cover objects, and outer perimeter boundaries.
 */
export const NEON_DISTRICT_OBSTACLES: readonly ObstacleCollider[] = [
  // Outer perimeter boundary walls (prevent escaping playable area)
  { id: "bound-n", minX: -54, maxX: 54, minZ: -54, maxZ: -51.5, maxY: 8 },
  { id: "bound-s", minX: -54, maxX: 54, minZ: 51.5, maxZ: 54, maxY: 8 },
  { id: "bound-w", minX: -54, maxX: -51.5, minZ: -54, maxZ: 54, maxY: 8 },
  { id: "bound-e", minX: 51.5, maxX: 54, minZ: -54, maxZ: 54, maxY: 8 },

  // Enterable Industrial Warehouse shell (x: -36..-20, z: -12..8)
  // Doorway left open on east wall (z: -4..0) and south wall (x: -30..-26)
  { id: "wh-north", minX: -36, maxX: -20, minZ: -12.8, maxZ: -11.4, maxY: 6.5 },
  { id: "wh-west", minX: -36.8, maxX: -35.4, minZ: -12.8, maxZ: 8.8, maxY: 6.5 },
  { id: "wh-east-n", minX: -20.6, maxX: -19.2, minZ: -12.8, maxZ: -4.2, maxY: 6.5 },
  { id: "wh-east-s", minX: -20.6, maxX: -19.2, minZ: 0.2, maxZ: 8.8, maxY: 6.5 },
  { id: "wh-south-w", minX: -36.8, maxX: -30.2, minZ: 7.4, maxZ: 8.8, maxY: 6.5 },
  { id: "wh-south-e", minX: -25.8, maxX: -19.2, minZ: 7.4, maxZ: 8.8, maxY: 6.5 },

  // Residential buildings (East district)
  { id: "res-a", minX: 22, maxX: 34, minZ: -16, maxZ: -6, maxY: 11 },
  { id: "res-b", minX: 22, maxX: 34, minZ: 2, maxZ: 12, maxY: 9 },

  // Central plaza tactical cover barriers
  { id: "cov-c1", minX: -7.5, maxX: -4.1, minZ: -4.5, maxZ: -3.6, maxY: 1.25 },
  { id: "cov-c2", minX: 4.1, maxX: 7.5, minZ: -4.5, maxZ: -3.6, maxY: 1.25 },
  { id: "cov-c3", minX: -7.5, maxX: -4.1, minZ: 3.6, maxZ: 4.5, maxY: 1.25 },
  { id: "cov-c4", minX: 4.1, maxX: 7.5, minZ: 3.6, maxZ: 4.5, maxY: 1.25 },

  // Training area target backstop
  { id: "train-wall", minX: -35, maxX: -17, minZ: 37, maxZ: 38.4, maxY: 4.0 },

  // Tactical cover crates (east/south lane)
  { id: "cov-e1", minX: 16, maxX: 18, minZ: 18, maxZ: 20, maxY: 1.5 },
  { id: "cov-e2", minX: 25, maxX: 27.5, minZ: 22, maxZ: 24, maxY: 1.5 },
  { id: "cov-w1", minX: -14, maxX: -12, minZ: -18, maxZ: -16, maxY: 1.5 },
];

/**
 * Deterministic height sampler for NEON DISTRICT:
 * - Rooftop Combat Zone deck (north): y = 4.2m
 * - Rooftop West & East access ramps: smoothly rise from y=0 to y=4.2m
 * - Underground Passage (south): y = -2.2m
 * - Underground Passage dual access ramps: smoothly descend from y=0 to y=-2.2m
 * - All other areas: y = 0m
 */
export function sampleNeonDistrictGroundY(x: number, z: number): number {
  // Rooftop combat deck
  if (x >= -10 && x <= 10 && z >= -36 && z <= -22) {
    return 4.2;
  }
  // West ramp up to rooftop (x: -18..-10, z: -32..-26)
  if (x >= -18 && x < -10 && z >= -32 && z <= -26) {
    return ((x + 18) / 8) * 4.2;
  }
  // East stairs/ramp up to rooftop (x: 10..18, z: -32..-26)
  if (x > 10 && x <= 18 && z >= -32 && z <= -26) {
    return ((18 - x) / 8) * 4.2;
  }

  // Underground passage floor (x: -6..6, z: 16..24)
  if (x >= -6 && x <= 6 && z >= 16 && z <= 24) {
    return -2.2;
  }
  // West ramp down to underground passage (x: -13..-6, z: 17..23)
  if (x >= -13 && x < -6 && z >= 17 && z <= 23) {
    return -((x + 13) / 7) * 2.2;
  }
  // East ramp down to underground passage (x: 6..13, z: 17..23)
  if (x > 6 && x <= 13 && z >= 17 && z <= 23) {
    return -((13 - x) / 7) * 2.2;
  }

  return 0;
}

export const NEON_DISTRICT_DEFINITION: MapDefinition = {
  id: "neon-district",
  name: "NEON DISTRICT",
  halfExtent: NEON_DISTRICT_HALF_EXTENT,
  zones: [...NEON_DISTRICT_ZONES],
  spawns: [...NEON_DISTRICT_SPAWNS],
  initialZoneRadius: 48,
};

export const NEON_DISTRICT_BARRIER_INSTANCES: readonly [number, number, number, number][] = [
  [-5.8, 0.62, -4.05, 0],
  [5.8, 0.62, -4.05, 0],
  [-5.8, 0.62, 4.05, 0],
  [5.8, 0.62, 4.05, 0],
  [-15, 0.62, 6, Math.PI / 2],
  [15, 0.62, -6, Math.PI / 2],
  [-28, 0.62, 20, 0],
  [18, 0.62, 30, 0.4],
];

export const NEON_DISTRICT_CRATE_INSTANCES: readonly [number, number, number, number][] = [
  [-26, 0.75, -5, 0.12],
  [-31, 0.75, -2, -0.18],
  [17, 0.75, 19, 0.1],
  [26.2, 0.75, 23, -0.14],
  [-13, 0.75, -17, 0.2],
  [6, 4.95, -26, 0],
  [-6, 4.95, -26, 0],
  [0, -1.45, 20, 0.25],
];

export const NEON_DISTRICT_STREETLIGHT_INSTANCES: readonly [number, number, number][] = [
  [-14, 0, -14],
  [14, 0, -14],
  [-14, 0, 14],
  [14, 0, 14],
  [-38, 0, 0],
  [38, 0, 0],
];
