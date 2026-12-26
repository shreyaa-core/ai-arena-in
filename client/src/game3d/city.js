import layout from "./cityLayout.json";
import { boxOutline, createCityCollision } from "./cityCollision.js";
import { benchSeats, chairSeat } from "./seats.js";
import { WORLD_TASKS } from "./worldTasks.js";

/**
 * The match map: Esplanade to Park Street, Kolkata, from OpenStreetMap.
 * Built by scripts/build-city-map.mjs. One unit is one metre, north is -z.
 */
export const CITY = layout;
export const CITY_CREDIT = "© OpenStreetMap contributors";
export const CITY_SEATS = [...layout.benches.flatMap(benchSeats), ...layout.chairs.map(chairSeat)];
export const CITY_TASKS = WORLD_TASKS.map((t) => ({ ...t, pos: [layout.tasks[t.id].x, 0.48, layout.tasks[t.id].z] }));
export const PLAYER_RADIUS = 0.42;

/** Turns the compact JSON into named fields and builds its collision. */
export function parseCity(raw) {
  const buildings = raw.buildings.map(([h, glass, ...p]) => ({ h, glass: glass === 1, p }));
  const roads = raw.roads.map(([k, w, n, ...p]) => ({ k, w, n: n || null, p }));
  const areas = raw.areas.map(([k, ...p]) => ({ k, p }));
  const trees = raw.trees.map(([x, z, s, height]) => ({ x, z, s, height, rotY: (x * 7.3 + z * 3.1) % 6.28 }));
  const props = [
    ...layout.parked.map((c) => ({ p: boxOutline(c.x, c.z, 0.85, 2.15, c.rotY), h: 1.35 })),
    ...layout.stalls.map((s) => ({ p: boxOutline(s.x, s.z, 0.5, 0.42, s.rotY), h: 1 })),
    ...layout.benches.map((b) => ({ p: boxOutline(b.x, b.z, 0.95, 0.3, b.rotY), h: 0.9 })),
  ];
  const collision = createCityCollision({
    solids: [...buildings, ...props],
    circles: [
      ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.3 })),
      ...raw.lamps.map(([x, z]) => ({ x, z, r: 0.12 })),
      ...raw.signs.map(([x, z]) => ({ x, z, r: 0.06 })),
      { ...layout.minar, r: 4.4 },
    ],
    roads,
  });
  return { buildings, roads, areas, trees, lamps: raw.lamps, signs: raw.signs, collision };
}

let pending = null;
export function loadCity() {
  pending ||= fetch(`${import.meta.env.BASE_URL}data/kolkata-city.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`City map failed to load (${res.status})`);
      return res.json();
    })
    .then(parseCity)
    .catch((err) => {
      pending = null;
      throw err;
    });
  return pending;
}
