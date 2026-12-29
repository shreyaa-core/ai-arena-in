import * as THREE from "three";
import { fbm2 } from "../procedural/noise.js";

/**
 * Pure-JS splat weight calculation (R=grass, G=dirt, B=rock, A=sand/gravel)
 * normalized so R + G + B + A = 1.0. Used both to bake the GPU RGBA splat
 * control texture and to test terrain material distribution deterministically.
 */
export function computeSplatWeights({
  x = 0,
  z = 0,
  height = 0,
  normalY = 1,
  roadDist = 999,
  pondDist = 999,
} = {}) {
  const slope = 1.0 - THREE.MathUtils.clamp(normalY, 0, 1);
  const macroNoise = fbm2(x * 0.08 + 11.3, z * 0.08 - 4.7, { octaves: 3 }) * 0.5 + 0.5;

  // Rock appears on steep slopes or high mountain ridges
  const rockWeight =
    THREE.MathUtils.smoothstep(slope, 0.08, 0.34) * 1.45 +
    THREE.MathUtils.smoothstep(height, 4.2, 11.5) * 0.95;

  // Sand / gravel along pond shoreline and spline road shoulders
  const shoreSand = pondDist < 6.4 ? (1.0 - THREE.MathUtils.smoothstep(pondDist, 4.1, 6.4)) * 1.35 : 0;
  const roadShoulder = roadDist < 3.6 ? (1.0 - THREE.MathUtils.smoothstep(roadDist, 1.7, 3.6)) * 1.1 : 0;
  const sandWeight = Math.max(shoreSand, roadShoulder);

  // Dirt patches around trails, pond rim, and noise-driven dry earth pockets
  const dirtPatches = THREE.MathUtils.smoothstep(macroNoise, 0.58, 0.84) * 0.7;
  const trailDirt = pondDist < 7.8 ? (1.0 - THREE.MathUtils.smoothstep(pondDist, 5.2, 7.8)) * 0.75 : 0;
  const dirtWeight = Math.max(dirtPatches, trailDirt);

  // Grass dominates flat/gentle sunlit meadow areas
  const grassWeight = Math.max(0.08, (1.15 - rockWeight * 0.85 - sandWeight * 0.6) * (0.7 + 0.3 * (1 - macroNoise)));

  const total = grassWeight + dirtWeight + rockWeight + sandWeight || 1;
  return {
    r: grassWeight / total,
    g: dirtWeight / total,
    b: rockWeight / total,
    a: sandWeight / total,
  };
}

/**
 * Bakes an RGBA DataTexture splat control map over `[-worldSize/2, worldSize/2]^2`.
 */
export function buildTerrainSplatTexture({
  resolution = 128,
  worldSize = 150,
  heightFn,
  normalFn,
  roadDistFn = null,
  pondCenter = { x: 10.5, z: 4.5 },
} = {}) {
  const data = new Uint8Array(resolution * resolution * 4);
  const nVec = new THREE.Vector3();
  const half = worldSize * 0.5;

  for (let row = 0; row < resolution; row++) {
    // PlaneGeometry rotated -PI/2 around X maps v=0 -> z=+half, v=1 -> z=-half
    const v = row / (resolution - 1);
    const z = half - v * worldSize;
    for (let col = 0; col < resolution; col++) {
      const u = col / (resolution - 1);
      const x = -half + u * worldSize;
      const h = heightFn ? heightFn(x, z) : 0;
      const ny = normalFn ? normalFn(x, z, heightFn, 0.5, nVec).y : 1;
      const roadDist = roadDistFn ? roadDistFn(x, z) : 999;
      const pondDist = Math.hypot(x - pondCenter.x, z - pondCenter.z);

      const w = computeSplatWeights({ x, z, height: h, normalY: ny, roadDist, pondDist });
      const idx = (row * resolution + col) * 4;
      data[idx] = Math.round(w.r * 255);
      data[idx + 1] = Math.round(w.g * 255);
      data[idx + 2] = Math.round(w.b * 255);
      data[idx + 3] = Math.round(w.a * 255);
    }
  }

  const tex = new THREE.DataTexture(data, resolution, resolution, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a MeshStandardMaterial with a 4-channel RGBA splat-mapping GLSL shader
 * injected via onBeforeCompile, preserving full PBR shadows, fog, and tone mapping.
 */
export function createSplatTerrainMaterial({
  splatMap,
  grassMap,
  dirtMap = null,
  rockMap = null,
  sandMap = null,
  bumpMap = null,
  detailRepeat = 26.0,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: "#FFFFFF",
    map: grassMap,
    bumpMap,
    bumpScale: bumpMap ? 0.14 : 0,
    roughness: 0.93,
    metalness: 0.02,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: splatMap };
    shader.uniforms.uGrassMap = { value: grassMap };
    shader.uniforms.uDirtMap = { value: dirtMap || grassMap };
    shader.uniforms.uRockMap = { value: rockMap || grassMap };
    shader.uniforms.uSandMap = { value: sandMap || grassMap };
    shader.uniforms.uDetailRepeat = { value: detailRepeat };

    shader.vertexShader = `
      varying vec2 vSplatUv;
      varying vec3 vTerrainWorldPos;
      varying vec3 vTerrainWorldNormal;
      ${shader.vertexShader}
    `.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vSplatUv = uv;
      vec4 wpTerrain = modelMatrix * vec4(transformed, 1.0);
      vTerrainWorldPos = wpTerrain.xyz;
      vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
    );

    shader.fragmentShader = `
      uniform sampler2D uSplatMap;
      uniform sampler2D uGrassMap;
      uniform sampler2D uDirtMap;
      uniform sampler2D uRockMap;
      uniform sampler2D uSandMap;
      uniform float uDetailRepeat;
      varying vec2 vSplatUv;
      varying vec3 vTerrainWorldPos;
      varying vec3 vTerrainWorldNormal;
      ${shader.fragmentShader}
    `.replace(
      "#include <map_fragment>",
      `vec4 splatCtrl = texture2D(uSplatMap, vSplatUv);
      float slopeFactor = smoothstep(0.10, 0.36, 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0));
      splatCtrl.b = max(splatCtrl.b, slopeFactor * 0.9);
      float wSum = max(0.001, splatCtrl.r + splatCtrl.g + splatCtrl.b + splatCtrl.a);
      vec4 sw = splatCtrl / wSum;

      vec2 tileUv = vSplatUv * uDetailRepeat;
      vec3 colGrass = texture2D(uGrassMap, tileUv).rgb * vec3(0.95, 1.04, 0.92);
      vec3 colDirt = texture2D(uDirtMap, tileUv * 1.15).rgb * vec3(0.68, 0.56, 0.42);
      vec3 colRock = texture2D(uRockMap, tileUv * 0.72).rgb * vec3(0.62, 0.64, 0.68);
      vec3 colSand = texture2D(uSandMap, tileUv * 1.35).rgb * vec3(0.88, 0.82, 0.68);

      vec3 blendedAlbedo = colGrass * sw.r + colDirt * sw.g + colRock * sw.b + colSand * sw.a;
      // Subtle macro height tinting for valley depth
      float macroShade = mix(0.88, 1.08, clamp(vTerrainWorldPos.y * 0.07 + 0.5, 0.0, 1.0));
      diffuseColor.rgb *= blendedAlbedo * macroShade;`,
    );
  };

  mat.customProgramCacheKey = () => "ai-arena-splat-terrain-v1";
  return mat;
}
