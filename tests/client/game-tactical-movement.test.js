import { describe, expect, it } from "vitest";
import {
  createTacticalMovementState,
  smoothTurnYaw,
  stepTacticalMovement,
} from "../../client/src/game/movement/TacticalMovement.ts";
import { FrameTimeMonitor } from "../../client/src/game/performance/FrameTimeMonitor.ts";

describe("Competitive Tactical Movement Quality", () => {
  const flat = () => 0;

  it("ramps sprint & crouch smoothly rather than snapping instantaneously", () => {
    let s = createTacticalMovementState();
    const res1 = stepTacticalMovement(
      s,
      { seq: 1, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: true, isAiming: false },
      flat,
    );
    expect(res1.state.sprintBlend).toBeGreaterThan(0);
    expect(res1.state.sprintBlend).toBeLessThan(0.5);

    const res2 = stepTacticalMovement(
      res1.state,
      { seq: 2, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: true, sprint: false, isAiming: false },
      flat,
    );
    expect(res2.state.crouchBlend).toBeGreaterThan(0);
    expect(res2.state.crouchBlend).toBeLessThan(0.5);
  });

  it("supports coyote time, jump buffering, and landing compression", () => {
    let s = createTacticalMovementState({ x: 0, y: 0.1, z: 0 });
    s.grounded = false;
    s.coyoteTimerSec = 0.08;

    const jumpRes = stepTacticalMovement(
      s,
      { seq: 1, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: true, crouch: false, sprint: false, isAiming: false },
      flat,
    );
    expect(jumpRes.jumped).toBe(true);
    expect(jumpRes.state.vel.y).toBeGreaterThan(7);

    // Force fall landing
    let landState = { ...jumpRes.state, pos: { x: 0, y: 0.05, z: 0 }, vel: { x: 0, y: -12, z: 0 }, grounded: false };
    const landed = stepTacticalMovement(
      landState,
      { seq: 2, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
      flat,
    );
    expect(landed.landed).toBe(true);
    expect(landed.state.landingCompression).toBeGreaterThan(0.05);
  });

  it("syncs footsteps strictly to distance traveled (zero steps when idle)", () => {
    let s = createTacticalMovementState();
    for (let i = 1; i <= 20; i++) {
      s = stepTacticalMovement(
        s,
        { seq: i, dt: 0.016, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
        flat,
      ).state;
    }
    expect(s.footstepCount).toBe(0);

    for (let i = 21; i <= 60; i++) {
      s = stepTacticalMovement(
        s,
        { seq: i, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: true, isAiming: false },
        flat,
      ).state;
    }
    expect(s.footstepCount).toBeGreaterThan(0);
  });

  it("turns along shortest angular path across ±π boundary", () => {
    const yaw = smoothTurnYaw(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.016);
    expect(Math.abs(yaw)).toBeGreaterThan(2.9);
  });

  it("tracks p95/p99 frame-time stability in FrameTimeMonitor", () => {
    const mon = new FrameTimeMonitor(32);
    for (let i = 0; i < 20; i++) mon.recordFrameMs(16.6);
    mon.recordFrameMs(42.0);
    const stats = mon.getStats();
    expect(stats.droppedFrames).toBe(1);
    expect(stats.p95FrameMs).toBeGreaterThanOrEqual(16.6);
  });
});
