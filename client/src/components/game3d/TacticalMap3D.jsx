import React, { memo, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CITY, CITY_CREDIT, loadCity } from "../../game3d/city.js";
import { getCityGeometry } from "../../game3d/cityGeometry.js";

// Metres shown from the middle to the edge at 1x: the streets around you, or the whole district
const LOCAL_SPAN = 150;
const DISTRICT_SPAN = 900;
const LOOT_COLOR = { weapon: "#F59E0B", ammo: "#38BDF8" };
const MAP_FOV = 36;
// Markers float above the rooftops, so no house hides them
const LIFT = 24;

const canRender3D =
  typeof window !== "undefined" && !(typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || ""));

function aimMapCamera(camera, x, z, span) {
  camera.near = span * 0.2;
  camera.far = span * 9;
  camera.position.set(x, span * 2.35, z + span * 1.85);
  camera.lookAt(x, 0, z + span * 0.06);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function MapCamera({ x, z, span }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    aimMapCamera(camera, x, z, span);
    invalidate();
  }, [camera, invalidate, x, z, span]);
  return null;
}

/** Street and landmark names as plain DOM, placed with the same camera as the model. */
function MapLabels({ x, z, span }) {
  const labels = useMemo(() => {
    const camera = new THREE.PerspectiveCamera(MAP_FOV, 1, 1, 9000);
    aimMapCamera(camera, x, z, span);
    const place = (text, px, py, pz, compass) => {
      const v = new THREE.Vector3(px, py, pz).project(camera);
      return { text, compass, left: (v.x + 1) * 50, top: (1 - v.y) * 50 };
    };
    const edge = span * 0.92;
    return [
      ...CITY.labels.map((l) => place(l.text, l.x, LIFT, l.z, false)),
      ...[["N", 0, -edge], ["S", 0, edge], ["W", -edge, 0], ["E", edge, 0]].map(([d, cx, cz]) => place(d, x + cx, 2, z + cz, true)),
    ].filter((l) => l.left > 2 && l.left < 98 && l.top > 2 && l.top < 98);
  }, [x, z, span]);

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

/** The real city, sharing its shapes with the match; memoized so HUD updates only move the markers. */
const CityModel = memo(function CityModel() {
  const [geometry, setGeometry] = useState(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let alive = true;
    loadCity().then(
      (city) => alive && setGeometry(getCityGeometry(city)),
      () => {}, // The match itself reports a map that cannot be loaded
    );
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => invalidate(), [geometry, invalidate]);
  const walls = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), []);
  if (!geometry) return null;
  const { chunks, ground } = geometry;
  const layers = [
    [ground.grass, "#5F8F45"],
    [ground.pitch, "#7FAE55"],
    [ground.pavement, "#9C9384"],
    [ground.road, "#3C434D"],
  ].filter(([g]) => g);
  return (
    <group dispose={null}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={-20}>
        <planeGeometry args={[9000, 9000]} />
        <meshBasicMaterial color="#6F6857" depthWrite={false} />
      </mesh>
      {layers.map(([g, color], i) => (
        <mesh key={color} geometry={g} renderOrder={-19 + i}>
          <meshBasicMaterial color={color} depthWrite={false} />
        </mesh>
      ))}
      {chunks.flatMap((c) =>
        ["facade", "glass", "shop", "roof"]
          .filter((part) => c[part])
          .map((part) => <mesh key={`${c.key}:${part}`} geometry={c[part]} material={walls} />),
      )}
    </group>
  );
});

function Markers({ hud, scale }) {
  const player = hud.playerPos || CITY.spawn;
  const treasure = hud.treasure || CITY.treasure;
  const zoneRadius = hud.zoneRadius || CITY.zone.start;
  return (
    <group>
      {hud.zoneShrinking !== false && (
        <mesh position={[0, 4 * scale, 0]} scale={[zoneRadius, scale, zoneRadius]}>
          <cylinderGeometry args={[1, 1, 8, 64, 1, true]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.42} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {(hud.lootItems || []).map((item) => (
        <group key={item.id} position={[item.x, LIFT + 2.2 * scale, item.z]} scale={scale}>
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
      <mesh position={[treasure.x, LIFT + 9 * scale, treasure.z]} scale={scale}>
        <octahedronGeometry args={[4.2]} />
        <meshStandardMaterial
          color={treasure.unlocked ? "#FACC15" : "#E08A1E"}
          emissive={treasure.unlocked ? "#FACC15" : "#B45309"}
          emissiveIntensity={treasure.unlocked ? 0.9 : 0.6}
          metalness={0.4}
          roughness={0.3}
        />
      </mesh>
      {(hud.enemies || [])
        .filter((en) => en.alive)
        .map((en) => (
          <group key={en.id} position={[en.x, LIFT, en.z]} scale={scale}>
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
      <group position={[player.x, LIFT + 12 * scale, player.z]} rotation={[0, hud.headingRad || 0, 0]} scale={scale}>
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
 * Tilted 3D map of the city. Renders on demand, i.e. only when the HUD reports
 * new positions, so it adds little to the match frame budget.
 */
export function TacticalMap3D({ hud, zoom = 1, labels = false, onClick, fallback = null }) {
  // The small map always follows the player; the big one shows the district until zoomed in
  const follow = !labels || zoom > 1.05;
  const span = (labels ? DISTRICT_SPAN : LOCAL_SPAN) / Math.max(1, zoom);
  const x = follow ? hud.playerPos?.x || 0 : 0;
  const z = follow ? hud.playerPos?.z || 0 : 0;
  const markerScale = (span / 85) * (labels ? 0.6 : 1.05);

  if (!canRender3D) return fallback;

  return (
    <MapErrorBoundary fallback={fallback}>
      <div
        onClick={onClick}
        className={`absolute inset-0 overflow-hidden bg-[#6F6857] ${onClick ? "cursor-pointer" : ""}`}
      >
        <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: MAP_FOV }} flat gl={{ antialias: true }}>
          <MapCamera x={x} z={z} span={span} />
          <ambientLight intensity={0.9} />
          <hemisphereLight args={["#DCEBFF", "#4A4436", 0.8]} />
          <directionalLight position={[-60, 90, 40]} intensity={2.1} color="#FFF1D6" />
          <CityModel />
          <Markers hud={hud} scale={markerScale} />
        </Canvas>
        {labels && <MapLabels x={x} z={z} span={span} />}
        <span
          className={`pointer-events-none absolute bottom-0 right-0 bg-black/65 px-1 text-[#D5DCE4] ${labels ? "text-[10px]" : "text-[6px] leading-[9px]"}`}
        >
          {CITY_CREDIT}
        </span>
      </div>
    </MapErrorBoundary>
  );
}
