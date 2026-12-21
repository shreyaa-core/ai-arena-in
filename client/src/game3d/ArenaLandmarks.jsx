import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import {
  getArenaBillboardTexture,
  getBannerTexture,
  getHazardStripeTexture,
} from "./textures3d.js";

/**
 * Iconic central Orbital Citadel Spire with dual slowly rotating floating halo rings
 * rising above the futuristic valley skyline.
 */
export const OrbitalCitadelSpire = memo(function OrbitalCitadelSpire({ position = [0, 0, -126] }) {
  const innerRingRef = useRef(null);
  const outerRingRef = useRef(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (innerRingRef.current) innerRingRef.current.rotation.z += dt * 0.14;
    if (outerRingRef.current) outerRingRef.current.rotation.z -= dt * 0.08;
  });

  return (
    <group position={position}>
      {/* Massive Stepped Base & Central Citadel Tower */}
      <mesh position={[0, 14, 0]}>
        <boxGeometry args={[28, 28, 28]} />
        <meshStandardMaterial color="#3A4C63" metalness={0.55} roughness={0.42} />
      </mesh>
      <mesh position={[0, 34, 0]}>
        <cylinderGeometry args={[6.5, 11.5, 36, 8]} />
        <meshStandardMaterial color="#4D627C" metalness={0.62} roughness={0.34} />
      </mesh>
      <mesh position={[0, 58, 0]}>
        <cylinderGeometry args={[2.2, 6.2, 32, 8]} />
        <meshStandardMaterial color="#647B96" metalness={0.68} roughness={0.3} />
      </mesh>
      {/* Glowing Cyan Core Strips */}
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ry, i) => (
        <mesh key={i} position={[Math.sin(ry) * 4.4, 42, Math.cos(ry) * 4.4]} rotation={[0, ry, 0]}>
          <boxGeometry args={[1.1, 46, 0.6]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={1.65} />
        </mesh>
      ))}
      {/* Spire Needle Tip */}
      <mesh position={[0, 82, 0]}>
        <cylinderGeometry args={[0.35, 1.4, 24, 6]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.78} roughness={0.25} />
      </mesh>

      {/* Dual Floating Concentric Orbital Halo Rings */}
      <group position={[0, 52, 0]} rotation={[Math.PI * 0.48, 0, 0.08]}>
        <mesh ref={outerRingRef}>
          <torusGeometry args={[34, 1.5, 10, 48]} />
          <meshStandardMaterial color="#6B829D" metalness={0.65} roughness={0.32} />
        </mesh>
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[33.2, 0.35, 6, 48]} />
          <meshStandardMaterial color="#7DD3FC" emissive="#0EA5E9" emissiveIntensity={1.3} />
        </mesh>
        <mesh ref={innerRingRef}>
          <torusGeometry args={[23, 0.9, 8, 40]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.28} />
        </mesh>
      </group>
    </group>
  );
});

/**
 * Lightweight patrolling futuristic transport dropship cruising high across the sky.
 */
export const PatrollingDropship = memo(function PatrollingDropship() {
  const shipRef = useRef(null);
  const tRef = useRef(0.35);

  useFrame((_, delta) => {
    tRef.current += Math.min(delta, 0.05) * 0.09;
    if (!shipRef.current) return;
    const a = tRef.current;
    const x = Math.cos(a) * 62;
    const z = Math.sin(a) * 44 - 38;
    const y = 27 + Math.sin(a * 2) * 1.8;
    shipRef.current.position.set(x, y, z);
    shipRef.current.rotation.set(0.04, -a, Math.sin(a) * 0.14);
  });

  return (
    <group ref={shipRef} position={[34, 28, -42]} scale={1.15}>
      <mesh>
        <boxGeometry args={[3.4, 1.4, 7.6]} />
        <meshStandardMaterial color="#3B495C" metalness={0.65} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.35, 3.2]}>
        <boxGeometry args={[2.2, 0.75, 2.2]} />
        <meshStandardMaterial color="#0F172A" metalness={0.9} roughness={0.12} />
      </mesh>
      {/* Swept Wings & Glowing Engine Nacelles */}
      <mesh position={[0, -0.1, -0.6]}>
        <boxGeometry args={[10.4, 0.32, 2.8]} />
        <meshStandardMaterial color="#4B5B70" metalness={0.68} roughness={0.34} />
      </mesh>
      {[-4.2, 4.2].map((ex, i) => (
        <group key={i} position={[ex, -0.2, -1.6]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.55, 0.65, 2.6, 8]} />
            <meshStandardMaterial color="#273240" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, -1.35]}>
            <sphereGeometry args={[0.42, 8, 8]} />
            <meshStandardMaterial color="#7DD3FC" emissive="#0EA5E9" emissiveIntensity={2.0} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

/**
 * Monumental armored wall billboard displaying the glowing red 'AI ARENA' emblem & title.
 */
export const ArenaBillboardWall = memo(function ArenaBillboardWall({
  position = [-14.5, 0, 14],
  rotation = [0, 0.42, 0],
}) {
  const billboardTex = useMemo(() => getArenaBillboardTexture(), []);
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[5.4, 3.1, 0.85]} position={[0, 3.1, 0]} />
      <mesh position={[0, 3.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[11.2, 6.2, 1.5]} />
        <meshStandardMaterial color="#27313F" metalness={0.55} roughness={0.44} />
      </mesh>
      <mesh position={[0, 6.45, 0]} castShadow>
        <boxGeometry args={[11.8, 0.55, 1.85]} />
        <meshStandardMaterial color="#1E2631" metalness={0.68} roughness={0.36} />
      </mesh>
      <mesh position={[0, 3.15, 0.78]}>
        <planeGeometry args={[10.2, 5.2]} />
        <meshStandardMaterial
          map={billboardTex}
          emissive="#EF4444"
          emissiveMap={billboardTex}
          emissiveIntensity={0.45}
          roughness={0.28}
          metalness={0.35}
        />
      </mesh>
    </RigidBody>
  );
});

/**
 * Concrete tactical monolith pillar with yellow/black hazard base & hanging red 'A' banner.
 */
export const BannerMonolith = memo(function BannerMonolith({
  position = [13, 0, 26],
  rotation = [0, -0.25, 0],
}) {
  const bannerTex = useMemo(() => getBannerTexture(), []);
  const hazardTex = useMemo(() => getHazardStripeTexture(2), []);
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[1.65, 3.8, 1.65]} position={[0, 3.8, 0]} />
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.45, 0.9, 3.45]} />
        <meshStandardMaterial map={hazardTex} roughness={0.7} />
      </mesh>
      <mesh position={[0, 4.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 6.5, 3.2]} />
        <meshStandardMaterial color="#9BA3AC" roughness={0.82} metalness={0.14} />
      </mesh>
      <mesh position={[0, 7.52, 0]} castShadow>
        <boxGeometry args={[3.48, 0.34, 3.48]} />
        <meshStandardMaterial color="#27313F" metalness={0.62} roughness={0.38} />
      </mesh>
      {/* Hanging Red 'A' Banner on Front Face */}
      <mesh position={[0, 5.45, 1.64]}>
        <planeGeometry args={[1.55, 3.0]} />
        <meshStandardMaterial map={bannerTex} roughness={0.62} side={2} />
      </mesh>
      <mesh position={[0, 5.45, -1.64]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.55, 3.0]} />
        <meshStandardMaterial map={bannerTex} roughness={0.62} side={2} />
      </mesh>
    </RigidBody>
  );
});

/**
 * Hexagonal armored sci-fi bridge archway portal with glowing cyan inner trim lighting.
 */
export const HexBridgeGate = memo(function HexBridgeGate({ z = 29.6 }) {
  return (
    <group position={[0, 0, z]}>
      {/* Vertical Side Legs */}
      {[-5.2, 5.2].map((gx, i) => (
        <group key={i} position={[gx, 0, 0]}>
          <mesh position={[0, 2.2, 0]} castShadow>
            <boxGeometry args={[0.95, 3.6, 1.25]} />
            <meshStandardMaterial color="#273242" metalness={0.68} roughness={0.34} />
          </mesh>
          {/* Angled Shoulder Strut */}
          <mesh position={[i === 0 ? 0.65 : -0.65, 4.45, 0]} rotation={[0, 0, i === 0 ? -0.58 : 0.58]} castShadow>
            <boxGeometry args={[0.95, 2.45, 1.22]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.36} />
          </mesh>
          {/* Glowing Cyan Inner Strip */}
          <mesh position={[i === 0 ? 0.48 : -0.48, 2.25, 0]}>
            <boxGeometry args={[0.14, 3.1, 1.28]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[0, 5.45, 0]}>
            <boxGeometry args={[0.7, 0.2, 0.8]} />
            <meshStandardMaterial color="#F87171" emissive="#EF4444" emissiveIntensity={1.35} />
          </mesh>
        </group>
      ))}
      {/* Armored Top Beam */}
      <mesh position={[0, 5.35, 0]} castShadow>
        <boxGeometry args={[8.6, 0.92, 1.32]} />
        <meshStandardMaterial color="#232D3B" metalness={0.72} roughness={0.32} />
      </mesh>
      <mesh position={[0, 4.86, 0]}>
        <boxGeometry args={[7.2, 0.14, 1.36]} />
        <meshStandardMaterial color="#7DD3FC" emissive="#0284C7" emissiveIntensity={1.55} />
      </mesh>
    </group>
  );
});

/**
 * Yellow-and-charcoal armored tactical supply crate matching the concept image.
 */
export const YellowTrimCrate = memo(function YellowTrimCrate({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}>
      <CuboidCollider args={[0.75 * scale, 0.52 * scale, 0.5 * scale]} position={[0, 0.52 * scale, 0]} />
      <group scale={scale}>
        <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.45, 0.96, 0.95]} />
          <meshStandardMaterial color="#2A313C" metalness={0.55} roughness={0.48} />
        </mesh>
        {/* Bold Yellow Corner Frame Trim */}
        <mesh position={[0, 0.98, 0]} castShadow>
          <boxGeometry args={[1.52, 0.12, 1.02]} />
          <meshStandardMaterial color="#EAB308" metalness={0.38} roughness={0.45} />
        </mesh>
        {[-0.72, 0.72].map((cx, i) => (
          <mesh key={i} position={[cx, 0.5, 0]}>
            <boxGeometry args={[0.1, 1.0, 1.0]} />
            <meshStandardMaterial color="#EAB308" metalness={0.38} roughness={0.45} />
          </mesh>
        ))}
      </group>
    </RigidBody>
  );
});
