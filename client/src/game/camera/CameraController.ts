import type { CameraMode, Vec3 } from "../core/types.ts";
import type { ObstacleCollider } from "../movement/index.ts";
import { type FpsWeaponOffset, computeFirstPersonCamera } from "./FirstPersonCamera.ts";
import { computeThirdPersonCamera } from "./ThirdPersonCamera.ts";

export interface UnifiedCameraPose {
  mode: CameraMode;
  modeBlend: number;
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  fpsWeaponOffset: FpsWeaponOffset;
}

export interface CameraControllerUpdateInput {
  dt: number;
  characterPos: Vec3;
  eyeHeight: number;
  isAiming: boolean;
  isSprinting: boolean;
  horizontalSpeed: number;
  obstacles?: readonly ObstacleCollider[];
  sampleGroundY?: (x: number, z: number) => number;
}

/**
 * Dual FPS / TPS camera controller.
 * Switching modes (`toggleMode`) smoothly interpolates pose & FOV WITHOUT
 * resetting character position, velocity, weapon state, or health.
 */
export class CameraController {
  private mode: CameraMode = "tps";
  private shoulder: 1 | -1 = 1;
  private yaw = 0;
  private pitch = -0.1;
  private modeBlend = 0; // 0 = TPS, 1 = FPS
  private recoilPitch = 0;
  private swayTimeSec = 0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private smoothedPos: Vec3 | null = null;
  private smoothedFov = 72;

  getMode(): CameraMode {
    return this.mode;
  }

  getShoulder(): 1 | -1 {
    return this.shoulder;
  }

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  toggleMode(): CameraMode {
    this.mode = this.mode === "tps" ? "fps" : "tps";
    return this.mode;
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  toggleShoulder(): 1 | -1 {
    this.shoulder = this.shoulder === 1 ? -1 : 1;
    return this.shoulder;
  }

  addLookDelta(deltaX: number, deltaY: number, sensitivity = 0.0024): void {
    this.yaw -= deltaX * sensitivity;
    this.pitch = Math.max(-1.25, Math.min(1.15, this.pitch - deltaY * sensitivity));
    this.lookDeltaX = deltaX;
    this.lookDeltaY = deltaY;
  }

  addRecoil(amount = 0.045): void {
    this.recoilPitch = Math.min(0.24, this.recoilPitch + amount);
  }

  update(input: CameraControllerUpdateInput): UnifiedCameraPose {
    const dt = Math.min(0.05, Math.max(0.001, input.dt));
    this.swayTimeSec += dt;

    // Decay recoil & look lag smoothly
    this.recoilPitch *= Math.exp(-10 * dt);
    if (this.recoilPitch < 0.0005) this.recoilPitch = 0;
    const dampDX = this.lookDeltaX;
    const dampDY = this.lookDeltaY;
    this.lookDeltaX *= Math.exp(-14 * dt);
    this.lookDeltaY *= Math.exp(-14 * dt);

    const targetBlend = this.mode === "fps" ? 1 : 0;
    this.modeBlend += (targetBlend - this.modeBlend) * (1 - Math.exp(-12 * dt));

    const tps = computeThirdPersonCamera({
      characterPos: input.characterPos,
      eyeHeight: input.eyeHeight,
      yaw: this.yaw,
      pitch: this.pitch,
      shoulder: this.shoulder,
      isAiming: input.isAiming,
      isSprinting: input.isSprinting,
      horizontalSpeed: input.horizontalSpeed,
      recoilPitchOffset: this.recoilPitch,
      obstacles: input.obstacles,
      sampleGroundY: input.sampleGroundY,
    });

    const fps = computeFirstPersonCamera({
      characterPos: input.characterPos,
      eyeHeight: input.eyeHeight,
      yaw: this.yaw,
      pitch: this.pitch,
      isAiming: input.isAiming,
      isSprinting: input.isSprinting,
      horizontalSpeed: input.horizontalSpeed,
      recoilPitchOffset: this.recoilPitch,
      swayTimeSec: this.swayTimeSec,
      lookDeltaX: dampDX,
      lookDeltaY: dampDY,
    });

    const b = this.modeBlend;
    const targetPos: Vec3 = {
      x: tps.position.x + (fps.position.x - tps.position.x) * b,
      y: tps.position.y + (fps.position.y - tps.position.y) * b,
      z: tps.position.z + (fps.position.z - tps.position.z) * b,
    };

    const lookAt: Vec3 = {
      x: tps.lookAt.x + (fps.lookAt.x - tps.lookAt.x) * b,
      y: tps.lookAt.y + (fps.lookAt.y - tps.lookAt.y) * b,
      z: tps.lookAt.z + (fps.lookAt.z - tps.lookAt.z) * b,
    };

    const targetFov = tps.fov + (fps.fov - tps.fov) * b;

    if (!this.smoothedPos || this.mode === "fps") {
      this.smoothedPos = targetPos;
    } else {
      const followRate = 1 - Math.exp(-16 * dt);
      this.smoothedPos = {
        x: this.smoothedPos.x + (targetPos.x - this.smoothedPos.x) * followRate,
        y: this.smoothedPos.y + (targetPos.y - this.smoothedPos.y) * followRate,
        z: this.smoothedPos.z + (targetPos.z - this.smoothedPos.z) * followRate,
      };
    }

    this.smoothedFov += (targetFov - this.smoothedFov) * (1 - Math.exp(-12 * dt));

    return {
      mode: this.mode,
      modeBlend: this.modeBlend,
      position: this.smoothedPos,
      lookAt,
      fov: this.smoothedFov,
      fpsWeaponOffset: fps.weaponOffset,
    };
  }
}
