import type { WeaponDefinition } from "./WeaponCatalog.ts";

/**
 * Manages ADS blend factor, target FOV, and dynamic bullet spread (hip vs ADS).
 */
export class AimController {
  private adsBlend = 0;
  private isAiming = false;

  setAiming(aiming: boolean): void {
    this.isAiming = aiming;
  }

  getIsAiming(): boolean {
    return this.isAiming;
  }

  getAdsBlend(): number {
    return this.adsBlend;
  }

  update(dtSec: number): number {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const target = this.isAiming ? 1 : 0;
    this.adsBlend += (target - this.adsBlend) * (1 - Math.exp(-14 * dt));
    return this.adsBlend;
  }

  computeSpreadDeg(
    weapon: WeaponDefinition,
    movementSpeed: number,
    isCrouched: boolean,
    grounded: boolean,
  ): number {
    const base =
      weapon.hipSpreadDeg + (weapon.adsSpreadDeg - weapon.hipSpreadDeg) * this.adsBlend;
    const moveFactor = Math.min(1.8, 1 + movementSpeed * 0.06);
    const crouchFactor = isCrouched ? 0.78 : 1.0;
    const airFactor = grounded ? 1.0 : 1.75;
    return base * moveFactor * crouchFactor * airFactor;
  }

  computeTargetFov(weapon: WeaponDefinition, baseFov = 72): number {
    return baseFov + (weapon.adsFov - baseFov) * this.adsBlend;
  }
}
