import type { CameraMode, InputFrame, Vec3 } from "../core/types.ts";
import {
  type MovementState,
  type ObstacleCollider,
  DEFAULT_MOVEMENT_PARAMS,
  stepMovement,
} from "../movement/index.ts";
import {
  type ResolvedCharacterAnimation,
  CharacterStateMachine,
} from "../animation/CharacterStateMachine.ts";

export interface CharacterControllerConfig {
  hitReactionDurationSec: number;
  reloadDurationSec: number;
  shootPulseDurationSec: number;
  landDurationSec: number;
  sprintReferenceSpeed: number;
}

const DEFAULT_CONTROLLER_CONFIG: CharacterControllerConfig = {
  hitReactionDurationSec: 0.28,
  reloadDurationSec: 1.45,
  shootPulseDurationSec: 0.14,
  landDurationSec: 0.18,
  sprintReferenceSpeed: 10.4,
};

/**
 * Headless playable character controller coordinating movement physics,
 * timers (hit/reload/shoot/land), directional velocity decomposition,
 * and the 17-state CharacterStateMachine.
 */
export class CharacterController {
  private movement: MovementState;
  private readonly stateMachine = new CharacterStateMachine();
  private readonly config: CharacterControllerConfig;
  private alive = true;
  private yaw = 0;
  private pitch = 0;
  private cameraMode: CameraMode = "tps";
  private hitTimerSec = 0;
  private reloadTimerSec = 0;
  private shootTimerSec = 0;
  private landTimerSec = 0;
  private wasGrounded = true;

  constructor(
    initialPos: Vec3 = { x: 0, y: 0, z: 0 },
    config: Partial<CharacterControllerConfig> = {},
  ) {
    this.movement = {
      pos: { ...initialPos },
      vel: { x: 0, y: 0, z: 0 },
      grounded: true,
      isCrouched: false,
      isSprinting: false,
      currentEyeHeight: DEFAULT_MOVEMENT_PARAMS.standEyeHeight,
      slopeAngleRad: 0,
    };
    this.config = { ...DEFAULT_CONTROLLER_CONFIG, ...config };
  }

  triggerShoot(): void {
    if (!this.alive || this.reloadTimerSec > 0) return;
    this.shootTimerSec = this.config.shootPulseDurationSec;
  }

  triggerReload(): void {
    if (!this.alive || this.reloadTimerSec > 0) return;
    this.reloadTimerSec = this.config.reloadDurationSec;
  }

  triggerHit(): void {
    if (!this.alive) return;
    this.hitTimerSec = this.config.hitReactionDurationSec;
  }

  setAlive(alive: boolean): void {
    this.alive = alive;
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  getPosition(): Vec3 {
    return { ...this.movement.pos };
  }

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  step(
    input: InputFrame,
    sampleGroundY: (x: number, z: number) => number,
    obstacles: readonly ObstacleCollider[] = [],
  ): { movement: MovementState; animation: ResolvedCharacterAnimation } {
    const dt = Math.min(0.05, Math.max(0.001, input.dt));
    const prevYaw = this.yaw;
    this.yaw = input.yaw;
    this.pitch = input.pitch;

    const turnRateRadPerSec = (this.yaw - prevYaw) / dt;

    if (this.hitTimerSec > 0) this.hitTimerSec = Math.max(0, this.hitTimerSec - dt);
    if (this.reloadTimerSec > 0) this.reloadTimerSec = Math.max(0, this.reloadTimerSec - dt);
    if (this.shootTimerSec > 0) this.shootTimerSec = Math.max(0, this.shootTimerSec - dt);
    if (this.landTimerSec > 0) this.landTimerSec = Math.max(0, this.landTimerSec - dt);

    if (this.alive) {
      this.movement = stepMovement(this.movement, input, sampleGroundY, DEFAULT_MOVEMENT_PARAMS, obstacles);
    }

    if (!this.wasGrounded && this.movement.grounded) {
      this.landTimerSec = this.config.landDurationSec;
    }
    this.wasGrounded = this.movement.grounded;

    const speed = Math.hypot(this.movement.vel.x, this.movement.vel.z);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // Project world velocity into character-local forward/strafe axes
    const localForwardWorld = this.movement.vel.x * sinY + this.movement.vel.z * cosY;
    const localStrafeWorld = this.movement.vel.x * cosY - this.movement.vel.z * sinY;

    const animation = this.stateMachine.update({
      alive: this.alive,
      hitTimerSec: this.hitTimerSec,
      reloadTimerSec: this.reloadTimerSec,
      shootTimerSec: this.shootTimerSec,
      landTimerSec: this.landTimerSec,
      isAiming: input.isAiming,
      grounded: this.movement.grounded,
      verticalVelocity: this.movement.vel.y,
      isCrouched: this.movement.isCrouched,
      isSprinting: input.sprint,
      localForward: localForwardWorld / this.config.sprintReferenceSpeed,
      localStrafe: localStrafeWorld / this.config.sprintReferenceSpeed,
      speed,
      turnRateRadPerSec,
      cameraMode: this.cameraMode,
    });

    return { movement: { ...this.movement }, animation };
  }
}
