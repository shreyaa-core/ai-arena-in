import { memo, useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ModKitProp } from "./ModKitAssets.jsx";
import { ModKitColliderProp, ModKitStairsRun, ModKitWallSegment } from "./ModKitColliderProp.jsx";
import { ShooterAssetProp } from "./ShooterLibAssets.jsx";
import { ShooterColliderProp } from "./ShooterColliderProp.jsx";
import {
  getAsphaltTexture,
  getCorrugatedDoorTexture,
  getGrassMeadowTexture,
  getWaterTexture,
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

function StaticBox({ pos, size, color = "#5A473E", roughness = 0.85, metalness = 0.12, map = null }) {
  return (
    <RigidBody type="fixed" position={pos} colliders="cuboid">
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={map ? "#FFFFFF" : color} map={map} roughness={roughness} metalness={metalness} />
      </mesh>
    </RigidBody>
  );
}

/**
 * Sector Zero: Daylight Open-World Outpost built with CC0 ModKit modular architecture,
 * climbable roof terraces, reinforced doorways, Creek Bridge, Helipad, and tactical cover.
 */
export const WorldEnvironment = memo(function WorldEnvironment({ unlockedTaskIds = [], graphicsPreset = "high" }) {
  const bunkerOpen = unlockedTaskIds.includes("bunker-door");

  const asphaltTex = useMemo(() => getAsphaltTexture(2, 18), []);
  const meadowTex = useMemo(() => getGrassMeadowTexture(34, 34), []);
  const waterTex = useMemo(() => getWaterTexture(18, 1), []);
  const blueGarageTex = useMemo(() => getCorrugatedDoorTexture("#3685BD"), []);

  const trees = useMemo(
    () => [
      [-48, -42], [-56, -18], [-52, 8], [-46, 36], [-62, -52],
      [48, -44], [54, -14], [52, 22], [44, 42], [60, 48],
      [-28, -56], [12, -54], [38, -56], [-34, 52], [32, 54],
      [-64, 24], [64, -30], [66, 8], [-66, -4], [-34, -18], [38, -6],
      [-20, 28], [21, 28], [-28, 41], [27, 41], [-16, 44], [18, 45],
    ],
    [],
  );

  const rockClusters = useMemo(
    () => [
      [-15, 24, 2.6, 0.2],
      [19, -8, 2.4, 1.1],
      [-14, 38.6, 1.9, 0.8],
      [13, 29.8, 2.1, 2.2],
      [-24, 29.5, 2.3, 1.5],
      [25, 38.4, 2.2, 0.5],
      [-10, 12, 1.8, 2.6],
      [14, -16, 2.1, 1.9],
    ],
    [],
  );

  const mountainRidgeGeo = useMemo(() => {
    const radialSegs = 144;
    const depthRings = 7;
    const innerR = 92;
    const outerR = 205;
    const positions = [];
    const colors = [];
    const indices = [];

    const cFoothill = new THREE.Color("#434E42");
    const cRock = new THREE.Color("#4B5768");
    const cHighRock = new THREE.Color("#637286");
    const cSnow = new THREE.Color("#DDE7F2");
    const tmp = new THREE.Color();

    for (let rIdx = 0; rIdx <= depthRings; rIdx++) {
      const t = rIdx / depthRings; // 0 at base, 1 at outer ridge
      const radius = innerR + (outerR - innerR) * t;
      // Bell-like cross section: rises cleanly from valley floor to jagged ridge around t=0.68, drops behind
      const profile = Math.sin(Math.pow(t, 0.82) * Math.PI);
      for (let aIdx = 0; aIdx <= radialSegs; aIdx++) {
        const angle = (aIdx / radialSegs) * Math.PI * 2;
        const ridge1 = Math.sin(angle * 5 + 0.4) * 0.5 + 0.5;
        const ridge2 = Math.sin(angle * 13 + 1.9) * 0.5 + 0.5;
        const ridge3 = Math.cos(angle * 23 - 0.8) * 0.5 + 0.5;
        const crag = Math.sin(angle * 37 + rIdx * 1.3) * 0.14;
        const baseH = 12 + ridge1 * 22 + ridge2 * 13 + ridge3 * 6;
        const y = t === 0 ? -0.4 : Math.max(0, profile * baseH + crag * profile * 16);
        const radJitter = t === 0 ? 0 : (ridge2 - 0.5) * 9;
        const x = Math.cos(angle) * (radius + radJitter);
        const z = Math.sin(angle) * (radius + radJitter);
        positions.push(x, y, z);

        if (y < 6) {
          tmp.copy(cFoothill).lerp(cRock, y / 6);
        } else if (y < 23) {
          tmp.copy(cRock).lerp(cHighRock, (y - 6) / 17);
        } else {
          const snowMix = Math.min(1, (y - 23) / 9 + ridge3 * 0.25);
          tmp.copy(cHighRock).lerp(cSnow, snowMix);
        }
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    const row = radialSegs + 1;
    for (let r = 0; r < depthRings; r++) {
      for (let a = 0; a < radialSegs; a++) {
        const i0 = r * row + a;
        const i1 = i0 + 1;
        const i2 = i0 + row;
        const i3 = i2 + 1;
        // Front face normal points inward toward the arena & upward toward the sun
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const wallButtressOffsets = useMemo(() => [-64, -48, -32, -16, 0, 16, 32, 48, 64], []);

  return (
    <group>
      {/* Extended Highland Terrain Ground (prevents floating plane cutoff at edges) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[95, 0.5, 95]} position={[0, -0.5, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[280, 280]} />
          <meshStandardMaterial color={meadowTex ? "#FFFFFF" : "#44523A"} map={meadowTex} roughness={0.94} />
        </mesh>
      </RigidBody>

      {/* Raised Roadside Concrete Curbs & Cracked Asphalt Road Network */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[9.5, 130]} />
        <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2E333B"} map={asphaltTex} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 4]} receiveShadow>
        <planeGeometry args={[120, 8]} />
        <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2E333B"} map={asphaltTex} roughness={0.92} />
      </mesh>
      {/* Subtle Road Side Stripes & Center Tactical Dashes */}
      {[-4.4, 4.4].map((rx) => (
        <mesh key={`road-edge-${rx}`} position={[rx, 0.03, 0]} receiveShadow>
          <boxGeometry args={[0.35, 0.05, 130]} />
          <meshStandardMaterial color="#556070" roughness={0.88} />
        </mesh>
      ))}
      {[-52, -40, -28, -16, -4, 8, 20, 44].map((dz) => (
        <mesh key={`dash-${dz}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, dz]}>
          <planeGeometry args={[0.18, 4.5]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.8} transparent opacity={0.55} />
        </mesh>
      ))}

      {/* Banked Creek Channel + Retaining Shore Embankments + Concrete Bridge */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 34]} receiveShadow>
        <planeGeometry args={[164, 7.2]} />
        <meshStandardMaterial color="#FFFFFF" map={waterTex} roughness={0.18} metalness={0.48} />
      </mesh>
      {[30.2, 37.8].map((bz, bi) => (
        <group key={`bank-${bi}`}>
          <mesh position={[-46, 0.14, bz]} receiveShadow castShadow>
            <boxGeometry args={[81, 0.34, 0.95]} />
            <meshStandardMaterial color="#534B42" roughness={0.92} />
          </mesh>
          <mesh position={[46, 0.14, bz]} receiveShadow castShadow>
            <boxGeometry args={[81, 0.34, 0.95]} />
            <meshStandardMaterial color="#534B42" roughness={0.92} />
          </mesh>
        </group>
      ))}
      <StaticBox pos={[0, 0.25, 34]} size={[11, 0.5, 9]} color="#768394" />
      <RigidBody type="fixed" position={[0, 0.24, 27.7]} rotation={[-0.14, 0, 0]} colliders="cuboid">
        <mesh castShadow receiveShadow>
          <boxGeometry args={[11, 0.22, 3.8]} />
          <meshStandardMaterial color="#768394" roughness={0.82} />
        </mesh>
      </RigidBody>
      <RigidBody type="fixed" position={[0, 0.24, 40.3]} rotation={[0.14, 0, 0]} colliders="cuboid">
        <mesh castShadow receiveShadow>
          <boxGeometry args={[11, 0.22, 3.8]} />
          <meshStandardMaterial color="#768394" roughness={0.82} />
        </mesh>
      </RigidBody>
      <ModKitColliderProp name="SM_Parapet_4m" position={[-5.1, 0.5, 38]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />
      <ModKitColliderProp name="SM_Parapet_4m" position={[-5.1, 0.5, 34]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />
      <ModKitColliderProp name="SM_Parapet_4m" position={[5.1, 0.5, 38]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />
      <ModKitColliderProp name="SM_Parapet_4m" position={[5.1, 0.5, 34]} rotation={[0, Math.PI / 2, 0]} halfExtents={[0.15, 0.45, 2.0]} colliderOffset={[0.12, 0.45, -2.0]} />

      {/* Extraction Helipad Framed with ModKit Parapets & Supply Props (South Courtyard) */}
      <mesh position={[0, 0.03, 48]} receiveShadow>
        <cylinderGeometry args={[8.5, 8.5, 0.06, 32]} />
        <meshStandardMaterial color="#515D6E" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 48]}>
        <ringGeometry args={[6.4, 7.0, 32]} />
        <meshStandardMaterial color="#F59E0B" emissive="#D97706" emissiveIntensity={0.25} roughness={0.4} />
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

      {/* Industrial Fuel Tanks, Shipping Containers & ModKit Supply Yard (South-East Sector) */}
      <ShooterColliderProp
        name="k-watercraft-cargo-container-a"
        position={[24, 0, 12]}
        rotation={[0, Math.PI / 2, 0]}
        fitSize={6.2}
        tintHex="#2E5468"
        halfExtents={[3.1, 1.25, 1.55]}
        colliderOffset={[0, 1.25, 0]}
      />
      <ShooterColliderProp
        name="k-watercraft-cargo-container-b"
        position={[31, 0, 21]}
        fitSize={6.2}
        tintHex="#B86228"
        halfExtents={[1.55, 1.25, 3.1]}
        colliderOffset={[0, 1.25, 0]}
      />
      <RigidBody type="fixed" position={[16, 2.4, 14]} colliders="hull">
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

      {/* Natural Shoreline & Tactical Granite Boulders */}
      {rockClusters.map(([rx, rz, sz, ry], idx) => (
        <ShooterColliderProp
          key={`rock-${idx}`}
          name="q-nature150-rock-1"
          position={[rx, 0, rz]}
          rotation={[0, ry, 0]}
          fitSize={sz}
          halfExtents={[sz * 0.3, sz * 0.48, sz * 0.3]}
          colliderOffset={[0, sz * 0.48, 0]}
        />
      ))}

      {/* Reinforced Concrete Compound Perimeter Walls with Structural Buttresses & Watchtowers */}
      <StaticBox pos={[0, 3, -84]} size={[170, 6, 2]} color="#485464" />
      <StaticBox pos={[0, 3, 84]} size={[170, 6, 2]} color="#485464" />
      <StaticBox pos={[-84, 3, 0]} size={[2, 6, 170]} color="#485464" />
      <StaticBox pos={[84, 3, 0]} size={[2, 6, 170]} color="#485464" />
      {wallButtressOffsets.map((o) => (
        <group key={`buttress-${o}`}>
          <mesh position={[o, 3.6, -83.2]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 7.2, 1.8]} />
            <meshStandardMaterial color="#374151" roughness={0.85} />
          </mesh>
          <mesh position={[o, 3.6, 83.2]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 7.2, 1.8]} />
            <meshStandardMaterial color="#374151" roughness={0.85} />
          </mesh>
          <mesh position={[-83.2, 3.6, o]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 7.2, 2.2]} />
            <meshStandardMaterial color="#374151" roughness={0.85} />
          </mesh>
          <mesh position={[83.2, 3.6, o]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 7.2, 2.2]} />
            <meshStandardMaterial color="#374151" roughness={0.85} />
          </mesh>
        </group>
      ))}
      {[
        [-81, -81],
        [81, -81],
        [-81, 81],
        [81, 81],
      ].map(([wx, wz], idx) => (
        <group key={`tower-${idx}`} position={[wx, 0, wz]}>
          <mesh position={[0, 5.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[5.5, 11, 5.5]} />
            <meshStandardMaterial color="#3E4958" roughness={0.84} />
          </mesh>
          <mesh position={[0, 11.4, 0]}>
            <boxGeometry args={[6.4, 1.2, 6.4]} />
            <meshStandardMaterial color="#27303D" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Beyond-the-Wall Outer 3D City Skyline & Continuous Sculpted Himalayan Mountain Range */}
      {graphicsPreset !== "low" && (
        <group>
          <ShooterAssetProp name="k-city-commercial-building-a" position={[-17, 0, -94]} fitSize={28} tintHex="#5B6777" receiveShadow={false} />
          <ShooterAssetProp name="k-city-industrial-building-a" position={[15, 0, -95]} rotation={[0, 0.2, 0]} fitSize={29} tintHex="#4E5B6B" receiveShadow={false} />
          <ShooterAssetProp name="k-city-commercial-building-e" position={[42, 0, -93]} rotation={[0, -0.3, 0]} fitSize={24} tintHex="#655E57" receiveShadow={false} />
          <ShooterAssetProp name="k-city-industrial-building-d" position={[-44, 0, -93]} rotation={[0, 0.4, 0]} fitSize={26} tintHex="#53606F" receiveShadow={false} />
          <ShooterAssetProp name="k-city-commercial-building-a" position={[-96, 0, -14]} rotation={[0, Math.PI / 2, 0]} fitSize={26} tintHex="#5B6777" receiveShadow={false} />
          <ShooterAssetProp name="k-city-industrial-building-a" position={[96, 0, 12]} rotation={[0, -Math.PI / 2, 0]} fitSize={28} tintHex="#505D6D" receiveShadow={false} />
          <mesh geometry={mountainRidgeGeo}>
            <meshStandardMaterial vertexColors roughness={0.93} flatShading />
          </mesh>
        </group>
      )}

      {/* Low-Poly Himalayan Pine & Birch Cover (Shooter Asset Library) */}
      {trees.map(([tx, tz], idx) => (
        <ShooterColliderProp
          key={idx}
          name={idx % 4 === 0 ? "q-nature150-birchtree-1" : idx % 2 === 0 ? "q-nature150-pinetree-2" : "q-nature150-pinetree-1"}
          position={[tx, 0, tz]}
          rotation={[0, idx * 0.9, 0]}
          fitSize={8.2 + (idx % 3) * 1.1}
          halfExtents={[0.55, 2.8, 0.55]}
          colliderOffset={[0, 2.8, 0]}
        />
      ))}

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
