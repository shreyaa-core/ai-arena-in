export const BUILD_GRID_SIZE = 9; // -4..4
export const BUILD_HALF = Math.floor(BUILD_GRID_SIZE / 2); // 4
export const BUILD_MAX_LEVELS = 4; // y = 0..3

export const BUILD_CATEGORIES = [
  { id: "structure", label: "Structure" },
  { id: "openings", label: "Doors/Win" },
  { id: "roof", label: "Roof" },
  { id: "decor", label: "Decor" },
];

export const BUILD_COLORS = [
  { id: "brick", name: "Brick", hex: "#B4533A" },
  { id: "cream", name: "Cream", hex: "#E6D9C6" },
  { id: "olive", name: "Olive", hex: "#55614A" },
  { id: "slate", name: "Slate", hex: "#475569" },
  { id: "navy", name: "Navy", hex: "#243347" },
  { id: "wood", name: "Wood", hex: "#8B5E3C" },
  { id: "gold", name: "Gold", hex: "#D99B26" },
  { id: "charcoal", name: "Dark", hex: "#272F3A" },
  { id: "terracotta", name: "Clay", hex: "#9A3F2B" },
  { id: "glass", name: "Sky Glass", hex: "#7DD3FC" },
];

export const BUILD_PIECES = [
  // Structure
  { id: "floor", name: "Floor Tile", category: "structure", cost: 10, defaultColor: "#64748B", desc: "Flat base or upper floor slab." },
  { id: "wall", name: "Solid Block", category: "structure", cost: 20, defaultColor: "#B4533A", desc: "Full wall block for your house." },
  { id: "pillar", name: "Pillar", category: "structure", cost: 15, defaultColor: "#E6D9C6", desc: "Tall corner support column." },
  { id: "stairs", name: "Stairs", category: "structure", cost: 25, defaultColor: "#8B5E3C", desc: "Stepped ramp between floors." },
  // Openings
  { id: "door", name: "Door Block", category: "openings", cost: 25, defaultColor: "#5C4033", desc: "Entry doorway with frame." },
  { id: "window", name: "Window Wall", category: "openings", cost: 25, defaultColor: "#7DD3FC", desc: "Wall with glowing glass pane." },
  { id: "glass", name: "Glass Cube", category: "openings", cost: 30, defaultColor: "#7DD3FC", desc: "Transparent modern glass wall." },
  // Roof
  { id: "roof-flat", name: "Flat Roof", category: "roof", cost: 15, defaultColor: "#334155", desc: "Clean flat rooftop slab." },
  { id: "roof-slope", name: "Pitched Roof", category: "roof", cost: 25, defaultColor: "#9A3F2B", desc: "Sloped triangular roof block." },
  { id: "solar", name: "Solar Panel", category: "roof", cost: 40, defaultColor: "#0F2C59", desc: "Rooftop energy panel." },
  // Decor / Yard
  { id: "lamp", name: "Street Lamp", category: "decor", cost: 30, defaultColor: "#F2A900", desc: "Glowing warm yard lamp." },
  { id: "tree", name: "Pine Tree", category: "decor", cost: 25, defaultColor: "#2D5A27", desc: "Evergreen tree for your yard." },
  { id: "fence", name: "Fence", category: "decor", cost: 15, defaultColor: "#8B5E3C", desc: "Timber yard boundary fence." },
  { id: "crate", name: "Supply Crate", category: "decor", cost: 20, defaultColor: "#D99B26", desc: "Tactical storage box." },
  { id: "table", name: "Table", category: "decor", cost: 20, defaultColor: "#8B5E3C", desc: "Wooden table or desk." },
  { id: "bed", name: "Bed", category: "decor", cost: 35, defaultColor: "#B4533A", desc: "Cozy starter bed." },
];

export function getBuildPiece(id) {
  return BUILD_PIECES.find((p) => p.id === id) || BUILD_PIECES[1];
}

// Minimal starter blueprint (3x3 floor pad + tiny front doorway + 2 lamps) so players can expand or erase & redesign freely
export const STARTER_CUSTOM_BLOCKS = [
  { id: "sb-f-1", type: "floor", x: -1, y: 0, z: 0, color: "#64748B" },
  { id: "sb-f-2", type: "floor", x: 0, y: 0, z: 0, color: "#64748B" },
  { id: "sb-f-3", type: "floor", x: 1, y: 0, z: 0, color: "#64748B" },
  { id: "sb-f-4", type: "floor", x: -1, y: 0, z: 1, color: "#64748B" },
  { id: "sb-f-5", type: "floor", x: 0, y: 0, z: 1, color: "#64748B" },
  { id: "sb-f-6", type: "floor", x: 1, y: 0, z: 1, color: "#64748B" },
  { id: "sb-w-1", type: "wall", x: -1, y: 0, z: 0, color: "#B4533A" },
  { id: "sb-w-2", type: "door", x: 0, y: 0, z: 1, color: "#5C4033" },
  { id: "sb-w-3", type: "window", x: 1, y: 0, z: 1, color: "#7DD3FC" },
  { id: "sb-w-4", type: "wall", x: -1, y: 0, z: 1, color: "#B4533A" },
  { id: "sb-w-5", type: "wall", x: 1, y: 0, z: 0, color: "#B4533A" },
  { id: "sb-w-6", type: "window", x: 0, y: 0, z: 0, color: "#7DD3FC" },
  { id: "sb-t-1", type: "tree", x: -3, y: 0, z: 1, color: "#2D5A27" },
  { id: "sb-l-1", type: "lamp", x: 2, y: 0, z: 2, color: "#F2A900" },
];

export const DEFAULT_HOUSE_STATE = {
  customBlocks: STARTER_CUSTOM_BLOCKS,
};
