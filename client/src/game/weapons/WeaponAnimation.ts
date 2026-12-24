export interface WeaponTransformOffset {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
}

/**
 * Procedural weapon animation offsets for ADS, recoil kickback, reload dip, and sway.
 */
export function computeWeaponAnimationOffset(params: {
  adsBlend: number;
  recoilKickAlpha: number;
  isReloading: boolean;
  reloadProgress: number;
  speed: number;
  timeSec: number;
}): WeaponTransformOffset {
  const b = params.adsBlend;
  const basePosX = 0.23 * (1 - b);
  const basePosY = -0.2 + 0.055 * b;
  const basePosZ = -0.44 + 0.1 * b;

  const swayScale = 1 - b * 0.78;
  const bobAmp = Math.min(1, params.speed / 6.2) * swayScale;
  const bobX = Math.sin(params.timeSec * 9.5) * 0.012 * bobAmp;
  const bobY = Math.abs(Math.cos(params.timeSec * 9.5)) * 0.011 * bobAmp;

  const recoilZ = params.recoilKickAlpha * 0.065;
  const recoilRotX = params.recoilKickAlpha * 0.09;

  const reloadDip = params.isReloading
    ? Math.sin(Math.min(1, Math.max(0, params.reloadProgress)) * Math.PI)
    : 0;

  return {
    position: {
      x: basePosX + bobX,
      y: basePosY + bobY - reloadDip * 0.14,
      z: basePosZ + recoilZ,
    },
    rotation: {
      x: recoilRotX + reloadDip * 0.55,
      y: 0,
      z: -bobX * 0.65 - reloadDip * 0.3,
    },
  };
}
