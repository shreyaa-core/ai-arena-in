import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { ShooterAssetProp } from "./ShooterLibAssets.jsx";
import { YellowTrimCrate } from "./ArenaLandmarks.jsx";
import {
  getBannerTexture,
  getConcretePanelTexture,
  getFortressWallTextures,
  getHazardStripeTexture,
  getTunnelStencilTexture,
} from "./textures3d.js";

/**
 * Six interconnected, explorable 3D areas modeled from the six-view concept:
 * 1. Central Plaza  2. Garage Area  3. Corridor Route
 * 4. Rooftop Sniper Point  5. Underground Tunnel (B1)  6. Reactor Zone
 */
export { MAP_ZONES } from "./mapZones.js";

function RotatingRadarDish({ position = [0, 0, 0] }) {
  const dishRef = useRef(null);
  useFrame((_, delta) => {
    if (dishRef.current) dishRef.current.rotation.y += Math.min(delta, 0.05) * 0.28;
  });
  return (
    <group position={position}>
      {/* Truss Pedestal */}
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.65, 2.8, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.68} roughness={0.38} />
      </mesh>
      <group ref={dishRef} position={[0, 3.0, 0]}>
        <mesh rotation={[Math.PI * 0.34, 0, 0]} castShadow>
          <cylinderGeometry args={[2.1, 0.35, 0.72, 16, 1, true]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.55} roughness={0.35} side={2} />
        </mesh>
        <mesh position={[0, 0.6, 0.65]} rotation={[Math.PI * 0.34, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 1.5, 6]} />
          <meshStandardMaterial color="#1F2937" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.15, 1.15]}>
          <sphereGeometry args={[0.16, 8, 8]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={1.5} />
        </mesh>
      </group>
    </group>
  );
}

export const ArenaSixZones = memo(function ArenaSixZones() {
  const concreteTex = useMemo(() => getConcretePanelTexture(3, 3), []);
  const wallTex = useMemo(() => getFortressWallTextures(3, 1), []);
  const bannerTex = useMemo(() => getBannerTexture(), []);
  const hazardTex = useMemo(() => getHazardStripeTexture(3), []);
  const b1Tex = useMemo(() => getTunnelStencilTexture("B1"), []);

  return (
    <group>
      {/* 1. CENTRAL PLAZA — Yellow Tactical SUV + Plaza Trim Crates */}
      <ShooterAssetProp
        name="q-cars-suv"
        position={[-7.5, 0, 8.2]}
        rotation={[0, 0.65, 0]}
        fitSize={4.4}
        tintHex="#D99B26"
      />
      <RigidBody type="fixed" position={[-7.5, 0, 8.2]} rotation={[0, 0.65, 0]} colliders={false}>
        <CuboidCollider args={[1.15, 0.85, 2.2]} position={[0, 0.85, 0]} />
      </RigidBody>
      <YellowTrimCrate position={[6.8, 0, 6.8]} rotation={[0, -0.3, 0]} scale={0.95} />
      <YellowTrimCrate position={[-6.8, 0, -6.5]} rotation={[0, 0.4, 0]} scale={0.95} />

      {/* 2. GARAGE AREA (West Sector x:-25, z:12) + 4. ROOFTOP SNIPER POINT (y:3.2m) */}
      <group position={[-25, 0, 12]}>
        {/* Concrete Garage Floor Apron */}
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[15.5, 0.04, 13.5]} />
          <meshStandardMaterial color="#CBD5E1" map={concreteTex} roughness={0.62} metalness={0.28} />
        </mesh>
        {/* Back & Side Armored Garage Walls (East bay open for drive-in/walk-in!) */}
        <RigidBody type="fixed" position={[-6.8, 1.65, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.9, 3.3, 12.2]} />
            <meshStandardMaterial map={wallTex.map} bumpMap={wallTex.bumpMap} bumpScale={0.14} roughness={0.78} />
          </mesh>
        </RigidBody>
        <RigidBody type="fixed" position={[0, 1.65, -5.8]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[14.2, 3.3, 0.9]} />
            <meshStandardMaterial map={wallTex.map} bumpMap={wallTex.bumpMap} bumpScale={0.14} roughness={0.78} />
          </mesh>
        </RigidBody>
        {/* Red Vertical Bay Accent Light Strips */}
        {[-3.2, 3.2].map((rz, i) => (
          <mesh key={`g-led-${i}`} position={[-6.3, 1.65, rz]}>
            <boxGeometry args={[0.08, 2.2, 0.2]} />
            <meshStandardMaterial color="#F87171" emissive="#EF4444" emissiveIntensity={1.45} />
          </mesh>
        ))}
        {/* Sleek Red Sports Car Parked in Garage Bay */}
        <ShooterAssetProp name="q-cars-sportscar" position={[-1.0, 0, 0.4]} rotation={[0, Math.PI / 2, 0]} fitSize={4.2} tintHex="#DC2626" />
        <RigidBody type="fixed" position={[-1.0, 0, 0.4]} rotation={[0, Math.PI / 2, 0]} colliders={false}>
          <CuboidCollider args={[1.0, 0.65, 2.1]} position={[0, 0.65, 0]} />
        </RigidBody>
        {/* Hanging Red 'A' Banner on Front North Pilaster */}
        <mesh position={[6.5, 4.4, -5.1]} castShadow>
          <boxGeometry args={[1.8, 3.6, 1.8]} />
          <meshStandardMaterial color="#334155" roughness={0.75} metalness={0.3} />
        </mesh>
        <mesh position={[7.42, 4.4, -5.1]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[1.4, 2.6]} />
          <meshStandardMaterial map={bannerTex} side={2} roughness={0.6} />
        </mesh>
        {/* Garage Entry Yellow-Trim Cover Crates */}
        <YellowTrimCrate position={[5.6, 0, 4.2]} rotation={[0, -0.25, 0]} scale={0.9} />
        <YellowTrimCrate position={[-4.5, 0, 4.5]} rotation={[0, 0.15, 0]} scale={0.95} />

        {/* 4. ROOFTOP SNIPER POINT — Walkable Upper Deck (y = 3.2m) */}
        <RigidBody type="fixed" position={[0, 3.2, 0]} colliders={false}>
          <CuboidCollider args={[7.1, 0.18, 6.1]} position={[0, 0, 0]} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[14.2, 0.36, 12.2]} />
            <meshStandardMaterial color="#B8C4D4" map={concreteTex} metalness={0.35} roughness={0.6} />
          </mesh>
        </RigidBody>
        {/* Climbable Concrete Access Ramp (South side climbing to Rooftop Sniper Point) */}
        <RigidBody type="fixed" position={[2.2, 1.6, 8.8]} rotation={[0.49, 0, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[3.4, 0.28, 7.2]} />
            <meshStandardMaterial color="#94A3B8" map={concreteTex} roughness={0.72} />
          </mesh>
        </RigidBody>
        {/* Low Rooftop Parapets & Hazard Edge Trim */}
        <mesh position={[0, 3.85, -5.9]} castShadow>
          <boxGeometry args={[14.2, 0.9, 0.36]} />
          <meshStandardMaterial color="#27313F" metalness={0.55} roughness={0.45} />
        </mesh>
        <mesh position={[6.9, 3.85, 0]} castShadow>
          <boxGeometry args={[0.36, 0.9, 12.2]} />
          <meshStandardMaterial color="#27313F" metalness={0.55} roughness={0.45} />
        </mesh>
        {/* Rooftop Sniper Cover Crates, Comms Antenna & Rotating Radar Dish */}
        <YellowTrimCrate position={[4.2, 3.38, -2.5]} rotation={[0, 0.12, 0]} scale={0.9} />
        <YellowTrimCrate position={[3.2, 3.38, 2.8]} rotation={[0, -0.2, 0]} scale={0.85} />
        <RotatingRadarDish position={[-3.2, 3.38, -2.4]} />
        <group position={[-4.5, 3.38, 3.2]}>
          <mesh position={[0, 4.2, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.38, 8.4, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.32} />
          </mesh>
          <mesh position={[0, 8.5, 0]}>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshStandardMaterial color="#F87171" emissive="#EF4444" emissiveIntensity={1.6} />
          </mesh>
        </group>
      </group>

      {/* 3. CORRIDOR ROUTE — Overhead Hexagonal Overpass Walkway with Orange-Red Portal Lights */}
      <group position={[-17, 0, -18]}>
        {/* Flanking Concrete Corridor Side Walls */}
        <RigidBody type="fixed" position={[-6.2, 2.0, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.8, 4.0, 14]} />
            <meshStandardMaterial map={wallTex.map} bumpMap={wallTex.bumpMap} bumpScale={0.14} roughness={0.78} />
          </mesh>
        </RigidBody>
        <RigidBody type="fixed" position={[6.2, 2.0, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.8, 4.0, 14]} />
            <meshStandardMaterial map={wallTex.map} bumpMap={wallTex.bumpMap} bumpScale={0.14} roughness={0.78} />
          </mesh>
        </RigidBody>
        {/* Overhead Walkway Deck Crossing the Corridor */}
        <RigidBody type="fixed" position={[0, 4.25, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[13.2, 0.65, 4.2]} />
            <meshStandardMaterial color="#27313F" metalness={0.62} roughness={0.38} />
          </mesh>
        </RigidBody>
        {/* Glowing Orange-Red Inner Portal Ribs */}
        {[-1.9, 1.9].map((rz, i) => (
          <mesh key={`c-rib-${i}`} position={[0, 3.85, rz]}>
            <boxGeometry args={[10.8, 0.16, 0.22]} />
            <meshStandardMaterial color="#FB923C" emissive="#EA580C" emissiveIntensity={1.45} />
          </mesh>
        ))}
        {/* Hanging Red 'A' Banner & Vertical Blue Light Strip */}
        <mesh position={[-5.72, 2.6, 4.2]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[1.35, 2.5]} />
          <meshStandardMaterial map={bannerTex} side={2} roughness={0.6} />
        </mesh>
        <mesh position={[5.72, 2.5, -3.5]}>
          <boxGeometry args={[0.1, 2.2, 0.16]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.4} />
        </mesh>
        <YellowTrimCrate position={[-4.6, 0, -4.5]} scale={0.9} />
        <YellowTrimCrate position={[4.6, 0, 4.8]} scale={0.9} />
      </group>

      {/* 5. UNDERGROUND TUNNEL (B1) — Drive-Through Armored Tunnel with Alternating Blue/Red LED Ribs */}
      <group position={[20, 0, 17]}>
        {/* Concrete Tunnel Floor */}
        <mesh position={[0, 0.025, 0]} receiveShadow>
          <boxGeometry args={[9.0, 0.05, 18.0]} />
          <meshStandardMaterial color="#252C36" roughness={0.68} metalness={0.25} />
        </mesh>
        {/* Left & Right Heavy Concrete Tunnel Walls with 'B1' Stencil */}
        <RigidBody type="fixed" position={[-4.2, 2.35, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.8, 4.7, 18.0]} />
            <meshStandardMaterial map={b1Tex} roughness={0.78} />
          </mesh>
        </RigidBody>
        <RigidBody type="fixed" position={[4.2, 2.35, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.8, 4.7, 18.0]} />
            <meshStandardMaterial map={b1Tex} roughness={0.78} />
          </mesh>
        </RigidBody>
        {/* Tunnel Armored Roof Deck */}
        <RigidBody type="fixed" position={[0, 4.85, 0]} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[9.4, 0.65, 18.4]} />
            <meshStandardMaterial color="#1F2834" metalness={0.68} roughness={0.38} />
          </mesh>
        </RigidBody>
        {/* Alternating Neon-Blue & Neon-Red Recessed Ceiling & Wall Ribs */}
        {[-6.5, -3.2, 0, 3.2, 6.5].map((rz, i) => {
          const isBlue = i % 2 === 0;
          const col = isBlue ? "#38BDF8" : "#F87171";
          const em = isBlue ? "#0284C7" : "#DC2626";
          return (
            <group key={`t-rib-${i}`} position={[0, 0, rz]}>
              <mesh position={[0, 4.46, 0]}>
                <boxGeometry args={[7.4, 0.14, 0.24]} />
                <meshStandardMaterial color={col} emissive={em} emissiveIntensity={1.65} />
              </mesh>
              <mesh position={[-3.74, 3.1, 0]}>
                <boxGeometry args={[0.1, 2.1, 0.18]} />
                <meshStandardMaterial color={col} emissive={em} emissiveIntensity={1.35} />
              </mesh>
              <mesh position={[3.74, 3.1, 0]}>
                <boxGeometry args={[0.1, 2.1, 0.18]} />
                <meshStandardMaterial color={col} emissive={em} emissiveIntensity={1.35} />
              </mesh>
            </group>
          );
        })}
        {/* Parked Vehicles inside Tunnel B1 (wide center lane remains walkable) */}
        <ShooterAssetProp name="q-cars-normalcar1" position={[-2.1, 0, -2.5]} fitSize={3.9} tintHex="#1E293B" />
        <ShooterAssetProp name="q-cars-sportscar" position={[2.1, 0, 3.2]} rotation={[0, Math.PI, 0]} fitSize={4.0} tintHex="#DC2626" />
        <YellowTrimCrate position={[-3.1, 0, 7.6]} scale={0.8} />
        <YellowTrimCrate position={[3.1, 0, -7.6]} scale={0.8} />
        {/* Low-range Atmospheric Lights inside B1 */}
        <pointLight position={[0, 4.0, -3.5]} intensity={7} distance={14} decay={2} color="#38BDF8" />
        <pointLight position={[0, 4.0, 3.5]} intensity={7} distance={14} decay={2} color="#EF4444" />
      </group>

      {/* 6. REACTOR ZONE (North-East Sector x:32, z:-30) — Twin Cyan Reactor Cores & Fortified Courtyard */}
      <group position={[34, 0, -30]}>
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[20, 0.04, 22]} />
          <meshStandardMaterial color="#CBD5E1" map={concreteTex} metalness={0.32} roughness={0.62} />
        </mesh>
        {[-5.5, 5.5].map((rx, i) => (
          <RigidBody key={`react-core-${i}`} type="fixed" position={[rx, 0, -5.5]} colliders={false}>
            <CuboidCollider args={[2.1, 6.5, 2.1]} position={[0, 6.5, 0]} />
            <mesh position={[0, 0.65, 0]} castShadow>
              <boxGeometry args={[4.4, 1.3, 4.4]} />
              <meshStandardMaterial map={hazardTex} roughness={0.7} />
            </mesh>
            <mesh position={[0, 6.5, 0]} castShadow>
              <cylinderGeometry args={[1.65, 2.0, 10.6, 12]} />
              <meshStandardMaterial color="#273242" metalness={0.68} roughness={0.34} />
            </mesh>
            <mesh position={[0, 6.5, 0]}>
              <cylinderGeometry args={[1.82, 1.82, 1.8, 12]} />
              <meshStandardMaterial color="#22D3EE" emissive="#06B6D4" emissiveIntensity={1.65} />
            </mesh>
            <mesh position={[0, 10.2, 0]}>
              <cylinderGeometry args={[1.76, 1.76, 0.65, 12]} />
              <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={1.4} />
            </mesh>
          </RigidBody>
        ))}
        {/* Reactor Courtyard Cover Crates & Banner Monolith */}
        <YellowTrimCrate position={[-6.5, 0, 5.5]} scale={1.05} />
        <YellowTrimCrate position={[6.5, 0, 5.5]} scale={1.05} />
        <YellowTrimCrate position={[0, 0, 2.5]} rotation={[0, 0.3, 0]} scale={0.95} />
        <pointLight position={[0, 6.0, -5.5]} intensity={10} distance={24} decay={2} color="#22D3EE" />
      </group>
    </group>
  );
});
