import { memo, useMemo } from "react";
import { getSharedMaterialLibrary } from "../scene/materialLibrary.ts";

/**
 * Non-destructive NEON DISTRICT architectural overlay designed to blend
 * seamlessly with the full WorldEnvironment battlefield:
 * - Zero floor/collider replacement (keeps every building, road, bridge, car & tree intact)
 * - Zero spawn blockage or floating road bars
 * - Adds futuristic skyline towers outside the perimeter walls
 * - Adds grounded corner beacon pylons & subtle neon district accents
 */
const SKYLINE_TOWERS: readonly {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  accent: "yellow" | "purple" | "blue";
}[] = [
  // Far North skyline
  { x: -64, z: -102, w: 20, d: 14, h: 44, accent: "purple" },
  { x: -30, z: -108, w: 18, d: 12, h: 34, accent: "blue" },
  { x: 4, z: -104, w: 24, d: 16, h: 52, accent: "yellow" },
  { x: 38, z: -108, w: 18, d: 12, h: 38, accent: "purple" },
  { x: 68, z: -102, w: 20, d: 14, h: 42, accent: "blue" },
  // Far South skyline (behind the bridge — adds huge depth!)
  { x: -60, z: 102, w: 20, d: 14, h: 40, accent: "blue" },
  { x: -24, z: 108, w: 18, d: 14, h: 48, accent: "yellow" },
  { x: 18, z: 106, w: 22, d: 14, h: 36, accent: "purple" },
  { x: 58, z: 102, w: 20, d: 14, h: 44, accent: "yellow" },
  // Far West & East flanks
  { x: -104, z: -32, w: 14, d: 20, h: 38, accent: "purple" },
  { x: -106, z: 26, w: 14, d: 22, h: 46, accent: "blue" },
  { x: 104, z: -28, w: 14, d: 20, h: 42, accent: "yellow" },
  { x: 106, z: 30, w: 14, d: 20, h: 36, accent: "purple" },
];

const CORNER_BEACONS: readonly {
  x: number;
  z: number;
  accent: "yellow" | "purple" | "blue";
}[] = [
  { x: -38, z: -38, accent: "purple" },
  { x: 38, z: -38, accent: "blue" },
  { x: -38, z: 38, accent: "blue" },
  { x: 38, z: 38, accent: "yellow" },
];

export const NeonDistrictOverlay = memo(function NeonDistrictOverlay() {
  const materials = useMemo(() => getSharedMaterialLibrary(), []);

  const pickAccent = (kind: "yellow" | "purple" | "blue") =>
    kind === "yellow"
      ? materials.neonYellow
      : kind === "purple"
        ? materials.neonPurple
        : materials.neonBlue;

  return (
    <group name="neon-district-mixed-overlay">
      {/* Distant futuristic skyline framing the entire horizon */}
      {SKYLINE_TOWERS.map((tw, idx) => (
        <group key={`sky-${idx}`} position={[tw.x, 0, tw.z]}>
          <mesh position={[0, tw.h / 2, 0]} material={materials.gunmetal}>
            <boxGeometry args={[tw.w, tw.h, tw.d]} />
          </mesh>
          <mesh position={[0, tw.h - 3.5, 0]} material={pickAccent(tw.accent)}>
            <boxGeometry args={[tw.w + 0.35, 0.55, tw.d + 0.35]} />
          </mesh>
          <mesh position={[0, tw.h * 0.55, 0]} material={pickAccent(tw.accent)}>
            <boxGeometry args={[tw.w + 0.2, 0.28, tw.d + 0.2]} />
          </mesh>
        </group>
      ))}

      {/* Grounded tactical sector beacon pylons at the 4 outer corners */}
      {CORNER_BEACONS.map((b, idx) => (
        <group key={`beacon-${idx}`} position={[b.x, 0, b.z]}>
          {/* Solid concrete plinth seated flush on y=0 */}
          <mesh position={[0, 0.45, 0]} material={materials.concrete} receiveShadow>
            <boxGeometry args={[2.2, 0.9, 2.2]} />
          </mesh>
          {/* Steel mast */}
          <mesh position={[0, 5.2, 0]} material={materials.gunmetal} castShadow>
            <boxGeometry args={[0.55, 9.5, 0.55]} />
          </mesh>
          {/* Restrained neon district crown */}
          <mesh position={[0, 9.4, 0]} material={pickAccent(b.accent)}>
            <boxGeometry args={[0.9, 1.1, 0.9]} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
