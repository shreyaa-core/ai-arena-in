import type { WeaponDefinition } from "./WeaponCatalog.ts";

/**
 * Tracks accumulated pitch/yaw recoil kick with smooth exponential recovery.
 */
export class RecoilController {
  private pitch = 0;
  private yaw = 0;
  private kickAlpha = 0;

  addShot(weapon: WeaponDefinition, isAiming: boolean, seed = Math.random()): { pitch: number; yaw: number } {
    const scale = isAiming ? 0.62 : 1.0;
    const dPitch = weapon.recoilPitch * scale;
    const dYaw = (seed - 0.5) * 2 * weapon.recoilYaw * scale;
    this.pitch = Math.min(0.28, this.pitch + dPitch);
    this.yaw = Math.max(-0.14, Math.min(0.14, this.yaw + dYaw));
    this.kickAlpha = Math.min(1, this.kickAlpha + 0.85);
    return { pitch: dPitch, yaw: dYaw };
  }

  update(dtSec: number): { pitch: number; yaw: number; kickAlpha: number } {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const decay = Math.exp(-9.5 * dt);
    this.pitch *= decay;
    this.yaw *= decay;
    this.kickAlpha *= Math.exp(-14 * dt);
    if (this.pitch < 0.0004) this.pitch = 0;
    if (Math.abs(this.yaw) < 0.0004) this.yaw = 0;
    if (this.kickAlpha < 0.001) this.kickAlpha = 0;
    return { pitch: this.pitch, yaw: this.yaw, kickAlpha: this.kickAlpha };
  }

  reset(): void {
    this.pitch = 0;
    this.yaw = 0;
    this.kickAlpha = 0;
  }
}
