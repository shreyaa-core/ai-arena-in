import * as THREE from "three";

/** Builds the city's meshes from its outlines. Pure geometry: no textures, no React. */
export const SHOP_HEIGHT = 3.6;
const CHUNK = 280;
const BAY = 3.2;
const FLOOR = 3.3;
const TILE = 8; // bays and floors per facade texture
const SHOP_TILE = 32; // metres per shopfront texture

const WALLS = ["#E9D8B4", "#D9B384", "#C98F6B", "#E6C9A8", "#B9563F", "#F0E6D2", "#D8C27A", "#C9CFC0", "#A9C0B4", "#E3B7A0", "#BFC3C7", "#9E4A3A", "#EAD9C8", "#CDB99A"];
const AWNINGS = ["#B3261E", "#1F6F5C", "#1D4E89", "#D9822B", "#7A3E9D", "#C9A227", "#3C6E47", "#8A1C3B"];

const CREAM = new THREE.Color("#F3EBDA");
const CORNICE_RANGE = 650;

const hash = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

class Mesher {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }
  vertex(x, y, z, nx, ny, nz, u, v, c) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
    return this.pos.length / 3 - 1;
  }
  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }
  geometry() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Upright wall along a->b, facing outwards. Seen from the street, b is on the left. */
function wall(m, ax, az, bx, bz, y0, y1, u0, u1, v0, v1, c) {
  const len = Math.hypot(bx - ax, bz - az);
  const nx = (bz - az) / len;
  const nz = -(bx - ax) / len;
  const i = m.vertex(ax, y0, az, nx, 0, nz, u1, v0, c);
  m.vertex(ax, y1, az, nx, 0, nz, u1, v1, c);
  m.vertex(bx, y1, bz, nx, 0, nz, u0, v1, c);
  m.vertex(bx, y0, bz, nx, 0, nz, u0, v0, c);
  m.quad(i, i + 1, i + 2, i + 3);
}

function flatPolygon(m, p, y, scale, c) {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push(new THREE.Vector2(p[i], p[i + 1]));
  const base = m.pos.length / 3;
  for (const q of pts) m.vertex(q.x, y, q.y, 0, 1, 0, q.x / scale, q.y / scale, c);
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(pts, [])) {
    // Keep every triangle facing up, whichever way the outline runs
    const up = (pts[b].y - pts[a].y) * (pts[d].x - pts[a].x) - (pts[b].x - pts[a].x) * (pts[d].y - pts[a].y) > 0;
    m.idx.push(base + a, base + (up ? b : d), base + (up ? d : b));
  }
}

/** Flat road strip with mitred bends and rounded ends, so crossings join up. */
function ribbon(m, p, width, c, y = 0) {
  const n = p.length / 2;
  const half = width / 2;
  const dir = (i) => {
    const dx = p[i * 2 + 2] - p[i * 2];
    const dz = p[i * 2 + 3] - p[i * 2 + 1];
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  const put = (x, z) => m.vertex(x, y, z, 0, 1, 0, x / 8, z / 8, c);
  let prev = -1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = dir(Math.max(0, i - 1));
    const [bx, bz] = dir(Math.min(n - 2, i));
    let mx = -(az + bz);
    let mz = ax + bx;
    const l = Math.hypot(mx, mz) || 1;
    mx /= l;
    mz /= l;
    const k = half / Math.max(0.5, mx * -az + mz * ax);
    const x = p[i * 2];
    const z = p[i * 2 + 1];
    const left = put(x + mx * k, z + mz * k);
    put(x - mx * k, z - mz * k);
    if (prev >= 0) m.quad(prev, left, left + 1, prev + 1);
    prev = left;
    if (i === 0 || i === n - 1) {
      const [dx, dz] = i === 0 ? [-bx, -bz] : [ax, az];
      const centre = put(x, z);
      const from = Math.atan2(dz, dx) - Math.PI / 2;
      for (let s = 0; s <= 8; s++) {
        const a = from + (s / 8) * Math.PI;
        const v = put(x + Math.cos(a) * half, z + Math.sin(a) * half);
        if (s) m.idx.push(centre, v, v - 1);
      }
    }
  }
}

function buildChunks(buildings, collision) {
  const chunks = new Map();
  const color = new THREE.Color();
  const shade = new THREE.Color();
  for (const b of buildings) {
    const { p, h, glass } = b;
    const key = `${Math.floor(p[0] / CHUNK)}:${Math.floor(p[1] / CHUNK)}`;
    let c = chunks.get(key);
    if (!c) chunks.set(key, (c = { key, facade: new Mesher(), glass: new Mesher(), shop: new Mesher(), roof: new Mesher() }));
    const seed = hash(p[0], p[1]);
    color.set(glass ? "#B7CBD6" : WALLS[Math.floor(seed * WALLS.length)]).multiplyScalar(0.86 + hash(p[1], p[0]) * 0.18);
    const floors = Math.max(1, Math.round((h - SHOP_HEIGHT) / FLOOR));
    const upper = h - SHOP_HEIGHT > 1.2;
    const shopTop = upper ? SHOP_HEIGHT : h;
    const v0 = Math.floor(seed * TILE) / TILE;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      const [ax, az, bx, bz] = [p[i], p[i + 1], p[j], p[j + 1]];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const side = hash(ax + i, az);
      const su = Math.floor(side * 8) / 8;
      wall(c.shop, ax, az, bx, bz, 0, shopTop, su, su + len / SHOP_TILE, 0, shopTop / SHOP_HEIGHT, shade.set("#FFFFFF").lerp(color, 0.35));
      if (upper) {
        // Whole bays only, so no window is cut in half at a corner
        const bays = Math.max(1, Math.round(len / BAY));
        const u0 = Math.floor(side * TILE) / TILE;
        const u1 = len < 1.4 ? u0 + 0.02 : u0 + bays / TILE;
        wall(glass ? c.glass : c.facade, ax, az, bx, bz, SHOP_HEIGHT, h, u0, u1, v0, v0 + floors / TILE, color);
      }
      // Projecting cornice, so rooflines have an edge and cast a shadow
      if (upper && len > 1.4 && Math.hypot(ax, az) < CORNICE_RANGE) {
        const [ox, oz] = [((bz - az) / len) * 0.4, (-(bx - ax) / len) * 0.4];
        shade.copy(color).lerp(CREAM, 0.6);
        const r = c.roof;
        for (const [y, down] of [[h + 0.12, 1], [h - 0.38, -1]]) {
          const k = r.vertex(ax, y, az, 0, down, 0, 0, 0, shade);
          r.vertex(ax + ox, y, az + oz, 0, down, 0, 0, 0, shade);
          r.vertex(bx + ox, y, bz + oz, 0, down, 0, 0, 0, shade);
          r.vertex(bx, y, bz, 0, down, 0, 0, 0, shade);
          if (down > 0) r.quad(k, k + 3, k + 2, k + 1);
          else r.quad(k, k + 1, k + 2, k + 3);
        }
        wall(r, ax + ox, az + oz, bx + ox, bz + oz, h - 0.38, h + 0.12, 0, 0, 0, 0, shade);
      }
      // Shops open onto the street under a sloping awning
      if (len > 4 && side < 0.72 && Math.hypot(ax, az) < 900) {
        const nx = (bz - az) / len;
        const nz = -(bx - ax) / len;
        const mx = (ax + bx) / 2 + nx * 3;
        const mz = (az + bz) / 2 + nz * 3;
        if ((collision.roadAt(mx, mz)?.d ?? 99) > 5 || collision.inside(mx, mz)) continue;
        shade.set(AWNINGS[Math.floor(hash(bx, bz + i) * AWNINGS.length)]);
        const t = 0.35 / len;
        const [sx, sz, ex, ez] = [ax + (bx - ax) * t, az + (bz - az) * t, bx - (bx - ax) * t, bz - (bz - az) * t];
        const r = c.roof;
        const out = 1.25;
        const k = r.vertex(sx, 3.05, sz, nx * 0.4, 0.9, nz * 0.4, 0, 0, shade);
        r.vertex(sx + nx * out, 2.55, sz + nz * out, nx * 0.4, 0.9, nz * 0.4, 0, 0, shade);
        r.vertex(ex + nx * out, 2.55, ez + nz * out, nx * 0.4, 0.9, nz * 0.4, 0, 0, shade);
        r.vertex(ex, 3.05, ez, nx * 0.4, 0.9, nz * 0.4, 0, 0, shade);
        r.quad(k, k + 1, k + 2, k + 3);
        wall(r, sx + nx * out, sz + nz * out, ex + nx * out, ez + nz * out, 2.28, 2.55, 0, 0, 0, 0, shade.lerp(color, 0.45));
      }
    }
    flatPolygon(c.roof, p, h, 6, shade.set("#A79F92").lerp(color, 0.25));
  }
  return [...chunks.values()].map((c) => ({
    key: c.key,
    facade: c.facade.geometry(),
    glass: c.glass.geometry(),
    shop: c.shop.geometry(),
    roof: c.roof.geometry(),
  }));
}

function dashes(m, p, c) {
  let carry = 2;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = p.slice(i, i + 4);
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    let d = carry;
    for (; d + 3 < len; d += 8) {
      const [sx, sz, ex, ez] = [ax + ux * d, az + uz * d, ax + ux * (d + 3), az + uz * (d + 3)];
      const [ox, oz] = [-uz * 0.09, ux * 0.09];
      const k = m.vertex(sx + ox, 0, sz + oz, 0, 1, 0, 0, 0, c);
      m.vertex(ex + ox, 0, ez + oz, 0, 1, 0, 0, 0, c);
      m.vertex(ex - ox, 0, ez - oz, 0, 1, 0, 0, 0, c);
      m.vertex(sx - ox, 0, sz - oz, 0, 1, 0, 0, 0, c);
      m.quad(k, k + 1, k + 2, k + 3);
    }
    carry = Math.max(0.5, d - len);
  }
}

const PATH_RANK = 2; // footways and paths have no pavement of their own
const MAIN_RANK = 10;

function buildGround({ roads, areas }) {
  const white = new THREE.Color("#FFFFFF");
  const layer = (fill) => {
    const m = new Mesher();
    fill(m);
    return m.geometry();
  };
  const each = (list, fn) => (m) => list.forEach((r) => fn(m, r));
  const streets = roads.filter((r) => r.k >= PATH_RANK);
  return {
    grass: layer(each(areas.filter((a) => a.k === "park"), (m, a) => flatPolygon(m, a.p, 0, 9, white))),
    pitch: layer(each(areas.filter((a) => a.k !== "park"), (m, a) => flatPolygon(m, a.p, 0, 9, new THREE.Color(a.k === "water" ? "#2F8FB5" : "#9CCB6A")))),
    pavement: layer((m) => {
      for (const r of streets) ribbon(m, r.p, r.w + (r.k >= MAIN_RANK ? 5.4 : 2.6), white);
      for (const r of roads) if (r.k < PATH_RANK) ribbon(m, r.p, r.w, white);
    }),
    kerb: layer(each(streets, (m, r) => ribbon(m, r.p, r.w + 0.36, white))),
    road: layer(each(streets, (m, r) => ribbon(m, r.p, r.w, white))),
    lines: layer(each(roads.filter((r) => r.k >= MAIN_RANK), (m, r) => dashes(m, r.p, white))),
  };
}

const cache = new WeakMap();
/** Shared by the match and the 3D map, built once per loaded city. */
export function getCityGeometry(city) {
  if (!cache.has(city)) cache.set(city, { chunks: buildChunks(city.buildings, city.collision), ground: buildGround(city) });
  return cache.get(city);
}
