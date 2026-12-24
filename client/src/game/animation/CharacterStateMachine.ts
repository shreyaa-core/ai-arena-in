import type { AnimationState, CameraMode } from "../core/types.ts";

/**
 * All 17+ supported locomotion, airborne, combat, and reaction animation states.
 */
export const ALL_ANIMATION_STATES: readonly AnimationState[] = [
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
] as const;

export type UpperBodyLayerState = "none" | "aim" | "shoot" | "reload" | "hit";

export interface CharacterAnimationInputs {
  alive: boolean;
  hitTimerSec: number;
  reloadTimerSec: number;
  shootTimerSec: number;
  landTimerSec: number;
  isAiming: boolean;
  grounded: boolean;
  verticalVelocity: number;
  isCrouched: boolean;
  isSprinting: boolean;
  /** Local-space forward/backward velocity normalized by sprint speed (-1..1). */
  localForward: number;
  /** Local-space left/right velocity normalized by sprint speed (-1..1). */
  localStrafe: number;
  /** Horizontal world speed in m/s. */
  speed: number;
  /** Yaw angular speed in rad/s. */
  turnRateRadPerSec: number;
  cameraMode: CameraMode;
}

export interface LocomotionBlendWeights {
  idle: number;
  walk: number;
  run: number;
  sprint: number;
  walk_backward: number;
  strafe_left: number;
  strafe_right: number;
}

export interface AnimationSyncPacket {
  lowerState: AnimationState;
  upperState: UpperBodyLayerState;
  speedNorm: number;
  forward: number;
  strafe: number;
  isCrouched: boolean;
  cameraMode: CameraMode;
}

export interface ResolvedCharacterAnimation {
  primaryState: AnimationState;
  lowerBodyState: AnimationState;
  upperBodyState: UpperBodyLayerState;
  blendDurationSec: number;
  playbackRate: number;
  weights: LocomotionBlendWeights;
  sync: AnimationSyncPacket;
}

const REFERENCE_CLIP_SPEED_MPS = {
  walk: 3.1,
  run: 6.2,
  sprint: 9.8,
  crouch_walk: 2.6,
  strafe: 4.5,
  backward: 3.8,
} as const;

/**
 * Smooth cross-fade durations (seconds) avoiding abrupt animation snaps.
 */
export function getTransitionDuration(
  from: AnimationState,
  to: AnimationState,
): number {
  if (from === to) return 0.12;
  if (to === "dead") return 0.16;
  if (to === "hit" || to === "shoot") return 0.06;
  if (to === "jump" || to === "land") return 0.09;
  if (to === "fall") return 0.18;
  if (to === "crouch" || to === "crouch_walk") return 0.2;
  if (to === "reload" || to === "aim") return 0.14;
  return 0.22;
}

/**
 * Computes normalized 2D directional locomotion blend-space weights
 * based on local forward/strafe velocity inputs.
 */
export function computeDirectionalBlendSpace(
  localForward: number,
  localStrafe: number,
  speed: number,
  isSprinting: boolean,
): LocomotionBlendWeights {
  const weights: LocomotionBlendWeights = {
    idle: 0,
    walk: 0,
    run: 0,
    sprint: 0,
    walk_backward: 0,
    strafe_left: 0,
    strafe_right: 0,
  };

  if (speed < 0.22) {
    weights.idle = 1;
    return weights;
  }

  const fwd = Math.max(-1, Math.min(1, localForward));
  const str = Math.max(-1, Math.min(1, localStrafe));
  const fwdAbs = Math.abs(fwd);
  const strAbs = Math.abs(str);
  const total = Math.max(0.0001, fwdAbs + strAbs);

  const fwdShare = fwdAbs / total;
  const strShare = strAbs / total;

  if (fwd >= 0) {
    if (isSprinting && speed > 7.4) {
      weights.sprint = fwdShare;
    } else if (speed > 3.8) {
      const t = Math.min(1, (speed - 3.8) / 2.6);
      weights.walk = fwdShare * (1 - t);
      weights.run = fwdShare * t;
    } else {
      weights.walk = fwdShare;
    }
  } else {
    weights.walk_backward = fwdShare;
  }

  if (str < -0.05) {
    weights.strafe_left = strShare;
  } else if (str > 0.05) {
    weights.strafe_right = strShare;
  }

  const sum =
    weights.idle +
    weights.walk +
    weights.run +
    weights.sprint +
    weights.walk_backward +
    weights.strafe_left +
    weights.strafe_right;

  if (sum > 0.0001) {
    weights.walk /= sum;
    weights.run /= sum;
    weights.sprint /= sum;
    weights.walk_backward /= sum;
    weights.strafe_left /= sum;
    weights.strafe_right /= sum;
  }

  return weights;
}

/**
 * Computes anti-foot-sliding playback rate matched to ground speed.
 */
export function computePlaybackRate(state: AnimationState, speed: number): number {
  switch (state) {
    case "walk":
      return Math.max(0.55, Math.min(1.65, speed / REFERENCE_CLIP_SPEED_MPS.walk));
    case "run":
      return Math.max(0.65, Math.min(1.55, speed / REFERENCE_CLIP_SPEED_MPS.run));
    case "sprint":
      return Math.max(0.75, Math.min(1.45, speed / REFERENCE_CLIP_SPEED_MPS.sprint));
    case "crouch_walk":
      return Math.max(0.55, Math.min(1.6, speed / REFERENCE_CLIP_SPEED_MPS.crouch_walk));
    case "walk_backward":
      return Math.max(0.6, Math.min(1.4, speed / REFERENCE_CLIP_SPEED_MPS.backward));
    case "strafe_left":
    case "strafe_right":
      return Math.max(0.6, Math.min(1.45, speed / REFERENCE_CLIP_SPEED_MPS.strafe));
    default:
      return 1.0;
  }
}

/**
 * Hierarchical character animation state machine separating lower-body
 * locomotion from upper-body weapon actions (aim, shoot, reload, hit).
 */
export class CharacterStateMachine {
  private currentPrimary: AnimationState = "idle";
  private currentLower: AnimationState = "idle";
  private currentUpper: UpperBodyLayerState = "none";

  get state(): AnimationState {
    return this.currentPrimary;
  }

  update(inputs: CharacterAnimationInputs): ResolvedCharacterAnimation {
    // 1. Resolve upper-body weapon / combat layer
    let upperBodyState: UpperBodyLayerState = "none";
    if (inputs.alive) {
      if (inputs.hitTimerSec > 0) upperBodyState = "hit";
      else if (inputs.reloadTimerSec > 0) upperBodyState = "reload";
      else if (inputs.shootTimerSec > 0) upperBodyState = "shoot";
      else if (inputs.isAiming) upperBodyState = "aim";
    }

    // 2. Resolve lower-body locomotion layer
    let lowerBodyState: AnimationState = "idle";
    if (!inputs.alive) {
      lowerBodyState = "dead";
    } else if (!inputs.grounded) {
      lowerBodyState = inputs.verticalVelocity > 0.35 ? "jump" : "fall";
    } else if (inputs.landTimerSec > 0) {
      lowerBodyState = "land";
    } else if (inputs.isCrouched) {
      lowerBodyState = inputs.speed > 0.28 ? "crouch_walk" : "crouch";
    } else if (inputs.speed > 0.28) {
      const fwdAbs = Math.abs(inputs.localForward);
      const strAbs = Math.abs(inputs.localStrafe);
      if (inputs.localForward < -0.15 && fwdAbs >= strAbs * 0.8) {
        lowerBodyState = "walk_backward";
      } else if (strAbs > fwdAbs && inputs.localStrafe < -0.15) {
        lowerBodyState = "strafe_left";
      } else if (strAbs > fwdAbs && inputs.localStrafe > 0.15) {
        lowerBodyState = "strafe_right";
      } else if (inputs.isSprinting && inputs.speed > 7.4) {
        lowerBodyState = "sprint";
      } else if (inputs.speed > 3.8) {
        lowerBodyState = "run";
      } else {
        lowerBodyState = "walk";
      }
    } else if (Math.abs(inputs.turnRateRadPerSec) > 0.45) {
      lowerBodyState = "turn";
    }

    // 3. Determine primary semantic state (used for HUD/debug/legacy sync)
    let primaryState: AnimationState = lowerBodyState;
    if (!inputs.alive) {
      primaryState = "dead";
    } else if (upperBodyState === "hit" && inputs.speed < 1.2) {
      primaryState = "hit";
    } else if (upperBodyState === "reload" && inputs.speed < 1.2) {
      primaryState = "reload";
    } else if (upperBodyState === "shoot" && inputs.speed < 1.2) {
      primaryState = "shoot";
    } else if (upperBodyState === "aim" && inputs.speed < 0.35) {
      primaryState = "aim";
    }

    const blendDurationSec = getTransitionDuration(this.currentPrimary, primaryState);
    const playbackRate = computePlaybackRate(lowerBodyState, inputs.speed);
    const weights = computeDirectionalBlendSpace(
      inputs.localForward,
      inputs.localStrafe,
      inputs.speed,
      inputs.isSprinting,
    );

    this.currentPrimary = primaryState;
    this.currentLower = lowerBodyState;
    this.currentUpper = upperBodyState;

    const sync: AnimationSyncPacket = {
      lowerState: this.currentLower,
      upperState: this.currentUpper,
      speedNorm: Number(Math.min(1, inputs.speed / 10.4).toFixed(2)),
      forward: Number(Math.max(-1, Math.min(1, inputs.localForward)).toFixed(2)),
      strafe: Number(Math.max(-1, Math.min(1, inputs.localStrafe)).toFixed(2)),
      isCrouched: inputs.isCrouched,
      cameraMode: inputs.cameraMode,
    };

    return {
      primaryState,
      lowerBodyState,
      upperBodyState,
      blendDurationSec,
      playbackRate,
      weights,
      sync,
    };
  }
}
