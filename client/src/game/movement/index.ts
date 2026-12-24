import { GAME_CONSTANTS } from "../core/constants.ts";
import type { InputFrame, Vec3 } from "../core/types.ts";

export interface ObstacleCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface MovementState {
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  isCrouched: boolean;
  isSprinting: boolean;
  currentEyeHeight: number;
  slopeAngleRad: number;
}

export interface MovementParams {
  walkSpeed: number;
  sprintSpeed: number;
  crouchSpeed: number;
  backwardSpeedMultiplier: number;
  jumpVelocity: number;
  gravity: number;
  halfExtent: number;
  playerRadius: number;
  groundAccel: number;
  groundDecel: number;
  groundFriction: number;
  airAccel: number;
  maxWalkableSlopeRad: number;
  standEyeHeight: number;
  crouchEyeHeight: number;
  crouchLerpRate: number;
}

export const DEFAULT_MOVEMENT_PARAMS: MovementParams = {
  walkSpeed: GAME_CONSTANTS.BASE_WALK_SPEED,
  sprintSpeed: GAME_CONSTANTS.SPRINT_SPEED,
  crouchSpeed: GAME_CONSTANTS.CROUCH_SPEED,
  backwardSpeedMultiplier: 0.72,
  jumpVelocity: GAME_CONSTANTS.JUMP_VELOCITY,
  gravity: GAME_CONSTANTS.GRAVITY,
  halfExtent: GAME_CONSTANTS.ARENA_HALF_EXTENT,
  playerRadius: 0.42,
  groundAccel: 22,
  groundDecel: 14,
  groundFriction: 10,
  airAccel: 5.5,
  maxWalkableSlopeRad: (42 * Math.PI) / 180,
  standEyeHeight: 1.62,
  crouchEyeHeight: 1.05,
  crouchLerpRate: 12,
};

/**
 * Resolves horizontal circle-vs-AABB push-out against solid world obstacles
 * so players cannot clip through cover or walls.
 */
export function resolveObstacleCollisions(
  pos: Vec3,
  vel: Vec3,
  radius: number,
  obstacles: readonly ObstacleCollider[],
): { pos: Vec3; vel: Vec3 } {
  let x = pos.x;
  let z = pos.z;
  let vx = vel.x;
  let vz = vel.z;

  for (const box of obstacles) {
    // Allow standing on top of low cover
    if (pos.y >= box.maxY - 0.15) continue;

    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        x += nx * push;
        z += nz * push;
        const vn = vx * nx + vz * nz;
        if (vn < 0) {
          vx -= vn * nx;
          vz -= vn * nz;
        }
      } else {
        // Inside AABB fallback: push out along shallowest axis
        const dLeft = Math.abs(x - box.minX);
        const dRight = Math.abs(box.maxX - x);
        const dBack = Math.abs(z - box.minZ);
        const dFront = Math.abs(box.maxZ - z);
        const minPen = Math.min(dLeft, dRight, dBack, dFront);
        if (minPen === dLeft) {
          x = box.minX - radius;
          vx = Math.min(0, vx);
        } else if (minPen === dRight) {
          x = box.maxX + radius;
          vx = Math.max(0, vx);
        } else if (minPen === dBack) {
          z = box.minZ - radius;
          vz = Math.min(0, vz);
        } else {
          z = box.maxZ + radius;
          vz = Math.max(0, vz);
        }
      }
    }
  }

  return {
    pos: { x, y: pos.y, z },
    vel: { x: vx, y: vel.y, z: vz },
  };
}

/**
 * Estimates local ground slope angle in radians via finite differences.
 */
export function sampleSlopeAngle(
  x: number,
  z: number,
  sampleGroundY: (x: number, z: number) => number,
  step = 0.25,
): number {
  const gx = (sampleGroundY(x + step, z) - sampleGroundY(x - step, z)) / (2 * step);
  const gz = (sampleGroundY(x, z + step) - sampleGroundY(x, z - step)) / (2 * step);
  return Math.atan(Math.hypot(gx, gz));
}

/**
 * Pure delta-time camera-relative movement solver with:
 * - Acceleration, deceleration, ground friction & air control
 * - Sprint restrictions (no sprint while crouched, aiming, or moving backward)
 * - Smooth crouch eye-height interpolation
 * - Ground detection, slope handling & obstacle collision resolution
 */
export function stepMovement(
  state: MovementState,
  input: InputFrame,
  sampleGroundY: (x: number, z: number) => number,
  params: MovementParams = DEFAULT_MOVEMENT_PARAMS,
  obstacles: readonly ObstacleCollider[] = [],
): MovementState {
  const dt = Math.min(GAME_CONSTANTS.MAX_DELTA_SEC, Math.max(0.001, input.dt));

  const mag = Math.hypot(input.moveX, input.moveZ);
  const nx = mag > 1 ? input.moveX / mag : input.moveX;
  const nz = mag > 1 ? input.moveZ / mag : input.moveZ;

  // Sprint restrictions: disallow while crouched, aiming, or moving backward
  const movingBackward = nz < -0.15;
  const canSprint = input.sprint && !input.crouch && !input.isAiming && !movingBackward && mag > 0.1;

  let maxSpeed = input.crouch
    ? params.crouchSpeed
    : canSprint
      ? params.sprintSpeed
      : params.walkSpeed;

  if (movingBackward && !input.crouch) {
    maxSpeed *= params.backwardSpeedMultiplier;
  }

  // Camera-relative basis vectors (forward along -sin(yaw), -cos(yaw))
  const forwardX = -Math.sin(input.yaw);
  const forwardZ = -Math.cos(input.yaw);
  const rightX = Math.cos(input.yaw);
  const rightZ = -Math.sin(input.yaw);

  const targetVx = (rightX * nx + forwardX * nz) * maxSpeed;
  const targetVz = (rightZ * nx + forwardZ * nz) * maxSpeed;

  let vx = state.vel.x;
  let vz = state.vel.z;
  let vy = state.vel.y;

  if (state.grounded) {
    if (mag > 0.01) {
      const accelBlend = 1 - Math.exp(-params.groundAccel * dt);
      vx += (targetVx - vx) * accelBlend;
      vz += (targetVz - vz) * accelBlend;
    } else {
      const frictionDecay = Math.exp(-(params.groundFriction + params.groundDecel * 0.25) * dt);
      vx *= frictionDecay;
      vz *= frictionDecay;
      if (Math.hypot(vx, vz) < 0.04) {
        vx = 0;
        vz = 0;
      }
    }
  } else {
    // Reduced air control while airborne
    const airBlend = 1 - Math.exp(-params.airAccel * dt);
    if (mag > 0.01) {
      vx += (targetVx - vx) * airBlend;
      vz += (targetVz - vz) * airBlend;
    }
  }

  let grounded = state.grounded;
  if (input.jump && grounded && !input.crouch) {
    vy = params.jumpVelocity;
    grounded = false;
  } else {
    vy -= params.gravity * dt;
  }

  const candidateX = Math.max(-params.halfExtent, Math.min(params.halfExtent, state.pos.x + vx * dt));
  const candidateZ = Math.max(-params.halfExtent, Math.min(params.halfExtent, state.pos.z + vz * dt));
  const slopeAngleRad = sampleSlopeAngle(candidateX, candidateZ, sampleGroundY);

  // Dampen climb if slope exceeds walkable limit
  let nextX = candidateX;
  let nextZ = candidateZ;
  const prevGroundY = sampleGroundY(state.pos.x, state.pos.z);
  const candGroundY = sampleGroundY(candidateX, candidateZ);
  if (slopeAngleRad > params.maxWalkableSlopeRad && candGroundY > prevGroundY + 0.02) {
    nextX = state.pos.x;
    nextZ = state.pos.z;
    vx *= 0.25;
    vz *= 0.25;
  }

  let nextY = state.pos.y + vy * dt;
  const resolvedGroundY = sampleGroundY(nextX, nextZ);
  if (nextY <= resolvedGroundY) {
    nextY = resolvedGroundY;
    vy = 0;
    grounded = true;
  } else if (state.grounded && nextY - resolvedGroundY < 0.28 && vy <= 0) {
    // Smooth downhill slope snapping
    nextY = resolvedGroundY;
    vy = 0;
    grounded = true;
  } else {
    grounded = false;
  }

  // Push out against solid obstacle colliders
  const resolved = resolveObstacleCollisions(
    { x: nextX, y: nextY, z: nextZ },
    { x: vx, y: vy, z: vz },
    params.playerRadius,
    obstacles,
  );

  // Smooth crouch eye-height adjustment
  const targetEyeHeight = input.crouch ? params.crouchEyeHeight : params.standEyeHeight;
  const prevEye = typeof state.currentEyeHeight === "number" ? state.currentEyeHeight : params.standEyeHeight;
  const eyeBlend = 1 - Math.exp(-params.crouchLerpRate * dt);
  const currentEyeHeight = prevEye + (targetEyeHeight - prevEye) * eyeBlend;

  return {
    pos: resolved.pos,
    vel: resolved.vel,
    grounded,
    isCrouched: input.crouch,
    isSprinting: canSprint,
    currentEyeHeight,
    slopeAngleRad,
  };
}

export interface PredictedFrame {
  seq: number;
  input: InputFrame;
  predictedPos: Vec3;
}

/**
 * Client-side prediction input buffer decoupled from server snapshots.
 */
export class PredictionBuffer {
  private readonly frames: PredictedFrame[] = [];
  private readonly maxFrames: number;

  constructor(maxFrames = 120) {
    this.maxFrames = maxFrames;
  }

  push(frame: PredictedFrame): void {
    this.frames.push(frame);
    if (this.frames.length > this.maxFrames) {
      this.frames.shift();
    }
  }

  acknowledge(lastProcessedSeq: number): PredictedFrame[] {
    while (this.frames.length > 0 && this.frames[0].seq <= lastProcessedSeq) {
      this.frames.shift();
    }
    return [...this.frames];
  }

  clear(): void {
    this.frames.length = 0;
  }
}

export * from "./TacticalMovement.ts";
