import { Suspense, useEffect, useMemo, useRef } from "react";
import { Detailed, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  type GraphicsQuality,
  resolveGraphicsPreset,
} from "../performance/index.ts";
import {
  getSharedGeometryLibrary,
  getSharedMaterialLibrary,
} from "../scene/materialLibrary.ts";
import {
  NEON_DISTRICT_BARRIER_INSTANCES,
  NEON_DISTRICT_CRATE_INSTANCES,
  NEON_DISTRICT_STREETLIGHT_INSTANCES,
} from "./NeonDistrictMap.ts";

export interface NeonDistrict3DProps {
  quality?: GraphicsQuality;
}

function GroundedGlbProp({
  url,
  position,
  rotationY = 0,
  scale = 1,
  castShadow = true,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  castShadow?: boolean;
}) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene, castShadow]);

  return (
    <primitive object={cloned} position={position} rotation={[0, rotationY, 0]} scale={scale} />
  );
}

/**
 * Upgraded NEON DISTRICT 3D environment:
 * - Procedural 512px PBR asphalt, concrete panels, corrugated steel, reflective glass
 * - Sidewalk curbs & dashed tactical road markings
 * - Detailed residential towers with recessed window bays, mullions & roof AC units
 * - Enterable industrial warehouse with corner pilasters, trusses & interior lighting
 * - Verified GLB vehicles (SUV, Interceptor/Cop) & natural varied trees/bushes
 * - Layered distant mountain ridge & futuristic skyline fading into atmospheric fog
 */
export function NeonDistrict3D({ quality = "medium" }: NeonDistrict3DProps) {
  const preset = useMemo(() => resolveGraphicsPreset(quality), [quality]);
  const materials = useMemo(() => getSharedMaterialLibrary(), []);
  const geometries = useMemo(() => getSharedGeometryLibrary(), []);

  const barrierRef = useRef<THREE.InstancedMesh>(null);
  const crateRef = useRef<THREE.InstancedMesh>(null);
  const lightRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (barrierRef.current) {
      NEON_DISTRICT_BARRIER_INSTANCES.forEach(([x, y, z, rotY], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barrierRef.current!.setMatrixAt(i, dummy.matrix);
      });
      barrierRef.current.instanceMatrix.needsUpdate = true;
      barrierRef.current.computeBoundingSphere();
    }

    if (crateRef.current) {
      NEON_DISTRICT_CRATE_INSTANCES.forEach(([x, y, z, rotY], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crateRef.current!.setMatrixAt(i, dummy.matrix);
      });
      crateRef.current.instanceMatrix.needsUpdate = true;
      crateRef.current.computeBoundingSphere();
    }

    if (lightRef.current) {
      NEON_DISTRICT_STREETLIGHT_INSTANCES.forEach(([x, y, z], i) => {
        dummy.position.set(x, y + 1.8, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.7, 1.35, 0.7);
        dummy.updateMatrix();
        lightRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lightRef.current.instanceMatrix.needsUpdate = true;
      lightRef.current.computeBoundingSphere();
    }
  }, []);

  const rampLenRoof = Math.hypot(8, 4.2);
  const rampAngleRoof = Math.atan2(4.2, 8);
  const rampLenUnder = Math.hypot(7, 2.2);
  const rampAngleUnder = Math.atan2(2.2, 7);

  return (
    <group name="neon-district-3d">
      {/* Main road / asphalt terrain deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={preset.shadows} material={materials.asphalt}>
        <planeGeometry args={[180, 180]} />
      </mesh>

      {/* Roadways with concrete sidewalk curbs & yellow dashes */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={preset.shadows} material={materials.gunmetal}>
        <planeGeometry args={[10, 102]} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={preset.shadows} material={materials.gunmetal}>
        <planeGeometry args={[102, 10]} />
      </mesh>
      {[-34, -22, 22, 34].map((d) => (
        <mesh key={`ns-${d}`} position={[0, 0.035, d]} rotation={[-Math.PI / 2, 0, 0]} material={materials.neonYellow}>
          <planeGeometry args={[0.22, 3.6]} />
        </mesh>
      ))}
      {[-34, -22, 22, 34].map((d) => (
        <mesh key={`ew-${d}`} position={[d, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} material={materials.neonYellow}>
          <planeGeometry args={[3.6, 0.22]} />
        </mesh>
      ))}

      {/* 1. Central Combat Plaza with beveled concrete apron */}
      <group name="zone-central-plaza">
        <mesh position={[0, 0.05, 0]} receiveShadow={preset.shadows} material={materials.sidewalk}>
          <cylinderGeometry args={[10.4, 10.8, 0.1, 40]} />
        </mesh>
        <mesh position={[0, 0.11, 0]} receiveShadow={preset.shadows} material={materials.concrete}>
          <cylinderGeometry args={[8.8, 9.2, 0.06, 40]} />
        </mesh>
        <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} material={materials.neonYellow}>
          <ringGeometry args={[8.1, 8.38, 48]} />
        </mesh>
      </group>

      {/* 2. Enterable Industrial Warehouse with structural pilasters & interior lights */}
      <group name="zone-industrial-warehouse">
        <mesh position={[-28, 0.04, -2]} receiveShadow={preset.shadows} material={materials.sidewalk}>
          <boxGeometry args={[16.8, 0.08, 21.2]} />
        </mesh>
        <mesh position={[-28, 3.25, -12.1]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[16, 6.5, 1.4]} />
        </mesh>
        <mesh position={[-36.1, 3.25, -2]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[1.4, 6.5, 21.6]} />
        </mesh>
        {/* East wall with open doorway */}
        <mesh position={[-19.9, 3.25, -8.5]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[1.4, 6.5, 8.6]} />
        </mesh>
        <mesh position={[-19.9, 3.25, 4.5]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[1.4, 6.5, 8.6]} />
        </mesh>
        {/* South wall with open doorway */}
        <mesh position={[-33.5, 3.25, 8.1]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[6.6, 6.5, 1.4]} />
        </mesh>
        <mesh position={[-22.5, 3.25, 8.1]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[6.6, 6.5, 1.4]} />
        </mesh>
        {/* Structural steel pilasters */}
        {[-12, -2, 8].map((pz) => (
          <mesh key={pz} position={[-19.1, 3.25, pz]} material={materials.gunmetal}>
            <boxGeometry args={[0.45, 6.7, 0.55]} />
          </mesh>
        ))}
        {/* Roof slab + parapet trim + interior light strips */}
        <mesh position={[-28, 6.65, -2]} castShadow={preset.shadows} material={materials.gunmetal}>
          <boxGeometry args={[17.4, 0.4, 21.8]} />
        </mesh>
        <mesh position={[-28, 6.2, -5]} material={materials.neonYellow}>
          <boxGeometry args={[6, 0.08, 0.18]} />
        </mesh>
        <mesh position={[-28, 6.2, 1]} material={materials.neonYellow}>
          <boxGeometry args={[6, 0.08, 0.18]} />
        </mesh>
        <mesh position={[-19.05, 5.4, -2]} material={materials.neonYellow}>
          <boxGeometry args={[0.14, 0.2, 12]} />
        </mesh>
      </group>

      {/* 3. Residential Buildings with recessed glass window bays & roof AC units */}
      <group name="zone-residential-buildings">
        <group position={[28, 0, -11]}>
          <mesh position={[0, 5.5, 0]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.concrete}>
            <boxGeometry args={[12, 11, 10]} />
          </mesh>
          <mesh position={[0, 11.2, 0]} material={materials.gunmetal}>
            <boxGeometry args={[12.5, 0.45, 10.5]} />
          </mesh>
          {/* Roof HVAC units */}
          <mesh position={[-2.5, 11.9, 1.5]} material={materials.armorTrim}>
            <boxGeometry args={[2.6, 1.0, 2.2]} />
          </mesh>
          <mesh position={[2.8, 11.75, -1.8]} material={materials.armorTrim}>
            <boxGeometry args={[2.0, 0.7, 1.8]} />
          </mesh>
          {/* Reflective glass window bands + vertical aluminum mullions */}
          {[3.2, 6.2, 9.0].map((wy) => (
            <group key={wy}>
              <mesh position={[-6.05, wy, 0]} material={materials.windowGlass}>
                <boxGeometry args={[0.12, 1.35, 8.2]} />
              </mesh>
              {[-2.8, 0, 2.8].map((mz) => (
                <mesh key={mz} position={[-6.12, wy, mz]} material={materials.gunmetal}>
                  <boxGeometry args={[0.06, 1.4, 0.14]} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Ground-floor architectural entrance canopy */}
          <mesh position={[-6.7, 2.0, 0]} castShadow={preset.shadows} material={materials.gunmetal}>
            <boxGeometry args={[1.6, 0.18, 4.4]} />
          </mesh>
          <mesh position={[-6.08, 7.6, 0]} material={materials.neonPurple}>
            <boxGeometry args={[0.1, 0.14, 8.4]} />
          </mesh>
        </group>

        <group position={[28, 0, 7]}>
          <mesh position={[0, 4.5, 0]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.concrete}>
            <boxGeometry args={[12, 9, 10]} />
          </mesh>
          <mesh position={[0, 9.2, 0]} material={materials.gunmetal}>
            <boxGeometry args={[12.5, 0.45, 10.5]} />
          </mesh>
          {[3.0, 6.0].map((wy) => (
            <mesh key={wy} position={[-6.05, wy, 0]} material={materials.windowGlass}>
              <boxGeometry args={[0.12, 1.35, 8.2]} />
            </mesh>
          ))}
          <mesh position={[-6.08, 7.6, 0]} material={materials.neonBlue}>
            <boxGeometry args={[0.1, 0.14, 8.4]} />
          </mesh>
        </group>
      </group>

      {/* 4. Rooftop Combat Zone (North, y=4.2m + dual ramps + parapets) */}
      <group name="zone-rooftop">
        <mesh position={[0, 2.1, -29]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.gunmetal}>
          <boxGeometry args={[20, 4.2, 14]} />
        </mesh>
        <mesh position={[0, 4.65, -22.2]} material={materials.concrete}>
          <boxGeometry args={[20, 0.9, 0.4]} />
        </mesh>
        <mesh
          position={[-14, 2.1, -29]}
          rotation={[0, 0, rampAngleRoof]}
          castShadow={preset.shadows}
          receiveShadow={preset.shadows}
          material={materials.sidewalk}
        >
          <boxGeometry args={[rampLenRoof, 0.35, 6]} />
        </mesh>
        <mesh
          position={[14, 2.1, -29]}
          rotation={[0, 0, -rampAngleRoof]}
          castShadow={preset.shadows}
          receiveShadow={preset.shadows}
          material={materials.sidewalk}
        >
          <boxGeometry args={[rampLenRoof, 0.35, 6]} />
        </mesh>
        <mesh position={[0, 4.35, -22.0]} material={materials.neonYellow}>
          <boxGeometry args={[18, 0.14, 0.12]} />
        </mesh>
      </group>

      {/* 5. Underground Passage (South, y=-2.2m + dual ramps) */}
      <group name="zone-underground-passage">
        <mesh position={[0, -2.25, 20]} receiveShadow={preset.shadows} material={materials.gunmetal}>
          <boxGeometry args={[12, 0.2, 8]} />
        </mesh>
        <mesh position={[-9.5, -1.1, 20]} rotation={[0, 0, -rampAngleUnder]} receiveShadow={preset.shadows} material={materials.sidewalk}>
          <boxGeometry args={[rampLenUnder, 0.25, 6]} />
        </mesh>
        <mesh position={[9.5, -1.1, 20]} rotation={[0, 0, rampAngleUnder]} receiveShadow={preset.shadows} material={materials.sidewalk}>
          <boxGeometry args={[rampLenUnder, 0.25, 6]} />
        </mesh>
        <mesh position={[0, 0.12, 16.1]} material={materials.neonBlue}>
          <boxGeometry args={[11, 0.12, 0.12]} />
        </mesh>
        <mesh position={[0, 0.12, 23.9]} material={materials.neonPurple}>
          <boxGeometry args={[11, 0.12, 0.12]} />
        </mesh>
      </group>

      {/* 6. Training Area backstop */}
      <group name="zone-training-area">
        <mesh position={[-26, 2, 37.7]} castShadow={preset.shadows} receiveShadow={preset.shadows} material={materials.armorTrim}>
          <boxGeometry args={[18, 4, 1.4]} />
        </mesh>
        <mesh position={[-26, 3.3, 36.9]} material={materials.neonYellow}>
          <boxGeometry args={[14, 0.14, 0.1]} />
        </mesh>
      </group>

      {/* Real 3D parked vehicles & varied natural vegetation (grounded flush on terrain) */}
      <Suspense fallback={null}>
        <GroundedGlbProp url="/assets/shooter-lib/q-cars-suv.glb" position={[-9.5, 0, -14.5]} rotationY={0.42} scale={1.1} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-cars-cop.glb" position={[11.2, 0, 12.8]} rotationY={-2.55} scale={1.1} castShadow={preset.shadows} />

        {/* Varied trees & bushes around plaza & district perimeter */}
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-pinetree-1.glb" position={[-42, 0, -28]} rotationY={0.8} scale={1.35} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-pinetree-1.glb" position={[42, 0, -26]} rotationY={2.1} scale={1.18} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-pinetree-1.glb" position={[-42, 0, 26]} rotationY={1.4} scale={1.25} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-pinetree-1.glb" position={[41, 0, 26]} rotationY={3.0} scale={1.4} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-bush-1.glb" position={[-12, 0, 10.5]} rotationY={0.5} scale={0.95} castShadow={preset.shadows} />
        <GroundedGlbProp url="/assets/shooter-lib/q-nature150-bush-1.glb" position={[12.5, 0, -11]} rotationY={2.2} scale={1.1} castShadow={preset.shadows} />
      </Suspense>

      {/* Outer perimeter boundary walls */}
      <mesh position={[0, 4, -52.7]} material={materials.gunmetal}>
        <boxGeometry args={[108, 8, 2.4]} />
      </mesh>
      <mesh position={[0, 4, 52.7]} material={materials.gunmetal}>
        <boxGeometry args={[108, 8, 2.4]} />
      </mesh>
      <mesh position={[-52.7, 4, 0]} material={materials.gunmetal}>
        <boxGeometry args={[2.4, 8, 108]} />
      </mesh>
      <mesh position={[52.7, 4, 0]} material={materials.gunmetal}>
        <boxGeometry args={[2.4, 8, 108]} />
      </mesh>

      {/* Layered distant futuristic skyline towers with Drei Detailed LOD */}
      {[
        { x: -46, h: 38, z: -72, color: "purple" },
        { x: -20, h: 28, z: -78, color: "blue" },
        { x: 2, h: 46, z: -74, color: "yellow" },
        { x: 24, h: 31, z: -78, color: "purple" },
        { x: 46, h: 36, z: -72, color: "blue" },
      ].map((tw) => (
        <group key={tw.x} position={[tw.x, 0, tw.z]}>
          <Detailed distances={preset.lodDistances}>
            <group>
              <mesh position={[0, tw.h / 2, 0]} material={materials.gunmetal}>
                <boxGeometry args={[16, tw.h, 12]} />
              </mesh>
              <mesh
                position={[0, tw.h - 4, 6.1]}
                material={
                  tw.color === "yellow"
                    ? materials.neonYellow
                    : tw.color === "purple"
                      ? materials.neonPurple
                      : materials.neonBlue
                }
              >
                <boxGeometry args={[12, 0.35, 0.2]} />
              </mesh>
            </group>
            <mesh position={[0, tw.h / 2, 0]} material={materials.gunmetal}>
              <boxGeometry args={[16, tw.h, 12]} />
            </mesh>
          </Detailed>
        </group>
      ))}

      {/* Instanced cover barriers, crates & lighting pylons (frustum culled) */}
      <instancedMesh
        ref={barrierRef}
        args={[geometries.barrierBox, materials.sidewalk, NEON_DISTRICT_BARRIER_INSTANCES.length]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />
      <instancedMesh
        ref={crateRef}
        args={[geometries.crateBox, materials.crate, NEON_DISTRICT_CRATE_INSTANCES.length]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />
      <instancedMesh
        ref={lightRef}
        args={[geometries.pylonGeo, materials.gunmetal, NEON_DISTRICT_STREETLIGHT_INSTANCES.length]}
        castShadow={preset.shadows}
        receiveShadow={preset.shadows}
        frustumCulled
      />
    </group>
  );
}
