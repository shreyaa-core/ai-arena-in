import React, { Suspense, lazy, useRef, useState } from "react";
import { Play, Settings, Shield, Sliders, Trophy, User, Briefcase, Target, Keyboard, Gamepad2, Users, ChevronLeft, ChevronRight } from "lucide-react";
import { CHARACTER_ARCHETYPES, GAME_MODES, armorById, outfitById, scopeById, weaponById } from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { playClick } from "../../utils/audio3d.js";
import { getSocket } from "../../services/socketService.js";
import { TouchLobbyOverlay, useIsTouchEnabled } from "../game3d/TouchNavControls.jsx";
import { Button } from "../ui/button.jsx";
import { LobbyModals } from "./LobbyModals.jsx";

const LobbyScene3D = lazy(() =>
  import("../../game3d/LobbyScene3D.jsx").then((m) => ({ default: m.LobbyScene3D })),
);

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
    profile,
    loadout,
    updateLoadout,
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
  const [touchRun, setTouchRun] = useState(false);
  const [touchCrouch, setTouchCrouch] = useState(false);
  const touchEnabled = useIsTouchEnabled(settings.touchControls);

  const currentMode = GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];
  const weapon = weaponById(loadout.primaryWeaponId);
  const armor = armorById(loadout.armorId);
  const outfit = outfitById(loadout.outfitId);
  const scope = scopeById(loadout.scopeId);

  const handlePlay = () => {
    playClick();
    if (multiplayerRoom?.code) {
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
    if (["battle-royale", "squad", "ranked"].includes(selectedMode)) {
      setActiveMenu("multiplayer");
      return;
    }
    launchMatch(selectedMode);
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#0D1014] text-[#E6EBF2] lg:h-screen lg:overflow-hidden">
      {/* Live Playable Third-Person 3D Outpost Alley Landing Viewport */}
      <ViewportErrorBoundary>
        <Suspense
          fallback={
            <div className="fixed inset-0 flex items-center justify-center bg-[#0D1014] font-mono text-xs uppercase tracking-widest text-[#94A3B8]">
              Loading 3D Hangar...
            </div>
          }
        >
          <LobbyScene3D
            loadout={loadout}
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

      {/* Landing Overlay UI Shell */}
      <div className="pointer-events-none relative z-10 flex min-h-dvh flex-col justify-between gap-4 p-3 sm:p-4 md:p-5 lg:h-full">
        {/* Top Bar: Logo, Navigation, Profile & Currency */}
        <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-[#2A3340] bg-[#0D1014]/88 px-2.5 py-2 sm:px-3.5 2xl:flex-nowrap">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 2xl:flex-nowrap 2xl:gap-4">
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex h-7 w-1.5 flex-col overflow-hidden rounded-xs" aria-hidden="true">
                <span className="flex-1 bg-[#FF9933]" />
                <span className="flex-1 bg-white" />
                <span className="flex-1 bg-[#138808]" />
              </div>
              <img
                src="/assets/logo.jpg"
                alt="AI Arena Logo"
                className="h-9 w-9 shrink-0 rounded border border-[#D99B26]/70 bg-[#0D1014] object-cover"
              />
              <div className="leading-tight">
                <h1 className="font-display text-lg font-bold uppercase tracking-[0.1em] text-white whitespace-nowrap">
                  AI ARENA
                </h1>
                <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#FF9933] whitespace-nowrap">
                  Bharat Sector Ops · Jai Hind
                </p>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-0.5 2xl:flex-nowrap" aria-label="Lobby Navigation">
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("customize"); }}>
                <Sliders className="h-3.5 w-3.5" /> Customize
              </Button>
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("missions"); }}>
                <Target className="h-3.5 w-3.5" /> Missions
              </Button>
              <Button
                variant={multiplayerRoom ? "default" : "ghost"}
                size="sm"
                className="px-2 text-[11px] whitespace-nowrap"
                onClick={() => { playClick(); setActiveMenu("multiplayer"); }}
              >
                <Users className="h-3.5 w-3.5" />
                {multiplayerRoom
                  ? `Room ${multiplayerRoom.code} (${multiplayerRoom.players?.length || 1}/${multiplayerRoom.maxPlayers || 6})`
                  : "Rooms"}
              </Button>
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("inventory"); }}>
                <Briefcase className="h-3.5 w-3.5" /> Inventory
              </Button>
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("leaderboard"); }}>
                <Trophy className="h-3.5 w-3.5" /> Leaderboard
              </Button>
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("controls"); }}>
                <Keyboard className="h-3.5 w-3.5" /> Controls
              </Button>
              <Button variant="ghost" size="sm" className="px-2 text-[11px] whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("settings"); }}>
                <Settings className="h-3.5 w-3.5" /> Settings
              </Button>
              <Button
                variant={touchEnabled ? "default" : "ghost"}
                size="sm"
                className="px-2 text-[11px] whitespace-nowrap"
                aria-label="Toggle Touch Navigation"
                onClick={() => {
                  playClick();
                  updateSettings({ touchControls: settings.touchControls === "on" ? "off" : "on" });
                }}
              >
                <Gamepad2 className="h-3.5 w-3.5" /> Touch
              </Button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="border border-[#2C3542] bg-[#151B22] px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider text-[#D99B26] whitespace-nowrap">
              Credits: <strong className="text-white">{profile.credits}</strong>
            </div>

            <button
              type="button"
              onClick={() => { playClick(); setActiveMenu("auth"); }}
              className="flex items-center gap-2 border border-[#2C3542] bg-[#151B22] px-3 py-1 text-left whitespace-nowrap hover:border-[#D99B26]"
            >
              <User className="h-4 w-4 text-[#D99B26]" />
              <div className="leading-tight">
                <div className="text-xs font-bold uppercase tracking-wide text-white">{profile.alias}</div>
                <div className="font-mono text-[11px] text-[#8F9AA8]">Lv.{profile.level}</div>
              </div>
            </button>
          </div>
        </header>

        {/* Lower Left Loadout Readout, Center Roster Strip & Lower Right Mode Selector + Play */}
        <div className="mt-auto flex flex-col items-stretch justify-between gap-4 lg:flex-row lg:items-end">
          {/* Compact Equipped Operator Readout */}
          <div className="pointer-events-auto w-full border border-[#2B3440] bg-[#12171D]/90 p-2.5 text-xs sm:p-3.5 lg:max-w-xs">
            <div className="mb-2 flex items-center justify-between border-b border-[#252E39] pb-1.5 font-mono text-[11px] uppercase tracking-wider text-[#8F9AA8]">
              <span>Active Loadout</span>
              <span className="text-[#D99B26]">{outfit.name}</span>
            </div>
            <div className="space-y-1 text-[#CBD5E1]">
              <div className="flex justify-between">
                <span className="text-[#8F9AA8]">Primary</span>
                <span className="font-semibold text-white">{weapon.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8F9AA8]">Armor</span>
                <span className="font-semibold text-white">{armor.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8F9AA8]">Scope Optic</span>
                <span className="font-semibold text-[#7DD3FC]">{scope.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8F9AA8]">Sector Rank</span>
                <span className="font-mono text-[#D99B26]">Lv. {profile.level} · Bharat Ops</span>
              </div>
            </div>
          </div>

          {/* Squad Roster Selector Strip + Interactive Walk Hint */}
          <div className="pointer-events-auto flex flex-col items-stretch gap-1.5 sm:items-center">
            <div className="hidden whitespace-nowrap border border-[#26303D] bg-[#0D1014]/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] md:block">
              WASD Move · Shift/Z Run · C Crouch · G Gun · R Reload
            </div>
            <div className="flex items-center gap-1.5 border border-[#2B3440] bg-[#10141A]/90 p-1.5" role="group" aria-label="Active Operator Selector">
              {(() => {
                const curIdx = Math.max(
                  0,
                  CHARACTER_ARCHETYPES.findIndex((c) => c.id === loadout.characterArchetype),
                );
                const activeOp = CHARACTER_ARCHETYPES[curIdx] || CHARACTER_ARCHETYPES[0];
                const stepOperator = (delta) => {
                  playClick();
                  const nextIdx = (curIdx + delta + CHARACTER_ARCHETYPES.length) % CHARACTER_ARCHETYPES.length;
                  updateLoadout({ characterArchetype: CHARACTER_ARCHETYPES[nextIdx].id });
                };
                return (
                  <>
                    <button
                      type="button"
                      aria-label="Previous Character"
                      onClick={() => stepOperator(-1)}
                      className="flex h-10 w-8 shrink-0 items-center justify-center border border-[#2B3440] bg-[#161C24] text-[#CBD5E1] hover:border-[#D99B26] hover:text-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setActiveMenu("customize");
                      }}
                      className="flex items-center gap-2.5 border border-[#D99B26] bg-[#3F4A3C] px-3 py-1.5 text-left text-xs text-white transition-colors hover:bg-[#495745]"
                    >
                      {activeOp.thumbUrl && (
                        <img
                          src={activeOp.thumbUrl}
                          alt={activeOp.name}
                          className="h-8 w-8 shrink-0 rounded-xs border border-[#3B4656] object-cover"
                        />
                      )}
                      <div>
                        <div className="font-bold uppercase tracking-wide">{activeOp.name}</div>
                        <div className="font-mono text-[10px] text-[#FBBF24]">{activeOp.gender} · {activeOp.role}</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Next Character"
                      onClick={() => stepOperator(1)}
                      className="flex h-10 w-8 shrink-0 items-center justify-center border border-[#2B3440] bg-[#161C24] text-[#CBD5E1] hover:border-[#D99B26] hover:text-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setActiveMenu("customize");
                      }}
                      className="border border-[#2E3744] bg-[#151C24] px-2.5 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FBBF24] hover:border-[#D99B26]"
                    >
                      Change
                    </button>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Right Tactical Launch Panel */}
          <div className="pointer-events-auto w-full border border-[#2E3744] bg-[#12171D]/92 p-3 sm:p-4 lg:max-w-md">
            <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-wider text-[#8F9AA8]">
              <span>Deployment Mode</span>
              <span className="font-mono text-[#D99B26]">{currentMode.capacity}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label="Game Mode Selector">
              {GAME_MODES.map((m) => {
                const active = m.id === selectedMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setSelectedMode(m.id);
                    }}
                    className={`border px-2.5 py-2 text-left text-xs font-semibold uppercase tracking-wide transition-colors ${
                      active
                        ? "border-[#D99B26] bg-[#3F4A3C] text-white"
                        : "border-[#28313D] bg-[#161C24] text-[#9AA5B4] hover:border-[#4B5842] hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-xs text-[#94A3B8]">{currentMode.description}</p>

            <div className="mt-3.5 flex items-center gap-2">
              <Button variant="hero" size="lg" className="w-full" onClick={handlePlay}>
                <Play className="h-4 w-4 fill-current" /> Play {currentMode.label}
              </Button>
              {["battle-royale", "squad", "ranked"].includes(selectedMode) && (
                <Button variant="outline" size="lg" onClick={() => setActiveMenu("multiplayer")}>
                  <Shield className="h-4 w-4" /> Room
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <LobbyModals />
    </div>
  );
}
