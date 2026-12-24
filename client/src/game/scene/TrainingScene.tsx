import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { AnimationState, CameraMode } from "../core/types.ts";
import { type ObstacleCollider } from "../movement/index.ts";
import { CameraController } from "../camera/CameraController.ts";
import { CharacterController } from "../characters/CharacterController.ts";
import { CharacterModel } from "../characters/CharacterModel.tsx";
import { WEAPON_MOUNT_CONFIGS } from "../characters/CharacterEquipment.ts";
import {
  type GraphicsQuality,
  detectRecommendedQuality,
} from "../performance/index.ts";
import { GameCanvas } from "./GameCanvas.tsx";
import { getSharedMaterialLibrary } from "./materialLibrary.ts";

const TRAINING_OBSTACLES: readonly ObstacleCollider[] = [
  { id: "cover-left", minX: -6.5, maxX: -3.5, minZ: -6.8, maxZ: -5.2, maxY: 1.4 },
  { id: "cover-right", minX: 3.5, maxX: 6.5, minZ: -6.8, maxZ: -5.2, maxY: 1.4 },
  { id: "wall-north", minX: -12, maxX: 12, minZ: -18.5, maxZ: -16.5, maxY: 5.5 },
  { id: "pillar-west", minX: -11.5, maxX: -9.5, minZ: -3.5, maxZ: -1.5, maxY: 4.5 },
  { id: "pillar-east", minX: 9.5, maxX: 11.5, minZ: -3.5, maxZ: -1.5, maxY: 4.5 },
];

/** Walkable training ramp along x ∈ [-4, 4], z ∈ [4, 12] rising from y=0 to y=2.2. */
function sampleTrainingGroundY(x: number, z: number): number {
  if (x >= -4 && x <= 4 && z >= 4 && z <= 12) {
    return ((z - 4) / 8) * 2.2;
  }
  if (x >= -4 && x <= 4 && z > 12 && z <= 18) {
    return 2.2;
  }
  return 0;
}

interface TrainingHudTelemetry {
  cameraMode: CameraMode;
  shoulder: "RIGHT" | "LEFT";
  animState: AnimationState;
  ammo: number;
  maxAmmo: number;
  hp: number;
  speed: number;
  isAiming: boolean;
  isPointerLocked: boolean;
}

function FpsWeaponViewmodel({
  visible,
  offsetRef,
}: {
  visible: boolean;
  offsetRef: React.MutableRefObject<{
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number };
  }>;
}) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const gun = useGLTF(WEAPON_MOUNT_CONFIGS.assault.glbUrl);
  const cloned = useMemo(() => gun.scene.clone(true), [gun.scene]);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    g.visible = visible;
    if (!visible) return;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const o = offsetRef.current;
    g.translateX(o.position.x);
    g.translateY(o.position.y);
    g.translateZ(o.position.z);
    g.rotateX(o.rotation.x);
    g.rotateY(o.rotation.y + Math.PI);
    g.rotateZ(o.rotation.z);
  });

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={cloned} scale={0.34} />
    </group>
  );
}

function TrainingRig({
  onTelemetry,
}: {
  onTelemetry: (t: TrainingHudTelemetry) => void;
}) {
  const { camera, gl } = useThree();
  const charCtrl = useMemo(() => new CharacterController({ x: 0, y: 0, z: 2 }), []);
  const camCtrl = useMemo(() => new CameraController(), []);
  const keysRef = useRef<Record<string, boolean>>({});
  const seqRef = useRef(0);
  const ammoRef = useRef(30);
  const maxAmmo = 30;
  const hpRef = useRef(100);
  const isAimingRef = useRef(false);
  const isLockedRef = useRef(false);
  const lastHudPushRef = useRef(0);
  const lastShotMsRef = useRef(0);
  const charGroupRef = useRef<THREE.Group>(null);
  const [renderMode, setRenderMode] = useState<CameraMode>("tps");
  const [renderAnimState, setRenderAnimState] = useState<AnimationState>("idle");
  const fpsOffsetRef = useRef({
    position: { x: 0.22, y: -0.2, z: -0.44 },
    rotation: { x: 0, y: 0, z: 0 },
  });

  useEffect(() => {
    const dom = gl.domElement;

    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (e.code === "KeyV") {
        const nextMode = camCtrl.toggleMode();
        charCtrl.setCameraMode(nextMode);
        setRenderMode(nextMode);
      } else if (e.code === "KeyC") {
        camCtrl.toggleShoulder();
      } else if (e.code === "KeyR") {
        charCtrl.triggerReload();
        ammoRef.current = maxAmmo;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== dom) return;
      camCtrl.addLookDelta(e.movementX, e.movementY);
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        isAimingRef.current = true;
      } else if (e.button === 0) {
        if (document.pointerLockElement !== dom) {
          dom.requestPointerLock?.();
          return;
        }
        const now = performance.now();
        if (ammoRef.current > 0 && now - lastShotMsRef.current >= 110) {
          lastShotMsRef.current = now;
          ammoRef.current -= 1;
          charCtrl.triggerShoot();
          camCtrl.addRecoil(isAimingRef.current ? 0.028 : 0.048);
        }
      }
    };
    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 2) isAimingRef.current = false;
    };
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handlePointerLock = () => {
      isLockedRef.current = document.pointerLockElement === dom;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("mousemove", handleMouseMove);
    dom.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    dom.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("pointerlockchange", handlePointerLock);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("mousemove", handleMouseMove);
      dom.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      dom.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("pointerlockchange", handlePointerLock);
    };
  }, [gl.domElement, camCtrl, charCtrl]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    const keys = keysRef.current;

    const moveZ = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const moveX = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const sprint = Boolean(keys.ShiftLeft || keys.ShiftRight);
    const crouch = Boolean(keys.ControlLeft || keys.ControlRight);
    const jump = Boolean(keys.Space);

    seqRef.current += 1;
    const { movement, animation } = charCtrl.step(
      {
        seq: seqRef.current,
        dt,
        moveX,
        moveZ,
        yaw: camCtrl.getYaw(),
        pitch: camCtrl.getPitch(),
        jump,
        crouch,
        sprint,
        isAiming: isAimingRef.current,
      },
      sampleTrainingGroundY,
      TRAINING_OBSTACLES,
    );

    const speed = Math.hypot(movement.vel.x, movement.vel.z);
    const camPose = camCtrl.update({
      dt,
      characterPos: movement.pos,
      eyeHeight: movement.currentEyeHeight,
      isAiming: isAimingRef.current,
      isSprinting: movement.isSprinting,
      horizontalSpeed: speed,
      obstacles: TRAINING_OBSTACLES,
      sampleGroundY: sampleTrainingGroundY,
    });

    camera.position.set(camPose.position.x, camPose.position.y, camPose.position.z);
    camera.lookAt(camPose.lookAt.x, camPose.lookAt.y, camPose.lookAt.z);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - camPose.fov) > 0.08) {
      camera.fov = camPose.fov;
      camera.updateProjectionMatrix();
    }

    fpsOffsetRef.current = camPose.fpsWeaponOffset;

    if (charGroupRef.current) {
      charGroupRef.current.position.set(movement.pos.x, movement.pos.y, movement.pos.z);
      charGroupRef.current.rotation.y = camCtrl.getYaw() + Math.PI;
      charGroupRef.current.visible = camPose.mode === "tps";
    }

    const now = performance.now();
    if (now - lastHudPushRef.current >= 90) {
      lastHudPushRef.current = now;
      setRenderAnimState(animation.primaryState);
      onTelemetry({
        cameraMode: camPose.mode,
        shoulder: camCtrl.getShoulder() === 1 ? "RIGHT" : "LEFT",
        animState: animation.primaryState,
        ammo: ammoRef.current,
        maxAmmo,
        hp: hpRef.current,
        speed: Number(speed.toFixed(1)),
        isAiming: isAimingRef.current,
        isPointerLocked: isLockedRef.current,
      });
    }
  });

  return (
    <>
      <group ref={charGroupRef}>
        <CharacterModel
          weaponSlot="assault"
          cameraMode={renderMode}
          stateOverride={renderAnimState}
        />
      </group>
      <Suspense fallback={null}>
        <FpsWeaponViewmodel visible={renderMode === "fps"} offsetRef={fpsOffsetRef} />
      </Suspense>
    </>
  );
}

function TrainingArenaGeometry() {
  const materials = useMemo(() => getSharedMaterialLibrary(), []);
  return (
    <group>
      {/* Main floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={materials.asphalt}>
        <planeGeometry args={[120, 120]} />
      </mesh>

      {/* Walkable ramp rising from z=4 (y=0) to z=12 (y=2.2) */}
      <mesh
        position={[0, 1.1, 8]}
        rotation={[Math.atan2(2.2, 8), 0, 0]}
        receiveShadow
        castShadow
        material={materials.concrete}
      >
        <boxGeometry args={[8, 0.25, Math.hypot(8, 2.2)]} />
      </mesh>
      <mesh position={[0, 1.1, 15]} receiveShadow castShadow material={materials.gunmetal}>
        <boxGeometry args={[8, 2.2, 6]} />
      </mesh>

      {/* Solid obstacle cover matching TRAINING_OBSTACLES */}
      {TRAINING_OBSTACLES.map((o) => {
        const w = o.maxX - o.minX;
        const d = o.maxZ - o.minZ;
        const cx = (o.minX + o.maxX) / 2;
        const cz = (o.minZ + o.maxZ) / 2;
        return (
          <mesh
            key={o.id}
            position={[cx, o.maxY / 2, cz]}
            castShadow
            receiveShadow
            material={o.maxY > 2 ? materials.armorTrim : materials.concrete}
          >
            <boxGeometry args={[w, o.maxY, d]} />
          </mesh>
        );
      })}

      {/* Neon alignment markers */}
      <mesh position={[0, 2.7, -16.45]} material={materials.neonYellow}>
        <boxGeometry args={[10, 0.16, 0.1]} />
      </mesh>
      <mesh position={[-5, 1.42, -5.2]} material={materials.neonPurple}>
        <boxGeometry args={[2.8, 0.08, 0.08]} />
      </mesh>
      <mesh position={[5, 1.42, -5.2]} material={materials.neonBlue}>
        <boxGeometry args={[2.8, 0.08, 0.08]} />
      </mesh>
    </group>
  );
}

/**
 * Playable Phase 04 Training Ground verifying WASD, Sprint, Crouch, Jump,
 * Mouse Pointer Lock, ADS Aim, Shoot/Reload, Shoulder Swap [C], and FPS/TPS [V].
 */
export function TrainingScene() {
  const quality: GraphicsQuality = useMemo(() => detectRecommendedQuality(), []);
  const [telemetry, setTelemetry] = useState<TrainingHudTelemetry>({
    cameraMode: "tps",
    shoulder: "RIGHT",
    animState: "idle",
    ammo: 30,
    maxAmmo: 30,
    hp: 100,
    speed: 0,
    isAiming: false,
    isPointerLocked: false,
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0e17] text-slate-100">
      <GameCanvas quality={quality}>
        <TrainingArenaGeometry />
        <TrainingRig onTelemetry={setTelemetry} />
      </GameCanvas>

      {/* Center crosshair */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div
          className={`rounded-full border ${
            telemetry.isAiming ? "h-2 w-2 border-amber-400" : "h-3.5 w-3.5 border-white/75"
          }`}
        />
      </div>

      {/* Compact telemetry */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120]/80 px-3 py-2 text-[11px] font-semibold backdrop-blur-md">
        <span className="text-amber-400">TRAINING GROUND</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">
          {telemetry.cameraMode.toUpperCase()}
        </span>
        {telemetry.cameraMode === "tps" && (
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-purple-300">
            {telemetry.shoulder}
          </span>
        )}
        <span className="rounded bg-white/10 px-1.5 py-0.5 uppercase text-slate-200">
          {telemetry.animState.replace("_", " ")}
        </span>
        <span className="font-mono text-emerald-300">{telemetry.speed} m/s</span>
        <span className="font-mono text-amber-300">
          {telemetry.ammo}/{telemetry.maxAmmo}
        </span>
        <span className="font-mono text-rose-300">HP {telemetry.hp}</span>
      </div>

      {/* Pointer-lock hint */}
      {!telemetry.isPointerLocked && (
        <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 rounded-md border border-amber-400/40 bg-[#0b1120]/85 px-4 py-1.5 text-xs font-semibold text-amber-300">
          Click canvas to lock mouse look
        </div>
      )}

      {/* Keybind bar */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#0b1120]/80 px-3 py-1 text-[10px] tracking-wide text-slate-300 backdrop-blur-md">
        WASD Move · SHIFT Sprint · CTRL Crouch · SPACE Jump · V FPS/TPS · C Shoulder · RMB Aim · LMB Shoot · R Reload
      </div>
    </div>
  );
}
