import type { Vec3 } from "../core/types.ts";
import type { ShotIntent } from "../combat/index.ts";
import { AimController } from "./AimController.ts";
import { RecoilController } from "./RecoilController.ts";
import { computeWeaponAnimationOffset } from "./WeaponAnimation.ts";
import { WeaponAudio } from "./WeaponAudio.ts";
import type { WeaponId } from "./WeaponCatalog.ts";
import { WeaponEffects } from "./WeaponEffects.ts";
import { WeaponInventory } from "./WeaponInventory.ts";

/**
 * Unified client weapon controller coordinating inventory, aiming, recoil,
 * animation offsets, audio, and local VFX. Never decides authoritative damage.
 */
export class WeaponController {
  readonly inventory = new WeaponInventory();
  readonly aim = new AimController();
  readonly recoil = new RecoilController();
  readonly audio = new WeaponAudio();
  readonly effects = new WeaponEffects();

  private shotSeq = 0;
  private timeSec = 0;

  equip(id: WeaponId): boolean {
    const ok = this.inventory.equip(id);
    if (ok) this.recoil.reset();
    return ok;
  }

  unequip(): void {
    this.inventory.unequip();
    this.recoil.reset();
  }

  reload(): boolean {
    const started = this.inventory.startReload();
    if (started) this.audio.playReload();
    return started;
  }

  /**
   * Attempts to fire the equipped weapon and returns a ShotIntent for the server.
   */
  fire(
    origin: Vec3,
    direction: Vec3,
    nowMs = Date.now(),
  ): { intent: ShotIntent; spreadDeg: number; pellets: number } | null {
    const spec = this.inventory.getEquippedSpec();
    if (!spec || !this.inventory.consumeShot(nowMs)) return null;

    this.recoil.addShot(spec, this.aim.getIsAiming());
    this.audio.playShot(spec.id);
    this.shotSeq += 1;

    const spreadDeg = this.aim.computeSpreadDeg(spec, 0, false, true);
    return {
      intent: {
        seq: this.shotSeq,
        weaponId: spec.id,
        origin: { ...origin },
        direction: { ...direction },
        clientTimeMs: nowMs,
      },
      spreadDeg,
      pellets: spec.pellets,
    };
  }

  update(dtSec: number, speed = 0) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.timeSec += dt;
    this.inventory.update(dt);
    const adsBlend = this.aim.update(dt);
    const recoilState = this.recoil.update(dt);
    this.effects.update(dt);

    const spec = this.inventory.getEquippedSpec();
    const slot = this.inventory.getActiveSlot();
    const reloadProgress =
      spec && slot && slot.isReloading
        ? 1 - slot.reloadRemainingSec / Math.max(0.1, spec.reloadTimeSec)
        : 0;

    return {
      spec,
      slot,
      adsBlend,
      recoil: recoilState,
      offset: computeWeaponAnimationOffset({
        adsBlend,
        recoilKickAlpha: recoilState.kickAlpha,
        isReloading: Boolean(slot?.isReloading),
        reloadProgress,
        speed,
        timeSec: this.timeSec,
      }),
    };
  }
}
