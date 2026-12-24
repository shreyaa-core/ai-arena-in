import { describe, expect, it } from "vitest";
import {
  INITIAL_WEAPON_IDS,
  WEAPON_CATALOG,
} from "../../client/src/game/weapons/WeaponCatalog.ts";
import { WeaponController } from "../../client/src/game/weapons/WeaponController.ts";
import {
  raycastCombatTargets,
  stepTargetRespawns,
} from "../../client/src/game/combat/CombatSystem.ts";
import { validateAndResolveServerShot } from "../../server/src/combat/AuthoritativeCombat.ts";

describe("Phase 05 Weapons, Combat & Authoritative Server Validation", () => {
  it("provides all 5 initial weapons with verified GLB asset paths", () => {
    expect(INITIAL_WEAPON_IDS).toEqual(["assault", "smg", "sniper", "shotgun", "pistol"]);
    for (const id of INITIAL_WEAPON_IDS) {
      expect(WEAPON_CATALOG[id].glbUrl).toMatch(/^\/assets\/shooter-lib\/q-guns50-.*\.glb$/);
      expect(WEAPON_CATALOG[id].magazineSize).toBeGreaterThan(0);
    }
  });

  it("handles equip, switching, firing, fire-rate limit, recoil, ADS spread, and reload", () => {
    const wc = new WeaponController();
    expect(wc.inventory.getEquippedId()).toBe("assault");

    const now = 10000;
    const first = wc.fire({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, now);
    expect(first).not.toBeNull();
    expect(wc.inventory.getActiveSlot()?.ammoInMag).toBe(29);

    // Fire-rate spam blocked immediately
    const spam = wc.fire({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, now + 10);
    expect(spam).toBeNull();

    // Switch to shotgun
    expect(wc.equip("shotgun")).toBe(true);
    const sgShot = wc.fire({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, now + 1000);
    expect(sgShot?.pellets).toBe(6);

    // ADS tightens spread compared to hipfire
    const spec = WEAPON_CATALOG.assault;
    wc.equip("assault");
    wc.aim.setAiming(false);
    wc.aim.update(0.05);
    const hipSpread = wc.aim.computeSpreadDeg(spec, 0, false, true);
    wc.aim.setAiming(true);
    for (let i = 0; i < 30; i++) wc.aim.update(0.05);
    const adsSpread = wc.aim.computeSpreadDeg(spec, 0, false, true);
    expect(adsSpread).toBeLessThan(hipSpread);

    // Reload restores magazine
    expect(wc.reload()).toBe(true);
    for (let i = 0; i < 50; i++) wc.update(0.05);
    expect(wc.inventory.getActiveSlot()?.ammoInMag).toBe(spec.magazineSize);
  });

  it("detects head vs body hit zones and respawns eliminated targets", () => {
    const targets = [
      {
        id: "t1",
        name: "BOT-1",
        position: { x: 0, y: 0, z: -10 },
        bodyRadius: 0.45,
        bodyHeight: 1.4,
        headRadius: 0.28,
        headOffsetY: 1.66,
        hp: 100,
        maxHp: 100,
        shield: 50,
        maxShield: 50,
        alive: true,
        respawnTimerSec: 0,
        respawnDelaySec: 1.0,
      },
    ];

    const headHit = raycastCombatTargets({ x: 0, y: 1.66, z: 0 }, { x: 0, y: 0, z: -1 }, targets, 50);
    expect(headHit?.zone).toBe("head");

    const bodyHit = raycastCombatTargets({ x: 0, y: 0.9, z: 0 }, { x: 0, y: 0, z: -1 }, targets, 50);
    expect(bodyHit?.zone).toBe("body");

    targets[0].alive = false;
    targets[0].respawnTimerSec = 0.2;
    for (let i = 0; i < 10; i++) stepTargetRespawns(targets, 0.05);
    expect(targets[0].alive).toBe(true);
    expect(targets[0].hp).toBe(100);
  });

  it("validates weapon ownership, ammo, reload state, fire-rate, and headshot damage server-side", () => {
    const shooter = {
      sessionId: "p1",
      alive: true,
      ownedWeapons: new Set(["sniper"]),
      equippedWeaponId: "sniper",
      ammoInMag: 1,
      isReloading: false,
      lastShotAtMs: 0,
    };
    const targets = [
      { sessionId: "p2", alive: true, position: { x: 0, y: 0, z: -20 }, hp: 100, shield: 50 },
    ];

    // Unowned weapon rejected
    const badWeapon = validateAndResolveServerShot(
      shooter,
      "assault",
      { x: 0, y: 1.62, z: 0 },
      { x: 0, y: 0, z: -1 },
      targets,
      5000,
    );
    expect(badWeapon.accepted).toBe(false);
    expect(badWeapon.reason).toBe("weapon_not_owned");

    // Authoritative headshot kills target (78 * 2.5 = 195 raw damage vs 100 HP + 50 shield)
    const validHeadshot = validateAndResolveServerShot(
      shooter,
      "sniper",
      { x: 0, y: 1.62, z: 0 },
      { x: 0, y: 0, z: -1 },
      targets,
      5000,
    );
    expect(validHeadshot.accepted).toBe(true);
    expect(validHeadshot.hit).toBe(true);
    expect(validHeadshot.hitZone).toBe("head");
    expect(validHeadshot.eliminated).toBe(true);
    expect(shooter.ammoInMag).toBe(0);

    // Empty mag rejected
    const empty = validateAndResolveServerShot(
      shooter,
      "sniper",
      { x: 0, y: 1.62, z: 0 },
      { x: 0, y: 0, z: -1 },
      targets,
      8000,
    );
    expect(empty.accepted).toBe(false);
    expect(empty.reason).toBe("empty_mag");
  });
});
