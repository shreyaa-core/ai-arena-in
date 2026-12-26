import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Server as SocketServer } from "../../server/node_modules/socket.io/dist/index.js";
import { io as clientIo } from "../../client/node_modules/socket.io-client/build/esm/index.js";
import { registerSocketHandlers } from "../../server/sockets/socketHandler.js";

function emitAck(sock, event, payload = {}) {
  return new Promise((resolve) => {
    sock.emit(event, payload, (res) => resolve(res));
  });
}

function connectClient(baseUrl) {
  return new Promise((resolve, reject) => {
    const s = clientIo(baseUrl, { transports: ["websocket"], forceNew: true });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
}

describe("Multiplayer Room Socket.IO Lifecycle", () => {
  let httpServer;
  let io;
  let baseUrl;
  const openClients = [];

  before(async () => {
    httpServer = http.createServer();
    io = new SocketServer(httpServer, { cors: { origin: "*" } });
    registerSocketHandlers(io);
    await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    for (const c of openClients) {
      if (c.connected) c.disconnect();
    }
    await new Promise((resolve) => io.close(resolve));
    await new Promise((resolve) => httpServer.close(resolve));
  });

  it("supports create, public list, join, ready, chat, config, team switch, kick, start, PvP hit, and host transfer", async () => {
    const host = await connectClient(baseUrl);
    const p2 = await connectClient(baseUrl);
    const p3 = await connectClient(baseUrl);
    openClients.push(host, p2, p3);

    // 1. Host creates a public room
    const created = await emitAck(host, "room:create", {
      alias: "Vikram",
      roomName: "Ladakh Alpha",
      mode: "squad",
      maxPlayers: 4,
      isPrivate: false,
      archetype: "male-operator",
    });
    assert.equal(created.ok, true);
    const code = created.room.code;
    assert.equal(created.room.name, "Ladakh Alpha");
    assert.equal(created.room.hostSocketId, host.id);
    assert.equal(created.room.players[0].ready, true);

    // 2. Public room browser lists it
    const listed = await emitAck(p2, "room:list");
    assert.equal(listed.ok, true);
    assert.ok(listed.rooms.some((r) => r.code === code && r.playerCount === 1 && r.maxPlayers === 4));

    // 3. Player 2 joins by code, toggles ready, switches team, sends chat
    const joined2 = await emitAck(p2, "room:join", {
      code,
      alias: "Aisha",
      archetype: "aisha",
    });
    assert.equal(joined2.ok, true);
    assert.equal(joined2.room.players.length, 2);

    const readyRes = await emitAck(p2, "room:ready", { code, ready: true });
    assert.equal(readyRes.ok, true);
    assert.equal(readyRes.room.players.find((p) => p.socketId === p2.id).ready, true);

    const teamRes = await emitAck(p2, "room:team", { code, squadTeam: "BRAVO" });
    assert.equal(teamRes.ok, true);
    assert.equal(teamRes.room.players.find((p) => p.socketId === p2.id).squadTeam, "BRAVO");

    const chatRes = await emitAck(p2, "room:chat", { code, message: "Moving to ridge!" });
    assert.equal(chatRes.ok, true);
    assert.equal(chatRes.message.message, "Moving to ridge!");

    // 4. Player 3 joins via quick matchmake, then gets kicked by host
    const matched = await emitAck(p3, "room:matchmake", { alias: "Rookie", mode: "squad", archetype: "carlos" });
    assert.equal(matched.ok, true);
    assert.equal(matched.room.code, code);

    const kickedPromise = new Promise((resolve) => p3.once("room:kicked", resolve));
    const kickRes = await emitAck(host, "room:kick", { code, targetSocketId: p3.id });
    assert.equal(kickRes.ok, true);
    assert.equal(kickRes.room.players.length, 2);
    const kickedNotice = await kickedPromise;
    assert.equal(kickedNotice.code, code);

    // 5. Host deploys match -> both host & p2 receive room:started
    const p2Started = new Promise((resolve) => p2.once("room:started", resolve));
    const startRes = await emitAck(host, "room:start", { code });
    assert.equal(startRes.ok, true);
    assert.equal(startRes.room.status, "active");
    const startedPayload = await p2Started;
    assert.equal(startedPayload.status, "active");

    // 6. Position sync + PvP hit validation finishes match when rival eliminated
    const movedPromise = new Promise((resolve) => p2.once("player:moved", resolve));
    host.emit("player:state", {
      code,
      pos: { x: 4, y: 0.4, z: 8 },
      rotY: 1.2,
      animState: "run",
      weaponId: "weapon-m24",
      isAiming: true,
    });
    const moved = await movedPromise;
    assert.equal(moved.socketId, host.id);
    assert.equal(moved.weaponId, "weapon-m24");

    // Deal two 85-dmg hits (170 dmg total clears 50 shield + 100 hp)
    host.emit("player:hit", { code, targetSocketId: p2.id, damage: 85 });
    const finishUpdate = await new Promise((resolve) => {
      const handler = (room) => {
        if (room.status === "finished") {
          host.off("room:update", handler);
          resolve(room);
        }
      };
      host.on("room:update", handler);
      host.emit("player:hit", { code, targetSocketId: p2.id, damage: 85 });
    });
    assert.equal(finishUpdate.status, "finished");
    assert.equal(finishUpdate.players.find((p) => p.socketId === p2.id).alive, false);
    assert.equal(finishUpdate.players.find((p) => p.socketId === host.id).kills, 1);

    // 7. Host leaves -> p2 becomes host cleanly
    const hostTransfer = new Promise((resolve) => {
      const handler = (room) => {
        if (room.hostSocketId === p2.id && room.players.length === 1) {
          p2.off("room:update", handler);
          resolve(room);
        }
      };
      p2.on("room:update", handler);
    });
    await emitAck(host, "room:leave", { code });
    const transferred = await hostTransfer;
    assert.equal(transferred.hostSocketId, p2.id);
    assert.equal(transferred.players.length, 1);
  });

  it("heals a hurt player by a fixed amount and ignores rapid repeats", async () => {
    const host = await connectClient(baseUrl);
    const rival = await connectClient(baseUrl);
    openClients.push(host, rival);
    const { room } = await emitAck(host, "room:create", { alias: "Medic", mode: "solo", maxPlayers: 4 });
    const code = room.code;
    await emitAck(rival, "room:join", { code, alias: "Rival" });
    await emitAck(rival, "room:ready", { code, ready: true });
    assert.equal((await emitAck(host, "room:start", { code })).ok, true);

    const nextUpdate = () => new Promise((resolve) => host.once("room:update", resolve));
    const vitals = (r) => {
      const { hp, shield } = r.players.find((p) => p.socketId === host.id);
      return { hp, shield };
    };

    let update = nextUpdate();
    rival.emit("player:hit", { code, targetSocketId: host.id, damage: 80 });
    assert.deepEqual(vitals(await update), { hp: 68, shield: 2 });

    update = nextUpdate();
    host.emit("player:heal", { code });
    host.emit("player:heal", { code });
    assert.deepEqual(vitals(await update), { hp: 100, shield: 37 });

    // Had the repeat been accepted, shield would have been full (50) before this last scratch
    await emitAck(host, "room:list");
    update = nextUpdate();
    rival.emit("player:hit", { code, targetSocketId: host.id, damage: 1 });
    assert.deepEqual(vitals(await update), { hp: 100, shield: 36 });
  });
});
