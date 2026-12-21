import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  RefreshCw,
  Send,
  Shield,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { CHARACTER_ARCHETYPES, GAME_MODES, archetypeById } from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { getSocket } from "../../services/socketService.js";
import { Button } from "../ui/button.jsx";
import { Input } from "../ui/input.jsx";

function createLocalAiRoom({ alias, userId, archetype, avatarTop, weaponId, mode, roomName, maxPlayers, isPrivate }) {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const hostId = "local-host";
  const aiRoster = CHARACTER_ARCHETYPES.filter((c) => c.id !== archetype).slice(0, Math.max(0, Math.min(3, maxPlayers - 1)));
  const players = [
    {
      socketId: hostId,
      userId,
      alias: alias || "Veer-01",
      squadTeam: mode === "squad" ? "ALPHA" : "SOLO-1",
      archetype,
      avatarTop,
      weaponId,
      ready: true,
      alive: true,
    },
    ...aiRoster.map((bot, idx) => ({
      socketId: `ai-bot-${idx + 1}`,
      userId: null,
      alias: `${bot.shortName} (AI)`,
      squadTeam: mode === "squad" ? (idx % 2 === 0 ? "ALPHA" : "BRAVO") : `SOLO-${idx + 2}`,
      archetype: bot.id,
      avatarTop: "original",
      weaponId: "weapon-mk18",
      ready: true,
      alive: true,
      isBot: true,
    })),
  ];

  return {
    code,
    name: roomName || `Bharat Ops #${code.slice(0, 4)}`,
    mode,
    isPrivate: Boolean(isPrivate),
    isLocal: true,
    hostSocketId: hostId,
    status: "waiting",
    maxPlayers,
    zoneRadius: 78,
    chat: [
      {
        id: "sys-local",
        system: true,
        alias: "SYSTEM",
        message: `Local AI Room ${code} ready. Click Deploy Match anytime to play with AI bots!`,
        at: Date.now(),
      },
    ],
    players,
  };
}

export function MultiplayerRoomPanel() {
  const {
    profile,
    authUser,
    loadout,
    selectedMode,
    setSelectedMode,
    multiplayerRoom,
    setMultiplayerRoom,
    socketStatus,
    connectMultiplayer,
    leaveMultiplayerRoom,
    inviteRoomCode,
    setInviteRoomCode,
    launchMatch,
  } = useGame();

  const [roomCodeInput, setRoomCodeInput] = useState(() => inviteRoomCode || "");
  const [roomNameInput, setRoomNameInput] = useState("");
  const [roomMode, setRoomMode] = useState(() => selectedMode || "battle-royale");
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [isPrivate, setIsPrivate] = useState(false);
  const [publicRooms, setPublicRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const sock = getSocket();
  const isLocalRoom = Boolean(multiplayerRoom?.isLocal);
  const mySocketId = isLocalRoom ? "local-host" : sock.id;
  const isHost = Boolean(multiplayerRoom && multiplayerRoom.hostSocketId === mySocketId);
  const meInRoom = multiplayerRoom?.players?.find((p) => p.socketId === mySocketId) || null;

  useEffect(() => {
    if (inviteRoomCode) {
      setRoomCodeInput(inviteRoomCode);
      setInviteRoomCode("");
    }
  }, [inviteRoomCode, setInviteRoomCode]);

  const fetchPublicRooms = useCallback(
    async (explicitConnect = false) => {
      setLoadingRooms(true);
      try {
        const s = explicitConnect || !sock.connected ? await connectMultiplayer() : sock;
        if (!s?.connected) {
          setPublicRooms([]);
          return;
        }
        s.emit("room:list", {}, (res) => {
          if (res?.ok && Array.isArray(res.rooms)) {
            setPublicRooms(res.rooms);
          }
        });
      } finally {
        setLoadingRooms(false);
      }
    },
    [connectMultiplayer, sock],
  );

  useEffect(() => {
    fetchPublicRooms(true);
    const onListUpdate = (list) => {
      if (Array.isArray(list)) setPublicRooms(list);
    };
    sock.on("rooms:list_update", onListUpdate);
    return () => {
      sock.off("rooms:list_update", onListUpdate);
    };
  }, [fetchPublicRooms, sock]);

  const playerPayload = {
    alias: profile.alias,
    userId: authUser?.id || null,
    archetype: loadout.characterArchetype,
    avatarTop: loadout.avatarTop || "original",
    weaponId: loadout.primaryWeaponId,
  };

  const handleCreateRoom = async (privateOverride = null) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const priv = privateOverride !== null ? privateOverride : isPrivate;
      const s = sock.connected ? sock : await connectMultiplayer();
      if (!s?.connected) {
        const localRoom = createLocalAiRoom({
          ...playerPayload,
          mode: roomMode,
          roomName: roomNameInput.trim() || undefined,
          maxPlayers,
          isPrivate: priv,
        });
        setMultiplayerRoom(localRoom);
        setSelectedMode(localRoom.mode);
        toast.success(`Local AI Room ${localRoom.code} ready!`);
        return;
      }
      s.emit(
        "room:create",
        {
          ...playerPayload,
          mode: roomMode,
          roomName: roomNameInput.trim() || undefined,
          maxPlayers,
          isPrivate: priv,
        },
        (res) => {
          if (!res?.ok) {
            toast.error(res?.error || "Could not create room.");
            return;
          }
          setMultiplayerRoom(res.room);
          setSelectedMode(res.room.mode);
          toast.success(`Room ${res.room.code} ready!`);
        },
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleJoinRoom = async (codeToJoin) => {
    const clean = String(codeToJoin || roomCodeInput).trim().toUpperCase();
    if (!clean) {
      toast.error("Enter a 6-character Room Code.");
      return;
    }
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const s = sock.connected ? sock : await connectMultiplayer();
      if (!s?.connected) {
        toast.info("Live invite-code rooms need the online server. Click 'Play Without Room' or 'Create Room' to play right away!");
        return;
      }
      s.emit("room:join", { code: clean, ...playerPayload }, (res) => {
        if (!res?.ok) {
          toast.error(res?.error || "Unable to join room.");
          return;
        }
        setMultiplayerRoom(res.room);
        setSelectedMode(res.room.mode);
        toast.success(`Joined room ${res.room.code}`);
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleMatchmake = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const s = sock.connected ? sock : await connectMultiplayer();
      if (!s?.connected) {
        const localRoom = createLocalAiRoom({
          ...playerPayload,
          mode: roomMode,
          roomName: roomNameInput.trim() || "Quick AI Match",
          maxPlayers,
          isPrivate: false,
        });
        setMultiplayerRoom(localRoom);
        setSelectedMode(localRoom.mode);
        toast.success(`AI Match Room ${localRoom.code} ready!`);
        return;
      }
      s.emit("room:matchmake", { ...playerPayload, mode: roomMode }, (res) => {
        if (res?.ok) {
          setMultiplayerRoom(res.room);
          setSelectedMode(res.room.mode);
          toast.success(`Matched into room ${res.room.code}`);
        } else {
          s.emit(
            "room:create",
            { ...playerPayload, mode: roomMode, maxPlayers, isPrivate: false },
            (createRes) => {
              if (createRes?.ok) {
                setMultiplayerRoom(createRes.room);
                setSelectedMode(createRes.room.mode);
                toast.success(`Opened public room ${createRes.room.code}`);
              }
            },
          );
        }
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleReady = () => {
    if (!multiplayerRoom) return;
    if (isLocalRoom) {
      setMultiplayerRoom((prev) =>
        prev
          ? {
              ...prev,
              players: prev.players.map((p) => (p.socketId === mySocketId ? { ...p, ready: !p.ready } : p)),
            }
          : prev,
      );
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:ready", { code: multiplayerRoom.code, ready: !meInRoom?.ready });
  };

  const handleSwitchTeam = () => {
    if (!multiplayerRoom || multiplayerRoom.mode !== "squad") return;
    const next = meInRoom?.squadTeam === "ALPHA" ? "BRAVO" : "ALPHA";
    if (isLocalRoom) {
      setMultiplayerRoom((prev) =>
        prev
          ? {
              ...prev,
              players: prev.players.map((p) => (p.socketId === mySocketId ? { ...p, squadTeam: next } : p)),
            }
          : prev,
      );
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:team", { code: multiplayerRoom.code, squadTeam: next });
  };

  const handleUpdateConfig = (patch) => {
    if (!multiplayerRoom || !isHost) return;
    if (isLocalRoom) {
      setMultiplayerRoom((prev) => {
        if (!prev) return prev;
        const nextMode = patch.mode || prev.mode;
        const nextPlayers = patch.mode
          ? prev.players.map((p, idx) => ({
              ...p,
              squadTeam: nextMode === "squad" ? (idx % 2 === 0 ? "ALPHA" : "BRAVO") : `SOLO-${idx + 1}`,
            }))
          : prev.players;
        return { ...prev, ...patch, mode: nextMode, players: nextPlayers };
      });
      if (patch.mode) setSelectedMode(patch.mode);
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:config", { code: multiplayerRoom.code, ...patch }, (res) => {
      if (!res?.ok) toast.error(res?.error || "Failed to update room settings.");
      else if (res.room?.mode) setSelectedMode(res.room.mode);
    });
  };

  const handleKick = (targetSocketId) => {
    if (!multiplayerRoom || !isHost) return;
    if (isLocalRoom) {
      setMultiplayerRoom((prev) =>
        prev
          ? {
              ...prev,
              players: prev.players.filter((p) => p.socketId !== targetSocketId),
            }
          : prev,
      );
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:kick", { code: multiplayerRoom.code, targetSocketId }, (res) => {
      if (!res?.ok) toast.error(res?.error || "Unable to kick player.");
    });
  };

  const handleSendChat = (e) => {
    e?.preventDefault();
    const clean = chatInput.trim();
    if (!clean || !multiplayerRoom) return;
    if (isLocalRoom) {
      setMultiplayerRoom((prev) =>
        prev
          ? {
              ...prev,
              chat: [
                ...(prev.chat || []),
                { id: `${Date.now()}`, system: false, alias: profile.alias, message: clean, at: Date.now() },
              ],
            }
          : prev,
      );
      setChatInput("");
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:chat", { code: multiplayerRoom.code, message: clean }, (res) => {
      if (res?.ok) setChatInput("");
    });
  };

  const handleDeployMatch = () => {
    if (!multiplayerRoom || !isHost) return;
    if (isLocalRoom) {
      launchMatch(multiplayerRoom.mode);
      return;
    }
    if (!sock.connected) return;
    sock.emit("room:start", { code: multiplayerRoom.code }, (res) => {
      if (!res?.ok) {
        toast.error(res?.error || "Unable to deploy match.");
        return;
      }
      setMultiplayerRoom(res.room);
      launchMatch(res.room.mode);
    });
  };

  const copyCode = async () => {
    if (!multiplayerRoom?.code) return;
    try {
      await navigator.clipboard.writeText(multiplayerRoom.code);
      toast.success(`Copied room code ${multiplayerRoom.code}`);
    } catch {
      toast.info(`Room code: ${multiplayerRoom.code}`);
    }
  };

  const copyInviteLink = async () => {
    if (!multiplayerRoom?.code || typeof window === "undefined") return;
    const url = `${window.location.origin}/?room=${multiplayerRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied!");
    } catch {
      toast.info(url);
    }
  };

  const statusTone =
    socketStatus === "connected"
      ? "border-emerald-600/50 bg-emerald-950/50 text-emerald-300"
      : socketStatus === "connecting"
        ? "border-amber-500/50 bg-amber-950/50 text-amber-300"
        : "border-[#D99B26]/50 bg-[#241E12] text-[#FBBF24]";

  if (!multiplayerRoom) {
    return (
      <div className="space-y-5 text-xs">
        {/* Connection Status & Instant Solo/AI Play Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2C3542] bg-[#10141A] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] uppercase ${statusTone}`}>
              {socketStatus === "connected" ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketStatus === "connected"
                ? "Room Server Connected"
                : socketStatus === "connecting"
                  ? "Connecting to Server..."
                  : "Solo & AI Room Mode Ready"}
            </span>
            {socketStatus !== "connected" && (
              <span className="text-[11px] text-[#94A3B8]">
                Rooms are optional — play directly or create a Local AI Room anytime.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="hero" onClick={() => launchMatch(roomMode)}>
              <Play className="h-3.5 w-3.5 fill-current" /> Play Without Room
            </Button>
            <Button size="sm" variant="outline" onClick={() => fetchPublicRooms(true)} disabled={loadingRooms}>
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>

        {/* Create Room / Quick Matchmake */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 border border-[#2C3542] bg-[#10141A] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#D99B26]">
                Create Combat Room
              </h3>
              <span className="font-mono text-[10px] text-[#94A3B8]">Host Controls Enabled</span>
            </div>

            <div className="space-y-2">
              <Input
                value={roomNameInput}
                onChange={(e) => setRoomNameInput(e.target.value)}
                placeholder="Room Name (optional, e.g. Ladakh Squad)"
                maxLength={36}
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#8F9AA8]">Game Mode</span>
                  <select
                    value={roomMode}
                    onChange={(e) => setRoomMode(e.target.value)}
                    className="h-9 w-full border border-[#2B3440] bg-[#161C24] px-2 text-xs text-white"
                  >
                    {GAME_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#8F9AA8]">Max Players</span>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="h-9 w-full border border-[#2B3440] bg-[#161C24] px-2 text-xs text-white"
                  >
                    {[2, 4, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Players
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`flex-1 border px-2.5 py-1.5 font-mono text-[11px] uppercase ${
                    !isPrivate ? "border-[#D99B26] bg-[#3F4A3C] text-white" : "border-[#2B3440] bg-[#161C24] text-[#94A3B8]"
                  }`}
                >
                  Public Room
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`flex-1 border px-2.5 py-1.5 font-mono text-[11px] uppercase ${
                    isPrivate ? "border-[#D99B26] bg-[#3F4A3C] text-white" : "border-[#2B3440] bg-[#161C24] text-[#94A3B8]"
                  }`}
                >
                  Private (Invite Code)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="hero" className="flex-1" onClick={() => handleCreateRoom()} disabled={actionBusy}>
                Create Room
              </Button>
              <Button variant="outline" className="flex-1" onClick={handleMatchmake} disabled={actionBusy}>
                <Users className="h-3.5 w-3.5" /> Quick Matchmake
              </Button>
            </div>
          </div>

          {/* Join by Code + Public Browser */}
          <div className="space-y-3 border border-[#2C3542] bg-[#10141A] p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#D99B26]">
              Join Existing Room
            </h3>
            <div className="flex gap-2">
              <Input
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter 6-char Code (e.g. A4F91C)"
                maxLength={8}
              />
              <Button variant="default" onClick={() => handleJoinRoom()} disabled={actionBusy}>
                Join Code
              </Button>
            </div>

            <div className="pt-1">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase text-[#8F9AA8]">
                <span>Open Public Rooms ({publicRooms.length})</span>
                <span>Click to Join</span>
              </div>
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {publicRooms.length === 0 ? (
                  <div className="border border-dashed border-[#2B3440] bg-[#141A21] p-3 text-center text-[11px] text-[#8F9AA8]">
                    {socketStatus === "connected"
                      ? "No open waiting rooms right now. Create one or hit Quick Matchmake!"
                      : "Click 'Create Room' for an AI Squad Room, or 'Play Without Room' to start immediately."}
                  </div>
                ) : (
                  publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 border border-[#26303D] bg-[#151B22] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-white">{r.name}</div>
                        <div className="font-mono text-[10px] text-[#94A3B8]">
                          #{r.code} · {r.mode} · Host: {r.hostAlias}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-[#D99B26]">
                          {r.playerCount}/{r.maxPlayers}
                        </span>
                        <Button size="sm" variant="hero" onClick={() => handleJoinRoom(r.code)} disabled={actionBusy}>
                          Join
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const readyCount = (multiplayerRoom.players || []).filter((p) => p.ready).length;
  const totalCount = multiplayerRoom.players?.length || 0;

  return (
    <div className="space-y-4 text-xs">
      {/* Active Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D99B26]/50 bg-[#141A21] p-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
              {isLocalRoom ? "Local AI Room" : multiplayerRoom.isPrivate ? "Private Room" : "Public Room"} · {totalCount}/
              {multiplayerRoom.maxPlayers} Operators
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-bold text-white">{multiplayerRoom.name || `Room #${multiplayerRoom.code}`}</h3>
            <span className="border border-[#D99B26]/60 bg-[#1F2730] px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-[#FBBF24]">
              {multiplayerRoom.code}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocalRoom && (
            <>
              <Button size="sm" variant="outline" onClick={copyCode}>
                <Copy className="h-3.5 w-3.5" /> Code
              </Button>
              <Button size="sm" variant="outline" onClick={copyInviteLink}>
                <Link2 className="h-3.5 w-3.5" /> Invite Link
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-300 hover:bg-rose-950/50 hover:text-rose-200"
            onClick={() => {
              leaveMultiplayerRoom();
              toast.info("Left room.");
            }}
          >
            <LogOut className="h-3.5 w-3.5" /> Leave
          </Button>
        </div>
      </div>

      {/* Host Room Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2C3542] bg-[#10141A] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase text-[#8F9AA8]">Mode:</span>
            {isHost ? (
              <select
                value={multiplayerRoom.mode}
                onChange={(e) => handleUpdateConfig({ mode: e.target.value })}
                className="h-7 border border-[#2B3440] bg-[#161C24] px-2 text-xs text-white"
              >
                {GAME_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-bold uppercase text-white">{multiplayerRoom.mode}</span>
            )}
          </div>

          {isHost && !isLocalRoom && (
            <button
              type="button"
              onClick={() => handleUpdateConfig({ isPrivate: !multiplayerRoom.isPrivate })}
              className="border border-[#2B3440] bg-[#161C24] px-2 py-1 font-mono text-[10px] uppercase text-[#CBD5E1] hover:border-[#D99B26]"
            >
              {multiplayerRoom.isPrivate ? "Make Public" : "Make Private"}
            </button>
          )}
        </div>

        <div className="font-mono text-[11px] text-[#4ADE80]">
          Ready: {readyCount}/{totalCount}
        </div>
      </div>

      {/* Roster & Room Chat Split */}
      <div className="grid gap-4 lg:grid-cols-5">
        {/* Operators Roster */}
        <div className="space-y-2 lg:col-span-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[#8F9AA8]">
            <span>Squad Roster</span>
            {multiplayerRoom.mode === "squad" && (
              <button
                type="button"
                onClick={handleSwitchTeam}
                className="flex items-center gap-1 border border-[#3B4656] bg-[#161C24] px-2 py-0.5 text-[10px] text-[#7DD3FC] hover:border-[#D99B26]"
              >
                <Shield className="h-3 w-3" /> Switch Team ({meInRoom?.squadTeam || "ALPHA"})
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {(multiplayerRoom.players || []).map((p) => {
              const arch = archetypeById(p.archetype);
              const isMe = p.socketId === mySocketId;
              const pIsHost = p.socketId === multiplayerRoom.hostSocketId;
              return (
                <div
                  key={p.socketId}
                  className={`flex items-center justify-between gap-2 border px-2.5 py-2 ${
                    isMe ? "border-[#D99B26]/60 bg-[#1B231D]" : "border-[#232B36] bg-[#141A21]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {arch.thumbUrl && (
                      <img
                        src={arch.thumbUrl}
                        alt={arch.name}
                        className="h-9 w-9 shrink-0 rounded-xs border border-[#3B4656] object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-white">
                          {p.alias} {isMe && <span className="text-[#FBBF24]">(You)</span>}
                        </span>
                        {pIsHost && (
                          <span className="inline-flex items-center gap-0.5 border border-[#D99B26]/60 bg-[#2A2210] px-1.5 py-0.2 font-mono text-[9px] text-[#FBBF24]">
                            <Crown className="h-2.5 w-2.5" /> HOST
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-[#94A3B8]">
                        {arch.name} · {p.squadTeam}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                        p.ready
                          ? "border-emerald-500/50 bg-emerald-950/60 text-emerald-300"
                          : "border-[#334155] bg-[#1A212B] text-[#94A3B8]"
                      }`}
                    >
                      {p.ready ? "Ready" : "Waiting"}
                    </span>
                    {isHost && !isMe && (
                      <button
                        type="button"
                        onClick={() => handleKick(p.socketId)}
                        title={`Kick ${p.alias}`}
                        className="border border-rose-500/40 bg-rose-950/40 p-1 text-rose-300 hover:bg-rose-900/60"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Room Chat */}
        <div className="flex flex-col border border-[#2C3542] bg-[#10141A] p-2.5 lg:col-span-2">
          <div className="mb-1.5 font-mono text-[10px] uppercase text-[#8F9AA8]">Room Comms</div>
          <div className="h-44 flex-1 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
            {(multiplayerRoom.chat || []).map((m) => (
              <div key={m.id} className={m.system ? "font-mono text-[10px] text-[#94A3B8]" : "text-[#E2E8F0]"}>
                {m.system ? (
                  <span>* {m.message}</span>
                ) : (
                  <>
                    <strong className="text-[#FBBF24]">{m.alias}:</strong> <span>{m.message}</span>
                  </>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="mt-2 flex gap-1.5">
            <Input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Message squad..."
              className="h-8 text-xs"
              maxLength={160}
            />
            <Button type="submit" size="sm" variant="outline" aria-label="Send Room Message">
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      </div>

      {/* Staging Actions Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C3542] pt-3">
        <Button variant={meInRoom?.ready ? "outline" : "default"} onClick={handleToggleReady}>
          <Check className="h-4 w-4" />
          {meInRoom?.ready ? "Cancel Ready" : "Ready Up"}
        </Button>

        {isHost ? (
          <Button variant="hero" onClick={handleDeployMatch}>
            Deploy Match ({totalCount} {totalCount === 1 ? "Player" : "Players"})
          </Button>
        ) : (
          <div className="font-mono text-xs text-[#FBBF24]">Waiting for host to deploy match...</div>
        )}
      </div>
    </div>
  );
}
