import { memo } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ShooterAssetProp } from "./ShooterLibAssets.jsx";

/**
 * Renders a ShooterAssetProp backed by a fixed Rapier CuboidCollider for solid combat cover
 * (vehicles, city industrial buildings, shipping containers, interior desks/bunks, trees).
 */
export const ShooterColliderProp = memo(function ShooterColliderProp({
  name,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  innerRotation = [0, 0, 0],
  scale = 1,
  fitSize = null,
  ground = true,
  halfExtents = [0.6, 0.6, 0.6],
  colliderOffset = [0, 0.6, 0],
  tintHex = null,
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={halfExtents} position={colliderOffset} />
      <ShooterAssetProp
        name={name}
        innerRotation={innerRotation}
        scale={scale}
        fitSize={fitSize}
        ground={ground}
        tintHex={tintHex}
      />
    </RigidBody>
  );
});
