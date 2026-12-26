import React, { Suspense, createContext, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { CharacterModel } from "../../game3d/CharacterModel.jsx";
import { BuildBlockMesh } from "../../game3d/HouseModel3D.jsx";
import { ShooterAssetProp, weaponGlbForKind } from "../../game3d/ShooterLibAssets.jsx";
import { StudioReflections } from "../../game3d/Signage3D.jsx";

const TILE_W = 320;
const TILE_H = 200;
const TILES_SHARING_A_TICK = 4;
const TICK_MS = 1000 / 30;
const STILL_DRAWS = 20; // enough for the idle pose to settle before a still portrait freezes

const StageContext = createContext(null);

const canRender3D =
  typeof window !== "undefined" && !(typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || ""));

const STEEL = { color: "#4B5768", metalness: 0.7, roughness: 0.34 };
const DARK = { color: "#232B36", metalness: 0.55, roughness: 0.42 };

function Tube({ x = 0, y = 0, len, r, r2 = r, mat = DARK }) {
  return (
    <mesh position={[x, y, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <cylinderGeometry args={[r2, r, len, 28]} />
      <meshStandardMaterial {...mat} />
    </mesh>
  );
}

function Lens({ x, y = 0, r, color }) {
  return (
    <mesh position={[x, y, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <cylinderGeometry args={[r, r, 0.03, 28]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} metalness={0.3} roughness={0.08} />
    </mesh>
  );
}

function Block({ p, s, mat = STEEL }) {
  return (
    <RoundedBox args={s} radius={Math.min(...s) * 0.18} smoothness={2} position={p}>
      <meshStandardMaterial {...mat} />
    </RoundedBox>
  );
}

function ScopeModel({ id, lens }) {
  const rail = <Block p={[0, -0.5, 0]} s={[1.5, 0.14, 0.42]} />;
  if (id === "scope-iron") {
    return (
      <group>
        {rail}
        <Block p={[0.55, -0.22, 0]} s={[0.12, 0.5, 0.1]} />
        <Block p={[0.55, -0.2, 0.17]} s={[0.12, 0.62, 0.07]} mat={DARK} />
        <Block p={[0.55, -0.2, -0.17]} s={[0.12, 0.62, 0.07]} mat={DARK} />
        <mesh position={[0.55, 0.06, 0]}>
          <sphereGeometry args={[0.05, 14, 10]} />
          <meshStandardMaterial color={lens} emissive={lens} emissiveIntensity={1.2} />
        </mesh>
        <Block p={[-0.55, -0.32, 0]} s={[0.16, 0.26, 0.3]} mat={DARK} />
        <mesh position={[-0.55, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.17, 0.05, 12, 28]} />
          <meshStandardMaterial {...STEEL} />
        </mesh>
      </group>
    );
  }
  if (id === "scope-reddot" || id === "scope-holo") {
    const holo = id === "scope-holo";
    return (
      <group>
        {rail}
        <Block p={[-0.1, -0.3, 0]} s={[1.15, 0.3, 0.5]} mat={DARK} />
        <Block p={[0.3, 0.12, 0.33]} s={[holo ? 0.5 : 0.24, 0.72, 0.09]} />
        <Block p={[0.3, 0.12, -0.33]} s={[holo ? 0.5 : 0.24, 0.72, 0.09]} />
        <Block p={[0.3, 0.5, 0]} s={[holo ? 0.56 : 0.26, 0.1, 0.75]} />
        <mesh position={[0.3, 0.14, 0]}>
          <boxGeometry args={[0.03, 0.66, 0.58]} />
          <meshStandardMaterial color={lens} transparent opacity={0.34} metalness={0.4} roughness={0.05} emissive={lens} emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0.27, 0.14, 0]}>
          <sphereGeometry args={[0.045, 14, 10]} />
          <meshStandardMaterial color={lens} emissive={lens} emissiveIntensity={2} />
        </mesh>
        {holo && (
          <mesh position={[0.27, 0.14, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.18, 0.018, 8, 36]} />
            <meshStandardMaterial color={lens} emissive={lens} emissiveIntensity={1.8} />
          </mesh>
        )}
        <mesh position={[-0.4, -0.28, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.08, 20]} />
          <meshStandardMaterial {...STEEL} />
        </mesh>
      </group>
    );
  }
  const long = id === "scope-sniper";
  const half = long ? 1.05 : 0.62;
  return (
    <group>
      {rail}
      {[-0.38, 0.38].map((x) => (
        <group key={x}>
          <Block p={[x, -0.3, 0]} s={[0.18, 0.36, 0.32]} />
          <Tube x={x} y={0.04} len={0.16} r={0.27} mat={STEEL} />
        </group>
      ))}
      <Tube y={0.04} len={half * 2} r={long ? 0.19 : 0.23} />
      <Tube x={half} y={0.04} len={0.46} r={long ? 0.2 : 0.25} r2={long ? 0.35 : 0.34} />
      <Tube x={half + 0.32} y={0.04} len={0.2} r={long ? 0.35 : 0.34} />
      <Lens x={half + 0.42} y={0.04} r={long ? 0.3 : 0.29} color={lens} />
      <Tube x={-half - 0.1} y={0.04} len={0.34} r={0.27} mat={STEEL} />
      <Lens x={-half - 0.27} y={0.04} r={0.21} color={lens} />
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.24, 20]} />
        <meshStandardMaterial {...STEEL} />
      </mesh>
      <mesh position={[0, 0.04, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.22, 20]} />
        <meshStandardMaterial {...STEEL} />
      </mesh>
    </group>
  );
}

function ArmorModel({ tier }) {
  const heavy = tier > 1;
  const cloth = { color: heavy ? "#3B4252" : "#56654B", roughness: 0.82, metalness: 0.08 };
  const plate = { color: heavy ? "#1F2733" : "#42503A", roughness: 0.5, metalness: heavy ? 0.5 : 0.18 };
  const trim = { color: "#D99B26", roughness: 0.4, metalness: 0.6 };
  return (
    <group position={[0, -0.05, 0]}>
      <Block p={[0, 0, 0.27]} s={[1.05, 1.25, 0.2]} mat={cloth} />
      <Block p={[0, 0, -0.27]} s={[1.05, 1.25, 0.2]} mat={cloth} />
      <Block p={[0, 0.2, 0.4]} s={[0.82, 0.66, 0.14]} mat={plate} />
      <Block p={[0, 0.05, -0.4]} s={[0.82, 0.92, 0.12]} mat={plate} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block p={[s * 0.52, -0.22, 0]} s={[0.14, 0.62, 0.62]} mat={cloth} />
          <Block p={[s * 0.36, 0.68, 0]} s={[0.24, 0.16, 0.72]} mat={cloth} />
          {heavy && <Block p={[s * 0.66, 0.56, 0]} s={[0.34, 0.3, 0.6]} mat={plate} />}
        </group>
      ))}
      {[-0.32, 0, 0.32].map((x) => (
        <group key={x}>
          <Block p={[x, -0.36, 0.45]} s={[0.27, 0.42, 0.18]} mat={cloth} />
          <Block p={[x, -0.2, 0.51]} s={[0.28, 0.13, 0.1]} mat={heavy ? trim : plate} />
        </group>
      ))}
      <Block p={[0, 0.42, 0.49]} s={[0.42, 0.1, 0.05]} mat={trim} />
    </group>
  );
}

function UniformModel({ primary, accent }) {
  const cloth = { color: primary, roughness: 0.84, metalness: 0.04 };
  const shade = { color: new THREE.Color(primary).multiplyScalar(0.72), roughness: 0.86, metalness: 0.04 };
  return (
    <group position={[0, -0.05, 0]}>
      <Block p={[0, 0.08, 0]} s={[0.98, 1.2, 0.5]} mat={cloth} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.66, 0.12, 0]} rotation={[0, 0, s * 0.24]}>
            <capsuleGeometry args={[0.17, 0.78, 6, 16]} />
            <meshStandardMaterial {...cloth} />
          </mesh>
          <mesh position={[s * 0.78, -0.36, 0]} rotation={[0, 0, s * 0.24]}>
            <cylinderGeometry args={[0.16, 0.16, 0.12, 18]} />
            <meshStandardMaterial {...shade} />
          </mesh>
          <Block p={[s * 0.25, 0.3, 0.27]} s={[0.32, 0.3, 0.08]} mat={shade} />
          <Block p={[s * 0.25, -0.24, 0.27]} s={[0.34, 0.34, 0.09]} mat={shade} />
          <Block p={[s * 0.15, 0.7, 0.18]} s={[0.26, 0.14, 0.16]} mat={shade} />
        </group>
      ))}
      <mesh position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.2, 0.075, 12, 28]} />
        <meshStandardMaterial {...shade} />
      </mesh>
      <Block p={[0, 0.06, 0.26]} s={[0.05, 1.1, 0.04]} mat={{ color: "#94A3B8", metalness: 0.8, roughness: 0.3 }} />
      <Block p={[0, -0.52, 0]} s={[1.02, 0.14, 0.55]} mat={{ color: "#1C222B", roughness: 0.6, metalness: 0.2 }} />
      <Block p={[0, -0.52, 0.28]} s={[0.2, 0.15, 0.06]} mat={{ color: "#D99B26", roughness: 0.35, metalness: 0.75 }} />
      <Block p={[0.25, 0.36, 0.33]} s={[0.2, 0.08, 0.03]} mat={{ color: accent, roughness: 0.5, metalness: 0.1 }} />
    </group>
  );
}

/** Waist-up framing of the full rigged operator, idling with their weapon. */
function PortraitModel({ item }) {
  const look = item.look || {};
  return (
    <group position={[0, -2.95, 0]} scale={2.05}>
      <CharacterModel
        archetype={item.id}
        animState="idle"
        skinTone={look.skinTone}
        hairStyle={look.hairStyle}
        trouserColor={look.trouserColor}
        expression={look.lobbyExpression}
        avatarTop={look.avatarTop}
        weaponId={look.primaryWeaponId}
      />
    </group>
  );
}

function ItemModel({ item }) {
  if (item.modelUrl) return <PortraitModel item={item} />;
  if (item.slot === "primary_weapon" || item.slot === "secondary_weapon") {
    return (
      <ShooterAssetProp
        name={weaponGlbForKind(item.kind)}
        fitSize={item.kind === "pistol" ? 1.8 : 2.95}
        centerAll
        castShadow={false}
        receiveShadow={false}
      />
    );
  }
  if (item.slot === "scope") return <ScopeModel id={item.id} lens={item.reticleColor} />;
  if (item.slot === "armor") return <ArmorModel tier={item.tier} />;
  if (item.slot === "outfit") return <UniformModel primary={item.primaryHex} accent={item.accentHex} />;
  if (item.slot === "prop") {
    return <ShooterAssetProp name={item.glb} fitSize={1.75} centerAll castShadow={false} receiveShadow={false} />;
  }
  const tall = item.id === "lamp" || item.id === "tree";
  return (
    <group position={[0, tall ? -0.82 : -0.6, 0]} scale={tall ? 1 : 1.2}>
      <BuildBlockMesh block={{ type: item.id, x: 0, y: 0, z: 0, color: item.color || item.defaultColor }} />
    </group>
  );
}

// Long, thin items sway around their profile; solid ones turn all the way round.
const swaysInProfile = (item) => item.slot === "primary_weapon" || item.slot === "secondary_weapon" || item.slot === "scope";

/** Mounts only once the sibling model has loaded, so tiles never flash empty. */
function ReadySignal({ entry }) {
  useEffect(() => {
    entry.ready = true;
  }, [entry]);
  return null;
}

/** Steps the stage at 30 Hz; hidden rigs would otherwise animate on every display frame. */
function StageClock() {
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < TICK_MS - 2) return;
      last = now;
      advance(now / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [advance]);
  return null;
}

function StageRenderer({ entriesRef, entries, reducedMotion }) {
  const groups = useRef(new Map());
  const cursor = useRef(0);
  const clock = useRef(0);

  useFrame(({ gl, scene, camera }, delta) => {
    clock.current += Math.min(delta, 0.1);
    const t = reducedMotion ? 0 : clock.current;
    const live = [...entriesRef.current.values()].filter((e) => e.ready && e.visible && !e.paused && e.canvas);
    groups.current.forEach((g) => {
      g.visible = false;
    });
    // Round-robin: a few tiles cost one draw per tick, a full armory grid three or four
    const budget = Math.ceil(live.length / TILES_SHARING_A_TICK);
    for (let n = 0; n < budget; n++) {
      const entry = live[cursor.current++ % live.length];
      const group = groups.current.get(entry.key);
      const ctx = entry.canvas.getContext("2d");
      if (!group || !ctx) continue;
      group.rotation.y = entry.still
        ? 0.18
        : entry.item.modelUrl
        ? Math.sin(t * 0.8) * 0.4
        : swaysInProfile(entry.item)
          ? -0.35 + Math.sin(t * 0.9) * 0.6
          : -0.5 + t * 0.7;
      group.visible = true;
      gl.render(scene, camera);
      group.visible = false;
      ctx.clearRect(0, 0, TILE_W, TILE_H);
      ctx.drawImage(gl.domElement, 0, 0, TILE_W, TILE_H);
      entry.draws += 1;
      if (entry.still && entry.draws >= STILL_DRAWS) entry.release();
    }
  }, 1);

  return entries.map((entry) => (
    <group
      key={entry.key}
      visible={false}
      ref={(node) => {
        if (node) groups.current.set(entry.key, node);
        else groups.current.delete(entry.key);
      }}
    >
      <Suspense fallback={null}>
        <ItemModel item={entry.item} />
        <ReadySignal entry={entry} />
      </Suspense>
    </group>
  ));
}

class StageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/**
 * Hosts one off-screen WebGL renderer that draws every <Item3D> below it, so a grid
 * of live 3D models costs a single GPU context and a small fixed draw budget.
 */
export function Item3DStage({ children, reducedMotion = false }) {
  const parentStage = useContext(StageContext);
  const entriesRef = useRef(new Map());
  const [entries, setEntries] = useState([]);

  const register = useCallback((entry) => {
    entriesRef.current.set(entry.key, entry);
    setEntries([...entriesRef.current.values()]);
    return () => {
      entriesRef.current.delete(entry.key);
      setEntries([...entriesRef.current.values()]);
    };
  }, []);

  // Reuse the surrounding stage instead of opening a second GPU context
  if (parentStage) return children;

  return (
    <StageContext.Provider value={register}>
      {children}
      {canRender3D && entries.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none fixed top-0" style={{ left: -9999, width: TILE_W, height: TILE_H }}>
          <StageErrorBoundary>
            <Canvas frameloop="never" dpr={1} gl={{ antialias: true, alpha: true }}>
              <StageClock />
              <PerspectiveCamera makeDefault position={[0, 0.7, 4.4]} fov={25} onUpdate={(c) => c.lookAt(0, 0, 0)} />
              <StudioReflections intensity={0.85} />
              <ambientLight intensity={0.5} />
              <directionalLight position={[3, 5, 4]} intensity={2.4} color="#FFF3D6" />
              <directionalLight position={[-4, 2, -3]} intensity={1.8} color="#7DD3FC" />
              <StageRenderer entriesRef={entriesRef} entries={entries} reducedMotion={reducedMotion} />
            </Canvas>
          </StageErrorBoundary>
        </div>
      )}
    </StageContext.Provider>
  );
}

/** Live 3D model of a catalog item (character, weapon, scope, armor, uniform, house block or prop). */
export const Item3D = memo(function Item3D({ item, color, paused = false, className = "h-14 w-24", cover = false, still = false }) {
  const register = useContext(StageContext);
  const key = useId();
  const canvasRef = useRef(null);
  const entryRef = useRef(null);
  const model = useMemo(() => (color ? { ...item, color } : item), [item, color]);

  useEffect(() => {
    if (!register || !canRender3D) return undefined;
    const canvas = canvasRef.current;
    const entry = { key, item: model, canvas, visible: true, paused, still, ready: false, draws: 0 };
    entryRef.current = entry;
    const observer = new IntersectionObserver(([hit]) => {
      entry.visible = hit.isIntersecting;
    });
    observer.observe(canvas);
    const unregister = register(entry);
    entry.release = unregister;
    return () => {
      observer.disconnect();
      unregister();
    };
    // `paused` is synced below without re-registering
  }, [register, key, model, still]);

  useEffect(() => {
    if (entryRef.current) entryRef.current.paused = paused;
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      width={TILE_W}
      height={TILE_H}
      aria-hidden="true"
      className={`pointer-events-none shrink-0 ${cover ? "object-cover" : "object-contain"} ${className}`}
    />
  );
});
