import type { Vec3 } from "../core/types.ts";
import type { ObstacleCollider } from "../movement/index.ts";

/**
 * Resolves camera pullback against solid obstacle colliders and floor height
 * so the third-person camera never clips behind walls or under terrain.
 */
export function resolveCameraCollision(
  pivot: Vec3,
  desiredPos: Vec3,
  obstacles: readonly ObstacleCollider[] = [],
  sampleGroundY: (x: number, z: number) => number = () => 0,
  padding = 0.28,
): Vec3 {
  const dx = desiredPos.x - pivot.x;
  const dy = desiredPos.y - pivot.y;
  const dz = desiredPos.z - pivot.z;
  const totalDist = Math.hypot(dx, dy, dz);
  if (totalDist < 0.001) return { ...desiredPos };

  const steps = Math.max(6, Math.ceil(totalDist / 0.35));
  let safeFraction = 1;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sx = pivot.x + dx * t;
    const sy = pivot.y + dy * t;
    const sz = pivot.z + dz * t;

    const hitObstacle = obstacles.some(
      (b) =>
        sx >= b.minX - padding &&
        sx <= b.maxX + padding &&
        sz >= b.minZ - padding &&
        sz <= b.maxZ + padding &&
        sy <= b.maxY + padding,
    );

    if (hitObstacle) {
      safeFraction = Math.max(0.18, (i - 1) / steps);
      break;
    }
  }

  const outX = pivot.x + dx * safeFraction;
  const outZ = pivot.z + dz * safeFraction;
  const minY = sampleGroundY(outX, outZ) + padding;
  const outY = Math.max(minY, pivot.y + dy * safeFraction);

  return { x: outX, y: outY, z: outZ };
}
