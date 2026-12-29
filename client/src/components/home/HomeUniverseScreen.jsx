import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Coins,
  Eraser,
  Gift,
  Hammer,
  Layers,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Vault,
  X,
} from "lucide-react";
import {
  BUILD_CATEGORIES,
  BUILD_COLORS,
  BUILD_GRID_SIZE,
  BUILD_HALF,
  BUILD_MAX_LEVELS,
  BUILD_PIECES,
  getBuildPiece,
} from "../../data/houseCatalog.js";
import { outfitById } from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { CharacterModel } from "../../game3d/CharacterModel.jsx";
import { BuildBlockMesh, HouseModel3D } from "../../game3d/HouseModel3D.jsx";
import {
  getAsphaltTexture,
  getConcretePanelTexture,
  getGrassMeadowTexture,
  getStoneMasonryTexture,
  getTerrainBumpTexture,
} from "../../game3d/textures3d.js";
import { RealisticSky, resolveTimeOfDay } from "../../game3d/RealisticSky.jsx";
import { buildGrassClumpGeometry } from "../../game3d/GrassClump.js";
import { ShooterAssetProp } from "../../game3d/ShooterLibAssets.jsx";
import { LushTrees } from "../../game3d/LushTrees.jsx";
import { RippleWater, StudioReflections } from "../../game3d/Signage3D.jsx";
import { Item3D, Item3DStage } from "../game3d/Item3D.jsx";
import {
  buildPerlinTerrainGeometry,
  sampleHomeTerrainHeight,
  sampleTerrainNormal,
} from "../../game3d/procedural/noise.js";
import { createSeededRng, poissonDiskScatter } from "../../game3d/procedural/poissonScatter.js";
import {
  buildSplineRoadGeometry,
  distanceToSplineRoad,
} from "../../game3d/procedural/splineRoad.js";
import {
  buildTerrainSplatTexture,
  createSplatTerrainMaterial,
} from "../../game3d/shaders/splatTerrainMaterial.js";
import { applyWindShader, stepWindTime } from "../../game3d/shaders/windShader.js";
import { ChunkStreamer } from "../../game3d/streaming/chunkStreamer.js";

const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function lerpAngle(current, target, alpha) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, alpha);
}

/**
 * Player avatar that walks, runs, jumps, and crouches freely inside the Home Universe.
 */
function HomePlayerAvatar({ loadout, orbitRef, keysRef, focusRef }) {
  const { camera } = useThree();
  const groupRef = useRef(null);
  const outfit = outfitById(loadout.outfitId);
  const stateRef = useRef({
    x: 0,
    y: sampleHomeTerrainHeight(0, 6.8),
    z: 6.8,
    rotY: Math.PI,
    vx: 0,
    vz: 0,
    jumpUntil: 0,
  });
  const [animState, setAnimState] = useState("idle");
  const lastAnimRef = useRef("idle");

  const syncAnim = (next) => {
    if (lastAnimRef.current !== next) {
      lastAnimRef.current = next;
      setAnimState(next);
    }
  };

  useFrame((root, delta) => {
    const dt = Math.min(delta, 0.04);
    const now = root.clock.elapsedTime;
    const keys = keysRef.current || {};
    const s = stateRef.current;

    const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const isCrouching = Boolean(keys.KeyC) && now >= s.jumpUntil;
    const isSprinting = Boolean(keys.ShiftLeft || keys.ShiftRight) && !isCrouching;

    if (keys.Space && now >= s.jumpUntil) {
      s.jumpUntil = now + 0.56;
    }
    const isJumping = now < s.jumpUntil;
    const jumpY = isJumping ? Math.sin(((0.56 - (s.jumpUntil - now)) / 0.56) * Math.PI) * 0.72 : 0;

    if (Math.abs(fwd) > 0 || Math.abs(strafe) > 0) {
      camera.getWorldDirection(_camFwd);
      _camFwd.y = 0;
      if (_camFwd.lengthSq() < 0.0001) _camFwd.set(0, 0, -1);
      _camFwd.normalize();
      _camRight.crossVectors(_camFwd, _up).normalize();

      const mx = _camFwd.x * fwd + _camRight.x * strafe;
      const mz = _camFwd.z * fwd + _camRight.z * strafe;
      const mag = Math.hypot(mx, mz) || 1;
      const nx = mx / mag;
      const nz = mz / mag;

      const targetSpeed = isCrouching ? 2.0 : isSprinting ? 6.0 : 3.4;
      const accel = 1 - Math.exp(-10 * dt);
      s.vx += (nx * targetSpeed - s.vx) * accel;
      s.vz += (nz * targetSpeed - s.vz) * accel;
      const spd = Math.hypot(s.vx, s.vz);
      if (spd > 0.12) {
        s.rotY = lerpAngle(s.rotY, Math.atan2(s.vx, s.vz), 1 - Math.exp(-12 * dt));
      }
      const targetFov = isSprinting ? 50 : 46;
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-7 * dt));
        camera.updateProjectionMatrix();
      }
      syncAnim(isJumping ? "jump" : isCrouching ? "crouch_walk" : isSprinting ? "sprint" : "walk");
    } else {
      const decel = Math.exp(-10 * dt);
      s.vx *= decel;
      s.vz *= decel;
      if (Math.abs(camera.fov - 46) > 0.08) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 46, 1 - Math.exp(-7 * dt));
        camera.updateProjectionMatrix();
      }
      syncAnim(isJumping ? "jump" : isCrouching ? "crouch" : "idle");
    }

    s.x = THREE.MathUtils.clamp(s.x + s.vx * dt, -26, 26);
    s.z = THREE.MathUtils.clamp(s.z + s.vz * dt, -26, 26);
    const groundY = sampleHomeTerrainHeight(s.x, s.z);
    s.y = THREE.MathUtils.lerp(s.y, groundY + jumpY, 1 - Math.exp(-16 * dt));

    if (focusRef?.current) {
      focusRef.current.x = s.x;
      focusRef.current.z = s.z;
    }

    if (groupRef.current) {
      groupRef.current.position.set(s.x, s.y, s.z);
      groupRef.current.rotation.y = s.rotY;
    }
    if (orbitRef.current) {
      orbitRef.current.target.lerp(_camFwd.set(s.x, s.y + 1.05, s.z), 1 - Math.exp(-6.5 * dt));
      orbitRef.current.update();
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, 6.8]} rotation={[0, Math.PI, 0]}>
      <CharacterModel
        archetype={loadout.characterArchetype}
        animState={animState}
        skinTone={loadout.skinTone}
        hairStyle={loadout.hairStyle}
        trouserColor={loadout.trouserColor}
        expression={loadout.lobbyExpression}
        avatarTop={loadout.avatarTop}
        outfitHex={outfit.primaryHex}
        accentHex={outfit.accentHex}
        weaponId={null}
        scopeId={null}
        sampleGroundY={sampleHomeTerrainHeight}
      />
    </group>
  );
}

const PLOT_EDGE = BUILD_GRID_SIZE / 2 + 0.22;
const PLOT_GATE = 0.95;
const POND = { x: 10.5, z: 4.5, r: 4.4 };

/** Raised timber sleepers and corner posts framing the build plot, open at the path. */
function PlotCurb({ bumpTex }) {
  const sideLen = PLOT_EDGE * 2;
  const frontLen = PLOT_EDGE - PLOT_GATE;
  const frontX = PLOT_GATE + frontLen / 2;
  const beams = [
    [0, -PLOT_EDGE, sideLen, 0],
    [-PLOT_EDGE, 0, sideLen, Math.PI / 2],
    [PLOT_EDGE, 0, sideLen, Math.PI / 2],
    [-frontX, PLOT_EDGE, frontLen, 0],
    [frontX, PLOT_EDGE, frontLen, 0],
  ];
  const posts = [
    [-PLOT_EDGE, -PLOT_EDGE], [PLOT_EDGE, -PLOT_EDGE], [-PLOT_EDGE, PLOT_EDGE],
    [PLOT_EDGE, PLOT_EDGE], [-PLOT_GATE, PLOT_EDGE], [PLOT_GATE, PLOT_EDGE],
  ];
  return (
    <group>
      {beams.map(([x, z, len, ry], i) => (
        <mesh key={`beam-${i}`} position={[x, 0.09, z]} rotation={[0, ry, 0]} castShadow receiveShadow>
          <boxGeometry args={[len, 0.2, 0.2]} />
          <meshStandardMaterial color="#8B5E3C" bumpMap={bumpTex} bumpScale={0.05} roughness={0.9} />
        </mesh>
      ))}
      {posts.map(([x, z], i) => (
        <group key={`post-${i}`} position={[x, 0, z]}>
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.3, 0.52, 0.3]} />
            <meshStandardMaterial color="#6F4A2E" bumpMap={bumpTex} bumpScale={0.05} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.58, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.25, 0.18, 4]} />
            <meshStandardMaterial color="#D99B26" metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Single streamed instanced grass chunk with GPU wind sway. */
function GrassChunkMesh({ geo, mat, tufts }) {
  const meshRef = useRef(null);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !tufts.length) return;
    const dummy = new THREE.Object3D();
    tufts.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.r, 0);
      dummy.scale.set(t.s, t.h, t.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, t.c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [tufts]);

  return <instancedMesh ref={meshRef} args={[geo, mat, tufts.length]} receiveShadow />;
}

/**
 * Poisson-disc scattered 3D meadow grass partitioned into 18 m spatial chunks
 * streamed dynamically around the player with GPU wind sway.
 */
function MeadowGrass({ roadSamples, focusRef }) {
  const geo = useMemo(() => {
    const g = buildGrassClumpGeometry();
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  }, []);

  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    return applyWindShader(m, {
      mode: "grass",
      amplitude: 0.055,
      frequency: 1.7,
      heightScale: 0.2,
      doubleSidedNormals: true,
    });
  }, []);

  const { chunkList, streamer } = useMemo(() => {
    const rand = createSeededRng(4117);
    const palette = ["#567A30", "#668C3A", "#749A45", "#4C6E2B", "#7FA64E"].map((c) => new THREE.Color(c));
    const pts = poissonDiskScatter({
      width: 60,
      height: 60,
      originX: -30,
      originZ: -30,
      minDist: 0.56,
      maxPoints: 3600,
      seed: 4117,
      exclude: (x, z) => {
        if (Math.abs(x) < PLOT_EDGE + 0.35 && Math.abs(z) < PLOT_EDGE + 0.35) return true;
        if (Math.abs(x) < 1.05 && z > 0 && z < 13.0) return true;
        if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.25) return true;
        if (roadSamples && distanceToSplineRoad(roadSamples, x, z) < 2.25) return true;
        return false;
      },
    });

    const CHUNK = 18;
    const byKey = new Map();
    pts.forEach((pt, i) => {
      const cx = Math.floor(pt.x / CHUNK);
      const cz = Math.floor(pt.z / CHUNK);
      const key = `${cx}:${cz}`;
      if (!byKey.has(key)) byKey.set(key, { key, tufts: [] });
      byKey.get(key).tufts.push({
        x: pt.x,
        y: sampleHomeTerrainHeight(pt.x, pt.z),
        z: pt.z,
        s: 0.65 + rand() * 0.7,
        h: 0.5 + rand() * 0.75,
        r: rand() * Math.PI * 2,
        c: palette[i % palette.length],
      });
    });

    const list = [...byKey.values()];
    const chunkStreamer = new ChunkStreamer({
      chunks: list,
      chunkSize: CHUNK,
      loadRadius: 34,
      unloadRadius: 46,
      maxLoadsPerFrame: 4,
    });
    return { chunkList: list, streamer: chunkStreamer };
  }, [roadSamples]);

  const [activeChunks, setActiveChunks] = useState(() => {
    const pos = focusRef?.current || { x: 0, z: 6.8 };
    return streamer.prime(pos.x, pos.z).activeChunks;
  });

  useEffect(() => {
    const pos = focusRef?.current || { x: 0, z: 6.8 };
    setActiveChunks(streamer.prime(pos.x, pos.z).activeChunks);
  }, [chunkList, streamer, focusRef]);

  useFrame(({ clock }) => {
    stepWindTime(clock.elapsedTime);
    const pos = focusRef?.current;
    if (!pos) return;
    const res = streamer.update(pos.x, pos.z);
    if (res.changed) setActiveChunks(res.activeChunks);
  });

  return (
    <group>
      {activeChunks.map((c) => (
        <GrassChunkMesh key={c.key} geo={geo} mat={mat} tufts={c.tufts} />
      ))}
    </group>
  );
}

/**
 * Peaceful sunlit valley with Perlin terrain, 4-layer splat mapping, spline road,
 * Poisson-scattered trees/props, GPU water shader pond, and atmospheric sky.
 */
function HomeWorldTerrain({ timeOfDay = "day", graphicsPreset = "high", focusRef }) {
  const sky = resolveTimeOfDay(timeOfDay);
  const meadowTex = useMemo(() => getGrassMeadowTexture(28, 28), []);
  const bumpTex = useMemo(() => getTerrainBumpTexture(28, 28), []);
  const paverTex = useMemo(() => getConcretePanelTexture(1, 1), []);
  const asphaltTex = useMemo(() => getAsphaltTexture(2, 16), []);
  const stoneTex = useMemo(() => getStoneMasonryTexture(4, 2), []);

  const roadData = useMemo(
    () => buildSplineRoadGeometry({ heightFn: sampleHomeTerrainHeight }),
    [],
  );

  const terrainGeo = useMemo(
    () =>
      buildPerlinTerrainGeometry({
        size: 150,
        segments: 112,
        heightFn: sampleHomeTerrainHeight,
      }),
    [],
  );

  const terrainMat = useMemo(() => {
    const splatMap = buildTerrainSplatTexture({
      resolution: 128,
      worldSize: 150,
      heightFn: sampleHomeTerrainHeight,
      normalFn: sampleTerrainNormal,
      roadDistFn: (x, z) => distanceToSplineRoad(roadData.samples, x, z),
      pondCenter: { x: POND.x, z: POND.z },
    });
    return createSplatTerrainMaterial({
      splatMap,
      grassMap: meadowTex,
      dirtMap: bumpTex,
      rockMap: stoneTex,
      sandMap: paverTex,
      bumpMap: bumpTex,
      detailRepeat: 26.0,
    });
  }, [meadowTex, bumpTex, stoneTex, paverTex, roadData.samples]);

  const trees = useMemo(() => {
    const rand = createSeededRng(9931);
    const speciesList = ["oak", "gulmohar", "pine", "birch"];
    const pts = poissonDiskScatter({
      width: 68,
      height: 68,
      originX: -34,
      originZ: -34,
      minDist: 7.4,
      maxPoints: 26,
      seed: 9931,
      exclude: (x, z) => {
        if (Math.hypot(x, z) < 12.5) return true;
        if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 3.0) return true;
        if (distanceToSplineRoad(roadData.samples, x, z) < 4.2) return true;
        if (Math.abs(x) < 3.2 && z > 0 && z < 16) return true;
        return false;
      },
    });
    return pts.map((pt, i) => ({
      x: pt.x,
      y: sampleHomeTerrainHeight(pt.x, pt.z),
      z: pt.z,
      rotY: rand() * Math.PI * 2,
      height: (1.05 + rand() * 0.45) * 4.9,
      species: speciesList[i % speciesList.length],
    }));
  }, [roadData.samples]);

  const meadowProps = useMemo(() => {
    const rand = createSeededRng(5521);
    const models = ["q-nature150-bush-1", "q-nature150-rock-moss-1", "q-nature150-rock-moss-2", "q-nature150-rock-1"];
    const pts = poissonDiskScatter({
      width: 44,
      height: 44,
      originX: -22,
      originZ: -22,
      minDist: 5.5,
      maxPoints: 12,
      seed: 5521,
      exclude: (x, z) => {
        if (Math.abs(x) < PLOT_EDGE + 1.4 && Math.abs(z) < PLOT_EDGE + 1.4) return true;
        if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.4) return true;
        if (distanceToSplineRoad(roadData.samples, x, z) < 3.4) return true;
        if (Math.abs(x) < 2.2 && z > 0 && z < 14) return true;
        return false;
      },
    });
    return pts.map((pt, i) => {
      const model = models[i % models.length];
      return {
        key: `${model}:${i}`,
        name: model,
        x: pt.x,
        y: sampleHomeTerrainHeight(pt.x, pt.z) - 0.02,
        z: pt.z,
        rotY: rand() * Math.PI * 2,
        size: 1.2 + rand() * 0.85,
      };
    });
  }, [roadData.samples]);

  return (
    <>
      <color attach="background" args={[sky.bg]} />
      <fog attach="fog" args={[sky.fogColor, sky.fogNear, sky.fogFar]} />
      <RealisticSky preset={sky.id} quality={graphicsPreset} />
      <StudioReflections intensity={sky.id === "night" ? 0.28 : 0.42} />

      <ambientLight intensity={sky.ambient} color={sky.ambientColor} />
      <hemisphereLight args={[sky.hemiTop, sky.hemiBottom, sky.hemiIntensity]} />
      <directionalLight position={sky.keyPos} intensity={sky.keyIntensity} castShadow shadow-mapSize={[1024, 1024]} color={sky.keyColor} />
      <directionalLight position={[-18, 14, -14]} intensity={sky.fillIntensity} color={sky.fillColor} />

      {/* Perlin Noise Displaced Valley Terrain with 4-Layer RGBA Splat Mapping */}
      <mesh geometry={terrainGeo} material={terrainMat} receiveShadow />

      {/* Scenic Catmull-Rom Spline Road with Stone Curbs & Centerline */}
      <group>
        <mesh geometry={roadData.road} receiveShadow>
          <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2D333D"} map={asphaltTex} roughness={0.86} metalness={0.08} />
        </mesh>
        <mesh geometry={roadData.leftCurb} receiveShadow castShadow>
          <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#64748B"} map={stoneTex} roughness={0.9} />
        </mesh>
        <mesh geometry={roadData.rightCurb} receiveShadow castShadow>
          <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#64748B"} map={stoneTex} roughness={0.9} />
        </mesh>
        <mesh geometry={roadData.dashes} receiveShadow>
          <meshStandardMaterial color="#E2E8F0" roughness={0.75} />
        </mesh>
      </group>

      <PlotCurb bumpTex={bumpTex} />
      <MeadowGrass roadSamples={roadData.samples} focusRef={focusRef} />
      {meadowProps.map((prop) => (
        <ShooterAssetProp
          key={prop.key}
          name={prop.name}
          position={[prop.x, prop.y, prop.z]}
          rotation={[0, prop.rotY, 0]}
          fitSize={prop.size}
          tintHex={prop.name.includes("bush") ? "#5E8F3E" : "#9AA1AB"}
        />
      ))}

      {/* Stone Stepping Pathway leading to the front of the house */}
      {[5.8, 7.3, 8.8, 10.3, 11.8].map((pz, i) => (
        <mesh key={i} position={[i % 2 === 0 ? 0.14 : -0.14, 0.02, pz]} receiveShadow castShadow>
          <boxGeometry args={[1.38, 0.13, 0.94]} />
          <meshStandardMaterial color="#CBD5E1" map={paverTex} bumpMap={bumpTex} bumpScale={0.04} roughness={0.86} />
        </mesh>
      ))}

      {/* Peaceful Pond with GPU Fresnel + Wave Water Shader & Pebbled Shoreline */}
      <group position={[10.5, 0.015, 4.5]}>
        <RippleWater
          radius={3.85}
          amplitude={0.032}
          waveScale={1.25}
          position={[0, 0.06, 0]}
          sunDir={sky.sunPos}
          sunColor={sky.sunColor}
          skyColor={sky.bg}
          fogColor={sky.fogColor}
          fogNear={sky.fogNear}
          fogFar={sky.fogFar}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} scale={[1, 1, 0.55]} castShadow receiveShadow>
          <torusGeometry args={[3.95, 0.36, 14, 64]} />
          <meshStandardMaterial color="#75695A" bumpMap={bumpTex} bumpScale={0.08} roughness={0.94} />
        </mesh>
        {[[-3.7, 1.2, 0.45], [3.5, -1.6, 0.55], [0.8, 3.7, 0.4], [-2.2, -3.2, 0.5]].map(([rx, rz, rs], idx) => (
          <mesh key={idx} position={[rx, 0.14, rz]} scale={[rs * 1.2, rs * 0.65, rs]} castShadow receiveShadow>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#6B7280" bumpMap={bumpTex} bumpScale={0.06} roughness={0.9} />
          </mesh>
        ))}
      </group>

      <LushTrees items={trees} />
    </>
  );
}

function LiveBuildGrid({ level, onHoverCell, onPlaceCell }) {
  const cells = useMemo(() => {
    const arr = [];
    for (let x = -BUILD_HALF; x <= BUILD_HALF; x++) {
      for (let z = -BUILD_HALF; z <= BUILD_HALF; z++) {
        arr.push([x, z]);
      }
    }
    return arr;
  }, []);

  return (
    <group position={[0, level + 0.025, 0]}>
      <gridHelper args={[BUILD_GRID_SIZE, BUILD_GRID_SIZE, "#F2A900", "#FFFFFF"]} />
      {cells.map(([cx, cz]) => (
        <mesh
          key={`${cx}:${cz}`}
          position={[cx, 0.005, cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            onHoverCell?.(cx, cz);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onPlaceCell?.(cx, cz);
          }}
        >
          <planeGeometry args={[0.98, 0.98]} />
          <meshBasicMaterial transparent opacity={0.0} />
        </mesh>
      ))}
    </group>
  );
}

export function HomeUniverseScreen() {
  const {
    setScreen,
    settings,
    updateSettings,
    profile,
    bankedCoins,
    dailyClaimedToday,
    depositCoins,
    withdrawCoins,
    claimDailyCoins,
    loadout,
    houseState,
    placeBuildBlock,
    removeBuildBlock,
    clearCustomHouse,
  } = useGame();

  const keysRef = useRef({});
  const orbitRef = useRef(null);
  const focusRef = useRef({ x: 0, z: 6.8 });

  const [buildMode, setBuildMode] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [tool, setTool] = useState("place"); // place | erase
  const [category, setCategory] = useState("structure");
  const [selectedPieceId, setSelectedPieceId] = useState("wall");
  const [selectedColor, setSelectedColor] = useState("#B4533A");
  const [level, setLevel] = useState(0);
  const [hoverCell, setHoverCell] = useState(null);
  const timeOfDay = settings.timeOfDay || "day";

  const totalCoins = profile.credits + bankedCoins;
  const activePiece = getBuildPiece(selectedPieceId);
  const blocks = houseState?.customBlocks || [];

  useEffect(() => {
    const onKeyDown = (e) => {
      if (document.activeElement?.tagName === "INPUT") return;
      if (e.code === "Escape") {
        if (vaultOpen) setVaultOpen(false);
        else if (buildMode) setBuildMode(false);
        else setScreen("lobby");
        return;
      }
      if (e.code === "KeyB" && !e.repeat) {
        setBuildMode((v) => !v);
        setVaultOpen(false);
        return;
      }
      if (e.code === "KeyV" && !e.repeat) {
        setVaultOpen((v) => !v);
        return;
      }
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [buildMode, vaultOpen, setScreen]);

  const handlePieceSelect = (piece) => {
    setSelectedPieceId(piece.id);
    setSelectedColor(piece.defaultColor);
    setTool("place");
  };

  const handlePlaceCell = (cx, cz) => {
    if (!buildMode || tool !== "place") return;
    placeBuildBlock(selectedPieceId, cx, level, cz, selectedColor);
  };

  const handleBlockClick = (block, e) => {
    if (!buildMode || e.delta > 6) return;
    if (tool === "erase") {
      removeBuildBlock(block.id);
      return;
    }
    if (block.type === "floor" && selectedPieceId !== "floor") {
      placeBuildBlock(selectedPieceId, block.x, block.y, block.z, selectedColor);
    } else if (block.y + 1 < BUILD_MAX_LEVELS) {
      placeBuildBlock(selectedPieceId, block.x, block.y + 1, block.z, selectedColor);
    } else {
      placeBuildBlock(selectedPieceId, block.x, block.y, block.z, selectedColor);
    }
  };

  return (
    <Item3DStage reducedMotion={settings.reducedMotion}>
    <div className="relative h-dvh w-screen overflow-hidden bg-[#1A2738] text-white" role="main" aria-label="Home Universe">
      {/* FULL-SCREEN LIVE 3D HOME UNIVERSE */}
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
      >
        <PerspectiveCamera makeDefault position={[8.5, 6.2, 14.5]} fov={46} />
        <Suspense fallback={null}>
          <HomeWorldTerrain timeOfDay={timeOfDay} graphicsPreset={settings.graphicsPreset} focusRef={focusRef} />
          <HouseModel3D
            houseState={houseState}
            onBlockClick={buildMode ? handleBlockClick : undefined}
          />
          {buildMode && (
            <>
              <LiveBuildGrid
                level={level}
                onHoverCell={(cx, cz) => setHoverCell({ x: cx, z: cz })}
                onPlaceCell={handlePlaceCell}
              />
              {tool === "place" && hoverCell && (
                <BuildBlockMesh
                  ghost
                  block={{
                    type: selectedPieceId,
                    x: hoverCell.x,
                    y: level,
                    z: hoverCell.z,
                    color: selectedColor,
                  }}
                />
              )}
            </>
          )}
          <HomePlayerAvatar loadout={loadout} orbitRef={orbitRef} keysRef={keysRef} focusRef={focusRef} />
        </Suspense>
        <OrbitControls
          ref={orbitRef}
          enablePan={false}
          minDistance={4.5}
          maxDistance={26}
          maxPolarAngle={Math.PI * 0.48}
          target={[0, 1.2, 2.5]}
        />
      </Canvas>

      {/* TOP BAR HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#0A0E16]/85 via-[#0A0E16]/45 to-transparent px-3 py-2.5 sm:px-5">
        <div className="ui-3d pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setScreen("lobby")}
            className="flex items-center gap-1.5 border border-white/25 bg-[#0E141E]/85 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md transition-colors hover:border-[#F2A900] hover:text-[#F2A900]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Arena Lobby
          </button>
          <div className="hidden border-l border-white/20 pl-2.5 sm:block">
            <div className="font-display text-sm font-black uppercase tracking-[0.14em] text-[#F2A900]">
              Home Universe
            </div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-[#CBD5E1]">
              {blocks.length} Blocks Built · Free Roam
            </div>
          </div>
        </div>

        <div className="ui-3d pointer-events-auto flex flex-wrap items-center gap-2">
          {/* Time of Day Mode Switcher: Morning / Day / Evening / Night */}
          <div
            className="well-3d flex items-center border border-white/20 bg-[#0E141E]/88 p-0.5 backdrop-blur-md"
            role="group"
            aria-label="Time of Day Mode"
          >
            {[
              { id: "morning", label: "Morning", icon: Sunrise },
              { id: "day", label: "Day", icon: Sun },
              { id: "evening", label: "Evening", icon: Sunset },
              { id: "night", label: "Night", icon: Moon },
            ].map((m) => {
              const Icon = m.icon;
              const active = timeOfDay === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  aria-label={`${m.label} Mode`}
                  onClick={() => updateSettings({ timeOfDay: m.id })}
                  className={`flex items-center gap-1 px-2 py-1 font-mono text-[9px] font-bold uppercase transition-colors ${
                    active
                      ? "bg-[#F2A900] text-[#0B0E14]"
                      : "text-[#CBD5E1] hover:text-white"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden md:inline">{m.label === "Evening" ? "Eve" : m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Coin Balance */}
          <button
            type="button"
            onClick={() => setVaultOpen((v) => !v)}
            className="flex items-center gap-2 border border-[#F2A900]/55 bg-[#0E141E]/88 px-2.5 py-1.5 font-mono text-[11px] font-bold text-white backdrop-blur-md hover:border-[#F2A900]"
          >
            <Coins className="h-3.5 w-3.5 text-[#F2A900]" />
            <span>{totalCoins.toLocaleString()}</span>
            <span className="hidden text-[9px] text-emerald-400 sm:inline">
              (Vault: {bankedCoins.toLocaleString()})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVaultOpen((v) => !v);
            }}
            className={`flex items-center gap-1.5 border px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase backdrop-blur-md ${
              vaultOpen
                ? "border-emerald-400 bg-emerald-500 text-[#0B0E14]"
                : "border-white/25 bg-[#0E141E]/88 text-white hover:border-emerald-400"
            }`}
          >
            <Vault className="h-3.5 w-3.5" /> Vault
          </button>

          <button
            type="button"
            onClick={() => {
              setBuildMode((v) => !v);
              setVaultOpen(false);
            }}
            className={`flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wider backdrop-blur-md ${
              buildMode
                ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                : "border-[#F2A900]/65 bg-[#0E141E]/88 text-[#FDE68A] hover:bg-[#F2A900]/20"
            }`}
          >
            <Hammer className="h-3.5 w-3.5" /> {buildMode ? "Building ON" : "Build Mode [B]"}
          </button>
        </div>
      </div>

      {/* LIVE BUILD PALETTE (Right Drawer when Build Mode is ON) */}
      {buildMode && (
        <aside className="ui-3d panel-3d fixed right-3 top-16 z-30 flex max-h-[calc(100dvh-120px)] w-[290px] flex-col gap-2.5 overflow-y-auto border border-[#F2A900]/45 bg-[#0D131D]/92 p-3 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-display text-xs font-black uppercase tracking-wider text-[#F2A900]">
              Live Build Tools
            </span>
            <button type="button" onClick={() => setBuildMode(false)} className="text-[#94A3B8] hover:text-white" aria-label="Close Build Tools">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setTool("place")}
              className={`flex items-center justify-center gap-1 border py-1.5 font-mono text-[10px] font-bold uppercase ${
                tool === "place" ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]" : "border-white/15 text-[#CBD5E1]"
              }`}
            >
              <Hammer className="h-3 w-3" /> Place
            </button>
            <button
              type="button"
              onClick={() => setTool("erase")}
              className={`flex items-center justify-center gap-1 border py-1.5 font-mono text-[10px] font-bold uppercase ${
                tool === "erase" ? "border-red-400 bg-red-500 text-white" : "border-white/15 text-[#CBD5E1]"
              }`}
            >
              <Eraser className="h-3 w-3" /> Erase
            </button>
          </div>

          {/* Floor Level */}
          <div className="flex items-center justify-between border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-[10px]">
            <span className="flex items-center gap-1 text-[#CBD5E1]">
              <Layers className="h-3 w-3 text-[#F2A900]" /> Floor Level
            </span>
            <div className="flex gap-1">
              {[0, 1, 2, 3].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevel(lv)}
                  className={`h-6 w-6 border font-bold ${
                    level === lv ? "border-[#F2A900] bg-[#F2A900]/25 text-[#FDE68A]" : "border-white/15 text-[#94A3B8]"
                  }`}
                >
                  {lv + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Categories */}
          <div className="flex flex-wrap gap-1">
            {BUILD_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  category === c.id ? "border-[#F2A900] bg-[#F2A900]/20 text-[#FDE68A]" : "border-white/15 text-[#94A3B8]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Piece Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            {BUILD_PIECES.filter((p) => p.category === category).map((piece) => {
              const selected = selectedPieceId === piece.id && tool === "place";
              return (
                <button
                  key={piece.id}
                  type="button"
                  onClick={() => handlePieceSelect(piece)}
                  className={`flex flex-col items-start border p-1.5 text-left ${
                    selected ? "border-[#F2A900] bg-[#F2A900]/18" : "border-white/12 bg-black/25 hover:border-white/35"
                  }`}
                >
                  <Item3D item={piece} color={selected ? selectedColor : piece.defaultColor} className="mb-1 h-16 w-full" />
                  <span className="w-full truncate font-display text-[11px] font-bold uppercase text-white">
                    {piece.name}
                  </span>
                  <span className={`font-mono text-[9px] font-bold ${totalCoins >= piece.cost ? "text-[#F2A900]" : "text-red-400"}`}>
                    ★ {piece.cost}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Paint Swatches */}
          <div className="border-t border-white/10 pt-2">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[9px] uppercase text-[#94A3B8]">
              <span>Paint Color</span>
              <span className="text-white">{BUILD_COLORS.find((c) => c.hex === selectedColor)?.name}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BUILD_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Color ${c.name}`}
                  onClick={() => setSelectedColor(c.hex)}
                  className={`h-5 w-5 rounded-sm border-2 ${selectedColor === c.hex ? "scale-110 border-[#F2A900]" : "border-white/25"}`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={blocks.length === 0}
            onClick={clearCustomHouse}
            className="flex items-center justify-center gap-1 border border-red-500/40 bg-red-500/12 py-1.5 font-mono text-[10px] font-bold uppercase text-red-300 hover:bg-red-500/25 disabled:opacity-35"
          >
            <Trash2 className="h-3 w-3" /> Clear Plot (Refund All)
          </button>
        </aside>
      )}

      {/* COIN VAULT POPOVER */}
      {vaultOpen && (
        <aside className="ui-3d panel-3d fixed left-3 top-16 z-30 w-[280px] space-y-2.5 border border-emerald-500/45 bg-[#0D131D]/94 p-3 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-display text-xs font-black uppercase tracking-wider text-emerald-400">
              Coin Vault Storage
            </span>
            <button type="button" onClick={() => setVaultOpen(false)} className="text-[#94A3B8] hover:text-white" aria-label="Close Coin Vault">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center font-mono">
            <div className="border border-white/10 bg-black/30 p-1.5">
              <div className="text-[9px] uppercase text-[#94A3B8]">Wallet</div>
              <div className="text-sm font-black text-[#F2A900]">{profile.credits.toLocaleString()}</div>
            </div>
            <div className="border border-white/10 bg-black/30 p-1.5">
              <div className="text-[9px] uppercase text-[#94A3B8]">Vault</div>
              <div className="text-sm font-black text-emerald-400">{bankedCoins.toLocaleString()}</div>
            </div>
          </div>
          <button
            type="button"
            disabled={dailyClaimedToday}
            onClick={claimDailyCoins}
            className="flex w-full items-center justify-center gap-1.5 border border-[#F2A900] bg-[#F2A900] py-1.5 font-mono text-[10px] font-bold uppercase text-[#0B0E14] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-[#64748B]"
          >
            <Gift className="h-3.5 w-3.5" /> {dailyClaimedToday ? "Daily Stash Claimed" : "Claim +150 Daily Coins"}
          </button>
          <div className="space-y-1">
            <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-emerald-400">
              <ArrowDownToLine className="h-3 w-3" /> Store in Vault
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[50, 100, profile.credits].map((amt, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={profile.credits <= 0}
                  onClick={() => depositCoins(i === 2 ? profile.credits : amt)}
                  className="border border-emerald-500/40 bg-emerald-500/15 py-1 font-mono text-[10px] font-bold text-emerald-200 disabled:opacity-35"
                >
                  {i === 2 ? "All" : `+${amt}`}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-sky-300">
              <ArrowUpFromLine className="h-3 w-3" /> Withdraw to Wallet
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[50, 100, bankedCoins].map((amt, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={bankedCoins <= 0}
                  onClick={() => withdrawCoins(i === 2 ? bankedCoins : amt)}
                  className="border border-sky-400/40 bg-sky-500/15 py-1 font-mono text-[10px] font-bold text-sky-200 disabled:opacity-35"
                >
                  {i === 2 ? "All" : `-${amt}`}
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* BOTTOM CONTROL HINT */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap border border-white/15 bg-[#0A0E16]/80 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#E2E8F0] backdrop-blur-md">
        {buildMode
          ? tool === "place"
            ? `Click Grid to Place ${activePiece.name} (★ ${activePiece.cost}) · Drag to Rotate · [B] Exit Build`
            : "Click Any Block to Erase & Refund 100% Coins · [B] Exit Build"
          : "WASD Move · Shift Run · Space Jump · C Crouch · [B] Live Build · [V] Vault · [Esc] Lobby"}
      </div>
    </div>
    </Item3DStage>
  );
}
