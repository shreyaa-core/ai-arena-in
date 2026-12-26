/**
 * Close-quarters melee combat definitions & cone hit-evaluation helpers
 * shared cleanly by ArenaWorld3D simulation and unit tests.
 */

export const MELEE_MOVES = {
  punch: {
    keyCode: "KeyP",
    label: "Punch",
    damage: 40,
    range: 3.3,
    pointBlankRadius: 1.65,
    cosCone: -0.05,
    cooldownMs: 420,
    animMs: 520,
    knockback: 2.0,
    lungeSpeed: 3.4,
    staggerSec: 0.55,
    tracerColor: "#F97316",
  },
  kick: {
    keyCode: "KeyK",
    label: "Kick",
    damage: 60,
    range: 3.8,
    pointBlankRadius: 1.85,
    cosCone: -0.15,
    cooldownMs: 560,
    animMs: 620,
    knockback: 4.2,
    lungeSpeed: 4.2,
    staggerSec: 1.1,
    tracerColor: "#38BDF8",
  },
};

/**
 * Finds the closest alive enemy within close grapple radius or forward melee strike arc
 * and computes damage & clamped knockback destination.
 */
export function evaluateMeleeStrike({
  playerPos,
  forwardX,
  forwardZ,
  enemies,
  moveKind,
  damageMultiplier = 1,
  limit = 78,
}) {
  const cfg = MELEE_MOVES[moveKind];
  if (!cfg) return null;

  let bestEnemy = null;
  let bestDist = cfg.range;

  for (const en of enemies) {
    if (!en.alive) continue;
    const dx = en.x - playerPos.x;
    const dz = en.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > cfg.range) continue;

    // Close-quarters point-blank strikes connect even when enemy sidesteps beside player
    const dot = dist > 0.001 ? (dx / dist) * forwardX + (dz / dist) * forwardZ : 1;
    if ((dist <= cfg.pointBlankRadius || dot >= cfg.cosCone) && dist < bestDist) {
      bestDist = dist;
      bestEnemy = en;
    }
  }

  if (!bestEnemy) return null;

  const pushDirX = bestDist > 0.05 ? (bestEnemy.x - playerPos.x) / bestDist : forwardX;
  const pushDirZ = bestDist > 0.05 ? (bestEnemy.z - playerPos.z) / bestDist : forwardZ;

  return {
    enemy: bestEnemy,
    damage: Math.round(cfg.damage * damageMultiplier),
    nextX: Math.max(-limit, Math.min(limit, bestEnemy.x + pushDirX * cfg.knockback)),
    nextZ: Math.max(-limit, Math.min(limit, bestEnemy.z + pushDirZ * cfg.knockback)),
    staggerSec: cfg.staggerSec,
    tracerColor: cfg.tracerColor,
  };
}

export const TREASURE_CONFIG = {
  x: 0,
  y: 0.45,
  z: -26,
  claimRadius: 3.6,
  requiredKillsForMode(mode) {
    return mode === "training-ground" ? 1 : 3;
  },
};

export const MEDKIT = { hpBonus: 40, shieldBonus: 35, maxCarry: 5, cooldownMs: 1200 };

const MEDKIT_SPOTS = [
  [-3.2, 13], [-5, 24], [6, -16], [22, 4], [-22, 5.5],
  [-17, -7], [27.5, -26], [4, 45], [-12, -26], [12, -28],
];

function createMedkit(id, x, z) {
  return { id, kind: "medkit", hpBonus: MEDKIT.hpBonus, shieldBonus: MEDKIT.shieldBonus, label: "Health Kit", x, y: 0.3, z, active: true };
}

/** Every other elimination drops a health kit, starting with the first. */
export function createMedkitDrop(enemy, kills, stamp = Date.now()) {
  if (kills % 2 !== 1) return [];
  return [createMedkit(`drop-m-${enemy.id}-${stamp}`, enemy.x, enemy.z + 0.9)];
}

export function applyMedkit(vitals) {
  return {
    hp: Math.min(vitals.maxHp, vitals.hp + MEDKIT.hpBonus),
    shield: Math.min(vitals.maxShield, vitals.shield + MEDKIT.shieldBonus),
  };
}

/**
 * What happens when the player touches a health kit: used at once when properly hurt,
 * otherwise saved in the bag, or left on the ground when the bag is full.
 */
export function resolveMedkitPickup(vitals, carried) {
  if (vitals.maxHp - vitals.hp >= MEDKIT.hpBonus / 2) return "use";
  return carried < MEDKIT.maxCarry ? "carry" : "leave";
}

export function createInitialWorldLoot() {
  return [
    // Replaceable Weapon Crates across Sector Zero
    { id: "loot-ak74m", kind: "weapon", weaponId: "weapon-ak74m", label: "AK-74M Heavy Rifle", x: -4.5, y: 0.35, z: 8, active: true },
    { id: "loot-vector", kind: "weapon", weaponId: "weapon-vector", label: "Vector Tactical SMG", x: 9.5, y: 0.35, z: 24, active: true },
    { id: "loot-m24", kind: "weapon", weaponId: "weapon-m24", label: "M24 Marksman Rifle", x: -16, y: 0.35, z: -2, active: true },
    { id: "loot-m870", kind: "weapon", weaponId: "weapon-m870", label: "M870 Tactical Shotgun", x: 15, y: 0.35, z: -12, active: true },
    // Mag & Bullet Refill Boxes
    { id: "loot-ammo-1", kind: "ammo", ammoBonus: 60, label: "Ammo & Mag Refill", x: 4, y: 0.3, z: 16, active: true },
    { id: "loot-ammo-2", kind: "ammo", ammoBonus: 60, label: "Ammo & Mag Refill", x: -10, y: 0.3, z: 12, active: true },
    { id: "loot-ammo-3", kind: "ammo", ammoBonus: 60, label: "Ammo & Mag Refill", x: -4.5, y: 0.3, z: 40, active: true },
    { id: "loot-ammo-4", kind: "ammo", ammoBonus: 60, label: "Ammo & Mag Refill", x: 12, y: 0.3, z: -20, active: true },
    // Health kits: along the roads, inside both compounds and by the helipad
    ...MEDKIT_SPOTS.map(([x, z], i) => createMedkit(`loot-med-${i + 1}`, x, z)),
  ];
}

const FIELD_WEAPONS = [
  ["weapon-ak74m", "AK-74M Heavy Rifle"],
  ["weapon-vector", "Vector Tactical SMG"],
  ["weapon-m24", "M24 Marksman Rifle"],
  ["weapon-m870", "M870 Tactical Shotgun"],
];

/** Loot for the city map. `spots`: { weapons, ammo, medkits }, each a list of [x, z] */
export function createCityLoot(spots) {
  return [
    ...spots.weapons.map(([x, z], i) => {
      const [weaponId, label] = FIELD_WEAPONS[i % FIELD_WEAPONS.length];
      return { id: `loot-w-${i + 1}`, kind: "weapon", weaponId, label, x, y: 0.35, z, active: true };
    }),
    ...spots.ammo.map(([x, z], i) => ({ id: `loot-ammo-${i + 1}`, kind: "ammo", ammoBonus: 60, label: "Ammo & Mag Refill", x, y: 0.3, z, active: true })),
    ...spots.medkits.map(([x, z], i) => createMedkit(`loot-med-${i + 1}`, x, z)),
  ];
}

export function createEnemyDropLoot(enemy, stamp = Date.now()) {
  const wId = enemy?.weaponId || "weapon-mk18";
  const labelMap = {
    "weapon-mk18": "MK-18 Assault Carbine",
    "weapon-ak74m": "AK-74M Heavy Rifle",
    "weapon-m870": "M870 Tactical Shotgun",
    "weapon-vector": "Vector Tactical SMG",
    "weapon-m24": "M24 Marksman Rifle",
    "weapon-p226": "P226 Sidearm",
  };
  return [
    {
      id: `drop-w-${enemy.id}-${stamp}`,
      kind: "weapon",
      weaponId: wId,
      label: labelMap[wId] || "Dropped Firearm",
      x: enemy.x - 0.65,
      y: 0.35,
      z: enemy.z + 0.35,
      active: true,
    },
    {
      id: `drop-a-${enemy.id}-${stamp}`,
      kind: "ammo",
      ammoBonus: 45,
      label: "Dropped Mags & Bullets",
      x: enemy.x + 0.65,
      y: 0.3,
      z: enemy.z - 0.35,
      active: true,
    },
  ];
}

/**
 * Computes world-to-viewport percentage coordinates centered on the player when zoomed > 1x.
 */
export function projectMapCoords(worldX, worldZ, playerPos, zoom = 1, span = 85) {
  const halfSpan = span / Math.max(1, zoom);
  const cx = zoom > 1.05 ? (playerPos?.x || 0) : 0;
  const cz = zoom > 1.05 ? (playerPos?.z || 0) : 0;
  return {
    leftPct: ((worldX - cx + halfSpan) / (halfSpan * 2)) * 100,
    topPct: ((worldZ - cz + halfSpan) / (halfSpan * 2)) * 100,
    diameterFactor: 100 / halfSpan,
  };
}

/**
 * Evaluates a firearm shot (supporting single rounds and multi-pellet shotguns)
 * against alive enemies along camera-aligned yaw/pitch vectors. `clearance(from, to)`
 * returns how far along that line the shot travels before a wall (0..1).
 */
export function evaluateWeaponShot({
  weapon,
  origin,
  yaw,
  pitch,
  enemies,
  damageMultiplier = 1,
  clearance = null,
}) {
  const pellets = Math.max(1, weapon?.pellets || 1);
  const spread = weapon?.spread || 0.02;
  const range = weapon?.range || 60;
  const tracers = [];
  const hitsById = new Map();

  for (let pIdx = 0; pIdx < pellets; pIdx += 1) {
    let dx = -Math.sin(yaw) + (Math.random() - 0.5) * spread;
    let dy = -pitch * 0.72 + (Math.random() - 0.5) * spread;
    let dz = -Math.cos(yaw) + (Math.random() - 0.5) * spread;
    const invLen = 1 / Math.max(1e-5, Math.hypot(dx, dy, dz));
    dx *= invLen;
    dy *= invLen;
    dz *= invLen;

    const reach = clearance
      ? range * clearance(origin, { x: origin.x + dx * range, y: origin.y + dy * range, z: origin.z + dz * range })
      : range;
    let endX = origin.x + dx * reach;
    let endY = origin.y + dy * reach;
    let endZ = origin.z + dz * reach;
    let minHitDist = reach;
    let struckEnemy = null;

    for (const en of enemies) {
      if (!en.alive) continue;
      const toX = en.x - origin.x;
      const toY = en.y + 1.05 - origin.y;
      const toZ = en.z - origin.z;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj > 0 && proj < minHitDist) {
        const lenSq = toX * toX + toY * toY + toZ * toZ;
        const perpSq = lenSq - proj * proj;
        if (perpSq <= 0.72 * 0.72) {
          minHitDist = proj;
          struckEnemy = en;
          endX = origin.x + dx * proj;
          endY = origin.y + dy * proj;
          endZ = origin.z + dz * proj;
        }
      }
    }

    tracers.push({ start: [origin.x, origin.y, origin.z], end: [endX, endY, endZ] });
    if (struckEnemy) {
      const dmg = Math.round((weapon?.damage || 20) * damageMultiplier);
      const prev = hitsById.get(struckEnemy.id) || { enemy: struckEnemy, totalDamage: 0 };
      prev.totalDamage += dmg;
      hitsById.set(struckEnemy.id, prev);
    }
  }

  return { tracers, hits: Array.from(hitsById.values()) };
}
