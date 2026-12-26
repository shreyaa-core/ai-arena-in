/**
 * Turns public/data/esplanade-parkstreet.geojson (OpenStreetMap, ODbL) into the match map.
 *   node scripts/build-city-map.mjs
 * Writes the compact city, the match layout (spawns, loot, seats...) and the server's rules.
 */
import fs from "node:fs";
import path from "node:path";
import { createCityCollision, pointInPolygon, boxOutline } from "../client/src/game3d/cityCollision.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const write = (p, data, pretty) => {
  const file = path.join(root, p);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, pretty ? 2 : 0) + "\n");
  console.log(p, `${Math.round(fs.statSync(file).size / 1024)} KB`);
};

// Chowringhee Road at Lindsay Street, half-way between Esplanade and Park Street
const ORIGIN = { lon: 88.35064, lat: 22.5596 };
const M_LAT = 111320;
const M_LON = M_LAT * Math.cos((ORIGIN.lat * Math.PI) / 180);
const r1 = (v) => Math.round(v * 10) / 10;
const project = (coords) => coords.flatMap(([lon, lat]) => [r1((lon - ORIGIN.lon) * M_LON), r1(-(lat - ORIGIN.lat) * M_LAT)]);

let seed = 20261226;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const { features } = read("public/data/esplanade-parkstreet.geojson");
const ring = (f) => project(f.geometry.coordinates[0].slice(0, -1));
const area = (p) => {
  let s = 0;
  for (let i = 0; i < p.length; i += 2) s += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1];
  return s / 2;
};
const nameOf = (p) => p["name:en"] || p.name || null;

/* ---------- buildings ---------- */
const buildings = [];
for (const f of features) {
  const t = f.properties;
  if (!t.building || t.building === "roof" || f.geometry.type !== "Polygon") continue;
  let p = ring(f);
  const a = area(p);
  if (p.length < 6 || Math.abs(a) < 6) continue;
  if (a < 0) p = p.reduce((out, _, i) => (i % 2 ? out : [p[i], p[i + 1], ...out]), []);
  const size = Math.abs(a);
  const levels = parseFloat(t["building:levels"]);
  const tagged = parseFloat(t.height);
  // Few buildings have a mapped height; the rest get a plausible one for their footprint
  const guess = size < 40 ? 1 + rand() * 1.4 : size < 150 ? 2 + rand() * 2.4 : size < 600 ? 3 + rand() * 2.6 : 3.4 + rand() * 3;
  const h = Math.max(3.6, tagged > 0 ? tagged : (levels > 0 ? levels : Math.round(guess)) * 3.4 + 0.8);
  buildings.push({ h: r1(h), s: h > 26 || (size > 500 && rand() < 0.12) ? 1 : 0, p });
}

/* ---------- roads ---------- */
const WIDTH = {
  primary: 13, secondary: 11, tertiary: 8.5, secondary_link: 7, tertiary_link: 6, residential: 6, busway: 6,
  living_street: 4.6, service: 3.8, pedestrian: 5, track: 3, footway: 2, path: 1.6,
};
const RANK = ["footway", "path", "track", "service", "pedestrian", "living_street", "residential", "busway", "tertiary_link", "secondary_link", "tertiary", "secondary", "primary"];
const roads = [];
for (const f of features) {
  const t = f.properties;
  const w = WIDTH[t.highway];
  const raised = Number(t.layer || 0) !== 0 || t.tunnel === "yes" || /flyover/i.test(t.name || "");
  if (!w || raised || f.geometry.type !== "LineString") continue;
  roads.push({ k: RANK.indexOf(t.highway), w, n: nameOf(t), p: project(f.geometry.coordinates) });
}
roads.sort((a, b) => a.k - b.k);

/* ---------- open areas ---------- */
const areas = [];
for (const f of features) {
  const t = f.properties;
  if (f.geometry.type !== "Polygon" || t.building) continue;
  const kind = t.leisure === "swimming_pool" ? "water"
    : t.leisure === "pitch" || t.leisure === "stadium" ? "pitch"
    : ["park", "garden"].includes(t.leisure) || ["grass", "forest", "recreation_ground"].includes(t.landuse) ? "park"
    : null;
  if (kind) areas.push({ k: kind, p: ring(f) });
}

// The export has only the fenced lawns; the open Maidan west of Chowringhee Road is grass too
const chowringhee = roads
  .filter((r) => r.n === "Chowringhee Road")
  .flatMap((r) => r.p.flatMap((v, i) => (i % 2 ? [] : [[v, r.p[i + 1]]])))
  .sort((a, b) => a[1] - b[1])
  .filter(([, z], i, all) => i === 0 || z - all[i - 1][1] > 0);
const maidanEdge = [];
for (const [x, z] of chowringhee) {
  const last = maidanEdge[maidanEdge.length - 1];
  if (!last || z - last[1] > 25) maidanEdge.push([x, z]);
}
const [top, bottom] = [maidanEdge[0], maidanEdge[maidanEdge.length - 1]];
console.log("Maidan edge", maidanEdge.length, "points from", top, "to", bottom);
areas.unshift({ k: "park", p: [...maidanEdge, [-1250, bottom[1]], [-1250, top[1]]].flat() });

/* ---------- layout ---------- */
const PLAY_RADIUS = 1000;
const near = (p, r) => p.some((_, i) => i % 2 === 0 && Math.hypot(p[i], p[i + 1]) < r);
const solids = buildings.map(({ p, h }) => ({ p, h }));
const city = createCityCollision({ solids, roads });
const clear = (x, z, r) => !city.resolve(x, z, r).hit;
const sight = (a, b) => city.raycast(a.x, 1.2, a.z, b.x, 1.2, b.z) === 1;

const samples = [];
for (const r of roads) {
  if (r.k < RANK.indexOf("residential") || !near(r.p, PLAY_RADIUS)) continue;
  for (let i = 0; i + 3 < r.p.length; i += 2) {
    const [ax, az, bx, bz] = r.p.slice(i, i + 4);
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 2; d < len; d += 4) {
      const x = ax + ((bx - ax) * d) / len;
      const z = az + ((bz - az) * d) / len;
      samples.push({ x: r1(x), z: r1(z), dx: (bx - ax) / len, dz: (bz - az) / len, w: r.w, n: r.n, k: r.k, dist: Math.hypot(x, z) });
    }
  }
}
const taken = [];
const free = (p, gap) => taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > gap);
const shuffled = (list) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
function pick(count, { from = 0, to, gap = 8, room = 1.6, list = samples, test = () => true }) {
  const out = [];
  for (const s of shuffled(list)) {
    if (out.length === count) break;
    if (s.dist < from || s.dist > to || !free(s, gap) || !clear(s.x, s.z, room) || !test(s)) continue;
    out.push(s);
    taken.push(s);
  }
  if (out.length < count) throw new Error(`Only ${out.length} of ${count} places found within ${to} m`);
  return out;
}

// Spawns: a line of open road nearest the centre
const spawns = [];
for (const s of [...samples].sort((a, b) => a.dist - b.dist)) {
  if (spawns.length === 12) break;
  if (s.k < RANK.indexOf("secondary") || !clear(s.x, s.z, 2.5) || !free(s, 3.5)) continue;
  spawns.push(s);
  taken.push(s);
}
const spawn = spawns[0];

// Kerbside places: beside a road, off every carriageway and clear of buildings
const kerb = [];
for (const s of samples) {
  for (const side of [-1, 1]) {
    const off = s.w / 2 + 1.5;
    const nx = -s.dz * side;
    const nz = s.dx * side;
    const k = { x: r1(s.x + nx * off), z: r1(s.z + nz * off), dist: s.dist, k: s.k, n: s.n, face: Math.atan2(-nx, -nz), road: s };
    if (city.roadAt(k.x, k.z).d > 0.9 && clear(k.x, k.z, 0.9)) kerb.push(k);
  }
}
const angle = (a) => Math.round(a * 1000) / 1000;
const xz = ({ x, z }) => ({ x: r1(x), z: r1(z) });
const spots = (list) => list.map(({ x, z }) => [x, z]);

// The monument itself is not in the export, only its maidan; this is its surveyed position
const [minarX, minarZ] = project([[88.3492, 22.5629]]);
const minar = { x: minarX, z: minarZ };
if (!clear(minar.x, minar.z, 6) || (city.roadAt(minar.x, minar.z)?.d ?? 9) < 5) throw new Error("Shaheed Minar is not on open ground");
taken.push(minar);

const main = (s) => s.k >= RANK.indexOf("tertiary");
const carSpot = (s) => main(s) && sight(spawn, s);
const drivable = pick(2, { from: 9, to: 45, gap: 7, room: 3.4, test: carSpot }).concat(pick(4, { from: 90, to: 600, gap: 60, room: 3.4, test: main }));
const heading = (s) => angle(Math.atan2(s.dx, s.dz));
const vehicles = drivable.map((s, i) => ({ id: `veh-${i}`, ...xz(s), rotY: heading(s), sports: i % 2 === 1 }));

const patrols = (count, range) =>
  pick(count, { ...range, room: 1.4 }).map((a) => {
    const b = samples.find((s) => {
      const d = Math.hypot(s.x - a.x, s.z - a.z);
      return d > 13 && d < 26 && clear(s.x, s.z, 1.2) && sight(a, s);
    });
    return { ...xz(a), patrolX: (b || a).x, patrolZ: (b || a).z };
  });
const enemies = [...patrols(3, { from: 45, to: 90, gap: 26 }), ...patrols(5, { from: 90, to: 260, gap: 40 })];
const trainingEnemies = patrols(2, { from: 30, to: 60, gap: 16 });

const treasureSpot = samples
  .filter((s) => s.n === "Bertram Street" && s.dist > 90 && clear(s.x, s.z, 2.4) && free(s, 12))
  .sort((a, b) => a.dist - b.dist)[0];
taken.push(treasureSpot);

const TASK_IDS = ["crate-alpha", "tactical-jeep", "armory-station", "bunker-door", "mission-terminal", "repair-bench", "intel-vault", "upgrade-console", "extraction-pad"];
const taskSpots = pick(TASK_IDS.length, { from: 25, to: 230, gap: 20, list: kerb, room: 0.9 });
const tasks = Object.fromEntries(TASK_IDS.map((id, i) => [id, { ...xz(taskSpots[i]), street: taskSpots[i].n }]));

const openKerb = kerb.filter((k) => clear(k.x, k.z, 1.2));
const benches = pick(3, { from: 5, to: 60, gap: 6, list: openKerb, room: 1.2 })
  .concat(pick(12, { from: 60, to: 700, gap: 30, list: openKerb, room: 1.2 }))
  .map((k, i) => ({ id: `bench-${i + 1}`, ...xz(k), rotY: angle(k.face) }));
// Tea stalls: a table on the pavement with a chair at each end, facing it
const stallRoom = kerb.filter((k) => {
  const [ax, az] = [Math.cos(k.face), -Math.sin(k.face)];
  return [-2.2, -1.2, 1.2, 2.2].every((d) => clear(k.x + ax * d, k.z + az * d, 0.6));
});
const stalls = pick(2, { from: 8, to: 90, gap: 8, list: stallRoom, room: 1 })
  .concat(pick(6, { from: 90, to: 700, gap: 50, list: stallRoom, room: 1 }))
  .map((k, i) => ({ id: `stall-${i + 1}`, ...xz(k), rotY: angle(k.face) }));
const chairs = stalls.flatMap((s) =>
  [-1, 1].map((side) => ({
    id: `${s.id}-chair-${side > 0 ? "b" : "a"}`,
    x: r1(s.x + Math.cos(s.rotY) * side * 1.15),
    z: r1(s.z - Math.sin(s.rotY) * side * 1.15),
    faceYaw: angle(s.rotY - (side * Math.PI) / 2),
  })),
);

const loot = {
  weapons: spots(pick(4, { from: 12, to: 90 }).concat(pick(8, { from: 90, to: 650, gap: 30 }))),
  ammo: spots(pick(5, { from: 10, to: 110 }).concat(pick(12, { from: 110, to: 700, gap: 30 }))),
  medkits: spots(pick(5, { from: 10, to: 110 }).concat(pick(13, { from: 110, to: 700, gap: 30 }))),
};

const kerbCars = kerb.filter((k) => main(k));
const parked = pick(26, { from: 14, to: 650, gap: 14, list: kerbCars, room: 0.9, test: (k) => clear(k.road.x + (k.x - k.road.x) * 0.55, k.road.z + (k.z - k.road.z) * 0.55, 2.4) })
  .map((k, i) => ({ x: r1(k.road.x + (k.x - k.road.x) * 0.55), z: r1(k.road.z + (k.z - k.road.z) * 0.55), rotY: heading(k.road), taxi: i % 3 !== 2 }));

const spacedKerb = (list, gap, limit) => {
  const out = [];
  for (const k of list) {
    if (out.length === limit) break;
    if (out.every((o) => Math.hypot(o.x - k.x, o.z - k.z) > gap) && free(k, 2.2)) out.push(k);
  }
  return out;
};
const lamps = spacedKerb(kerb.filter(main), 26, 400).map((k) => ({ ...xz(k), rotY: angle(k.face) }));
taken.push(...lamps);
const signs = spacedKerb(shuffled(kerb.filter((k) => k.n && k.dist < 900)).sort((a, b) => a.dist - b.dist), 48, 220).map((k) => ({ ...xz(k), rotY: angle(k.face), n: k.n }));
taken.push(...signs);

/* ---------- trees: parks and tree-lined main roads ---------- */
const trees = [];
const treeGrid = new Set();
const tryTree = (x, z, gap, species) => {
  const cell = `${Math.round(x / gap)}:${Math.round(z / gap)}`;
  if (treeGrid.has(cell) || !clear(x, z, 2.4) || (city.roadAt(x, z)?.d ?? 9) < 1 || !free({ x, z }, 3) || Math.hypot(x - minar.x, z - minar.z) < 14) return;
  treeGrid.add(cell);
  trees.push([r1(x), r1(z), species, Math.round(75 + rand() * 45) / 10]);
};
const streetTrees = kerb.filter(main);
for (const k of streetTrees) if (rand() < 0.3) tryTree(k.x, k.z, 13, rand() < 0.35 ? 2 : 0);
for (const a of areas.filter((x) => x.k === "park")) {
  const xs = a.p.filter((_, i) => i % 2 === 0);
  const zs = a.p.filter((_, i) => i % 2);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  for (let i = 0; i < Math.min(500, (x1 - x0) * (z1 - z0) / 260); i++) {
    const x = x0 + rand() * (x1 - x0);
    const z = z0 + rand() * (z1 - z0);
    const edge = Math.min(...a.p.map((_, j) => (j % 2 ? 1e9 : Math.hypot(a.p[j] - x, a.p[j + 1] - z))));
    if (Math.hypot(x, z) < 1200 && pointInPolygon(x, z, a.p) && (edge < 45 || rand() < 0.25)) tryTree(x, z, 12, [0, 2, 1, 3][Math.floor(rand() * 4)]);
  }
}

/* ---------- names for the big map ---------- */
const LABELS = { "Chowringhee Road": "Chowringhee Rd", "Park Street": "Park Street", "Kolkata New market": "New Market", "Shaheed Minar Maidan": "Maidan",
  "Curzon Park": "Curzon Park", "Esplanade Mansions": "Esplanade", "Surendra Nath Banerjee Road": "S N Banerjee Rd", "Lenin Sarani": "Lenin Sarani",
  "Sudder Street": "Sudder Street", "Mayo Road": "Mayo Road", "Rafi Ahmad Kidwai Road": "R A Kidwai Rd", "Queens Mansion": "Queens Mansion", "Lok Bhavan": "Raj Bhavan" };
const labels = Object.entries(LABELS).map(([name, text]) => {
  let best = null;
  for (const f of features) {
    if (nameOf(f.properties) !== name) continue;
    const p = f.geometry.type === "Polygon" ? ring(f) : project(f.geometry.coordinates);
    const mid = Math.floor(p.length / 4) * 2;
    const c = f.geometry.type === "Polygon"
      ? [p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b) / (p.length / 2), p.filter((_, i) => i % 2).reduce((a, b) => a + b) / (p.length / 2)]
      : [p[mid], p[mid + 1]];
    if (!best || Math.hypot(...c) < Math.hypot(...best)) best = c;
  }
  if (!best) throw new Error(`No feature called ${name}`);
  return { text, x: r1(best[0]), z: r1(best[1]) };
});

const zone = { start: 760, end: 160, perSecond: 1.5 };
// Keep both names clear of the treasure, which stands between them
const label = (text) => labels.find((l) => l.text === text);
const south = chowringhee.reduce((a, b) => (Math.abs(b[1] - 330) < Math.abs(a[1] - 330) ? b : a));
Object.assign(label("Chowringhee Rd"), { x: south[0], z: south[1] });
label("New Market").x += 90;
labels.push({ text: "Shaheed Minar", ...minar });

const layout = {
  playRadius: PLAY_RADIUS, zone,
  spawn: { ...xz(spawn), rotY: heading(spawn) },
  treasure: { ...xz(treasureSpot), street: treasureSpot.n },
  enemies, trainingEnemies, vehicles, tasks, benches, stalls, chairs, loot, parked, labels, minar,
};
write("client/public/data/kolkata-city.json", {
  credit: "© OpenStreetMap contributors (ODbL)",
  buildings: buildings.map((b) => [b.h, b.s, ...b.p]),
  roads: roads.map((r) => [r.k, r.w, r.n || 0, ...r.p]),
  areas: areas.map((a) => [a.k, ...a.p]),
  trees, lamps: lamps.map((l) => [l.x, l.z, l.rotY]), signs: signs.map((s) => [s.x, s.z, s.rotY, s.n]),
});
write("client/src/game3d/cityLayout.json", layout, true);
write("server/config/cityMap.json", { playRadius: PLAY_RADIUS, zone, spawns: spawns.map(xz) }, true);
console.log({ buildings: buildings.length, roads: roads.length, areas: areas.length, trees: trees.length, lamps: lamps.length, signs: signs.length, spawn: layout.spawn, treasure: layout.treasure });
