import type { Vec3 } from "../core/types.ts";
import type { ObstacleCollider } from "../movement/index.ts";
import { resolveCameraCollision } from "./CameraCollisionSystem.ts";

export interface TpsCameraInput {
  characterPos: Vec3;
  eyeHeight: number;
  yaw: number;
  pitch: number;
  /** +1 = right shoulder, -1 = left shoulder */
  shoulder: 1 | -1;
  isAiming: boolean;
  isSprinting: boolean;
  horizontalSpeed: number;
  recoilPitchOffset: number;
  obstacles?: readonly ObstacleCollider[];
  sampleGroundY?: (x: number, z: number) => number;
}

export interface TpsCameraPose {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

/**
 * Pure third-person over-the-shoulder camera solver with shoulder swap,
 * ADS zoom, and obstacle collision pullback.
 */
export function computeThirdPersonCamera(input: TpsCameraInput): TpsCameraPose {
  const effectivePitch = Math.max(-1.05, Math.min(0.85, input.pitch + input.recoilPitchOffset * 0.75));
  const cosP = Math.cos(effectivePitch);
  const sinP = Math.sin(effectivePitch);
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);

  const forwardX = -sinY;
  const forwardZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const shoulderOffset = (input.isAiming ? 0.62 : 0.76) * input.shoulder;
  const distance = input.isAiming ? 2.55 : input.isSprinting ? 5.15 : 4.55;
  const pivotHeight = input.eyeHeight + 0.12;

  const pivot: Vec3 = {
    x: input.characterPos.x + rightX * shoulderOffset,
    y: input.characterPos.y + pivotHeight,
    z: input.characterPos.z + rightZ * shoulderOffset,
  };

  const desiredPos: Vec3 = {
    x: pivot.x - forwardX * cosP * distance,
    y: pivot.y - sinP * distance + 0.2,
    z: pivot.z - forwardZ * cosP * distance,
  };

  const safePos = resolveCameraCollision(
    pivot,
    desiredPos,
    input.obstacles ?? [],
    input.sampleGroundY ?? (() => 0),
  );

  const lookAt: Vec3 = {
    x: pivot.x + forwardX * cosP * 12,
    y: pivot.y + sinP * 12,
    z: pivot.z + forwardZ * cosP * 12,
  };

  const fov = input.isAiming
    ? 50
    : input.isSprinting && input.horizontalSpeed > 5.5
      ? 80
      : input.horizontalSpeed > 1.2
        ? 75
        : 72;

  return {
    position: safePos,
    lookAt,
    fov,
  };
}
