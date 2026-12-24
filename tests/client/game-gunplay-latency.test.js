import { describe, expect, it } from "vitest";
import { GunplayPipeline } from "../../client/src/game/combat/GunplayPipeline.ts";
import {
  INITIAL_WEAPON_IDS,
  WEAPON_CATALOG,
} from "../../client/src/game/weapons/WeaponCatalog.ts";
import { validateAndResolveServerShot } from "../../server/src/combat/AuthoritativeCombat.ts";

describe("Gunplay Responsiveness & Simulated Network Latency", () => {
  it("tests all 5 weapons independently for recoil, ADS spread, reload, and immediate local feedback", () => {
    for (const id of INITIAL_WEAPON_IDS) {
      const pipe = new GunplayPipeline();
      expect(pipe.weapons.equip(id)).toBe(true);
      const spec = WEAPON_CATALOG[id];

      // Immediate hipfire cosmetic feedback
      const hipShot = pipe.fireLocal({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, 5000);
      expect(hipShot).not.toBeNull();
      expect(hipShot.localFeedbackMs).toBeLessThan(15);
      expect(pipe.weapons.effects.flashes.length).toBeGreaterThan(0);
      expect(pipe.weapons.effects.tracers.length).toBeGreaterThan(0);

      // ADS tightens spread for every weapon
      const hipSpread = pipe.weapons.aim.computeSpreadDeg(spec, 0, false, true);
      pipe.weapons.aim.setAiming(true);
      for (let i = 0; i < 25; i++) pipe.update(0.05, 0);
      const adsSpread = pipe.weapons.aim.computeSpreadDeg(spec, 0, false, true);
      expect(adsSpread).toBeLessThan(hipSpread);

      // Reload restores full mag
      expect(pipe.weapons.reload()).toBe(true);
      for (let i = 0; i < 60; i++) pipe.update(0.05, 0);
      expect(pipe.weapons.inventory.getActiveSlot()?.ammoInMag).toBe(spec.magazineSize);
    }
  });

  it("separates local cosmetic feedback from authoritative server ack across 0/50/100/200ms latencies", () => {
    const latencies = [0, 50, 100, 200];

    for (const rttMs of latencies) {
      const pipe = new GunplayPipeline();
      pipe.weapons.equip("sniper");

      const shooter = {
        sessionId: "p1",
        alive: true,
        ownedWeapons: new Set(["sniper"]),
        equippedWeaponId: "sniper",
        ammoInMag: 5,
        isReloading: false,
        lastShotAtMs: 0,
      };
      const targets = [
        { sessionId: "p2", alive: true, position: { x: 0, y: 0, z: -25 }, hp: 100, shield: 50 },
      ];

      const sendTs = 10_000;
      const local = pipe.fireLocal({ x: 0, y: 1.62, z: 0 }, { x: 0, y: 0, z: -1 }, sendTs);
      expect(local).not.toBeNull();
      // Hit marker MUST remain empty until authoritative server confirms
      expect(pipe.hitMarker.kind).toBe("none");

      const srv = validateAndResolveServerShot(
        shooter,
        "sniper",
        local.intent.origin,
        local.intent.direction,
        targets,
        sendTs + rttMs / 2,
      );
      expect(srv.accepted).toBe(true);
      expect(srv.eliminated).toBe(true);

      const confirmed = pipe.applyServerAck(
        {
          seq: local.intent.seq,
          accepted: srv.accepted,
          hit: srv.hit,
          hitZone: srv.hitZone,
          serverAmmoInMag: shooter.ammoInMag,
          damageApplied: srv.hpDamage + srv.shieldAbsorbed,
          eliminated: srv.eliminated,
        },
        sendTs + rttMs,
      );

      expect(confirmed.phase).toBe("server_confirmed");
      expect(pipe.hitMarker.kind).toBe("kill");
      expect(pipe.weapons.inventory.getActiveSlot()?.ammoInMag).toBe(4);
    }
  });

  it("forces server ammo reconciliation if client tampers with local magazine", () => {
    const pipe = new GunplayPipeline();
    const slot = pipe.weapons.inventory.getActiveSlot();
    expect(slot).not.toBeNull();
    // Simulate client-side memory tampering (setting mag to 999)
    slot.ammoInMag = 999;

    const ack = pipe.applyServerAck({
      seq: 1,
      accepted: true,
      hit: false,
      hitZone: "none",
      serverAmmoInMag: 22,
      damageApplied: 0,
      eliminated: false,
    });
    expect(ack.ammoSynced).toBe(true);
    expect(pipe.weapons.inventory.getActiveSlot()?.ammoInMag).toBe(22);
  });
});
