import { memo, useMemo } from "react";
import {
  getConcretePanelTexture,
  getRoofShingleTexture,
  getTintableMasonryTexture,
  getWoodPlankTexture,
} from "./textures3d.js";
import { LushTrees } from "./LushTrees.jsx";

const UNIT = 1.0;
const DEFAULT_TREE_HEX = "#2D5A27";

function YardTree({ color }) {
  const items = useMemo(
    () => [{ x: 0, z: 0, height: 1.75, species: "pine", tint: color && color !== DEFAULT_TREE_HEX ? color : null }],
    [color],
  );
  return <LushTrees items={items} variants={1} />;
}

/**
 * Renders a single player-placed modular block (floor, wall, pillar, stairs,
 * door, window, glass, flat/pitched roof, solar, lamp, tree, fence, crate,
 * table, or bed) at grid coordinates (x, y, z) with custom paint color.
 */
export const BuildBlockMesh = memo(function BuildBlockMesh({
  block,
  ghost = false,
  onClick,
  onPointerOver,
  onPointerOut,
}) {
  const masonry = useMemo(() => getTintableMasonryTexture(1, 1), []);
  const shingle = useMemo(() => getRoofShingleTexture(2, 2), []);
  const woodTex = useMemo(() => getWoodPlankTexture(1, 1), []);
  const paverTex = useMemo(() => getConcretePanelTexture(1, 1), []);

  const { type, x, y, z, color } = block;
  const opacity = ghost ? 0.52 : 1;
  const transparent = ghost || type === "glass";
  const isWood = type === "stairs" || type === "fence" || type === "table" || type === "door";
  const isRoof = type === "roof-flat" || type === "roof-slope";
  const isFloor = type === "floor";
  const isMasonry = type === "wall" || type === "pillar";
  const surfaceMap = isWood
    ? woodTex
    : isRoof
      ? shingle.map
      : isFloor
        ? paverTex
        : isMasonry
          ? masonry.map
          : null;
  const surfaceBump = isRoof ? shingle.bumpMap : isMasonry ? masonry.bumpMap : null;

  const baseMat = {
    color,
    map: ghost ? null : surfaceMap,
    bumpMap: ghost ? null : surfaceBump,
    bumpScale: isMasonry ? 0.04 : isRoof ? 0.05 : 0,
    opacity: ghost ? 0.5 : type === "glass" ? 0.45 : 1,
    transparent,
    roughness: type === "glass" || type === "solar" ? 0.14 : isWood ? 0.84 : isMasonry ? 0.86 : 0.72,
    metalness: type === "solar" ? 0.78 : type === "glass" ? 0.4 : 0.06,
  };

  const eventProps = ghost
    ? {}
    : {
        onClick: (e) => {
          if (!onClick) return;
          e.stopPropagation();
          onClick(block, e);
        },
        onPointerOver: (e) => {
          if (!onPointerOver) return;
          e.stopPropagation();
          onPointerOver(block, e);
        },
        onPointerOut: (e) => {
          if (!onPointerOut) return;
          e.stopPropagation();
          onPointerOut(block, e);
        },
      };

  return (
    <group position={[x * UNIT, y * UNIT, z * UNIT]} {...eventProps}>
      {type === "floor" && (
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <boxGeometry args={[1, 0.1, 1]} />
          <meshStandardMaterial {...baseMat} />
        </mesh>
      )}

      {type === "wall" && (
        <mesh position={[0, 0.5, 0]} castShadow={!ghost} receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial {...baseMat} />
        </mesh>
      )}

      {type === "glass" && (
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[0.96, 0.96, 0.96]} />
          <meshStandardMaterial {...baseMat} emissive="#0284C7" emissiveIntensity={ghost ? 0 : 0.14} />
        </mesh>
      )}

      {type === "pillar" && (
        <mesh position={[0, 0.5, 0]} castShadow={!ghost}>
          <boxGeometry args={[0.38, 1, 0.38]} />
          <meshStandardMaterial {...baseMat} />
        </mesh>
      )}

      {type === "stairs" && (
        <>
          <mesh position={[0, 0.16, 0.32]} castShadow={!ghost}>
            <boxGeometry args={[0.96, 0.32, 0.36]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 0.33, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.96, 0.66, 0.36]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 0.5, -0.32]} castShadow={!ghost}>
            <boxGeometry args={[0.96, 1.0, 0.36]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
        </>
      )}

      {type === "door" && (
        <>
          <mesh position={[-0.36, 0.5, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.28, 1, 1]} />
            <meshStandardMaterial color="#334155" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0.36, 0.5, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.28, 1, 1]} />
            <meshStandardMaterial color="#334155" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.88, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.5, 0.24, 1]} />
            <meshStandardMaterial color="#334155" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[0.46, 0.8, 0.14]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
        </>
      )}

      {type === "window" && (
        <>
          <mesh position={[0, 0.16, 0]} castShadow={!ghost}>
            <boxGeometry args={[1, 0.32, 1]} />
            <meshStandardMaterial color="#475569" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.86, 0]} castShadow={!ghost}>
            <boxGeometry args={[1, 0.28, 1]} />
            <meshStandardMaterial color="#475569" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[-0.38, 0.52, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.24, 0.44, 1]} />
            <meshStandardMaterial color="#475569" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0.38, 0.52, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.24, 0.44, 1]} />
            <meshStandardMaterial color="#475569" opacity={opacity} transparent={ghost} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[0.56, 0.44, 0.18]} />
            <meshStandardMaterial
              color={color}
              opacity={ghost ? 0.4 : 0.72}
              transparent
              emissive="#F59E0B"
              emissiveIntensity={ghost ? 0 : 0.35}
              roughness={0.18}
            />
          </mesh>
        </>
      )}

      {type === "roof-flat" && (
        <mesh position={[0, 0.9, 0]} castShadow={!ghost} receiveShadow>
          <boxGeometry args={[1.06, 0.2, 1.06]} />
          <meshStandardMaterial {...baseMat} />
        </mesh>
      )}

      {type === "roof-slope" && (
        <mesh position={[0, 0.48, 0]} rotation={[0, Math.PI / 4, 0]} castShadow={!ghost}>
          <coneGeometry args={[0.78, 0.96, 4]} />
          <meshStandardMaterial {...baseMat} />
        </mesh>
      )}

      {type === "solar" && (
        <>
          <mesh position={[0, 0.12, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.92, 0.1, 0.92]} />
            <meshStandardMaterial color="#475569" opacity={opacity} transparent={ghost} />
          </mesh>
          <mesh position={[0, 0.3, 0]} rotation={[-0.28, 0, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.88, 0.06, 0.84]} />
            <meshStandardMaterial {...baseMat} emissive="#0284C7" emissiveIntensity={ghost ? 0 : 0.25} />
          </mesh>
        </>
      )}

      {type === "lamp" && (
        <>
          <mesh position={[0, 0.55, 0]} castShadow={!ghost}>
            <cylinderGeometry args={[0.05, 0.07, 1.1, 8]} />
            <meshStandardMaterial color="#1E293B" opacity={opacity} transparent={ghost} metalness={0.6} />
          </mesh>
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[0.3, 0.14, 0.3]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={ghost ? 0.2 : 1.5} opacity={opacity} transparent={ghost} />
          </mesh>
          {!ghost && <pointLight position={[0, 1.15, 0]} intensity={1.8} distance={4.5} decay={2} color="#FDE68A" />}
        </>
      )}

      {type === "tree" && !ghost && <YardTree color={block.color} />}
      {type === "tree" && ghost && (
        <>
          <mesh position={[0, 0.32, 0]} castShadow={!ghost}>
            <cylinderGeometry args={[0.08, 0.12, 0.64, 7]} />
            <meshStandardMaterial color="#5C3D28" opacity={opacity} transparent={ghost} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.85, 0]} castShadow={!ghost}>
            <coneGeometry args={[0.48, 0.8, 7]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 1.32, 0]} castShadow={!ghost}>
            <coneGeometry args={[0.36, 0.72, 7]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
        </>
      )}

      {type === "fence" && (
        <>
          <mesh position={[-0.4, 0.34, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.1, 0.68, 0.1]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0.4, 0.34, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.1, 0.68, 0.1]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.96, 0.1, 0.06]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <boxGeometry args={[0.96, 0.1, 0.06]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
        </>
      )}

      {type === "crate" && (
        <>
          <mesh position={[0, 0.3, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.68, 0.6, 0.68]} />
            <meshStandardMaterial color="#4A5542" opacity={opacity} transparent={ghost} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[0.72, 0.12, 0.72]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
        </>
      )}

      {type === "table" && (
        <>
          <mesh position={[0, 0.52, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.88, 0.08, 0.64]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          {[[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.26, lz]}>
              <boxGeometry args={[0.07, 0.52, 0.07]} />
              <meshStandardMaterial {...baseMat} />
            </mesh>
          ))}
        </>
      )}

      {type === "bed" && (
        <>
          <mesh position={[0, 0.18, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.76, 0.24, 0.96]} />
            <meshStandardMaterial color="#5C4033" opacity={opacity} transparent={ghost} />
          </mesh>
          <mesh position={[0, 0.34, 0.04]} castShadow={!ghost}>
            <boxGeometry args={[0.7, 0.14, 0.86]} />
            <meshStandardMaterial {...baseMat} />
          </mesh>
          <mesh position={[0, 0.42, -0.28]}>
            <boxGeometry args={[0.56, 0.12, 0.22]} />
            <meshStandardMaterial color="#F8FAFC" opacity={opacity} transparent={ghost} />
          </mesh>
        </>
      )}
    </group>
  );
});

/**
 * Pure Three.js renderer for the player's manually built custom 3D house.
 * Reused identically inside the interactive House Builder and the 3D lobby meadow.
 */
export const HouseModel3D = memo(function HouseModel3D({
  houseState,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  onBlockClick,
  onBlockHover,
  onBlockOut,
}) {
  const blocks = houseState?.customBlocks || [];

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {blocks.map((block) => (
        <BuildBlockMesh
          key={block.id}
          block={block}
          onClick={onBlockClick}
          onPointerOver={onBlockHover}
          onPointerOut={onBlockOut}
        />
      ))}
    </group>
  );
});
