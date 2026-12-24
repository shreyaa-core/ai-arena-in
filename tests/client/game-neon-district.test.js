import { describe, expect, it } from "vitest";
import {
  NEON_DISTRICT_DEFINITION,
  NEON_DISTRICT_HALF_EXTENT,
  NEON_DISTRICT_OBSTACLES,
  NEON_DISTRICT_SPAWNS,
  NEON_DISTRICT_ZONES,
  sampleNeonDistrictGroundY,
} from "../../client/src/game/maps/NeonDistrictMap.ts";
import { resolveObstacleCollisions } from "../../client/src/game/movement/index.ts";

describe("Phase 06 NEON DISTRICT Map", () => {
  it("defines all 7 required tactical areas in a compact 10-player arena", () => {
    expect(NEON_DISTRICT_DEFINITION.name).toBe("NEON DISTRICT");
    expect(NEON_DISTRICT_HALF_EXTENT).toBe(52);
    expect(NEON_DISTRICT_ZONES.length).toBe(7);
    const ids = NEON_DISTRICT_ZONES.map((z) => z.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "central-plaza",
        "industrial-warehouse",
        "residential-buildings",
        "rooftop-zone",
        "underground-passage",
        "training-area",
        "tactical-cover",
      ]),
    );
  });

  it("provides 10 balanced competitive spawn locations (5 ALPHA, 5 BRAVO)", () => {
    expect(NEON_DISTRICT_SPAWNS.length).toBe(10);
    const alpha = NEON_DISTRICT_SPAWNS.filter((s) => s.team === "ALPHA");
    const bravo = NEON_DISTRICT_SPAWNS.filter((s) => s.team === "BRAVO");
    expect(alpha.length).toBe(5);
    expect(bravo.length).toBe(5);
    for (const sp of NEON_DISTRICT_SPAWNS) {
      expect(Math.abs(sp.position.x)).toBeLessThan(NEON_DISTRICT_HALF_EXTENT);
      expect(Math.abs(sp.position.z)).toBeLessThan(NEON_DISTRICT_HALF_EXTENT);
    }
  });

  it("supports walkable rooftop ramps and underground passage depth", () => {
    expect(sampleNeonDistrictGroundY(0, 0)).toBe(0);
    expect(sampleNeonDistrictGroundY(0, -28)).toBe(4.2);
    expect(sampleNeonDistrictGroundY(-14, -29)).toBeCloseTo(2.1, 2);
    expect(sampleNeonDistrictGroundY(14, -29)).toBeCloseTo(2.1, 2);
    expect(sampleNeonDistrictGroundY(0, 20)).toBe(-2.2);
    expect(sampleNeonDistrictGroundY(-9.5, 20)).toBeCloseTo(-1.1, 2);
    expect(sampleNeonDistrictGroundY(9.5, 20)).toBeCloseTo(-1.1, 2);
  });

  it("leaves enterable warehouse doorways unobstructed and blocks boundary escape", () => {
    // East doorway at x=-19.9, z=-2 must be clear
    const doorway = resolveObstacleCollisions(
      { x: -19.9, y: 0, z: -2 },
      { x: -1, y: 0, z: 0 },
      0.42,
      NEON_DISTRICT_OBSTACLES,
    );
    expect(doorway.pos.x).toBeCloseTo(-19.9, 4);

    // North boundary wall blocks escape past z = -51.5
    const north = resolveObstacleCollisions(
      { x: 0, y: 0, z: -51.4 },
      { x: 0, y: 0, z: -5 },
      0.42,
      NEON_DISTRICT_OBSTACLES,
    );
    expect(north.pos.z).toBeGreaterThan(-51.4);
  });
});
