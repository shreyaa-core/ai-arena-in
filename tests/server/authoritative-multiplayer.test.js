import test from "node:test";
import assert from "node:assert/strict";
import { RoomManager } from "../../server/multiplayer/src/RoomManager.ts";
import { DEFAULT_MULTIPLAYER_CONFIG } from "../../server/multiplayer/src/ArenaMatchEngine.ts";

test("2-player match: join, start, movement, headshot elimination, respawn, disconnect & reconnect", () => {
  const manager = new RoomManager();
  const room = manager.createRoom("squad");
  assert.equal(room.config.tickRateHz, 30);

  const p1 = room.join("s1", "ALPHA-ONE", "u1", 1000);
  const p2 = room.join("s2", "BRAVO-ONE", "u2", 1000);
  assert.equal(p1.ok, true);
  assert.equal(p2.ok, true);
  assert.equal(room.playerCount, 2);

  const started = room.startMatch();
  assert.equal(started.ok, true);
  assert.equal(room.status, "active");

  // Authoritative movement check
  const mv = room.handleInput("s1", 1, { x: p1.player.pos.x + 1, y: 0, z: p1.player.pos.z }, 0, 0, 1200);
  assert.equal(mv.accepted, true);

  // Speed hack rejected
  const hack = room.handleInput("s1", 2, { x: 80, y: 0, z: 80 }, 0, 0, 1250);
  assert.equal(hack.accepted, false);
  assert.equal(hack.reason, "speed_exceeded");

  // Equip sniper & land authoritative headshot on s2
  assert.equal(room.switchWeapon("s1", "sniper", 2000), true);
  const targetPos = p2.player.pos;
  const shot = room.handleShot(
    "s1",
    "sniper",
    { x: targetPos.x, y: targetPos.y + 1.62, z: targetPos.z + 10 },
    { x: 0, y: 0, z: -1 },
    3000,
  );
  assert.equal(shot.accepted, true);
  assert.equal(shot.hit, true);
  assert.equal(shot.hitZone, "head");
  assert.equal(shot.eliminated, true);

  const snapAfterKill = room.getSnapshot();
  const s1Snap = snapAfterKill.players.find((x) => x.sessionId === "s1");
  const s2Snap = snapAfterKill.players.find((x) => x.sessionId === "s2");
  assert.equal(s1Snap.kills, 1);
  assert.equal(s2Snap.alive, false);
  assert.equal(s2Snap.deaths, 1);

  // Disconnect & reconnect within grace period
  room.handleDisconnect("s2", 4000);
  assert.equal(room.reconnect("s2", 8000), true);

  // Advance simulation past respawn timer (3.0s)
  for (let i = 0; i < 40; i++) room.step(0.1, 8000 + i * 100);
  assert.equal(room.getSnapshot().players.find((x) => x.sessionId === "s2").alive, true);
});

test("5-player concurrent match simulation at 30 Hz", () => {
  const manager = new RoomManager();
  const room = manager.createRoom("solo-survival");
  for (let i = 1; i <= 5; i++) {
    assert.equal(room.join(`p${i}`, `OP-${i}`, null, 1000).ok, true);
  }
  assert.equal(room.startMatch().ok, true);
  assert.equal(room.playerCount, 5);

  const dt = 1 / DEFAULT_MULTIPLAYER_CONFIG.tickRateHz;
  for (let t = 0; t < 30; t++) {
    const now = 2000 + t * 33;
    for (let i = 1; i <= 5; i++) {
      const p = room.getSnapshot().players.find((x) => x.sessionId === `p${i}`);
      room.handleInput(`p${i}`, t + 1, { x: p.pos.x + 0.1, y: p.pos.y, z: p.pos.z }, 0, 0, now);
    }
    room.step(dt, now);
  }
  assert.equal(room.tick, 30);
  assert.equal(room.getSnapshot().players.length, 5);
});

test("10-player capacity enforcement, 11th rejected, rate limit & room listing", () => {
  const manager = new RoomManager();
  const room = manager.createRoom("squad");
  for (let i = 1; i <= 10; i++) {
    const res = room.join(`player-${i}`, `Agent-${i}`, null, 1000);
    assert.equal(res.ok, true);
  }
  assert.equal(room.playerCount, 10);

  // 11th player MUST be rejected
  const eleventh = room.join("player-11", "Overflow", null, 1000);
  assert.equal(eleventh.ok, false);

  assert.equal(manager.listRooms().length, 1);
  assert.equal(manager.listRooms()[0].maxPlayers, 10);
  assert.equal(manager.listRooms()[0].playerCount, 10);

  // Start & verify rate limiting blocks flood (>60 msg/s)
  assert.equal(room.startMatch().ok, true);
  let rateLimitedCount = 0;
  for (let seq = 1; seq <= 75; seq++) {
    const res = room.handleInput("player-1", seq, { x: -34, y: 0, z: 32 }, 0, 0, 5000);
    if (res.reason === "rate_limited") rateLimitedCount += 1;
  }
  assert.ok(rateLimitedCount > 0);
});
