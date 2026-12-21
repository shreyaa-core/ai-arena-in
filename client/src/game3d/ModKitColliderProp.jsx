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
