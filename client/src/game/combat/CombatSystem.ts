import type { Vec3 } from "../core/types.ts";

export type HitZone = "head" | "body" | "none";

export interface CombatTarget {
  id: string;
  name: string;
  position: Vec3;
  bodyRadius: number;
  bodyHeight: number;
  headRadius: number;
  headOffsetY: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  respawnTimerSec: number;
  respawnDelaySec: number;
}

export interface KillNotification {
  id: string;
  attacker: string;
  target: string;
  weaponId: string;
  headshot: boolean;
  timestampMs: number;
}

export interface MatchStats {
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  kills: number;
  deaths: number;
  damageDealt: number;
}

export function createInitialMatchStats(): MatchStats {
  return {
    shotsFired: 0,
    shotsHit: 0,
    headshots: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
  };
}

/**
 * Ray-vs-sphere helper for head hit zone detection.
 */
function intersectRaySphere(
  origin: Vec3,
  dir: Vec3,
  center: Vec3,
  radius: number,
  maxRange: number,
): number | null {
  const ox = origin.x - center.x;
  const oy = origin.y - center.y;
  const oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxRange) return t;
  return null;
}

/**
 * Ray-vs-vertical-cylinder helper for body hit zone detection.
 */
function intersectRayBody(
  origin: Vec3,
  dir: Vec3,
  base: Vec3,
  radius: number,
  height: number,
  maxRange: number,
): number | null {
  const ox = origin.x - base.x;
  const oz = origin.z - base.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 0.00001) return null;
  const b = 2 * (ox * dir.x + oz * dir.z);
  const c = ox * ox + oz * oz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0 || t > maxRange) return null;
  const hitY = origin.y + dir.y * t;
  if (hitY >= base.y && hitY <= base.y + height) return t;
  return null;
}

/**
 * Evaluates closest raycast hit across alive targets checking HEAD zone first.
 */
export function raycastCombatTargets(
  origin: Vec3,
  direction: Vec3,
  targets: readonly CombatTarget[],
  maxRange: number,
): { target: CombatTarget; zone: HitZone; distance: number; hitPoint: Vec3 } | null {
  const len = Math.hypot(direction.x, direction.y, direction.z);
  if (len < 0.0001) return null;
  const dir = { x: direction.x / len, y: direction.y / len, z: direction.z / len };

  let best: { target: CombatTarget; zone: HitZone; distance: number; hitPoint: Vec3 } | null = null;

  for (const target of targets) {
    if (!target.alive) continue;

    const headCenter: Vec3 = {
      x: target.position.x,
      y: target.position.y + target.headOffsetY,
      z: target.position.z,
    };

    const tHead = intersectRaySphere(origin, dir, headCenter, target.headRadius, maxRange);
    if (tHead !== null && (!best || tHead < best.distance)) {
      best = {
        target,
        zone: "head",
        distance: tHead,
        hitPoint: {
          x: origin.x + dir.x * tHead,
          y: origin.y + dir.y * tHead,
          z: origin.z + dir.z * tHead,
        },
      };
      continue;
    }

    const tBody = intersectRayBody(
      origin,
      dir,
      target.position,
      target.bodyRadius,
      target.bodyHeight,
      maxRange,
    );
    if (tBody !== null && (!best || tBody < best.distance)) {
      best = {
        target,
        zone: "body",
        distance: tBody,
        hitPoint: {
          x: origin.x + dir.x * tBody,
          y: origin.y + dir.y * tBody,
          z: origin.z + dir.z * tBody,
        },
      };
    }
  }

  return best;
}

export function stepTargetRespawns(targets: CombatTarget[], dtSec: number): void {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  for (const t of targets) {
    if (!t.alive) {
      t.respawnTimerSec -= dt;
      if (t.respawnTimerSec <= 0) {
        t.alive = true;
        t.hp = t.maxHp;
        t.shield = t.maxShield;
        t.respawnTimerSec = 0;
      }
    }
  }
}
