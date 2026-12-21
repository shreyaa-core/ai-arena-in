import { memo, useMemo } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ModKitProp } from "./ModKitAssets.jsx";
import { ModKitColliderProp, ModKitStairsRun, ModKitWallSegment } from "./ModKitColliderProp.jsx";
import {
  getAsphaltTexture,
  getCorrugatedDoorTexture,
  getGrassMeadowTexture,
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
  const meadowTex = useMemo(() => getGrassMeadowTexture(28, 28), []);
  const blueGarageTex = useMemo(() => getCorrugatedDoorTexture("#3685BD"), []);

  const trees = useMemo(
    () => [
      [-48, -42], [-56, -18], [-52, 8], [-46, 36], [-62, -52],
      [48, -44], [54, -14], [52, 22], [44, 42], [60, 48],
      [-28, -56], [12, -54], [38, -56], [-34, 52], [32, 54],
      [-64, 24], [64, -30], [66, 8], [-66, -4], [-34, -18], [38, -6],
    ],
    [],
  );

  const foliagePatches = useMemo(
    () => [
      [14, -16], [18, -14], [9, 12], [15, 2], [-10, 8], [-15, -2], [6, -14], [-8, 26], [28, 8],
    ],
    [],
  );

  return (
    <group>
      {/* Daylight Meadow Terrain Ground */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[95, 0.5, 95]} position={[0, -0.5, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[190, 190]} />
          <meshStandardMaterial color={meadowTex ? "#FFFFFF" : "#3E4E34"} map={meadowTex} roughness={0.95} />
        </mesh>
      </RigidBody>

      {/* Cracked Asphalt Road Network */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[9.5, 130]} />
        <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2E333B"} map={asphaltTex} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 4]} receiveShadow>
        <planeGeometry args={[120, 8]} />
        <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2E333B"} map={asphaltTex} roughness={0.92} />
      </mesh>

      {/* Creek Ravine + Walkable Concrete Bridge with ModKit Parapets */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 34]} receiveShadow>
        <planeGeometry args={[160, 7]} />
        <meshStandardMaterial color="#2579B0" roughness={0.18} metalness={0.35} />
      </mesh>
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
      </group>

      {/* Disabled Tactical 4x4 Vehicle Prop (Cover & Task Interactable) */}
      <RigidBody type="fixed" position={[11.5, 0, 6]} rotation={[0, -0.35, 0]} colliders="cuboid">
        <group>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.85, 4.3]} />
            <meshStandardMaterial color="#5B754E" roughness={0.55} metalness={0.35} />
          </mesh>
          <mesh position={[0, 1.38, -0.3]} castShadow receiveShadow>
            <boxGeometry args={[2.0, 0.75, 2.2]} />
            <meshStandardMaterial color="#465D75" roughness={0.35} metalness={0.5} />
          </mesh>
          {[-0.7, 0.7].map((hx, idx) => (
            <mesh key={idx} position={[hx, 0.8, 2.16]}>
              <boxGeometry args={[0.35, 0.18, 0.05]} />
              <meshBasicMaterial color="#FEF08A" />
            </mesh>
          ))}
          {[[-1.05, 1.35], [1.05, 1.35], [-1.05, -1.35], [1.05, -1.35]].map(([wx, wz], idx) => (
            <mesh key={idx} position={[wx, 0.38, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.38, 0.38, 0.3, 14]} />
              <meshStandardMaterial color="#1E242C" roughness={0.85} />
            </mesh>
          ))}
        </group>
      </RigidBody>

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
      <StaticBox pos={[24, 1.4, 12]} size={[6.2, 2.8, 2.6]} map={blueGarageTex} />
      <StaticBox pos={[31, 1.4, 21]} size={[2.6, 2.8, 6.2]} color="#B86228" />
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

      {/* Tall Meadow Grass & Shrub Clusters */}
      {graphicsPreset !== "low" &&
        foliagePatches.map(([fx, fz], idx) => (
          <group key={idx} position={[fx, 0.35, fz]}>
            <mesh rotation={[0, idx * 0.8, 0]}>
              <coneGeometry args={[1.15, 0.85, 6]} />
              <meshStandardMaterial color="#4D7E42" roughness={0.88} />
            </mesh>
          </group>
        ))}

      {/* Outer Perimeter Retaining Walls */}
      <StaticBox pos={[0, 3, -84]} size={[170, 6, 2]} color="#596678" />
      <StaticBox pos={[0, 3, 84]} size={[170, 6, 2]} color="#596678" />
      <StaticBox pos={[-84, 3, 0]} size={[2, 6, 170]} color="#596678" />
      <StaticBox pos={[84, 3, 0]} size={[2, 6, 170]} color="#596678" />

      {/* Pine Forest Cover */}
      {trees.map(([tx, tz], idx) => (
        <RigidBody key={idx} type="fixed" position={[tx, 0, tz]} colliders={false}>
          <CuboidCollider args={[0.45, 2.4, 0.45]} position={[0, 2.4, 0]} />
          <mesh position={[0, 2.2, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.44, 4.4, 8]} />
            <meshStandardMaterial color="#6D4B32" roughness={0.88} />
          </mesh>
          <mesh position={[0, 5.4, 0]} castShadow>
            <coneGeometry args={[2.1, 4.6, 8]} />
            <meshStandardMaterial color="#2F6E3D" roughness={0.85} />
          </mesh>
          {graphicsPreset !== "low" && (
            <mesh position={[0, 7.5, 0]} castShadow>
              <coneGeometry args={[1.4, 3.4, 8]} />
              <meshStandardMaterial color="#3E8A4D" roughness={0.85} />
            </mesh>
          )}
        </RigidBody>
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
