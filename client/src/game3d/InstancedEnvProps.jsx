import React, { Suspense, memo, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";

class InstanceBoundary extends React.Component {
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

const _dummy = new THREE.Object3D();

/**
 * Extracts normalized, grounded sub-mesh parts from a CC0 GLB asset so dozens of repeated
 * objects (forest trees, crates, barricades) render in minimal GPU instanced draw calls.
 */
function useNormalizedGlbParts(url, tintHex = null) {
  const gltf = useGLTF(url);
  return useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
    const normScale = 1 / maxDim;
    const tint = tintHex ? new THREE.Color(tintHex) : null;

    const parts = [];
    gltf.scene.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const geo = child.geometry.clone();
      geo.applyMatrix4(child.matrixWorld);
      geo.translate(-center.x, -box.min.y, -center.z);
      geo.scale(normScale, normScale, normScale);
      geo.computeBoundingSphere();

      const srcMat = Array.isArray(child.material) ? child.material[0] : child.material;
      let mat = srcMat;
      if (srcMat && (tint || (srcMat.map && (!srcMat.map.image || srcMat.map.image.width === 0)))) {
        mat = srcMat.clone();
        if (mat.map && (!mat.map.image || mat.map.image.width === 0)) {
          mat.map = null;
          if (!tint) mat.color.set("#4B5563");
        }
        if (tint) mat.color.copy(tint);
        mat.needsUpdate = true;
      }
      parts.push({ geometry: geo, material: mat });
    });
    return parts;
  }, [gltf.scene, tintHex]);
}

const GlbInstancedBatch = memo(function GlbInstancedBatch({
  url,
  items,
  tintHex = null,
  castShadow = false,
  receiveShadow = false,
}) {
  const parts = useNormalizedGlbParts(url, tintHex);
  const meshRefs = useRef([]);

  useLayoutEffect(() => {
    for (const inst of meshRefs.current) {
      if (!inst) continue;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        _dummy.position.set(it.x, it.y || 0, it.z);
        _dummy.rotation.set(0, it.rotY || 0, 0);
        _dummy.scale.setScalar(it.size || 1);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  }, [items, parts]);

  if (!items.length || !parts.length) return null;

  return (
    <group>
      {parts.map((part, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
        />
      ))}
    </group>
  );
});

/**
 * GPU-instanced outer forest tree ring (renders ~50+ GLB trees in 4 instanced draw calls).
 */
export const InstancedForestBatch = memo(function InstancedForestBatch({
  url,
  items,
  castShadow = false,
  receiveShadow = false,
}) {
  return (
    <InstanceBoundary>
      <Suspense fallback={null}>
        <GlbInstancedBatch
          url={url}
          items={items}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        />
      </Suspense>
    </InstanceBoundary>
  );
});

/**
 * GPU-instanced tactical supply crates with matching fixed Rapier CuboidColliders.
 */
export const InstancedTacticalCrates = memo(function InstancedTacticalCrates({
  items,
  tintHex = "#3E4B3C",
}) {
  return (
    <group>
      <InstanceBoundary>
        <Suspense fallback={null}>
          <GlbInstancedBatch
            url="/assets/shooter-lib/k-survival-box.glb"
            items={items}
            tintHex={tintHex}
            castShadow
            receiveShadow
          />
        </Suspense>
      </InstanceBoundary>
      {items.map((it, idx) => {
        const half = (it.size || 1.2) * 0.5;
        return (
          <RigidBody key={`ic-${idx}`} type="fixed" position={[it.x, it.y || 0, it.z]} rotation={[0, it.rotY || 0, 0]} colliders={false}>
            <CuboidCollider args={[half, half, half]} position={[0, half, 0]} />
          </RigidBody>
        );
      })}
    </group>
  );
});

/**
 * GPU-instanced perimeter buttress columns & subtle neon-blue/red tactical indicator strips.
 */
export const InstancedPerimeterButtresses = memo(function InstancedPerimeterButtresses({
  buttresses,
  wallStoneTex = null,
}) {
  const pillarRef = useRef(null);
  const blueStripRef = useRef(null);
  const redStripRef = useRef(null);

  const blueItems = useMemo(() => buttresses.filter((_, i) => i % 2 === 0), [buttresses]);
  const redItems = useMemo(() => buttresses.filter((_, i) => i % 2 === 1), [buttresses]);

  useLayoutEffect(() => {
    if (pillarRef.current) {
      buttresses.forEach((b, i) => {
        _dummy.position.set(b.x, 3.2, b.z);
        _dummy.rotation.set(0, b.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        pillarRef.current.setMatrixAt(i, _dummy.matrix);
      });
      pillarRef.current.instanceMatrix.needsUpdate = true;
    }
    if (blueStripRef.current) {
      blueItems.forEach((b, i) => {
        _dummy.position.set(b.x, 5.95, b.z);
        _dummy.rotation.set(0, b.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        blueStripRef.current.setMatrixAt(i, _dummy.matrix);
      });
      blueStripRef.current.instanceMatrix.needsUpdate = true;
    }
    if (redStripRef.current) {
      redItems.forEach((b, i) => {
        _dummy.position.set(b.x, 5.95, b.z);
        _dummy.rotation.set(0, b.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        redStripRef.current.setMatrixAt(i, _dummy.matrix);
      });
      redStripRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [buttresses, blueItems, redItems]);

  return (
    <group>
      <instancedMesh ref={pillarRef} args={[undefined, undefined, buttresses.length]} castShadow receiveShadow frustumCulled={false}>
        <boxGeometry args={[2.2, 6.4, 1.8]} />
        <meshStandardMaterial color={wallStoneTex ? "#CBD5E1" : "#2E3642"} map={wallStoneTex} metalness={0.35} roughness={0.62} />
      </instancedMesh>
      <instancedMesh ref={blueStripRef} args={[undefined, undefined, blueItems.length]} frustumCulled={false}>
        <boxGeometry args={[2.32, 0.14, 1.92]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.2} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={redStripRef} args={[undefined, undefined, redItems.length]} frustumCulled={false}>
        <boxGeometry args={[2.32, 0.14, 1.92]} />
        <meshStandardMaterial color="#F87171" emissive="#DC2626" emissiveIntensity={1.1} roughness={0.3} />
      </instancedMesh>
    </group>
  );
});
