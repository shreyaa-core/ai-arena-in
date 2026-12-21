import React, { Suspense, memo, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

class ModKitErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: false };
  }
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    if (this.state.err) return null;
    return this.props.children;
  }
}

const ModKitMeshInner = memo(function ModKitMeshInner({
  name,
  tintHex = null,
  emissiveHex = null,
  emissiveIntensity = 0.2,
  castShadow = true,
  receiveShadow = true,
}) {
  const gltf = useGLTF(`/assets/modkit/${name}.glb`);

  const cloned = useMemo(() => {
    const copy = gltf.scene.clone(true);
    const tint = tintHex ? new THREE.Color(tintHex) : null;
    const emissive = emissiveHex ? new THREE.Color(emissiveHex) : null;

    copy.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      if ((tint || emissive) && child.material) {
        child.material = child.material.clone();
        if (tint) child.material.color.lerp(tint, 0.72);
        if (emissive && "emissive" in child.material) {
          child.material.emissive.copy(emissive);
          child.material.emissiveIntensity = emissiveIntensity;
        }
      }
    });
    return copy;
  }, [gltf.scene, tintHex, emissiveHex, emissiveIntensity, castShadow, receiveShadow]);

  return <primitive object={cloned} />;
});

/**
 * Renders any ModKit CC0 GLB prop by asset name (e.g. "SM_Crate_Large", "SM_Barrel").
 * Pure R3F + Drei with zero Rapier dependency so Lobby stays fast and lightweight.
 */
export const ModKitProp = memo(function ModKitProp({
  name,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  tintHex = null,
  emissiveHex = null,
  emissiveIntensity = 0.2,
  castShadow = true,
  receiveShadow = true,
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <ModKitErrorBoundary>
        <Suspense fallback={null}>
          <ModKitMeshInner
            name={name}
            tintHex={tintHex}
            emissiveHex={emissiveHex}
            emissiveIntensity={emissiveIntensity}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        </Suspense>
      </ModKitErrorBoundary>
    </group>
  );
});
