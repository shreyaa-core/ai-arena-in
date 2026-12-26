import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Leafy trees grown in code: a bent trunk with real branches, and a crown of a
 * few hundred leaf sprays. All trees of one species and shape share two draw calls.
 * Geometry is built one unit tall and scaled per tree.
 */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPECIES = {
  oak: { bark: ["#4A3424", "#7A5A3E"], dark: "#23491A", light: "#8FBF45" },
  birch: { bark: ["#D9D6CC", "#F4F1E8"], dark: "#4C7A25", light: "#D3DC58" },
  gulmohar: { bark: ["#5A4232", "#8A6A50"], dark: "#2F5F22", light: "#7FB040", bloom: ["#E8431F", "#FF8A2B"] },
  willow: { bark: ["#4F3D2A", "#7C6244"], dark: "#3A6620", light: "#98BE4A" },
  pine: { bark: ["#3F2C1F", "#6B4A32"], dark: "#0B2A1A", light: "#377A33" },
};
export const TREE_SPECIES = Object.keys(SPECIES);

/* ---------- leaf textures ---------- */

const texCache = {};

function leafTexture(kind) {
  if (kind in texCache) return texCache[kind];
  texCache[kind] = null;
  if (typeof document === "undefined") return null;
  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return null;
  const r = rng(kind === "leaf" ? 7 : 19);

  if (kind === "leaf") {
    for (let i = 0; i < 46; i++) {
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * S * 0.37;
      const len = S * (0.12 + r() * 0.07);
      const v = Math.round(150 + (i / 46) * 90 + r() * 15);
      c.save();
      c.translate(S / 2 + Math.cos(ang) * rad, S / 2 + Math.sin(ang) * rad);
      c.rotate(ang + (r() - 0.5) * 1.5);
      c.fillStyle = `rgb(${v},${v},${Math.round(v * 0.92)})`;
      c.beginPath();
      c.moveTo(-len * 0.5, 0);
      c.quadraticCurveTo(0, -len * 0.5, len * 0.62, 0);
      c.quadraticCurveTo(0, len * 0.5, -len * 0.5, 0);
      c.fill();
      c.strokeStyle = "rgba(90,95,70,0.5)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-len * 0.45, 0);
      c.lineTo(len * 0.5, 0);
      c.stroke();
      c.restore();
    }
  } else {
    // A frond: stem along +u with needles sweeping towards the tip
    c.lineCap = "round";
    c.strokeStyle = "rgb(120,105,85)";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, S / 2);
    c.lineTo(S * 0.95, S / 2);
    c.stroke();
    for (let i = 0; i < 150; i++) {
      const u = i / 150;
      const reach = S * 0.44 * Math.sin(Math.PI * (0.16 + u * 0.8)) * (0.75 + r() * 0.3);
      const side = i % 2 ? 1 : -1;
      const v = Math.round(165 + r() * 90);
      c.strokeStyle = `rgb(${v},${v},${v})`;
      c.lineWidth = 4.2;
      c.beginPath();
      c.moveTo(u * S * 0.94, S / 2);
      c.lineTo(u * S * 0.94 + reach * 0.55, S / 2 + side * reach);
      c.stroke();
    }
  }

  // Give see-through pixels a leaf-like colour, otherwise distant leaves get dark outlines
  const img = c.getImageData(0, 0, S, S);
  const data = new Uint8Array(img.data);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) {
      data[i] = data[i + 1] = data[i + 2] = 200;
      data[i + 3] = 0;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  texCache[kind] = tex;
  return tex;
}

/* ---------- geometry ---------- */

const UP = new THREE.Vector3(0, 1, 0);

/** Tapered limb through `points`, ring by ring, with bark shading baked in. */
function limb(points, r0, r1, sides, bark, rand, banded = false) {
  const curve = new THREE.CatmullRomCurve3(points);
  const rings = points.length * 3;
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const n = new THREE.Vector3();
  const a = new THREE.Color(bark[0]);
  const b = new THREE.Color(bark[1]);
  const mix = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    curve.getPoint(t, p);
    curve.getTangent(t, tan);
    side.crossVectors(Math.abs(tan.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP, tan).normalize();
    fwd.crossVectors(tan, side).normalize();
    const band = banded && i % 3 === 1;
    for (let j = 0; j <= sides; j++) {
      const ang = ((j % sides) / sides) * Math.PI * 2;
      n.copy(side).multiplyScalar(Math.cos(ang)).addScaledVector(fwd, Math.sin(ang));
      const ridge = 1 + ((j % sides) % 2 ? 0.1 : -0.06);
      const rad = THREE.MathUtils.lerp(r0, r1, Math.pow(t, 0.8)) * ridge;
      pos.push(p.x + n.x * rad, p.y + n.y * rad, p.z + n.z * rad);
      nor.push(n.x, n.y, n.z);
      mix.copy(a).lerp(b, (j % 2) * 0.6 + rand() * 0.4);
      if (band && rand() > 0.4) mix.multiplyScalar(0.22);
      col.push(mix.r, mix.g, mix.b);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const q = i * row + j;
      idx.push(q, q + 1, q + row, q + 1, q + row + 1, q + row);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function leafBuilder() {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  return {
    /** Quad from centre `o`, half-axes `u` and `v`, lit as if facing `n`. */
    quad(o, u, v, n, color) {
      const base = pos.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(o.x + u.x * su + v.x * sv, o.y + u.y * su + v.y * sv, o.z + u.z * su + v.z * sv);
        nor.push(n.x, n.y, n.z);
        uv.push((su + 1) / 2, (sv + 1) / 2);
        col.push(color.r, color.g, color.b);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    },
    build() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      return geo;
    },
  };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function buildPine(spec, rand) {
  const leaves = leafBuilder();
  const dark = new THREE.Color(spec.dark);
  const light = new THREE.Color(spec.light);
  const wood = limb([V(0, -0.02, 0), V(0.006, 0.4, 0.004), V(0, 0.97, 0)], 0.03, 0.004, 8, spec.bark, rand);
  const tiers = 15;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.17 + Math.pow(t, 0.92) * 0.78;
    const reach = 0.25 * Math.pow(1 - t, 0.85) + 0.028;
    const count = Math.round(THREE.MathUtils.lerp(11, 5, t));
    for (let b = 0; b < count; b++) {
      const ang = (b / count) * Math.PI * 2 + i * 0.7 + (rand() - 0.5) * 0.35;
      const len = reach * (0.82 + rand() * 0.32);
      const droop = THREE.MathUtils.lerp(0.42, -0.35, t) + (rand() - 0.5) * 0.16;
      const out = V(Math.cos(ang), -droop, Math.sin(ang)).normalize();
      const side = V(-Math.sin(ang), 0, Math.cos(ang));
      const mid = V(0, y, 0).addScaledVector(out, len * 0.5);
      const n = V(out.x * 0.75, 0.75, out.z * 0.75).normalize();
      const color = dark.clone().lerp(light, 0.18 + t * 0.42 + rand() * 0.34);
      const width = len * 0.42 + 0.016;
      leaves.quad(mid, out.clone().multiplyScalar(len * 0.5), side.clone().multiplyScalar(width), n, color);
      // Second, tilted spray gives the bough thickness when seen from the side
      const tilt = side.clone().multiplyScalar(0.45).addScaledVector(UP, 0.8).normalize();
      leaves.quad(mid, out.clone().multiplyScalar(len * 0.48), tilt.multiplyScalar(width * 0.62), n, color.clone().multiplyScalar(0.86));
    }
  }
  return { wood, leaves: leaves.build(), tex: "frond" };
}

const CROWNS = {
  oak: { fork: 0.36, trunk: 0.036, lean: 0.03, blobs: 8, spread: 0.23, y: [0.5, 0.82], r: [0.15, 0.2], cards: 38, size: 0.085 },
  birch: { fork: 0.42, trunk: 0.02, lean: 0.045, blobs: 7, spread: 0.12, y: [0.42, 0.88], r: [0.1, 0.14], cards: 36, size: 0.062 },
  gulmohar: { fork: 0.38, trunk: 0.032, lean: 0.05, blobs: 9, spread: 0.36, y: [0.66, 0.82], r: [0.15, 0.19], cards: 36, size: 0.085, flat: 0.62 },
};

function buildBroadleaf(name, spec, rand) {
  const k = CROWNS[name];
  const leaves = leafBuilder();
  const dark = new THREE.Color(spec.dark);
  const light = new THREE.Color(spec.light);
  const fork = V((rand() - 0.5) * k.lean, k.fork, (rand() - 0.5) * k.lean);
  const banded = name === "birch";
  const parts = [
    limb([V(0, -0.02, 0), V(k.lean * 0.5, k.fork * 0.5, -k.lean * 0.3), fork, V(0, k.y[1] - 0.04, 0)], k.trunk * 1.25, k.trunk * 0.3, 9, spec.bark, rand, banded),
  ];
  const mid = V(0, (k.y[0] + k.y[1]) / 2, 0);
  const flat = k.flat || 0.85;
  const blobs = [];
  for (let i = 0; i < k.blobs; i++) {
    const top = i === 0;
    const ang = (i / (k.blobs - 1)) * Math.PI * 2 + rand() * 0.5;
    const t = top ? 1 : rand() * 0.75;
    const out = top ? 0 : k.spread * (0.75 + rand() * 0.35) * (1 - t * 0.3);
    const c = V(Math.cos(ang) * out, THREE.MathUtils.lerp(k.y[0], k.y[1], t), Math.sin(ang) * out);
    blobs.push({ c, r: THREE.MathUtils.lerp(k.r[0], k.r[1], rand()) });
    if (!top) {
      const elbow = fork.clone().lerp(c, 0.5).add(V(0, -0.03, 0));
      parts.push(limb([fork.clone().add(V(0, -0.02, 0)), elbow, c], k.trunk * 0.55, k.trunk * 0.12, 5, spec.bark, rand, banded));
    }
  }
  const lowest = Math.min(...blobs.map((b) => b.c.y - b.r * flat));
  const highest = Math.max(...blobs.map((b) => b.c.y + b.r * flat));
  for (const { c, r } of blobs) {
    for (let i = 0; i < k.cards; i++) {
      // Even spread over the sphere, pulled slightly inwards for depth
      const yy = 1 - (2 * (i + 0.5)) / k.cards;
      const ang = i * 2.39996 + rand() * 0.6;
      const flatR = Math.sqrt(1 - yy * yy);
      const d = V(Math.cos(ang) * flatR, yy, Math.sin(ang) * flatR);
      const depth = 0.62 + rand() * 0.4;
      const p = c.clone().add(V(d.x * r * depth, d.y * r * depth * flat, d.z * r * depth));
      const face = d.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.3)).normalize();
      const u = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(face).normalize();
      const v = face.clone().cross(u);
      const s = k.size * (0.8 + rand() * 0.5);
      const n = p.clone().sub(mid).normalize().multiplyScalar(0.7).addScaledVector(d, 0.6).addScaledVector(UP, 0.35).normalize();
      const h = (p.y - lowest) / (highest - lowest);
      const lit = THREE.MathUtils.clamp(h * 0.55 + (depth - 0.62) * 0.7 + d.y * 0.18 + rand() * 0.18, 0, 1);
      const color = dark.clone().lerp(light, lit);
      if (spec.bloom && d.y > -0.1 && rand() < 0.35 + h * 0.5) {
        color.set(spec.bloom[0]).lerp(new THREE.Color(spec.bloom[1]), rand() * 0.6 + lit * 0.4);
      }
      leaves.quad(p, u.multiplyScalar(s), v.multiplyScalar(s), n, color);
    }
  }
  return { wood: mergeGeometries(parts), leaves: leaves.build(), tex: "leaf" };
}

function buildWillow(spec, rand) {
  const leaves = leafBuilder();
  const dark = new THREE.Color(spec.dark);
  const light = new THREE.Color(spec.light);
  const fork = V(0.02, 0.42, -0.01);
  const parts = [limb([V(0, -0.02, 0), V(0.03, 0.2, 0.01), fork, V(0, 0.84, 0)], 0.045, 0.012, 9, spec.bark, rand)];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + rand() * 0.4;
    const tip = V(Math.cos(ang) * 0.24, 0.8 + rand() * 0.08, Math.sin(ang) * 0.24);
    parts.push(limb([fork, fork.clone().lerp(tip, 0.5).add(V(0, 0.08, 0)), tip], 0.02, 0.005, 5, spec.bark, rand));
  }
  for (let i = 0; i < 230; i++) {
    const t = i / 230;
    const ang = i * 2.39996;
    const rad = 0.34 * Math.sqrt(t) * (0.9 + rand() * 0.2);
    const top = 0.95 - 0.24 * t * t + (rand() - 0.5) * 0.05;
    const len = THREE.MathUtils.lerp(0.16, 0.5, t) * (0.75 + rand() * 0.4);
    const out = V(Math.cos(ang), 0, Math.sin(ang));
    const down = V(out.x * 0.2, -1, out.z * 0.2).normalize();
    const twist = ang + (rand() - 0.5) * 1.6;
    const side = V(-Math.sin(twist), 0, Math.cos(twist));
    const p = out.clone().multiplyScalar(rad).add(V(0, top, 0)).addScaledVector(down, len * 0.42);
    const n = out.clone().multiplyScalar(0.8).add(V(0, 0.6, 0)).normalize();
    const color = dark.clone().lerp(light, 0.25 + rand() * 0.6);
    leaves.quad(p, down.multiplyScalar(len * 0.5), side.multiplyScalar(0.062), n, color);
  }
  return { wood: mergeGeometries(parts), leaves: leaves.build(), tex: "frond" };
}

const treeCache = new Map();

export function getTreeShape(species, variant = 0) {
  const key = `${species}:${variant}`;
  if (!treeCache.has(key)) {
    const spec = SPECIES[species];
    const rand = rng(TREE_SPECIES.indexOf(species) * 101 + variant * 977 + 13);
    treeCache.set(
      key,
      species === "pine" ? buildPine(spec, rand) : species === "willow" ? buildWillow(spec, rand) : buildBroadleaf(species, spec, rand),
    );
  }
  return treeCache.get(key);
}

/* ---------- materials ---------- */

const windTime = { value: 0 };
const materialCache = {};

function woodMaterial() {
  materialCache.wood ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  return materialCache.wood;
}

function leafMaterial(kind) {
  if (materialCache[kind]) return materialCache[kind];
  const map = leafTexture(kind);
  // Lambert: leaves are matte, and there are far too many of them for full PBR shading
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map,
    alphaTest: map ? 0.36 : 0,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windTime;
    shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float gust = uWind * 1.15 + instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3;
        transformed.x += (sin(gust + position.y * 4.0) * 0.006 + sin(gust * 2.7 + position.z * 30.0) * 0.0018) * position.y;
        transformed.z += cos(gust * 0.8 + position.x * 6.0) * 0.004 * position.y;
      #endif`,
    );
    // Leaves are lit by the shape of the crown, so both sides of a spray keep the same normal
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"),
    );
  };
  materialCache[kind] = mat;
  return mat;
}

/* ---------- components ---------- */

const _dummy = new THREE.Object3D();
const _tone = new THREE.Color();

const TreeBatch = memo(function TreeBatch({ species, variant, items, castShadow }) {
  const shape = useMemo(() => getTreeShape(species, variant), [species, variant]);
  const woodRef = useRef(null);
  const leafRef = useRef(null);

  useLayoutEffect(() => {
    items.forEach((it, i) => {
      const wobble = Math.sin(it.x * 12.9 + it.z * 78.2);
      _dummy.position.set(it.x, (it.y || 0) - 0.03, it.z);
      _dummy.rotation.set(0, it.rotY || 0, 0);
      _dummy.scale.set(it.height * (1 + wobble * 0.07), it.height, it.height * (1 - wobble * 0.07));
      _dummy.updateMatrix();
      woodRef.current.setMatrixAt(i, _dummy.matrix);
      leafRef.current.setMatrixAt(i, _dummy.matrix);
      if (it.tint) _tone.set(it.tint).lerp(_tone.clone().set("#FFFFFF"), 0.35);
      else _tone.setRGB(1 + wobble * 0.08, 1 - Math.abs(wobble) * 0.05, 0.96 - wobble * 0.06);
      leafRef.current.setColorAt(i, _tone);
    });
    for (const mesh of [woodRef.current, leafRef.current]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    leafRef.current.instanceColor.needsUpdate = true;
  }, [items, shape]);

  return (
    <group>
      <instancedMesh ref={woodRef} args={[shape.wood, woodMaterial(), items.length]} castShadow={castShadow} receiveShadow dispose={null} />
      <instancedMesh ref={leafRef} args={[shape.leaves, leafMaterial(shape.tex), items.length]} castShadow={castShadow} dispose={null} />
    </group>
  );
});

/** `items`: [{ species, x, z, y?, height, rotY?, tint? }] */
export const LushTrees = memo(function LushTrees({ items, castShadow = true, variants = 2 }) {
  const batches = useMemo(() => {
    const map = new Map();
    items.forEach((it, i) => {
      const variant = i % variants;
      const key = `${it.species}:${variant}`;
      if (!map.has(key)) map.set(key, { key, species: it.species, variant, items: [] });
      map.get(key).items.push(it);
    });
    return [...map.values()];
  }, [items, variants]);

  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime;
  });

  return batches.map((b) => (
    <TreeBatch key={`${b.key}:${b.items.length}`} species={b.species} variant={b.variant} items={b.items} castShadow={castShadow} />
  ));
});
