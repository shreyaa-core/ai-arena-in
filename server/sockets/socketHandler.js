import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { env } from "../config/env.js";

/**
 * Authoritative Real-Time 3D Multiplayer Room Server (Socket.IO)
 * Supports room creation, public room browser, invite codes, ready checks,
 * team assignment, host controls (config/kick/start/restart), chat,
 * position bounds/speed clamping, hit validation, and safe-zone sync.
 */
const MAX_PLAYERS_PER_ROOM = 6;
const MIN_PLAYERS_PER_ROOM = 2;
// Written by scripts/build-city-map.mjs together with the client map
const CITY = JSON.parse(readFileSync(new URL("../config/cityMap.json", import.meta.url), "utf8"));
const ARENA_HALF_EXTENT = CITY.playRadius;
const VALID_MODES = new Set([
  "solo-survival",
  "training-ground",
  "battle-royale",
  "squad",
  "ranked",
  "mission",
]);

function generateCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function clampMaxPlayers(val) {
  const n = Number(val) || MAX_PLAYERS_PER_ROOM;
  return Math.max(MIN_PLAYERS_PER_ROOM, Math.min(MAX_PLAYERS_PER_ROOM, Math.round(n)));
}

function assignTeam(room, requestedTeam = null) {
  if (room.mode === "squad") {
    if (requestedTeam === "ALPHA" || requestedTeam === "BRAVO") {
      const count = room.players.filter((p) => p.squadTeam === requestedTeam).length;
      if (count < Math.ceil(room.maxPlayers / 2)) return requestedTeam;
    }
    const alphaCount = room.players.filter((p) => p.squadTeam === "ALPHA").length;
    const bravoCount = room.players.filter((p) => p.squadTeam === "BRAVO").length;
    return alphaCount <= bravoCount ? "ALPHA" : "BRAVO";
  }
  return `SOLO-${room.players.length + 1}`;
}

function computeSpawnPos(idx) {
  const { x, z } = CITY.spawns[idx % CITY.spawns.length];
  return { x, y: 0.4, z };
}

function createPlayerEntry(socketId, opts = {}, room = null) {
  const alias = String(opts.alias || "Operator").trim().slice(0, 28) || "Operator";
  const squadTeam = room ? assignTeam(room) : opts.mode === "squad" ? "ALPHA" : "SOLO-1";
  return {
    socketId,
    userId: opts.userId || null,
    alias,
    squadTeam,
    archetype: String(opts.archetype || "male-operator").slice(0, 48),
    avatarTop: String(opts.avatarTop || "original").slice(0, 24),
    weaponId: String(opts.weaponId || "weapon-mk18").slice(0, 48),
    ready: Boolean(opts.ready),
    pos: computeSpawnPos(0),
    rotY: Math.PI,
    animState: "idle",
    isAiming: false,
    isShooting: false,
    hp: 100,
    shield: 50,
    kills: 0,
    tasksUnlocked: 0,
    alive: true,
    lastMoveAt: Date.now(),
  };
}

function sanitizeRoomForClient(room) {
  return {
    code: room.code,
    name: room.name,
    mode: room.mode,
    isPrivate: room.isPrivate,
    hostSocketId: room.hostSocketId,
    status: room.status,
    maxPlayers: room.maxPlayers,
    zoneRadius: room.zoneRadius,
    chat: room.chat.slice(-25),
    players: room.players.map((p) => ({
      socketId: p.socketId,
      userId: p.userId,
      alias: p.alias,
      squadTeam: p.squadTeam,
      archetype: p.archetype,
      avatarTop: p.avatarTop,
      weaponId: p.weaponId,
      ready: p.ready,
      pos: p.pos,
      rotY: p.rotY,
      animState: p.animState,
      isAiming: p.isAiming,
      isShooting: p.isShooting,
      hp: p.hp,
      shield: p.shield,
      kills: p.kills,
      tasksUnlocked: p.tasksUnlocked,
      alive: p.alive,
    })),
  };
}

function listPublicRooms(rooms) {
  const out = [];
  for (const room of rooms.values()) {
    if (room.isPrivate || room.status !== "waiting") continue;
    const host = room.players.find((p) => p.socketId === room.hostSocketId) || room.players[0];
    out.push({
      code: room.code,
      name: room.name,
      mode: room.mode,
      hostAlias: host?.alias || "Host",
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
      createdAt: room.createdAt,
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export function registerSocketHandlers(io) {
  if (!env.multiplayerEnabled) return;

  const rooms = new Map();

  const emitPublicList = () => {
    io.emit("rooms:list_update", listPublicRooms(rooms));
  };

  const leaveAllRoomsForSocket = (socket) => {
    for (const [code, room] of rooms.entries()) {
      const idx = room.players.findIndex((p) => p.socketId === socket.id);
      if (idx === -1) continue;

      const [removed] = room.players.splice(idx, 1);
      socket.leave(code);

      if (room.players.length === 0) {
        rooms.delete(code);
        continue;
      }

      if (room.hostSocketId === socket.id) {
        room.hostSocketId = room.players[0].socketId;
        room.players[0].ready = true;
      }

      room.chat.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        system: true,
        alias: "SYSTEM",
        message: `${removed.alias} left the room.`,
        at: Date.now(),
      });

      if (room.status === "active" && room.players.filter((p) => p.alive).length <= 1) {
        room.status = "finished";
      }

      io.to(code).emit("room:update", sanitizeRoomForClient(room));
    }
    emitPublicList();
  };

  // Authoritative Safe-Zone tick (every 1s)
  const zoneTicker = setInterval(() => {
    for (const [code, room] of rooms.entries()) {
      if (room.status !== "active") continue;
      if (room.mode !== "training-ground" && room.zoneRadius > CITY.zone.end) {
        room.zoneRadius = Math.max(CITY.zone.end, Number((room.zoneRadius - CITY.zone.perSecond).toFixed(2)));
        io.to(code).emit("room:zone", { zoneRadius: room.zoneRadius });
      }
    }
  }, 1000);
  zoneTicker.unref?.();

  io.on("connection", (socket) => {
    socket.on("room:list", (_payload, cb) => {
      const list = listPublicRooms(rooms);
      if (typeof cb === "function") cb({ ok: true, rooms: list });
    });

    socket.on("room:create", (payload = {}, cb) => {
      leaveAllRoomsForSocket(socket);

      const mode = VALID_MODES.has(payload.mode) ? payload.mode : "battle-royale";
      let code = generateCode();
      while (rooms.has(code)) code = generateCode();

      const customName = String(payload.roomName || "").trim().slice(0, 36);
      const room = {
        code,
        name: customName || `Bharat Ops #${code.slice(0, 4)}`,
        mode,
        isPrivate: Boolean(payload.isPrivate),
        hostSocketId: socket.id,
        maxPlayers: clampMaxPlayers(payload.maxPlayers),
        status: "waiting",
        zoneRadius: CITY.zone.start,
        chat: [
          {
            id: `${Date.now()}-sys`,
            system: true,
            alias: "SYSTEM",
            message: `Room ${code} created. Share the code to invite your squad.`,
            at: Date.now(),
          },
        ],
        players: [createPlayerEntry(socket.id, { ...payload, mode, ready: true }, null)],
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      socket.join(code);

      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:matchmake", (payload = {}, cb) => {
      const mode = VALID_MODES.has(payload.mode) ? payload.mode : "battle-royale";
      leaveAllRoomsForSocket(socket);

      const openRoom = Array.from(rooms.values()).find(
        (r) => !r.isPrivate && r.mode === mode && r.status === "waiting" && r.players.length < r.maxPlayers,
      );
      if (!openRoom) {
        socket.emit("room:no_open_match");
        if (typeof cb === "function") cb({ ok: false, reason: "NO_OPEN_MATCH" });
        return;
      }

      const player = createPlayerEntry(socket.id, { ...payload, mode, ready: false }, openRoom);
      player.pos = computeSpawnPos(openRoom.players.length);
      openRoom.players.push(player);
      openRoom.chat.push({
        id: `${Date.now()}-join`,
        system: true,
        alias: "SYSTEM",
        message: `${player.alias} joined via matchmaking.`,
        at: Date.now(),
      });
      socket.join(openRoom.code);

      const snapshot = sanitizeRoomForClient(openRoom);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(openRoom.code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:join", (payload = {}, cb) => {
      const upper = String(payload.code || "").trim().toUpperCase();
      const targetRoom = rooms.get(upper);
      if (!targetRoom) {
        if (typeof cb === "function") cb({ ok: false, error: "Room not found. Check the 6-character code." });
        return;
      }
      if (targetRoom.players.some((p) => p.socketId === socket.id)) {
        if (typeof cb === "function") cb({ ok: true, room: sanitizeRoomForClient(targetRoom) });
        return;
      }
      if (targetRoom.status !== "waiting") {
        if (typeof cb === "function") cb({ ok: false, error: "Match is already in progress." });
        return;
      }
      if (targetRoom.players.length >= targetRoom.maxPlayers) {
        if (typeof cb === "function") cb({ ok: false, error: `Room capacity (${targetRoom.maxPlayers}) full.` });
        return;
      }

      leaveAllRoomsForSocket(socket);

      const player = createPlayerEntry(socket.id, { ...payload, mode: targetRoom.mode, ready: false }, targetRoom);
      player.pos = computeSpawnPos(targetRoom.players.length);
      targetRoom.players.push(player);
      targetRoom.chat.push({
        id: `${Date.now()}-join`,
        system: true,
        alias: "SYSTEM",
        message: `${player.alias} joined the room.`,
        at: Date.now(),
      });
      socket.join(upper);

      const snapshot = sanitizeRoomForClient(targetRoom);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(upper).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:leave", (_payload = {}, cb) => {
      leaveAllRoomsForSocket(socket);
      if (typeof cb === "function") cb({ ok: true });
    });

    socket.on("room:ready", ({ code, ready } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.status !== "waiting") {
        if (typeof cb === "function") cb({ ok: false, error: "Room unavailable" });
        return;
      }
      const p = room.players.find((x) => x.socketId === socket.id);
      if (!p) return;
      p.ready = ready !== undefined ? Boolean(ready) : !p.ready;
      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:update", snapshot);
    });

    socket.on("room:team", ({ code, squadTeam } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.status !== "waiting" || room.mode !== "squad") {
        if (typeof cb === "function") cb({ ok: false, error: "Team switching only available in waiting Squad rooms." });
        return;
      }
      const p = room.players.find((x) => x.socketId === socket.id);
      if (!p) return;
      const nextTeam = squadTeam === "ALPHA" || squadTeam === "BRAVO" ? squadTeam : p.squadTeam === "ALPHA" ? "BRAVO" : "ALPHA";
      p.squadTeam = nextTeam;
      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:update", snapshot);
    });

    socket.on("room:config", ({ code, mode, isPrivate, maxPlayers, name } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.hostSocketId !== socket.id || room.status !== "waiting") {
        if (typeof cb === "function") cb({ ok: false, error: "Only the room host can update waiting room settings." });
        return;
      }
      if (mode && VALID_MODES.has(mode)) {
        room.mode = mode;
        room.players.forEach((p, idx) => {
          p.squadTeam = mode === "squad" ? (idx % 2 === 0 ? "ALPHA" : "BRAVO") : `SOLO-${idx + 1}`;
        });
      }
      if (typeof isPrivate === "boolean") room.isPrivate = isPrivate;
      if (maxPlayers !== undefined) room.maxPlayers = Math.max(room.players.length, clampMaxPlayers(maxPlayers));
      if (typeof name === "string" && name.trim()) room.name = name.trim().slice(0, 36);

      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:kick", ({ code, targetSocketId } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.hostSocketId !== socket.id || targetSocketId === socket.id) {
        if (typeof cb === "function") cb({ ok: false, error: "Unauthorized kick request." });
        return;
      }
      const idx = room.players.findIndex((p) => p.socketId === targetSocketId);
      if (idx === -1) {
        if (typeof cb === "function") cb({ ok: false, error: "Player not in room." });
        return;
      }
      const [kicked] = room.players.splice(idx, 1);
      const targetSock = io.sockets.sockets.get(targetSocketId);
      targetSock?.leave(room.code);
      targetSock?.emit("room:kicked", { code: room.code, reason: "Removed by room host." });

      room.chat.push({
        id: `${Date.now()}-kick`,
        system: true,
        alias: "SYSTEM",
        message: `${kicked.alias} was removed by the host.`,
        at: Date.now(),
      });
      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:chat", ({ code, message } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room) return;
      const p = room.players.find((x) => x.socketId === socket.id);
      if (!p) return;
      const clean = String(message || "").trim().slice(0, 160);
      if (!clean) return;
      const msg = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        system: false,
        socketId: socket.id,
        alias: p.alias,
        message: clean,
        at: Date.now(),
      };
      room.chat.push(msg);
      if (room.chat.length > 40) room.chat.shift();
      if (typeof cb === "function") cb({ ok: true, message: msg });
      io.to(room.code).emit("room:update", sanitizeRoomForClient(room));
    });

    socket.on("room:start", ({ code } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room) {
        if (typeof cb === "function") cb({ ok: false, error: "Room not found." });
        return;
      }
      if (room.hostSocketId !== socket.id) {
        if (typeof cb === "function") cb({ ok: false, error: "Only the room host can deploy the match." });
        return;
      }
      room.status = "active";
      room.zoneRadius = CITY.zone.start;
      room.players.forEach((p, idx) => {
        p.hp = 100;
        p.shield = 50;
        p.kills = 0;
        p.tasksUnlocked = 0;
        p.alive = true;
        p.pos = computeSpawnPos(idx);
      });
      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:started", snapshot);
      io.to(room.code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("room:restart", ({ code } = {}, cb) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.hostSocketId !== socket.id) return;
      room.status = "waiting";
      room.zoneRadius = CITY.zone.start;
      room.players.forEach((p) => {
        p.hp = 100;
        p.shield = 50;
        p.alive = true;
        p.ready = p.socketId === room.hostSocketId;
      });
      const snapshot = sanitizeRoomForClient(room);
      if (typeof cb === "function") cb({ ok: true, room: snapshot });
      io.to(room.code).emit("room:update", snapshot);
      emitPublicList();
    });

    socket.on("player:state", ({ code, pos, rotY = 0, animState = "idle", weaponId, avatarTop, isAiming = false, isShooting = false } = {}) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || !pos) return;
      const player = room.players.find((p) => p.socketId === socket.id);
      if (!player || !player.alive) return;

      const nx = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, Number(pos.x) || 0));
      const ny = Math.max(-5, Math.min(25, Number(pos.y) || 0));
      const nz = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, Number(pos.z) || 0));

      const dt = Math.max(0.02, (Date.now() - player.lastMoveAt) / 1000);
      const dist = Math.hypot(nx - player.pos.x, nz - player.pos.z);
      if (dist <= 22 * dt + 2.5) {
        player.pos = { x: nx, y: ny, z: nz };
      }
      player.rotY = Number(rotY) || 0;
      player.animState = String(animState).slice(0, 20);
      if (weaponId) player.weaponId = String(weaponId).slice(0, 48);
      if (avatarTop) player.avatarTop = String(avatarTop).slice(0, 24);
      player.isAiming = Boolean(isAiming);
      player.isShooting = Boolean(isShooting);
      player.lastMoveAt = Date.now();

      socket.to(room.code).emit("player:moved", {
        socketId: socket.id,
        pos: player.pos,
        rotY: player.rotY,
        animState: player.animState,
        weaponId: player.weaponId,
        avatarTop: player.avatarTop,
        isAiming: player.isAiming,
        isShooting: player.isShooting,
      });
    });

    socket.on("player:hit", ({ code, targetSocketId, damage = 20 } = {}) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.status !== "active") return;
      const attacker = room.players.find((p) => p.socketId === socket.id);
      const target = room.players.find((p) => p.socketId === targetSocketId);
      if (!attacker || !target || !attacker.alive || !target.alive) return;
      if (room.mode === "squad" && attacker.squadTeam === target.squadTeam) return;

      const clampedDmg = Math.max(1, Math.min(85, Number(damage) || 20));
      let rem = clampedDmg;
      if (target.shield > 0) {
        const abs = Math.min(target.shield, Math.ceil(rem * 0.6));
        target.shield -= abs;
        rem -= abs;
      }
      target.hp = Math.max(0, target.hp - rem);
      if (target.hp <= 0) {
        target.alive = false;
        attacker.kills += 1;
        io.to(room.code).emit("room:event", {
          type: "player_eliminated",
          attackerAlias: attacker.alias,
          targetAlias: target.alias,
        });
      }

      const alivePlayers = room.players.filter((p) => p.alive);
      if (room.players.length > 1) {
        if (room.mode === "squad") {
          const aliveTeams = new Set(alivePlayers.map((p) => p.squadTeam));
          if (aliveTeams.size <= 1) room.status = "finished";
        } else if (alivePlayers.length <= 1) {
          room.status = "finished";
        }
      }

      io.to(room.code).emit("room:update", sanitizeRoomForClient(room));
    });

    // Health kit used: fixed amount and rate-limited so clients cannot heal at will
    socket.on("player:heal", ({ code } = {}) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room || room.status !== "active") return;
      const p = room.players.find((x) => x.socketId === socket.id);
      if (!p || !p.alive || Date.now() - (p.lastHealAt || 0) < 1000) return;
      p.lastHealAt = Date.now();
      p.hp = Math.min(100, p.hp + 40);
      p.shield = Math.min(50, p.shield + 35);
      io.to(room.code).emit("room:update", sanitizeRoomForClient(room));
    });

    socket.on("player:task_unlocked", ({ code, taskType } = {}) => {
      const room = rooms.get(String(code || "").trim().toUpperCase());
      if (!room) return;
      const p = room.players.find((x) => x.socketId === socket.id);
      if (!p) return;
      p.tasksUnlocked += 1;
      io.to(room.code).emit("room:event", { type: "task_unlocked", alias: p.alias, taskType });
    });

    socket.on("disconnect", () => {
      leaveAllRoomsForSocket(socket);
    });
  });
}
