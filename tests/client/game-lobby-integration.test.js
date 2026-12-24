import { describe, expect, it } from "vitest";
import {
  MATCH_LAUNCH_ORDER,
  executeMatchLaunch,
} from "../../client/src/game/multiplayer/MatchLaunchOrchestrator.ts";
import { GAME_MODE_OPTIONS } from "../../client/src/game/multiplayer/GameModes.ts";

describe("Phase 09 Lobby Integration & 9-Step Play Pipeline", () => {
  it("executes all 9 Play launch steps in exact order for live server match", async () => {
    const seen = [];
    const res = await executeMatchLaunch({
      alias: "VEER-01",
      isAuthenticated: true,
      isBusyInMatch: false,
      mode: "tdm",
      existingRoomCode: null,
      serverConnected: true,
      cameraPreference: "fps",
      graphicsQuality: "high",
      onStep: (s) => seen.push(s),
      onJoinServerRoom: async () => ({ roomCode: "ND9901" }),
    });

    expect(res.ok).toBe(true);
    expect(seen).toEqual([...MATCH_LAUNCH_ORDER]);
    expect(res.matchConfig?.roomCode).toBe("ND9901");
    expect(res.matchConfig?.authority).toBe("server");
    expect(res.matchConfig?.maxPlayers).toBe(10);
    expect(res.matchConfig?.tickRateHz).toBe(30);
    expect(res.matchConfig?.cameraPreference).toBe("fps");
    expect(res.matchConfig?.graphicsQuality).toBe("high");
  });

  it("falls back cleanly to local authority when offline and blocks busy players", async () => {
    const localRes = await executeMatchLaunch({
      alias: "GUEST",
      isAuthenticated: false,
      isBusyInMatch: false,
      mode: "solo",
      existingRoomCode: null,
      serverConnected: false,
      cameraPreference: "tps",
      graphicsQuality: "medium",
    });
    expect(localRes.ok).toBe(true);
    expect(localRes.matchConfig?.authority).toBe("local");

    const busyRes = await executeMatchLaunch({
      alias: "GUEST",
      isAuthenticated: false,
      isBusyInMatch: true,
      mode: "solo",
      existingRoomCode: null,
      serverConnected: false,
      cameraPreference: "tps",
      graphicsQuality: "medium",
    });
    expect(busyRes.ok).toBe(false);
    expect(GAME_MODE_OPTIONS.length).toBe(4);
  });
});
