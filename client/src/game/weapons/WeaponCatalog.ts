export type WeaponId = "assault" | "smg" | "sniper" | "shotgun" | "pistol";

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  slot: 1 | 2 | 3 | 4 | 5;
  glbUrl: string;
  damage: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  pellets: number;
  magazineSize: number;
  initialReserve: number;
  reloadTimeSec: number;
  maxRange: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  recoilPitch: number;
  recoilYaw: number;
  adsFov: number;
  automatic: boolean;
}

export const WEAPON_CATALOG: Record<WeaponId, WeaponDefinition> = {
  assault: {
    id: "assault",
    name: "AK-74M Assault Rifle",
    slot: 1,
    glbUrl: "/assets/shooter-lib/q-guns50-assaultrifle-1.glb",
    damage: 24,
    headshotMultiplier: 1.9,
    fireRateRpm: 600,
    pellets: 1,
    magazineSize: 30,
    initialReserve: 120,
    reloadTimeSec: 1.75,
    maxRange: 140,
    hipSpreadDeg: 3.4,
    adsSpreadDeg: 0.65,
    recoilPitch: 0.028,
    recoilYaw: 0.011,
    adsFov: 46,
    automatic: true,
  },
  smg: {
    id: "smg",
    name: "MP5 Tactical SMG",
    slot: 2,
    glbUrl: "/assets/shooter-lib/q-guns50-submachinegun-1.glb",
    damage: 16,
    headshotMultiplier: 1.75,
    fireRateRpm: 880,
    pellets: 1,
    magazineSize: 36,
    initialReserve: 144,
    reloadTimeSec: 1.45,
    maxRange: 75,
    hipSpreadDeg: 4.1,
    adsSpreadDeg: 1.25,
    recoilPitch: 0.02,
    recoilYaw: 0.014,
    adsFov: 52,
    automatic: true,
  },
  sniper: {
    id: "sniper",
    name: "AWM Marksman Sniper",
    slot: 3,
    glbUrl: "/assets/shooter-lib/q-guns50-sniperrifle-1.glb",
    damage: 78,
    headshotMultiplier: 2.5,
    fireRateRpm: 50,
    pellets: 1,
    magazineSize: 5,
    initialReserve: 25,
    reloadTimeSec: 2.4,
    maxRange: 240,
    hipSpreadDeg: 6.5,
    adsSpreadDeg: 0.12,
    recoilPitch: 0.095,
    recoilYaw: 0.018,
    adsFov: 24,
    automatic: false,
  },
  shotgun: {
    id: "shotgun",
    name: "M870 Breacher Shotgun",
    slot: 4,
    glbUrl: "/assets/shooter-lib/q-guns50-shotgun-1.glb",
    damage: 13,
    headshotMultiplier: 1.6,
    fireRateRpm: 85,
    pellets: 6,
    magazineSize: 8,
    initialReserve: 32,
    reloadTimeSec: 2.1,
    maxRange: 32,
    hipSpreadDeg: 6.8,
    adsSpreadDeg: 4.4,
    recoilPitch: 0.078,
    recoilYaw: 0.022,
    adsFov: 56,
    automatic: false,
  },
  pistol: {
    id: "pistol",
    name: "Glock-19 Tactical Pistol",
    slot: 5,
    glbUrl: "/assets/shooter-lib/q-guns50-pistol-1.glb",
    damage: 19,
    headshotMultiplier: 1.85,
    fireRateRpm: 360,
    pellets: 1,
    magazineSize: 15,
    initialReserve: 60,
    reloadTimeSec: 1.15,
    maxRange: 65,
    hipSpreadDeg: 3.0,
    adsSpreadDeg: 0.9,
    recoilPitch: 0.024,
    recoilYaw: 0.009,
    adsFov: 58,
    automatic: false,
  },
};

export const INITIAL_WEAPON_IDS: readonly WeaponId[] = [
  "assault",
  "smg",
  "sniper",
  "shotgun",
  "pistol",
];
