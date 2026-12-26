import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Briefcase,
  ChevronsUp,
  ClipboardList,
  Crosshair,
  Crown,
  DoorOpen,
  Gamepad2,
  Gift,
  GraduationCap,
  Home,
  Keyboard,
  Menu,
  Moon,
  Play,
  Plus,
  Settings,
  Shield,
  Sliders,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import { CHARACTER_ARCHETYPES, GAME_MODES, armorById, scopeById, weaponById } from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { playClick } from "../../utils/audio3d.js";
import { getSocket } from "../../services/socketService.js";
import {
  MATCH_LAUNCH_LABELS,
  executeMatchLaunch,
} from "../../game/multiplayer/MatchLaunchOrchestrator.ts";
import { TouchLobbyOverlay, useIsTouchEnabled } from "../game3d/TouchNavControls.jsx";
import { Item3D, Item3DStage } from "../game3d/Item3D.jsx";
import { LobbyModals } from "./LobbyModals.jsx";

const LobbyScene3D = lazy(() =>
  import("../../game3d/LobbyScene3D.jsx").then((m) => ({ default: m.LobbyScene3D })),
);

const MODE_META = {
  "solo-survival": { icon: Crosshair, sub: "Last One Standing", grad: "from-[#4A3316]/85 via-[#221910]/85 to-[#12161E]/92" },
  "training-ground": { icon: GraduationCap, sub: "Learn & Practice", grad: "from-[#1F3A52]/85 via-[#162638]/85 to-[#12161E]/92" },
  "battle-royale": { icon: Crown, sub: "Survive the Arena", grad: "from-[#1A3555]/85 via-[#1C2338]/85 to-[#12161E]/92" },
  squad: { icon: Users, sub: "Team Up & Fight", grad: "from-[#22324B]/85 via-[#182230]/85 to-[#12161E]/92" },
  ranked: { icon: ChevronsUp, sub: "Climb the Ranks", grad: "from-[#4A1C24]/85 via-[#2B161C]/85 to-[#12161E]/92" },
  mission: { icon: ClipboardList, sub: "Complete Objectives", grad: "from-[#232D47]/85 via-[#192030]/85 to-[#12161E]/92" },
};

const ALERTS = [
  { id: "a1", title: "Daily Mission", desc: "Win 1 Match to claim +150 Credits." },
  { id: "a2", title: "Sector Ops", desc: "Golden Kalash vault live in Ladakh Outpost." },
  { id: "a3", title: "Squad Rooms", desc: "Host or join a live 6-player room anytime." },
];

class ViewportErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          className="absolute inset-0 flex items-center justify-center bg-[#0D1014] text-xs uppercase tracking-widest text-[#64748B]"
          aria-label="3D Viewport Fallback"
        >
          3D Viewport Standby
        </div>
      );
    }
    return this.props.children;
  }
}

export function LobbyScreen() {
  const {
    setScreen,
    authUser,
    socketStatus,
    profile,
    bankedCoins,
    dailyClaimedToday,
    houseState,
    loadout,
    settings,
    updateSettings,
    selectedMode,
    setSelectedMode,
    activeMenu,
    setActiveMenu,
    launchMatch,
    multiplayerRoom,
  } = useGame();

  const lobbyActionsRef = useRef(null);
  const overlayRef = useRef(null);

  // Panels lean toward the pointer like a physical console
  useEffect(() => {
    if (settings.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const overlay = overlayRef.current;
    const onPointerMove = (e) => {
      overlay?.style.setProperty("--lean-x", (e.clientX / window.innerWidth - 0.5).toFixed(3));
      overlay?.style.setProperty("--lean-y", (e.clientY / window.innerHeight - 0.5).toFixed(3));
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      overlay?.style.removeProperty("--lean-x");
      overlay?.style.removeProperty("--lean-y");
    };
  }, [settings.reducedMotion]);

  const [touchRun, setTouchRun] = useState(false);
  const [touchCrouch, setTouchCrouch] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [launchStep, setLaunchStep] = useState("idle");
  const touchEnabled = useIsTouchEnabled(settings.touchControls);
  const graphicsPref = settings.graphicsQuality || "medium";
  const cameraPref = settings.cameraMode || "tps";

  const shortPlayLabel =
    selectedMode === "training-ground"
      ? "Play Training"
      : selectedMode === "mission"
        ? "Play Mission"
        : selectedMode === "squad"
          ? "Play Squad Mode"
          : "Play Solo Survival";
  const levelXp = (Number(profile.xp) || 0) % 100;
  const rankTitle =
    profile.level >= 8 ? "Commander" : profile.level >= 5 ? "Sergeant" : profile.level >= 3 ? "Corporal" : "Recruit";
  const secondaryWeapon = weaponById(loadout.secondaryWeaponId);
  const houseBlockCount = houseState?.customBlocks?.length || 0;
  const liveConnected = socketStatus === "connected";
  const roomCountLabel = multiplayerRoom?.players?.length
    ? `${multiplayerRoom.players.length} In Room`
    : "Solo / Local";
  const activeOp =
    CHARACTER_ARCHETYPES.find((c) => c.id === loadout.characterArchetype) || CHARACTER_ARCHETYPES[0];
  const portrait = useMemo(() => ({ ...activeOp, look: loadout }), [activeOp, loadout]);
  const weapon = weaponById(loadout.primaryWeaponId);
  const armor = armorById(loadout.armorId);
  const scope = scopeById(loadout.scopeId);

  const handlePlay = async () => {
    playClick();
    if (multiplayerRoom?.code) {
      if (multiplayerRoom.isLocal) {
        await executeMatchLaunch({
          alias: profile.alias,
          isAuthenticated: Boolean(authUser),
          isBusyInMatch: false,
          mode: multiplayerRoom.mode || selectedMode,
          existingRoomCode: multiplayerRoom.code,
          serverConnected: false,
          cameraPreference: cameraPref,
          graphicsQuality: graphicsPref,
          onStep: setLaunchStep,
        });
        setLaunchStep("idle");
        launchMatch(multiplayerRoom.mode || selectedMode);
        return;
      }
      const sock = getSocket();
      if (multiplayerRoom.hostSocketId === sock.id) {
        sock.emit("room:start", { code: multiplayerRoom.code }, (res) => {
          if (res?.ok) launchMatch(res.room.mode);
          else setActiveMenu("multiplayer");
        });
      } else {
        setActiveMenu("multiplayer");
      }
      return;
    }

    const result = await executeMatchLaunch({
      alias: profile.alias,
      isAuthenticated: Boolean(authUser),
      isBusyInMatch: false,
      mode: selectedMode,
      existingRoomCode: null,
      serverConnected: liveConnected,
      cameraPreference: cameraPref,
      graphicsQuality: graphicsPref,
      onStep: setLaunchStep,
    });
    setLaunchStep("idle");
    if (result.ok) {
      launchMatch(selectedMode);
    }
  };

  return (
    <Item3DStage reducedMotion={settings.reducedMotion}>
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#0D1014] text-[#F1F5F9] lg:h-screen lg:overflow-hidden">
      {/* Live Playable 3D Tactical Courtyard & Hero Launchpad */}
      <ViewportErrorBoundary>
        <Suspense
          fallback={
            <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-[#070A0F]">
              <div className="h-2 w-48 -skew-x-20 overflow-hidden border border-[#F2A900]/75 bg-[#0A0E16]">
                <div className="h-full w-2/3 animate-pulse bg-gradient-to-r from-[#D97706] via-[#F2A900] to-[#FDE047]" />
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FDE68A]">
                Loading 3D Hangar...
              </span>
            </div>
          }
        >
          <LobbyScene3D
            loadout={loadout}
            houseState={houseState}
            timeOfDay={settings.timeOfDay || "evening"}
            activeMenu={activeMenu}
            graphicsPreset={settings.graphicsPreset}
            controlsEnabled={!activeMenu}
            lobbyActionsRef={lobbyActionsRef}
          />
        </Suspense>
      </ViewportErrorBoundary>

      {touchEnabled && !activeMenu && (
        <TouchLobbyOverlay
          sprinting={touchRun}
          crouching={touchCrouch}
          onMove={(strafe, fwd) => lobbyActionsRef.current?.setTouchMove?.(strafe, fwd)}
          onToggleRun={() => setTouchRun(Boolean(lobbyActionsRef.current?.toggleRun?.()))}
          onJump={() => lobbyActionsRef.current?.jump?.()}
          onToggleCrouch={() => setTouchCrouch(Boolean(lobbyActionsRef.current?.toggleCrouch?.()))}
          onInspectGun={() => lobbyActionsRef.current?.inspectGun?.()}
        />
      )}

      {/* Main Lobby Overlay Matching Reference Architecture */}
      <div ref={overlayRef} className="pointer-events-none relative z-10 flex min-h-dvh flex-col justify-between lg:h-full">
        {/* TOP NAVIGATION BAR */}
        <header className="pointer-events-auto relative z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0A0E16]/94 via-[#0D121B]/80 to-transparent px-3 py-2 sm:px-5">
          {/* Left Logo */}
          <div className="flex shrink-0 items-center gap-2.5">
            <img
              src="/assets/logo.jpg"
              alt="AI Arena Logo"
              className="h-9 w-9 shrink-0 rounded-xs border border-[#F2A900]/80 bg-[#0A0D12] object-cover shadow-[0_0_14px_rgba(242,169,0,0.3)]"
            />
            <div className="leading-none">
              <h1 className="font-display text-xl font-black uppercase tracking-[0.12em] text-white whitespace-nowrap">
                AI ARENA
              </h1>
              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#CBD5E1] whitespace-nowrap">
                Bharat Sector Ops
              </p>
            </div>
          </div>

          {/* Center Horizontal Nav Pill Bar */}
          <nav
            aria-label="Lobby Navigation"
            className="panel-3d hidden items-center gap-0.5 border border-white/12 bg-[#0E131C]/82 px-2 py-1 backdrop-blur-md lg:flex"
          >
            <button
              type="button"
              onClick={() => { playClick(); setActiveMenu(null); }}
              className="lobby-skew-home flex items-center gap-1.5 bg-[#F2A900] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#0B0E14] whitespace-nowrap"
            >
              <Home className="h-3.5 w-3.5" /> Home
            </button>
            {[
              { id: "customize", label: "Customize", icon: Sliders },
              { id: "missions", label: "Missions", icon: Target },
              { id: "multiplayer", label: multiplayerRoom ? `Room ${multiplayerRoom.code}` : "Rooms", icon: Users },
              { id: "inventory", label: "Inventory", icon: Briefcase },
              { id: "leaderboard", label: "Leaderboard", icon: Trophy },
              { id: "controls", label: "Controls", icon: Keyboard },
              { id: "settings", label: "Settings", icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { playClick(); setShowAlerts(false); setActiveMenu(item.id); }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E2E8F0] transition-colors hover:text-[#F2A900] whitespace-nowrap"
                >
                  <Icon className="h-3.5 w-3.5 text-[#CBD5E1]" /> {item.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-label="Toggle Touch Navigation"
              onClick={() => { playClick(); updateSettings({ touchControls: settings.touchControls === "on" ? "off" : "on" }); }}
              className={`flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
                touchEnabled ? "text-[#F2A900]" : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
            </button>
          </nav>

          {/* Right Currency, Alerts & Avatar */}
          <div className="ui-3d relative flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => { playClick(); setShowAlerts(false); setActiveMenu(null); setScreen("home"); }}
              title="Enter Live Home Universe & Coin Vault"
              aria-label="Enter Live Home Universe and Coin Vault"
              className="flex items-center gap-1.5 border border-[#F2A900]/55 bg-[#121720]/85 px-2.5 py-1 font-mono text-xs font-bold text-white transition-colors hover:border-[#F2A900] hover:bg-[#1E2532] whitespace-nowrap"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#F2A900] text-[10px] font-black text-[#0A0D12]">
                ★
              </span>
              <span>{(profile.credits + bankedCoins).toLocaleString()}</span>
              <Plus className="h-3 w-3 text-[#F2A900]" />
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => {
                playClick();
                setShowProfileMenu(false);
                setShowAlerts((v) => !v);
              }}
              className="relative flex h-8 w-8 items-center justify-center border border-white/15 bg-[#121720]/85 text-white hover:border-[#F2A900]"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#EF4444] font-mono text-[9px] font-bold text-white">
                3
              </span>
            </button>

            <button
              type="button"
              aria-label="Player Profile Menu"
              aria-expanded={showProfileMenu}
              onClick={() => {
                playClick();
                setShowAlerts(false);
                setShowProfileMenu((v) => !v);
              }}
              className={`flex h-8 w-8 items-center justify-center border transition-colors ${
                showProfileMenu
                  ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                  : "border-white/20 bg-[#121720]/85 text-white hover:border-[#F2A900]"
              }`}
              title="Player Details & Daily Vault"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                playClick();
                setShowAlerts(false);
                setShowProfileMenu(false);
                setActiveMenu("auth");
              }}
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#F2A900]/80 bg-[#121720] hover:border-white"
              aria-label={profile.alias}
            >
              <Item3D item={portrait} still cover className="h-full w-full" />
            </button>

            {showProfileMenu && (
              <div
                className="lobby-glass absolute right-0 top-11 z-40 w-[276px] space-y-2 p-2.5 text-left shadow-2xl"
                role="region"
                aria-label="Player Details Menu"
              >
                {/* Daily Vault Stash Card (moved into navbar hamburger menu) */}
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setShowProfileMenu(false);
                    setActiveMenu(null);
                    setScreen("home");
                  }}
                  className="flex w-full items-center justify-between gap-2 border border-white/10 border-l-2 border-l-[#F2A900] bg-black/35 px-3 py-2 text-left transition-colors hover:border-[#F2A900]"
                >
                  <div>
                    <div className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F2A900]">
                      <Star className="h-3 w-3 fill-current" /> Daily Vault Coins
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-white">
                      {dailyClaimedToday ? "Claimed Today" : "Claim +150 Coins"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#CBD5E1]">
                      {dailyClaimedToday ? "1 / 1" : "0 / 1"}
                    </span>
                    <Gift className="h-5 w-5 text-[#F2A900]" />
                  </div>
                </button>

                {/* Profile & Rank Card (moved into navbar hamburger menu) */}
                <div className="border border-white/10 bg-black/35 p-2.5">
                  <div className="flex items-center gap-2.5">
                    <Item3D
                      item={portrait}
                      still
                      cover
                      className="h-14 w-14 rounded-xs border-2 border-[#A855F7]/70 bg-gradient-to-b from-[#2A3646] to-[#0A0D12]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-display text-sm font-black uppercase tracking-wider text-white">
                          {profile.alias}
                        </span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${authUser ? "bg-emerald-400 shadow-[0_0_6px_#34D399]" : "bg-[#F2A900]"}`} />
                      </div>
                      <div className={`font-mono text-[10px] ${authUser ? "text-emerald-400" : "text-[#FDE68A]"}`}>
                        {authUser ? "Signed In" : "Local Profile"}
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[9px] text-[#CBD5E1]">
                        <span>Lv. {profile.level}</span>
                        <span>{levelXp} / 100 XP</span>
                      </div>
                      <div className="bar-3d mt-0.5 h-1.5 w-full bg-white/15">
                        <div className="h-full bg-[#F2A900]" style={{ width: `${levelXp}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
                    <div className="flex items-center gap-2">
                      <Shield className="h-5 w-5 text-[#D99B26]" />
                      <div className="leading-tight">
                        <div className="font-display text-xs font-black uppercase tracking-wider text-white">{rankTitle}</div>
                        <div className="font-mono text-[9px] text-[#94A3B8]">{100 - levelXp} XP to Lv. {profile.level + 1}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setShowProfileMenu(false);
                        setActiveMenu("auth");
                      }}
                      className="border border-white/20 bg-white/5 px-2 py-1 font-mono text-[9px] font-bold uppercase text-[#FDE68A] hover:border-[#F2A900] hover:text-white"
                    >
                      {authUser ? "Account" : "Sign In"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {showAlerts && (
              <div className="lobby-glass absolute right-0 top-11 z-40 w-64 p-3 text-left shadow-2xl" role="region" aria-label="Notifications Panel">
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1 font-mono text-[10px] uppercase tracking-wider text-[#F2A900]">
                  <span>Notifications</span>
                  <button type="button" onClick={() => setShowAlerts(false)} className="flat-btn text-[#94A3B8] hover:text-white">
                    Close
                  </button>
                </div>
                <ul className="space-y-1.5 text-[11px] text-[#CBD5E1]">
                  {ALERTS.map((a) => (
                    <li key={a.id} className="border-l-2 border-[#F2A900] pl-2">
                      <div className="font-bold text-white">{a.title}</div>
                      <div className="text-[10px] text-[#94A3B8]">{a.desc}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </header>

        {/* MIDDLE AREA: LEFT MODES (BOTTOM-ANCHORED) | OPEN 3D HERO | RIGHT LOADOUT (BOTTOM-ANCHORED) */}
        <div
          className={`flex flex-1 flex-col justify-end gap-3 px-3 pb-3 pt-1 transition-opacity duration-300 sm:px-5 lg:flex-row lg:items-end lg:justify-between ${
            activeMenu === "customize" ? "lg:invisible lg:opacity-0" : ""
          }`}
        >
          {/* LEFT COLUMN */}
          <div className="ui-3d lean-3d lean-3d-left pointer-events-auto flex w-full flex-col gap-2.5 lg:w-[330px]">
            {/* Season / Level Strip */}
            <div className="lobby-glass flex items-center gap-3 px-3 py-1.5 text-[11px]">
              <div className="flex items-center gap-2 border-r border-white/15 pr-3">
                <Shield className="h-5 w-5 text-[#F2A900]" />
                <div className="leading-tight">
                  <div className="font-bold uppercase tracking-wider text-white">Bharat Sector</div>
                  <div className="font-mono text-[9px] text-[#94A3B8]">{houseBlockCount} Home Blocks</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#F2A900]" />
                <div className="leading-tight">
                  <div className="font-bold uppercase tracking-wider text-white">{profile.alias}</div>
                  <div className="font-mono text-[9px] text-[#F2A900]">Lv. {profile.level}</div>
                </div>
              </div>
            </div>

            {/* Game Modes 2x3 Visual Grid */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-display text-sm font-black uppercase tracking-[0.14em] text-white">
                <span className="h-3.5 w-1 bg-[#F2A900]" />
                <span className="h-3.5 w-1 bg-[#F2A900]/55" />
                Game Modes
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Game Mode Selector">
                {/* Combined Solo / Squad Card with inline selector */}
                {(() => {
                  const isCombat = selectedMode === "solo-survival" || selectedMode === "squad" || !["mission", "training-ground"].includes(selectedMode);
                  const teamChoice = selectedMode === "squad" ? "squad" : "solo-survival";
                  return (
                    <div
                      className={`card-3d rounded-xs border bg-gradient-to-br from-[#4A3316]/85 via-[#221910]/85 to-[#12161E]/92 p-3 transition-all ${
                        isCombat
                          ? "is-lit border-[#F2A900]"
                          : "border-white/15 hover:border-[#F2A900]/65"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setSelectedMode(teamChoice);
                        }}
                        className="flat-btn flex w-full items-center gap-2.5 text-left"
                      >
                        <Crosshair className={`h-5 w-5 shrink-0 ${isCombat ? "text-[#F2A900]" : "text-white/90"}`} />
                        <div className="leading-tight">
                          <div className="text-xs font-black uppercase tracking-wider text-white">Solo / Squad</div>
                          <div className="mt-0.5 text-[9px] text-[#CBD5E1]/90">Choose solo survival or team squad</div>
                        </div>
                      </button>
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5" role="group" aria-label="Solo or Squad Selector">
                        {[
                          { id: "solo-survival", label: "Solo", icon: Crosshair },
                          { id: "squad", label: "Squad", icon: Users },
                        ].map((opt) => {
                          const OptIcon = opt.icon;
                          const chosen = selectedMode === opt.id || (opt.id === "solo-survival" && isCombat && selectedMode !== "squad");
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                playClick();
                                setSelectedMode(opt.id);
                              }}
                              className={`flex items-center justify-center gap-1.5 border py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                                chosen
                                  ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                                  : "border-white/20 bg-black/35 text-[#E2E8F0] hover:border-[#F2A900]/65"
                              }`}
                            >
                              <OptIcon className="h-3 w-3" /> {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Mission & Training Cards */}
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "mission", label: "Mission", sub: "Complete Objectives", icon: ClipboardList, grad: MODE_META.mission.grad },
                    { id: "training-ground", label: "Training", sub: "Learn & Practice", icon: GraduationCap, grad: MODE_META["training-ground"].grad },
                  ].map((m) => {
                    const active = m.id === selectedMode;
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          playClick();
                          setSelectedMode(m.id);
                        }}
                        className={`group relative flex h-[76px] flex-col justify-between overflow-hidden rounded-xs border bg-gradient-to-br p-2.5 text-left transition-all ${m.grad} ${
                          active
                            ? "is-lit border-[#F2A900]"
                            : "border-white/15 hover:border-[#F2A900]/65"
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${active ? "text-[#F2A900]" : "text-white/90"}`} />
                        <div className="leading-tight">
                          <div className="text-xs font-black uppercase tracking-wider text-white">{m.label}</div>
                          <div className="mt-0.5 text-[9px] text-[#CBD5E1]/90">{m.sub}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Slanted Gold PLAY Button + Slanted ROOM Button */}
            <div className="mt-1 flex items-center gap-1">
              <div className="skew-extrude skew-extrude-gold flex flex-1">
              <button
                type="button"
                onClick={handlePlay}
                className="flat-btn lobby-skew-cta flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-b from-[#FFD65A] to-[#EE9F00] px-4 font-display text-sm font-black uppercase tracking-[0.1em] text-[#0B0E14]"
              >
                <Play className="h-4 w-4 shrink-0 fill-current" /> {shortPlayLabel}
              </button>
              </div>
              <div className="skew-extrude flex">
              <button
                type="button"
                onClick={() => { playClick(); setActiveMenu("multiplayer"); }}
                className="flat-btn lobby-skew-btn flex h-12 w-28 items-center justify-center gap-1.5 border border-white/25 bg-[#121822]/88 font-display text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition-colors hover:border-[#F2A900] hover:text-[#F2A900]"
              >
                <DoorOpen className="h-4 w-4" /> Room
              </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (Loadout anchored at bottom-right; player details live in top navbar hamburger menu) */}
          <div className="ui-3d lean-3d lean-3d-right pointer-events-auto flex w-full flex-col gap-2 lg:w-[280px]">
            {/* Loadout Card */}
            <div className="lobby-glass p-2.5">
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1">
                <div className="flex items-center gap-1 font-display text-xs font-black uppercase tracking-wider text-white">
                  <span className="h-3 w-0.5 bg-[#F2A900]" />
                  <span className="h-3 w-0.5 bg-[#F2A900]/55" />
                  Loadout
                </div>
                <button
                  type="button"
                  onClick={() => { playClick(); setActiveMenu("customize"); }}
                  className="flat-btn font-mono text-[9px] font-bold uppercase tracking-wider text-[#F2A900] hover:text-white"
                >
                  Edit
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-1">
                  <Item3D item={weapon} paused={Boolean(activeMenu)} className="h-12 w-20" />
                  <div className="min-w-0 flex-1 text-right leading-tight">
                    <div className="font-mono text-[9px] text-[#94A3B8]">Primary</div>
                    <div className="truncate font-bold text-white">{weapon.name}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-1">
                  <Item3D item={armor} paused={Boolean(activeMenu)} className="h-12 w-20" />
                  <div className="min-w-0 flex-1 text-right leading-tight">
                    <div className="font-mono text-[9px] text-[#94A3B8]">Armor</div>
                    <div className="truncate font-bold text-white">{armor.name}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-1">
                  <Item3D item={scope} paused={Boolean(activeMenu)} className="h-12 w-20" />
                  <div className="min-w-0 flex-1 text-right leading-tight">
                    <div className="font-mono text-[9px] text-[#94A3B8]">Scope</div>
                    <div className="truncate font-bold text-[#7DD3FC]">{scope.name}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Item3D item={secondaryWeapon} paused={Boolean(activeMenu)} className="h-12 w-20" />
                  <div className="min-w-0 flex-1 text-right leading-tight">
                    <div className="font-mono text-[9px] text-[#94A3B8]">Sidearm</div>
                    <div className="truncate font-bold text-white">{secondaryWeapon.name}</div>
                  </div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2">
                <div className="flex items-center gap-0.5 well-3d rounded-xs border border-white/10 bg-black/30 p-0.5" role="group" aria-label="Graphics Quality">
                  {["low", "medium", "high"].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => { playClick(); updateSettings({ graphicsQuality: q }); }}
                      className={`flex-1 py-0.5 font-mono text-[8px] font-bold uppercase transition-colors ${
                        graphicsPref === q ? "bg-[#F2A900] text-[#0B0E14]" : "text-[#94A3B8] hover:text-white"
                      }`}
                    >
                      {q === "medium" ? "MED" : q.toUpperCase()}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-0.5 well-3d rounded-xs border border-white/10 bg-black/30 p-0.5" role="group" aria-label="Camera Perspective">
                  {["tps", "fps"].map((cm) => (
                    <button
                      key={cm}
                      type="button"
                      onClick={() => { playClick(); updateSettings({ cameraMode: cm }); }}
                      className={`flex-1 py-0.5 font-mono text-[8px] font-bold uppercase transition-colors ${
                        cameraPref === cm ? "bg-sky-400 text-[#0B0E14]" : "text-[#94A3B8] hover:text-white"
                      }`}
                    >
                      {cm.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              {launchStep !== "idle" && (
                <div className="mt-1.5 rounded-xs border border-[#F2A900]/40 bg-[#F2A900]/10 px-2 py-1 text-center font-mono text-[9px] font-bold uppercase tracking-wider text-[#FDE68A]">
                  {MATCH_LAUNCH_LABELS[launchStep]}
                </div>
              )}
              <button
                type="button"
                onClick={() => { playClick(); setActiveMenu("customize"); }}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 edge-gold bg-[#F2A900] py-2 font-display text-xs font-black uppercase tracking-[0.12em] text-[#0B0E14] transition-colors hover:bg-[#FFC233]"
              >
                <Settings className="h-3.5 w-3.5" /> Modify Loadout
              </button>
              <button
                type="button"
                onClick={() => { playClick(); setActiveMenu(null); setScreen("home"); }}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 border border-[#F2A900]/55 bg-[#121926]/90 py-1.5 font-display text-[11px] font-black uppercase tracking-[0.12em] text-[#FDE68A] transition-colors hover:border-[#F2A900] hover:bg-[#1E293B]"
              >
                <Home className="h-3.5 w-3.5 text-[#F2A900]" /> Enter Home Universe
              </button>
            </div>
          </div>
        </div>

        {/* BOTTOM STATUS BAR */}
        <footer className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0A0E16]/88 px-3 py-1.5 font-mono text-[10px] text-[#CBD5E1] backdrop-blur-md sm:px-5">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="inline-flex items-end gap-0.5" aria-hidden="true">
              <span className={`h-1.5 w-0.5 ${liveConnected ? "bg-emerald-400" : "bg-[#F2A900]"}`} />
              <span className={`h-2 w-0.5 ${liveConnected ? "bg-emerald-400" : "bg-[#F2A900]/70"}`} />
              <span className={`h-3 w-0.5 ${liveConnected ? "bg-emerald-400" : "bg-white/25"}`} />
            </span>
            <span>{liveConnected ? "Server: Connected" : "Mode: Local / Offline Ready"}</span>
          </div>

          <div className="hidden items-center gap-3 uppercase tracking-wider text-[#CBD5E1]/90 md:flex">
            <span><kbd className="border border-white/25 px-1 text-white">W</kbd><kbd className="border border-white/25 px-1 text-white">A</kbd><kbd className="border border-white/25 px-1 text-white">S</kbd><kbd className="border border-white/25 px-1 text-white">D</kbd> Move</span>
            <span className="text-white/25">|</span>
            <span>Aim</span>
            <span className="text-white/25">|</span>
            <span>Shoot</span>
            <span className="text-white/25">|</span>
            <span><kbd className="border border-white/25 px-1 text-white">R</kbd> Reload</span>
            <span className="text-white/25">|</span>
            <span><kbd className="border border-white/25 px-1 text-white">C</kbd> Crouch</span>
            <span className="text-white/25">|</span>
            <span><kbd className="border border-white/25 px-1 text-white">Space</kbd> Jump</span>
          </div>

          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <div
              className="well-3d flex items-center border border-white/15 bg-black/30 p-0.5"
              role="group"
              aria-label="Lobby Time of Day"
            >
              {[
                { id: "morning", label: "Morning", icon: Sunrise },
                { id: "day", label: "Day", icon: Sun },
                { id: "evening", label: "Evening", icon: Sunset },
                { id: "night", label: "Night", icon: Moon },
              ].map((m) => {
                const Icon = m.icon;
                const active = (settings.timeOfDay || "evening") === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={`${m.label} Sky`}
                    aria-label={`${m.label} Sky`}
                    onClick={() => { playClick(); updateSettings({ timeOfDay: m.id }); }}
                    className={`flex h-5 w-5 items-center justify-center transition-colors ${
                      active ? "bg-[#F2A900] text-[#0B0E14]" : "text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                  </button>
                );
              })}
            </div>
            <Users className="h-3.5 w-3.5 text-[#F2A900]" />
            <span>{roomCountLabel}</span>
          </div>
        </footer>
      </div>

      {/* Menu Dialogs (Customize, Missions, Rooms, Inventory, Leaderboard, Controls, Settings, Auth) */}
      <LobbyModals />
    </div>
    </Item3DStage>
  );
}
