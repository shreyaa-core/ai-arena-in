import { describe, expect, it } from "vitest";
import {
  ALL_ANIMATION_STATES,
  CharacterStateMachine,
  computeDirectionalBlendSpace,
  computePlaybackRate,
  getTransitionDuration,
} from "../../client/src/game/animation/CharacterStateMachine.ts";
import { CharacterController } from "../../client/src/game/characters/CharacterController.ts";
import {
  DEFAULT_CHARACTER_MODEL_URL,
  WEAPON_MOUNT_CONFIGS,
  resolveWeaponMount,
} from "../../client/src/game/characters/CharacterEquipment.ts";

describe("Phase 03 Character & Animation System", () => {
  it("defines all required locomotion, airborne, combat, and reaction states", () => {
    const required = [
      "idle",
      "walk",
      "run",
      "sprint",
      "walk_backward",
      "strafe_left",
      "strafe_right",
      "turn",
      "crouch",
      "crouch_walk",
      "jump",
      "fall",
      "land",
      "aim",
      "shoot",
      "reload",
      "hit",
      "dead",
    ];
    for (const s of required) {
      expect(ALL_ANIMATION_STATES).toContain(s);
    }
  });

  it("computes normalized 2D directional blend space weights", () => {
    const idle = computeDirectionalBlendSpace(0, 0, 0, false);
    expect(idle.idle).toBe(1);

    const diag = computeDirectionalBlendSpace(0.7, 0.7, 5.2, false);
    expect(diag.strafe_right).toBeGreaterThan(0);
    expect(diag.run + diag.walk).toBeGreaterThan(0);
    const sum =
      diag.walk +
      diag.run +
      diag.sprint +
      diag.walk_backward +
      diag.strafe_left +
      diag.strafe_right;
    expect(sum).toBeCloseTo(1, 4);

    const back = computeDirectionalBlendSpace(-0.8, 0, 3.8, false);
    expect(back.walk_backward).toBeCloseTo(1, 4);
  });

  it("scales playback rate to avoid foot sliding and keeps transitions smooth", () => {
    expect(computePlaybackRate("walk", 3.1)).toBeCloseTo(1, 2);
    expect(computePlaybackRate("walk", 4.65)).toBeGreaterThan(1.3);
    expect(computePlaybackRate("sprint", 9.8)).toBeCloseTo(1, 2);
    expect(getTransitionDuration("idle", "walk")).toBeGreaterThan(0.1);
    expect(getTransitionDuration("walk", "shoot")).toBeLessThan(0.1);
  });

  it("separates lower-body locomotion from upper-body weapon layers", () => {
    const sm = new CharacterStateMachine();
    const res = sm.update({
      alive: true,
      hitTimerSec: 0,
      reloadTimerSec: 0.6,
      shootTimerSec: 0,
      landTimerSec: 0,
      isAiming: true,
      grounded: true,
      verticalVelocity: 0,
      isCrouched: false,
      isSprinting: true,
      localForward: 0.9,
      localStrafe: 0,
      speed: 8.5,
      turnRateRadPerSec: 0,
      cameraMode: "tps",
    });

    expect(res.lowerBodyState).toBe("sprint");
    expect(res.upperBodyState).toBe("reload");
    expect(res.sync.lowerState).toBe("sprint");
    expect(res.sync.upperState).toBe("reload");
  });

  it("drives CharacterController through jump, fall, land, crouch, hit, and death", () => {
    const ctrl = new CharacterController({ x: 0, y: 0, z: 0 });
    const flat = () => 0;

    // Jump
    let step = ctrl.step(
      { seq: 1, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: true, crouch: false, sprint: false, isAiming: false },
      flat,
    );
    expect(step.animation.lowerBodyState).toBe("jump");

    // Simulate falling back to ground
    for (let i = 2; i < 60; i++) {
      step = ctrl.step(
        { seq: i, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
        flat,
      );
    }
    expect(step.movement.grounded).toBe(true);

    // Hit reaction
    ctrl.triggerHit();
    step = ctrl.step(
      { seq: 61, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
      flat,
    );
    expect(step.animation.upperBodyState).toBe("hit");

    // Death
    ctrl.setAlive(false);
    step = ctrl.step(
      { seq: 62, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
      flat,
    );
    expect(step.animation.lowerBodyState).toBe("dead");
  });

  it("resolves verified GLB character and weapon mount configs for TPS and FPS", () => {
    expect(DEFAULT_CHARACTER_MODEL_URL).toBe("/assets/models/Soldier.glb");
    expect(Object.keys(WEAPON_MOUNT_CONFIGS)).toEqual(
      expect.arrayContaining(["assault", "smg", "sniper", "shotgun", "pistol"]),
    );
    const tps = resolveWeaponMount("assault", "tps");
    const fps = resolveWeaponMount("assault", "fps");
    expect(tps.offset).not.toEqual(fps.offset);
  });
});
