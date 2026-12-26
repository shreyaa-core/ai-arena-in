import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CITY, CITY_SEATS, CITY_TASKS, PLAYER_RADIUS, parseCity } from "../../client/src/game3d/city.js";
import { getCityGeometry } from "../../client/src/game3d/cityGeometry.js";
import { createCityCollision } from "../../client/src/game3d/cityCollision.js";
import { createCityLoot, evaluateWeaponShot } from "../../client/src/game3d/combatUtils.js";
import { SEAT_REACH } from "../../client/src/game3d/seats.js";

const root = path.resolve(import.meta.dirname, "../..");
const city = parseCity(JSON.parse(readFileSync(path.join(root, "client/public/data/kolkata-city.json"), "utf8")));
const server = JSON.parse(readFileSync(path.join(root, "server/config/cityMap.json"), "utf8"));
const free = ({ x, z }, r = PLAYER_RADIUS) => !city.collision.resolve(x, z, r).hit;

describe("city collision", () => {
  const block = createCityCollision({ solids: [{ p: [0, 0, 10, 0, 10, 10, 0, 10], h: 8 }], circles: [{ x: 20, z: 0, r: 1 }] });

  it("pushes people out of houses and trunks but leaves the street alone", () => {
    expect(block.resolve(5, 0.5, 0.4).z).toBeLessThan(-0.39);
    expect(block.resolve(20.5, 0, 0.4).x).toBeGreaterThan(21.39);
    expect(block.resolve(-3, 5, 0.4)).toEqual({ x: -3, z: 5, hit: false });
  });

  it("stops shots at walls, and lets them pass over the roof", () => {
    expect(block.raycast(-10, 1.5, 5, 20, 1.5, 5)).toBeCloseTo(1 / 3);
    expect(block.raycast(-10, 9, 5, 20, 9, 5)).toBe(1);
    const shot = (clearance) =>
      evaluateWeaponShot({
        weapon: { damage: 20, range: 60, spread: 0 },
        origin: { x: 5, y: 1.4, z: 20 },
        yaw: 0,
        pitch: 0,
        enemies: [{ id: "e", x: 5, y: 0.3, z: -5, alive: true }],
        clearance,
      }).hits.length;
    expect(shot(null)).toBe(1);
    expect(shot((a, b) => block.raycast(a.x, a.y, a.z, b.x, b.y, b.z))).toBe(0);
  });
});

describe("Esplanade - Park Street map", () => {
  it("holds the real district, with its streets named", () => {
    expect(city.buildings.length).toBeGreaterThan(4500);
    const names = new Set(city.roads.map((r) => r.n));
    for (const n of ["Park Street", "Chowringhee Road", "Bertram Street"]) expect(names.has(n)).toBe(true);
    expect(city.collision.roadAt(CITY.treasure.x, CITY.treasure.z, true).n).toBe(CITY.treasure.street);
  });

  it("puts everything the player needs on open ground", () => {
    const loot = createCityLoot(CITY.loot);
    expect(new Set(loot.map((l) => l.id)).size).toBe(loot.length);
    const places = { spawn: [CITY.spawn], treasure: [CITY.treasure], loot, enemies: [...CITY.enemies, ...CITY.trainingEnemies], online: server.spawns };
    for (const [kind, list] of Object.entries(places)) {
      expect(list.filter((p) => !free(p)), kind).toEqual([]);
    }
    expect(CITY.vehicles.filter((v) => !free(v, 1.15))).toEqual([]);
    expect(CITY_TASKS.filter((t) => city.collision.inside(t.pos[0], t.pos[2]))).toEqual([]);
    expect(Math.hypot(CITY.treasure.x, CITY.treasure.z)).toBeLessThan(CITY.zone.end);
  });

  it("lets the player reach every seat and stand up again", () => {
    for (const seat of CITY_SEATS) {
      const spot = city.collision.resolve(seat.exit.x, seat.exit.z, PLAYER_RADIUS);
      expect(Math.hypot(spot.x - seat.x, spot.z - seat.z), seat.id).toBeLessThan(SEAT_REACH);
      expect(free(spot), seat.id).toBe(true);
    }
  });

  it("uses the same size and safe zone online", () => {
    expect(server.playRadius).toBe(CITY.playRadius);
    expect(server.zone).toEqual(CITY.zone);
  });

  it("builds clean geometry: streets face up and walls face out", () => {
    const { chunks, ground } = getCityGeometry(city);
    const facing = (g) => {
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      let wrong = 0;
      for (let i = 0; i < g.index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => g.index.array[i + k] * 3);
        const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]);
        const v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
        const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (cross[0] * n[a] + cross[1] * n[a + 1] + cross[2] * n[a + 2] < -1e-3) wrong += 1;
      }
      return wrong / (g.index.count / 3);
    };
    for (const [name, g] of Object.entries(ground)) {
      expect(g.attributes.position.array.every(Number.isFinite), name).toBe(true);
      expect(facing(g), name).toBeLessThan(0.02);
    }
    for (const c of chunks) {
      for (const part of ["facade", "glass", "shop", "roof"]) {
        if (!c[part]) continue;
        expect(c[part].attributes.position.array.every(Number.isFinite)).toBe(true);
        if (part !== "roof") expect(facing(c[part]), `${c.key} ${part}`).toBe(0);
      }
    }
  });
});
