import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  buildPerlinTerrainGeometry,
  createPerlinNoise,
  fbm2,
  perlin2,
  perlin3,
  ridged2,
  sampleHomeTerrainHeight,
  sampleTerrainNormal,
} from "../game3d/procedural/noise.js";
import { poissonDiskScatter } from "../game3d/procedural/poissonScatter.js";
import {
  buildSplineRoadGeometry,
  createRoadSpline,
  distanceToSplineRoad,
} from "../game3d/procedural/splineRoad.js";
import {
  buildTerrainSplatTexture,
  computeSplatWeights,
  createSplatTerrainMaterial,
} from "../game3d/shaders/splatTerrainMaterial.js";
import {
  WATER_FRAG,
  WATER_VERT,
  createWaterShaderMaterial,
} from "../game3d/shaders/waterShader.js";
import {
  WIND_UNIFORMS,
  applyWindShader,
  stepWindTime,
} from "../game3d/shaders/windShader.js";
import {
  ATMOSPHERIC_SKY_FRAG,
  ATMOSPHERIC_SKY_VERT,
  createAtmosphericSkyUniforms,
} from "../game3d/shaders/volumetricSkyShader.js";
import { resolveTimeOfDay } from "../game3d/RealisticSky.jsx";
import {
  computeFootPlacement,
  solveTwoBoneIK,
} from "../game3d/ik/characterIK.js";
import {
  ChunkStreamer,
  computeChunkCenter,
} from "../game3d/streaming/chunkStreamer.js";

describe("1. Perlin Noise & Procedural Terrain", () => {
  it("produces deterministic bounded 2D/3D gradient noise and fBM", () => {
    const genA = createPerlinNoise(99);
    const genB = createPerlinNoise(99);
    expect(genA.perlin2(3.14, 2.71)).toBe(genB.perlin2(3.14, 2.71));
    expect(Math.abs(perlin2(12.34, -5.67))).toBeLessThanOrEqual(1);
    expect(Math.abs(perlin3(1.2, 3.4, 5.6))).toBeLessThanOrEqual(1);
    expect(Math.abs(fbm2(4.2, -1.9, { octaves: 4 }))).toBeLessThanOrEqual(1);
    expect(ridged2(2.5, 2.5)).toBeGreaterThanOrEqual(0);
  });

  it("keeps Home build plot level while raising outer Perlin valley ridges", () => {
    expect(sampleHomeTerrainHeight(0, 0)).toBeCloseTo(-0.02, 4);
    expect(sampleHomeTerrainHeight(10.5, 4.5)).toBeCloseTo(-0.02, 4);
    const ridgeHeight = sampleHomeTerrainHeight(52, -52);
    expect(ridgeHeight).toBeGreaterThan(1.5);

    const n = sampleTerrainNormal(0, 0);
    expect(n.y).toBeGreaterThan(0.99);

    const geo = buildPerlinTerrainGeometry({ size: 80, segments: 24 });
    expect(geo.attributes.position.count).toBe(25 * 25);
    expect(geo.attributes.normal.array.every(Number.isFinite)).toBe(true);
  });
});

describe("2. Catmull-Rom Spline Road", () => {
  it("builds continuous terrain-conforming road, curbs, and center dashes", () => {
    const { samples, length } = createRoadSpline(undefined, sampleHomeTerrainHeight);
    expect(samples.length).toBeGreaterThan(100);
    expect(length).toBeGreaterThan(60);
    expect(distanceToSplineRoad(samples, 0, 13.6)).toBeLessThan(0.25);

    const geom = buildSplineRoadGeometry({ heightFn: sampleHomeTerrainHeight });
    expect(geom.road.index.count).toBeGreaterThan(0);
    expect(geom.leftCurb.index.count).toBeGreaterThan(0);
    expect(geom.rightCurb.index.count).toBeGreaterThan(0);
    expect(geom.dashes.index.count).toBeGreaterThan(0);
    expect(geom.road.attributes.position.array.every(Number.isFinite)).toBe(true);
  });
});

describe("3. Inverse Kinematics (2-Bone + Foot Ground Placement)", () => {
  it("computes pelvis drop and opposite foot lift on sloped terrain", () => {
    const slope = (x) => x * 0.5;
    const res = computeFootPlacement({
      worldX: 0,
      worldY: 0,
      worldZ: 0,
      rotY: 0,
      leftFootLocal: { x: 0.2, y: 0, z: 0 },
      rightFootLocal: { x: -0.2, y: 0, z: 0 },
      sampleGroundY: slope,
    });
    expect(res.pelvisOffset).toBeCloseTo(-0.1, 4);
    expect(res.leftOffsetY).toBeCloseTo(0.2, 4);
    expect(res.rightOffsetY).toBeCloseTo(0, 4);
  });

  it("solves 2-bone IK chain to move end effector toward target", () => {
    const group = new THREE.Group();
    const root = new THREE.Bone();
    const mid = new THREE.Bone();
    const end = new THREE.Bone();
    root.position.set(0, 1.0, 0);
    mid.position.set(0, -0.45, 0);
    end.position.set(0, -0.45, 0);
    root.add(mid);
    mid.add(end);
    group.add(root);
    group.updateMatrixWorld(true);

    const target = new THREE.Vector3(0, 0.85, 0.65);
    const pole = new THREE.Vector3(0, 0.2, 1.0);
    const beforeDist = end.getWorldPosition(new THREE.Vector3()).distanceTo(target);
    solveTwoBoneIK(root, mid, end, group, target, pole, 1.0);
    group.updateMatrixWorld(true);
    const afterDist = end.getWorldPosition(new THREE.Vector3()).distanceTo(target);

    expect(afterDist).toBeLessThan(beforeDist);
    expect(afterDist).toBeLessThan(0.12);
  });
});

describe("4. Terrain Splat Mapping", () => {
  it("normalizes RGBA splat weights and adapts to slope, shoreline, and altitude", () => {
    const flatGrass = computeSplatWeights({ x: -12, z: -12, height: 0.1, normalY: 1, roadDist: 20, pondDist: 20 });
    expect(flatGrass.r + flatGrass.g + flatGrass.b + flatGrass.a).toBeCloseTo(1, 5);
    expect(flatGrass.r).toBeGreaterThan(flatGrass.b);

    const cliffRock = computeSplatWeights({ x: 40, z: 40, height: 10, normalY: 0.55, roadDist: 40, pondDist: 40 });
    expect(cliffRock.b).toBeGreaterThan(flatGrass.b);

    const shoreSand = computeSplatWeights({ x: 14.5, z: 4.5, height: 0, normalY: 1, roadDist: 20, pondDist: 4.0 });
    expect(shoreSand.a).toBeGreaterThan(flatGrass.a);

    const tex = buildTerrainSplatTexture({ resolution: 16, worldSize: 80, heightFn: sampleHomeTerrainHeight });
    expect(tex.image.data.length).toBe(16 * 16 * 4);

    const mat = createSplatTerrainMaterial({ splatMap: tex, grassMap: tex });
    expect(mat.customProgramCacheKey()).toContain("splat-terrain");
  });
});

describe("5. GPU Water Shader", () => {
  it("creates GLSL water ShaderMaterial with Fresnel, waves, and depth absorption uniforms", () => {
    const mat = createWaterShaderMaterial({ radius: 3.8 });
    expect(mat.uniforms.uTime.value).toBe(0);
    expect(mat.uniforms.uIsCircular.value).toBe(1);
    expect(WATER_VERT).toContain("uAmplitude");
    expect(WATER_FRAG).toContain("fresnel");
    expect(WATER_FRAG).toContain("uShallowColor");
    expect(WATER_FRAG).toContain("uDeepColor");
  });
});

describe("6. Bridson Poisson-Disc Scatter", () => {
  it("enforces minimum spacing and respects exclusion zones deterministically", () => {
    const minDist = 1.6;
    const ptsA = poissonDiskScatter({
      width: 24,
      height: 24,
      originX: -12,
      originZ: -12,
      minDist,
      maxPoints: 180,
      seed: 2026,
      exclude: (x, z) => Math.hypot(x, z) < 3.5,
    });
    const ptsB = poissonDiskScatter({
      width: 24,
      height: 24,
      originX: -12,
      originZ: -12,
      minDist,
      maxPoints: 180,
      seed: 2026,
      exclude: (x, z) => Math.hypot(x, z) < 3.5,
    });

    expect(ptsA.length).toBeGreaterThan(40);
    expect(ptsA).toEqual(ptsB);

    for (let i = 0; i < ptsA.length; i++) {
      expect(Math.hypot(ptsA[i].x, ptsA[i].z)).toBeGreaterThanOrEqual(3.5);
      for (let j = i + 1; j < ptsA.length; j++) {
        const d = Math.hypot(ptsA[i].x - ptsA[j].x, ptsA[i].z - ptsA[j].z);
        expect(d).toBeGreaterThanOrEqual(minDist - 1e-6);
      }
    }
  });
});

describe("7. GPU Wind Shader", () => {
  it("updates shared wind clock and configures vertex wind hooks for grass, foliage, and cloth", () => {
    stepWindTime(4.25, 1.3);
    expect(WIND_UNIFORMS.uWindTime.value).toBe(4.25);
    expect(WIND_UNIFORMS.uWindStrength.value).toBe(1.3);

    const grassMat = applyWindShader(new THREE.MeshStandardMaterial(), { mode: "grass" });
    const leafMat = applyWindShader(new THREE.MeshLambertMaterial(), { mode: "foliage" });
    const clothMat = applyWindShader(new THREE.MeshStandardMaterial(), { mode: "cloth" });
    expect(grassMat.customProgramCacheKey()).toContain("wind-grass");
    expect(leafMat.customProgramCacheKey()).toContain("wind-foliage");
    expect(clothMat.customProgramCacheKey()).toContain("wind-cloth");
  });
});

describe("8 & 9. Atmospheric Scattering & Volumetric Clouds", () => {
  it("configures Rayleigh/Mie atmospheric scattering and raymarch step counts by quality", () => {
    const day = resolveTimeOfDay("day");
    const night = resolveTimeOfDay("night");
    const uHigh = createAtmosphericSkyUniforms(day, "high");
    const uLow = createAtmosphericSkyUniforms(night, "low");

    expect(uHigh.uCloudSteps.value).toBeGreaterThan(uLow.uCloudSteps.value);
    expect(uHigh.uIsNight.value).toBe(0);
    expect(uLow.uIsNight.value).toBe(1);
    expect(ATMOSPHERIC_SKY_VERT).toContain("vRayDir");
    expect(ATMOSPHERIC_SKY_FRAG).toContain("computeAtmosphericSky");
    expect(ATMOSPHERIC_SKY_FRAG).toContain("raymarchVolumetricClouds");
    expect(ATMOSPHERIC_SKY_FRAG).toContain("hgPhase");
  });
});

describe("10. Spatial Chunk Streaming", () => {
  it("streams chunks with hysteresis, distance/view priority, and per-frame load budgeting", () => {
    const chunks = [];
    for (let cx = -2; cx <= 2; cx++) {
      for (let cz = -2; cz <= 2; cz++) {
        chunks.push({ key: `${cx}:${cz}` });
      }
    }
    expect(computeChunkCenter("0:0", 100)).toEqual({ x: 50, z: 50 });

    const streamer = new ChunkStreamer({
      chunks,
      chunkSize: 100,
      loadRadius: 120,
      unloadRadius: 210,
      maxLoadsPerFrame: 2,
    });

    const tick1 = streamer.update(50, 50);
    expect(tick1.activeChunks.length).toBe(2);
    expect(tick1.stats.pending).toBeGreaterThan(0);

    const tick2 = streamer.update(50, 50);
    expect(tick2.activeChunks.length).toBe(4);

    // Move slightly beyond loadRadius (120) but within unloadRadius (210): chunks stay loaded (hysteresis)
    const beforeCount = streamer.loaded.size;
    streamer.update(220, 50, { budget: 0 });
    expect(streamer.loaded.size).toBe(beforeCount);

    // Move far away (> unloadRadius + chunkRadius): distant chunks unload cleanly
    const far = streamer.update(900, 900);
    expect(far.loadedKeys).not.toContain("-2:-2");
  });
});
