/**
 * Places the operator can sit. `faceYaw` is the direction the sitter looks
 * (0 = +z), and `exit` is where they stand up so nobody ends up inside a desk.
 */
export const SEAT_REACH = 1.5;
export const BENCH_SEAT_Y = 0.47;

function makeSeat({ id, label, x, z, faceYaw, seatY, exitDistance }) {
  return {
    id,
    label,
    x,
    z,
    faceYaw,
    seatY,
    exit: { x: x + Math.sin(faceYaw) * exitDistance, z: z + Math.cos(faceYaw) * exitDistance },
  };
}

// Desk chairs face a desk, so the sitter steps out backwards
export const chairSeat = (c) => makeSeat({ ...c, label: "Chair", seatY: 0.5, exitDistance: -0.8 });

// Each bench has two places, left and right of its middle
export const benchSeats = (b) =>
  [-0.45, 0.45].map((side, i) =>
    makeSeat({
      id: `${b.id}-${i + 1}`,
      label: "Bench",
      x: b.x + Math.cos(b.rotY) * side,
      z: b.z - Math.sin(b.rotY) * side,
      faceYaw: b.rotY,
      seatY: BENCH_SEAT_Y,
      exitDistance: 0.85,
    }),
  );

export const ARENA_BENCHES = [
  { id: "bench-spawn-east", x: 6.4, z: 20, rotY: -Math.PI / 2 },
  { id: "bench-spawn-west", x: -6.4, z: 20, rotY: Math.PI / 2 },
  { id: "bench-plaza-east", x: 6.4, z: -11, rotY: -Math.PI / 2 },
  { id: "bench-plaza-west", x: -6.4, z: -13, rotY: Math.PI / 2 },
];

export const ARENA_CHAIRS = [
  { id: "chair-armory-desk", x: -22.6, z: -3.8, faceYaw: -Math.PI / 2 },
  { id: "chair-armory-table", x: -23.6, z: -7.35, faceYaw: Math.PI },
  { id: "chair-bunker-desk", x: 20.4, z: -30.9, faceYaw: Math.PI },
];

export const LOBBY_BENCHES = [{ id: "lobby-bench", x: 3.35, z: -3.1, rotY: -Math.PI / 2 + 0.35 }];
export const LOBBY_CHAIRS = [{ id: "lobby-chair", x: -3.2, z: -0.8, faceYaw: -Math.PI / 2 }];

export const ARENA_SEATS = [...ARENA_BENCHES.flatMap(benchSeats), ...ARENA_CHAIRS.map(chairSeat)];
export const LOBBY_SEATS = [...LOBBY_BENCHES.flatMap(benchSeats), ...LOBBY_CHAIRS.map(chairSeat)];

export function findNearestSeat(pos, seats, reach = SEAT_REACH) {
  let best = null;
  let bestDist = reach;
  for (const seat of seats) {
    const d = Math.hypot(pos.x - seat.x, pos.z - seat.z);
    if (d < bestDist) {
      bestDist = d;
      best = seat;
    }
  }
  return best;
}
