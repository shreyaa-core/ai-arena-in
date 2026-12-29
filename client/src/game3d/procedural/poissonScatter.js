/**
 * Deterministic Mulberry32 PRNG for reproducible procedural scattering.
 */
export function createSeededRng(seed = 104729) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bridson's O(N) 2D Poisson-Disc Sampling.
 * Guarantees a minimum separation `minDist` between every pair of generated points,
 * eliminating overlaps and unnatural clumping for trees, rocks, shrubs, and grass tufts.
 */
export function poissonDiskScatter({
  width = 48,
  height = 48,
  originX = -24,
  originZ = -24,
  minDist = 1.2,
  maxAttempts = 28,
  maxPoints = 4000,
  seed = 7331,
  exclude = null,
  minDistFn = null,
} = {}) {
  const rand = createSeededRng(seed);
  const cellSize = minDist / Math.SQRT2;
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));
  const grid = new Int32Array(cols * rows).fill(-1);

  const points = [];
  const active = [];

  const inBounds = (x, z) =>
    x >= originX && x < originX + width && z >= originZ && z < originZ + height;

  const gridCoord = (x, z) => [
    Math.min(cols - 1, Math.max(0, Math.floor((x - originX) / cellSize))),
    Math.min(rows - 1, Math.max(0, Math.floor((z - originZ) / cellSize))),
  ];

  const fits = (x, z, localMinDist) => {
    if (!inBounds(x, z)) return false;
    if (exclude && exclude(x, z)) return false;

    const [gx, gz] = gridCoord(x, z);
    const searchCells = Math.ceil(localMinDist / cellSize) + 1;
    const minDistSq = localMinDist * localMinDist;

    const x0 = Math.max(0, gx - searchCells);
    const x1 = Math.min(cols - 1, gx + searchCells);
    const z0 = Math.max(0, gz - searchCells);
    const z1 = Math.min(rows - 1, gz + searchCells);

    for (let cz = z0; cz <= z1; cz++) {
      const rowOffset = cz * cols;
      for (let cx = x0; cx <= x1; cx++) {
        const idx = grid[rowOffset + cx];
        if (idx === -1) continue;
        const p = points[idx];
        const dx = p.x - x;
        const dz = p.z - z;
        const reqSq = minDistFn ? Math.max(minDistSq, p.r * p.r) : minDistSq;
        if (dx * dx + dz * dz < reqSq) return false;
      }
    }
    return true;
  };

  const addPoint = (x, z, r) => {
    const idx = points.length;
    points.push({ x, z, r });
    active.push(idx);
    const [gx, gz] = gridCoord(x, z);
    grid[gz * cols + gx] = idx;
  };

  // Seed initial valid anchor (retry a few times in case origin is excluded)
  for (let attempt = 0; attempt < 48; attempt++) {
    const sx = originX + rand() * width;
    const sz = originZ + rand() * height;
    const sr = minDistFn ? Math.max(minDist, minDistFn(sx, sz)) : minDist;
    if (fits(sx, sz, sr)) {
      addPoint(sx, sz, sr);
      break;
    }
  }

  while (active.length > 0 && points.length < maxPoints) {
    const activePick = Math.floor(rand() * active.length);
    const base = points[active[activePick]];
    let found = false;

    for (let k = 0; k < maxAttempts; k++) {
      const angle = rand() * Math.PI * 2;
      const dist = base.r * (1.0 + rand());
      const nx = base.x + Math.cos(angle) * dist;
      const nz = base.z + Math.sin(angle) * dist;
      const nr = minDistFn ? Math.max(minDist, minDistFn(nx, nz)) : minDist;
      if (fits(nx, nz, nr)) {
        addPoint(nx, nz, nr);
        found = true;
        break;
      }
    }

    if (!found) {
      active[activePick] = active[active.length - 1];
      active.pop();
    }
  }

  return points;
}
