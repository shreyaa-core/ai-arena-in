import type { Vec3State } from "../schemas/index.ts";
import { computeServerDamage } from "./index.ts";

export interface AuthoritativeWeaponSpec {
  id: string;
  damage: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  maxRange: number;
}

export const SERVER_WEAPON_SPECS: Record<string, AuthoritativeWeaponSpec> = {
  assault: { id: "assault", damage: 24, headshotMultiplier: 1.9, fireRateRpm: 600, maxRange: 140 },
  smg: { id: "smg", damage: 16, headshotMultiplier: 1.75, fireRateRpm: 880, maxRange: 75 },
  sniper: { id: "sniper", damage: 78, headshotMultiplier: 2.5, fireRateRpm: 50, maxRange: 240 },
  shotgun: { id: "shotgun", damage: 13, headshotMultiplier: 1.6, fireRateRpm: 85, maxRange: 32 },
  pistol: { id: "pistol", damage: 19, headshotMultiplier: 1.85, fireRateRpm: 360, maxRange: 65 },
};

export interface ServerShooterState {
  sessionId: string;
  alive: boolean;
  ownedWeapons: Set<string>;
  equippedWeaponId: string;
  ammoInMag: number;
  isReloading: boolean;
  lastShotAtMs: number;
}

export interface ServerTargetState {
  sessionId: string;
  alive: boolean;
  position: Vec3State;
  hp: number;
  shield: number;
  bodyRadius?: number;
  bodyHeight?: number;
  headRadius?: number;
  headOffsetY?: number;
}

export type ShotRejectionReason =
  | "shooter_dead"
  | "weapon_not_owned"
  | "weapon_not_equipped"
  | "reloading"
  | "empty_mag"
  | "fire_rate_exceeded"
  | "invalid_direction";

export interface AuthoritativeShotOutcome {
  accepted: boolean;
  reason?: ShotRejectionReason;
  hit: boolean;
  targetSessionId: string | null;
  hitZone: "head" | "body" | "none";
  rawDamage: number;
  hpDamage: number;
  shieldAbsorbed: number;
  remainingHp: number;
  remainingShield: number;
  eliminated: boolean;
}

/**
 * Fully authoritative server-side shot validator.
 * Rejects unauthorized weapons, reloading, empty mag, fire-rate spam, and invalid directions.
 * Never trusts client-supplied damage.
 */
export function validateAndResolveServerShot(
  shooter: ServerShooterState,
  weaponId: string,
  origin: Vec3State,
  direction: Vec3State,
  targets: readonly ServerTargetState[],
  nowMs: number,
): AuthoritativeShotOutcome {
  const reject = (reason: ShotRejectionReason): AuthoritativeShotOutcome => ({
    accepted: false,
    reason,
    hit: false,
    targetSessionId: null,
    hitZone: "none",
    rawDamage: 0,
    hpDamage: 0,
    shieldAbsorbed: 0,
    remainingHp: 0,
    remainingShield: 0,
    eliminated: false,
  });

  if (!shooter.alive) return reject("shooter_dead");
  const spec = SERVER_WEAPON_SPECS[weaponId];
  if (!spec || !shooter.ownedWeapons.has(weaponId)) return reject("weapon_not_owned");
  if (shooter.equippedWeaponId !== weaponId) return reject("weapon_not_equipped");
  if (shooter.isReloading) return reject("reloading");
  if (shooter.ammoInMag <= 0) return reject("empty_mag");

  const minCooldownMs = (60_000 / spec.fireRateRpm) * 0.9; // 10% jitter margin
  if (nowMs - shooter.lastShotAtMs < minCooldownMs) return reject("fire_rate_exceeded");

  const len = Math.hypot(direction.x, direction.y, direction.z);
  if (!Number.isFinite(len) || len < 0.0001) return reject("invalid_direction");
  const dir = { x: direction.x / len, y: direction.y / len, z: direction.z / len };

  // Consume ammo & stamp shot time server-side
  shooter.ammoInMag -= 1;
  shooter.lastShotAtMs = nowMs;

  let bestTarget: ServerTargetState | null = null;
  let bestDist = spec.maxRange;
  let bestZone: "head" | "body" | "none" = "none";

  for (const target of targets) {
    if (!target.alive || target.sessionId === shooter.sessionId) continue;

    const headR = target.headRadius ?? 0.28;
    const headY = target.position.y + (target.headOffsetY ?? 1.62);
    const ox = origin.x - target.position.x;
    const oy = origin.y - headY;
    const oz = origin.z - target.position.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - headR * headR;
    const disc = b * b - c;
    if (disc >= 0) {
      const tHead = -b - Math.sqrt(disc);
      if (tHead >= 0 && tHead < bestDist) {
        bestDist = tHead;
        bestTarget = target;
        bestZone = "head";
        continue;
      }
    }

    const bodyR = target.bodyRadius ?? 0.42;
    const bodyH = target.bodyHeight ?? 1.38;
    const a = dir.x * dir.x + dir.z * dir.z;
    if (a > 0.00001) {
      const bc = 2 * ((origin.x - target.position.x) * dir.x + (origin.z - target.position.z) * dir.z);
      const cc =
        (origin.x - target.position.x) ** 2 +
        (origin.z - target.position.z) ** 2 -
        bodyR * bodyR;
      const dBody = bc * bc - 4 * a * cc;
      if (dBody >= 0) {
        const tBody = (-bc - Math.sqrt(dBody)) / (2 * a);
        if (tBody >= 0 && tBody < bestDist) {
          const hitY = origin.y + dir.y * tBody;
          if (hitY >= target.position.y && hitY <= target.position.y + bodyH) {
            bestDist = tBody;
            bestTarget = target;
            bestZone = "body";
          }
        }
      }
    }
  }

  if (!bestTarget || bestZone === "none") {
    return {
      accepted: true,
      hit: false,
      targetSessionId: null,
      hitZone: "none",
      rawDamage: 0,
      hpDamage: 0,
      shieldAbsorbed: 0,
      remainingHp: 0,
      remainingShield: 0,
      eliminated: false,
    };
  }

  const rawDamage =
    bestZone === "head"
      ? Math.round(spec.damage * spec.headshotMultiplier)
      : spec.damage;

  const applied = computeServerDamage(bestTarget.hp, bestTarget.shield, rawDamage);
  bestTarget.hp = applied.remainingHp;
  bestTarget.shield = applied.remainingShield;
  if (applied.eliminated) {
    bestTarget.alive = false;
  }

  return {
    accepted: true,
    hit: true,
    targetSessionId: bestTarget.sessionId,
    hitZone: bestZone,
    rawDamage,
    hpDamage: applied.damageApplied,
    shieldAbsorbed: applied.shieldAbsorbed,
    remainingHp: applied.remainingHp,
    remainingShield: applied.remainingShield,
    eliminated: applied.eliminated,
  };
}
