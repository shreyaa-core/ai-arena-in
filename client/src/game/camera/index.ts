import type { CameraMode, Vec3 } from "../core/types.ts";

export interface CameraState {
  mode: CameraMode;
  yaw: number;
  pitch: number;
  fov: number;
  isAiming: boolean;
  scopeFov: number | null;
  recoilPitchOffset: number;
}

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

export interface CameraConfig {
  baseFov: number;
  runFov: number;
  sprintFov: number;
  tpsDistance: number;
  tpsShoulderOffset: number;
  tpsHeight: number;
  fpsEyeHeight: number;
  fpsCrouchEyeHeight: number;
}

export const DEFAULT_CAMERA_CONFIG: CameraConfig = {
  baseFov: 72,
  runFov: 75,
  sprintFov: 80,
  tpsDistance: 4.8,
  tpsShoulderOffset: 0.75,
  tpsHeight: 2.05,
  fpsEyeHeight: 1.62,
  fpsCrouchEyeHeight: 1.12,
};

export function toggleCameraMode(mode: CameraMode): CameraMode {
  return mode === "tps" ? "fps" : "tps";
}

export function computeTargetFov(
  state: Pick<CameraState, "isAiming" | "scopeFov">,
  speed: number,
  isSprinting: boolean,
  config: CameraConfig = DEFAULT_CAMERA_CONFIG,
): number {
  if (state.isAiming && state.scopeFov) return state.scopeFov;
  if (isSprinting && speed > 1.2) return config.sprintFov;
  if (speed > 1.2) return config.runFov;
  return config.baseFov;
}

export * from "./CameraCollisionSystem.ts";
export * from "./FirstPersonCamera.ts";
export * from "./ThirdPersonCamera.ts";
export * from "./CameraController.ts";
