/**
 * Shared 2D minimap & 3D world layout metadata for the six connected Arena zones.
 * Pure JS data module (zero R3F/Rapier imports) so HUD & tests stay fast and decoupled.
 */
export const MAP_ZONES = [
  { id: "plaza", label: "CENTRAL PLAZA", x: 0, z: 0, w: 20, d: 20, color: "rgba(245, 158, 11, 0.22)", border: "#F59E0B" },
  { id: "garage", label: "GARAGE AREA", x: -25, z: 12, w: 14, d: 12, color: "rgba(239, 68, 68, 0.2)", border: "#EF4444" },
  { id: "corridor", label: "CORRIDOR ROUTE", x: -17, z: -18, w: 12, d: 18, color: "rgba(249, 115, 22, 0.18)", border: "#F97316" },
  { id: "rooftop", label: "ROOFTOP SNIPER", x: -25, z: 12, w: 10, d: 8, color: "rgba(56, 189, 248, 0.22)", border: "#38BDF8" },
  { id: "tunnel", label: "TUNNEL B1", x: 20, z: 17, w: 9, d: 18, color: "rgba(14, 165, 233, 0.24)", border: "#38BDF8" },
  { id: "reactor", label: "REACTOR ZONE", x: 34, z: -30, w: 20, d: 22, color: "rgba(34, 211, 238, 0.2)", border: "#22D3EE" },
];
