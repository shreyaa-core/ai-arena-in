import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  type CombatTarget,
  type KillNotification,
  type MatchStats,
  applyShieldedDamage,
  createInitialMatchStats,
  raycastCombatTargets,
  stepTargetRespawns,
} from "../combat/index.ts";
import {
  INITIAL_WEAPON_IDS,
  WEAPON_CATALOG,
  type WeaponId,
} from "../weapons/WeaponCatalog.ts";
import { WeaponController } from "../weapons/WeaponController.ts";
import { WeaponModel } from "../weapons/WeaponModel.tsx";
import { detectRecommendedQuality } from "../performance/index.ts";
import { GameCanvas } from "./GameCanvas.tsx";
import { getSharedMaterialLibrary } from "./materialLibrary.ts";

function createRangeTargets(): CombatTarget[] {
  return [
    {
      id: "t-close",
      name: "ALPHA-BOT",
      position: { x: -4.2, y: 0, z: -10 },
      bodyRadius: 0.45,
      bodyHeight: 1.4,
      headRadius: 0.28,
      headOffsetY: 1.66,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 50,
      alive: true,
      respawnTimerSec: 0,
      respawnDelaySec: 2.5,
    },
    {
      id: "t-mid",
      name: "BRAVO-BOT",
      position: { x: 0, y: 0, z: -15 },
      bodyRadius: 0.45,
      bodyHeight: 1.4,
      headRadius: 0.28,
      headOffsetY: 1.66,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 50,
      alive: true,
      respawnTimerSec: 0,
      respawnDelaySec: 2.5,
    },
    {
      id: "t-far",
      name: "DELTA-BOT",
      position: { x: 4.5, y: 0, z: -22 },
      bodyRadius: 0.45,
      bodyHeight: 1.4,
      headRadius: 0.28,
      headOffsetY: 1.66,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 50,
      alive: true,
      respawnTimerSec: 0,
      respawnDelaySec: 2.5,
    },
  ];
}

interface RangeHudState {
  weaponId: WeaponId;
  weaponName: string;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  isReloading: boolean;
  isAiming: boolean;
  isPointerLocked: boolean;
  hitMarker: "none" | "body" | "head";
  stats: MatchStats;
  killFeed: KillNotification[];
}

function ShootingRangeRig({
  onHudUpdate,
}: {
  onHudUpdate: (hud: RangeHudState) => void;
}) {
  const { camera, gl } = useThree();
  const materials = useMemo(() => getSharedMaterialLibrary(), []);
  const weaponCtrl = useMemo(() => new WeaponController(), []);
  const targetsRef = useRef<CombatTarget[]>(createRangeTargets());
  const statsRef = useRef<MatchStats>(createInitialMatchStats());
  const killFeedRef = useRef<KillNotification[]>([]);
  const hitMarkerRef = useRef<{ kind: "none" | "body" | "head"; ttl: number }>({
    kind: "none",
    ttl: 0,
  });
  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const firingRef = useRef(false);
  const lockedRef = useRef(false);
  const lastHudRef = useRef(0);
  const weaponGroupRef = useRef<THREE.Group>(null);
  const [equippedId, setEquippedId] = useState<WeaponId>("assault");
  const [targetVis, setTargetVis] = useState<boolean[]>([true, true, true]);
  const [tracerRender, setTracerRender] = useState<
    Array<{ start: THREE.Vector3; end: THREE.Vector3; id: number }>
  >([]);
  const tracerIdRef = useRef(0);

  const attemptFire = () => {
    const origin = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const shot = weaponCtrl.fire(origin, { x: forward.x, y: forward.y, z: forward.z }, Date.now());
    if (!shot) return;

    const spec = WEAPON_CATALOG[shot.intent.weaponId as WeaponId];
    statsRef.current.shotsFired += 1;

    for (let p = 0; p < shot.pellets; p++) {
      const spreadRad = (shot.spreadDeg * Math.PI) / 180;
      const sx = (Math.random() - 0.5) * spreadRad;
      const sy = (Math.random() - 0.5) * spreadRad;
      const rayDir = {
        x: forward.x + sx,
        y: forward.y + sy,
        z: forward.z,
      };
      const hit = raycastCombatTargets(origin, rayDir, targetsRef.current, spec.maxRange);
      const endPt = hit
        ? hit.hitPoint
        : {
            x: origin.x + rayDir.x * spec.maxRange,
            y: origin.y + rayDir.y * spec.maxRange,
            z: origin.z + rayDir.z * spec.maxRange,
          };

      weaponCtrl.effects.spawnShot(origin, endPt, Boolean(hit), hit?.zone === "head");

      if (p === 0) {
        tracerIdRef.current += 1;
        const id = tracerIdRef.current;
        setTracerRender((prev) => [
          ...prev.slice(-6),
          {
            start: new THREE.Vector3(origin.x, origin.y - 0.14, origin.z),
            end: new THREE.Vector3(endPt.x, endPt.y, endPt.z),
            id,
          },
        ]);
      }

      if (hit) {
        const isHead = hit.zone === "head";
        const dmg = isHead ? Math.round(spec.damage * spec.headshotMultiplier) : spec.damage;
        const res = applyShieldedDamage(hit.target.hp, hit.target.shield, dmg);
        hit.target.hp = res.remainingHp;
        hit.target.shield = res.remainingShield;
        statsRef.current.shotsHit += 1;
        statsRef.current.damageDealt += res.hpDamage + res.shieldAbsorbed;
        if (isHead) statsRef.current.headshots += 1;

        hitMarkerRef.current = { kind: isHead ? "head" : "body", ttl: 0.22 };
        weaponCtrl.audio.playHitConfirm(isHead);

        if (res.eliminated && hit.target.alive) {
          hit.target.alive = false;
          hit.target.respawnTimerSec = hit.target.respawnDelaySec;
          statsRef.current.kills += 1;
          killFeedRef.current = [
            {
              id: `${Date.now()}-${Math.random()}`,
              attacker: "YOU",
              target: hit.target.name,
              weaponId: spec.id,
              headshot: isHead,
              timestampMs: Date.now(),
            },
            ...killFeedRef.current.slice(0, 3),
          ];
        }
      }
    }
  };

  useEffect(() => {
    const dom = gl.domElement;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Digit1") {
        weaponCtrl.equip("assault");
        setEquippedId("assault");
      } else if (e.code === "Digit2") {
        weaponCtrl.equip("smg");
        setEquippedId("smg");
      } else if (e.code === "Digit3") {
        weaponCtrl.equip("sniper");
        setEquippedId("sniper");
      } else if (e.code === "Digit4") {
        weaponCtrl.equip("shotgun");
        setEquippedId("shotgun");
      } else if (e.code === "Digit5") {
        weaponCtrl.equip("pistol");
        setEquippedId("pistol");
      } else if (e.code === "KeyR") {
        weaponCtrl.reload();
      }
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== dom) return;
      yawRef.current -= e.movementX * 0.0022;
      pitchRef.current = Math.max(-0.9, Math.min(0.9, pitchRef.current - e.movementY * 0.0022));
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        weaponCtrl.aim.setAiming(true);
      } else if (e.button === 0) {
        if (document.pointerLockElement !== dom) {
          dom.requestPointerLock?.();
          return;
        }
        firingRef.current = true;
        attemptFire();
      }
    };
    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 2) weaponCtrl.aim.setAiming(false);
      if (e.button === 0) firingRef.current = false;
    };
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handlePointerLock = () => {
      lockedRef.current = document.pointerLockElement === dom;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousemove", handleMouseMove);
    dom.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    dom.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("pointerlockchange", handlePointerLock);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousemove", handleMouseMove);
      dom.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      dom.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("pointerlockchange", handlePointerLock);
    };
  }, [gl.domElement, weaponCtrl]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    stepTargetRespawns(targetsRef.current, dt);

    const wState = weaponCtrl.update(dt, 0);
    if (firingRef.current && wState.spec?.automatic) {
      attemptFire();
    }

    if (hitMarkerRef.current.ttl > 0) {
      hitMarkerRef.current.ttl = Math.max(0, hitMarkerRef.current.ttl - dt);
      if (hitMarkerRef.current.ttl === 0) hitMarkerRef.current.kind = "none";
    }

    // Apply camera look + recoil
    camera.position.set(0, 1.65, 2.5);
    camera.rotation.order = "YXZ";
    camera.rotation.y = yawRef.current + wState.recoil.yaw;
    camera.rotation.x = pitchRef.current + wState.recoil.pitch;
    camera.rotation.z = 0;

    if (wState.spec && camera instanceof THREE.PerspectiveCamera) {
      const fov = weaponCtrl.aim.computeTargetFov(wState.spec, 72);
      if (Math.abs(camera.fov - fov) > 0.08) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    // Position FPS GLB weapon viewmodel
    if (weaponGroupRef.current) {
      weaponGroupRef.current.position.copy(camera.position);
      weaponGroupRef.current.quaternion.copy(camera.quaternion);
      const o = wState.offset;
      weaponGroupRef.current.translateX(o.position.x);
      weaponGroupRef.current.translateY(o.position.y);
      weaponGroupRef.current.translateZ(o.position.z);
      weaponGroupRef.current.rotateX(o.rotation.x);
      weaponGroupRef.current.rotateY(o.rotation.y + Math.PI);
      weaponGroupRef.current.rotateZ(o.rotation.z);
    }

    const now = performance.now();
    if (now - lastHudRef.current >= 80) {
      lastHudRef.current = now;
      setTargetVis(targetsRef.current.map((t) => t.alive));
      if (wState.spec && wState.slot) {
        onHudUpdate({
          weaponId: wState.spec.id,
          weaponName: wState.spec.name,
          ammoInMag: wState.slot.ammoInMag,
          magSize: wState.spec.magazineSize,
          reserveAmmo: wState.slot.reserveAmmo,
          isReloading: wState.slot.isReloading,
          isAiming: weaponCtrl.aim.getIsAiming(),
          isPointerLocked: lockedRef.current,
          hitMarker: hitMarkerRef.current.kind,
          stats: { ...statsRef.current },
          killFeed: [...killFeedRef.current],
        });
      }
    }
  });

  return (
    <group>
      {/* Range floor & backdrop */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={materials.asphalt}>
        <planeGeometry args={[120, 120]} />
      </mesh>
      <mesh position={[0, 3.2, -26]} receiveShadow material={materials.armorTrim}>
        <boxGeometry args={[28, 6.4, 1.2]} />
      </mesh>
      <mesh position={[0, 5.4, -25.35]} material={materials.neonYellow}>
        <boxGeometry args={[16, 0.16, 0.12]} />
      </mesh>

      {/* Targets with visible body & head hit zones */}
      {targetsRef.current.map((t, idx) =>
        targetVis[idx] ? (
          <group key={t.id} position={[t.position.x, t.position.y, t.position.z]}>
            <mesh position={[0, t.bodyHeight / 2, 0]} castShadow receiveShadow material={materials.concrete}>
              <cylinderGeometry args={[t.bodyRadius, t.bodyRadius, t.bodyHeight, 16]} />
            </mesh>
            <mesh position={[0, t.headOffsetY, 0]} castShadow material={materials.neonBlue}>
              <sphereGeometry args={[t.headRadius, 16, 16]} />
            </mesh>
          </group>
        ) : null,
      )}

      {/* Recent tracer beams */}
      {tracerRender.map((tr) => {
        const dir = new THREE.Vector3().subVectors(tr.end, tr.start);
        const len = dir.length();
        const mid = new THREE.Vector3().addVectors(tr.start, tr.end).multiplyScalar(0.5);
        const quat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          dir.clone().normalize(),
        );
        return (
          <mesh key={tr.id} position={mid} quaternion={quat} material={materials.neonYellow}>
            <cylinderGeometry args={[0.015, 0.015, len, 6]} />
          </mesh>
        );
      })}

      {/* Equipped 3D GLB viewmodel */}
      <group ref={weaponGroupRef}>
        <WeaponModel weaponId={equippedId} scale={0.34} />
      </group>
    </group>
  );
}

/**
 * Playable Phase 05 Shooting Range testing all 5 weapons, ADS, recoil, spread,
 * reload, head/body hit zones, kill notifications, respawn, and match statistics.
 */
export function ShootingRangeScene() {
  const quality = useMemo(() => detectRecommendedQuality(), []);
  const [hud, setHud] = useState<RangeHudState>({
    weaponId: "assault",
    weaponName: WEAPON_CATALOG.assault.name,
    ammoInMag: 30,
    magSize: 30,
    reserveAmmo: 120,
    isReloading: false,
    isAiming: false,
    isPointerLocked: false,
    hitMarker: "none",
    stats: createInitialMatchStats(),
    killFeed: [],
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0e17] text-slate-100">
      <GameCanvas quality={quality}>
        <ShootingRangeRig onHudUpdate={setHud} />
      </GameCanvas>

      {/* Crosshair + headshot/body hit marker */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div
          className={`rounded-full border transition ${
            hud.hitMarker === "head"
              ? "h-5 w-5 border-rose-500"
              : hud.hitMarker === "body"
                ? "h-4 w-4 border-amber-400"
                : hud.isAiming
                  ? "h-2 w-2 border-amber-300"
                  : "h-3.5 w-3.5 border-white/80"
          }`}
        />
      </div>

      {/* Top stats bar */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120]/80 px-3 py-2 text-[11px] font-semibold backdrop-blur-md">
        <a
          href="/"
          className="rounded border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-400 hover:text-slate-950"
        >
          ← Lobby
        </a>
        <span className="text-amber-400">SHOOTING RANGE</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">
          KILLS {hud.stats.kills}
        </span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-rose-300">
          HS {hud.stats.headshots}
        </span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-emerald-300">
          DMG {hud.stats.damageDealt}
        </span>
      </div>

      {/* Kill feed */}
      <div className="pointer-events-none absolute right-3 top-3 flex flex-col gap-1">
        {hud.killFeed.map((k) => (
          <div
            key={k.id}
            className="rounded border border-amber-400/30 bg-[#0b1120]/85 px-2.5 py-1 text-[11px] font-semibold"
          >
            <span className="text-amber-400">{k.attacker}</span>{" "}
            <span className="text-slate-400">→</span>{" "}
            <span className="text-slate-100">{k.target}</span>{" "}
            {k.headshot && <span className="text-rose-400">[HS]</span>}
          </div>
        ))}
      </div>

      {/* Bottom weapon & ammo HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#0b1120]/80 p-1.5 text-[10px] font-semibold backdrop-blur-md">
          {INITIAL_WEAPON_IDS.map((id) => {
            const def = WEAPON_CATALOG[id];
            return (
              <span
                key={id}
                className={`rounded px-2 py-1 uppercase ${
                  hud.weaponId === id
                    ? "bg-amber-400 text-slate-950"
                    : "bg-white/5 text-slate-300"
                }`}
              >
                [{def.slot}] {id}
              </span>
            );
          })}
        </div>

        <div className="rounded-lg border border-white/10 bg-[#0b1120]/85 px-3 py-1.5 text-right backdrop-blur-md">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {hud.weaponName}
          </div>
          <div className="font-mono text-lg font-bold text-amber-300">
            {hud.isReloading ? "RELOADING..." : `${hud.ammoInMag} / ${hud.reserveAmmo}`}
          </div>
        </div>
      </div>

      {!hud.isPointerLocked && (
        <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-md border border-amber-400/40 bg-[#0b1120]/85 px-4 py-1.5 text-xs font-semibold text-amber-300">
          Click canvas to lock mouse · 1–5 Switch Weapon · RMB Aim · LMB Fire · R Reload
        </div>
      )}
    </div>
  );
}
