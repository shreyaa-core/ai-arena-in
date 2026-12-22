import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Single-draw-call floating sunlit dust/pollen motes that give lobbies and
 * battlefields atmospheric depth without hurting FPS.
 */
export const AtmosphericMotes = memo(function AtmosphericMotes({
  count = 90,
  spread = 18,
  height = 5.5,
  color = "#FFE8B8",
  size = 0.055,
  opacity = 0.48,
}) {
  const ptsRef = useRef(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    const seeded = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (seeded(i * 3 + 1) - 0.5) * spread;
      arr[i * 3 + 1] = 0.4 + seeded(i * 3 + 2) * height;
      arr[i * 3 + 2] = (seeded(i * 3 + 3) - 0.5) * spread;
    }
    return arr;
  }, [count, spread, height]);

  useFrame((state, delta) => {
    const pts = ptsRef.current;
    if (!pts) return;
    pts.rotation.y += Math.min(delta, 0.05) * 0.015;
    pts.position.y = Math.sin(state.clock.elapsedTime * 0.35) * 0.14;
  });

  return (
    <points ref={ptsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={size}
        sizeAttenuation
        transparent
        opacity={opacity}
        depthWrite={false}
      />
    </points>
  );
});

/**
 * Fiery bullet-hit spark burst + optional expanding elimination shockwave ring.
 */
function VfxBurstItem({ effect, onDone }) {
  const ringRef = useRef(null);
  const sparksRef = useRef([]);
  const lifeRef = useRef(0);
  const isKill = effect.kind === "kill";
  const maxLife = isKill ? 0.85 : 0.42;

  const sparkDirs = useMemo(() => {
    const count = isKill ? 12 : 7;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + (effect.seed || 0) * 0.7;
      const spd = (isKill ? 3.2 : 2.1) + ((i * 19) % 7) * 0.25;
      return {
        vx: Math.cos(a) * spd,
        vy: (isKill ? 2.8 : 1.7) + (i % 3) * 0.65,
        vz: Math.sin(a) * spd,
      };
    });
  }, [isKill, effect.seed]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    lifeRef.current += dt;
    const t = Math.min(1, lifeRef.current / maxLife);

    if (ringRef.current) {
      const sc = 0.25 + t * (isKill ? 3.4 : 0.9);
      ringRef.current.scale.set(sc, sc, sc);
      ringRef.current.material.opacity = Math.max(0, (1 - t) * (isKill ? 0.85 : 0.55));
    }

    for (let i = 0; i < sparkDirs.length; i++) {
      const mesh = sparksRef.current[i];
      if (!mesh) continue;
      const d = sparkDirs[i];
      const elapsed = lifeRef.current;
      mesh.position.set(
        d.vx * elapsed,
        d.vy * elapsed - 4.2 * elapsed * elapsed,
        d.vz * elapsed,
      );
      const s = Math.max(0.01, (1 - t) * (isKill ? 1.25 : 0.85));
      mesh.scale.set(s, s, s);
      mesh.material.opacity = Math.max(0, 1 - t);
    }

    if (lifeRef.current >= maxLife) {
      onDone?.(effect.id);
    }
  });

  return (
    <group position={[effect.x, effect.y, effect.z]}>
      {/* Expanding Impact / Elimination Shockwave Ring */}
      <mesh ref={ringRef} rotation={isKill ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}>
        <ringGeometry args={[0.35, 0.52, 24]} />
        <meshBasicMaterial
          color={isKill ? "#EF4444" : "#FDE047"}
          side={THREE.DoubleSide}
          transparent
          opacity={0.8}
          depthWrite={false}
        />
      </mesh>

      {/* Dynamic Spark Particles */}
      {sparkDirs.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            sparksRef.current[i] = el;
          }}
        >
          <boxGeometry args={[isKill ? 0.11 : 0.065, isKill ? 0.11 : 0.065, isKill ? 0.11 : 0.065]} />
          <meshBasicMaterial
            color={i % 2 === 0 ? "#FDE047" : isKill ? "#F97316" : "#FB923C"}
            transparent
            opacity={1}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Spinning brass shell casing ejected to the shooter's right side on every shot.
 */
function ShellCasingItem({ shell, onDone }) {
  const meshRef = useRef(null);
  const lifeRef = useRef(0);
  const maxLife = 0.72;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    lifeRef.current += dt;
    const t = lifeRef.current;
    const mesh = meshRef.current;
    if (mesh) {
      const y = Math.max(0.03, shell.y + shell.vy * t - 4.9 * t * t);
      mesh.position.set(shell.x + shell.vx * t, y, shell.z + shell.vz * t);
      mesh.rotation.x += dt * 16;
      mesh.rotation.z += dt * 11;
      mesh.material.opacity = Math.max(0, 1 - t / maxLife);
    }
    if (t >= maxLife) onDone?.(shell.id);
  });

  return (
    <mesh ref={meshRef} position={[shell.x, shell.y, shell.z]}>
      <cylinderGeometry args={[0.014, 0.014, 0.052, 6]} />
      <meshStandardMaterial color="#F5C542" metalness={0.85} roughness={0.22} transparent opacity={1} />
    </mesh>
  );
}

/**
 * Renders all active hit sparks, elimination shockwaves, brass shell casings,
 * and dynamic muzzle flash light.
 */
export const CombatVFXLayer = memo(function CombatVFXLayer({
  effects = [],
  shells = [],
  onComplete,
  onShellComplete,
  muzzleFlash = null,
}) {
  return (
    <group>
      {effects.map((fx) => (
        <VfxBurstItem key={fx.id} effect={fx} onDone={onComplete} />
      ))}
      {shells.map((sh) => (
        <ShellCasingItem key={sh.id} shell={sh} onDone={onShellComplete} />
      ))}
      {muzzleFlash && (
        <pointLight
          position={[muzzleFlash.x, muzzleFlash.y, muzzleFlash.z]}
          intensity={14}
          distance={9}
          decay={2}
          color="#FDE047"
        />
      )}
    </group>
  );
});
