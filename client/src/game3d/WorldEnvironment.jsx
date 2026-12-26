import { memo, useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ModKitProp } from "./ModKitAssets.jsx";
import { ModKitColliderProp, ModKitStairsRun, ModKitWallSegment } from "./ModKitColliderProp.jsx";
import { ShooterAssetProp } from "./ShooterLibAssets.jsx";
import { ShooterColliderProp } from "./ShooterColliderProp.jsx";
import {
  InstancedForestBatch,
  InstancedPerimeterButtresses,
  InstancedTacticalCrates,
} from "./InstancedEnvProps.jsx";
import {
  ArenaBillboardWall,
  BannerMonolith,
  HexBridgeGate,
  OrbitalCitadelSpire,
  PatrollingDropship,
  YellowTrimCrate,
} from "./ArenaLandmarks.jsx";
import { ArenaSixZones } from "./ArenaSixZones.jsx";
import { RippleWater } from "./Signage3D.jsx";
import {
  getAsphaltTexture,
  getBrickTexture,
  getConcretePanelTexture,
  getCorrugatedDoorTexture,
  getFortressWallTextures,
  getGrassMeadowTexture,
  getStoneMasonryTexture,
  getTerrainBumpTexture,
  getWaterTexture,
  getWoodPlankTexture,
} from "./textures3d.js";

export const WORLD_TASKS = [
  {
    id: "crate-alpha",
    taskType: "unlock_supply_crate",
    label: "Siachen Supply Crate",
    pos: [-14, 0.48, -12],
    rewardHint: "+45 Rifle Ammo & +35 Shield",
    color: "#D99B26",
  },
  {
    id: "tactical-jeep",
    taskType: "unlock_vehicle",
    label: "DRDO Recon 4x4",
    pos: [11.5, 0.48, 6],
    rewardHint: "Vehicle Comms & +60 Credits",
    color: "#38BDF8",
  },
  {
    id: "armory-station",
    taskType: "obtain_equipment",
    label: "Garuda Armory Locker",
    pos: [-20, 0.48, 10],
    rewardHint: "Equip Vidhwansak Marksman Rifle",
    color: "#588157",
  },
  {
    id: "bunker-door",
    taskType: "enter_restricted_building",
    label: "Ladakh Bunker Gate",
    pos: [24, 0.48, -20.5],
    rewardHint: "Open Restricted Intel Vault",
    color: "#C43C3C",
  },
  {
    id: "mission-terminal",
    taskType: "access_mission_terminal",
    label: "ISRO Uplink Terminal",
    pos: [-5, 0.48, -26],
    rewardHint: "Recon Telemetry & +45 XP",
    color: "#38BDF8",
  },
  {
    id: "repair-bench",
    taskType: "repair_equipment",
    label: "Bhabha Kavach Bench",
    pos: [8, 0.48, 26],
    rewardHint: "Full Shield & Armor Restore",
    color: "#588157",
  },
  {
    id: "intel-vault",
    taskType: "access_intel",
    label: "Classified Dossier Terminal",
    pos: [24, 0.48, -28],
    rewardHint: "Intel Dossier (+80 Credits)",
    color: "#38BDF8",
  },
  {
    id: "upgrade-console",
    taskType: "upgrade_equipment",
    label: "Pokhran Range Console",
    pos: [-26, 0.48, -24],
    rewardHint: "+35% Weapon Precision Boost",
    color: "#D99B26",
  },
  {
    id: "extraction-pad",
    taskType: "unlock_extraction",
    label: "Bharat Chopper Pad",
    pos: [0, 0.48, 48],
    rewardHint: "Authorize Tactical Extraction",
    color: "#EAB308",
  },
];

function StaticBox({ pos, size, color = "#5A473E", roughness = 0.85, metalness = 0.12, map = null, bumpMap = null }) {
  return (
    <RigidBody type="fixed" position={pos} colliders="cuboid">
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial
          color={map ? "#FFFFFF" : color}
          map={map}
          bumpMap={bumpMap}
          bumpScale={bumpMap ? 0.12 : 0}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>
    </RigidBody>
  );
}

/**
 * Multi-layered futuristic military perimeter wall with beveled precast concrete panels,
 * armored base plinth, steel reinforcement rail, top coping cap, and proper collision.
 */
const PerimeterFortressWall = memo(function PerimeterWall({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  length = 170,
  wallTextures,
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[length * 0.5, 2.75, 1.0]} position={[0, 2.75, 0]} />
      {/* Armored Foundation Plinth */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.9, 2.45]} />
        <meshStandardMaterial color="#252D38" roughness={0.86} metalness={0.22} />
      </mesh>
      {/* Main Precast Concrete Fortress Wall (oriented along local X so UVs never stretch) */}
      <mesh position={[0, 3.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 4.5, 2.0]} />
        <meshStandardMaterial
          color="#FFFFFF"
          map={wallTextures.map}
          bumpMap={wallTextures.bumpMap}
          bumpScale={0.18}
          roughnessMap={wallTextures.roughnessMap}
          roughness={1}
          metalness={0.2}
        />
      </mesh>
      {/* Horizontal Reinforced Steel Mid-Beam */}
      <mesh position={[0, 3.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.24, 2.22]} />
        <meshStandardMaterial color="#242E3B" metalness={0.72} roughness={0.34} />
      </mesh>
      {/* Sloped Top Steel/Concrete Coping Cap */}
      <mesh position={[0, 5.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.36, 2.42]} />
        <meshStandardMaterial color="#1F2937" metalness={0.62} roughness={0.4} />
      </mesh>
      {/* Upper Security Rail Line */}
      <mesh position={[0, 6.08, 0]}>
        <boxGeometry args={[length, 0.08, 0.12]} />
        <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[0, 6.46, 0]}>
        <boxGeometry args={[length, 0.06, 0.08]} />
        <meshStandardMaterial color="#64748B" metalness={0.82} roughness={0.28} />
      </mesh>
    </RigidBody>
  );
});

/**
 * Composite futuristic steel-and-concrete defensive barricade with subtle cyan indicator trim.
 */
const DefensiveBarricade = memo(function DefensiveBarricade({ position = [0, 0, 0], rotation = [0, 0, 0], concreteTex = null }) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[1.65, 0.72, 0.42]} position={[0, 0.72, 0]} />
      <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.3, 1.3, 0.76]} />
        <meshStandardMaterial color={concreteTex ? "#D1D9E2" : "#374151"} map={concreteTex} roughness={0.62} metalness={0.28} />
      </mesh>
      <mesh position={[0, 1.33, 0]} castShadow>
        <boxGeometry args={[3.38, 0.1, 0.56]} />
        <meshStandardMaterial color="#1F2937" metalness={0.7} roughness={0.32} />
      </mesh>
      <mesh position={[0, 1.1, 0.39]}>
        <boxGeometry args={[2.4, 0.08, 0.04]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.0} roughness={0.25} />
      </mesh>
    </RigidBody>
  );
});

/**
 * Futuristic multi-tier military overwatch tower with solid collision, visor deck & beacon trim.
 */
const FuturisticWatchtower = memo(function FuturisticWatchtower({ position = [0, 0, 0], heightScale = 1, concreteTex = null }) {
  const baseH = 7.5 * heightScale;
  return (
    <RigidBody type="fixed" position={position} colliders={false}>
      <CuboidCollider args={[2.4, baseH * 0.55, 2.4]} position={[0, baseH * 0.55, 0]} />
      {/* Armored Concrete Pedestal */}
      <mesh position={[0, baseH * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.4, baseH, 4.4]} />
        <meshStandardMaterial color={concreteTex ? "#C7D2DE" : "#2D3642"} map={concreteTex} metalness={0.32} roughness={0.65} />
      </mesh>
      {/* Cantilevered Armored Command Deck */}
      <mesh position={[0, baseH + 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.8, 2.2, 5.8]} />
        <meshStandardMaterial color="#232B36" metalness={0.65} roughness={0.35} />
      </mesh>
      {/* Tinted Panoramic Visor Band */}
      <mesh position={[0, baseH + 1.15, 0]}>
        <boxGeometry args={[5.9, 0.9, 5.9]} />
        <meshStandardMaterial color="#0F172A" metalness={0.85} roughness={0.14} />
      </mesh>
      {/* Subtle Neon-Blue Deck Trim & Neon-Red Aviation Spire */}
      <mesh position={[0, baseH + 0.08, 0]}>
        <boxGeometry args={[5.96, 0.1, 5.96]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.15} roughness={0.25} />
      </mesh>
      <mesh position={[0, baseH + 2.32, 0]}>
        <boxGeometry args={[5.4, 0.28, 5.4]} />
        <meshStandardMaterial color="#18202B" metalness={0.72} roughness={0.3} />
      </mesh>
      <mesh position={[1.8, baseH + 3.8, 1.8]}>
        <cylinderGeometry args={[0.06, 0.09, 2.8, 8]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[1.8, baseH + 5.25, 1.8]}>
        <sphereGeometry args={[0.18, 8, 8]} />
        <meshStandardMaterial color="#F87171" emissive="#EF4444" emissiveIntensity={1.6} />
      </mesh>
    </RigidBody>
  );
});

/**
 * Sector Zero: Daylight Open-World Outpost built with CC0 ModKit modular architecture,
 * climbable roof terraces, reinforced doorways, Creek Bridge, Helipad, and tactical cover.
 */
export const WorldEnvironment = memo(function WorldEnvironment({ unlockedTaskIds = [], graphicsPreset = "high" }) {
  const bunkerOpen = unlockedTaskIds.includes("bunker-door");

  const asphaltTex = useMemo(() => getAsphaltTexture(2, 18), []);
  const meadowTex = useMemo(() => getGrassMeadowTexture(40, 40), []);
  const terrainBump = useMemo(() => getTerrainBumpTexture(40, 40), []);
  const concreteTex = useMemo(() => getConcretePanelTexture(4, 4), []);
  const brickTex = useMemo(() => getBrickTexture(6, 2), []);
  const stoneTex = useMemo(() => getStoneMasonryTexture(4, 2), []);
  const wallStoneTex = useMemo(() => getStoneMasonryTexture(26, 2), []);
  const fortressWallTex = useMemo(() => getFortressWallTextures(18, 1), []);
  const pilasterWallTex = useMemo(() => getFortressWallTextures(1, 1), []);
  const woodTex = useMemo(() => getWoodPlankTexture(2, 3), []);
  const waterTex = useMemo(() => getWaterTexture(18, 1), []);
  const blueGarageTex = useMemo(() => getCorrugatedDoorTexture("#3685BD"), []);

  const trees = useMemo(
    () => [
      [-48, -42], [-56, -18], [-52, 8], [-46, 36], [-62, -52],
      [48, -44], [54, -14], [52, 22], [44, 42], [60, 48],
      [-28, -56], [12, -54], [38, -56], [-34, 52], [32, 54],
      [-64, 24], [64, -30], [66, 8], [-66, -4], [-34, -18], [38, -6],
      [-20, 28], [21, 28], [-28, 41], [27, 41], [-16, 44], [18, 45],
      [-34, -38], [34, -46], [-18, -48], [26, -54], [-42, 22], [42, 30],
    ],
    [],
  );

  const rockClusters = useMemo(
    () => [
      [-15, 24, 2.5, 0.2, "q-nature150-rock-moss-1"],
      [19, -8, 2.3, 1.1, "q-nature150-rock-moss-2"],
      [-14, 38.6, 2.0, 0.8, "q-nature150-rock-moss-1"],
      [13, 29.8, 2.1, 2.2, "q-nature150-rock-moss-2"],
      [-24, 29.5, 2.3, 1.5, "q-nature150-rock-moss-1"],
      [25, 38.4, 2.2, 0.5, "q-nature150-rock-moss-2"],
      [-10, 12, 1.8, 2.6, "q-nature150-rock-moss-1"],
      [14, -16, 2.0, 1.9, "q-nature150-rock-1"],
    ],
    [],
  );

  const riverbankShrubs = useMemo(
    () => [
      [-9.5, 38.8, 1.5], [9.5, 38.8, 1.6], [-17, 29.2, 1.8], [16.5, 29.2, 1.7],
      [-30, 38.9, 1.9], [30, 29.1, 1.8], [-40, 29.3, 1.7], [42, 38.7, 1.8],
      [-12, 46, 1.4], [12, 46, 1.5], [-19, 18, 1.6], [17, 18, 1.5],
    ],
    [],
  );

  // GPU-instanced outer forest batches (56 trees across 4 instanced GLB batches)
  const instancedForest = useMemo(() => {
    const pine = [];
    const oak = [];
    const birch = [];
    const willow = [];
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      const dist = 89 + (i % 3) * 6.5;
      const item = {
        x: Math.cos(a) * dist,
        y: 0,
        z: Math.sin(a) * dist,
        size: 12.2 + (i % 4) * 2.1,
        rotY: i * 0.85,
      };
      if (i % 4 === 0) oak.push(item);
      else if (i % 4 === 1) pine.push(item);
      else if (i % 4 === 2) birch.push(item);
      else willow.push(item);
    }
    return { pine, oak, birch, willow };
  }, []);

  // GPU-instanced tactical cover crates safely positioned off patrol & road paths
  const instancedCrates = useMemo(
    () => [
      { x: -11.5, y: 0, z: 43, size: 1.25, rotY: 0.2 },
      { x: -12.8, y: 0, z: 43.2, size: 1.05, rotY: -0.4 },
      { x: 11.5, y: 0, z: 43, size: 1.25, rotY: -0.2 },
      { x: 12.8, y: 0, z: 42.8, size: 1.05, rotY: 0.35 },
      { x: -18, y: 0, z: -4, size: 1.35, rotY: 0.15 },
      { x: 18, y: 0, z: 2, size: 1.3, rotY: -0.3 },
      { x: -34, y: 0, z: 26, size: 1.35, rotY: 0.5 },
      { x: 34, y: 0, z: 28, size: 1.35, rotY: -0.4 },
      { x: -10, y: 0, z: -34, size: 1.3, rotY: 0.2 },
      { x: 28, y: 0, z: -42, size: 1.35, rotY: 0.1 },
      { x: -38, y: 0, z: -16, size: 1.3, rotY: -0.2 },
      { x: 12, y: 0, z: 36.5, size: 1.15, rotY: 0.4 },
    ],
    [],
  );

  // GPU-instanced perimeter buttresses with subtle neon-blue/red indicator caps
  const perimeterButtresses = useMemo(() => {
    const offsets = [-64, -48, -32, -16, 0, 16, 32, 48, 64];
    const items = [];
    for (const o of offsets) {
      items.push({ x: o, z: -83.2, rotY: 0 });
      items.push({ x: o, z: 83.2, rotY: 0 });
      items.push({ x: -83.2, z: o, rotY: Math.PI / 2 });
      items.push({ x: 83.2, z: o, rotY: Math.PI / 2 });
    }
    return items;
  }, []);

  // Distant futuristic skyline towers & smooth atmospheric mountain ridge beyond the forest ring
  const distantSkyline = useMemo(
    () => [
      { x: -46, z: -108, w: 14, d: 14, h: 46, rotY: 0.15, accent: "#38BDF8" },
      { x: -24, z: -112, w: 16, d: 16, h: 58, rotY: -0.1, accent: "#38BDF8" },
      { x: -2, z: -116, w: 18, d: 18, h: 68, rotY: 0.06, accent: "#EF4444" },
      { x: 22, z: -112, w: 15, d: 15, h: 54, rotY: -0.18, accent: "#38BDF8" },
      { x: 46, z: -108, w: 14, d: 14, h: 44, rotY: 0.22, accent: "#EF4444" },
      { x: -112, z: -24, w: 16, d: 16, h: 52, rotY: 0.2, accent: "#38BDF8" },
      { x: 112, z: 20, w: 16, d: 16, h: 54, rotY: -0.2, accent: "#38BDF8" },
    ],
    [],
  );

  // Smooth, non-spiky distant mountain ridge silhouette far behind the futuristic skyline
  const farMountainRidgeGeo = useMemo(() => {
    const radialSegs = 128;
    const rings = 5;
    const innerR = 148;
    const outerR = 235;
    const positions = [];
    const indices = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const rad = innerR + (outerR - innerR) * t;
      const prof = Math.sin(Math.pow(t, 0.8) * Math.PI);
      for (let a = 0; a <= radialSegs; a++) {
        const ang = (a / radialSegs) * Math.PI * 2;
        const h =
          18 +
          Math.sin(ang * 4 + 0.5) * 9 +
          Math.cos(ang * 9 + 1.2) * 5 +
          Math.sin(ang * 17) * 2.5;
        const y = t === 0 ? -0.5 : Math.max(0, prof * h);
        positions.push(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      }
    }
    const row = radialSegs + 1;
    for (let r = 0; r < rings; r++) {
      for (let a = 0; a < radialSegs; a++) {
        const i0 = r * row + a;
        const i1 = i0 + 1;
        const i2 = i0 + row;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  return (
    <group>
      {/* Dark Textured Woodland Soil & Moss Ground */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[95, 0.5, 95]} position={[0, -0.5, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[280, 280]} />
          <meshStandardMaterial
            color={meadowTex ? "#FFFFFF" : "#252D1F"}
            map={meadowTex}
            bumpMap={terrainBump}
            bumpScale={0.25}
            roughness={0.95}
          />
        </mesh>
      </RigidBody>

      {/* Dark Textured Tarmac Roadway & Weathered Stone Curbs */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[9.5, 130]} />
        <meshStandardMaterial
          color={asphaltTex ? "#FFFFFF" : "#242930"}
          map={asphaltTex}
          bumpMap={terrainBump}
          bumpScale={0.08}
          roughness={0.88}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 4]} receiveShadow>
        <planeGeometry args={[120, 8]} />
        <meshStandardMaterial
          color={asphaltTex ? "#FFFFFF" : "#242930"}
          map={asphaltTex}
          bumpMap={terrainBump}
          bumpScale={0.08}
          roughness={0.88}
        />
      </mesh>
      {[-4.65, 4.65].map((rx) => (
        <mesh key={`road-edge-${rx}`} position={[rx, 0.04, 0]} receiveShadow castShadow>
          <boxGeometry args={[0.45, 0.08, 130]} />
          <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3A4048"} map={stoneTex} roughness={0.9} />
        </mesh>
      ))}
      {[-52, -40, -28, -16, -4, 8, 20, 44].map((dz) => (
        <mesh key={`dash-${dz}`} position={[0, 0.022, dz]} receiveShadow>
          <boxGeometry args={[0.16, 0.03, 4.0]} />
          <meshStandardMaterial color="#8A94A3" roughness={0.85} transparent opacity={0.45} />
        </mesh>
      ))}

      {/* Reflective Creek Water + Stone Masonry Banks + Futuristic Brick & Steel Gantry Bridge */}
      <RippleWater size={[164, 7.2]} segments={[150, 7]} amplitude={0.045} position={[0, 0.075, 34]}>
        <meshStandardMaterial color="#FFFFFF" map={waterTex} roughness={0.09} metalness={0.78} envMapIntensity={1.45} />
      </RippleWater>
      {[30.2, 37.8].map((bz, bi) => (
        <group key={`bank-${bi}`}>
          <mesh position={[-46, 0.18, bz]} receiveShadow castShadow>
            <boxGeometry args={[81, 0.42, 1.05]} />
            <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3A4048"} map={stoneTex} roughness={0.92} />
          </mesh>
          <mesh position={[46, 0.18, bz]} receiveShadow castShadow>
            <boxGeometry args={[81, 0.42, 1.05]} />
            <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3A4048"} map={stoneTex} roughness={0.92} />
          </mesh>
        </group>
      ))}
      <StaticBox pos={[0, 0.25, 34]} size={[11, 0.5, 9]} map={stoneTex} bumpMap={terrainBump} roughness={0.84} />
      <RigidBody type="fixed" position={[0, 0.24, 27.7]} rotation={[-0.14, 0, 0]} colliders="cuboid">
        <mesh castShadow receiveShadow>
          <boxGeometry args={[11, 0.22, 3.8]} />
          <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3D444E"} map={stoneTex} roughness={0.86} />
        </mesh>
      </RigidBody>
      <RigidBody type="fixed" position={[0, 0.24, 40.3]} rotation={[0.14, 0, 0]} colliders="cuboid">
        <mesh castShadow receiveShadow>
          <boxGeometry args={[11, 0.22, 3.8]} />
          <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3D444E"} map={stoneTex} roughness={0.86} />
        </mesh>
      </RigidBody>
      {/* Weathered Wood Plank Bridge Runner & Brick Guardrails */}
      <mesh position={[0, 0.51, 34]} receiveShadow>
        <boxGeometry args={[6.4, 0.04, 8.8]} />
        <meshStandardMaterial color={woodTex ? "#FFFFFF" : "#4A3728"} map={woodTex} roughness={0.86} />
      </mesh>
      {[-5.15, 5.15].map((bx) => (
        <group key={`brick-rail-${bx}`}>
          <RigidBody type="fixed" position={[bx, 0.92, 34]} colliders="cuboid">
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.55, 0.95, 9.2]} />
              <meshStandardMaterial color={brickTex ? "#FFFFFF" : "#6F4E42"} map={brickTex} roughness={0.86} />
            </mesh>
          </RigidBody>
          <mesh position={[bx, 1.44, 34]} castShadow receiveShadow>
            <boxGeometry args={[0.68, 0.14, 9.4]} />
            <meshStandardMaterial color={stoneTex ? "#FFFFFF" : "#3A4048"} map={stoneTex} roughness={0.78} />
          </mesh>
          {[29.6, 34, 38.4].map((pz) => (
            <mesh key={`pillar-${pz}`} position={[bx, 1.15, pz]} castShadow receiveShadow>
              <boxGeometry args={[0.78, 1.45, 0.78]} />
              <meshStandardMaterial color={brickTex ? "#FFFFFF" : "#6F4E42"} map={brickTex} roughness={0.84} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Red Tactical Leading Line Painted Down Approach Apron Toward the Bridge */}
      <mesh position={[0, 0.045, 45.5]}>
        <boxGeometry args={[0.2, 0.1, 13.5]} />
        <meshStandardMaterial color="#EF4444" emissive="#B91C1C" emissiveIntensity={0.45} roughness={0.45} />
      </mesh>
      {/* Twin Hexagonal Armored Sci-Fi Bridge Gate Portals */}
      <HexBridgeGate z={29.6} />
      <HexBridgeGate z={38.4} />

      {/* Monumental AI ARENA Billboard, Red-Banner Monoliths & Yellow-Trim Tactical Crates */}
      <ArenaBillboardWall position={[-21.5, 0, 12.5]} rotation={[0, 0.55, 0]} />
      <BannerMonolith position={[14.5, 0, 26]} rotation={[0, -0.35, 0]} />
      <BannerMonolith position={[-14.5, 0, 42]} rotation={[0, 0.35, 0]} />
      <YellowTrimCrate position={[-7.8, 0, 43.2]} rotation={[0, 0.18, 0]} scale={1.15} />
      <YellowTrimCrate position={[7.8, 0, 43.2]} rotation={[0, -0.22, 0]} scale={1.15} />
      <YellowTrimCrate position={[11.2, 0, 28.5]} rotation={[0, 0.4, 0]} scale={1.1} />
      <YellowTrimCrate position={[-11.8, 0, 27.5]} rotation={[0, -0.3, 0]} scale={1.1} />

      {/* Extraction Helipad (South Courtyard) with Concrete Panel Deck & Neon-Blue/Red Perimeter Strips */}
      <mesh position={[0, 0.03, 48]} receiveShadow>
        <cylinderGeometry args={[8.6, 8.8, 0.06, 32]} />
        <meshStandardMaterial color={concreteTex ? "#D5DCE6" : "#424D5C"} map={concreteTex} metalness={0.32} roughness={0.68} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 48]}>
        <torusGeometry args={[6.7, 0.09, 10, 72]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.85} roughness={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.072, 48]}>
        <torusGeometry args={[7.45, 0.06, 10, 72]} />
        <meshStandardMaterial color="#F87171" emissive="#DC2626" emissiveIntensity={0.85} roughness={0.3} />
      </mesh>
      {/* Central Treasure Plaza Concrete Apron with Recessed Cyan Containment Ring */}
      <mesh position={[0, 0.025, 0]} receiveShadow>
        <cylinderGeometry args={[8.2, 8.4, 0.05, 32]} />
        <meshStandardMaterial color={concreteTex ? "#CBD5E1" : "#374151"} map={concreteTex} metalness={0.35} roughness={0.65} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.056, 0]}>
        <torusGeometry args={[7.75, 0.08, 10, 72]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.9} roughness={0.3} />
      </mesh>
      <ModKitColliderProp name="SM_Parapet_4m" position={[-8.8, 0, 52]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />
      <ModKitColliderProp name="SM_Parapet_4m" position={[8.8, 0, 52]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />
      <ModKitProp name="SM_Support_Column_3m" position={[-8.8, 0, 44]} />
      <ModKitProp name="SM_Support_Column_3m" position={[8.8, 0, 44]} />
      <ModKitColliderProp name="SM_Crate_Large" position={[7.2, 0, 46]} halfExtents={[0.52, 0.51, 0.52]} colliderOffset={[0, 0.51, 0]} tintHex="#4A5842" />
      <ModKitProp name="SM_Pallet" position={[-7.2, 0, 46]} />

      {/* West Sector: ModKit Armory & Garage Compound (12m x 12m with Walkable Roof Vantage) */}
      <group position={[-26, 0, 2]}>
        {/* Front East-Facing Bays (x = +12 -> local x=12, running z=0..-12) */}
        <ModKitWallSegment name="SM_Wall_Arch_4m" position={[12, 0, 0]} rotation={[0, Math.PI / 2, 0]} isDoorway doorOpen />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[12, 0, -4]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[12, 0, -8]} rotation={[0, Math.PI / 2, 0]} />
        {/* Back West Bays (x = 0) */}
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Damaged_4m" position={[0, 0, -4]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, -8]} rotation={[0, Math.PI / 2, 0]} />
        {/* South & North Bays */}
        <ModKitWallSegment name="SM_Wall_Doorway_4m" position={[0, 0, 0]} isDoorway doorOpen />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[4, 0, 0]} />
        <ModKitWallSegment name="SM_Wall_Straight_4m" position={[8, 0, 0]} />
        <ModKitWallSegment name="SM_Wall_Straight_4m" position={[0, 0, -12]} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[4, 0, -12]} />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[8, 0, -12]} />

        {/* Blue Corrugated Garage Shutters mounted onto East side */}
        <mesh position={[12.15, 1.45, -6]} castShadow>
          <boxGeometry args={[0.14, 2.7, 3.6]} />
          <meshStandardMaterial color="#FFFFFF" map={blueGarageTex} metalness={0.45} roughness={0.5} />
        </mesh>

        {/* Walkable ModKit Roof Deck + Parapets + Exterior Stairs */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[6.0, 0.12, 6.0]} position={[6, 2.9, -6]} />
          {[0, 4, 8].map((rx) =>
            [0, -4, -8].map((rz) => (
              <ModKitProp key={`${rx}-${rz}`} name="SM_Floor_4m" position={[rx, 3.0, rz]} />
            )),
          )}
        </RigidBody>
        {[0, 4, 8].map((rx) => (
          <ModKitProp key={`p-n-${rx}`} name="SM_Parapet_4m" position={[rx, 3.0, -12]} />
        ))}
        {[0, -4, -8].map((rz) => (
          <ModKitProp key={`p-e-${rz}`} name="SM_Parapet_4m" position={[12, 3.0, rz]} rotation={[0, Math.PI / 2, 0]} />
        ))}
        <ModKitProp name="SM_Railing_4m" position={[4, 3.0, 0]} />
        <ModKitProp name="SM_Railing_4m" position={[8, 3.0, 0]} />
        <ModKitStairsRun position={[2, 0, 4]} />
        <ModKitProp name="SM_Vent_Wall" position={[12.06, 2.2, -10]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitProp name="SM_Sign_Wall" position={[6, 2.2, 0.08]} tintHex="#D99B26" />
        <ModKitProp name="SM_Pipe_2m" position={[12.08, 2.6, -2]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitProp name="SM_Support_Column_3m" position={[6, 0, -6]} />

        {/* Furnished West Armory Rooms (Command Desk, Workbench, Lockers & Crates) */}
        <ShooterColliderProp
          name="k-furniture-table"
          position={[2.4, 0, -10.6]}
          fitSize={2.15}
          halfExtents={[1.05, 0.45, 0.58]}
          colliderOffset={[0, 0.45, 0]}
        />
        <ShooterAssetProp name="k-furniture-radio" position={[1.8, 0.85, -10.6]} fitSize={0.42} />
        <ShooterAssetProp name="k-survival-box" position={[3.0, 0.85, -10.6]} fitSize={0.48} tintHex="#4A5842" />
        <ShooterColliderProp
          name="k-furniture-bookcaseclosedwide"
          position={[7.2, 0, -11.4]}
          fitSize={1.95}
          halfExtents={[0.98, 0.96, 0.34]}
          colliderOffset={[0, 0.96, 0]}
        />
        <ShooterColliderProp
          name="k-furniture-desk"
          position={[2.1, 0, -5.8]}
          rotation={[0, Math.PI / 2, 0]}
          fitSize={1.68}
          halfExtents={[0.65, 0.44, 0.84]}
          colliderOffset={[0, 0.44, 0]}
        />
        <ShooterAssetProp name="k-furniture-chairdesk" position={[3.15, 0, -5.8]} rotation={[0, -Math.PI / 2, 0]} fitSize={1.05} />
        <ShooterAssetProp name="k-furniture-computerscreen" position={[2.0, 0.87, -5.8]} rotation={[0, Math.PI / 2, 0]} fitSize={0.58} />
        <ShooterAssetProp name="k-furniture-computerkeyboard" position={[2.32, 0.87, -5.8]} rotation={[0, Math.PI / 2, 0]} fitSize={0.44} />
        <ShooterColliderProp
          name="k-survival-barrel"
          position={[10.8, 0, -10.6]}
          fitSize={0.95}
          tintHex="#B86228"
          halfExtents={[0.35, 0.48, 0.35]}
          colliderOffset={[0, 0.48, 0]}
        />
      </group>

      {/* East Sector: ModKit Restricted Bunker Hall & Observation Roof (12m x 12m at [18..30, -22..-34]) */}
      <group position={[18, 0, -22]}>
        {/* South Front Wall with Lockable Steel Gate Door */}
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[0, 0, 0]} />
        <ModKitWallSegment name="SM_Wall_Doorway_4m" position={[4, 0, 0]} isDoorway doorOpen={bunkerOpen} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[8, 0, 0]} />
        {/* North Back Wall */}
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, -12]} />
        <ModKitWallSegment name="SM_Wall_Straight_4m" position={[4, 0, -12]} />
        <ModKitWallSegment name="SM_Wall_Damaged_4m" position={[8, 0, -12]} />
        {/* West & East Side Walls */}
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[0, 0, -4]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Straight_4m" position={[0, 0, -8]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[12, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[12, 0, -4]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitWallSegment name="SM_Wall_Straight_4m" position={[12, 0, -8]} rotation={[0, Math.PI / 2, 0]} />

        {/* Walkable Roof + Pitched Watchtower + Interior Columns */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[6.0, 0.12, 6.0]} position={[6, 2.9, -6]} />
          {[0, 4, 8].map((rx) =>
            [0, -4, -8].map((rz) => (
              <ModKitProp key={`eb-${rx}-${rz}`} name="SM_Floor_4m" position={[rx, 3.0, rz]} />
            )),
          )}
        </RigidBody>
        {[0, 4, 8].map((rx) => (
          <ModKitProp key={`er-${rx}`} name="SM_Roof_Pitched_4m" position={[rx, 3.0, -8]} tintHex="#475569" />
        ))}
        {[0, 4, 8].map((rx) => (
          <ModKitProp key={`erid-${rx}`} name="SM_Roof_Ridge_4m" position={[rx, 4.45, -10]} />
        ))}
        <ModKitProp name="SM_Parapet_4m" position={[0, 3.0, 0]} />
        <ModKitProp name="SM_Parapet_4m" position={[4, 3.0, 0]} />
        <ModKitProp name="SM_Parapet_4m" position={[8, 3.0, 0]} />
        <ModKitStairsRun position={[13.2, 0, -2]} />
        <ModKitProp name="SM_Support_Column_3m" position={[3, 0, -6]} />
        <ModKitProp name="SM_Support_Column_3m" position={[9, 0, -6]} />
        <ModKitProp name="SM_Beam_4m" position={[4, 2.9, -6]} />
        <ModKitProp name="SM_Floor_Hatch" position={[6, 0.04, -6]} />
        <ModKitProp name="SM_Vent_Wall" position={[2.2, 2.2, 0.06]} />
        <ModKitProp name="SM_Sign_Wall" position={[9.8, 2.2, 0.06]} tintHex="#C43C3C" />
        <ModKitProp name="SM_Pipe_2m" position={[12.06, 2.5, -6]} rotation={[0, Math.PI / 2, 0]} />

        {/* Furnished East Bunker Hall Rooms (Operations Desk, Bunk Quarter & Supply Gear) */}
        <ShooterColliderProp
          name="k-furniture-desk"
          position={[2.4, 0, -10.2]}
          fitSize={1.7}
          halfExtents={[0.85, 0.44, 0.65]}
          colliderOffset={[0, 0.44, 0]}
        />
        <ShooterAssetProp name="k-furniture-chairdesk" position={[2.4, 0, -9.15]} rotation={[0, Math.PI, 0]} fitSize={1.05} />
        <ShooterAssetProp name="k-furniture-computerscreen" position={[2.2, 0.88, -10.35]} fitSize={0.62} />
        <ShooterAssetProp name="k-furniture-computerkeyboard" position={[2.2, 0.88, -9.95]} fitSize={0.44} />
        <ShooterAssetProp name="k-furniture-radio" position={[2.95, 0.88, -10.25]} fitSize={0.4} />
        <ShooterColliderProp
          name="k-furniture-bedbunk"
          position={[10.1, 0, -9.8]}
          rotation={[0, -Math.PI / 2, 0]}
          fitSize={2.45}
          halfExtents={[1.18, 0.95, 1.0]}
          colliderOffset={[0, 0.95, 0]}
        />
        <ShooterColliderProp
          name="k-furniture-bookcaseclosedwide"
          position={[11.2, 0, -2.8]}
          rotation={[0, -Math.PI / 2, 0]}
          fitSize={1.85}
          halfExtents={[0.32, 0.92, 0.92]}
          colliderOffset={[0, 0.92, 0]}
        />
        <ShooterColliderProp
          name="k-survival-box"
          position={[1.4, 0, -2.4]}
          fitSize={0.78}
          tintHex="#4A5842"
          halfExtents={[0.39, 0.39, 0.39]}
          colliderOffset={[0, 0.39, 0]}
        />
      </group>

      {/* Disabled Tactical SUV & Patrol Vehicles (Real Shooter Assets + Solid Cover) */}
      <ShooterColliderProp
        name="q-cars-suv"
        position={[11.5, 0, 6]}
        rotation={[0, -0.35, 0]}
        fitSize={4.35}
        halfExtents={[1.15, 0.85, 2.2]}
        colliderOffset={[0, 0.85, 0]}
      />
      <ShooterColliderProp
        name="q-cars-cop"
        position={[-16.5, 0, -15.5]}
        rotation={[0, 0.65, 0]}
        fitSize={4.05}
        halfExtents={[1.05, 0.72, 2.05]}
        colliderOffset={[0, 0.72, 0]}
      />
      <ShooterColliderProp
        name="q-cars-taxi"
        position={[14.5, 0, 31]}
        rotation={[0, -0.95, 0]}
        fitSize={4.15}
        halfExtents={[1.0, 0.72, 2.08]}
        colliderOffset={[0, 0.72, 0]}
      />
      <ShooterColliderProp
        name="q-cars-normalcar1"
        position={[15.5, 0, -12.5]}
        rotation={[0, 0.28, 0]}
        fitSize={4.1}
        halfExtents={[1.0, 0.7, 2.05]}
        colliderOffset={[0, 0.7, 0]}
      />

      {/* Sector City & Industrial Buildings + Roadside Infrastructure */}
      <ShooterColliderProp
        name="k-city-industrial-building-a"
        position={[38, 0, 8]}
        rotation={[0, -Math.PI / 2, 0]}
        fitSize={11.5}
        tintHex="#6B7888"
        halfExtents={[3.5, 4.1, 5.75]}
        colliderOffset={[0, 4.1, 0]}
      />
      <ShooterColliderProp
        name="k-city-industrial-building-d"
        position={[-38, 0, 20]}
        rotation={[0, Math.PI / 2, 0]}
        fitSize={10.5}
        tintHex="#7C6554"
        halfExtents={[5.25, 5.2, 3.3]}
        colliderOffset={[0, 5.2, 0]}
      />
      <ShooterColliderProp
        name="k-city-commercial-building-a"
        position={[36, 0, -35]}
        rotation={[0, -0.45, 0]}
        fitSize={11.5}
        tintHex="#8C7762"
        halfExtents={[4.0, 5.75, 4.2]}
        colliderOffset={[0, 5.75, 0]}
      />
      <ShooterColliderProp
        name="k-city-commercial-building-e"
        position={[-38, 0, -38]}
        rotation={[0, 0.35, 0]}
        fitSize={11.0}
        tintHex="#5D6B7D"
        halfExtents={[5.5, 3.0, 3.4]}
        colliderOffset={[0, 3.0, 0]}
      />
      {[
        [-8.2, -32],
        [8.2, -16],
        [-8.2, 4],
        [8.2, 24],
        [-8.2, 40],
      ].map(([lx, lz], i) => (
        <ShooterAssetProp
          key={`lamp-${i}`}
          name="q-street-streetlight-single"
          position={[lx, 0, lz]}
          fitSize={5.4}
        />
      ))}
      <ShooterAssetProp name="q-street-sign-stop" position={[8.2, 0, -4]} rotation={[0, -0.35, 0]} fitSize={2.45} />

      {/* Bridge North Approach Checkpoints (Frames Forward Vista from Spawn) */}
      <group position={[-11.5, 0, 24]}>
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[0, 0, 0]} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, -4]} rotation={[0, Math.PI / 2, 0]} />
        <ModKitProp name="SM_Roof_Flat_4m" position={[0, 3.0, -4]} tintHex="#475569" />
        <ModKitProp name="SM_Support_Column_3m" position={[4, 0, 0]} />
        <ModKitProp name="SM_Sign_Wall" position={[2, 2.2, 0.08]} tintHex="#D99B26" />
        <ModKitColliderProp name="SM_Crate_Stack" position={[1.8, 0, -1.6]} halfExtents={[0.62, 0.6, 0.36]} colliderOffset={[0, 0.6, 0.25]} tintHex="#4A5842" />
      </group>
      <group position={[8.5, 0, 24]}>
        <ModKitWallSegment name="SM_Wall_Damaged_4m" position={[0, 0, 0]} />
        <ModKitColliderProp name="SM_Wall_Half_2m" position={[4, 0, 0]} halfExtents={[1.0, 1.5, 0.12]} colliderOffset={[1.0, 1.5, -0.1]} />
        <ModKitColliderProp name="SM_Barrel" position={[2.2, 0, 1.3]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#B86228" />
      </group>

      {/* Military Training Ground Compound (North-West Sector with ModKit Firing Bays) */}
      <group position={[-26, 0, -28]}>
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[-8, 0, -8]} />
        <ModKitWallSegment name="SM_Wall_Damaged_4m" position={[-4, 0, -8]} />
        <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[0, 0, -8]} />
        <ModKitWallSegment name="SM_Wall_Window_4m" position={[4, 0, -8]} />
        <ModKitColliderProp name="SM_Wall_Half_2m" position={[-6, 0, -2]} halfExtents={[1.0, 1.5, 0.12]} colliderOffset={[1.0, 1.5, -0.1]} />
        <ModKitColliderProp name="SM_Wall_Half_2m" position={[2, 0, -2]} halfExtents={[1.0, 1.5, 0.12]} colliderOffset={[1.0, 1.5, -0.1]} />
        <ModKitColliderProp name="SM_Crate_Stack" position={[-3, 0, 2]} halfExtents={[0.62, 0.6, 0.36]} colliderOffset={[0, 0.6, 0.25]} tintHex="#6B5A46" />
        <ModKitColliderProp name="SM_Barrel" position={[4, 0, -5]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#D97706" />
        <ModKitColliderProp name="SM_Barrel_Dented" position={[-4, 0, -5]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#D97706" />
        <ModKitProp name="SM_Rubble_Pile" position={[-1, 0, -6.5]} />
        <ModKitProp name="SM_Support_Column_3m" position={[-8, 0, 0]} />
        <ModKitProp name="SM_Support_Column_3m" position={[8, 0, 0]} />
        <ModKitProp name="SM_Roof_Flat_4m" position={[-4, 3.0, -4]} tintHex="#475569" />
        <ModKitProp name="SM_Roof_Flat_4m" position={[0, 3.0, -4]} tintHex="#475569" />
      </group>

      {/* Six Connected Explorable Map Zones (Plaza, Garage, Corridor, Rooftop Sniper, Tunnel B1, Reactor) */}
      <ArenaSixZones />

      {/* Industrial Fuel Tanks, Shipping Containers & ModKit Supply Yard (East of Tunnel B1) */}
      <ShooterColliderProp
        name="k-watercraft-cargo-container-a"
        position={[35, 0, 12]}
        rotation={[0, Math.PI / 2, 0]}
        fitSize={6.2}
        tintHex="#2E5468"
        halfExtents={[3.1, 1.25, 1.55]}
        colliderOffset={[0, 1.25, 0]}
      />
      <ShooterColliderProp
        name="k-watercraft-cargo-container-b"
        position={[35, 0, 21]}
        fitSize={6.2}
        tintHex="#B86228"
        halfExtents={[1.55, 1.25, 3.1]}
        colliderOffset={[0, 1.25, 0]}
      />
      <RigidBody type="fixed" position={[31, 2.4, 15]} colliders="hull">
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[2.2, 2.2, 4.8, 16]} />
          <meshStandardMaterial color="#7C8A9C" metalness={0.5} roughness={0.5} />
        </mesh>
      </RigidBody>
      <ModKitProp name="SM_Pipe_2m" position={[19, 0.25, 14]} />
      <ModKitProp name="SM_Pipe_2m" position={[21, 0.25, 14]} />
      <ModKitColliderProp name="SM_Crate_Stack" position={[18.5, 0, 17]} halfExtents={[0.62, 0.6, 0.36]} colliderOffset={[0, 0.6, 0.25]} tintHex="#4A5842" />
      <ModKitProp name="SM_Pallet" position={[20, 0, 16.5]} />
      <ModKitColliderProp name="SM_Barrel" position={[20, 0.12, 16.5]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#B86228" />

      {/* ModKit Tactical Cover Crates, Barrels, Modular Walls & Outpost Debris */}
      <ModKitColliderProp name="SM_Crate_Stack" position={[-6, 0, -8]} halfExtents={[0.62, 0.6, 0.36]} colliderOffset={[0, 0.6, 0.25]} tintHex="#5B6B52" />
      <ModKitColliderProp name="SM_Crate_Large" position={[7, 0, -6]} halfExtents={[0.52, 0.51, 0.52]} colliderOffset={[0, 0.51, 0]} tintHex="#4B5563" />
      <ModKitColliderProp name="SM_Barrel" position={[8.1, 0, -6.2]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#7C3F23" />
      <ModKitColliderProp name="SM_Barrel_Dented" position={[8.2, 0, -5.4]} halfExtents={[0.32, 0.47, 0.32]} colliderOffset={[0, 0.47, 0]} tintHex="#3B4656" />
      <ModKitColliderProp name="SM_Crate_Stack" position={[-8, 0, 12]} rotation={[0, 0.4, 0]} halfExtents={[0.62, 0.6, 0.36]} colliderOffset={[0, 0.6, 0.25]} tintHex="#7A6A53" />
      <ModKitColliderProp name="SM_Crate_Large" position={[9, 0, 12]} scale={1.45} halfExtents={[0.75, 0.74, 0.75]} colliderOffset={[0, 0.74, 0]} tintHex="#475569" />
      <ModKitWallSegment name="SM_Wall_Reinforced_4m" position={[-12, 0, -18]} />
      <ModKitWallSegment name="SM_Wall_Damaged_4m" position={[8, 0, -16]} rotation={[0, -0.35, 0]} />
      <ModKitWallSegment name="SM_Wall_Window_4m" position={[-12, 0, 18]} />
      <ModKitWallSegment name="SM_Wall_Corner_4m" position={[12, 0, 22]} />
      <ModKitColliderProp name="SM_Barrel_Open" position={[-13.5, 0, -10.5]} halfExtents={[0.32, 0.5, 0.32]} colliderOffset={[0, 0.5, 0]} tintHex="#991B1B" />
      <ModKitProp name="SM_Pallet" position={[-7.2, 0, -8.5]} />
      <ModKitProp name="SM_Rubble_Pile" position={[10.5, 0, -16.8]} />
      <ModKitProp name="SM_Debris_Scatter" position={[-9.5, 0.01, -17.4]} />
      <ModKitProp name="SM_Floor_Hatch" position={[-2, 0.05, 16]} />
      <ModKitProp name="SM_Crate_Broken" position={[4.5, 0, 16.5]} tintHex="#6B5A46" />

      {/* Defensive Composite Barricades & Mid-Arena Futuristic Overwatch Towers */}
      <DefensiveBarricade position={[-10.5, 0, 4.5]} rotation={[0, 0.25, 0]} concreteTex={concreteTex} />
      <DefensiveBarricade position={[10.5, 0, -16]} rotation={[0, -0.35, 0]} concreteTex={concreteTex} />
      <DefensiveBarricade position={[-16, 0, 39.5]} rotation={[0, 0.15, 0]} concreteTex={concreteTex} />
      <DefensiveBarricade position={[16, 0, 39.5]} rotation={[0, -0.15, 0]} concreteTex={concreteTex} />
      <FuturisticWatchtower position={[-40, 0, 14]} heightScale={0.82} concreteTex={concreteTex} />
      <FuturisticWatchtower position={[40, 0, -14]} heightScale={0.82} concreteTex={concreteTex} />

      {/* GPU-Instanced Tactical Supply Crates (with Solid Rapier Colliders) */}
      <InstancedTacticalCrates items={instancedCrates} tintHex="#435042" />

      {/* Mossy Shoreline & Woodland Boulders + Undergrowth Shrubs */}
      {rockClusters.map(([rx, rz, sz, ry, rockModel], idx) => (
        <ShooterColliderProp
          key={`rock-${idx}`}
          name={rockModel}
          position={[rx, 0, rz]}
          rotation={[0, ry, 0]}
          fitSize={sz}
          halfExtents={[sz * 0.3, sz * 0.48, sz * 0.3]}
          colliderOffset={[0, sz * 0.48, 0]}
        />
      ))}
      {riverbankShrubs.map(([sx, sz, sSize], idx) => (
        <ShooterAssetProp
          key={`shrub-${idx}`}
          name="q-nature150-bush-1"
          position={[sx, 0, sz]}
          rotation={[0, idx * 1.2, 0]}
          fitSize={sSize}
        />
      ))}

      {/* Fortified Precast Concrete Perimeter Walls + GPU-Instanced Pilasters + Watchtowers */}
      <PerimeterFortressWall position={[0, 0, -84]} rotation={[0, 0, 0]} wallTextures={fortressWallTex} />
      <PerimeterFortressWall position={[0, 0, 84]} rotation={[0, 0, 0]} wallTextures={fortressWallTex} />
      <PerimeterFortressWall position={[-84, 0, 0]} rotation={[0, Math.PI / 2, 0]} wallTextures={fortressWallTex} />
      <PerimeterFortressWall position={[84, 0, 0]} rotation={[0, Math.PI / 2, 0]} wallTextures={fortressWallTex} />
      <InstancedPerimeterButtresses buttresses={perimeterButtresses} wallTextures={pilasterWallTex} wallStoneTex={stoneTex} />
      {[
        [-81, -81],
        [81, -81],
        [-81, 81],
        [81, 81],
      ].map(([wx, wz], idx) => (
        <FuturisticWatchtower key={`tower-${idx}`} position={[wx, 0, wz]} heightScale={1.05} concreteTex={concreteTex} />
      ))}

      {/* GPU-Instanced Forest Canopy Ring + Distant Futuristic Skyline & Atmospheric Mountains */}
      {graphicsPreset !== "low" && (
        <group>
          <ShooterAssetProp name="k-city-commercial-building-a" position={[-18, 0, -92]} fitSize={22} tintHex="#5B6777" receiveShadow={false} />
          <ShooterAssetProp name="k-city-industrial-building-a" position={[16, 0, -93]} rotation={[0, 0.2, 0]} fitSize={23} tintHex="#4E5864" receiveShadow={false} />
          <InstancedForestBatch url="/assets/shooter-lib/q-nature150-pinetree-1.glb" items={instancedForest.pine} />
          <InstancedForestBatch url="/assets/shooter-lib/q-nature150-commontree-1.glb" items={instancedForest.oak} />
          <InstancedForestBatch url="/assets/shooter-lib/q-nature150-birchtree-1.glb" items={instancedForest.birch} />
          <InstancedForestBatch url="/assets/shooter-lib/q-nature150-willow-1.glb" items={instancedForest.willow} />

          {/* Distant Futuristic Megacity Towers Beyond the Forest Valley */}
          {distantSkyline.map((sk, idx) => (
            <group key={`sky-${idx}`} position={[sk.x, 0, sk.z]} rotation={[0, sk.rotY, 0]}>
              <mesh position={[0, sk.h * 0.5, 0]}>
                <boxGeometry args={[sk.w, sk.h, sk.d]} />
                <meshStandardMaterial color="#253040" metalness={0.45} roughness={0.48} />
              </mesh>
              <mesh position={[0, sk.h * 0.88, 0]}>
                <boxGeometry args={[sk.w * 0.65, sk.h * 0.28, sk.d * 0.65]} />
                <meshStandardMaterial color="#1A2433" metalness={0.55} roughness={0.38} />
              </mesh>
              <mesh position={[0, sk.h * 0.72, 0]}>
                <boxGeometry args={[sk.w * 1.02, 0.7, sk.d * 1.02]} />
                <meshStandardMaterial color={sk.accent} emissive={sk.accent} emissiveIntensity={1.25} />
              </mesh>
              <mesh position={[0, sk.h * 0.96, 0]}>
                <boxGeometry args={[sk.w * 0.68, 0.5, sk.d * 0.68]} />
                <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.0} />
              </mesh>
              <mesh position={[0, sk.h * 1.08, 0]}>
                <cylinderGeometry args={[0.16, 0.24, 9.0, 6]} />
                <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
              </mesh>
            </group>
          ))}

          {/* Central Orbital Citadel Spire with Floating Halo Rings & Patrolling Dropship */}
          <OrbitalCitadelSpire position={[0, 0, -126]} />
          <PatrollingDropship />

          {/* Distant Atmospheric Mountain Ridge Ring */}
          <mesh geometry={farMountainRidgeGeo}>
            <meshStandardMaterial color="#4B607A" roughness={0.92} flatShading />
          </mesh>
        </group>
      )}

      {/* Multi-Species Forest Cover inside Playfield (Pine, Broadleaf Oak, Birch, Willow) */}
      {trees.map(([tx, tz], idx) => {
        const treeModel =
          Math.abs(tz - 34) < 12 && idx % 2 === 0
            ? "q-nature150-willow-1"
            : idx % 5 === 0
              ? "q-nature150-commontree-1"
              : idx % 4 === 0
                ? "q-nature150-birchtree-1"
                : idx % 2 === 0
                  ? "q-nature150-pinetree-2"
                  : "q-nature150-pinetree-1";
        return (
          <ShooterColliderProp
            key={idx}
            name={treeModel}
            position={[tx, 0, tz]}
            rotation={[0, idx * 0.9, 0]}
            fitSize={8.6 + (idx % 3) * 1.2}
            halfExtents={[0.55, 2.8, 0.55]}
            colliderOffset={[0, 2.8, 0]}
          />
        );
      })}

      {/* Interactive Gameplay Task Stations */}
      {WORLD_TASKS.map((task) => {
        const unlocked = unlockedTaskIds.includes(task.id);
        return (
          <group key={task.id} position={task.pos}>
            <ModKitProp
              name={task.taskType === "enter_restricted_building" ? "SM_Floor_Hatch" : "SM_Crate_Large"}
              position={[0, -0.46, 0]}
              tintHex={unlocked ? "#3F4A3C" : task.color}
              emissiveHex={unlocked ? "#22C55E" : task.color}
              emissiveIntensity={unlocked ? 0.35 : 0.14}
            />
            <mesh position={[0, 0.68, 0]}>
              <boxGeometry args={[0.45, 0.22, 0.45]} />
              <meshStandardMaterial
                color={unlocked ? "#4ADE80" : task.color}
                emissive={unlocked ? "#22C55E" : task.color}
                emissiveIntensity={unlocked ? 0.35 : 0.6}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
});
