import * as THREE from "three";

const PERM_BASE = new Uint8Array(256);
for (let i = 0; i < 256; i++) PERM_BASE[i] = i;

function buildPermutation(seed = 1337) {
  const p = new Uint8Array(512);
  const base = new Uint8Array(PERM_BASE);
  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  return p;
}

const DEFAULT_PERM = buildPermutation(1337);

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + t * (b - a);
}

function grad2(hash, x, y) {
  switch (hash & 7) {
    case 0: return x + y;
    case 1: return -x + y;
    case 2: return x - y;
    case 3: return -x - y;
    case 4: return x;
    case 5: return -x;
    case 6: return y;
    default: return -y;
  }
}

function grad3(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/**
 * Deterministic 2D & 3D Improved Gradient Perlin Noise generator with fBM & ridged modes.
 */
export function createPerlinNoise(seed = 1337) {
  const perm = seed === 1337 ? DEFAULT_PERM : buildPermutation(seed);

  function perlin2(x, y) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);

    const u = fade(xf);
    const v = fade(yf);

    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];

    const x1 = lerp(grad2(aa, xf, yf), grad2(ba, xf - 1, yf), u);
    const x2 = lerp(grad2(ab, xf, yf - 1), grad2(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v) * 0.7071;
  }

  function perlin3(x, y, z) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const zi = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);

    const u = fade(xf);
    const v = fade(yf);
    const w = fade(zf);

    const A = perm[xi] + yi;
    const AA = perm[A] + zi;
    const AB = perm[A + 1] + zi;
    const B = perm[xi + 1] + yi;
    const BA = perm[B] + zi;
    const BB = perm[B + 1] + zi;

    const x1 = lerp(grad3(perm[AA], xf, yf, zf), grad3(perm[BA], xf - 1, yf, zf), u);
    const x2 = lerp(grad3(perm[AB], xf, yf - 1, zf), grad3(perm[BB], xf - 1, yf - 1, zf), u);
    const y1 = lerp(x1, x2, v);

    const x3 = lerp(grad3(perm[AA + 1], xf, yf, zf - 1), grad3(perm[BA + 1], xf - 1, yf, zf - 1), u);
    const x4 = lerp(grad3(perm[AB + 1], xf, yf - 1, zf - 1), grad3(perm[BB + 1], xf - 1, yf - 1, zf - 1), u);
    const y2 = lerp(x3, x4, v);

    return lerp(y1, y2, w);
  }

  function fbm2(x, y, { octaves = 4, lacunarity = 2.0, gain = 0.5 } = {}) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += perlin2(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function fbm3(x, y, z, { octaves = 4, lacunarity = 2.0, gain = 0.5 } = {}) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += perlin3(x * freq, y * freq, z * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function ridged2(x, y, { octaves = 4, lacunarity = 2.05, gain = 0.52 } = {}) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let weight = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      let signal = 1.0 - Math.abs(perlin2(x * freq, y * freq));
      signal *= signal * weight;
      weight = Math.min(1.0, Math.max(0.0, signal * 1.8));
      sum += signal * amp;
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return norm > 0 ? sum / norm : 0;
  }

  return { perlin2, perlin3, fbm2, fbm3, ridged2 };
}

const DEFAULT_NOISE = createPerlinNoise(4219);
export const perlin2 = DEFAULT_NOISE.perlin2;
export const perlin3 = DEFAULT_NOISE.perlin3;
export const fbm2 = DEFAULT_NOISE.fbm2;
export const fbm3 = DEFAULT_NOISE.fbm3;
export const ridged2 = DEFAULT_NOISE.ridged2;

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes organic Perlin valley terrain elevation for the Home Universe.
 * Keeps the build plot, stepping-stone path, and pond basin cleanly level while
 * forming gentle walkable knolls across the meadow and dramatic ridges on the horizon.
 */
export function sampleHomeTerrainHeight(x, z) {
  const plotDist = Math.max(Math.abs(x) - 6.0, Math.abs(z) - 6.0);
  const plotMask = smoothstep(0.4, 4.2, plotDist);

  const pondDist = Math.hypot(x - 10.5, z - 4.5);
  const pondMask = smoothstep(4.6, 8.2, pondDist);

  const pathMask =
    z >= -1.0 && z <= 14.5
      ? smoothstep(1.6, 4.4, Math.abs(x))
      : 1.0;

  // Inner meadow: subtle walkable Perlin undulations (0 .. 0.85 m)
  const meadowWave =
    (fbm2(x * 0.055 + 3.1, z * 0.055 - 1.7, { octaves: 3 }) * 0.5 + 0.5) * 0.85;

  // Outer valley mountains beyond r = 23 m
  const radial = Math.hypot(x, z);
  const mountainMask = smoothstep(22.0, 56.0, radial);
  const ridge = ridged2(x * 0.022 - 4.5, z * 0.022 + 2.3, { octaves: 4 });
  const macro = fbm2(x * 0.016 + 7.2, z * 0.016 - 5.1, { octaves: 4 }) * 0.5 + 0.5;
  const mountainHeight = (ridge * 11.5 + macro * 6.5) * mountainMask;

  const flatMask = plotMask * pondMask * pathMask;
  return (meadowWave + mountainHeight) * flatMask - 0.02;
}

/**
 * Central-difference terrain normal at (x, z) for ground alignment and slope splatting.
 */
export function sampleTerrainNormal(x, z, heightFn = sampleHomeTerrainHeight, eps = 0.35, target = new THREE.Vector3()) {
  const hL = heightFn(x - eps, z);
  const hR = heightFn(x + eps, z);
  const hD = heightFn(x, z - eps);
  const hU = heightFn(x, z + eps);
  return target.set(hL - hR, 2 * eps, hD - hU).normalize();
}

/**
 * Builds a displaced XZ terrain PlaneGeometry (already rotated into XZ world space)
 * using any deterministic height function.
 */
export function buildPerlinTerrainGeometry({
  size = 150,
  segments = 112,
  heightFn = sampleHomeTerrainHeight,
} = {}) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightFn(x, z));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
