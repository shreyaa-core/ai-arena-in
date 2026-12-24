import type { Vec3State } from "../schemas/index.ts";

export interface SimulationConfig {
  arenaHalfExtent: number;
  maxSpeedMps: number;
  speedToleranceBufferM: number;
  minZoneRadius: number;
  zoneShrinkPerSec: number;
}

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  arenaHalfExtent: 88,
  maxSpeedMps: 14,
  speedToleranceBufferM: 2.5,
  minZoneRadius: 8,
  zoneShrinkPerSec: 0.45,
};

export function clampArenaPosition(
  pos: Vec3State,
  halfExtent = DEFAULT_SIMULATION_CONFIG.arenaHalfExtent,
): Vec3State {
  return {
    x: Math.max(-halfExtent, Math.min(halfExtent, Number(pos.x) || 0)),
    y: Math.max(-5, Math.min(25, Number(pos.y) || 0)),
    z: Math.max(-halfExtent, Math.min(halfExtent, Number(pos.z) || 0)),
  };
}

export function validateMovementStep(
  prevPos: Vec3State,
  nextPos: Vec3State,
  dtSec: number,
  config: SimulationConfig = DEFAULT_SIMULATION_CONFIG,
): { accepted: boolean; position: Vec3State } {
  const clamped = clampArenaPosition(nextPos, config.arenaHalfExtent);
  const safeDt = Math.max(0.02, Math.min(0.25, dtSec));
  const dist = Math.hypot(clamped.x - prevPos.x, clamped.z - prevPos.z);
  const maxAllowed = config.maxSpeedMps * safeDt + config.speedToleranceBufferM;
  if (dist <= maxAllowed) {
    return { accepted: true, position: clamped };
  }
  return { accepted: false, position: prevPos };
}

export function stepSafeZone(
  currentRadius: number,
  dtSec: number,
  config: SimulationConfig = DEFAULT_SIMULATION_CONFIG,
): number {
  return Math.max(config.minZoneRadius, currentRadius - config.zoneShrinkPerSec * dtSec);
}
