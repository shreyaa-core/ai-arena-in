import React, { Suspense, memo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { weaponById } from "../../data/armory.js";
import { StudioReflections } from "../../game3d/Signage3D.jsx";
import { ShooterAssetProp, weaponGripForKind, weaponGlbForKind } from "../../game3d/ShooterLibAssets.jsx";

class PreviewErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#0C1119] font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
          3D Model Preview Standby
        </div>
      );
    }
    return this.props.children;
  }
}

function SpinningWeaponModel({ kind }) {
  const grpRef = useRef(null);
  const grip = weaponGripForKind(kind);

  useFrame((_, delta) => {
    if (grpRef.current) {
      grpRef.current.rotation.y += Math.min(delta, 0.05) * 0.55;
    }
  });

  return (
    <group ref={grpRef} position={[0, 0.06, 0]}>
      <ShooterAssetProp
        name={weaponGlbForKind(kind)}
        innerRotation={[0, Math.PI / 2, 0]}
        fitSize={grip.previewSize}
        centerAll
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
}

/**
 * Interactive real-time 3D GLB weapon turntable preview for Loadout & Bag screens.
 * Uses actual CC0 weapon GLBs from Touhid-HZ/shooter-asset-library (zero 2D images).
 */
export const WeaponPreview3D = memo(function WeaponPreview3D({
  weaponId,
  className = "h-40 w-full",
  label = null,
}) {
  const weapon = weaponById(weaponId);

  // Avoid WebGL context creation inside headless jsdom unit tests
  if (typeof window === "undefined" || (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || ""))) {
    return (
      <div
        data-weapon-preview={weapon.id}
        className={`flex items-center justify-center border border-[#F2A900]/30 bg-[#0D131D] font-mono text-[10px] uppercase tracking-wider text-[#FDE68A] ${className}`}
      >
        3D Preview: {weapon.name}
      </div>
    );
  }

  return (
    <div
      data-weapon-preview={weapon.id}
      className={`well-3d relative overflow-hidden border border-[#F2A900]/35 bg-gradient-to-b from-[#172130] via-[#101620] to-[#0A0E14] ${className}`}
    >
      <PreviewErrorBoundary>
        <Canvas dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: "high-performance" }}>
          <PerspectiveCamera makeDefault position={[0, 0.55, 2.75]} fov={34} />
          <ambientLight intensity={0.65} color="#E2E8F0" />
          <hemisphereLight args={["#BAE6FD", "#1E293B", 0.7]} />
          <directionalLight position={[4, 6, 4]} intensity={2.2} color="#FFF3D6" />
          <directionalLight position={[-4, 3, -3]} intensity={1.1} color="#7DD3FC" />

          <StudioReflections intensity={0.8} />
          <Suspense fallback={null}>
            <SpinningWeaponModel kind={weapon.kind} />
          </Suspense>

          {/* Subtle Gunsmith Turntable Ring */}
          <group position={[0, -0.56, 0]}>
            <mesh>
              <cylinderGeometry args={[0.92, 1.02, 0.1, 64]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.32} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
              <torusGeometry args={[0.84, 0.028, 12, 72]} />
              <meshStandardMaterial color="#F2A900" emissive="#D97706" emissiveIntensity={0.7} metalness={0.4} roughness={0.3} />
            </mesh>
          </group>

          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate={false}
            minPolarAngle={Math.PI * 0.25}
            maxPolarAngle={Math.PI * 0.65}
          />
        </Canvas>
      </PreviewErrorBoundary>

      <div className="pointer-events-none absolute left-2 top-1.5 flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#FDE68A]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#F2A900]" />
        <span>{label || weapon.name}</span>
      </div>
      <div className="pointer-events-none absolute bottom-1 right-2 font-mono text-[8px] uppercase tracking-wider text-[#94A3B8]">
        Drag to Inspect · 3D GLB
      </div>
    </div>
  );
});
