import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { createApp } from "../../server/app.js";
import { env } from "../../server/config/env.js";
import { signAccessToken } from "../../server/middleware/auth.js";
import { saveCityRound } from "../../server/services/city/cityResults.js";
import { isResultGenuine, makePass, signResult } from "../../server/services/city/signature.js";
import { matchRewards } from "../../server/services/rewards/matchRewards.js";

const SECRET = "a shared secret";
const ASHA = "5b0e7f0e-0000-4000-8000-000000000001";
const BELA = "5b0e7f0e-0000-4000-8000-000000000002";
const ROUND = {
  id: "0d9f3a52-1111-4222-8333-444455556666",
  seconds: 200,
  fighters: 10,
  players: [
    { id: BELA, eliminations: 0, place: 4, seconds: 90 },
    { id: ASHA, eliminations: 3, place: 1, seconds: 200 },
  ],
};

describe("City game signatures", () => {
  // godot/tests/test_player_pass.gd checks the very same texts
  it("writes passes the match server can read", () => {
    const pass = makePass({ id: ASHA, name: "Asha Rây ✨" }, SECRET, 4e12);
    assert.equal(pass, "eyJpZCI6IjViMGU3ZjBlLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMSIsIm5hbWUiOiJBc2hhIFLDonkg4pyoIiwidW50aWwiOjQwMDAwNDMyMDB9.cb50415544bd60ccc061639c4a3547e607386a35b084909e085232d0455cb99a");
  });
  it("agrees with the match server on how results are signed", () => {
    assert.equal(signResult('{"a":1}', SECRET, "1700000000"), "7dc4a2fc9358dd02c179826aeb4cdd3c070eeaa727712088c5282eb490be1939");
  });
  it("only accepts results that are genuine and recent", () => {
    const now = 1700000000000;
    const good = { body: Buffer.from("{}"), time: "1700000000", signature: signResult("{}", SECRET, "1700000000") };
    assert.equal(isResultGenuine(good, SECRET, now), true);
    assert.equal(isResultGenuine(good, SECRET, now + 6 * 60 * 1000), false, "too old");
    assert.equal(isResultGenuine(good, "another", now), false);
    assert.equal(isResultGenuine(good, "", now), false, "sign-in is off");
    assert.equal(isResultGenuine({ ...good, body: Buffer.from("{ }") }, SECRET, now), false, "changed");
    assert.equal(isResultGenuine({ ...good, time: "1700000001" }, SECRET, now), false, "another time");
    assert.equal(isResultGenuine({ body: good.body }, SECRET, now), false, "nothing signed");
  });
});

describe("Saving a city round (mock DB)", () => {
  function mockDb({ users = [ASHA, BELA] } = {}) {
    const state = { matches: new Set(), xp: {}, places: {} };
    const client = {
      async query(sql, p) {
        if (sql.includes("INSERT INTO game_matches")) {
          if (state.matches.has(p[0])) return { rows: [] };
          state.matches.add(p[0]);
          return { rows: [{ id: p[0] }] };
        }
        if (sql.includes("INSERT INTO match_participants")) {
          if (!users.includes(p[1])) return { rows: [] };
          state.places[p[1]] = p[6];
          return { rows: [{ user_id: p[1] }] };
        }
        state.xp[p[0]] = (state.xp[p[0]] || 0) + p[1];
        return { rows: [] };
      },
    };
    return { state, withTransaction: (fn) => fn(client) };
  }

  it("rewards everyone once, however often it is reported", async () => {
    const db = mockDb();
    assert.deepEqual(await saveCityRound(ROUND, db), { saved: 2, repeated: false });
    assert.deepEqual(await saveCityRound(ROUND, db), { saved: 0, repeated: true });
    assert.deepEqual(db.state.xp, { [ASHA]: 3 * 18 + 80, [BELA]: 25 });
    assert.deepEqual(db.state.places, { [ASHA]: 1, [BELA]: 4 });
  });
  it("skips accounts that are gone", async () => {
    const db = mockDb({ users: [BELA] });
    assert.equal((await saveCityRound(ROUND, db)).saved, 1);
    assert.deepEqual(Object.keys(db.state.xp), [BELA]);
  });
  it("gives the same as the other matches did", () => {
    assert.deepEqual(matchRewards({ kills: 2, tasksUnlocked: 1, won: true }), { xpAwarded: 131, creditsAwarded: 75, gameplayScore: 62 });
    assert.deepEqual(matchRewards({ kills: 30, won: true }), { xpAwarded: 350, creditsAwarded: 200, gameplayScore: 100 });
  });
});

describe("City game over HTTP", () => {
  let server;
  let base;
  const before_ = env.cityGameSecret;
  before(async () => {
    server = http.createServer(createApp());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}/api/city`;
  });
  after(async () => {
    env.cityGameSecret = before_;
    await new Promise((resolve) => server.close(resolve));
  });
  const report = (body, secret) => {
    const time = String(Math.floor(Date.now() / 1000));
    return fetch(`${base}/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-City-Time": time, "X-City-Signature": signResult(body, secret, time) },
      body,
    });
  };

  it("gives passes only to those who signed in", async () => {
    env.cityGameSecret = SECRET;
    assert.equal((await fetch(`${base}/pass`, { method: "POST" })).status, 401);
  });
  it("says so when sign-in is off", async () => {
    env.cityGameSecret = "";
    const token = signAccessToken({ id: ASHA, email: "p@example.com" });
    const answer = await fetch(`${base}/pass`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(answer.status, 503);
    assert.equal((await answer.json()).code, "CITY_SIGN_IN_OFF");
    assert.equal((await report(JSON.stringify(ROUND), "")).status, 401, "nor are results taken");
  });
  it("turns away results that nobody signed, or that make no sense", async () => {
    env.cityGameSecret = SECRET;
    assert.equal((await report(JSON.stringify(ROUND), "guess")).status, 401);
    assert.equal((await report(JSON.stringify({ ...ROUND, players: [] }), SECRET)).status, 400);
    assert.equal((await report(JSON.stringify({ ...ROUND, id: "1" }), SECRET)).status, 400);
  });
});
