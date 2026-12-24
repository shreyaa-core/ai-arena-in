import type { Vec3 } from "../core/types.ts";

export interface FpsWeaponOffset {
  position: Vec3;
  rotation: Vec3;
}

export interface FpsCameraPose {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  weaponOffset: FpsWeaponOffset;
}

export interface FpsCameraInput {
  characterPos: Vec3;
  eyeHeight: number;
  yaw: number;
  pitch: number;
  isAiming: boolean;
  isSprinting: boolean;
  horizontalSpeed: number;
  recoilPitchOffset: number;
  swayTimeSec: number;
  lookDeltaX: number;
  lookDeltaY: number;
}

/**
 * Pure first-person eye-level camera & weapon viewmodel sway/ADS/recoil solver.
 */
export function computeFirstPersonCamera(input: FpsCameraInput): FpsCameraPose {
  const effectivePitch = Math.max(-1.28, Math.min(1.28, input.pitch + input.recoilPitchOffset));
  const cosP = Math.cos(effectivePitch);
  const sinP = Math.sin(effectivePitch);
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);

  const eyeX = input.characterPos.x;
  const eyeY = input.characterPos.y + input.eyeHeight;
  const eyeZ = input.characterPos.z;

  const lookAt: Vec3 = {
    x: eyeX - sinY * cosP * 10,
    y: eyeY + sinP * 10,
    z: eyeZ - cosY * cosP * 10,
  };

  const fov = input.isAiming
    ? 48
    : input.isSprinting && input.horizontalSpeed > 5.5
      ? 80
      : input.horizontalSpeed > 1.2
        ? 75
        : 72;

  // Procedural weapon sway (dampened while aiming down sights)
  const swayScale = input.isAiming ? 0.18 : 1.0;
  const walkBob = Math.min(1, input.horizontalSpeed / 6.2) * swayScale;
  const bobX = Math.sin(input.swayTimeSec * 9.5) * 0.014 * walkBob;
  const bobY = Math.abs(Math.cos(input.swayTimeSec * 9.5)) * 0.012 * walkBob;

  const lagX = Math.max(-0.035, Math.min(0.035, -input.lookDeltaX * 0.002));
  const lagY = Math.max(-0.025, Math.min(0.025, input.lookDeltaY * 0.002));

  const weaponOffset: FpsWeaponOffset = input.isAiming
    ? {
        position: { x: 0 + bobX + lagX * 0.2, y: -0.14 + bobY, z: -0.34 + input.recoilPitchOffset * 0.35 },
        rotation: { x: input.recoilPitchOffset * 0.9, y: 0, z: 0 },
      }
    : {
        position: { x: 0.22 + bobX + lagX, y: -0.2 + bobY + lagY, z: -0.44 + input.recoilPitchOffset * 0.45 },
        rotation: { x: input.recoilPitchOffset * 1.1, y: 0, z: -bobX * 0.6 },
      };

  return {
    position: { x: eyeX, y: eyeY, z: eyeZ },
    lookAt,
    fov,
    weaponOffset,
  };
}
