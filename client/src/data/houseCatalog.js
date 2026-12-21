export const HOUSE_SLOTS = [
  { id: "foundation", label: "Foundation" },
  { id: "walls", label: "Walls & Structure" },
  { id: "roof", label: "Roof Style" },
  { id: "theme", label: "Paint & Theme" },
];

export const HOUSE_PARTS = {
  foundation: [
    { id: "fnd-dirt", name: "Gravel Plot", cost: 0, desc: "Starter compacted ground plot." },
    { id: "fnd-concrete", name: "Concrete Slab", cost: 120, desc: "Reinforced patio slab with trim." },
    { id: "fnd-stone", name: "Stone Courtyard", cost: 260, desc: "Paved courtyard with corner steps." },
    { id: "fnd-helipad", name: "Tactical Deck", cost: 450, desc: "Armored deck with glowing amber ring." },
  ],
  walls: [
    { id: "wall-cottage", name: "Starter Cottage", cost: 0, desc: "Compact 1-story brick & timber base." },
    { id: "wall-villa", name: "Modern Villa", cost: 200, desc: "Wide sunlit bungalow with glass windows." },
    { id: "wall-bunker", name: "Steel Bunker", cost: 360, desc: "Heavy reinforced tactical outpost." },
    { id: "wall-haveli", name: "Sandstone Haveli", cost: 580, desc: "Two-story Bharat estate with balcony." },
  ],
  roof: [
    { id: "roof-flat", name: "Flat Slab", cost: 0, desc: "Simple flat concrete rooftop." },
    { id: "roof-gable", name: "Red Clay Gable", cost: 140, desc: "Classic pitched terracotta roof." },
    { id: "roof-slate", name: "Tactical Slate", cost: 280, desc: "Modern pitched slate roof with vents." },
    { id: "roof-solar", name: "Solar Terrace", cost: 440, desc: "Rooftop solar array & railing deck." },
  ],
  theme: [
    { id: "thm-olive", name: "Sector Olive", cost: 0, wallHex: "#55614A", trimHex: "#2E353D", roofHex: "#3E4752", accentHex: "#D99B26" },
    { id: "thm-terracotta", name: "Brick & Cream", cost: 90, wallHex: "#B85D3B", trimHex: "#E8DDD0", roofHex: "#6E3526", accentHex: "#F2A900" },
    { id: "thm-gunmetal", name: "Cyber Gunmetal", cost: 180, wallHex: "#3B4654", trimHex: "#1E2633", roofHex: "#222A36", accentHex: "#38BDF8" },
    { id: "thm-bharat", name: "Bharat Gold", cost: 300, wallHex: "#243347", trimHex: "#D99B26", roofHex: "#17202D", accentHex: "#F2A900" },
  ],
};

export const YARD_PROPS = [
  { id: "prop-pine", name: "Pine Tree", cost: 60, desc: "Tall evergreen tree for your yard." },
  { id: "prop-lamp", name: "Solar Lamp", cost: 80, desc: "Warm glowing courtyard street lamp." },
  { id: "prop-crate", name: "Supply Crate", cost: 50, desc: "Tactical amber ammo storage crate." },
  { id: "prop-fence", name: "Yard Fence", cost: 70, desc: "Timber & steel perimeter fence section." },
  { id: "prop-flag", name: "Sector Flag", cost: 110, desc: "High flag pole with glowing beacon." },
  { id: "prop-suv", name: "Tactical SUV", cost: 320, desc: "Parked matte armored 4x4 in driveway." },
];

export const DEFAULT_HOUSE_STATE = {
  equipped: {
    foundation: "fnd-dirt",
    walls: "wall-cottage",
    roof: "roof-flat",
    theme: "thm-olive",
  },
  ownedPartIds: ["fnd-dirt", "wall-cottage", "roof-flat", "thm-olive"],
  yardProps: [
    { instanceId: "starter-pine-1", propId: "prop-pine", x: -4.2, z: 2.2 },
  ],
};

export function getHousePart(slot, id) {
  const list = HOUSE_PARTS[slot] || [];
  return list.find((p) => p.id === id) || list[0];
}

export function getYardProp(propId) {
  return YARD_PROPS.find((p) => p.id === propId) || YARD_PROPS[0];
}

// Predefined yard placement slots around the house so placed items never clip into walls
export const YARD_SLOTS = [
  { x: -4.2, z: 2.2 },
  { x: 4.2, z: 2.2 },
  { x: -4.2, z: -2.2 },
  { x: 4.2, z: -2.2 },
  { x: -2.6, z: 4.3 },
  { x: 2.6, z: 4.3 },
  { x: -4.8, z: 0.0 },
  { x: 4.8, z: 0.0 },
  { x: 0.0, z: 4.8 },
  { x: -2.8, z: -4.2 },
  { x: 2.8, z: -4.2 },
  { x: 0.0, z: -4.6 },
];
