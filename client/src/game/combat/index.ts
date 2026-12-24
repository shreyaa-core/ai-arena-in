import { GAME_CONSTANTS } from "../core/constants.ts";
import type { Vec3 } from "../core/types.ts";

/**
 * Client shot intent sent to the authoritative server (never includes damage).
 */
export interface ShotIntent {
  seq: number;
  weaponId: string;
  origin: Vec3;
  direction: Vec3;
  clientTimeMs: number;
}

export interface DamageResult {
  shieldAbsorbed: number;
  hpDamage: number;
  remainingShield: number;
  remainingHp: number;
  eliminated: boolean;
}

/**
 * Pure damage + shield absorption formula shared with server combat rules.
 */
export function applyShieldedDamage(
  currentHp: number,
  currentShield: number,
  rawDamage: number,
  absorptionRatio = GAME_CONSTANTS.SHIELD_ABSORPTION_RATIO,
): DamageResult {
  const dmg = Math.max(0, rawDamage);
  let remaining = dmg;
  let shieldAbsorbed = 0;
  let nextShield = Math.max(0, currentShield);

  if (nextShield > 0 && remaining > 0) {
    shieldAbsorbed = Math.min(nextShield, Math.ceil(remaining * absorptionRatio));
    nextShield -= shieldAbsorbed;
    remaining -= shieldAbsorbed;
  }

  const nextHp = Math.max(0, currentHp - remaining);
  return {
    shieldAbsorbed,
    hpDamage: remaining,
    remainingShield: nextShield,
    remainingHp: nextHp,
    eliminated: nextHp <= 0,
  };
}

export * from "./CombatSystem.ts";
export * from "./GunplayPipeline.ts";
