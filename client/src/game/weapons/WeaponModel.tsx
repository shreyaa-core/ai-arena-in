import { Suspense, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { WEAPON_CATALOG, type WeaponId } from "./WeaponCatalog.ts";

export interface WeaponModelProps {
  weaponId: WeaponId;
  scale?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}

function WeaponGlbInner({
  weaponId,
  scale = 0.36,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: WeaponModelProps) {
  const spec = WEAPON_CATALOG[weaponId];
  const { scene } = useGLTF(spec.glbUrl);
  const cloned = useMemo(() => scene.clone(true), [scene]);
  return <primitive object={cloned} scale={scale} position={position} rotation={rotation} />;
}

/**
 * Reusable 3D GLB weapon model renderer backed by WeaponCatalog.
 */
export function WeaponModel(props: WeaponModelProps) {
  return (
    <Suspense fallback={null}>
      <WeaponGlbInner {...props} />
    </Suspense>
  );
}
