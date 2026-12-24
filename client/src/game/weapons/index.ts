export type WeaponCategory = "assault" | "smg" | "sniper" | "shotgun" | "pistol";

export interface WeaponSpec {
  id: string;
  name: string;
  category: WeaponCategory;
  damage: number;
  fireRateRpm: number;
  magazineSize: number;
  reloadTimeSec: number;
  maxRange: number;
  recoilPitch: number;
}

export interface WeaponRuntimeState {
  weaponId: string;
  ammoInMag: number;
  reserveAmmo: number;
  isReloading: boolean;
  lastShotAtMs: number;
}

export function canFireWeapon(
  spec: WeaponSpec,
  runtime: WeaponRuntimeState,
  nowMs: number,
): boolean {
  if (runtime.isReloading || runtime.ammoInMag <= 0) return false;
  const cooldownMs = 60_000 / Math.max(1, spec.fireRateRpm);
  return nowMs - runtime.lastShotAtMs >= cooldownMs;
}

export * from "./WeaponCatalog.ts";
export * from "./RecoilController.ts";
export * from "./AimController.ts";
export * from "./WeaponInventory.ts";
export * from "./WeaponAnimation.ts";
export * from "./WeaponAudio.ts";
export * from "./WeaponEffects.ts";
export * from "./WeaponController.ts";
export * from "./WeaponModel.tsx";
