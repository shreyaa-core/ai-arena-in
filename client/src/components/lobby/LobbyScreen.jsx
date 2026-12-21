import React, { Suspense, lazy, useRef, useState } from "react";
import { Play, Settings, Shield, Sliders, Trophy, User, Briefcase, Target, Keyboard, Gamepad2, Users } from "lucide-react";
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
      if (multiplayerRoom.isLocal) {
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

      {/* Landing Overlay UI Shell — PUBG-Style Minimal Tactical Layout */}
      <div className="pointer-events-none relative z-10 flex min-h-dvh flex-col justify-between gap-4 p-3 sm:p-4 md:p-5 lg:h-full">
        {/* Top Bar: Clean Translucent PUBG Navigation Strip */}
        <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#0A0D12]/92 via-[#0A0D12]/65 to-transparent px-3 py-2.5 sm:px-4 2xl:flex-nowrap">
          <div className="flex min-w-0 flex-wrap items-center gap-3 2xl:flex-nowrap 2xl:gap-5">
            <div className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-7 w-1 flex-col overflow-hidden rounded-xs" aria-hidden="true">
                <span className="flex-1 bg-[#FF9933]" />
                <span className="flex-1 bg-white" />
                <span className="flex-1 bg-[#138808]" />
              </div>
              <img
                src="/assets/logo.jpg"
                alt="AI Arena Logo"
                className="h-9 w-9 shrink-0 rounded-xs border border-[#F2A900]/80 bg-[#0D1014] object-cover shadow-[0_0_12px_rgba(242,169,0,0.28)]"
              />
              <div className="leading-none">
                <h1 className="font-display text-xl font-black uppercase tracking-[0.14em] text-white whitespace-nowrap drop-shadow">
                  AI ARENA
                </h1>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#F2A900] whitespace-nowrap">
                  Bharat Sector Ops · Jai Hind
                </p>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-0.5 border-l border-white/15 pl-2 2xl:flex-nowrap 2xl:gap-1" aria-label="Lobby Navigation">
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("customize"); }}>
                <Sliders className="h-3.5 w-3.5 text-[#F2A900]" /> Customize
              </Button>
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("missions"); }}>
                <Target className="h-3.5 w-3.5" /> Missions
              </Button>
              <Button
                variant={multiplayerRoom ? "default" : "ghost"}
                size="sm"
                className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] hover:border-[#F2A900] whitespace-nowrap"
                onClick={() => { playClick(); setActiveMenu("multiplayer"); }}
              >
                <Users className="h-3.5 w-3.5" />
                {multiplayerRoom
                  ? `Room ${multiplayerRoom.code} (${multiplayerRoom.players?.length || 1}/${multiplayerRoom.maxPlayers || 6})`
                  : "Rooms"}
              </Button>
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("inventory"); }}>
                <Briefcase className="h-3.5 w-3.5" /> Inventory
              </Button>
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("leaderboard"); }}>
                <Trophy className="h-3.5 w-3.5" /> Leaderboard
              </Button>
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("controls"); }}>
                <Keyboard className="h-3.5 w-3.5" /> Controls
              </Button>
              <Button variant="ghost" size="sm" className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap" onClick={() => { playClick(); setActiveMenu("settings"); }}>
                <Settings className="h-3.5 w-3.5" /> Settings
              </Button>
              <Button
                variant={touchEnabled ? "default" : "ghost"}
                size="sm"
                className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] hover:border-[#F2A900] whitespace-nowrap"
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
            <div className="border-l-2 border-[#F2A900] bg-[#0D1014]/75 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-[#F2A900] backdrop-blur-xs whitespace-nowrap">
              Credits: <strong className="text-white">{profile.credits}</strong>
            </div>

            <button
              type="button"
              onClick={() => { playClick(); setActiveMenu("auth"); }}
              className="flex items-center gap-2 border border-white/15 bg-[#0D1014]/75 px-3 py-1 text-left backdrop-blur-xs whitespace-nowrap transition-colors hover:border-[#F2A900]"
            >
              <User className="h-4 w-4 text-[#F2A900]" />
              <div className="leading-tight">
                <div className="text-xs font-bold uppercase tracking-wider text-white">{profile.alias}</div>
                <div className="font-mono text-[10px] text-[#F2A900]">Lv.{profile.level}</div>
              </div>
            </button>
          </div>
        </header>

        {/* Bottom PUBG Command Layout: Left START/PLAY Stack, Center Hint, Right Operator & Loadout */}
        <div className="mt-auto flex flex-col items-stretch justify-between gap-4 lg:flex-row lg:items-end">
          {/* Bottom-Left: Signature PUBG Mode Tabs + Gold PLAY Button */}
          <div className="pointer-events-auto w-full space-y-2.5 lg:max-w-[360px]">
            <div className="border border-white/12 bg-[#0B0F14]/78 p-2.5 backdrop-blur-xs">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#94A3B8]">
                <span>Select Mode</span>
                <span className="font-mono text-[#F2A900]">{currentMode.capacity}</span>
              </div>

              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3" role="radiogroup" aria-label="Game Mode Selector">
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
                      className={`border px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-wider transition-all ${
                        active
                          ? "border-[#F2A900] bg-[#F2A900]/20 text-white shadow-[inset_2px_0_0_#F2A900]"
                          : "border-white/10 bg-[#141A22]/75 text-[#9AA5B4] hover:border-white/30 hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[#CBD5E1]/85">{currentMode.description}</p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="hero"
                size="lg"
                className="h-12 w-full rounded-none border-b-2 border-[#B47A00] bg-[#F2A900] font-display text-base font-black uppercase tracking-[0.14em] text-[#0A0D12] shadow-[0_6px_28px_rgba(242,169,0,0.38)] hover:bg-[#FFC233]"
                onClick={handlePlay}
              >
                <Play className="h-4 w-4 fill-current" /> Play {currentMode.label}
              </Button>
              {["battle-royale", "squad", "ranked"].includes(selectedMode) && (
                <Button
                  variant="outline"
                  size="lg"
                  className="h-12 rounded-none border-white/25 bg-[#0B0F14]/80 font-bold uppercase tracking-wider text-white hover:border-[#F2A900] hover:text-[#F2A900]"
                  onClick={() => setActiveMenu("multiplayer")}
                >
                  <Shield className="h-4 w-4" /> Room
                </Button>
              )}
            </div>
          </div>

          {/* Center Minimal Floating Control Hint */}
          <div className="pointer-events-none hidden flex-col items-center pb-1 lg:flex">
            <div className="whitespace-nowrap bg-[#0A0D12]/55 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E8F0]/80 backdrop-blur-xs">
              WASD Move · Shift/Z Run · C Crouch · G Gun · R Reload
            </div>
          </div>

          {/* Bottom-Right: Compact PUBG Operator Card + Active Loadout */}
          <div className="pointer-events-auto flex w-full flex-col gap-2 lg:max-w-[300px]">
            <div className="flex items-center justify-between gap-2 border border-white/12 bg-[#0B0F14]/78 p-2 backdrop-blur-xs" role="group" aria-label="User Character">
              {(() => {
                const activeOp =
                  CHARACTER_ARCHETYPES.find((c) => c.id === loadout.characterArchetype) || CHARACTER_ARCHETYPES[0];
                return (
                  <>
                    <div className="flex min-w-0 items-center gap-2.5 text-left text-xs text-white">
                      {activeOp.thumbUrl && (
                        <img
                          src={activeOp.thumbUrl}
                          alt={profile.alias}
                          className="h-10 w-10 shrink-0 rounded-xs border border-[#F2A900]/70 object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-bold uppercase tracking-wider">{profile.alias}</div>
                        <div className="truncate font-mono text-[10px] text-[#F2A900]">
                          {activeOp.name} · {activeOp.gender}
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 rounded-none border-[#F2A900]/70 bg-[#F2A900]/12 text-[10px] font-bold uppercase tracking-wider text-[#F2A900] hover:bg-[#F2A900] hover:text-[#0A0D12]"
                      onClick={() => {
                        playClick();
                        setActiveMenu("customize");
                      }}
                    >
                      <Sliders className="h-3 w-3" /> Modify
                    </Button>
                  </>
                );
              })()}
            </div>

            <div className="border border-white/12 bg-[#0B0F14]/75 p-2.5 text-[11px] backdrop-blur-xs">
              <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
                <span>Active Loadout</span>
                <span className="text-[#F2A900]">{outfit.name}</span>
              </div>
              <div className="space-y-0.5 text-[#CBD5E1]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8F9AA8]">Primary</span>
                  <span className="truncate font-semibold text-white">{weapon.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8F9AA8]">Armor</span>
                  <span className="truncate font-semibold text-white">{armor.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8F9AA8]">Scope Optic</span>
                  <span className="truncate font-semibold text-[#7DD3FC]">{scope.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8F9AA8]">Sector Rank</span>
                  <span className="font-mono text-[#F2A900]">Lv. {profile.level} · Bharat Ops</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <LobbyModals />
    </div>
  );
}
