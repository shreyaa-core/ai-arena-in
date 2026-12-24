import { GAME_CONSTANTS } from "../core/constants.ts";
import type { Vec3 } from "../core/types.ts";
import type { PredictionBuffer } from "../movement/index.ts";

export interface ReconciliationResult {
  corrected: boolean;
  position: Vec3;
  errorMeters: number;
  unackedCount: number;
}

/**
 * Reconciles local predicted position against an authoritative server snapshot.
 * If divergence exceeds tolerance, snaps toward server position and reports
 * remaining unacknowledged input frames for replay.
 */
export function reconcileLocalPrediction(
  localPos: Vec3,
  serverPos: Vec3,
  lastProcessedSeq: number,
  predictionBuffer: PredictionBuffer,
  toleranceM = GAME_CONSTANTS.RECONCILE_TOLERANCE_M,
): ReconciliationResult {
  const unacked = predictionBuffer.acknowledge(lastProcessedSeq);
  const errorMeters = Math.hypot(
    serverPos.x - localPos.x,
    serverPos.y - localPos.y,
    serverPos.z - localPos.z,
  );

  if (errorMeters > toleranceM) {
    return {
      corrected: true,
      position: { ...serverPos },
      errorMeters,
      unackedCount: unacked.length,
    };
  }

  return {
    corrected: false,
    position: { ...localPos },
    errorMeters,
    unackedCount: unacked.length,
  };
}
