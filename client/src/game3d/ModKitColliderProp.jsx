import { memo } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ModKitProp } from "./ModKitAssets.jsx";

/**
 * Renders a ModKit GLB prop backed by a fixed Rapier CuboidCollider for solid combat cover.
 */
export const ModKitColliderProp = memo(function ModKitColliderProp({
  name,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  halfExtents = [0.5, 0.5, 0.5],
  colliderOffset = [0, 0.5, 0],
  tintHex = null,
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={halfExtents} position={colliderOffset} />
      <ModKitProp name={name} scale={scale} tintHex={tintHex} />
    </RigidBody>
  );
});

/**
 * 4m ModKit wall segment with an accurate Rapier collider (and walkable doorway gap when isDoorway=true).
 */
export const ModKitWallSegment = memo(function ModKitWallSegment({
  name = "SM_Wall_Straight_4m",
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  tintHex = null,
  isDoorway = false,
  doorOpen = true,
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      {isDoorway ? (
        <>
          <CuboidCollider args={[0.68, 1.5, 0.12]} position={[0.68, 1.5, -0.1]} />
          <CuboidCollider args={[0.68, 1.5, 0.12]} position={[3.32, 1.5, -0.1]} />
          <CuboidCollider args={[0.65, 0.4, 0.12]} position={[2.0, 2.6, -0.1]} />
          {!doorOpen && <CuboidCollider args={[0.65, 1.1, 0.12]} position={[2.0, 1.1, -0.1]} />}
        </>
      ) : (
        <CuboidCollider args={[2.0, 1.5, 0.12]} position={[2.0, 1.5, -0.1]} />
      )}
      <ModKitProp name={name} tintHex={tintHex} />
      {isDoorway && (
        <>
          <ModKitProp name="SM_Doorframe" position={[2.0, 0, -0.1]} />
          {!doorOpen && <ModKitProp name="SM_Door_Panel" position={[2.0, 0, -0.1]} tintHex="#7D2929" />}
        </>
      )}
    </RigidBody>
  );
});

/**
 * Climbable 4m ModKit Staircase (climbs 3m vertically along -Z over 4m run).
 */
export const ModKitStairsRun = memo(function ModKitStairsRun({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  tintHex = null,
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[0.88, 0.18, 2.5]} position={[0, 1.38, -2.0]} rotation={[0.6435, 0, 0]} />
      <ModKitProp name="SM_Stairs_4m" tintHex={tintHex} />
    </RigidBody>
  );
});
