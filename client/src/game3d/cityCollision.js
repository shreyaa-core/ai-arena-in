/**
 * Fast 2D collision for the city: buildings and street furniture as outlines with a
 * height, trunks and posts as circles. Pure JS, shared by the game and the map builder.
 */
const CELL = 16;
const key = (cx, cz) => cx * 73856 + cz;

export function pointInPolygon(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  }
  return inside;
}

/** `solids`: [{ p: [x0, z0, x1, z1, ...], h }], `circles`: [{ x, z, r }], `roads`: [{ p, w, n }] */
export function createCityCollision({ solids = [], circles = [], roads = [] }) {
  const cells = new Map();
  const cell = (cx, cz) => {
    const k = key(cx, cz);
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { solids: [], edges: [], circles: [], roads: [] }));
    return c;
  };
  const eachCell = (x0, z0, x1, z1, fn) => {
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++) {
      for (let cz = Math.floor(Math.min(z0, z1) / CELL); cz <= Math.floor(Math.max(z0, z1) / CELL); cz++) fn(cx, cz);
    }
  };

  for (const s of solids) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.p.length; i += 2) {
      x0 = Math.min(x0, s.p[i]);
      x1 = Math.max(x1, s.p[i]);
      z0 = Math.min(z0, s.p[i + 1]);
      z1 = Math.max(z1, s.p[i + 1]);
      const j = (i + 2) % s.p.length;
      const e = { ax: s.p[i], az: s.p[i + 1], bx: s.p[j], bz: s.p[j + 1], h: s.h, seen: 0 };
      eachCell(e.ax, e.az, e.bx, e.bz, (cx, cz) => cell(cx, cz).edges.push(e));
    }
    eachCell(x0, z0, x1, z1, (cx, cz) => cell(cx, cz).solids.push(s));
  }
  for (const c of circles) eachCell(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, (cx, cz) => cell(cx, cz).circles.push(c));
  for (const r of roads) {
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const seg = { ax: r.p[i], az: r.p[i + 1], bx: r.p[i + 2], bz: r.p[i + 3], w: r.w, n: r.n };
      const pad = 24;
      eachCell(Math.min(seg.ax, seg.bx) - pad, Math.min(seg.az, seg.bz) - pad, Math.max(seg.ax, seg.bx) + pad, Math.max(seg.az, seg.bz) + pad, (cx, cz) =>
        cell(cx, cz).roads.push(seg),
      );
    }
  }

  const at = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  const nearest = { x: 0, z: 0, d: 0 };
  const closestOn = (x, z, e) => {
    const dx = e.bx - e.ax;
    const dz = e.bz - e.az;
    const t = Math.max(0, Math.min(1, ((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz || 1)));
    nearest.x = e.ax + dx * t;
    nearest.z = e.az + dz * t;
    nearest.d = Math.hypot(x - nearest.x, z - nearest.z);
    return nearest;
  };

  const inside = (x, z) => at(x, z)?.solids.find((s) => pointInPolygon(x, z, s.p)) || null;

  /** Moves a circle of radius `r` out of anything solid. Returns the free position. */
  function resolve(x, z, r) {
    let hit = false;
    for (let pass = 0; pass < 4; pass++) {
      const solid = inside(x, z);
      if (solid) {
        let best = { d: Infinity, x, z };
        for (let i = 0; i < solid.p.length; i += 2) {
          const j = (i + 2) % solid.p.length;
          const c = closestOn(x, z, { ax: solid.p[i], az: solid.p[i + 1], bx: solid.p[j], bz: solid.p[j + 1] });
          if (c.d < best.d) best = { d: c.d, x: c.x, z: c.z };
        }
        const len = best.d || 1;
        x = best.x + ((best.x - x) / len) * (r + 0.01);
        z = best.z + ((best.z - z) / len) * (r + 0.01);
        hit = true;
        continue;
      }
      let worst = r;
      let px = 0;
      let pz = 0;
      eachCell(x - r, z - r, x + r, z + r, (cx, cz) => {
        const c = cells.get(key(cx, cz));
        if (!c) return;
        for (const e of c.edges) {
          const q = closestOn(x, z, e);
          if (q.d < worst) {
            worst = q.d;
            px = (x - q.x) / (q.d || 1);
            pz = (z - q.z) / (q.d || 1);
          }
        }
        for (const o of c.circles) {
          const d = Math.hypot(x - o.x, z - o.z);
          if (d - o.r < worst) {
            worst = d - o.r;
            px = (x - o.x) / (d || 1);
            pz = (z - o.z) / (d || 1);
          }
        }
      });
      if (worst >= r) break;
      x += px * (r - worst + 0.001);
      z += pz * (r - worst + 0.001);
      hit = true;
    }
    return { x, z, hit };
  }

  let stamp = 0;
  /** Fraction (0..1) of the way from a to b before a wall is hit; 1 means a clear line. */
  function raycast(ax, ay, az, bx, by, bz) {
    stamp += 1;
    const dx = bx - ax;
    const dz = bz - az;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL * 0.4)));
    let best = 1;
    for (let i = 0; i <= steps; i++) {
      const t0 = i / steps;
      if (t0 - 1 / steps > best) break;
      eachCell(ax + dx * t0 - 0.5, az + dz * t0 - 0.5, ax + dx * t0 + 0.5, az + dz * t0 + 0.5, (cx, cz) => {
        const c = cells.get(key(cx, cz));
        if (!c) return;
        for (const e of c.edges) {
          if (e.seen === stamp) continue;
          e.seen = stamp;
          const ex = e.bx - e.ax;
          const ez = e.bz - e.az;
          const den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((e.ax - ax) * ez - (e.az - az) * ex) / den;
          const u = ((e.ax - ax) * dz - (e.az - az) * dx) / den;
          if (t >= 0 && t < best && u >= 0 && u <= 1 && ay + (by - ay) * t < e.h) best = t;
        }
      });
    }
    return best;
  }

  /** Closest road segment within about 24 m: { d, w, n } */
  function roadAt(x, z, namedOnly = false) {
    let best = null;
    for (const s of at(x, z)?.roads || []) {
      if (namedOnly && !s.n) continue;
      const d = closestOn(x, z, s).d - s.w / 2;
      if (!best || d < best.d) best = { d, w: s.w, n: s.n };
    }
    return best;
  }

  return { inside, resolve, raycast, roadAt };
}

/** Corners of a box turned by `rotY`, as a flat outline. */
export function boxOutline(x, z, halfX, halfZ, rotY = 0) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [
    x + a * halfX * c + b * halfZ * s,
    z - a * halfX * s + b * halfZ * c,
  ]);
}
