import { describe, expect, it } from "vitest";
import {
  MEDKIT,
  applyMedkit,
  createInitialWorldLoot,
  createMedkitDrop,
  resolveMedkitPickup,
} from "../../client/src/game3d/combatUtils.js";
import { ARENA_SEATS, LOBBY_SEATS, SEAT_REACH, findNearestSeat } from "../../client/src/game3d/seats.js";
import { TREE_SPECIES, getTreeShape } from "../../client/src/game3d/LushTrees.jsx";

const vitals = (hp, shield = 50) => ({ hp, maxHp: 100, shield, maxShield: 50 });

describe("health kits", () => {
  it("are used at once when hurt, saved when healthy, and left when the bag is full", () => {
    expect(resolveMedkitPickup(vitals(40), 0)).toBe("use");
    expect(resolveMedkitPickup(vitals(40), MEDKIT.maxCarry)).toBe("use");
    expect(resolveMedkitPickup(vitals(100), 0)).toBe("carry");
    expect(resolveMedkitPickup(vitals(95), 1)).toBe("carry");
    expect(resolveMedkitPickup(vitals(100), MEDKIT.maxCarry)).toBe("leave");
  });

  it("never heal past the maximum", () => {
    expect(applyMedkit(vitals(30, 0))).toEqual({ hp: 70, shield: 35 });
    expect(applyMedkit(vitals(90, 40))).toEqual({ hp: 100, shield: 50 });
  });

  it("are spread over the map and dropped by every other opponent", () => {
    const kits = createInitialWorldLoot().filter((l) => l.kind === "medkit");
    expect(kits.length).toBeGreaterThanOrEqual(8);
    expect(new Set(kits.map((k) => k.id)).size).toBe(kits.length);
    const drops = [1, 2, 3].map((kills) => createMedkitDrop({ id: "e1", x: 1, z: 2 }, kills, 5).length);
    expect(drops).toEqual([1, 0, 1]);
  });
});

describe("seats", () => {
  it("are only offered within reach, nearest first", () => {
    const seat = ARENA_SEATS[0];
    expect(findNearestSeat({ x: seat.x, z: seat.z }, ARENA_SEATS).id).toBe(seat.id);
    expect(findNearestSeat({ x: 0, z: 0 }, ARENA_SEATS)).toBeNull();
  });

  it("let the player stand up beside the seat, still close enough to sit again", () => {
    for (const seat of [...ARENA_SEATS, ...LOBBY_SEATS]) {
      const d = Math.hypot(seat.exit.x - seat.x, seat.exit.z - seat.z);
      expect(d).toBeGreaterThan(0.6);
      expect(d).toBeLessThan(SEAT_REACH);
    }
  });
});

describe("trees", () => {
  it("build valid geometry about one unit tall for every species", () => {
    for (const species of TREE_SPECIES) {
      const { wood, leaves } = getTreeShape(species, 0);
      for (const geo of [wood, leaves]) {
        expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true);
        expect(geo.attributes.normal.array.every(Number.isFinite)).toBe(true);
      }
      leaves.computeBoundingBox();
      expect(leaves.boundingBox.max.y).toBeGreaterThan(0.85);
      expect(leaves.boundingBox.max.y).toBeLessThan(1.2);
    }
  });
});
