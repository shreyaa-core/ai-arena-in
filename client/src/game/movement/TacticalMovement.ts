import type { InputFrame, Vec3 } from "../core/types.ts";
import {
  type ObstacleCollider,
  DEFAULT_MOVEMENT_PARAMS,
  resolveObstacleCollisions,
  sampleSlopeAngle,
} from "./index.ts";

export interface TacticalMovementState {
  pos: Vec3;
  vel: Vec3;
  facingYaw: number;
  grounded: boolean;
  coyoteTimerSec: number;
  jumpBufferTimerSec: number;
  sprintBlend: number;
  crouchBlend: number;
  landingCompression: number;
  footstepPhase: number;
  footstepCount: number;
  currentEyeHeight: number;
  slopeAngleRad: number;
  lastImpactSpeed: number;
  weaponBobOffset: { x: number; y: number };
  cameraSubtleDip: number;
}

export interface TacticalMovementStepResult {
  state: TacticalMovementState;
  steppedFoot: boolean;
  landed: boolean;
  jumped: boolean;
}

export function createTacticalMovementState(pos: Vec3 = { x: 0, y: 0, z: 0 }): TacticalMovementState {
  return {
    pos: { ...pos },
    vel: { x: 0, y: 0, z: 0 },
    facingYaw: 0,
    grounded: true,
    coyoteTimerSec: 0,
    jumpBufferTimerSec: 0,
    sprintBlend: 0,
    crouchBlend: 0,
    landingCompression: 0,
    footstepPhase: 0,
    footstepCount: 0,
    currentEyeHeight: DEFAULT_MOVEMENT_PARAMS.standEyeHeight,
    slopeAngleRad: 0,
    lastImpactSpeed: 0,
    weaponBobOffset: { x: 0, y: 0 },
    cameraSubtleDip: 0,
  };
}

/**
 * Shortest-angle yaw interpolation preventing ±π snapping spins.
 */
export function smoothTurnYaw(currentYaw: number, targetYaw: number, rate: number, dt: number): number {
  let diff = targetYaw - currentYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return currentYaw + diff * (1 - Math.exp(-rate * dt));
}

const COYOTE_TIME_SEC = 0.11;
const JUMP_BUFFER_SEC = 0.12;
const STRIDE_METERS = 1.65;

/**
 * High-precision competitive tactical movement step focusing strictly on feel:
 * - Responsive acceleration & crisp deceleration
 * - Smooth sprint & crouch blending (zero instant pops)
 * - Coyote time + jump buffering (zero dropped jumps)
 * - Controlled air movement preserving momentum
 * - Landing compression scaled to impact speed
 * - Distance-synced footstep phase (zero foot sliding)
 * - Subtle weapon run bob & minimal camera dip driven by real physics
 */
export function stepTacticalMovement(
  prev: TacticalMovementState,
  input: InputFrame,
  sampleGroundY: (x: number, z: number) => number,
  obstacles: readonly ObstacleCollider[] = [],
): TacticalMovementStepResult {
  const dt = Math.min(0.05, Math.max(0.001, input.dt));
  const p = DEFAULT_MOVEMENT_PARAMS;

  const mag = Math.hypot(input.moveX, input.moveZ);
  const nx = mag > 1 ? input.moveX / mag : input.moveX;
  const nz = mag > 1 ? input.moveZ / mag : input.moveZ;

  // Smooth crouch transition (0 = standing, 1 = crouched)
  const targetCrouch = input.crouch ? 1 : 0;
  const crouchBlend = prev.crouchBlend + (targetCrouch - prev.crouchBlend) * (1 - Math.exp(-13 * dt));

  // Smooth sprint ramp (blocked while crouched, aiming, or backing up)
  const movingBack = nz < -0.15;
  const wantsSprint = input.sprint && !input.crouch && !input.isAiming && !movingBack && mag > 0.1;
  const targetSprint = wantsSprint ? 1 : 0;
  const sprintRate = wantsSprint ? 8.5 : 11.0;
  const sprintBlend = prev.sprintBlend + (targetSprint - prev.sprintBlend) * (1 - Math.exp(-sprintRate * dt));

  // Directional speed curve (walk → sprint blended smoothly, crouch blended smoothly)
  const standSpeed = p.walkSpeed + (p.sprintSpeed - p.walkSpeed) * sprintBlend;
  let maxSpeed = standSpeed + (p.crouchSpeed - standSpeed) * crouchBlend;
  if (movingBack) maxSpeed *= 0.72;
  else if (Math.abs(nx) > 0.5 && Math.abs(nz) < 0.2) maxSpeed *= 0.9;

  // Camera-relative velocity target
  const fwdX = -Math.sin(input.yaw);
  const fwdZ = -Math.cos(input.yaw);
  const rightX = Math.cos(input.yaw);
  const rightZ = -Math.sin(input.yaw);
  const targetVx = (rightX * nx + fwdX * nz) * maxSpeed;
  const targetVz = (rightZ * nx + fwdZ * nz) * maxSpeed;

  let vx = prev.vel.x;
  let vz = prev.vel.z;
  let vy = prev.vel.y;

  if (prev.grounded) {
    if (mag > 0.01) {
      // Slightly faster response on counter-strafe direction reversal
      const dot = vx * targetVx + vz * targetVz;
      const accelRate = dot < 0 ? 28 : 19;
      const blend = 1 - Math.exp(-accelRate * dt);
      vx += (targetVx - vx) * blend;
      vz += (targetVz - vz) * blend;
    } else {
      const decel = Math.exp(-15.5 * dt);
      vx *= decel;
      vz *= decel;
      if (Math.hypot(vx, vz) < 0.03) {
        vx = 0;
        vz = 0;
      }
    }
  } else {
    // Controlled air steering that preserves momentum
    if (mag > 0.01) {
      const airBlend = 1 - Math.exp(-5.2 * dt);
      vx += (targetVx - vx) * airBlend;
      vz += (targetVz - vz) * airBlend;
    }
  }

  // Coyote time & jump buffering
  const coyoteTimerSec = prev.grounded ? COYOTE_TIME_SEC : Math.max(0, prev.coyoteTimerSec - dt);
  const jumpBufferTimerSec = input.jump
    ? JUMP_BUFFER_SEC
    : Math.max(0, prev.jumpBufferTimerSec - dt);

  let grounded = prev.grounded;
  let jumped = false;
  let nextCoyote = coyoteTimerSec;
  let nextBuffer = jumpBufferTimerSec;

  if (nextBuffer > 0 && nextCoyote > 0 && crouchBlend < 0.65) {
    vy = p.jumpVelocity;
    grounded = false;
    jumped = true;
    nextCoyote = 0;
    nextBuffer = 0;
  } else {
    vy -= p.gravity * dt;
  }

  const candX = Math.max(-p.halfExtent, Math.min(p.halfExtent, prev.pos.x + vx * dt));
  const candZ = Math.max(-p.halfExtent, Math.min(p.halfExtent, prev.pos.z + vz * dt));
  const slopeAngleRad = sampleSlopeAngle(candX, candZ, sampleGroundY);

  let nextX = candX;
  let nextZ = candZ;
  const prevGroundY = sampleGroundY(prev.pos.x, prev.pos.z);
  const candGroundY = sampleGroundY(candX, candZ);
  if (slopeAngleRad > p.maxWalkableSlopeRad && candGroundY > prevGroundY + 0.02) {
    nextX = prev.pos.x;
    nextZ = prev.pos.z;
    vx *= 0.25;
    vz *= 0.25;
  }

  const fallSpeedBeforeLand = -vy;
  let nextY = prev.pos.y + vy * dt;
  const groundY = sampleGroundY(nextX, nextZ);
  let landed = false;

  if (nextY <= groundY) {
    if (!prev.grounded && fallSpeedBeforeLand > 2.2) {
      landed = true;
    }
    nextY = groundY;
    vy = 0;
    grounded = true;
  } else if (prev.grounded && nextY - groundY < 0.26 && vy <= 0) {
    nextY = groundY;
    vy = 0;
    grounded = true;
  } else {
    grounded = false;
  }

  const col = resolveObstacleCollisions(
    { x: nextX, y: nextY, z: nextZ },
    { x: vx, y: vy, z: vz },
    p.playerRadius,
    obstacles,
  );

  // Subtle landing compression dip driven strictly by vertical impact speed
  let landingCompression = prev.landingCompression * Math.exp(-12 * dt);
  let lastImpactSpeed = prev.lastImpactSpeed;
  if (landed) {
    lastImpactSpeed = fallSpeedBeforeLand;
    landingCompression = Math.min(0.24, (fallSpeedBeforeLand / 16) * 0.24);
  }
  if (landingCompression < 0.002) landingCompression = 0;

  // Distance-synced footstep phase (zero foot sliding)
  const horizSpeed = Math.hypot(col.vel.x, col.vel.z);
  const prevStepBucket = Math.floor(prev.footstepPhase);
  let footstepPhase = prev.footstepPhase;
  let footstepCount = prev.footstepCount;
  let steppedFoot = false;
  if (grounded && horizSpeed > 0.35) {
    const strideDist = Math.hypot(col.pos.x - prev.pos.x, col.pos.z - prev.pos.z);
    footstepPhase += strideDist / STRIDE_METERS;
    if (Math.floor(footstepPhase) > prevStepBucket) {
      steppedFoot = true;
      footstepCount += 1;
    }
  }

  // Subtle weapon bob tied directly to actual footstep phase
  const aimDamp = input.isAiming ? 0.22 : 1.0;
  const bobScale = grounded ? Math.min(1, horizSpeed / 7.5) * aimDamp : 0.15;
  const weaponBobOffset = {
    x: Math.sin(footstepPhase * Math.PI) * 0.014 * bobScale,
    y: Math.abs(Math.cos(footstepPhase * Math.PI)) * 0.012 * bobScale - landingCompression * 0.18,
  };

  // Smooth turning toward movement/aim direction
  const facingYaw = smoothTurnYaw(prev.facingYaw, input.yaw, 16, dt);

  const eyeBase = p.standEyeHeight + (p.crouchEyeHeight - p.standEyeHeight) * crouchBlend;
  const currentEyeHeight = eyeBase - landingCompression * 0.65;
  const cameraSubtleDip = -landingCompression * 0.45;

  return {
    state: {
      pos: col.pos,
      vel: col.vel,
      facingYaw,
      grounded,
      coyoteTimerSec: nextCoyote,
      jumpBufferTimerSec: nextBuffer,
      sprintBlend,
      crouchBlend,
      landingCompression,
      footstepPhase,
      footstepCount,
      currentEyeHeight,
      slopeAngleRad,
      lastImpactSpeed,
      weaponBobOffset,
      cameraSubtleDip,
    },
    steppedFoot,
    landed,
    jumped,
  };
}
