import {
  type WeaponDefinition,
  type WeaponId,
  INITIAL_WEAPON_IDS,
  WEAPON_CATALOG,
} from "./WeaponCatalog.ts";

export interface WeaponSlotState {
  weaponId: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadRemainingSec: number;
  lastShotAtMs: number;
}

/**
 * Manages equipped weapon, switching, magazine counts, reserve ammo, and reload timing.
 */
export class WeaponInventory {
  private readonly slots = new Map<WeaponId, WeaponSlotState>();
  private equippedId: WeaponId | null = "assault";

  constructor(initialWeapons: readonly WeaponId[] = INITIAL_WEAPON_IDS) {
    for (const id of initialWeapons) {
      const def = WEAPON_CATALOG[id];
      this.slots.set(id, {
        weaponId: id,
        ammoInMag: def.magazineSize,
        reserveAmmo: def.initialReserve,
        isReloading: false,
        reloadRemainingSec: 0,
        lastShotAtMs: -99999,
      });
    }
    this.equippedId = initialWeapons[0] ?? null;
  }

  getEquippedId(): WeaponId | null {
    return this.equippedId;
  }

  getEquippedSpec(): WeaponDefinition | null {
    return this.equippedId ? WEAPON_CATALOG[this.equippedId] : null;
  }

  getSlot(id: WeaponId): WeaponSlotState | null {
    return this.slots.get(id) ?? null;
  }

  getActiveSlot(): WeaponSlotState | null {
    return this.equippedId ? this.slots.get(this.equippedId) ?? null : null;
  }

  equip(id: WeaponId): boolean {
    if (!this.slots.has(id)) return false;
    const prev = this.getActiveSlot();
    if (prev && prev.isReloading) {
      prev.isReloading = false;
      prev.reloadRemainingSec = 0;
    }
    this.equippedId = id;
    return true;
  }

  unequip(): void {
    const prev = this.getActiveSlot();
    if (prev && prev.isReloading) {
      prev.isReloading = false;
      prev.reloadRemainingSec = 0;
    }
    this.equippedId = null;
  }

  canFire(nowMs: number): boolean {
    const spec = this.getEquippedSpec();
    const slot = this.getActiveSlot();
    if (!spec || !slot || slot.isReloading || slot.ammoInMag <= 0) return false;
    const cooldownMs = 60_000 / Math.max(1, spec.fireRateRpm);
    return nowMs - slot.lastShotAtMs >= cooldownMs;
  }

  consumeShot(nowMs: number): boolean {
    if (!this.canFire(nowMs)) return false;
    const slot = this.getActiveSlot()!;
    slot.ammoInMag -= 1;
    slot.lastShotAtMs = nowMs;
    return true;
  }

  startReload(): boolean {
    const spec = this.getEquippedSpec();
    const slot = this.getActiveSlot();
    if (!spec || !slot || slot.isReloading) return false;
    if (slot.ammoInMag >= spec.magazineSize || slot.reserveAmmo <= 0) return false;
    slot.isReloading = true;
    slot.reloadRemainingSec = spec.reloadTimeSec;
    return true;
  }

  update(dtSec: number): boolean {
    const slot = this.getActiveSlot();
    const spec = this.getEquippedSpec();
    if (!slot || !spec || !slot.isReloading) return false;

    slot.reloadRemainingSec -= Math.min(0.05, Math.max(0.001, dtSec));
    if (slot.reloadRemainingSec <= 0) {
      const needed = spec.magazineSize - slot.ammoInMag;
      const loaded = Math.min(needed, slot.reserveAmmo);
      slot.ammoInMag += loaded;
      slot.reserveAmmo -= loaded;
      slot.isReloading = false;
      slot.reloadRemainingSec = 0;
      return true; // reload completed
    }
    return false;
  }

  refillAll(): void {
    for (const [id, slot] of this.slots.entries()) {
      const def = WEAPON_CATALOG[id];
      slot.ammoInMag = def.magazineSize;
      slot.reserveAmmo = def.initialReserve;
      slot.isReloading = false;
      slot.reloadRemainingSec = 0;
    }
  }
}
