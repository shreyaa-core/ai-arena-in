import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../services/apiClient.js";
import { ensureSocketConnected, getSocket } from "../services/socketService.js";
import { configureAudioSettings } from "../utils/audio3d.js";

const GameContext = createContext(null);

const PREFS_KEY = "ai_arena_ui_prefs_v3";

const DEFAULT_LOADOUT = {
  characterArchetype: "male-operator",
  skinTone: "#FFFFFF",
  hairStyle: "tactical-short",
  trouserColor: "#2E3138",
  lobbyExpression: "confident",
  outfitId: "outfit-olive-recon",
  avatarTop: "original",
  primaryWeaponId: "weapon-mk18",
  secondaryWeaponId: "weapon-p226",
  armorId: "armor-kevlar-1",
  scopeId: "scope-holo",
};

const DEFAULT_SETTINGS = {
  masterVolume: 0.8,
  musicVolume: 0.35,
  sfxVolume: 0.85,
  musicEnabled: true,
  cameraSensitivity: 1.0,
  graphicsPreset: "high",
  subtitlesEnabled: true,
  reducedMotion: false,
  showFps: false,
  touchControls: "auto",
  keybindings: {
    forward: "KeyW",
    backward: "KeyS",
    left: "KeyA",
    right: "KeyD",
    sprint: "ShiftLeft",
    crouch: "KeyC",
    jump: "Space",
    interact: "KeyE",
    reload: "KeyR",
    shoot: "KeyF",
    scope: "KeyV",
    switchWeapon: "KeyQ",
    punch: "KeyP",
    kick: "KeyK",
    map: "KeyM",
    inventory: "Tab",
  },
};

function readLocalPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function GameProvider({ children }) {
  const saved = readLocalPrefs();
  const [screen, setScreen] = useState("lobby"); // lobby | playing
  const [selectedMode, setSelectedMode] = useState(saved.selectedMode || "solo-survival");
  const [activeMenu, setActiveMenu] = useState(null); // null | customize | missions | inventory | leaderboard | settings | auth | multiplayer
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState({
    alias: saved.alias && saved.alias !== "Operator-01" ? saved.alias : "Veer-01",
    level: 1,
    xp: 0,
    credits: 250,
    aeiScore: 0,
    aeiBand: "Recruit",
  });
  const [loadout, setLoadout] = useState({ ...DEFAULT_LOADOUT, ...(saved.loadout || {}) });
  const [unlockedItemIds, setUnlockedItemIds] = useState(
    saved.unlockedItemIds || [
      "weapon-mk18",
      "weapon-m870",
      "weapon-p226",
      "armor-kevlar-1",
      "outfit-olive-recon",
      "scope-iron",
      "scope-reddot",
      "scope-holo",
      "scope-acog",
      "scope-sniper",
    ],
  );
  const [settings, setSettings] = useState({
    ...DEFAULT_SETTINGS,
    ...(saved.settings || {}),
    keybindings: {
      ...DEFAULT_SETTINGS.keybindings,
      ...(saved.settings?.keybindings || {}),
    },
  });
  const [activeMission, setActiveMission] = useState(null);
  const [multiplayerRoom, setMultiplayerRoom] = useState(null);
  const [socketStatus, setSocketStatus] = useState("disconnected"); // disconnected | connecting | connected | offline
  const [inviteRoomCode, setInviteRoomCode] = useState("");
  const [lastMatchSummary, setLastMatchSummary] = useState(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = (params.get("room") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    if (code) {
      setInviteRoomCode(code);
      setActiveMenu("multiplayer");
    }
  }, []);

  useEffect(() => {
    configureAudioSettings(settings);
    document.documentElement.classList.toggle("a11y-reduced-motion", Boolean(settings.reducedMotion));
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          alias: profile.alias,
          selectedMode,
          loadout,
          unlockedItemIds,
          settings,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [settings, loadout, unlockedItemIds, profile.alias, selectedMode]);

  const refreshAccount = useCallback(async () => {
    try {
      const meRes = await api.me();
      if (!meRes?.user) return;
      setAuthUser(meRes.user);
      const gs = await api.gameState().catch(() => null);
      const xp = Number(meRes.user.xp || 0);
      const level = Math.max(1, Math.floor(xp / 200) + 1);
      setProfile({
        alias: meRes.user.alias && meRes.user.alias !== "Operator-01" ? meRes.user.alias : "Veer-01",
        level: meRes.user.rank_level || level,
        xp,
        credits: Number(meRes.user.coins ?? 250),
        aeiScore: Number(meRes.user.aei_score ?? 0),
        aeiBand: meRes.user.aei_band || "Recruit",
      });
      if (gs?.inventory?.length) {
        const dbOwned = gs.inventory.map((i) => i.id);
        setUnlockedItemIds((prev) => Array.from(new Set([...prev, ...dbOwned])));
      }
    } catch {
      // Guest / unauthenticated session
    }
  }, []);

  useEffect(() => {
    refreshAccount();
  }, [refreshAccount]);

  const updateLoadout = useCallback(
    async (patch) => {
      const next = { ...loadout, ...patch };
      setLoadout(next);
      if (authUser) {
        api.saveLoadout(next).catch(() => {});
      }
    },
    [loadout, authUser],
  );

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const launchMatch = useCallback(
    (modeId = selectedMode, mission = null) => {
      setSelectedMode(modeId);
      setActiveMission(mission);
      setLastMatchSummary(null);
      setActiveMenu(null);
      setScreen("playing");
    },
    [selectedMode],
  );

  const connectMultiplayer = useCallback(async () => {
    setSocketStatus("connecting");
    try {
      const sock = await ensureSocketConnected(4000);
      setSocketStatus(sock.connected ? "connected" : "offline");
      return sock;
    } catch {
      setSocketStatus("offline");
      return null;
    }
  }, []);

  const leaveMultiplayerRoom = useCallback(() => {
    const sock = getSocket();
    if (!multiplayerRoom?.isLocal && sock.connected && multiplayerRoom?.code) {
      sock.emit("room:leave", { code: multiplayerRoom.code });
    }
    setMultiplayerRoom(null);
  }, [multiplayerRoom?.code, multiplayerRoom?.isLocal]);

  useEffect(() => {
    const sock = getSocket();
    const onConnect = () => setSocketStatus("connected");
    const onDisconnect = () => {
      setSocketStatus("disconnected");
    };
    const onRoomUpdate = (room) => {
      if (!room) return;
      setMultiplayerRoom(room);
      if (room.status === "active" && screenRef.current !== "playing") {
        launchMatch(room.mode);
      }
    };
    const onRoomStarted = (room) => {
      if (!room) return;
      setMultiplayerRoom(room);
      if (screenRef.current !== "playing") {
        launchMatch(room.mode);
      }
    };
    const onRoomKicked = (payload) => {
      setMultiplayerRoom(null);
      toast.error(payload?.reason || "Removed from room by host.");
      if (screenRef.current === "playing") {
        setScreen("lobby");
      }
    };

    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    sock.on("room:update", onRoomUpdate);
    sock.on("room:started", onRoomStarted);
    sock.on("room:kicked", onRoomKicked);
    return () => {
      sock.off("connect", onConnect);
      sock.off("disconnect", onDisconnect);
      sock.off("room:update", onRoomUpdate);
      sock.off("room:started", onRoomStarted);
      sock.off("room:kicked", onRoomKicked);
    };
  }, [launchMatch]);

  const recordMatchOutcome = useCallback(
    async (summary) => {
      setLastMatchSummary(summary);
      if (authUser) {
        try {
          const res = await api.completeMatch({
            mode: summary.mode,
            mapId: "bharat-sector-outpost",
            kills: summary.kills,
            tasksUnlocked: summary.tasksUnlocked,
            aeiMatchScore: summary.aeiMatchScore,
            survivedSeconds: summary.survivedSeconds,
            placement: summary.won ? 1 : 4,
            won: summary.won,
          });
          await refreshAccount();
          return res;
        } catch {
          // Fall back to returning summary cleanly
        }
      }
      const nextXp = profile.xp + (summary.xpEarned || 0);
      setProfile((prev) => ({
        ...prev,
        xp: nextXp,
        level: Math.max(1, Math.floor(nextXp / 200) + 1),
        credits: prev.credits + (summary.creditsEarned || 0),
        aeiScore: summary.aeiMatchScore || prev.aeiScore,
      }));
      return summary;
    },
    [authUser, profile.xp, refreshAccount],
  );

  const applyRewardDelta = useCallback(({ xp = 0, credits = 0, aeiScore = null, aeiBand = null }) => {
    setProfile((prev) => {
      const totalXp = prev.xp + xp;
      return {
        ...prev,
        xp: totalXp,
        level: Math.max(1, Math.floor(totalXp / 200) + 1),
        credits: prev.credits + credits,
        aeiScore: typeof aeiScore === "number" ? aeiScore : prev.aeiScore,
        aeiBand: aeiBand || prev.aeiBand,
      };
    });
  }, []);

  return (
    <GameContext.Provider
      value={{
        screen,
        setScreen,
        selectedMode,
        setSelectedMode,
        activeMenu,
        setActiveMenu,
        authUser,
        setAuthUser,
        refreshAccount,
        profile,
        setProfile,
        loadout,
        updateLoadout,
        unlockedItemIds,
        setUnlockedItemIds,
        settings,
        updateSettings,
        activeMission,
        multiplayerRoom,
        setMultiplayerRoom,
        socketStatus,
        connectMultiplayer,
        leaveMultiplayerRoom,
        inviteRoomCode,
        setInviteRoomCode,
        lastMatchSummary,
        setLastMatchSummary,
        launchMatch,
        recordMatchOutcome,
        applyRewardDelta,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}
