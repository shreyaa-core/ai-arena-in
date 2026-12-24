import { DEFAULT_MULTIPLAYER_CONFIG } from "./ArenaMatchEngine.ts";
import { RoomManager } from "./RoomManager.ts";

/**
 * Standalone 30 Hz Authoritative Multiplayer Server Entrypoint (Colyseus + WebSocket).
 * Run with: `npm install && npm run dev` inside `server/multiplayer/`.
 *
 * Kept separate from the legacy Express/Socket.IO server so both do not compete
 * for authority over the same match state.
 */
const PORT = Number(process.env.MULTIPLAYER_PORT || 2567);
const TICK_MS = Math.round(1000 / DEFAULT_MULTIPLAYER_CONFIG.tickRateHz);

const manager = new RoomManager();
let lastTickMs = Date.now();

const loop = setInterval(() => {
  const now = Date.now();
  const dtSec = (now - lastTickMs) / 1000;
  lastTickMs = now;
  for (const summary of manager.listRooms()) {
    const room = manager.getRoom(summary.roomCode);
    room?.step(dtSec, now);
  }
  manager.removeEmptyRooms();
}, TICK_MS);

console.log(
  `[AI Arena Multiplayer] Ready on port ${PORT} (${DEFAULT_MULTIPLAYER_CONFIG.tickRateHz} Hz tick, max ${DEFAULT_MULTIPLAYER_CONFIG.maxPlayers} players/room).`,
);

process.on("SIGINT", () => {
  clearInterval(loop);
  process.exit(0);
});
