import type { CameraMode } from "../core/types.ts";

export interface WeaponMountConfig {
  id: string;
  label: string;
  glbUrl: string;
  scale: number;
  tpsOffset: [number, number, number];
  tpsRotation: [number, number, number];
  fpsOffset: [number, number, number];
  fpsRotation: [number, number, number];
}

/**
 * Verified GLB weapon mount configs pointing to real assets inside
 * client/public/assets/shooter-lib/.
 */
export const WEAPON_MOUNT_CONFIGS: Record<string, WeaponMountConfig> = {
  assault: {
    id: "assault",
    label: "Tactical Assault Rifle",
    glbUrl: "/assets/shooter-lib/q-guns50-assaultrifle-1.glb",
    scale: 0.42,
    tpsOffset: [0.06, 0.14, 0.04],
    tpsRotation: [Math.PI / 2, 0, Math.PI],
    fpsOffset: [0.22, -0.2, -0.45],
    fpsRotation: [0, Math.PI, 0],
  },
  smg: {
    id: "smg",
    label: "Compact SMG",
    glbUrl: "/assets/shooter-lib/q-guns50-submachinegun-1.glb",
    scale: 0.38,
    tpsOffset: [0.05, 0.12, 0.03],
    tpsRotation: [Math.PI / 2, 0, Math.PI],
    fpsOffset: [0.2, -0.18, -0.4],
    fpsRotation: [0, Math.PI, 0],
  },
  sniper: {
    id: "sniper",
    label: "Marksman Sniper Rifle",
    glbUrl: "/assets/shooter-lib/q-guns50-sniperrifle-1.glb",
    scale: 0.48,
    tpsOffset: [0.07, 0.16, 0.05],
    tpsRotation: [Math.PI / 2, 0, Math.PI],
    fpsOffset: [0.24, -0.21, -0.52],
    fpsRotation: [0, Math.PI, 0],
  },
  shotgun: {
    id: "shotgun",
    label: "Breacher Shotgun",
    glbUrl: "/assets/shooter-lib/q-guns50-shotgun-1.glb",
    scale: 0.44,
    tpsOffset: [0.06, 0.14, 0.04],
    tpsRotation: [Math.PI / 2, 0, Math.PI],
    fpsOffset: [0.22, -0.22, -0.44],
    fpsRotation: [0, Math.PI, 0],
  },
  pistol: {
    id: "pistol",
    label: "Tactical Sidearm",
    glbUrl: "/assets/shooter-lib/q-guns50-pistol-1.glb",
    scale: 0.28,
    tpsOffset: [0.04, 0.08, 0.02],
    tpsRotation: [Math.PI / 2, 0, Math.PI],
    fpsOffset: [0.18, -0.18, -0.35],
    fpsRotation: [0, Math.PI, 0],
  },
};

export interface CharacterEquipmentState {
  weaponSlot: keyof typeof WEAPON_MOUNT_CONFIGS;
  armorId: string;
  scopeId: string;
  modelUrl: string;
}

export const DEFAULT_CHARACTER_MODEL_URL = "/assets/models/Soldier.glb";

export const DEFAULT_CHARACTER_EQUIPMENT: CharacterEquipmentState = {
  weaponSlot: "assault",
  armorId: "armor-kavach-std",
  scopeId: "scope-holo-2x",
  modelUrl: DEFAULT_CHARACTER_MODEL_URL,
};

export function resolveWeaponMount(
  slot: string,
  cameraMode: CameraMode = "tps",
): {
  config: WeaponMountConfig;
  offset: [number, number, number];
  rotation: [number, number, number];
} {
  const config = WEAPON_MOUNT_CONFIGS[slot] ?? WEAPON_MOUNT_CONFIGS.assault;
  return {
    config,
    offset: cameraMode === "fps" ? config.fpsOffset : config.tpsOffset,
    rotation: cameraMode === "fps" ? config.fpsRotation : config.tpsRotation,
  };
}
