import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CameraController } from "../camera/CameraController.ts";
import { CharacterModel } from "../characters/CharacterModel.tsx";
import {
  type ObstacleCollider,
} from "../movement/index.ts";
import {
  createTacticalMovementState,
  stepTacticalMovement,
} from "../movement/TacticalMovement.ts";
import { FrameTimeMonitor } from "../performance/FrameTimeMonitor.ts";
import { detectRecommendedQuality } from "../performance/index.ts";
import { GameCanvas } from "./GameCanvas.tsx";
import { getSharedMaterialLibrary } from "./materialLibrary.ts";

const LAB_OBSTACLES: readonly ObstacleCollider[] = [
  { id: "wall-1", minX: -6, maxX: -2, minZ: -10, maxZ: -8.6, maxY: 2.2 },
  { id: "wall-2", minX: 2, maxX: 6, minZ: -10, maxZ: -8.6, maxY: 2.2 },
];

function sampleLabGroundY(x: number, z: number): number {
  // Walkable ramp on right lane (x: 8..14, z: -8..0) rising to y=1.8
  if (x >= 8 && x <= 14 && z >= -8 && z <= 0) {
    return ((0 - z) / 8) * 1.8;
  }
  if (x >= 8 && x <= 14 && z < -8 && z >= -14) {
    return 1.8;
  }
  return 0;
}

interface MovementLabTelemetry {
  speed: number;
  sprintBlend: number;
  crouchBlend: number;
  grounded: boolean;
  footsteps: number;
  landingImpact: number;
  avgFrameMs: number;
  p95FrameMs: number;
  avgFps: number;
  inputLatencyMs: number;
  mode: string;
}

function MovementLabRig({ onTelemetry }: { onTelemetry: (t: MovementLabTelemetry) => void }) {
  const { camera, gl } = useThree();
  const moveRef = useRef(createTacticalMovementState({ x: 0, y: 0, z: 4 }));
  const camCtrl = useMemo(() => new CameraController(), []);
  const frameMonitor = useMemo(() => new FrameTimeMonitor(180), []);
  const keysRef = useRef<Record<string, boolean>>({});
  const aimingRef = useRef(false);
  const seqRef = useRef(0);
  const pendingInputTsRef = useRef<number | null>(null);
  const measuredLatencyRef = useRef(0);
  const lastHudRef = useRef(0);
  const charGroupRef = useRef<THREE.Group>(null);
  const [camMode, setCamMode] = useState<"tps" | "fps">("tps");

  useEffect(() => {
    const dom = gl.domElement;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!keysRef.current[e.code]) {
        pendingInputTsRef.current = performance.now();
      }
      keysRef.current[e.code] = true;
      if (e.code === "KeyV") setCamMode(camCtrl.toggleMode());
      if (e.code === "KeyC") camCtrl.toggleShoulder();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== dom) return;
      camCtrl.addLookDelta(e.movementX, e.movementY);
    };
    const onDown = (e: MouseEvent) => {
      if (e.button === 2) aimingRef.current = true;
      else if (e.button === 0 && document.pointerLockElement !== dom) {
        dom.requestPointerLock?.();
      }
    };
    const onUp = (e: MouseEvent) => {
      if (e.button === 2) aimingRef.current = false;
    };
    const onCtx = (e: MouseEvent) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMove);
    dom.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    dom.addEventListener("contextmenu", onCtx);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMove);
      dom.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      dom.removeEventListener("contextmenu", onCtx);
    };
  }, [gl.domElement, camCtrl]);

  useFrame((_, rawDelta) => {
    const frameMs = rawDelta * 1000;
    frameMonitor.recordFrameMs(frameMs);
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    const keys = keysRef.current;

    const prevPos = moveRef.current.pos;
    seqRef.current += 1;
    const res = stepTacticalMovement(
      moveRef.current,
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
      sampleLabGroundY,
      LAB_OBSTACLES,
    );
    moveRef.current = res.state;

    // Measure genuine input-to-visible-response latency
    if (
      pendingInputTsRef.current !== null &&
      Math.hypot(res.state.pos.x - prevPos.x, res.state.pos.y - prevPos.y, res.state.pos.z - prevPos.z) > 0.0005
    ) {
      measuredLatencyRef.current = Number((performance.now() - pendingInputTsRef.current).toFixed(1));
      pendingInputTsRef.current = null;
    }

    const speed = Math.hypot(res.state.vel.x, res.state.vel.z);
    const pose = camCtrl.update({
      dt,
      characterPos: {
        x: res.state.pos.x,
        y: res.state.pos.y + res.state.cameraSubtleDip,
        z: res.state.pos.z,
      },
      eyeHeight: res.state.currentEyeHeight,
      isAiming: aimingRef.current,
      isSprinting: res.state.sprintBlend > 0.5,
      horizontalSpeed: speed,
      obstacles: LAB_OBSTACLES,
      sampleGroundY: sampleLabGroundY,
    });

    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - pose.fov) > 0.08) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }

    if (charGroupRef.current) {
      charGroupRef.current.position.set(res.state.pos.x, res.state.pos.y, res.state.pos.z);
      charGroupRef.current.rotation.y = res.state.facingYaw + Math.PI;
      charGroupRef.current.visible = pose.mode === "tps";
    }

    const now = performance.now();
    if (now - lastHudRef.current >= 90) {
      lastHudRef.current = now;
      const stats = frameMonitor.getStats();
      onTelemetry({
        speed: Number(speed.toFixed(2)),
        sprintBlend: Number(res.state.sprintBlend.toFixed(2)),
        crouchBlend: Number(res.state.crouchBlend.toFixed(2)),
        grounded: res.state.grounded,
        footsteps: res.state.footstepCount,
        landingImpact: Number(res.state.lastImpactSpeed.toFixed(1)),
        avgFrameMs: stats.avgFrameMs,
        p95FrameMs: stats.p95FrameMs,
        avgFps: stats.avgFps,
        inputLatencyMs: measuredLatencyRef.current,
        mode: pose.mode.toUpperCase(),
      });
    }
  });

  const animState =
    !moveRef.current.grounded
      ? moveRef.current.vel.y > 0.3
        ? "jump"
        : "fall"
      : moveRef.current.crouchBlend > 0.5
        ? Math.hypot(moveRef.current.vel.x, moveRef.current.vel.z) > 0.35
          ? "crouch_walk"
          : "crouch"
        : moveRef.current.sprintBlend > 0.5
          ? "sprint"
          : Math.hypot(moveRef.current.vel.x, moveRef.current.vel.z) > 3.6
            ? "run"
            : Math.hypot(moveRef.current.vel.x, moveRef.current.vel.z) > 0.35
              ? "walk"
              : "idle";

  return (
    <group ref={charGroupRef}>
      <CharacterModel weaponSlot="assault" cameraMode={camMode} stateOverride={animState} />
    </group>
  );
}

function MovementLabFloor() {
  const materials = useMemo(() => getSharedMaterialLibrary(), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={materials.asphalt}>
        <planeGeometry args={[120, 120]} />
      </mesh>
      {/* Distance lane stripes every 5m */}
      {[-20, -15, -10, -5, 0, 5, 10].map((z) => (
        <mesh key={z} position={[0, 0.02, z]} rotation={[-Math.PI / 2, 0, 0]} material={materials.neonYellow}>
          <planeGeometry args={[6, 0.14]} />
        </mesh>
      ))}
      {/* Walkable ramp */}
      <mesh
        position={[11, 0.9, -4]}
        rotation={[Math.atan2(1.8, 8), 0, 0]}
        castShadow
        receiveShadow
        material={materials.concrete}
      >
        <boxGeometry args={[6, 0.25, Math.hypot(8, 1.8)]} />
      </mesh>
      <mesh position={[11, 0.9, -11]} castShadow receiveShadow material={materials.gunmetal}>
        <boxGeometry args={[6, 1.8, 6]} />
      </mesh>
      {/* Collision walls */}
      {LAB_OBSTACLES.map((b) => (
        <mesh
          key={b.id}
          position={[(b.minX + b.maxX) / 2, b.maxY / 2, (b.minZ + b.maxZ) / 2]}
          castShadow
          receiveShadow
          material={materials.armorTrim}
        >
          <boxGeometry args={[b.maxX - b.minX, b.maxY, b.maxZ - b.minZ]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Dedicated Movement Quality Test Lab (/movement-lab).
 * Measures real frame-time stability (avg/p95/FPS) and input-to-response latency.
 */
export function MovementTestScene() {
  const quality = useMemo(() => detectRecommendedQuality(), []);
  const [t, setT] = useState<MovementLabTelemetry>({
    speed: 0,
    sprintBlend: 0,
    crouchBlend: 0,
    grounded: true,
    footsteps: 0,
    landingImpact: 0,
    avgFrameMs: 0,
    p95FrameMs: 0,
    avgFps: 0,
    inputLatencyMs: 0,
    mode: "TPS",
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0e17] text-slate-100">
      <GameCanvas quality={quality}>
        <MovementLabFloor />
        <MovementLabRig onTelemetry={setT} />
      </GameCanvas>

      <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120]/85 px-3 py-2 font-mono text-[11px] backdrop-blur-md">
        <a
          href="/"
          className="rounded border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-400 hover:text-slate-950"
        >
          ← Lobby
        </a>
        <span className="font-bold text-amber-400">MOVEMENT LAB</span>
        <span className="text-sky-300">{t.mode}</span>
        <span className="text-emerald-300">{t.speed} m/s</span>
        <span className="text-purple-300">SPRINT {t.sprintBlend}</span>
        <span className="text-purple-300">CROUCH {t.crouchBlend}</span>
        <span className="text-amber-200">STEPS {t.footsteps}</span>
        <span className="text-slate-300">FRAME {t.avgFrameMs}ms (p95 {t.p95FrameMs}ms)</span>
        <span className="text-emerald-400">{t.avgFps} FPS</span>
        <span className="text-rose-300">LAT {t.inputLatencyMs}ms</span>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#0b1120]/80 px-3 py-1 text-[10px] text-slate-300 backdrop-blur-md">
        Click canvas to lock mouse · WASD Move · SHIFT Sprint · CTRL Crouch · SPACE Jump · V FPS/TPS · C Shoulder
      </div>
    </div>
  );
}
