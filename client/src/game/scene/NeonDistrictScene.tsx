import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { AnimationState, CameraMode } from "../core/types.ts";
import { CameraController } from "../camera/CameraController.ts";
import { CharacterController } from "../characters/CharacterController.ts";
import { CharacterModel } from "../characters/CharacterModel.tsx";
import {
  NEON_DISTRICT_OBSTACLES,
  NEON_DISTRICT_ZONES,
  sampleNeonDistrictGroundY,
} from "../maps/NeonDistrictMap.ts";
import { NeonDistrict3D } from "../maps/NeonDistrict3D.tsx";
import { detectRecommendedQuality } from "../performance/index.ts";
import { WeaponController } from "../weapons/WeaponController.ts";
import { WeaponModel } from "../weapons/WeaponModel.tsx";
import { type WeaponId } from "../weapons/WeaponCatalog.ts";
import { GameCanvas } from "./GameCanvas.tsx";

interface DistrictHudState {
  zoneName: string;
  cameraMode: CameraMode;
  animState: AnimationState;
  weaponId: WeaponId;
  ammo: number;
  reserve: number;
  elevation: number;
  isPointerLocked: boolean;
}

function resolveCurrentZoneName(x: number, z: number): string {
  for (const zone of NEON_DISTRICT_ZONES) {
    if (Math.hypot(x - zone.center.x, z - zone.center.z) <= zone.radius) {
      return zone.name;
    }
  }
  return "NEON DISTRICT";
}

function NeonDistrictPlayerRig({
  quality,
  onHud,
}: {
  quality: ReturnType<typeof detectRecommendedQuality>;
  onHud: (hud: DistrictHudState) => void;
}) {
  const { camera, gl } = useThree();
  const charCtrl = useMemo(() => new CharacterController({ x: 0, y: 0, z: 12 }), []);
  const camCtrl = useMemo(() => new CameraController(), []);
  const weaponCtrl = useMemo(() => new WeaponController(), []);
  const keysRef = useRef<Record<string, boolean>>({});
  const seqRef = useRef(0);
  const aimingRef = useRef(false);
  const lockedRef = useRef(false);
  const lastHudRef = useRef(0);
  const charGroupRef = useRef<THREE.Group>(null);
  const fpsWeaponRef = useRef<THREE.Group>(null);
  const [camMode, setCamMode] = useState<CameraMode>("tps");
  const [animState, setAnimState] = useState<AnimationState>("idle");
  const [weaponId, setWeaponId] = useState<WeaponId>("assault");

  useEffect(() => {
    const dom = gl.domElement;
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (e.code === "KeyV") {
        const next = camCtrl.toggleMode();
        charCtrl.setCameraMode(next);
        setCamMode(next);
      } else if (e.code === "KeyC") {
        camCtrl.toggleShoulder();
      } else if (e.code === "KeyR") {
        charCtrl.triggerReload();
        weaponCtrl.reload();
      } else if (e.code === "Digit1") {
        weaponCtrl.equip("assault");
        setWeaponId("assault");
      } else if (e.code === "Digit2") {
        weaponCtrl.equip("smg");
        setWeaponId("smg");
      } else if (e.code === "Digit3") {
        weaponCtrl.equip("sniper");
        setWeaponId("sniper");
      } else if (e.code === "Digit4") {
        weaponCtrl.equip("shotgun");
        setWeaponId("shotgun");
      } else if (e.code === "Digit5") {
        weaponCtrl.equip("pistol");
        setWeaponId("pistol");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== dom) return;
      camCtrl.addLookDelta(e.movementX, e.movementY);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        aimingRef.current = true;
        weaponCtrl.aim.setAiming(true);
      } else if (e.button === 0) {
        if (document.pointerLockElement !== dom) {
          dom.requestPointerLock?.();
          return;
        }
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const shot = weaponCtrl.fire(
          { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          { x: fwd.x, y: fwd.y, z: fwd.z },
          Date.now(),
        );
        if (shot) {
          charCtrl.triggerShoot();
          camCtrl.addRecoil(aimingRef.current ? 0.025 : 0.042);
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        aimingRef.current = false;
        weaponCtrl.aim.setAiming(false);
      }
    };
    const onCtx = (e: MouseEvent) => e.preventDefault();
    const onLock = () => {
      lockedRef.current = document.pointerLockElement === dom;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    dom.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("contextmenu", onCtx);
    document.addEventListener("pointerlockchange", onLock);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      dom.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      dom.removeEventListener("contextmenu", onCtx);
      document.removeEventListener("pointerlockchange", onLock);
    };
  }, [gl.domElement, camera, camCtrl, charCtrl, weaponCtrl]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    const keys = keysRef.current;

    seqRef.current += 1;
    const { movement, animation } = charCtrl.step(
      {
        seq: seqRef.current,
        dt,
        moveX: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0),
        moveZ: (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0),
        yaw: camCtrl.getYaw(),
        pitch: camCtrl.getPitch(),
        jump: Boolean(keys.Space),
        crouch: Boolean(keys.ControlLeft || keys.ControlRight),
        sprint: Boolean(keys.ShiftLeft || keys.ShiftRight),
        isAiming: aimingRef.current,
      },
      sampleNeonDistrictGroundY,
      NEON_DISTRICT_OBSTACLES,
    );

    const speed = Math.hypot(movement.vel.x, movement.vel.z);
    const wState = weaponCtrl.update(dt, speed);
    const camPose = camCtrl.update({
      dt,
      characterPos: movement.pos,
      eyeHeight: movement.currentEyeHeight,
      isAiming: aimingRef.current,
      isSprinting: movement.isSprinting,
      horizontalSpeed: speed,
      obstacles: NEON_DISTRICT_OBSTACLES,
      sampleGroundY: sampleNeonDistrictGroundY,
    });

    camera.position.set(camPose.position.x, camPose.position.y, camPose.position.z);
    camera.lookAt(camPose.lookAt.x, camPose.lookAt.y, camPose.lookAt.z);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - camPose.fov) > 0.08) {
      camera.fov = camPose.fov;
      camera.updateProjectionMatrix();
    }

    if (charGroupRef.current) {
      charGroupRef.current.position.set(movement.pos.x, movement.pos.y, movement.pos.z);
      charGroupRef.current.rotation.y = camCtrl.getYaw() + Math.PI;
      charGroupRef.current.visible = camPose.mode === "tps";
    }

    if (fpsWeaponRef.current) {
      fpsWeaponRef.current.visible = camPose.mode === "fps";
      if (camPose.mode === "fps") {
        fpsWeaponRef.current.position.copy(camera.position);
        fpsWeaponRef.current.quaternion.copy(camera.quaternion);
        fpsWeaponRef.current.translateX(wState.offset.position.x);
        fpsWeaponRef.current.translateY(wState.offset.position.y);
        fpsWeaponRef.current.translateZ(wState.offset.position.z);
        fpsWeaponRef.current.rotateX(wState.offset.rotation.x);
        fpsWeaponRef.current.rotateY(wState.offset.rotation.y + Math.PI);
        fpsWeaponRef.current.rotateZ(wState.offset.rotation.z);
      }
    }

    const now = performance.now();
    if (now - lastHudRef.current >= 100) {
      lastHudRef.current = now;
      setAnimState(animation.primaryState);
      if (wState.spec && wState.slot) {
        onHud({
          zoneName: resolveCurrentZoneName(movement.pos.x, movement.pos.z),
          cameraMode: camPose.mode,
          animState: animation.primaryState,
          weaponId: wState.spec.id,
          ammo: wState.slot.ammoInMag,
          reserve: wState.slot.reserveAmmo,
          elevation: Number(movement.pos.y.toFixed(1)),
          isPointerLocked: lockedRef.current,
        });
      }
    }
  });

  return (
    <>
      <NeonDistrict3D quality={quality} />
      <group ref={charGroupRef}>
        <CharacterModel
          weaponSlot={weaponId}
          cameraMode={camMode}
          stateOverride={animState}
        />
      </group>
      <group ref={fpsWeaponRef} visible={false}>
        <Suspense fallback={null}>
          <WeaponModel weaponId={weaponId} scale={0.34} />
        </Suspense>
      </group>
    </>
  );
}

/**
 * Playable Phase 06 NEON DISTRICT combat map (104m x 104m, 10-player spawns).
 */
export function NeonDistrictScene() {
  const quality = useMemo(() => detectRecommendedQuality(), []);
  const [hud, setHud] = useState<DistrictHudState>({
    zoneName: "Central Combat Plaza",
    cameraMode: "tps",
    animState: "idle",
    weaponId: "assault",
    ammo: 30,
    reserve: 120,
    elevation: 0,
    isPointerLocked: false,
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0e17] text-slate-100">
      <GameCanvas quality={quality}>
        <NeonDistrictPlayerRig quality={quality} onHud={setHud} />
      </GameCanvas>

      {/* Center crosshair */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="h-3.5 w-3.5 rounded-full border border-amber-300/80" />
      </div>

      {/* Top map & zone HUD */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120]/85 px-3 py-2 text-[11px] font-semibold backdrop-blur-md">
        <a
          href="/"
          className="rounded border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-400 hover:text-slate-950"
        >
          ← Lobby
        </a>
        <span className="text-amber-400">NEON DISTRICT</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">{hud.zoneName}</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 uppercase text-purple-300">
          {hud.cameraMode}
        </span>
        <span className="font-mono text-emerald-300">Y {hud.elevation}m</span>
      </div>

      {/* Bottom ammo & controls */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
        <div className="rounded-md border border-white/10 bg-[#0b1120]/80 px-3 py-1 text-[10px] text-slate-300 backdrop-blur-md">
          WASD Move · SHIFT Sprint · CTRL Crouch · SPACE Jump · V FPS/TPS · C Shoulder · 1–5 Weapons · RMB Aim · LMB Fire · R Reload
        </div>
        <div className="rounded-lg border border-white/10 bg-[#0b1120]/85 px-3 py-1 font-mono text-sm font-bold text-amber-300 backdrop-blur-md">
          {hud.weaponId.toUpperCase()} {hud.ammo}/{hud.reserve}
        </div>
      </div>

      {!hud.isPointerLocked && (
        <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-md border border-amber-400/40 bg-[#0b1120]/85 px-4 py-1.5 text-xs font-semibold text-amber-300">
          Click canvas to lock mouse look &amp; explore NEON DISTRICT
        </div>
      )}
    </div>
  );
}
