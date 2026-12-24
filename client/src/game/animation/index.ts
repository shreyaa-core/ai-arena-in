import type { AnimationState } from "../core/types.ts";

export interface AnimationInputs {
  alive: boolean;
  isReloading: boolean;
  isShooting: boolean;
  isAiming: boolean;
  grounded: boolean;
  isCrouched: boolean;
  isSprinting: boolean;
  speed: number;
}

/**
 * Lightweight animation helper kept for simple callers.
 */
export function resolveAnimationState(inputs: AnimationInputs): AnimationState {
  if (!inputs.alive) return "dead";
  if (inputs.isReloading) return "reload";
  if (!inputs.grounded) return "jump";
  if (inputs.isShooting) return "shoot";
  if (inputs.isAiming) return "aim";
  if (inputs.isCrouched) return inputs.speed > 0.35 ? "crouch_walk" : "crouch";
  if (inputs.speed > 7.5 && inputs.isSprinting) return "sprint";
  if (inputs.speed > 3.6) return "run";
  if (inputs.speed > 0.35) return "walk";
  return "idle";
}

export * from "./CharacterStateMachine.ts";
export * from "./CharacterAnimationController.ts";
