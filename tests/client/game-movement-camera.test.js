import { describe, expect, it } from "vitest";
import {
  DEFAULT_MOVEMENT_PARAMS,
  resolveObstacleCollisions,
  sampleSlopeAngle,
  stepMovement,
} from "../../client/src/game/movement/index.ts";
import { resolveCameraCollision } from "../../client/src/game/camera/CameraCollisionSystem.ts";
import { CameraController } from "../../client/src/game/camera/CameraController.ts";

describe("Phase 04 Advanced Movement & Dual Camera System", () => {
  const flatGround = () => 0;

  it("enforces sprint restrictions when crouched, aiming, or moving backward", () => {
    const base = {
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      grounded: true,
      isCrouched: false,
      isSprinting: false,
      currentEyeHeight: DEFAULT_MOVEMENT_PARAMS.standEyeHeight,
      slopeAngleRad: 0,
    };

    const crouched = stepMovement(
      base,
      { seq: 1, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, crouch: true, sprint: true, isAiming: false },
      flatGround,
    );
    expect(crouched.isSprinting).toBe(false);
    expect(crouched.currentEyeHeight).toBeLessThan(DEFAULT_MOVEMENT_PARAMS.standEyeHeight);

    const aiming = stepMovement(
      base,
      { seq: 2, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: true, isAiming: true },
      flatGround,
    );
    expect(aiming.isSprinting).toBe(false);

    const backward = stepMovement(
      base,
      { seq: 3, dt: 0.016, moveX: 0, moveZ: -1, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: true, isAiming: false },
      flatGround,
    );
    expect(backward.isSprinting).toBe(false);

    const forwardSprint = stepMovement(
      base,
      { seq: 4, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: true, isAiming: false },
      flatGround,
    );
    expect(forwardSprint.isSprinting).toBe(true);
  });

  it("applies ground friction when input stops and resolves obstacle push-out", () => {
    let state = {
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: -8 },
      grounded: true,
      isCrouched: false,
      isSprinting: false,
      currentEyeHeight: DEFAULT_MOVEMENT_PARAMS.standEyeHeight,
      slopeAngleRad: 0,
    };
    state = stepMovement(
      state,
      { seq: 1, dt: 0.05, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, isAiming: false },
      flatGround,
    );
    expect(Math.abs(state.vel.z)).toBeLessThan(8);

    const pushed = resolveObstacleCollisions(
      { x: 0, y: 0, z: 0.1 },
      { x: 0, y: 0, z: -2 },
      0.42,
      [{ id: "w", minX: -2, maxX: 2, minZ: -1, maxZ: 0, maxY: 3 }],
    );
    expect(pushed.pos.z).toBeCloseTo(0.42, 6);
  });

  it("samples ramp slope angles accurately", () => {
    const ramp = (_x, z) => (z >= 0 && z <= 10 ? z * 0.25 : 0);
    const angle = sampleSlopeAngle(0, 5, ramp);
    expect(angle).toBeGreaterThan(0.2);
    expect(angle).toBeLessThan(0.3);
  });

  it("pulls TPS camera forward when blocked by an obstacle", () => {
    const pivot = { x: 0, y: 1.7, z: 0 };
    const desired = { x: 0, y: 1.7, z: 5 };
    const wall = [{ id: "wall", minX: -4, maxX: 4, minZ: 1.8, maxZ: 2.5, maxY: 4 }];
    const resolved = resolveCameraCollision(pivot, desired, wall, () => 0);
    expect(resolved.z).toBeLessThan(1.8);
  });

  it("switches smoothly between TPS/FPS and swaps shoulder without resetting state", () => {
    const cam = new CameraController();
    expect(cam.getMode()).toBe("tps");
    expect(cam.getShoulder()).toBe(1);

    expect(cam.toggleShoulder()).toBe(-1);
    expect(cam.toggleMode()).toBe("fps");

    cam.addRecoil(0.06);
    const pose1 = cam.update({
      dt: 0.016,
      characterPos: { x: 3, y: 0, z: -4 },
      eyeHeight: 1.62,
      isAiming: true,
      isSprinting: false,
      horizontalSpeed: 0,
    });
    expect(pose1.mode).toBe("fps");
    expect(pose1.modeBlend).toBeGreaterThan(0);
    expect(pose1.fpsWeaponOffset.position.x).toBeLessThan(0.1); // ADS centered

    const pose2 = cam.update({
      dt: 0.016,
      characterPos: { x: 3, y: 0, z: -4 },
      eyeHeight: 1.62,
      isAiming: false,
      isSprinting: false,
      horizontalSpeed: 4,
    });
    expect(pose2.fpsWeaponOffset.position.x).toBeGreaterThan(0.15); // Hipfire right
  });
});
