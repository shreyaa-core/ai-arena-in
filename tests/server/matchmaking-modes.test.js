import test from "node:test";
import assert from "node:assert/strict";
import { GAME_MODE_RULES } from "../../server/multiplayer/src/GameModeRules.ts";
import { MatchmakingService } from "../../server/multiplayer/src/MatchmakingService.ts";

test("all 4 game modes respect 10-player cap and correct rules", () => {
  assert.deepEqual(Object.keys(GAME_MODE_RULES), ["solo", "squad", "tdm", "training"]);
  for (const mode of Object.values(GAME_MODE_RULES)) {
    assert.equal(mode.maxPlayers, 10);
  }
  assert.equal(GAME_MODE_RULES.training.competitiveDamage, false);
  assert.equal(GAME_MODE_RULES.squad.maxTeamSize, 5);
  assert.equal(GAME_MODE_RULES.tdm.teamBased, true);
  assert.equal(GAME_MODE_RULES.solo.teamBased, false);
});

test("matchmaking balances 10 players evenly into 5v5 for Team Deathmatch", () => {
  const mm = new MatchmakingService();
  let roomCode = "";
  for (let i = 1; i <= 10; i++) {
    const res = mm.enqueue(`p${i}`, `OP-${i}`, "tdm", `u${i}`, 1000);
    assert.ok(res.assignment);
    roomCode = res.assignment.roomCode;
  }

  const room = mm.getRoom(roomCode);
  assert.ok(room);
  const snap = room.getSnapshot();
  const alpha = snap.players.filter((p) => p.team === "ALPHA").length;
  const bravo = snap.players.filter((p) => p.team === "BRAVO").length;
  assert.equal(alpha, 5);
  assert.equal(bravo, 5);
  assert.equal(mm.startIfReady(roomCode), true);

  const verified = mm.buildVerifiedResult(roomCode);
  assert.ok(verified);
  assert.equal(verified.verifiedByServer, true);
  assert.equal(verified.scoreboard.length, 10);
});

test("matchmaking handles queue leave, disconnect, and timeout", () => {
  const mm = new MatchmakingService(5000);
  const first = mm.enqueue("solo-1", "ONE", "solo", null, 1000);
  assert.ok(first.assignment);
  assert.equal(mm.leaveQueue("solo-1"), false); // already assigned to room
  mm.handleDisconnect("solo-1", 2000);
  const room = mm.getRoom(first.assignment.roomCode);
  assert.equal(room.getSnapshot().players[0].connected, false);

  const pruned = mm.pruneTimedOutTickets(10_000);
  assert.equal(Array.isArray(pruned), true);
});
