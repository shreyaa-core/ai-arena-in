/**
 * Shared engine constants & simulation limits.
 */
export const GAME_CONSTANTS = {
  MAX_PLAYERS: 10,
  MIN_PLAYERS_TO_START: 2,
  ARENA_HALF_EXTENT: 88,
  SERVER_TICK_HZ: 20,
  INTERNAL_SIM_HZ: 60,
  MAX_DELTA_SEC: 0.05,
  INTERPOLATION_DELAY_MS: 100,
  RECONCILE_TOLERANCE_M: 0.35,
  DEFAULT_HP: 100,
  DEFAULT_SHIELD: 50,
  SHIELD_ABSORPTION_RATIO: 0.6,
  GRAVITY: 24,
  BASE_WALK_SPEED: 6.2,
  SPRINT_SPEED: 10.4,
  CROUCH_SPEED: 3.4,
  JUMP_VELOCITY: 8.8,
} as const;

export const FEATURE_FLAGS = {
  useColyseus: () => {
    try {
      return String(import.meta.env?.VITE_USE_COLYSEUS ?? "false") === "true";
    } catch {
      return false;
    }
  },
} as const;
