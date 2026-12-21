import { memo } from "react";
import { getHousePart } from "../data/houseCatalog.js";

function YardPropMesh({ item }) {
  const { propId, x, z } = item;

  if (propId === "prop-pine") {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.55, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.2, 1.1, 7]} />
          <meshStandardMaterial color="#5C3D28" roughness={0.95} />
        </mesh>
        <mesh position={[0, 1.45, 0]} castShadow>
          <coneGeometry args={[0.95, 1.4, 7]} />
          <meshStandardMaterial color="#2D5A27" roughness={0.85} />
        </mesh>
        <mesh position={[0, 2.2, 0]} castShadow>
          <coneGeometry args={[0.7, 1.25, 7]} />
          <meshStandardMaterial color="#387032" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  if (propId === "prop-lamp") {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 1.45, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.09, 2.9, 8]} />
          <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.38, 0.14, 0.38]} />
          <meshStandardMaterial color="#FEF08A" emissive="#F2A900" emissiveIntensity={1.6} />
        </mesh>
        <pointLight position={[0, 2.8, 0]} intensity={2.2} distance={6.5} decay={2} color="#FDE68A" />
      </group>
    );
  }

  if (propId === "prop-crate") {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.85, 0.76, 0.85]} />
          <meshStandardMaterial color="#4A5542" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.4, 0]}>
          <boxGeometry args={[0.9, 0.12, 0.9]} />
          <meshStandardMaterial color="#D99B26" roughness={0.5} />
        </mesh>
      </group>
    );
  }

  if (propId === "prop-fence") {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[-0.75, 0.48, 0]} castShadow>
          <boxGeometry args={[0.14, 0.96, 0.14]} />
          <meshStandardMaterial color="#5C4033" roughness={0.9} />
        </mesh>
        <mesh position={[0.75, 0.48, 0]} castShadow>
          <boxGeometry args={[0.14, 0.96, 0.14]} />
          <meshStandardMaterial color="#5C4033" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[1.6, 0.12, 0.08]} />
          <meshStandardMaterial color="#8B6343" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.38, 0]} castShadow>
          <boxGeometry args={[1.6, 0.12, 0.08]} />
          <meshStandardMaterial color="#8B6343" roughness={0.88} />
        </mesh>
      </group>
    );
  }

  if (propId === "prop-flag") {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 2.0, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.06, 4.0, 8]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0.55, 3.45, 0]} castShadow>
          <boxGeometry args={[1.05, 0.62, 0.04]} />
          <meshStandardMaterial color="#F2A900" emissive="#B45309" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0, 4.06, 0]}>
          <sphereGeometry args={[0.1, 8, 8]} />
          <meshStandardMaterial color="#FDE047" emissive="#F2A900" emissiveIntensity={1.4} />
        </mesh>
      </group>
    );
  }

  if (propId === "prop-suv") {
    return (
      <group position={[x, 0, z]} rotation={[0, 0.2, 0]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.62, 3.1]} />
          <meshStandardMaterial color="#27323F" metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.0, -0.15]} castShadow>
          <boxGeometry args={[1.42, 0.52, 1.85]} />
          <meshStandardMaterial color="#1E293B" metalness={0.55} roughness={0.35} />
        </mesh>
        {[[-0.78, -0.95], [0.78, -0.95], [-0.78, 0.95], [0.78, 0.95]].map(([wx, wz], idx) => (
          <mesh key={idx} position={[wx, 0.28, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.28, 0.28, 0.24, 12]} />
            <meshStandardMaterial color="#0F172A" roughness={0.95} />
          </mesh>
        ))}
      </group>
    );
  }

  return null;
}

/**
 * Pure Three.js modular player house rendered identically in the interactive
 * House Builder preview AND in the live 3D lobby meadow behind the courtyard.
 */
export const HouseModel3D = memo(function HouseModel3D({
  houseState,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) {
  const fndId = houseState?.equipped?.foundation || "fnd-dirt";
  const wallId = houseState?.equipped?.walls || "wall-cottage";
  const roofId = houseState?.equipped?.roof || "roof-flat";
  const theme = getHousePart("theme", houseState?.equipped?.theme || "thm-olive");
  const yardProps = houseState?.yardProps || [];

  const isTwoStory = wallId === "wall-haveli";
  const isVilla = wallId === "wall-villa";
  const isBunker = wallId === "wall-bunker";
  const baseW = isVilla || isTwoStory ? 6.2 : isBunker ? 5.6 : 4.8;
  const baseD = isVilla || isTwoStory ? 4.8 : isBunker ? 4.6 : 4.0;
  const wallH = isTwoStory ? 4.6 : isBunker ? 2.6 : 2.9;
  const fndY = fndId === "fnd-dirt" ? 0.08 : 0.22;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Foundation Plot */}
      <mesh position={[0, fndY * 0.5, 0]} receiveShadow>
        <boxGeometry
          args={[
            fndId === "fnd-helipad" ? 8.2 : fndId === "fnd-stone" ? 7.8 : 7.0,
            fndY,
            fndId === "fnd-helipad" ? 7.0 : fndId === "fnd-stone" ? 6.6 : 6.0,
          ]}
        />
        <meshStandardMaterial
          color={
            fndId === "fnd-helipad"
              ? "#1E2633"
              : fndId === "fnd-stone"
                ? "#78716C"
                : fndId === "fnd-concrete"
                  ? "#64748B"
                  : "#5A4D3E"
          }
          roughness={fndId === "fnd-helipad" ? 0.48 : 0.9}
        />
      </mesh>
      {fndId === "fnd-helipad" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, fndY + 0.01, 2.7]}>
          <ringGeometry args={[0.7, 0.88, 24]} />
          <meshStandardMaterial color="#F2A900" emissive="#D97706" emissiveIntensity={0.9} />
        </mesh>
      )}

      {/* Main Walls & Structure */}
      <group position={[0, fndY, 0]}>
        <mesh position={[0, wallH * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[baseW, wallH, baseD]} />
          <meshStandardMaterial color={theme.wallHex} roughness={isBunker ? 0.55 : 0.82} metalness={isBunker ? 0.45 : 0.05} />
        </mesh>

        {/* Horizontal Trim Band */}
        <mesh position={[0, 0.16, 0]}>
          <boxGeometry args={[baseW + 0.12, 0.32, baseD + 0.12]} />
          <meshStandardMaterial color={theme.trimHex} roughness={0.68} />
        </mesh>
        {isTwoStory && (
          <mesh position={[0, 2.4, 0]}>
            <boxGeometry args={[baseW + 0.25, 0.24, baseD + 0.25]} />
            <meshStandardMaterial color={theme.trimHex} roughness={0.65} />
          </mesh>
        )}

        {/* Front Door & Canopy */}
        <mesh position={[0, 1.05, baseD * 0.5 + 0.03]}>
          <boxGeometry args={[1.15, 2.05, 0.08]} />
          <meshStandardMaterial color="#1E293B" metalness={0.35} roughness={0.45} />
        </mesh>
        <mesh position={[0, 2.22, baseD * 0.5 + 0.38]} castShadow>
          <boxGeometry args={[1.85, 0.14, 0.72]} />
          <meshStandardMaterial color={theme.accentHex} roughness={0.5} />
        </mesh>

        {/* Glowing Warm Windows (Ground Floor) */}
        {[-baseW * 0.32, baseW * 0.32].map((wx, i) => (
          <mesh key={i} position={[wx, 1.45, baseD * 0.5 + 0.04]}>
            <boxGeometry args={[isVilla ? 1.35 : 0.95, 0.95, 0.06]} />
            <meshStandardMaterial color="#BAE6FD" emissive="#F59E0B" emissiveIntensity={0.45} roughness={0.18} metalness={0.5} />
          </mesh>
        ))}

        {/* Second Floor Windows for Haveli */}
        {isTwoStory &&
          [-1.8, 0, 1.8].map((wx, i) => (
            <mesh key={`u-${i}`} position={[wx, 3.45, baseD * 0.5 + 0.04]}>
              <boxGeometry args={[1.05, 0.95, 0.06]} />
              <meshStandardMaterial color="#BAE6FD" emissive="#F59E0B" emissiveIntensity={0.5} roughness={0.18} metalness={0.5} />
            </mesh>
          ))}

        {/* Side Windows */}
        {[-baseW * 0.5 - 0.03, baseW * 0.5 + 0.03].map((sx, i) => (
          <mesh key={`s-${i}`} position={[sx, 1.45, 0]}>
            <boxGeometry args={[0.06, 0.9, 1.3]} />
            <meshStandardMaterial color="#93C5FD" emissive="#F59E0B" emissiveIntensity={0.32} roughness={0.2} />
          </mesh>
        ))}

        {/* Roof Styles */}
        <group position={[0, wallH, 0]}>
          {roofId === "roof-flat" && (
            <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
              <boxGeometry args={[baseW + 0.35, 0.32, baseD + 0.35]} />
              <meshStandardMaterial color={theme.roofHex} roughness={0.78} />
            </mesh>
          )}
          {roofId === "roof-gable" && (
            <mesh position={[0, 0.95, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[baseW * 0.78, 1.9, 4]} />
              <meshStandardMaterial color="#8B3A2B" roughness={0.82} />
            </mesh>
          )}
          {roofId === "roof-slate" && (
            <>
              <mesh position={[0, 0.85, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
                <coneGeometry args={[baseW * 0.8, 1.7, 4]} />
                <meshStandardMaterial color="#273240" roughness={0.62} metalness={0.25} />
              </mesh>
              <mesh position={[baseW * 0.25, 1.1, -0.5]}>
                <boxGeometry args={[0.45, 0.85, 0.45]} />
                <meshStandardMaterial color="#475569" roughness={0.75} />
              </mesh>
            </>
          )}
          {roofId === "roof-solar" && (
            <>
              <mesh position={[0, 0.16, 0]} castShadow>
                <boxGeometry args={[baseW + 0.45, 0.32, baseD + 0.45]} />
                <meshStandardMaterial color={theme.trimHex} roughness={0.6} />
              </mesh>
              {[-1.4, 0, 1.4].map((px, idx) => (
                <mesh key={idx} position={[px, 0.56, 0]} rotation={[-0.25, 0, 0]} castShadow>
                  <boxGeometry args={[1.15, 0.08, 2.2]} />
                  <meshStandardMaterial color="#0F2C59" emissive="#0284C7" emissiveIntensity={0.22} metalness={0.8} roughness={0.2} />
                </mesh>
              ))}
            </>
          )}
        </group>
      </group>

      {/* Placed Yard Props */}
      {yardProps.map((item) => (
        <YardPropMesh key={item.instanceId} item={item} />
      ))}
    </group>
  );
});
