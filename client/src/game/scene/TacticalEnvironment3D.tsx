import { useEffect, useMemo, useRef } from "react";
import { Detailed } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  type GraphicsQuality,
  resolveGraphicsPreset,
} from "../performance/index.ts";
import {
  getSharedGeometryLibrary,
  getSharedMaterialLibrary,
} from "./materialLibrary.ts";

export interface TacticalEnvironment3DProps {
  quality?: GraphicsQuality;
}

const CRATE_POSITIONS: readonly [number, number, number, number][] = [
  [-9.5, 0.65, 5.5, 0.18],
  [-8.0, 0.65, 4.9, -0.12],
  [-8.8, 1.95, 5.2, 0.08],
  [9.8, 0.65, 6.0, -0.2],
  [11.2, 0.65, 5.0, 0.14],
  [-13.5, 0.65, -7.5, 0.25],
  [13.5, 0.65, -7.5, -0.22],
  [0.0, 0.65, -16.5, 0.0],
  [-2.0, 0.65, -16.5, 0.08],
  [2.0, 0.65, -16.5, -0.06],
];

const BARRIER_POSITIONS: readonly [number, number, number, number][] = [
  [-6.5, 0.575, 1.0, 0.25],
  [6.5, 0.575, 1.0, -0.25],
  [-10.5, 0.575, -11.5, 0.1],
  [10.5, 0.575, -11.5, -0.1],
  [0, 0.575, -8.5, 0],
];

const PYLON_POSITIONS: readonly [number, number, number][] = [
  [-18, 1.8, -14],
  [18, 1.8, -14],
  [-18, 1.8, 4],
  [18, 1.8, 4],
  [-24, 1.8, -24],
  [24, 1.8, -24],
];

/**
 * Reusable real-3D tactical environment showcasing PBR materials,
 * InstancedMesh batching, frustum culling, Drei Detailed LOD towers,
 * and controlled neon yellow/purple/blue architectural accents.
 */
export function TacticalEnvironment3D({ quality = "medium" }: TacticalEnvironment3DProps) {
  const preset = useMemo(() => resolveGraphicsPreset(quality), [quality]);
  const materials = useMemo(() => getSharedMaterialLibrary(), []);
  const geometries = useMemo(() => getSharedGeometryLibrary(), []);

  const crateMeshRef = useRef<THREE.InstancedMesh>(null);
  const barrierMeshRef = useRef<THREE.InstancedMesh>(null);
  const pylonMeshRef = useRef<THREE.InstancedMesh>(null);
  const beaconRingRef = useRef<THREE.Mesh>(null);

  const visibleCrates = Math.max(4, Math.round(CRATE_POSITIONS.length * preset.instancingDensity));
  const visibleBarriers = Math.max(
    3,
    Math.round(BARRIER_POSITIONS.length * preset.instancingDensity),
  );
  const visiblePylons = Math.max(4, Math.round(PYLON_POSITIONS.length * preset.instancingDensity));

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (crateMeshRef.current) {
      for (let i = 0; i < visibleCrates; i++) {
        const [x, y, z, rotY] = CRATE_POSITIONS[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crateMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      crateMeshRef.current.instanceMatrix.needsUpdate = true;
      crateMeshRef.current.computeBoundingSphere();
    }

    if (barrierMeshRef.current) {
      for (let i = 0; i < visibleBarriers; i++) {
        const [x, y, z, rotY] = BARRIER_POSITIONS[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barrierMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      barrierMeshRef.current.instanceMatrix.needsUpdate = true;
      barrierMeshRef.current.computeBoundingSphere();
    }

    if (pylonMeshRef.current) {
      for (let i = 0; i < visiblePylons; i++) {
        const [x, y, z] = PYLON_POSITIONS[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pylonMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      pylonMeshRef.current.instanceMatrix.needsUpdate = true;
      pylonMeshRef.current.computeBoundingSphere();
    }
  }, [visibleCrates, visibleBarriers, visiblePylons]);

  useFrame((_, delta) => {
    if (beaconRingRef.current) {
      beaconRingRef.current.rotation.z += Math.min(delta, 0.05) * 0.35;
    }
  });

  return (
    <group name="tactical-environment-3d">
      {/* Ground deck */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={preset.shadows}
        material={materials.asphalt}
      >
        <planeGeometry args={[180, 180]} />
      </mesh>

      {/* Elevated central tactical platform */}
      <mesh
        position={[0, 0.14, 0]}
        receiveShadow={preset.shadows}
        castShadow={preset.shadows}
        material={materials.gunmetal}
      >
        <cylinderGeometry args={[6.4, 6.8, 0.28, 32]} />
      </mesh>
      <mesh
        ref={beaconRingRef}
        position={[0, 0.3, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.neonYellow}
      >
        <ringGeometry args={[5.55, 5.82, 48]} />
      </mesh>

      {/* Rear futuristic command structure with LOD */}
      <group position={[0, 0, -24]}>
        <Detailed distances={preset.lodDistances}>
          {/* High detail LOD */}
          <group>
            <mesh
              position={[0, 4.5, 0]}
              castShadow={preset.shadows}
              receiveShadow={preset.shadows}
              material={materials.concrete}
            >
              <boxGeometry args={[22, 9, 8]} />
            </mesh>
            <mesh position={[0, 9.2, 0]} material={materials.gunmetal}>
              <boxGeometry args={[24, 0.65, 9.2]} />
            </mesh>
            <mesh position={[-7.5, 4.5, 4.08]} material={materials.neonPurple}>
              <boxGeometry args={[0.25, 6.8, 0.14]} />
            </mesh>
            <mesh position={[7.5, 4.5, 4.08]} material={materials.neonBlue}>
              <boxGeometry args={[0.25, 6.8, 0.14]} />
            </mesh>
            <mesh position={[0, 7.6, 4.08]} material={materials.neonYellow}>
              <boxGeometry args={[11.5, 0.2, 0.14]} />
            </mesh>
          </group>
          {/* Medium detail LOD */}
          <group>
            <mesh position={[0, 4.5, 0]} material={materials.concrete}>
              <boxGeometry args={[22, 9, 8]} />
            </mesh>
            <mesh position={[0, 7.6, 4.08]} material={materials.neonYellow}>
              <boxGeometry args={[11.5, 0.2, 0.14]} />
            </mesh>
          </group>
          {/* Far simplified LOD */}
          <mesh position={[0, 4.5, 0]} material={materials.gunmetal}>
            <boxGeometry args={[22, 9, 8]} />
          </mesh>
        </Detailed>
      </group>

      {/* Flanking tactical arches */}
      <group position={[-15, 0, -10]} rotation={[0, 0.32, 0]}>
        <mesh
          position={[0, 3.2, 0]}
          castShadow={preset.shadows}
          receiveShadow={preset.shadows}
          material={materials.armorTrim}
        >
          <boxGeometry args={[6.5, 6.4, 2.2]} />
        </mesh>
        <mesh position={[0, 5.4, 1.15]} material={materials.neonPurple}>
          <boxGeometry args={[5.4, 0.16, 0.12]} />
        </mesh>
      </group>

      <group position={[15, 0, -10]} rotation={[0, -0.32, 0]}>
        <mesh
          position={[0, 3.2, 0]}
          castShadow={preset.shadows}
          receiveShadow={preset.shadows}
          material={materials.armorTrim}
        >
          <boxGeometry args={[6.5, 6.4, 2.2]} />
        </mesh>
        <mesh position={[0, 5.4, 1.15]} material={materials.neonBlue}>
          <boxGeometry args={[5.4, 0.16, 0.12]} />
        </mesh>
      </group>

      {/* Instanced tactical cover crates (frustum culled) */}
      <instancedMesh
        ref={crateMeshRef}
        args={[geometries.crateBox, materials.crate, visibleCrates]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />

      {/* Instanced low tactical barriers */}
      <instancedMesh
        ref={barrierMeshRef}
        args={[geometries.barrierBox, materials.concrete, visibleBarriers]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />

      {/* Instanced perimeter lighting pylons */}
      <instancedMesh
        ref={pylonMeshRef}
        args={[geometries.pylonGeo, materials.gunmetal, visiblePylons]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />
    </group>
  );
}
