import React, { Suspense, memo, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

class ShooterAssetErrorBoundary extends React.Component {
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

const GUNMETAL = new THREE.Color("#7C899B");
const _hsl = { h: 0, s: 0, l: 0 };

const ShooterAssetInner = memo(function ShooterAssetInner({
  name,
  innerRotation = [0, 0, 0],
  fitSize = null,
  ground = true,
  centerAll = false,
  offsetRatio = null,
  tintHex = null,
  emissiveHex = null,
  emissiveIntensity = 0.2,
  castShadow = true,
  receiveShadow = true,
}) {
  const gltf = useGLTF(`/assets/shooter-lib/${name}.glb`);

  const prepared = useMemo(() => {
    const copy = gltf.scene.clone(true);
    const tint = tintHex ? new THREE.Color(tintHex) : null;
    const emissive = emissiveHex ? new THREE.Color(emissiveHex) : null;

    const isWeaponGlb = name.startsWith("q-guns50-");
    const isNatureGlb = name.startsWith("q-nature150-");
    copy.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;

      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const nextMats = mats.map((mat) => {
        if (!mat) return mat;
        const missingImg = mat.map && (!mat.map.image || mat.map.image.width === 0);
        if (!tint && !emissive && !missingImg && !isWeaponGlb && !isNatureGlb) return mat;
        const m = mat.clone();
        if (missingImg) {
          m.map = null;
          if (!tint) m.color.set("#8C96A5");
        }
        if (isWeaponGlb && "metalness" in m) {
          m.metalness = Math.max(m.metalness ?? 0.3, 0.58);
          m.roughness = Math.min(m.roughness ?? 0.65, 0.36);
        }
        // Rocks and foliage ship with a metallic factor that renders their shaded side black
        if (isNatureGlb && "metalness" in m) {
          m.metalness = 0;
          m.roughness = Math.max(m.roughness ?? 0.9, 0.85);
        }
        // Near-black gun parts swallow all shading; lift them to gunmetal so the form reads
        if (isWeaponGlb && m.color && m.color.getHSL(_hsl).l < 0.12) {
          m.color.lerp(GUNMETAL, 0.6);
        }
        if (tint) {
          if (missingImg) m.color.copy(tint);
          else m.color.lerp(tint, 0.72);
        }
        if (emissive && "emissive" in m) {
          m.emissive.copy(emissive);
          m.emissiveIntensity = emissiveIntensity;
        }
        m.needsUpdate = true;
        return m;
      });
      child.material = Array.isArray(child.material) ? nextMats : nextMats[0];
    });

    const wrapper = new THREE.Group();
    copy.rotation.set(innerRotation[0], innerRotation[1], innerRotation[2]);
    wrapper.add(copy);
    wrapper.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(wrapper);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
    const uniformScale = typeof fitSize === "number" && fitSize > 0 ? fitSize / maxDim : 1;

    copy.scale.multiplyScalar(uniformScale);
    wrapper.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(wrapper);
    const scaledSize = new THREE.Vector3();
    const scaledCenter = new THREE.Vector3();
    scaledBox.getSize(scaledSize);
    scaledBox.getCenter(scaledCenter);

    if (centerAll) {
      copy.position.sub(scaledCenter);
    } else if (ground) {
      copy.position.x -= scaledCenter.x;
      copy.position.z -= scaledCenter.z;
      copy.position.y -= scaledBox.min.y;
    }

    if (Array.isArray(offsetRatio)) {
      copy.position.x += (offsetRatio[0] || 0) * scaledSize.x;
      copy.position.y += (offsetRatio[1] || 0) * scaledSize.y;
      copy.position.z += (offsetRatio[2] || 0) * scaledSize.z;
    }

    return wrapper;
  }, [
    gltf.scene,
    innerRotation[0],
    innerRotation[1],
    innerRotation[2],
    fitSize,
    ground,
    centerAll,
    offsetRatio?.[0],
    offsetRatio?.[1],
    offsetRatio?.[2],
    tintHex,
    emissiveHex,
    emissiveIntensity,
    castShadow,
    receiveShadow,
  ]);

  return <primitive object={prepared} />;
});

const WEAPON_KIND_GLB = {
  rifle: "q-guns50-assaultrifle-1",
  marksman: "q-guns50-sniperrifle-1",
  shotgun: "q-guns50-shotgun-1",
  smg: "q-guns50-submachinegun-1",
  pistol: "q-guns50-pistol-1",
};

/**
 * Weapon-specific 3D grip, scale, muzzle offset, and preview turntable sizes
 * calibrated for Touhid-HZ/shooter-asset-library GLB weapon models.
 */
export const WEAPON_GRIP_CONFIG = {
  rifle: {
    fitSize: 0.92,
    offsetRatio: [0, -0.02, -0.18],
    handOffsetY: 0.01,
    handOffsetZ: -0.24,
    muzzleZ: -0.68,
    previewSize: 2.15,
  },
  marksman: {
    fitSize: 1.14,
    offsetRatio: [0, -0.015, -0.16],
    handOffsetY: 0.01,
    handOffsetZ: -0.26,
    muzzleZ: -0.82,
    previewSize: 2.45,
  },
  shotgun: {
    fitSize: 0.96,
    offsetRatio: [0, -0.02, -0.17],
    handOffsetY: 0.01,
    handOffsetZ: -0.24,
    muzzleZ: -0.7,
    previewSize: 2.2,
  },
  smg: {
    fitSize: 0.62,
    offsetRatio: [0, -0.02, -0.16],
    handOffsetY: 0.01,
    handOffsetZ: -0.19,
    muzzleZ: -0.52,
    previewSize: 1.85,
  },
  pistol: {
    fitSize: 0.34,
    offsetRatio: [0, -0.02, -0.1],
    handOffsetY: 0.015,
    handOffsetZ: -0.12,
    muzzleZ: -0.34,
    previewSize: 1.35,
  },
};

export function weaponGripForKind(kind) {
  return WEAPON_GRIP_CONFIG[kind] || WEAPON_GRIP_CONFIG.rifle;
}

export function weaponGlbForKind(kind) {
  return WEAPON_KIND_GLB[kind] || WEAPON_KIND_GLB.rifle;
}

/**
 * Renders any curated CC0 shooter-asset-library GLB from `/assets/shooter-lib/<name>.glb`.
 * Pure R3F + Drei with zero Rapier dependency so Lobby remains fast and lightweight.
 */
export const ShooterAssetProp = memo(function ShooterAssetProp({
  name,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  innerRotation = [0, 0, 0],
  scale = 1,
  fitSize = null,
  ground = true,
  centerAll = false,
  offsetRatio = null,
  tintHex = null,
  emissiveHex = null,
  emissiveIntensity = 0.2,
  castShadow = true,
  receiveShadow = true,
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <ShooterAssetErrorBoundary>
        <Suspense fallback={null}>
          <ShooterAssetInner
            name={name}
            innerRotation={innerRotation}
            fitSize={fitSize}
            ground={ground}
            centerAll={centerAll}
            offsetRatio={offsetRatio}
            tintHex={tintHex}
            emissiveHex={emissiveHex}
            emissiveIntensity={emissiveIntensity}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        </Suspense>
      </ShooterAssetErrorBoundary>
    </group>
  );
});
