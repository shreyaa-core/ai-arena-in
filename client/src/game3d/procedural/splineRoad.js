import * as THREE from "three";

/**
 * Default scenic spline road waypoints around the Home Universe valley,
 * sweeping smoothly past the front stepping-stone gate and outer foothills.
 */
export const HOME_SPLINE_ROAD_POINTS = [
  [-38, 17.5],
  [-22, 15.2],
  [-9, 13.8],
  [0, 13.6],
  [10.5, 14.5],
  [23, 17.5],
  [38, 22.0],
];

/**
 * Builds a centripetal Catmull-Rom road spline and densely sampled lookup polyline.
 */
export function createRoadSpline(points2D = HOME_SPLINE_ROAD_POINTS, heightFn = () => 0, yOffset = 0.045, sampleCount = 120) {
  const vecs = points2D.map(([x, z]) => new THREE.Vector3(x, heightFn(x, z) + yOffset, z));
  const curve = new THREE.CatmullRomCurve3(vecs, false, "centripetal", 0.5);
  const samples = [];
  let arcLen = 0;
  let prev = null;

  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    if (prev) arcLen += pt.distanceTo(prev);
    const sideX = -tan.z;
    const sideZ = tan.x;
    const sideLen = Math.hypot(sideX, sideZ) || 1;
    samples.push({
      t,
      x: pt.x,
      y: heightFn(pt.x, pt.z) + yOffset,
      z: pt.z,
      tx: tan.x,
      ty: tan.y,
      tz: tan.z,
      sx: sideX / sideLen,
      sz: sideZ / sideLen,
      arcLen,
    });
    prev = pt;
  }

  return { curve, samples, length: arcLen };
}

/**
 * Computes minimum horizontal distance from (x, z) to the sampled spline road.
 */
export function distanceToSplineRoad(samples, x, z) {
  let minDistSq = Infinity;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    const proj = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
    const px = a.x + dx * proj;
    const pz = a.z + dz * proj;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  return Math.sqrt(minDistSq);
}

function buildRibbonStrip(samples, halfLeft, halfRight, yLeft, yRight, uvScaleU = 1, uvScaleV = 0.25) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const lx = s.x + s.sx * halfLeft;
    const lz = s.z + s.sz * halfLeft;
    const rx = s.x + s.sx * halfRight;
    const rz = s.z + s.sz * halfRight;

    const v = s.arcLen * uvScaleV;
    pos.push(lx, s.y + yLeft, lz, rx, s.y + yRight, rz);
    nor.push(0, 1, 0, 0, 1, 0);
    uv.push(0, v, uvScaleU, v);

    if (i > 0) {
      const base = (i - 1) * 2;
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates terrain-conforming Catmull-Rom spline road geometry with asphalt deck,
 * raised stone curbs, and dashed center lane stripes.
 */
export function buildSplineRoadGeometry({
  points = HOME_SPLINE_ROAD_POINTS,
  width = 3.4,
  curbWidth = 0.28,
  segments = 110,
  heightFn = () => 0,
} = {}) {
  const { curve, samples, length } = createRoadSpline(points, heightFn, 0.04, segments);
  const half = width * 0.5;

  const road = buildRibbonStrip(samples, -half, half, 0, 0, 1, 0.28);
  const leftCurb = buildRibbonStrip(samples, -half - curbWidth, -half, 0.035, 0.055, 0.2, 0.5);
  const rightCurb = buildRibbonStrip(samples, half, half + curbWidth, 0.055, 0.035, 0.2, 0.5);

  // Dashed center line geometry along the spline
  const dashPos = [];
  const dashNor = [];
  const dashIdx = [];
  const dashHalfW = 0.065;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const cycle = a.arcLen % 4.0;
    if (cycle > 1.9) continue;

    const base = dashPos.length / 3;
    dashPos.push(
      a.x - a.sx * dashHalfW, a.y + 0.015, a.z - a.sz * dashHalfW,
      a.x + a.sx * dashHalfW, a.y + 0.015, a.z + a.sz * dashHalfW,
      b.x - b.sx * dashHalfW, b.y + 0.015, b.z - b.sz * dashHalfW,
      b.x + b.sx * dashHalfW, b.y + 0.015, b.z + b.sz * dashHalfW,
    );
    dashNor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    dashIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }

  const dashes = new THREE.BufferGeometry();
  dashes.setAttribute("position", new THREE.Float32BufferAttribute(dashPos, 3));
  dashes.setAttribute("normal", new THREE.Float32BufferAttribute(dashNor, 3));
  dashes.setIndex(dashIdx);
  dashes.computeBoundingSphere();

  return { curve, samples, length, road, leftCurb, rightCurb, dashes };
}
