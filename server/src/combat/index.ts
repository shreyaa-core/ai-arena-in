import type { Vec3State } from "../schemas/index.ts";

/**
 * Authoritative server-side combat contract.
 * Clients submit shot intent only; server computes hits, shield absorption, and eliminations.
 */
export interface ServerShotRequest {
  shooterSessionId: string;
  seq: number;
  weaponId: string;
  origin: Vec3State;
  direction: Vec3State;
  timestampMs: number;
}

export interface ServerHitResult {
  hit: boolean;
  targetSessionId: string | null;
  damageApplied: number;
  shieldAbsorbed: number;
  remainingHp: number;
  eliminated: boolean;
}

export function computeServerDamage(
  currentHp: number,
  currentShield: number,
  authoritativeWeaponDamage: number,
  absorptionRatio = 0.6,
): Pick<ServerHitResult, "damageApplied" | "shieldAbsorbed" | "remainingHp" | "eliminated"> & {
  remainingShield: number;
} {
  let remaining = Math.max(0, authoritativeWeaponDamage);
  let shieldAbsorbed = 0;
  let remainingShield = Math.max(0, currentShield);

  if (remainingShield > 0 && remaining > 0) {
    shieldAbsorbed = Math.min(remainingShield, Math.ceil(remaining * absorptionRatio));
    remainingShield -= shieldAbsorbed;
    remaining -= shieldAbsorbed;
  }

  const remainingHp = Math.max(0, currentHp - remaining);
  return {
    damageApplied: remaining,
    shieldAbsorbed,
    remainingShield,
    remainingHp,
    eliminated: remainingHp <= 0,
  };
}

export * from "./AuthoritativeCombat.ts";
