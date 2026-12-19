import { describe, expect, it } from "vitest";
import {
  createEnemyDropLoot,
  createInitialWorldLoot,
  evaluateMeleeStrike,
  evaluateWeaponShot,
  MELEE_MOVES,
  projectMapCoords,
  TREASURE_CONFIG,
} from "../../client/src/game3d/combatUtils.js";
import {
  ARMOR_CATALOG,
  CHARACTER_ARCHETYPES,
  GAME_MODES,
  MISSIONS_OPS,
  OUTFIT_CATALOG,
  SCOPE_CATALOG,
  WEAPON_CATALOG,
  archetypeById,
  armorById,
  buildMatchArsenal,
  outfitById,
  scopeById,
  weaponById,
} from "../../client/src/data/armory.js";

describe("AI Arena 3D Armory, Modes & Mission Definitions", () => {
  it("provides 20 Avatar Studio rigged operator archetypes pointing to bundled GLB models", () => {
    expect(CHARACTER_ARCHETYPES).toHaveLength(20);
    const male = archetypeById("male-operator");
    const female = archetypeById("female-sentinel");
    expect(male.gender).toBe("Male");
    expect(male.modelUrl).toBe("/assets/models/avatars/arjun_smart.glb");
    expect(female.gender).toBe("Female");
    expect(female.modelUrl).toBe("/assets/models/avatars/priya_casual.glb");
    const aisha = archetypeById("aisha");
    expect(aisha.modelUrl).toBe("/assets/models/avatars/aisha_formal.glb");
  });

  it("includes balanced non-pay-to-win loadout gear and starter items at 0 credits", () => {
    expect(weaponById("weapon-mk18").priceCredits).toBe(0);
    expect(armorById("armor-kevlar-1").priceCredits).toBe(0);
    expect(outfitById("outfit-olive-recon").priceCredits).toBe(0);
    expect(WEAPON_CATALOG.length).toBeGreaterThanOrEqual(4);
    expect(ARMOR_CATALOG.length).toBeGreaterThanOrEqual(2);
    expect(OUTFIT_CATALOG.length).toBeGreaterThanOrEqual(3);
  });

  it("defines all six required game modes and structured operations", () => {
    const ids = GAME_MODES.map((m) => m.id);
    expect(ids).toEqual([
      "solo-survival",
      "training-ground",
      "battle-royale",
      "squad",
      "ranked",
      "mission",
    ]);
    expect(MISSIONS_OPS.length).toBeGreaterThanOrEqual(3);
    for (const op of MISSIONS_OPS) {
      expect(op.tasksRequired.length).toBeGreaterThan(0);
      expect(op.rewardXp).toBeGreaterThan(0);
    }
  });

  it("supports close-quarters Punch (P) and Kick (K) melee hits with range and knockback", () => {
    expect(MELEE_MOVES.punch.keyCode).toBe("KeyP");
    expect(MELEE_MOVES.kick.keyCode).toBe("KeyK");
    expect(MELEE_MOVES.kick.damage).toBeGreaterThan(MELEE_MOVES.punch.damage);

    const punchHit = evaluateMeleeStrike({
      playerPos: { x: 0, y: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      enemies: [
        { id: "e-front", x: 0, z: -2.0, alive: true },
        { id: "e-far", x: 0, z: -8.0, alive: true },
      ],
      moveKind: "punch",
    });
    expect(punchHit?.enemy.id).toBe("e-front");
    expect(punchHit?.damage).toBe(MELEE_MOVES.punch.damage);
    expect(punchHit?.nextZ).toBeLessThan(-2.0);
    expect(MELEE_MOVES.punch.damage + MELEE_MOVES.kick.damage).toBe(100);

    // Point-blank strike still connects reliably even slightly beside player
    const grappleHit = evaluateMeleeStrike({
      playerPos: { x: 0, y: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      enemies: [{ id: "e-side", x: -1.1, z: 0.1, alive: true }],
      moveKind: "punch",
    });
    expect(grappleHit?.enemy.id).toBe("e-side");

    const kickHit = evaluateMeleeStrike({
      playerPos: { x: 0, y: 0, z: 0 },
      forwardX: 0,
      forwardZ: -1,
      enemies: [{ id: "e-front", x: 0, z: -2.2, alive: true }],
      moveKind: "kick",
      damageMultiplier: 1.25,
    });
    expect(kickHit?.damage).toBe(Math.round(MELEE_MOVES.kick.damage * 1.25));
    expect(kickHit?.nextZ).toBeLessThan(-5.0);
  });

  it("provides 3 switchable match weapons including shotgun pellets and accurate hit evaluation", () => {
    const slots = buildMatchArsenal(
      { primaryWeaponId: "weapon-mk18", secondaryWeaponId: "weapon-p226" },
      ["weapon-mk18", "weapon-m870", "weapon-p226"],
    );
    expect(slots).toEqual(["weapon-mk18", "weapon-m870", "weapon-p226"]);

    const shotgun = weaponById("weapon-m870");
    expect(shotgun.pellets).toBe(5);

    const shotRes = evaluateWeaponShot({
      weapon: shotgun,
      origin: { x: 0, y: 1.4, z: 0 },
      yaw: 0,
      pitch: 0.15,
      enemies: [{ id: "e1", x: 0, y: 0, z: -5, alive: true }],
      damageMultiplier: 1,
    });
    expect(shotRes.tracers).toHaveLength(5);
    expect(shotRes.hits[0]?.enemy.id).toBe("e1");
    expect(shotRes.hits[0]?.totalDamage).toBeGreaterThanOrEqual(shotgun.damage);
  });

  it("spawns loot crates & opponent drops, sets treasure unlock kills, and projects zoomed map coords", () => {
    const worldLoot = createInitialWorldLoot();
    expect(worldLoot.some((l) => l.kind === "weapon")).toBe(true);
    expect(worldLoot.some((l) => l.kind === "ammo")).toBe(true);
    expect(worldLoot.some((l) => l.kind === "medkit")).toBe(true);

    const drops = createEnemyDropLoot({ id: "e-1", x: 10, z: -5, weaponId: "weapon-ak74m" }, 100);
    expect(drops.map((d) => d.kind)).toEqual(["weapon", "ammo"]);
    expect(drops[0].weaponId).toBe("weapon-ak74m");

    expect(TREASURE_CONFIG.requiredKillsForMode("solo-survival")).toBe(3);
    expect(TREASURE_CONFIG.requiredKillsForMode("training-ground")).toBe(1);

    const zoomed = projectMapCoords(10, 20, { x: 10, z: 20 }, 2);
    expect(zoomed.leftPct).toBeCloseTo(50);
    expect(zoomed.topPct).toBeCloseTo(50);

    expect(SCOPE_CATALOG.length).toBeGreaterThanOrEqual(5);
    expect(scopeById("scope-sniper").fov).toBeLessThan(scopeById("scope-iron").fov);
  });
});
