import crypto from "node:crypto";
import { ArenaMatchEngine, type RoomSummary } from "./ArenaMatchEngine.ts";

/**
 * Colyseus-compatible room registry managing up to 10-player competitive rooms.
 */
export class RoomManager {
  private readonly rooms = new Map<string, ArenaMatchEngine>();

  createRoom(mode = "squad"): ArenaMatchEngine {
    const code = crypto.randomBytes(3).toString("hex").toUpperCase();
    const room = new ArenaMatchEngine(code, mode);
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): ArenaMatchEngine | null {
    return this.rooms.get(code.toUpperCase()) ?? null;
  }

  listRooms(): RoomSummary[] {
    return Array.from(this.rooms.values()).map((r) => r.getSummary());
  }

  removeEmptyRooms(): void {
    for (const [code, room] of this.rooms.entries()) {
      if (room.playerCount === 0) {
        this.rooms.delete(code);
      }
    }
  }
}
