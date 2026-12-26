export const GAME_MODES = [
  {
    id: "solo-survival",
    label: "Solo Survival",
    map: "Ladakh Border Outpost",
    capacity: "Solo vs Hostile Forces",
    description: "Infiltrate the Ladakh forward outpost, eliminate hostiles, loot weapons & supplies, and claim the Golden Kalash.",
    enabled: true,
  },
  {
    id: "training-ground",
    label: "Training Ground",
    map: "Pokhran Combat Range",
    capacity: "Safe Practice",
    description: "Master movement, gun scopes, sprinting, and CQC strikes at Pokhran Range.",
    enabled: true,
  },
  {
    id: "battle-royale",
    label: "AI Battle Royale",
    map: "Siachen Perimeter",
    capacity: "Up to 6 Players (Tested)",
    description: "Outlast rivals inside a shrinking Himalayan perimeter while looting weapons and supply crates.",
    enabled: true,
  },
  {
    id: "squad",
    label: "Squad Mode",
    map: "Garuda Sector Co-op",
    capacity: "2-4 Players Squad",
    description: "Coordinate as Garuda Squad, clear outpost bunkers, and hold strategic sectors.",
    enabled: true,
  },
  {
    id: "ranked",
    label: "Ranked Arena",
    map: "Agni Competitive",
    capacity: "Standardized Difficulty",
    description: "Server-validated standardized difficulty and unified combat XP ranking.",
    enabled: true,
  },
  {
    id: "mission",
    label: "Mission Mode",
    map: "Chakravyuh Operations",
    capacity: "Objective Ops",
    description: "Complete multi-checkpoint Bharat Sector tactical objectives and secure chopper extraction.",
    enabled: true,
  },
];

export const CHARACTER_ARCHETYPES = [
  {
    id: "male-operator",
    name: "Maj. Vikram Rathore",
    shortName: "Vikram",
    gender: "Male",
    role: "Para SF Commando",
    modelUrl: "/assets/models/avatars/arjun_smart.glb",
    defaultTop: "original",
    scale: 1.0,
    basePrimary: "#4A5842",
  },
  {
    id: "female-sentinel",
    name: "Capt. Ananya Nair",
    shortName: "Ananya",
    gender: "Female",
    role: "Garud Strike Sentinel",
    modelUrl: "/assets/models/avatars/priya_casual.glb",
    defaultTop: "original",
    scale: 1.0,
    basePrimary: "#2B3542",
  },
  {
    id: "aisha",
    name: "Aisha",
    shortName: "Aisha",
    gender: "Female",
    role: "Field Medic",
    modelUrl: "/assets/models/avatars/aisha_formal.glb",
    defaultTop: "original",
    scale: 1.0,
    basePrimary: "#334155",
  },
  {
    id: "kenji",
    name: "Kenji",
    shortName: "Kenji",
    gender: "Male",
    role: "Cyber Recon",
    modelUrl: "/assets/models/avatars/kenji_formal.glb",
    defaultTop: "original",
    scale: 1.0,
    basePrimary: "#334155",
  },
  {
    id: "leo",
    name: "Leo",
    shortName: "Leo",
    gender: "Male",
    role: "Heavy Vanguard",
    modelUrl: "/assets/models/avatars/leo_smart.glb",
    defaultTop: "original",
    scale: 1.0,
    basePrimary: "#6B5A46",
  },
];

export const HOSTILE_MODEL_URL = "/assets/models/avatars/carlos_casual.glb";

export const AVATAR_OUTFIT_STYLES = [
  { id: "original", label: "Signature Outfit" },
  { id: "formal", label: "Tactical Suit" },
  { id: "shirt", label: "Field Shirt" },
  { id: "tee", label: "Combat Tee" },
];

export const SKIN_TONES = [
  { id: "natural", label: "Natural", hex: "#FFFFFF" },
  { id: "light", label: "Fair", hex: "#FCE9DB" },
  { id: "warm", label: "Olive", hex: "#F0CEB3" },
  { id: "tan", label: "Bronze", hex: "#D2A07D" },
  { id: "deep", label: "Deep", hex: "#9E6A4C" },
];

export const HAIR_STYLES = [
  { id: "tactical-short", label: "Natural Hair", tint: "#FFFFFF" },
  { id: "raven-tied", label: "Jet Black", tint: "#23272F" },
  { id: "chestnut", label: "Chestnut", tint: "#7C4D30" },
  { id: "ash-buzz", label: "Ash Grey", tint: "#9AA6B5" },
  { id: "copper-fade", label: "Copper", tint: "#A8522E" },
];

export const TROUSER_COLORS = [
  { id: "black", label: "Tactical Black", hex: "#2E3138" },
  { id: "blue", label: "Navy Blue", hex: "#2C3E6B" },
  { id: "olive", label: "Army Olive", hex: "#434E3C" },
  { id: "khaki", label: "Desert Khaki", hex: "#7A6A53" },
];

export const LOBBY_EXPRESSIONS = [
  { id: "confident", label: "Confident" },
  { id: "neutral", label: "Neutral" },
  { id: "smile", label: "Smile" },
  { id: "serious", label: "Serious" },
  { id: "victory", label: "Excited" },
];

export const OUTFIT_CATALOG = [
  {
    id: "outfit-olive-recon",
    name: "Siachen Olive BDUs",
    slot: "outfit",
    tier: 1,
    priceCredits: 0,
    primaryHex: "#4A5842",
    accentHex: "#FF9933",
  },
  {
    id: "outfit-night-ops",
    name: "NSG Black Commando",
    slot: "outfit",
    tier: 2,
    priceCredits: 160,
    primaryHex: "#202630",
    accentHex: "#FF9933",
  },
  {
    id: "outfit-desert-ranger",
    name: "Thar Desert Camo",
    slot: "outfit",
    tier: 2,
    priceCredits: 200,
    primaryHex: "#7A6A53",
    accentHex: "#138808",
  },
];

export const WEAPON_CATALOG = [
  {
    id: "weapon-mk18",
    name: "Tavor TAR-21 (MARCOS)",
    kind: "rifle",
    slot: "primary_weapon",
    tier: 1,
    priceCredits: 0,
    damage: 24,
    fireRateMs: 135,
    magSize: 30,
    reserveMax: 120,
    range: 72,
    spread: 0.025,
    length: 0.68,
    color: "#333A45",
  },
  {
    id: "weapon-m870",
    name: "Trikaal Trench Shotgun",
    kind: "shotgun",
    slot: "primary_weapon",
    tier: 1,
    priceCredits: 0,
    damage: 14,
    pellets: 5,
    fireRateMs: 680,
    magSize: 6,
    reserveMax: 36,
    range: 28,
    spread: 0.085,
    length: 0.78,
    color: "#2C3036",
  },
  {
    id: "weapon-ak74m",
    name: "AK-203 Assault Rifle",
    kind: "rifle",
    slot: "primary_weapon",
    tier: 2,
    priceCredits: 150,
    damage: 32,
    fireRateMs: 165,
    magSize: 30,
    reserveMax: 120,
    range: 84,
    spread: 0.02,
    length: 0.74,
    color: "#3D352B",
  },
  {
    id: "weapon-vector",
    name: "DRDO ASMI 9mm SMG",
    kind: "smg",
    slot: "primary_weapon",
    tier: 2,
    priceCredits: 180,
    damage: 18,
    fireRateMs: 90,
    magSize: 36,
    reserveMax: 144,
    range: 48,
    spread: 0.038,
    length: 0.52,
    color: "#2B303A",
  },
  {
    id: "weapon-m24",
    name: "Vidhwansak M24 Sniper",
    kind: "marksman",
    slot: "primary_weapon",
    tier: 3,
    priceCredits: 320,
    damage: 66,
    fireRateMs: 650,
    magSize: 8,
    reserveMax: 40,
    range: 125,
    spread: 0.006,
    length: 0.92,
    color: "#3F4A3C",
  },
  {
    id: "weapon-p226",
    name: "Glock-19 / P226 Sidearm",
    kind: "pistol",
    slot: "secondary_weapon",
    tier: 1,
    priceCredits: 0,
    damage: 20,
    fireRateMs: 250,
    magSize: 15,
    reserveMax: 60,
    range: 42,
    spread: 0.02,
    length: 0.28,
    color: "#1F242B",
  },
];

export const ARMOR_CATALOG = [
  { id: "armor-kevlar-1", name: "Kavach Standard Vest", slot: "armor", tier: 1, priceCredits: 0, maxShield: 50 },
  { id: "armor-plate-2", name: "Bhabha Kavach Plate Carrier", slot: "armor", tier: 2, priceCredits: 220, maxShield: 85 },
];

export const SCOPE_CATALOG = [
  {
    id: "scope-iron",
    name: "Iron Sights",
    shortLabel: "1.2x",
    zoomLabel: "1.2x IRON SIGHTS",
    slot: "scope",
    tier: 1,
    priceCredits: 0,
    fov: 60,
    spreadFactor: 0.72,
    reticleColor: "#FBBF24",
  },
  {
    id: "scope-reddot",
    name: "Red Dot Reflex (1.5x)",
    shortLabel: "1.5x",
    zoomLabel: "1.5x RED DOT",
    slot: "scope",
    tier: 1,
    priceCredits: 0,
    fov: 52,
    spreadFactor: 0.48,
    reticleColor: "#EF4444",
  },
  {
    id: "scope-holo",
    name: "Tactical Holo (2.0x)",
    shortLabel: "2x",
    zoomLabel: "2.0x HOLO OPTIC",
    slot: "scope",
    tier: 1,
    priceCredits: 0,
    fov: 44,
    spreadFactor: 0.35,
    reticleColor: "#38BDF8",
  },
  {
    id: "scope-acog",
    name: "4x Bharat ACOG",
    shortLabel: "4x",
    zoomLabel: "4.0x ACOG",
    slot: "scope",
    tier: 2,
    priceCredits: 0,
    fov: 34,
    spreadFactor: 0.22,
    reticleColor: "#4ADE80",
  },
  {
    id: "scope-sniper",
    name: "8x Long-Range Optic",
    shortLabel: "8x",
    zoomLabel: "8.0x SNIPER",
    slot: "scope",
    tier: 3,
    priceCredits: 0,
    fov: 22,
    spreadFactor: 0.12,
    reticleColor: "#38BDF8",
  },
];

export function scopeById(id) {
  return SCOPE_CATALOG.find((s) => s.id === id) || SCOPE_CATALOG[2];
}

export const MISSIONS_OPS = [
  {
    id: "op-sector-zero-recon",
    title: "Operation: Sindoor Breach",
    difficulty: "Beginner",
    objectiveSummary: "Unlock 1 Supply Crate, breach the Ladakh Bunker, and extract at the Bharat Chopper Pad.",
    tasksRequired: ["unlock_supply_crate", "enter_restricted_building", "unlock_extraction"],
    rewardXp: 140,
    rewardCredits: 90,
  },
  {
    id: "op-intel-audit",
    title: "Operation: Siachen Telemetry",
    difficulty: "Intermediate",
    objectiveSummary: "Audit the ISRO Mission Terminal, access Intel Dossiers, and eliminate 4 Patrol Hostiles.",
    tasksRequired: ["access_mission_terminal", "access_intel"],
    killsRequired: 4,
    rewardXp: 190,
    rewardCredits: 120,
  },
  {
    id: "op-iron-outpost",
    title: "Operation: Chakravyuh Lockdown",
    difficulty: "Advanced",
    objectiveSummary: "Upgrade Garuda Armory gear, repair Bhabha Kavach, eliminate 6 hostiles, and secure extraction.",
    tasksRequired: ["obtain_equipment", "repair_equipment", "unlock_extraction"],
    killsRequired: 6,
    rewardXp: 260,
    rewardCredits: 165,
  },
];

export function weaponById(id) {
  return WEAPON_CATALOG.find((w) => w.id === id) || WEAPON_CATALOG[0];
}

export function buildMatchArsenal(loadout = {}, unlockedItemIds = []) {
  const primaryId = weaponById(loadout.primaryWeaponId).id;
  const secondaryId = weaponById(loadout.secondaryWeaponId || "weapon-p226").id;
  const altPrimary = WEAPON_CATALOG.find(
    (w) =>
      w.slot === "primary_weapon" &&
      w.id !== primaryId &&
      (w.priceCredits === 0 || unlockedItemIds.includes(w.id)),
  );
  const slots = [primaryId];
  if (altPrimary) slots.push(altPrimary.id);
  if (!slots.includes(secondaryId)) slots.push(secondaryId);
  return slots;
}

export function outfitById(id) {
  return OUTFIT_CATALOG.find((o) => o.id === id) || OUTFIT_CATALOG[0];
}

export function armorById(id) {
  return ARMOR_CATALOG.find((a) => a.id === id) || ARMOR_CATALOG[0];
}

export function archetypeById(id) {
  return CHARACTER_ARCHETYPES.find((c) => c.id === id) || CHARACTER_ARCHETYPES[0];
}
