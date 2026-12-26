import React, { memo, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MAP_ZONES } from "../../game3d/mapZones.js";
import { TREASURE_CONFIG } from "../../game3d/combatUtils.js";

const HALF_SPAN = 85;
const ZONE_HEIGHT = { plaza: 3, garage: 12, rooftop: 22, corridor: 16, tunnel: 12, reactor: 32 };
const LOOT_COLOR = { weapon: "#F59E0B", ammo: "#38BDF8" };
const MAP_FOV = 36;
const COMPASS = [["N", 0, -80], ["S", 0, 80], ["W", -80, 0], ["E", 80, 0]];

// Tree line around the sector edge, so the board reads as terrain rather than a plate
const TREES = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * Math.PI * 2;
  const r = 66 + ((i * 37) % 13);
  return [Math.cos(a) * r, Math.sin(a) * r, 5 + ((i * 17) % 5)];
}).filter(([, z]) => Math.abs(z - 34) > 8);

const canRender3D =
  typeof window !== "undefined" && !(typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || ""));

function aimMapCamera(camera, x, z, zoom) {
  const span = HALF_SPAN / Math.max(1, zoom);
  camera.position.set(x, span * 2.05, z + span * 2.2);
  camera.lookAt(x, 0, z + span * 0.08);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function MapCamera({ x, z, zoom }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    aimMapCamera(camera, x, z, zoom);
    invalidate();
  }, [camera, invalidate, x, z, zoom]);
  return null;
}

/** Zone names and compass letters as plain DOM, placed with the same camera as the model. */
function MapLabels({ x, z, zoom }) {
  const labels = useMemo(() => {
    const camera = new THREE.PerspectiveCamera(MAP_FOV, 1, 1, 900);
    aimMapCamera(camera, x, z, zoom);
    const place = (text, px, py, pz, compass) => {
      const v = new THREE.Vector3(px, py, pz).project(camera);
      return { text, compass, left: (v.x + 1) * 50, top: (1 - v.y) * 50 };
    };
    return [
      ...MAP_ZONES.filter((zone) => zone.id !== "garage").map((zone) =>
        place(zone.id === "rooftop" ? "GARAGE" : zone.label, zone.x, (ZONE_HEIGHT[zone.id] ?? 5) + 7, zone.z, false),
      ),
      ...COMPASS.map(([d, cx, cz]) => place(d, cx, 2, cz, true)),
    ].filter((l) => l.left > 0 && l.left < 100 && l.top > 0 && l.top < 100);
  }, [x, z, zoom]);

  return labels.map((l) => (
    <span
      key={l.text}
      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-mono font-bold text-white ${
        l.compass ? "text-xs drop-shadow" : "bg-black/70 px-1 text-[9px] uppercase tracking-wider"
      }`}
      style={{ left: `${l.left}%`, top: `${l.top}%` }}
    >
      {l.text}
    </span>
  ));
}

function TreeLine() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    TREES.forEach(([x, z, h], i) => {
      m.makeScale(1, h, 1).setPosition(x, h / 2, z);
      ref.current.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, TREES.length]}>
      <coneGeometry args={[3, 1, 6]} />
      <meshStandardMaterial color="#2F6B34" roughness={0.9} flatShading />
    </instancedMesh>
  );
}

function Box({ p, s, color, emissive = 0, opacity = 1 }) {
  return (
    <mesh position={p}>
      <boxGeometry args={s} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={emissive}
        transparent={opacity < 1}
        opacity={opacity}
        roughness={0.7}
      />
    </mesh>
  );
}

/** Static terrain and buildings; memoized so 8 Hz HUD updates only touch the markers. */
const SectorModel = memo(function SectorModel() {
  return (
    <group>
      <Box p={[0, -3, 0]} s={[170, 6, 170]} color="#2C4A30" />
      <Box p={[0, -6.6, 0]} s={[174, 2, 174]} color="#1B2430" />
      <Box p={[0, 0.25, 0]} s={[9.5, 0.5, 130]} color="#566272" />
      <Box p={[0, 0.2, 4]} s={[120, 0.4, 8]} color="#566272" />
      <Box p={[0, 0.2, 34]} s={[164, 0.4, 7.2]} color="#1577A8" emissive={0.15} />
      <Box p={[0, 1.6, 34]} s={[11, 1.2, 9.5]} color="#9AA6B5" />
      <TreeLine />
      {MAP_ZONES.map((zone) => {
        const h = ZONE_HEIGHT[zone.id] ?? 5;
        return (
          <group key={zone.id} position={[zone.x, 0, zone.z]}>
            <Box p={[0, h / 2, 0]} s={[zone.w, h, zone.d]} color="#64748B" />
            <Box p={[0, h + 0.35, 0]} s={[zone.w + 0.8, 0.7, zone.d + 0.8]} color={zone.border} emissive={0.12} />
          </group>
        );
      })}
    </group>
  );
});

function Markers({ hud, scale }) {
  const player = hud.playerPos || { x: 0, z: 20 };
  const treasure = hud.treasure || { x: TREASURE_CONFIG.x, z: TREASURE_CONFIG.z, unlocked: false };
  const zoneRadius = hud.zoneRadius || 78;
  return (
    <group>
      {hud.zoneShrinking !== false && (
        <mesh position={[0, 4, 0]} scale={[zoneRadius, 1, zoneRadius]}>
          <cylinderGeometry args={[1, 1, 8, 64, 1, true]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.42} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {(hud.lootItems || []).map((item) => (
        <group key={item.id} position={[item.x, 2.2, item.z]} scale={scale}>
          {item.kind === "medkit" ? (
            <>
              <Box p={[0, 0, 0]} s={[5, 2, 1.7]} color="#22C55E" emissive={0.7} />
              <Box p={[0, 0, 0]} s={[1.7, 2.1, 5]} color="#22C55E" emissive={0.7} />
            </>
          ) : (
            <Box p={[0, 0, 0]} s={[3, 3, 3]} color={LOOT_COLOR[item.kind] || "#22C55E"} emissive={0.5} />
          )}
        </group>
      ))}
      <mesh position={[treasure.x, 9, treasure.z]} scale={scale}>
        <octahedronGeometry args={[4.2]} />
        <meshStandardMaterial
          color={treasure.unlocked ? "#FACC15" : "#B45309"}
          emissive={treasure.unlocked ? "#FACC15" : "#92400E"}
          emissiveIntensity={treasure.unlocked ? 0.9 : 0.35}
          metalness={0.4}
          roughness={0.3}
        />
      </mesh>
      {(hud.enemies || [])
        .filter((en) => en.alive)
        .map((en) => (
          <group key={en.id} position={[en.x, 0, en.z]} scale={scale}>
            <mesh position={[0, 5, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[2.4, 6, 12]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={0.7} />
            </mesh>
            <mesh position={[0, 9.4, 0]}>
              <sphereGeometry args={[2, 14, 10]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={0.7} />
            </mesh>
          </group>
        ))}
      {/* Player arrow points where the operator is looking */}
      <group position={[player.x, 12, player.z]} rotation={[0, hud.headingRad || 0, 0]} scale={scale}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <coneGeometry args={[4, 11, 4]} />
          <meshStandardMaterial color="#4ADE80" emissive="#22C55E" emissiveIntensity={0.85} depthTest={false} />
        </mesh>
      </group>
    </group>
  );
}

class MapErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Tilted 3D relief map of the sector. Renders on demand, i.e. only when the HUD
 * reports new positions, so it adds little to the match frame budget.
 */
export function TacticalMap3D({ hud, zoom = 1, labels = false, onClick, fallback = null }) {
  const follow = zoom > 1.05;
  const x = follow ? hud.playerPos?.x || 0 : 0;
  const z = follow ? hud.playerPos?.z || 0 : 0;
  const markerScale = useMemo(() => (labels ? 0.75 : 1.15) / Math.sqrt(Math.max(1, zoom)), [labels, zoom]);

  if (!canRender3D) return fallback;

  return (
    <MapErrorBoundary fallback={fallback}>
      <div
        onClick={onClick}
        className={`absolute inset-0 overflow-hidden bg-gradient-to-b from-[#1B2A3D] to-[#0A0F16] ${onClick ? "cursor-pointer" : ""}`}
      >
        <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: MAP_FOV, near: 1, far: 900 }} flat gl={{ antialias: true }}>
          <MapCamera x={x} z={z} zoom={zoom} />
          <ambientLight intensity={0.7} />
          <hemisphereLight args={["#DCEBFF", "#2D3B2A", 0.7]} />
          <directionalLight position={[-60, 90, 40]} intensity={2.2} color="#FFF1D6" />
          <SectorModel />
          <Markers hud={hud} scale={markerScale} />
        </Canvas>
        {labels && <MapLabels x={x} z={z} zoom={zoom} />}
      </div>
    </MapErrorBoundary>
  );
}
