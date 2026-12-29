import { Suspense, memo, use, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, Sky } from "@react-three/drei";
import { CapsuleCollider, CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { SCOPE_CATALOG, armorById, buildMatchArsenal, outfitById, scopeById, weaponById } from "../data/armory.js";
import { getSocket } from "../services/socketService.js";
import { playClick, playFootstep, playGunshot, playHitmarker, playKick, playPunch, playReload, playRewardSound } from "../utils/audio3d.js";
import { CharacterModel } from "./CharacterModel.jsx";
import { AtmosphericMotes, CombatVFXLayer } from "./CombatVFX.jsx";
import { RealisticSky, resolveTimeOfDay } from "./RealisticSky.jsx";
import { ModKitProp } from "./ModKitAssets.jsx";
import { ShooterAssetProp, weaponGlbForKind } from "./ShooterLibAssets.jsx";
import { HealthKit3D } from "./PickupsAndSeats3D.jsx";
import { CITY, CITY_SEATS, CITY_TASKS, PLAYER_RADIUS, loadCity } from "./city.js";
import { findNearestSeat } from "./seats.js";
import {
  applyMedkit,
  createCityLoot,
  createEnemyDropLoot,
  createMedkitDrop,
  evaluateMeleeStrike,
  evaluateWeaponShot,
  MEDKIT,
  MELEE_MOVES,
  resolveMedkitPickup,
  TREASURE_CONFIG,
} from "./combatUtils.js";
import { GameMap } from "../components/GameMap.jsx";

const TREASURE = CITY.treasure;
const TREASURE_PLACE = TREASURE.street.toUpperCase();
const LIMIT = CITY.playRadius;
const SUN_OFFSET = [58, 72, 34];
const ENEMY_WEAPONS = ["weapon-mk18", "weapon-ak74m", "weapon-m870", "weapon-vector"];

function createInitialEnemies(mode) {
  return (mode === "training-ground" ? CITY.trainingEnemies : CITY.enemies).map((s, idx) => ({
    id: `e${idx + 1}`,
    name: `Hostile-${idx + 1}`,
    weaponId: ENEMY_WEAPONS[idx % ENEMY_WEAPONS.length],
    x: s.x,
    y: 0,
    z: s.z,
    patrolA: { x: s.x, z: s.z },
    patrolB: { x: s.patrolX, z: s.patrolZ },
    goingToB: true,
    seenUntil: 0,
    sees: false,
    nextLookAt: 0,
    blockedFor: 0,
    rotY: 0,
    hp: 100,
    maxHp: 100,
    alive: true,
    animState: "walk",
    isAimingNow: false,
    isShootingNow: false,
    hitFlashUntil: 0,
    aimingUntil: 0,
    muzzleUntil: 0,
    nextFireAt: 1.5 + idx * 0.4,
  }));
}

const _targetCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

const VEHICLE_KINDS = {
  suv: { name: "Tactical SUV", model: "q-cars-suv", fitSize: 4.35, maxSpeed: 13.5, boostSpeed: 19.5 },
  sports: { name: "Sports Interceptor", model: "q-cars-sportscar", fitSize: 4.25, maxSpeed: 16.5, boostSpeed: 23.0 },
};

function createInitialVehicles() {
  return CITY.vehicles.map((v) => ({
    ...VEHICLE_KINDS[v.sports ? "sports" : "suv"],
    id: v.id,
    x: v.x,
    y: 0,
    z: v.z,
    rotY: v.rotY,
    speed: 0,
  }));
}

function WeatherParticles({ enabled }) {
  const count = 96;
  const meshRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 24 + 1,
        z: (Math.random() - 0.5) * 90,
        speed: 14 + Math.random() * 6,
      })),
    [],
  );

  useFrame((_, delta) => {
    if (!enabled || !meshRef.current) return;
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y -= d.speed * delta;
      if (d.y < 0) d.y = 24;
      dummy.position.set(d.x, d.y, d.z);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!enabled) return null;
  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <boxGeometry args={[0.02, 0.35, 0.02]} />
      <meshBasicMaterial color="#94A3B8" transparent opacity={0.35} />
    </instancedMesh>
  );
}

function TracerBeam({ start, end, color, thick = 0.025 }) {
  const { mid, len, quat } = useMemo(() => {
    const s = new THREE.Vector3(...start);
    const e = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(e, s);
    const length = Math.max(0.08, dir.length());
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const m = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
    return { mid: m.toArray(), len: length, quat: q };
  }, [start, end]);

  return (
    <mesh position={mid} quaternion={quat}>
      <boxGeometry args={[thick, len, thick]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} />
    </mesh>
  );
}

function ArenaSimulation({
  mode,
  loadout,
  unlockedItemIds = [],
  settings,
  paused,
  unlockedTaskIds,
  damageMultiplier,
  onHudUpdate,
  onRequestTaskChallenge,
  onHitEnemy,
  onMatchEnd,
  combatActionsRef,
  multiplayerRoom,
  remotePlayers,
  serverZoneRadius = null,
  serverPlayerVitals = null,
}) {
  const { camera, gl } = useThree();
  const city = use(loadCity());
  const walls = city.collision;
  const focusRef = useRef({ x: CITY.spawn.x, z: CITY.spawn.z });
  const skyRef = useRef(null);
  const airRef = useRef(null);
  const sunRef = useRef(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const remotePlayersRef = useRef(remotePlayers);
  remotePlayersRef.current = remotePlayers;
  const initialSpawn = useMemo(() => {
    if (!multiplayerRoom?.players) return [CITY.spawn.x, 0.2, CITY.spawn.z];
    const me = multiplayerRoom.players.find((p) => p.socketId === getSocket().id);
    if (me?.pos) return [me.pos.x, Math.max(0.2, me.pos.y || 0.2), me.pos.z];
    return [CITY.spawn.x, 0.2, CITY.spawn.z];
  }, []);
  const myTeam = useMemo(() => {
    if (!multiplayerRoom?.players) return "ALPHA";
    return multiplayerRoom.players.find((p) => p.socketId === getSocket().id)?.squadTeam || "ALPHA";
  }, [multiplayerRoom?.players]);
  const rigidRef = useRef(null);
  const playerVisualRef = useRef(null);

  const keysRef = useRef({});
  const yawRef = useRef(CITY.spawn.rotY + Math.PI);
  const targetYawRef = useRef(CITY.spawn.rotY + Math.PI);
  const bodyYawRef = useRef(CITY.spawn.rotY);
  const pitchRef = useRef(0.18);
  const targetPitchRef = useRef(0.18);
  const smoothLookRef = useRef(new THREE.Vector3(0, 1.48, 0));
  const camInitRef = useRef(false);
  const aimingRef = useRef(false);
  const scopedToggleRef = useRef(false);
  const sprintToggleRef = useRef(false);
  const shootingRef = useRef(false);
  const touchInputRef = useRef({ fwd: 0, strafe: 0, crouch: false, jumpPressed: false });
  const lastTouchAtRef = useRef(0);
  const pauseSnapshotRef = useRef(null);
  const wasPausedRef = useRef(Boolean(paused));
  const animStateRef = useRef("idle");
  const triggerMeleeRef = useRef(null);
  const switchWeaponRef = useRef(null);
  const fireSingleShotRef = useRef(null);
  const reloadRef = useRef(null);
  const interactRef = useRef(null);
  const useMedkitRef = useRef(null);
  const pausedRef = useRef(paused);
  const settingsRef = useRef(settings);
  const activeSlotRef = useRef(0);
  const arsenalIdsRef = useRef([]);
  pausedRef.current = paused;
  settingsRef.current = settings;
  const [playerAnim, setPlayerAnim] = useState("idle");
  const [playerShootingVisual, setPlayerShootingVisual] = useState(false);

  const [arsenalIds, setArsenalIds] = useState(() => buildMatchArsenal(loadout, unlockedItemIds));
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [activeScopeId, setActiveScopeId] = useState(() => scopeById(loadout.scopeId).id);
  const activeScopeIdRef = useRef(activeScopeId);
  activeScopeIdRef.current = activeScopeId;
  activeSlotRef.current = activeSlotIdx;
  arsenalIdsRef.current = arsenalIds;
  const activeWeaponId = arsenalIds[activeSlotIdx] || arsenalIds[0] || loadout.primaryWeaponId;
  const weapon = weaponById(activeWeaponId);
  const armor = armorById(loadout.armorId);
  const outfit = outfitById(loadout.outfitId);
  const activeScope = scopeById(activeScopeId);

  const ammoByWeaponRef = useRef({});
  for (const wId of arsenalIds) {
    if (!ammoByWeaponRef.current[wId]) {
      const def = weaponById(wId);
      ammoByWeaponRef.current[wId] = { mag: def.magSize, reserve: def.reserveMax };
    }
  }

  const gameStateRef = useRef({
    hp: 100,
    maxHp: 100,
    shield: armor.maxShield,
    maxShield: armor.maxShield,
    activeWeaponId,
    mag: weapon.magSize,
    reserve: weapon.reserveMax,
    reloadingUntil: 0,
    lastShotAt: 0,
    muzzleFlashUntil: 0,
    interactUntil: 0,
    meleeUntil: 0,
    meleeType: null,
    lastMeleeAt: 0,
    meleeLungeX: 0,
    meleeLungeZ: 0,
    lastMeleeEvent: null,
    kills: 0,
    medkits: 0,
    nextMedkitAt: 0,
    vitalsGraceUntil: 0,
    zoneRadius: CITY.zone.start,
    nextZoneTick: 0,
    stepTimer: 0,
    runCamClock: 0,
    velX: 0,
    velZ: 0,
    hudTimer: 0,
    netTimer: 0,
    fpsFrames: 0,
    fpsWindowStart: performance.now(),
    measuredFps: 0,
    ended: false,
  });

  const enemiesRef = useRef(createInitialEnemies(mode));
  const enemyGroupRefs = useRef({});
  const vehiclesRef = useRef(createInitialVehicles());
  const vehicleGroupRefs = useRef({});
  const drivingVehicleIdRef = useRef(null);
  const seatedRef = useRef(null);
  const [enemyRenderList, setEnemyRenderList] = useState(() => enemiesRef.current);
  const lootRef = useRef(createCityLoot(CITY.loot));
  const [lootRenderList, setLootRenderList] = useState(() => lootRef.current);
  const [tracers, setTracers] = useState([]);
  const [impactVfx, setImpactVfx] = useState([]);
  const [shellCasings, setShellCasings] = useState([]);
  const [muzzleFlashPos, setMuzzleFlashPos] = useState(null);
  const zoneWallRef = useRef(null);
  const treasureKillsRequired = TREASURE_CONFIG.requiredKillsForMode(mode);
  const [treasureUnlockedVisual, setTreasureUnlockedVisual] = useState(false);

  // Freeze physics cleanly and restore exact player coordinates & camera angle when closing overlays/map
  useEffect(() => {
    const prevPaused = wasPausedRef.current;
    wasPausedRef.current = Boolean(paused);
    const body = rigidRef.current;
    if (!prevPaused && paused) {
      keysRef.current = {};
      shootingRef.current = false;
      aimingRef.current = false;
      touchInputRef.current.fwd = 0;
      touchInputRef.current.strafe = 0;
      touchInputRef.current.jumpPressed = false;
      const gs = gameStateRef.current;
      gs.velX = 0;
      gs.velZ = 0;
      if (body) {
        const t = body.translation();
        pauseSnapshotRef.current = {
          pos: { x: t.x, y: t.y, z: t.z },
          yaw: targetYawRef.current,
          pitch: targetPitchRef.current,
          bodyYaw: bodyYawRef.current,
        };
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      if (document.pointerLockElement === gl.domElement) {
        document.exitPointerLock?.();
      }
    } else if (prevPaused && !paused && pauseSnapshotRef.current && body) {
      const snap = pauseSnapshotRef.current;
      body.setTranslation(snap.pos, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      targetYawRef.current = snap.yaw;
      yawRef.current = snap.yaw;
      targetPitchRef.current = snap.pitch;
      pitchRef.current = snap.pitch;
      bodyYawRef.current = snap.bodyYaw;
      camInitRef.current = false;
      if (playerVisualRef.current) {
        playerVisualRef.current.position.set(snap.pos.x, snap.pos.y, snap.pos.z);
        playerVisualRef.current.rotation.y = snap.bodyYaw;
      }
      pauseSnapshotRef.current = null;
      gameStateRef.current.hudTimer = 0;
    }
  }, [paused, gl.domElement]);

  // Sync in-match equipment refill actions from unlocked tasks cleanly
  useEffect(() => {
    if (!combatActionsRef) return;
    combatActionsRef.current = {
      refillSupply: () => {
        const gs = gameStateRef.current;
        gs.reserve = Math.min(weapon.reserveMax + 60, gs.reserve + 45);
        if (ammoByWeaponRef.current[gs.activeWeaponId]) {
          ammoByWeaponRef.current[gs.activeWeaponId].reserve = gs.reserve;
        }
        gs.shield = Math.min(gs.maxShield, gs.shield + 35);
        gs.hp = Math.min(gs.maxHp, gs.hp + 25);
      },
      repairFull: () => {
        const gs = gameStateRef.current;
        gs.hp = gs.maxHp;
        gs.shield = gs.maxShield;
      },
      restoreWeaponSwap: () => {
        const gs = gameStateRef.current;
        gs.mag = weapon.magSize;
        gs.reserve = weapon.reserveMax;
        if (ammoByWeaponRef.current[gs.activeWeaponId]) {
          ammoByWeaponRef.current[gs.activeWeaponId] = { mag: gs.mag, reserve: gs.reserve };
        }
      },
      punch: () => triggerMeleeRef.current?.("punch"),
      kick: () => triggerMeleeRef.current?.("kick"),
      fireShot: () => fireSingleShotRef.current?.(),
      reloadMag: () => reloadRef.current?.(),
      toggleScope: () => {
        scopedToggleRef.current = !scopedToggleRef.current;
        gameStateRef.current.hudTimer = 0;
        playClick();
      },
      selectScope: (nextScopeId) => {
        const chosen = scopeById(nextScopeId);
        activeScopeIdRef.current = chosen.id;
        setActiveScopeId(chosen.id);
        gameStateRef.current.lastLootBanner = { text: `SCOPE: ${chosen.name.toUpperCase()}`, at: performance.now() };
        gameStateRef.current.hudTimer = 0;
        playClick();
      },
      cycleScope: () => {
        const curIdx = SCOPE_CATALOG.findIndex((s) => s.id === activeScopeIdRef.current);
        const next = SCOPE_CATALOG[(Math.max(0, curIdx) + 1) % SCOPE_CATALOG.length];
        activeScopeIdRef.current = next.id;
        setActiveScopeId(next.id);
        gameStateRef.current.lastLootBanner = { text: `SCOPE: ${next.name.toUpperCase()}`, at: performance.now() };
        gameStateRef.current.hudTimer = 0;
        playClick();
      },
      stepScopeZoom: (delta) => {
        const curIdx = SCOPE_CATALOG.findIndex((s) => s.id === activeScopeIdRef.current);
        const nextIdx = THREE.MathUtils.clamp(Math.max(0, curIdx) + delta, 0, SCOPE_CATALOG.length - 1);
        const next = SCOPE_CATALOG[nextIdx];
        if (next.id !== activeScopeIdRef.current) {
          activeScopeIdRef.current = next.id;
          setActiveScopeId(next.id);
          gameStateRef.current.lastLootBanner = { text: `ZOOM: ${next.zoomLabel}`, at: performance.now() };
          gameStateRef.current.hudTimer = 0;
          playClick();
        }
      },
      toggleSprint: () => {
        sprintToggleRef.current = !sprintToggleRef.current;
        gameStateRef.current.hudTimer = 0;
        playClick();
      },
      setTouchMove: (strafe, fwd) => {
        touchInputRef.current.strafe = THREE.MathUtils.clamp(strafe || 0, -1, 1);
        touchInputRef.current.fwd = THREE.MathUtils.clamp(fwd || 0, -1, 1);
      },
      lookDelta: (dx, dy) => {
        if (pausedRef.current) return;
        const isScopedMove = aimingRef.current || scopedToggleRef.current;
        const fovRatio = isScopedMove ? Math.max(0.28, scopeById(activeScopeIdRef.current).fov / 72) : 1.0;
        const sens = 0.0032 * (settingsRef.current?.cameraSensitivity || 1) * fovRatio;
        targetYawRef.current -= dx * sens;
        targetPitchRef.current = THREE.MathUtils.clamp(targetPitchRef.current + dy * sens, -0.35, 0.72);
      },
      triggerJump: () => {
        touchInputRef.current.jumpPressed = true;
      },
      toggleCrouch: () => {
        touchInputRef.current.crouch = !touchInputRef.current.crouch;
        gameStateRef.current.hudTimer = 0;
        playClick();
      },
      setTouchShooting: (active) => {
        shootingRef.current = Boolean(active);
      },
      switchWeapon: (slotIdx) => switchWeaponRef.current?.(slotIdx),
      interactOrClaim: () => interactRef.current?.(),
      useMedkit: () => useMedkitRef.current?.(),
    };
  }, [combatActionsRef, weapon]);

  // Stable keyboard & pointer controls (registered once so weapon/state changes never drop keys)
  useEffect(() => {
    const onKeyDown = (e) => {
      keysRef.current[e.code] = true;
      const curPaused = pausedRef.current;
      const kb = settingsRef.current?.keybindings || {};
      if (e.code === kb.reload && !curPaused) {
        reloadRef.current?.();
      }
      if (e.code === kb.interact && !e.repeat && !curPaused && rigidRef.current) {
        interactRef.current?.();
      }
      if (!curPaused && !e.repeat) {
        const punchKey = kb.punch || MELEE_MOVES.punch.keyCode;
        const kickKey = kb.kick || MELEE_MOVES.kick.keyCode;
        const shootKey = kb.shoot || "KeyF";
        const switchKey = kb.switchWeapon || "KeyQ";
        const scopeKey = kb.scope || "KeyV";
        const keyLower = (e.key || "").toLowerCase();
        const slots = arsenalIdsRef.current;

        if (e.code === (kb.heal || "KeyG")) {
          useMedkitRef.current?.();
        } else if (e.code === shootKey || (shootKey === "KeyF" && keyLower === "f")) {
          e.preventDefault();
          fireSingleShotRef.current?.();
        } else if (e.code === "Digit1" || e.key === "1") {
          switchWeaponRef.current?.(0);
        } else if (e.code === "Digit2" || e.key === "2") {
          switchWeaponRef.current?.(1);
        } else if (e.code === "Digit3" || e.key === "3") {
          switchWeaponRef.current?.(2);
        } else if (e.code === scopeKey || (scopeKey === "KeyV" && keyLower === "v")) {
          e.preventDefault();
          scopedToggleRef.current = !scopedToggleRef.current;
          gameStateRef.current.hudTimer = 0;
          playClick();
        } else if (e.code === "KeyO" || keyLower === "o") {
          e.preventDefault();
          combatActionsRef?.current?.cycleScope?.();
        } else if (e.code === "KeyZ" || keyLower === "z") {
          e.preventDefault();
          sprintToggleRef.current = !sprintToggleRef.current;
          gameStateRef.current.hudTimer = 0;
          playClick();
        } else if (e.code === switchKey || (switchKey === "KeyQ" && keyLower === "q")) {
          e.preventDefault();
          if (slots.length > 0) switchWeaponRef.current?.((activeSlotRef.current + 1) % slots.length);
        } else if (e.code === punchKey || (punchKey === "KeyP" && keyLower === "p")) {
          e.preventDefault();
          triggerMeleeRef.current?.("punch");
        } else if (e.code === kickKey || (kickKey === "KeyK" && keyLower === "k")) {
          e.preventDefault();
          triggerMeleeRef.current?.("kick");
        }
      }
    };

    const onWheel = (e) => {
      if (pausedRef.current) return;
      if (aimingRef.current || scopedToggleRef.current) {
        const zoomDelta = e.deltaY < 0 ? 1 : -1;
        combatActionsRef?.current?.stepScopeZoom?.(zoomDelta);
        return;
      }
      const slots = arsenalIdsRef.current;
      if (slots.length <= 1) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      switchWeaponRef.current?.((activeSlotRef.current + dir + slots.length) % slots.length);
    };

    const onKeyUp = (e) => {
      keysRef.current[e.code] = false;
    };

    const clearInputs = () => {
      keysRef.current = {};
      shootingRef.current = false;
      aimingRef.current = false;
      touchInputRef.current.fwd = 0;
      touchInputRef.current.strafe = 0;
      touchInputRef.current.jumpPressed = false;
    };

    const onMouseDown = (e) => {
      if (pausedRef.current) return;
      if (performance.now() - lastTouchAtRef.current < 650) return;
      if (e.target instanceof Element && e.target.closest("button, a, input, select, [data-touch-control]")) return;
      if (e.button === 0) shootingRef.current = true;
      if (e.button === 2) aimingRef.current = true;
    };
    const onMouseUp = (e) => {
      if (e.button === 0) shootingRef.current = false;
      if (e.button === 2) aimingRef.current = false;
    };
    const onMouseMove = (e) => {
      if (pausedRef.current) return;
      if (document.pointerLockElement === gl.domElement || e.buttons === 1 || e.buttons === 2) {
        const isScopedMove = aimingRef.current || scopedToggleRef.current;
        const fovRatio = isScopedMove ? Math.max(0.28, scopeById(activeScopeIdRef.current).fov / 72) : 1.0;
        const sens = 0.0024 * (settingsRef.current?.cameraSensitivity || 1) * fovRatio;
        targetYawRef.current -= e.movementX * sens;
        targetPitchRef.current = THREE.MathUtils.clamp(targetPitchRef.current + e.movementY * sens, -0.35, 0.72);
      }
    };
    const onContextMenu = (e) => e.preventDefault();

    const canvasEl = gl.domElement;
    let activeTouchLookId = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    const onCanvasPointerDown = (e) => {
      if (e.pointerType !== "touch") return;
      lastTouchAtRef.current = performance.now();
      if (pausedRef.current || activeTouchLookId !== null) return;
      activeTouchLookId = e.pointerId;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
    };
    const onCanvasPointerMove = (e) => {
      if (e.pointerType !== "touch" || e.pointerId !== activeTouchLookId) return;
      lastTouchAtRef.current = performance.now();
      if (pausedRef.current) return;
      const dx = e.clientX - lastTouchX;
      const dy = e.clientY - lastTouchY;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
      const isScopedMove = aimingRef.current || scopedToggleRef.current;
      const fovRatio = isScopedMove ? Math.max(0.28, scopeById(activeScopeIdRef.current).fov / 72) : 1.0;
      const sens = 0.0034 * (settingsRef.current?.cameraSensitivity || 1) * fovRatio;
      targetYawRef.current -= dx * sens;
      targetPitchRef.current = THREE.MathUtils.clamp(targetPitchRef.current + dy * sens, -0.35, 0.72);
    };
    const onCanvasPointerUp = (e) => {
      if (e.pointerId === activeTouchLookId) {
        activeTouchLookId = null;
      }
    };
    const onCanvasClick = () => {
      if (performance.now() - lastTouchAtRef.current < 650) return;
      if (!pausedRef.current && canvasEl.requestPointerLock) {
        try {
          Promise.resolve(canvasEl.requestPointerLock()).catch(() => {});
        } catch {
          // Ignore pointer lock rejection in automated browsers
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearInputs);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("wheel", onWheel, { passive: true });
    canvasEl.addEventListener("pointerdown", onCanvasPointerDown);
    window.addEventListener("pointermove", onCanvasPointerMove);
    window.addEventListener("pointerup", onCanvasPointerUp);
    window.addEventListener("pointercancel", onCanvasPointerUp);
    canvasEl.addEventListener("click", onCanvasClick);
    canvasEl.addEventListener("contextmenu", onContextMenu);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearInputs);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("wheel", onWheel);
      canvasEl.removeEventListener("pointerdown", onCanvasPointerDown);
      window.removeEventListener("pointermove", onCanvasPointerMove);
      window.removeEventListener("pointerup", onCanvasPointerUp);
      window.removeEventListener("pointercancel", onCanvasPointerUp);
      canvasEl.removeEventListener("click", onCanvasClick);
      canvasEl.removeEventListener("contextmenu", onContextMenu);
      if (document.pointerLockElement === canvasEl) {
        document.exitPointerLock?.();
      }
    };
  }, [gl.domElement]);

  function switchWeapon(targetIdx) {
    if (paused || targetIdx < 0 || targetIdx >= arsenalIds.length) return;
    const nextId = arsenalIds[targetIdx];
    const gs = gameStateRef.current;
    if (!nextId || nextId === gs.activeWeaponId) return;

    // Persist current magazine & reserve before swapping
    ammoByWeaponRef.current[gs.activeWeaponId] = { mag: gs.mag, reserve: gs.reserve };
    const nextDef = weaponById(nextId);
    const nextAmmo = ammoByWeaponRef.current[nextId] || { mag: nextDef.magSize, reserve: nextDef.reserveMax };
    ammoByWeaponRef.current[nextId] = nextAmmo;

    gs.activeWeaponId = nextId;
    gs.mag = nextAmmo.mag;
    gs.reserve = nextAmmo.reserve;
    gs.reloadingUntil = 0;
    gs.hudTimer = 0;
    setActiveSlotIdx(targetIdx);
    playClick();
  }
  switchWeaponRef.current = switchWeapon;

  function fireCurrentWeapon(pos, isCrouch) {
    const gs = gameStateRef.current;
    const now = performance.now();
    if (paused || gs.ended || now <= gs.reloadingUntil || now - gs.lastShotAt < weapon.fireRateMs) return;

    if (gs.mag > 0) {
      gs.lastShotAt = now;
      gs.muzzleFlashUntil = now + 150;
      gs.mag -= 1;
      if (ammoByWeaponRef.current[gs.activeWeaponId]) {
        ammoByWeaponRef.current[gs.activeWeaponId].mag = gs.mag;
      }
      playGunshot(weapon.damage >= 45 || weapon.kind === "shotgun");
      setPlayerShootingVisual(true);
      setMuzzleFlashPos({ x: pos.x, y: pos.y + (isCrouch ? 1.05 : 1.45), z: pos.z });
      setTimeout(() => setMuzzleFlashPos(null), 55);
      // Eject spinning brass shell casing to the shooter's right side
      if (settings.graphicsPreset !== "low") {
        const rightX = Math.cos(yawRef.current);
        const rightZ = -Math.sin(yawRef.current);
        setShellCasings((prev) => [
          ...prev.slice(-10),
          {
            id: `sh-${now}-${Math.random().toString(36).slice(2, 6)}`,
            x: pos.x + rightX * 0.25,
            y: pos.y + (isCrouch ? 1.02 : 1.38),
            z: pos.z + rightZ * 0.25,
            vx: rightX * (1.5 + Math.random() * 0.8),
            vy: 1.8 + Math.random() * 0.7,
            vz: rightZ * (1.5 + Math.random() * 0.8),
          },
        ]);
      }

      const isScopedNow = aimingRef.current || scopedToggleRef.current;
      const scopeDefNow = scopeById(activeScopeIdRef.current);
      const effectiveWeapon = isScopedNow ? { ...weapon, spread: weapon.spread * scopeDefNow.spreadFactor } : weapon;
      const muzzleOrigin = new THREE.Vector3(pos.x, pos.y + (isCrouch ? 1.0 : 1.42), pos.z);
      const remoteTargets = (remotePlayersRef.current || [])
        .filter((rp) => rp.alive !== false && (mode !== "squad" || rp.squadTeam !== myTeam))
        .map((rp) => ({
          id: `remote:${rp.socketId}`,
          socketId: rp.socketId,
          x: rp.pos?.x || 0,
          y: rp.pos?.y || 0,
          z: rp.pos?.z || 0,
          alive: true,
          isRemotePlayer: true,
        }));
      const { tracers: shotTracers, hits } = evaluateWeaponShot({
        weapon: effectiveWeapon,
        origin: muzzleOrigin,
        yaw: yawRef.current,
        pitch: pitchRef.current,
        enemies: [...enemiesRef.current, ...remoteTargets],
        damageMultiplier,
        clearance: (a, b) => walls.raycast(a.x, a.y, a.z, b.x, b.y, b.z),
      });

      if (hits.length > 0) {
        let localEnemyHit = false;
        for (const { enemy: struckEnemy, totalDamage } of hits) {
          if (struckEnemy.isRemotePlayer) {
            if (multiplayerRoom?.code && !multiplayerRoom?.isLocal) {
              getSocket().emit("player:hit", {
                code: multiplayerRoom.code,
                targetSocketId: struckEnemy.socketId,
                damage: Math.round(totalDamage),
              });
            }
            continue;
          }
          localEnemyHit = true;
          struckEnemy.hp = Math.max(0, struckEnemy.hp - totalDamage);
          struckEnemy.hitFlashUntil = now + 220;
          struckEnemy.animState = struckEnemy.hp <= 0 ? "defeat" : "hit";
          const isKillNow = struckEnemy.hp <= 0 && struckEnemy.alive;
          setImpactVfx((prev) => [
            ...prev.slice(-10),
            {
              id: `fx-${now}-${Math.random().toString(36).slice(2, 6)}`,
              x: struckEnemy.x,
              y: (struckEnemy.y || 0) + (isKillNow ? 0.2 : 1.25),
              z: struckEnemy.z,
              kind: isKillNow ? "kill" : "hit",
              seed: Math.random() * 10,
            },
          ]);
          if (isKillNow) {
            struckEnemy.alive = false;
            gs.kills += 1;
            gs.reserve += 12;
            if (ammoByWeaponRef.current[gs.activeWeaponId]) {
              ammoByWeaponRef.current[gs.activeWeaponId].reserve = gs.reserve;
            }
            spawnDropForKilledEnemy(struckEnemy, now);
            if (gs.kills === treasureKillsRequired) {
              setTreasureUnlockedVisual(true);
              gs.lastLootBanner = { text: `TREASURE UNLOCKED! CLAIM AT ${TREASURE_PLACE} [E]`, at: now };
            }
          }
        }
        playHitmarker();
        onHitEnemy?.();
        if (localEnemyHit) setEnemyRenderList([...enemiesRef.current]);
      }

      setTracers((prev) => [
        ...prev.slice(-8),
        ...shotTracers.map((t, idx) => ({
          id: `${now}-${idx}-${Math.random()}`,
          start: t.start,
          end: t.end,
          color: weapon.kind === "shotgun" ? "#FB923C" : "#FBBF24",
          thick: weapon.kind === "marksman" ? 0.04 : 0.028,
          born: now + 60,
        })),
      ]);
      gs.hudTimer = 0;
    } else if (gs.reserve > 0) {
      gs.reloadingUntil = now + 1150;
      playReload();
      setTimeout(() => {
        const active = gameStateRef.current.activeWeaponId;
        const def = weaponById(active);
        const slotAmmo = ammoByWeaponRef.current[active] || gameStateRef.current;
        const take = Math.min(def.magSize - slotAmmo.mag, slotAmmo.reserve);
        slotAmmo.mag += take;
        slotAmmo.reserve -= take;
        if (gameStateRef.current.activeWeaponId === active) {
          gameStateRef.current.mag = slotAmmo.mag;
          gameStateRef.current.reserve = slotAmmo.reserve;
        }
      }, 1050);
    }
  }
  fireSingleShotRef.current = () => {
    if (!rigidRef.current) return;
    fireCurrentWeapon(rigidRef.current.translation(), Boolean(keysRef.current[settings.keybindings?.crouch || "KeyC"]));
  };

  function spawnDropForKilledEnemy(en, now) {
    const drops = [...createEnemyDropLoot(en, now), ...createMedkitDrop(en, gameStateRef.current.kills, now)];
    lootRef.current = [...lootRef.current, ...drops];
    setLootRenderList([...lootRef.current]);
  }

  function healWithMedkit() {
    const gs = gameStateRef.current;
    const now = performance.now();
    Object.assign(gs, applyMedkit(gs));
    gs.nextMedkitAt = now + MEDKIT.cooldownMs;
    gs.lastLootBanner = { text: `HEALTH KIT USED · +${MEDKIT.hpBonus} HP · +${MEDKIT.shieldBonus} SHIELD`, at: now };
    gs.hudTimer = 0;
    playRewardSound();
    if (multiplayerRoom?.code && !multiplayerRoom?.isLocal) {
      // The room keeps its own copy of our health; ignore its old value until it answers
      gs.vitalsGraceUntil = now + 800;
      getSocket().emit("player:heal", { code: multiplayerRoom.code });
    }
  }

  useMedkitRef.current = () => {
    const gs = gameStateRef.current;
    const now = performance.now();
    if (gs.ended || gs.hp <= 0 || now < gs.nextMedkitAt) return;
    const full = gs.hp >= gs.maxHp && gs.shield >= gs.maxShield;
    if (gs.medkits <= 0 || full) {
      gs.lastLootBanner = { text: full ? "HEALTH ALREADY FULL" : "NO HEALTH KITS IN BAG", at: now };
      gs.hudTimer = 0;
      return;
    }
    gs.medkits -= 1;
    healWithMedkit();
  };

  function sitDown(seat) {
    const gs = gameStateRef.current;
    const body = rigidRef.current;
    seatedRef.current = seat;
    sprintToggleRef.current = false;
    scopedToggleRef.current = false;
    touchInputRef.current.crouch = false;
    gs.velX = 0;
    gs.velZ = 0;
    // Physics is off while seated, otherwise the desk would push the operator away
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setEnabled(false);
    body.setTranslation({ x: seat.x, y: 0, z: seat.z }, true);
    // Look from behind one shoulder so the seated operator stays in view
    const lookYaw = seat.faceYaw + Math.PI + 0.55;
    targetYawRef.current = yawRef.current + Math.atan2(Math.sin(lookYaw - yawRef.current), Math.cos(lookYaw - yawRef.current));
    gs.hudTimer = 0;
    playClick();
  }

  function standUp() {
    const seat = seatedRef.current;
    if (!seat) return;
    seatedRef.current = null;
    rigidRef.current.setEnabled(true);
    rigidRef.current.setTranslation({ x: seat.exit.x, y: 0.1, z: seat.exit.z }, true);
    rigidRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
    gameStateRef.current.hudTimer = 0;
  }

  function applyAmmoAndMagRefill(bonusAmount = 60, customLabel = null) {
    const gs = gameStateRef.current;
    const def = weaponById(gs.activeWeaponId);
    gs.mag = def.magSize;
    gs.reserve = Math.min(def.reserveMax + 120, gs.reserve + bonusAmount);
    ammoByWeaponRef.current[gs.activeWeaponId] = { mag: gs.mag, reserve: gs.reserve };
    for (const id of arsenalIdsRef.current) {
      if (id === gs.activeWeaponId) continue;
      const otherDef = weaponById(id);
      const cur = ammoByWeaponRef.current[id] || { mag: otherDef.magSize, reserve: otherDef.reserveMax };
      ammoByWeaponRef.current[id] = {
        mag: cur.mag,
        reserve: Math.min(otherDef.reserveMax + 60, cur.reserve + Math.round(bonusAmount * 0.5)),
      };
    }
    gs.lastLootBanner = {
      text: customLabel || `MAGS & BULLETS REFILLED (+${bonusAmount})`,
      at: performance.now(),
    };
    playRewardSound();
    gs.hudTimer = 0;
  }

  function replaceActiveWeapon(newWeaponId) {
    const gs = gameStateRef.current;
    const def = weaponById(newWeaponId);
    const curSlots = [...arsenalIdsRef.current];
    const existingIdx = curSlots.indexOf(newWeaponId);

    if (existingIdx >= 0) {
      ammoByWeaponRef.current[gs.activeWeaponId] = { mag: gs.mag, reserve: gs.reserve };
      ammoByWeaponRef.current[newWeaponId] = { mag: def.magSize, reserve: def.reserveMax + 30 };
      gs.activeWeaponId = newWeaponId;
      gs.mag = def.magSize;
      gs.reserve = def.reserveMax + 30;
      setActiveSlotIdx(existingIdx);
      gs.lastLootBanner = { text: `${def.name.toUpperCase()} REFITTED (FULL AMMO)`, at: performance.now() };
    } else {
      const replaceIdx = activeSlotRef.current;
      curSlots[replaceIdx] = newWeaponId;
      ammoByWeaponRef.current[newWeaponId] = { mag: def.magSize, reserve: def.reserveMax + 30 };
      gs.activeWeaponId = newWeaponId;
      gs.mag = def.magSize;
      gs.reserve = def.reserveMax + 30;
      setArsenalIds(curSlots);
      gs.lastLootBanner = { text: `WEAPON REPLACED: ${def.name.toUpperCase()}`, at: performance.now() };
    }
    gs.reloadingUntil = 0;
    playReload();
    gs.hudTimer = 0;
  }

  function findNearestWeaponLoot(pos) {
    let best = null;
    let bestDist = 2.9;
    for (const item of lootRef.current) {
      if (!item.active || item.kind !== "weapon") continue;
      const d = Math.hypot(pos.x - item.x, pos.z - item.z);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  reloadRef.current = () => {
    const gs = gameStateRef.current;
    if (gs.mag < weapon.magSize && gs.reserve > 0 && performance.now() > gs.reloadingUntil) {
      gs.reloadingUntil = performance.now() + 1150;
      playReload();
      animStateRef.current = "reload";
      setPlayerAnim("reload");
      setTimeout(() => {
        const needed = weapon.magSize - gs.mag;
        const take = Math.min(needed, gs.reserve);
        gs.mag += take;
        gs.reserve -= take;
        if (ammoByWeaponRef.current[gs.activeWeaponId]) {
          ammoByWeaponRef.current[gs.activeWeaponId] = { mag: gs.mag, reserve: gs.reserve };
        }
      }, 1050);
    }
  };
  interactRef.current = () => {
    if (!rigidRef.current) return;
    if (seatedRef.current) {
      standUp();
      return;
    }
    const p = rigidRef.current.translation();
    const gs = gameStateRef.current;
    const distTreasure = Math.hypot(p.x - TREASURE.x, p.z - TREASURE.z);
    if (distTreasure <= TREASURE_CONFIG.claimRadius) {
      if (gs.kills >= treasureKillsRequired && !gs.ended) {
        gs.ended = true;
        playRewardSound();
        onMatchEnd({
          won: true,
          reason: `Golden Treasure Claimed after defeating ${gs.kills} opponent(s)!`,
          kills: gs.kills,
          hp: gs.hp,
        });
      } else {
        const rem = Math.max(0, treasureKillsRequired - gs.kills);
        gs.lastLootBanner = {
          text: `TREASURE LOCKED · KILL ${rem} MORE OPPONENT${rem === 1 ? "" : "S"}`,
          at: performance.now(),
        };
        gs.hudTimer = 0;
      }
      return;
    }

    const nearLoot = findNearestWeaponLoot(p);
    if (nearLoot) {
      gs.interactUntil = performance.now() + 550;
      nearLoot.active = false;
      setLootRenderList([...lootRef.current]);
      replaceActiveWeapon(nearLoot.weaponId);
      return;
    }

    // Enter / Exit driveable playground car with [E]
    if (drivingVehicleIdRef.current) {
      const car = vehiclesRef.current.find((v) => v.id === drivingVehicleIdRef.current);
      drivingVehicleIdRef.current = null;
      if (car && rigidRef.current) {
        car.speed = 0;
        const sideX = Math.cos(car.rotY);
        const sideZ = -Math.sin(car.rotY);
        const out = walls.resolve(car.x - sideX * 2.15, car.z - sideZ * 2.15, PLAYER_RADIUS);
        rigidRef.current.setTranslation({ x: out.x, y: 0.1, z: out.z }, true);
        rigidRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
        if (playerVisualRef.current) playerVisualRef.current.visible = true;
        gs.lastLootBanner = { text: `EXITED ${car.name.toUpperCase()}`, at: performance.now() };
      }
      gs.hudTimer = 0;
      return;
    }
    const nearSeat = findNearestSeat(p, CITY_SEATS);
    if (nearSeat) {
      sitDown(nearSeat);
      return;
    }
    const nearCar = vehiclesRef.current.find((v) => Math.hypot(p.x - v.x, p.z - v.z) < 4.5);
    if (nearCar) {
      drivingVehicleIdRef.current = nearCar.id;
      yawRef.current = nearCar.rotY + Math.PI;
      if (playerVisualRef.current) playerVisualRef.current.visible = false;
      gs.lastLootBanner = { text: `DRIVING ${nearCar.name.toUpperCase()} · [WASD] STEER · [SHIFT] BOOST · [E] EXIT`, at: performance.now() };
      gs.hudTimer = 0;
      return;
    }

    const nearest = findNearestTask(p);
    if (nearest) {
      gs.interactUntil = performance.now() + 550;
      if (document.pointerLockElement) document.exitPointerLock?.();
      onRequestTaskChallenge(nearest);
    }
  };

  function triggerMelee(moveKind) {
    const cfg = MELEE_MOVES[moveKind];
    const gs = gameStateRef.current;
    const now = performance.now();
    if (!cfg || paused || gs.ended || !rigidRef.current) return;
    if (now - gs.lastMeleeAt < cfg.cooldownMs) return;
    standUp();

    const p = rigidRef.current.translation();
    const fwdX = -Math.sin(yawRef.current);
    const fwdZ = -Math.cos(yawRef.current);

    gs.lastMeleeAt = now;
    gs.meleeUntil = now + cfg.animMs;
    gs.meleeType = moveKind;
    gs.meleeLungeX = fwdX * cfg.lungeSpeed;
    gs.meleeLungeZ = fwdZ * cfg.lungeSpeed;

    animStateRef.current = moveKind;
    setPlayerAnim(moveKind);

    if (moveKind === "punch") playPunch();
    else playKick();

    const hit = evaluateMeleeStrike({
      playerPos: p,
      forwardX: fwdX,
      forwardZ: fwdZ,
      enemies: enemiesRef.current,
      moveKind,
      damageMultiplier,
      limit: LIMIT,
    });

    const strikeHeight = moveKind === "kick" ? 0.85 : 1.38;
    const strikeStart = [p.x, p.y + strikeHeight, p.z];

    if (hit) {
      const en = hit.enemy;
      en.hp = Math.max(0, en.hp - hit.damage);
      const landed = walls.resolve(hit.nextX, hit.nextZ, PLAYER_RADIUS);
      en.x = landed.x;
      en.z = landed.z;
      en.hitFlashUntil = now + 260;
      en.staggerUntil = now + hit.staggerSec * 1000;
      en.animState = en.hp <= 0 ? "defeat" : "hit";
      const isKo = en.hp <= 0;
      playHitmarker();
      onHitEnemy?.();
      if (isKo) {
        en.alive = false;
        gs.kills += 1;
        gs.reserve += 12;
        if (ammoByWeaponRef.current[gs.activeWeaponId]) {
          ammoByWeaponRef.current[gs.activeWeaponId].reserve = gs.reserve;
        }
        spawnDropForKilledEnemy(en, now);
        if (gs.kills === treasureKillsRequired) {
          setTreasureUnlockedVisual(true);
          gs.lastLootBanner = { text: `TREASURE UNLOCKED! CLAIM AT ${TREASURE_PLACE} [E]`, at: now };
        }
      }
      gs.lastMeleeEvent = {
        id: now,
        moveKind,
        label: cfg.label.toUpperCase(),
        hit: true,
        damage: hit.damage,
        ko: isKo,
        at: now,
      };
      setEnemyRenderList([...enemiesRef.current]);
      setTracers((prev) => [
        ...prev.slice(-10),
        { id: `melee-${now}`, start: strikeStart, end: [en.x, en.y + strikeHeight, en.z], color: hit.tracerColor, thick: 0.11, born: now + 150 },
      ]);
    } else {
      gs.lastMeleeEvent = {
        id: now,
        moveKind,
        label: cfg.label.toUpperCase(),
        hit: false,
        damage: 0,
        ko: false,
        at: now,
      };
      const whiffEnd = [p.x + fwdX * (cfg.range * 0.78), p.y + strikeHeight, p.z + fwdZ * (cfg.range * 0.78)];
      setTracers((prev) => [
        ...prev.slice(-10),
        { id: `melee-${now}`, start: strikeStart, end: whiffEnd, color: cfg.tracerColor, thick: 0.08, born: now + 120 },
      ]);
    }
    gs.hudTimer = 0;
  }
  triggerMeleeRef.current = triggerMelee;

  function findNearestTask(pos) {
    let best = null;
    let bestDist = 3.8;
    for (const t of CITY_TASKS) {
      if (unlockedTaskIds.includes(t.id) && t.taskType !== "unlock_extraction") continue;
      if (t.id === "intel-vault" && !unlockedTaskIds.includes("bunker-door")) continue;
      const d = Math.hypot(pos.x - t.pos[0], pos.z - t.pos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  function keepCameraOutOfWalls(x, y, z) {
    const c = camera.position;
    const t = walls.raycast(x, y, z, c.x, c.y, c.z);
    if (t >= 1) return;
    const len = Math.hypot(c.x - x, c.y - y, c.z - z);
    const k = Math.max(0.05, t - 0.35 / Math.max(len, 0.35));
    c.set(x + (c.x - x) * k, y + (c.y - y) * k, z + (c.z - z) * k);
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const gs = gameStateRef.current;

    // Measure genuine FPS over 500ms windows
    gs.fpsFrames += 1;
    if (now - gs.fpsWindowStart >= 500) {
      gs.measuredFps = Math.round((gs.fpsFrames * 1000) / (now - gs.fpsWindowStart));
      gs.fpsFrames = 0;
      gs.fpsWindowStart = now;
    }

    if (!rigidRef.current) return;
    const pos = rigidRef.current.translation();

    // Sky, floating dust and the sun's shadow box travel with the player
    focusRef.current.x = pos.x;
    focusRef.current.z = pos.z;
    skyRef.current?.position.set(pos.x, 0, pos.z);
    airRef.current?.position.set(Math.round(pos.x / 25) * 25, 0, Math.round(pos.z / 25) * 25);
    if (sunRef.current) {
      const sx = Math.round(pos.x / 6) * 6;
      const sz = Math.round(pos.z / 6) * 6;
      sunRef.current.position.set(sx + SUN_OFFSET[0], SUN_OFFSET[1], sz + SUN_OFFSET[2]);
      sunTarget.position.set(sx, 0, sz);
    }

    // Close third-person camera OR unobstructed tactical ADS scope sightline aligned with bullet vector
    const isScopedNow = aimingRef.current || scopedToggleRef.current;
    const scopeDefFrame = scopeById(activeScopeIdRef.current);
    const isHighZoomScope = isScopedNow && scopeDefFrame.fov <= 45;
    const k = keysRef.current;
    const touchIn = touchInputRef.current;
    const touchMag = Math.hypot(touchIn.fwd, touchIn.strafe);
    const isCrouch = Boolean(k[settings.keybindings?.crouch || "KeyC"] || touchIn.crouch);
    const sprintKey = settings.keybindings?.sprint || "ShiftLeft";
    const shiftHeld = Boolean(k[sprintKey] || k.ShiftRight);
    const isSprint = (shiftHeld || Boolean(sprintToggleRef.current) || touchMag > 0.78) && !isCrouch && !isScopedNow;
    const isMovingKey = Boolean(
      sprintToggleRef.current ||
        touchMag > 0.12 ||
        k[settings.keybindings?.forward || "KeyW"] ||
        k[settings.keybindings?.backward || "KeyS"] ||
        k[settings.keybindings?.right || "KeyD"] ||
        k[settings.keybindings?.left || "KeyA"] ||
        k.ArrowUp ||
        k.ArrowDown,
    );
    // Smooth low-latency camera look damping (frame-rate independent)
    const lookFollow = 1 - Math.exp(-32 * dt);
    yawRef.current += (targetYawRef.current - yawRef.current) * lookFollow;
    pitchRef.current += (targetPitchRef.current - pitchRef.current) * lookFollow;

    const curSpeed = Math.hypot(gs.velX, gs.velZ);
    const targetFov = isScopedNow ? scopeDefFrame.fov : isSprint && isMovingKey ? 80 : curSpeed > 1.2 ? 75 : 72;
    if (Math.abs(camera.fov - targetFov) > 0.06) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-12 * dt));
      camera.updateProjectionMatrix();
    }

    const crouchCamOffset = isCrouch || seatedRef.current ? -0.36 : 0;
    const curVelPre = rigidRef.current.linvel();
    const groundedPre = Math.abs(curVelPre.y) < 0.35;
    const bobStrength = !isScopedNow && groundedPre ? THREE.MathUtils.clamp((curSpeed - 0.5) / 3.8, 0, 1) : 0;
    const runBobY = bobStrength > 0.01 ? Math.sin(gs.runCamClock * 2) * (isSprint ? 0.048 : 0.022) * bobStrength : 0;
    const runBobX = bobStrength > 0.01 ? Math.cos(gs.runCamClock) * (isSprint ? 0.03 : 0.014) * bobStrength : 0;

    const camDist = isHighZoomScope ? 0.12 : isScopedNow ? 0.95 : isSprint && isMovingKey ? 3.45 : 3.25;
    const camHeight = (isScopedNow ? 1.44 : 1.78) + crouchCamOffset + runBobY;
    const shoulderOffset = (isHighZoomScope ? 0.0 : isScopedNow ? 0.32 : 0.6) + runBobX;
    _targetCamPos.set(
      pos.x + Math.sin(yawRef.current) * camDist + Math.cos(yawRef.current) * shoulderOffset,
      pos.y + camHeight + (isScopedNow ? 0 : Math.sin(pitchRef.current) * 1.9),
      pos.z + Math.cos(yawRef.current) * camDist - Math.sin(yawRef.current) * shoulderOffset,
    );

    const aimOriginX = pos.x + (isHighZoomScope ? 0 : isScopedNow ? Math.cos(yawRef.current) * 0.14 : Math.cos(yawRef.current) * 0.22);
    const aimOriginZ = pos.z - (isHighZoomScope ? 0 : isScopedNow ? Math.sin(yawRef.current) * 0.14 : Math.sin(yawRef.current) * 0.22);
    const aimHeightY = pos.y + (isScopedNow ? 1.44 : 1.48) + crouchCamOffset + runBobY * 0.45;
    _lookTarget.set(
      aimOriginX - Math.sin(yawRef.current) * 24,
      aimHeightY - pitchRef.current * (isScopedNow ? 17.28 : 12),
      aimOriginZ - Math.cos(yawRef.current) * 24,
    );

    if (!camInitRef.current) {
      camera.position.copy(_targetCamPos);
      smoothLookRef.current.copy(_lookTarget);
      camInitRef.current = true;
    } else {
      camera.position.lerp(_targetCamPos, 1 - Math.exp(-(isScopedNow ? 24 : 14) * dt));
      smoothLookRef.current.lerp(_lookTarget, 1 - Math.exp(-(isScopedNow ? 28 : 18) * dt));
    }
    keepCameraOutOfWalls(pos.x, pos.y + 1.5, pos.z);
    camera.lookAt(smoothLookRef.current);

    if (playerVisualRef.current) {
      // Backed against a wall the camera is almost inside the operator, so look past them
      const tooClose = Math.hypot(camera.position.x - pos.x, camera.position.z - pos.z) < 1.25;
      playerVisualRef.current.visible = !((isHighZoomScope || (tooClose && !isScopedNow)) && !paused && !gs.ended);
    }

    if (paused || gs.ended) return;

    // 1. Third-Person Character Movement + Smooth Turning via Rapier Physics Velocity
    const arrowTurnRate = isScopedNow ? Math.max(0.65, (scopeDefFrame.fov / 72) * 2.2) : 2.2;
    if (k.ArrowLeft) targetYawRef.current += arrowTurnRate * dt;
    if (k.ArrowRight) targetYawRef.current -= arrowTurnRate * dt;

    const forward = _fwd.set(-Math.sin(yawRef.current), 0, -Math.cos(yawRef.current));
    const right = _right.set(Math.cos(yawRef.current), 0, -Math.sin(yawRef.current));
    const moveDir = _moveDir.set(0, 0, 0);

    if (k[settings.keybindings?.forward || "KeyW"] || k.ArrowUp) moveDir.add(forward);
    if (k[settings.keybindings?.backward || "KeyS"] || k.ArrowDown) {
      moveDir.sub(forward);
      sprintToggleRef.current = false;
    }
    if (k[settings.keybindings?.right || "KeyD"]) moveDir.add(right);
    if (k[settings.keybindings?.left || "KeyA"]) moveDir.sub(right);
    if (Math.abs(touchIn.fwd) > 0.08 || Math.abs(touchIn.strafe) > 0.08) {
      moveDir.addScaledVector(forward, touchIn.fwd);
      moveDir.addScaledVector(right, touchIn.strafe);
    }
    if (isSprint && sprintToggleRef.current && moveDir.lengthSq() < 0.001 && now >= gs.meleeUntil) {
      moveDir.add(forward);
    }

    const moveSpeed = isCrouch ? 3.4 : isSprint ? 9.2 : isScopedNow ? 4.2 : 6.1;

    // Driveable Vehicle Mode (smooth steering, acceleration, boost & bridge driving!)
    if (drivingVehicleIdRef.current) {
      const car = vehiclesRef.current.find((v) => v.id === drivingVehicleIdRef.current);
      if (car) {
        const throttle =
          (k[settings.keybindings?.forward || "KeyW"] || k.ArrowUp ? 1 : 0) -
          (k[settings.keybindings?.backward || "KeyS"] || k.ArrowDown ? 1 : 0) +
          (touchIn.moveY || 0);
        const steer =
          (k[settings.keybindings?.left || "KeyA"] || k.ArrowLeft ? 1 : 0) -
          (k[settings.keybindings?.right || "KeyD"] || k.ArrowRight ? 1 : 0) -
          (touchIn.moveX || 0);
        const boosting = Boolean(k.ShiftLeft || k.ShiftRight);
        const topSpd = boosting ? car.boostSpeed : car.maxSpeed;
        const targetSpd = throttle > 0.05 ? topSpd * Math.min(1, throttle) : throttle < -0.05 ? -topSpd * 0.45 * Math.min(1, -throttle) : 0;
        const accelRate = Math.abs(throttle) > 0.05 ? 4.8 : 3.2;
        car.speed += (targetSpd - car.speed) * (1 - Math.exp(-accelRate * dt));
        if (Math.abs(car.speed) < 0.08 && Math.abs(throttle) < 0.05) car.speed = 0;

        if (Math.abs(car.speed) > 0.35 && Math.abs(steer) > 0.05) {
          const dirSign = car.speed >= 0 ? 1 : -1;
          const turnRate = 1.95 * Math.min(1, Math.abs(car.speed) / 4.5);
          car.rotY += steer * turnRate * dirSign * dt;
        }

        const fwdX = Math.sin(car.rotY);
        const fwdZ = Math.cos(car.rotY);
        const driven = walls.resolve(car.x + fwdX * car.speed * dt, car.z + fwdZ * car.speed * dt, 1.15);
        car.x = THREE.MathUtils.clamp(driven.x, -LIMIT, LIMIT);
        car.z = THREE.MathUtils.clamp(driven.z, -LIMIT, LIMIT);
        if (driven.hit) car.speed *= Math.exp(-5 * dt);

        const carGrp = vehicleGroupRefs.current[car.id];
        if (carGrp) {
          carGrp.position.set(car.x, car.y, car.z);
          carGrp.rotation.y = car.rotY;
        }
        rigidRef.current.setTranslation({ x: car.x, y: car.y + 0.85, z: car.z }, true);
        rigidRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
        if (playerVisualRef.current) playerVisualRef.current.visible = false;

        // Roadkill / ramming collisions against living hostiles when moving fast enough
        const absCarSpd = Math.abs(car.speed);
        if (absCarSpd > 3.2) {
          let rammedAny = false;
          for (const en of enemiesRef.current) {
            if (!en.alive) continue;
            const dx = en.x - car.x;
            const dz = en.z - car.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 2.35 && now > (en.lastRamAt || 0) + 550) {
              en.lastRamAt = now;
              rammedAny = true;
              const dmg = absCarSpd >= 6.5 ? 100 : 65;
              en.hp = Math.max(0, en.hp - dmg);
              en.hitFlashUntil = now + 260;
              // Knock enemy away from bumper
              const nx = dist > 0.01 ? dx / dist : fwdX;
              const nz = dist > 0.01 ? dz / dist : fwdZ;
              const thrown = walls.resolve(en.x + nx * 2.2, en.z + nz * 2.2, PLAYER_RADIUS);
              en.x = thrown.x;
              en.z = thrown.z;
              const eGrp = enemyGroupRefs.current[en.id];
              if (eGrp) eGrp.position.set(en.x, en.y, en.z);

              const killedByCar = en.hp <= 0;
              en.animState = killedByCar ? "defeat" : "hit";
              setImpactVfx((prev) => [
                ...prev.slice(-10),
                {
                  id: `ram-${now}-${en.id}`,
                  x: en.x,
                  y: en.y + (killedByCar ? 0.2 : 1.15),
                  z: en.z,
                  kind: killedByCar ? "kill" : "hit",
                  seed: Math.random() * 10,
                },
              ]);
              if (killedByCar) {
                en.alive = false;
                gs.kills += 1;
                gs.reserve += 12;
                if (ammoByWeaponRef.current[gs.activeWeaponId]) {
                  ammoByWeaponRef.current[gs.activeWeaponId].reserve = gs.reserve;
                }
                spawnDropForKilledEnemy(en, now);
                gs.lastLootBanner = {
                  text:
                    gs.kills === treasureKillsRequired
                      ? `ROADKILL! TREASURE UNLOCKED AT ${TREASURE_PLACE} [E]`
                      : `ROADKILL! ELIMINATED ${en.name.toUpperCase()} (+12 AMMO)`,
                  at: now,
                };
                if (gs.kills === treasureKillsRequired) setTreasureUnlockedVisual(true);
              }
              playHitmarker();
              onHitEnemy?.();
            }
          }
          if (rammedAny) {
            setEnemyRenderList([...enemiesRef.current]);
            gs.hudTimer = 0;
          }
        }

        // Smooth chase camera trailing behind the car
        const chaseDist = boosting ? 8.6 : 7.6;
        const chaseHeight = 3.55;
        _targetCamPos.set(car.x - fwdX * chaseDist, car.y + chaseHeight, car.z - fwdZ * chaseDist);
        _lookTarget.set(car.x + fwdX * 3.5, car.y + 1.15, car.z + fwdZ * 3.5);
        camera.position.lerp(_targetCamPos, 1 - Math.exp(-7 * dt));
        keepCameraOutOfWalls(car.x, car.y + 1.5, car.z);
        camera.lookAt(_lookTarget);

        const targetFov = boosting && Math.abs(car.speed) > 4 ? 72 : 62;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6 * dt));
          camera.updateProjectionMatrix();
        }
        yawRef.current = car.rotY + Math.PI;

        gs.hudTimer -= dt;
        if (gs.hudTimer <= 0) {
          gs.hudTimer = 0.12;
          onHudUpdate({
            hp: gs.hp,
            maxHp: gs.maxHp,
            shield: gs.shield,
            maxShield: gs.maxShield,
            mag: gs.mag,
            reserve: gs.reserve,
            reloading: false,
            kills: gs.kills,
            medkits: gs.medkits,
            aliveCount: enemiesRef.current.filter((e) => e.alive).length + 1,
            playerPos: { x: car.x, y: car.y, z: car.z },
            street: walls.roadAt(car.x, car.z, true)?.n || null,
            headingRad: yawRef.current,
            activeVehicle: { name: car.name, speedKmh: Math.round(Math.abs(car.speed) * 4.2) },
            nearestVehicle: null,
            seated: false,
            nearestSeat: null,
            nearestTask: null,
            nearestWeaponLoot: null,
            nearTreasure: false,
            treasure: {
              x: TREASURE.x,
              z: TREASURE.z,
              unlocked: gs.kills >= treasureKillsRequired,
              kills: gs.kills,
              requiredKills: treasureKillsRequired,
            },
            lootItems: lootRef.current
              .filter((l) => l.active)
              .map((l) => ({ id: l.id, kind: l.kind, x: l.x, z: l.z, label: l.label })),
            enemies: enemiesRef.current.map((e) => ({ id: e.id, x: e.x, z: e.z, alive: e.alive })),
            zoneRadius: Math.round(gs.zoneRadius),
            zoneShrinking: mode !== "training-ground",
            measuredFps: gs.measuredFps,
            activeWeaponId: gs.activeWeaponId,
            activeSlot: activeSlotIdx,
            weaponSlots: arsenalIds.map((id, idx) => {
              const def = weaponById(id);
              const am = ammoByWeaponRef.current[id] || { mag: def.magSize, reserve: def.reserveMax };
              return { id, slot: idx + 1, name: def.name, kind: def.kind, mag: am.mag, reserve: am.reserve };
            }),
            activeScopeId: activeScopeIdRef.current,
            scoped: false,
            sprintToggled: false,
            crouching: false,
            unlockedCount: unlockedTaskIds.length,
            totalTasks: CITY_TASKS.length,
            lootBanner: `DRIVING ${car.name.toUpperCase()} · ${Math.round(Math.abs(car.speed) * 4.2)} KM/H · [E] EXIT`,
          });
        }
        return;
      }
    }

    // Any movement, jump, crouch or shot gets the operator out of the seat
    const jumpWanted = Boolean(k[settings.keybindings?.jump || "Space"] || touchIn.jumpPressed);
    const shootWanted = Boolean(shootingRef.current || k[settings.keybindings?.shoot || "KeyF"]);
    const leavingSeat =
      Boolean(seatedRef.current) && (moveDir.lengthSq() > 0.001 || jumpWanted || shootWanted || isCrouch);
    if (leavingSeat) {
      standUp();
      touchIn.jumpPressed = false;
    }
    const seat = seatedRef.current;

    const curVel = curVelPre;
    let targetVx = 0;
    let targetVz = 0;
    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
      targetVx = moveDir.x * moveSpeed;
      targetVz = moveDir.z * moveSpeed;
      gs.stepTimer += dt;
      gs.runCamClock += dt * (isSprint ? 13.5 : isCrouch ? 6.5 : 9.8);
      if (gs.stepTimer > (isSprint ? 0.28 : 0.44)) {
        gs.stepTimer = 0;
        playFootstep(isSprint);
      }
    }
    const accelAlpha = 1 - Math.exp(-(moveDir.lengthSq() > 0.001 ? 15 : 20) * dt);
    gs.velX += (targetVx - gs.velX) * accelAlpha;
    gs.velZ += (targetVz - gs.velZ) * accelAlpha;
    let vx = Math.abs(gs.velX) < 0.04 ? 0 : gs.velX;
    let vz = Math.abs(gs.velZ) < 0.04 ? 0 : gs.velZ;
    if (now < gs.meleeUntil) {
      vx += gs.meleeLungeX * 0.55;
      vz += gs.meleeLungeZ * 0.55;
    }

    // Walls, trunks and parked cars: slide along them instead of walking through
    if (!seat) {
      const next = walls.resolve(pos.x + vx * dt, pos.z + vz * dt, PLAYER_RADIUS);
      if (next.hit) {
        const [px, pz] = [next.x - pos.x, next.z - pos.z];
        const k = Math.min(1 / dt, 11 / Math.max(Math.hypot(px, pz), 1e-6));
        vx = px * k;
        vz = pz * k;
      }
      const edge = Math.hypot(pos.x, pos.z);
      if (edge > LIMIT && pos.x * vx + pos.z * vz > 0) {
        vx = (-pos.x / edge) * 2;
        vz = (-pos.z / edge) * 2;
      }
    }

    let vy = curVel.y;
    const grounded = Math.abs(curVel.y) < 0.35;
    if ((k[settings.keybindings?.jump || "Space"] || touchIn.jumpPressed) && grounded && !isCrouch && !leavingSeat) {
      vy = 7.8;
    }
    touchIn.jumpPressed = false;
    if (!seat) rigidRef.current.setLinvel({ x: vx, y: vy, z: vz }, true);

    const shootKey = settings.keybindings?.shoot || "KeyF";
    const isFiringNow = Boolean(shootingRef.current || k[shootKey] || now < gs.muzzleFlashUntil);
    if (isFiringNow !== playerShootingVisual) {
      setPlayerShootingVisual(isFiringNow);
    }

    // Face movement direction naturally when walking/running; face crosshair aim when aiming/firing/melee
    const combatFacing = isScopedNow || isFiringNow || now < gs.meleeUntil;
    const targetBodyYaw = seat
      ? seat.faceYaw
      : !combatFacing && moveDir.lengthSq() > 0.001
        ? Math.atan2(moveDir.x, moveDir.z)
        : yawRef.current + Math.PI;
    const yawDiff = Math.atan2(Math.sin(targetBodyYaw - bodyYawRef.current), Math.cos(targetBodyYaw - bodyYawRef.current));
    bodyYawRef.current += yawDiff * (1 - Math.exp(-15 * dt));

    if (playerVisualRef.current) {
      playerVisualRef.current.position.set(pos.x, pos.y, pos.z);
      playerVisualRef.current.rotation.y = bodyYawRef.current;
    }

    // Determine exact skeletal animation state cleanly
    let nextAnim = "idle";
    if (now < gs.meleeUntil && gs.meleeType) nextAnim = gs.meleeType;
    else if (seat) nextAnim = "sit";
    else if (now < gs.reloadingUntil) nextAnim = "reload";
    else if (now < gs.interactUntil) nextAnim = "interact";
    else if (!grounded) nextAnim = "jump";
    else if (isCrouch) nextAnim = moveDir.lengthSq() > 0.01 ? "crouch_walk" : "crouch";
    else if (moveDir.lengthSq() > 0.01) nextAnim = isSprint ? "sprint" : isScopedNow ? "walk" : "run";
    else if (isFiringNow) nextAnim = "shoot";
    else if (isScopedNow) nextAnim = "aim";

    if (nextAnim !== animStateRef.current) {
      animStateRef.current = nextAnim;
      setPlayerAnim(nextAnim);
    }

    // 2. Player Shooting & Real Raycast Hit Detection (LMB or F Key)
    if (shootingRef.current || k[shootKey]) {
      fireCurrentWeapon(pos, isCrouch);
    }

    // Expire tracers cleanly (no state allocation when nothing expired)
    if (tracers.length > 0) {
      setTracers((prev) => {
        const next = prev.filter((tr) => now - tr.born < 110);
        return next.length === prev.length ? prev : next;
      });
    }

    // 3. Shrinking Containment Zone Perimeter (server-synced in multiplayer rooms)
    if (typeof serverZoneRadius === "number" && multiplayerRoom?.code) {
      gs.zoneRadius = serverZoneRadius;
    }
    if (serverPlayerVitals && multiplayerRoom?.code && !gs.ended) {
      if (now > gs.vitalsGraceUntil) {
        gs.hp = Math.min(gs.hp, serverPlayerVitals.hp);
        gs.shield = Math.min(gs.shield, serverPlayerVitals.shield);
      }
      if (serverPlayerVitals.alive === false) {
        gs.hp = 0;
        gs.ended = true;
        onMatchEnd({ won: false, reason: "Eliminated by rival operator in multiplayer room", kills: gs.kills, hp: 0 });
      }
    }
    if (mode !== "training-ground") {
      if (!(multiplayerRoom?.code && typeof serverZoneRadius === "number")) {
        gs.zoneRadius = Math.max(CITY.zone.end, gs.zoneRadius - CITY.zone.perSecond * dt);
      }
      if (zoneWallRef.current) {
        zoneWallRef.current.scale.set(gs.zoneRadius, 1, gs.zoneRadius);
      }
      const radial = Math.hypot(pos.x, pos.z);
      if (radial > gs.zoneRadius && now > gs.nextZoneTick) {
        gs.nextZoneTick = now + 1000;
        gs.hp = Math.max(0, gs.hp - 4);
        if (gs.hp <= 0 && !gs.ended) {
          gs.ended = true;
          onMatchEnd({ won: false, reason: "Eliminated outside shrinking safe zone", kills: gs.kills, hp: 0 });
        }
      }
    }

    // 3b. Auto-collect nearby Ammo Refills & Medkit Loots
    let lootMutated = false;
    for (const item of lootRef.current) {
      if (!item.active || item.kind === "weapon") continue;
      if (Math.hypot(pos.x - item.x, pos.z - item.z) < 1.9) {
        const medkitAction = item.kind === "medkit" ? resolveMedkitPickup(gs, gs.medkits) : null;
        if (medkitAction === "leave") continue;
        item.active = false;
        lootMutated = true;
        if (item.kind === "ammo") {
          applyAmmoAndMagRefill(item.ammoBonus || 60);
        } else if (medkitAction === "use") {
          healWithMedkit();
        } else if (medkitAction === "carry") {
          gs.medkits += 1;
          gs.lastLootBanner = { text: `HEALTH KIT COLLECTED (${gs.medkits}/${MEDKIT.maxCarry}) · PRESS [G] TO USE`, at: now };
          playRewardSound();
          gs.hudTimer = 0;
        }
      }
    }
    if (lootMutated) setLootRenderList([...lootRef.current]);

    // 4. Enemy AI Navigation, Detection & Combat Loop
    let enemiesChanged = false;
    const aggroRange = mode === "training-ground" ? 12 : 28;
    const fireRateScale = mode === "training-ground" ? 2.4 : 1.0;

    for (const en of enemiesRef.current) {
      if (!en.alive) continue;
      const distPlayer = Math.hypot(pos.x - en.x, pos.z - en.z);
      const prevAnim = en.animState;

      if (now > en.nextLookAt) {
        en.nextLookAt = now + 180;
        en.sees = distPlayer < aggroRange && walls.raycast(en.x, 1.5, en.z, pos.x, pos.y + 1.3, pos.z) >= 1;
        if (en.sees) en.seenUntil = now + 2600;
      }
      const [fromX, fromZ] = [en.x, en.z];

      if (distPlayer < aggroRange && now < en.seenUntil) {
        const dx = pos.x - en.x;
        const dz = pos.z - en.z;
        const targetRot = Math.atan2(dx, dz);
        const eDiff = Math.atan2(Math.sin(targetRot - en.rotY), Math.cos(targetRot - en.rotY));
        en.rotY += eDiff * (1 - Math.exp(-9 * dt));

        if (distPlayer > 8.5 || !en.sees) {
          const isChasingSprint = distPlayer > 16 && mode !== "training-ground";
          const spd = mode === "training-ground" ? 2.4 : isChasingSprint ? 4.5 : 3.5;
          en.x += (dx / distPlayer) * spd * dt;
          en.z += (dz / distPlayer) * spd * dt;
          if (now > en.hitFlashUntil) en.animState = isChasingSprint ? "sprint" : "run";
        } else if (now > en.hitFlashUntil) {
          en.animState = "shoot";
        }

        if (en.sees && distPlayer < 22) {
          en.aimingUntil = now + 450;
        }
        if (en.sees && distPlayer < 22 && now > (en.staggerUntil || 0) && state.clock.elapsedTime > en.nextFireAt) {
          en.nextFireAt = state.clock.elapsedTime + (1.5 + Math.random() * 1.1) * fireRateScale;
          en.muzzleUntil = now + 210;
          en.aimingUntil = now + 800;
          const enemyWeapon = weaponById(en.weaponId);
          playGunshot(enemyWeapon.kind === "shotgun" || enemyWeapon.damage >= 45);
          const accuracyRoll = Math.random();
          const hitThreshold = mode === "training-ground" ? 0.28 : 0.52;
          if (accuracyRoll < hitThreshold) {
            let dmg = mode === "training-ground" ? 4 : enemyWeapon.kind === "shotgun" ? 11 : 9;
            if (gs.shield > 0) {
              const abs = Math.min(gs.shield, Math.ceil(dmg * 0.65));
              gs.shield -= abs;
              dmg -= abs;
            }
            gs.hp = Math.max(0, gs.hp - dmg);
            if (gs.hp <= 0 && !gs.ended) {
              gs.ended = true;
              onMatchEnd({ won: false, reason: `Eliminated by ${en.name}`, kills: gs.kills, hp: 0 });
            }
          }
          const eStart = [en.x, en.y + 1.38, en.z];
          const eEnd = [pos.x + (Math.random() - 0.5) * 1.4, pos.y + 1.1, pos.z + (Math.random() - 0.5) * 1.4];
          setTracers((prev) => [...prev.slice(-10), { id: `e-${now}-${en.id}`, start: eStart, end: eEnd, color: "#EF4444", thick: 0.032, born: now + 50 }]);
        }
      } else {
        const target = en.goingToB ? en.patrolB : en.patrolA;
        const dx = target.x - en.x;
        const dz = target.z - en.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) {
          en.goingToB = !en.goingToB;
        } else if (en.blockedFor > 0.8) {
          // Cannot get there any more: make this the new end of the round
          Object.assign(target, { x: en.x, z: en.z });
          en.goingToB = !en.goingToB;
          en.blockedFor = 0;
        } else {
          en.x += (dx / dist) * 2.1 * dt;
          en.z += (dz / dist) * 2.1 * dt;
          const targetRot = Math.atan2(dx, dz);
          const eDiff = Math.atan2(Math.sin(targetRot - en.rotY), Math.cos(targetRot - en.rotY));
          en.rotY += eDiff * (1 - Math.exp(-7 * dt));
        }
        if (now > en.hitFlashUntil) en.animState = "walk";
      }

      const wanted = Math.hypot(en.x - fromX, en.z - fromZ);
      if (wanted > 0) {
        const free = walls.resolve(en.x, en.z, PLAYER_RADIUS);
        en.x = free.x;
        en.z = free.z;
        en.blockedFor = Math.hypot(en.x - fromX, en.z - fromZ) < wanted * 0.35 ? en.blockedFor + dt : 0;
      }

      const enemyGrp = enemyGroupRefs.current[en.id];
      if (enemyGrp) {
        enemyGrp.position.set(en.x, en.y, en.z);
        enemyGrp.rotation.y = en.rotY;
        enemyGrp.visible = distPlayer < 260;
      }

      const nextAimNow = now < (en.aimingUntil || 0) || en.animState === "shoot";
      const nextShootNow = now < (en.muzzleUntil || 0);
      if (en.isAimingNow !== nextAimNow || en.isShootingNow !== nextShootNow) {
        en.isAimingNow = nextAimNow;
        en.isShootingNow = nextShootNow;
        enemiesChanged = true;
      }
      if (en.animState !== prevAnim) enemiesChanged = true;
    }
    if (enemiesChanged) {
      setEnemyRenderList([...enemiesRef.current]);
    }

    // 5. Sync Multiplayer Position cleanly
    if (multiplayerRoom?.code && !multiplayerRoom?.isLocal && now - gs.netTimer > 100) {
      gs.netTimer = now;
      getSocket().emit("player:state", {
        code: multiplayerRoom.code,
        pos: { x: pos.x, y: pos.y, z: pos.z },
        rotY: bodyYawRef.current,
        animState: animStateRef.current,
        weaponId: gs.activeWeaponId,
        avatarTop: loadout.avatarTop || "original",
        isAiming: isScopedNow,
        isShooting: isFiringNow,
      });
    }

    // 6. Push HUD snapshot smoothly (~10 Hz)
    if (now - gs.hudTimer > 100) {
      gs.hudTimer = now;
      const nearTask = findNearestTask(pos);
      const nearWeaponLoot = findNearestWeaponLoot(pos);
      const distTreasure = Math.hypot(pos.x - TREASURE.x, pos.z - TREASURE.z);
      const nearTreasure = distTreasure <= TREASURE_CONFIG.claimRadius;
      const tUnlocked = gs.kills >= treasureKillsRequired;
      if (tUnlocked && !treasureUnlockedVisual) setTreasureUnlockedVisual(true);
      let targetRangeDist = null;
      if (isScopedNow) {
        const fwdX = -Math.sin(yawRef.current);
        const fwdZ = -Math.cos(yawRef.current);
        let bestRange = 140;
        for (const en of enemiesRef.current) {
          if (!en.alive) continue;
          const dx = en.x - pos.x;
          const dz = en.z - pos.z;
          const proj = dx * fwdX + dz * fwdZ;
          if (proj > 1 && proj < bestRange) {
            const perp = Math.abs(dx * fwdZ - dz * fwdX);
            if (perp <= 1.35) {
              bestRange = proj;
              targetRangeDist = Math.round(proj);
            }
          }
        }
      }
      onHudUpdate({
        hp: gs.hp,
        maxHp: gs.maxHp,
        shield: gs.shield,
        maxShield: gs.maxShield,
        mag: gs.mag,
        reserve: gs.reserve,
        reloading: now < gs.reloadingUntil,
        kills: gs.kills,
        medkits: gs.medkits,
        seated: Boolean(seat),
        nearestSeat: seat ? null : findNearestSeat(pos, CITY_SEATS),
        aliveCount: enemiesRef.current.filter((e) => e.alive).length + 1,
        playerPos: { x: pos.x, y: pos.y, z: pos.z },
        street: walls.roadAt(pos.x, pos.z, true)?.n || null,
        headingRad: yawRef.current,
        nearestTask: nearTask,
        nearestWeaponLoot: nearWeaponLoot,
        activeVehicle: null,
        nearestVehicle: (() => {
          const nc = vehiclesRef.current.find((v) => Math.hypot(pos.x - v.x, pos.z - v.z) < 4.5);
          return nc ? { id: nc.id, name: nc.name } : null;
        })(),
        nearTreasure,
        treasure: {
          x: TREASURE.x,
          z: TREASURE.z,
          unlocked: tUnlocked,
          kills: gs.kills,
          requiredKills: treasureKillsRequired,
        },
        lootItems: lootRef.current
          .filter((l) => l.active)
          .map((l) => ({ id: l.id, kind: l.kind, x: l.x, z: l.z, label: l.label })),
        enemies: enemiesRef.current.map((e) => ({ id: e.id, x: e.x, z: e.z, alive: e.alive })),
        zoneRadius: Math.round(gs.zoneRadius),
        zoneShrinking: mode !== "training-ground",
        measuredFps: gs.measuredFps,
        activeWeaponId: gs.activeWeaponId,
        activeSlot: activeSlotIdx,
        weaponSlots: arsenalIds.map((id, idx) => {
          const def = weaponById(id);
          const st = ammoByWeaponRef.current[id] || { mag: def.magSize, reserve: def.reserveMax };
          return { id, slot: idx + 1, name: def.name, kind: def.kind, mag: st.mag, reserve: st.reserve };
        }),
        scoped: isScopedNow,
        crouching: isCrouch,
        sprinting: Boolean(sprintToggleRef.current || shiftHeld || touchMag > 0.78),
        activeScopeId: activeScope.id,
        scopeZoomLabel: activeScope.zoomLabel,
        scopeColor: activeScope.reticleColor,
        scopedTargetDist: targetRangeDist,
        lootBanner: gs.lastLootBanner && now - gs.lastLootBanner.at < 2400 ? gs.lastLootBanner.text : null,
        meleeAction: gs.lastMeleeEvent && now - gs.lastMeleeEvent.at < 850 ? gs.lastMeleeEvent : null,
      });
    }
  });

  return (
    <>
      {(() => {
        const sky = resolveTimeOfDay(settings.timeOfDay || "day");
        return (
          <>
            <color attach="background" args={[sky.bg]} />
            <fog attach="fog" args={[sky.fogColor, sky.fogNear * 2.2, sky.fogFar * 4.2]} />
            <group ref={skyRef} scale={2}>
              <RealisticSky preset={sky.id} quality={settings.graphicsPreset} />
            </group>
          </>
        );
      })()}

      {/* Local Procedural IBL Reflections (zero remote HDRI fetches) for Water, Steel & Weapons */}
      <Environment resolution={128} frames={1} environmentIntensity={1.6}>
        <Lightformer form="rect" intensity={1.6} color="#E0F2FE" position={[0, 14, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[30, 30, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#BAE6FD" position={[16, 4, -18]} rotation={[0, -Math.PI / 4, 0]} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={0.85} color="#38BDF8" position={[-18, 3, 12]} rotation={[0, Math.PI / 3, 0]} scale={[14, 3, 1]} />
        <Lightformer form="rect" intensity={0.65} color="#EF4444" position={[18, 3, 14]} rotation={[0, -Math.PI / 3, 0]} scale={[10, 2.5, 1]} />
      </Environment>

      <ambientLight intensity={0.34} color="#DCE6F2" />
      <hemisphereLight args={["#A8D2F5", "#1C2318", 0.5]} />
      <primitive object={sunTarget} />
      <directionalLight
        ref={sunRef}
        target={sunTarget}
        position={SUN_OFFSET}
        intensity={2.4}
        castShadow={settings.graphicsPreset !== "low"}
        shadow-mapSize={settings.graphicsPreset === "ultra" ? [2048, 2048] : [1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-82}
        shadow-camera-right={82}
        shadow-camera-top={82}
        shadow-camera-bottom={-82}
        color="#FFFDF7"
      />
      <directionalLight position={[-45, 34, -50]} intensity={0.4} color="#93C5FD" />
      <group ref={airRef}>
        <WeatherParticles enabled={settings.graphicsPreset === "high" || settings.graphicsPreset === "ultra"} />
        <AtmosphericMotes count={110} spread={78} height={9.5} opacity={0.32} size={0.075} />
      </group>

      {/* Physics Player Capsule (friction=0 for zero snagging on walls/ramps) */}
      <RigidBody
        ref={rigidRef}
        position={initialSpawn}
        colliders={false}
        enabledRotations={[false, false, false]}
        mass={1}
        linearDamping={0}
      >
        <CapsuleCollider args={[0.55, 0.35]} position={[0, 0.9, 0]} friction={0} restitution={0} />
      </RigidBody>

      {/* Driveable Playground Vehicles ([E] Enter / Exit, [WASD] Drive, [Shift] Boost) */}
      {vehiclesRef.current.map((car) => (
        <group
          key={car.id}
          ref={(el) => {
            if (el) vehicleGroupRefs.current[car.id] = el;
            else delete vehicleGroupRefs.current[car.id];
          }}
          position={[car.x, car.y, car.z]}
          rotation={[0, car.rotY, 0]}
        >
          <ShooterAssetProp name={car.model} fitSize={car.fitSize} />
        </group>
      ))}

      {/* Player Real Rigged 3D Human Character */}
      <group ref={playerVisualRef} position={initialSpawn}>
        <CharacterModel
          archetype={loadout.characterArchetype}
          animState={playerAnim}
          aimPitch={pitchRef.current}
          skinTone={loadout.skinTone}
          hairStyle={loadout.hairStyle}
          trouserColor={loadout.trouserColor}
          avatarTop={loadout.avatarTop}
          outfitHex={outfit.primaryHex}
          accentHex={outfit.accentHex}
          weaponId={activeWeaponId}
          scopeId={activeScopeId}
          isAiming={Boolean(aimingRef.current || scopedToggleRef.current)}
          isShooting={playerShootingVisual}
        />
      </group>

      {/* Enemy Rigged 3D Hostile Soldiers Using Weapons */}
      {enemyRenderList.map((en) => (
        <group
          key={en.id}
          ref={(el) => {
            if (el) enemyGroupRefs.current[en.id] = el;
            else delete enemyGroupRefs.current[en.id];
          }}
          position={[en.x, en.y, en.z]}
          rotation={[0, en.rotY, 0]}
        >
          <CharacterModel
            archetype="male-operator"
            animState={en.animState}
            weaponId={en.weaponId || "weapon-mk18"}
            isAiming={Boolean(en.isAimingNow)}
            isShooting={Boolean(en.isShootingNow)}
            isHostile
          />
        </group>
      ))}

      {/* Remote Authoritative Multiplayer Operators */}
      {remotePlayers.map((rp) => {
        const isAlly = mode === "squad" && rp.squadTeam === myTeam;
        return (
          <group
            key={rp.socketId}
            position={[rp.pos?.x || 0, rp.pos?.y || 0, rp.pos?.z || 0]}
            rotation={[0, rp.rotY ?? Math.PI, 0]}
          >
            <CharacterModel
              archetype={rp.archetype || "female-sentinel"}
              animState={rp.alive === false ? "defeat" : rp.animState || "idle"}
              avatarTop={rp.avatarTop || "original"}
              weaponId={rp.weaponId || "weapon-mk18"}
              isAiming={Boolean(rp.isAiming)}
              isShooting={Boolean(rp.isShooting)}
              outfitHex={isAlly ? "#2563EB" : "#991B1B"}
            />
          </group>
        );
      })}

      {/* Ballistic Tracer Streaks, Impact Sparks, Elimination Shockwaves & Dynamic Muzzle Light */}
      {tracers.map((t) => (
        <TracerBeam key={t.id} start={t.start} end={t.end} color={t.color} thick={t.thick || 0.025} />
      ))}
      <CombatVFXLayer
        effects={impactVfx}
        shells={shellCasings}
        muzzleFlash={muzzleFlashPos}
        onComplete={(doneId) => setImpactVfx((prev) => prev.filter((fx) => fx.id !== doneId))}
        onShellComplete={(doneId) => setShellCasings((prev) => prev.filter((sh) => sh.id !== doneId))}
      />

      {/* 3D Field Loots & Opponent Drops (Real 3D Guns & Tactical Supply Crates) */}
      {lootRenderList
        .filter((l) => l.active)
        .map((item) => {
          const badgeColor =
            item.kind === "weapon" ? "#F59E0B" : item.kind === "ammo" ? "#38BDF8" : "#22C55E";
          const weaponKind = item.kind === "weapon" ? weaponById(item.weaponId)?.kind || "rifle" : null;
          return (
            <group key={item.id} position={[item.x, 0.02, item.z]}>
              {item.kind === "weapon" ? (
                <>
                  <ShooterAssetProp
                    name="k-survival-box"
                    fitSize={0.54}
                    tintHex="#475569"
                    emissiveHex={badgeColor}
                    emissiveIntensity={0.18}
                  />
                  <ShooterAssetProp
                    name={weaponGlbForKind(weaponKind)}
                    position={[0, 0.72, 0]}
                    rotation={[0.14, 0.7, 0.16]}
                    innerRotation={[0, Math.PI / 2, 0]}
                    fitSize={0.92}
                    centerAll
                    emissiveHex={badgeColor}
                    emissiveIntensity={0.22}
                  />
                </>
              ) : item.kind === "medkit" ? (
                <HealthKit3D />
              ) : (
                <ShooterAssetProp
                  name="k-survival-box"
                  fitSize={0.62}
                  tintHex={badgeColor}
                  emissiveHex={badgeColor}
                  emissiveIntensity={0.24}
                />
              )}
              <mesh position={[0, 0.95, 0]}>
                <cylinderGeometry args={[0.04, 0.04, 1.4, 8]} />
                <meshBasicMaterial color={badgeColor} transparent opacity={0.45} />
              </mesh>
            </group>
          );
        })}

      {/* Primary Match Target: Golden Treasure Chest (Unlocks After Defeating Opponents) */}
      <group position={[TREASURE.x, 0, TREASURE.z]}>
        <ModKitProp
          name="SM_Crate_Large"
          scale={1.15}
          tintHex={treasureUnlockedVisual ? "#FBBF24" : "#92400E"}
          emissiveHex={treasureUnlockedVisual ? "#D97706" : "#451A03"}
          emissiveIntensity={treasureUnlockedVisual ? 0.55 : 0.22}
        />
        {/* Beacon Pillar */}
        <mesh position={[0, 7, 0]}>
          <cylinderGeometry args={[0.22, 0.42, 14, 12, 1, true]} />
          <meshBasicMaterial
            color={treasureUnlockedVisual ? "#FACC15" : "#EF4444"}
            transparent
            opacity={treasureUnlockedVisual ? 0.35 : 0.16}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Shrinking Blue Containment Safe Zone Wall (scaled via ref without recreating GPU buffers) */}
      {mode !== "training-ground" && (
        <mesh ref={zoneWallRef} position={[0, 20, 0]} scale={[CITY.zone.start, 1, CITY.zone.start]}>
          <cylinderGeometry args={[1, 1, 42, 96, 1, true]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.2} side={THREE.DoubleSide} />
        </mesh>
      )}

      <GameMap city={city} focusRef={focusRef} unlockedTaskIds={unlockedTaskIds} graphicsPreset={settings.graphicsPreset} />
    </>
  );
}

export const ArenaWorld3D = memo(function ArenaWorld3D(props) {
  const preset = props.settings.graphicsPreset;
  const dpr = preset === "low" ? 0.85 : preset === "ultra" ? [1, 1.5] : 1;
  const shadowMode = preset === "low" ? false : preset === "ultra" ? "soft" : "percentage";

  return (
    <div className="relative h-full w-full touch-none">
      <Canvas
        shadows={shadowMode}
        dpr={dpr}
        camera={{ near: 0.12, far: 700 }}
        gl={{
          antialias: props.settings.graphicsPreset !== "low",
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.16,
        }}
      >
        <Suspense fallback={null}>
          <Physics gravity={[0, -22, 0]} paused={Boolean(props.paused)}>
            <ArenaSimulation {...props} />
          </Physics>
        </Suspense>
      </Canvas>
    </div>
  );
});
