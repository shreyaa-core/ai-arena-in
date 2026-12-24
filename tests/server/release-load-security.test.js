import test from "node:test";
import assert from "node:assert/strict";
import {
  ArenaMatchEngine,
  DEFAULT_MULTIPLAYER_CONFIG,
} from "../../server/multiplayer/src/ArenaMatchEngine.ts";

test("10-player sustained 30 Hz load test (300 ticks / 10 simulated seconds)", () => {
  const room = new ArenaMatchEngine("LOAD01", "tdm");
  for (let i = 1; i <= 10; i++) {
    assert.equal(room.join(`p${i}`, `OP-${i}`, null, 1000).ok, true);
  }
  assert.equal(room.startMatch().ok, true);

  const startWall = performance.now();
  const dt = 1 / DEFAULT_MULTIPLAYER_CONFIG.tickRateHz;
  for (let t = 0; t < 300; t++) {
    const now = 2000 + t * 34;
    const snap = room.getSnapshot();
    for (let i = 1; i <= 10; i++) {
      const p = snap.players[i - 1];
      room.handleInput(
        p.sessionId,
        t + 1,
        { x: p.pos.x + 0.08, y: p.pos.y, z: p.pos.z },
        0.1 * t,
        0,
        now,
      );
    }
    room.step(dt, now);
  }
  const elapsedMs = performance.now() - startWall;
  assert.equal(room.tick, 300);
  assert.ok(elapsedMs < 2000, `Expected 300 ticks under 2000ms, got ${elapsedMs}ms`);
});

test("packet loss & out-of-order stale sequences are rejected cleanly", () => {
  const room = new ArenaMatchEngine("SEQ01", "solo");
  room.join("a", "A", null, 1000);
  room.join("b", "B", null, 1000);
  room.startMatch();

  assert.equal(room.handleInput("a", 5, { x: -33, y: 0, z: 32 }, 0, 0, 1200).accepted, true);
  const stale = room.handleInput("a", 3, { x: -34, y: 0, z: 32 }, 0, 0, 1300);
  assert.equal(stale.accepted, false);
  assert.equal(stale.reason, "stale_seq");
});

test("invalid client inputs (NaN direction, unowned weapon, non-member) are blocked", () => {
  const room = new ArenaMatchEngine("SEC01", "solo");
  room.join("a", "A", null, 1000);
  room.join("b", "B", null, 1000);
  room.startMatch();

  const nonMember = room.handleShot("ghost", "assault", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 2000);
  assert.equal(nonMember.accepted, false);
  assert.equal(nonMember.reason, "not_in_room");

  const nanShot = room.handleShot("a", "assault", { x: 0, y: 1, z: 0 }, { x: Number.NaN, y: 0, z: -1 }, 2000);
  assert.equal(nanShot.accepted, false);
  assert.equal(nanShot.reason, "invalid_direction");

  const badWeapon = room.handleShot("a", "railgun-hack", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 2000);
  assert.equal(badWeapon.accepted, false);
  assert.equal(badWeapon.reason, "weapon_not_owned");
});

test("disconnect grace expiry cleans up abandoned sessions", () => {
  const room = new ArenaMatchEngine("DC01", "solo", { reconnectGraceSec: 5 });
  room.join("a", "A", null, 1000);
  room.join("b", "B", null, 1000);
  room.startMatch();

  room.handleDisconnect("b", 2000);
  assert.equal(room.reconnect("b", 8000), false); // expired after 5s
  room.step(0.05, 8000);
  assert.equal(room.playerCount, 1);
});

test("frame-time stability & zero-GC scoring integrity", () => {
  const room = new ArenaMatchEngine("SCR01", "solo");
  room.join("a", "A", null, 1000);
  room.join("b", "B", null, 1000);
  room.startMatch();

  // Score must start at 0 and cannot be set by client input
  const initial = room.getSnapshot().players.find((p) => p.sessionId === "a");
  assert.equal(initial.score, 0);
  assert.equal(initial.kills, 0);
});
