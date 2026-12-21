import React, { Suspense, lazy, useRef, useState } from "react";
import { CHARACTER_ARCHETYPES, GAME_MODES, armorById, outfitById, scopeById, weaponById } from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { playClick } from "../../utils/audio3d.js";
import { getSocket } from "../../services/socketService.js";
import { TouchLobbyOverlay, useIsTouchEnabled } from "../game3d/TouchNavControls.jsx";
import { LobbyModals } from "./LobbyModals.jsx";
import {
  LobbyBottomActionBar,
  LobbyModePanel,
  LobbyPlayerInfoPanel,
  LobbyTopNav,
} from "./LobbyPanels.jsx";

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
          className="absolute inset-0 flex items-center justify-center bg-[#0A0D12] text-xs uppercase tracking-widest text-[#64748B]"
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
  const activeOp =
    CHARACTER_ARCHETYPES.find((c) => c.id === loadout.characterArchetype) || CHARACTER_ARCHETYPES[0];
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
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#0A0D12] text-[#F1F5F9] lg:h-screen lg:overflow-hidden">
      {/* Live Playable Third-Person 3D Tactical Command Showcase */}
      <ViewportErrorBoundary>
        <Suspense
          fallback={
            <div className="fixed inset-0 flex items-center justify-center bg-[#0A0D12] font-mono text-xs uppercase tracking-widest text-[#94A3B8]">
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

      {/* Subtle Cinematic Edge Vignette Framing the Center 3D Hero */}
      <div
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(10,13,18,0) 48%, rgba(8,11,16,0.52) 100%)",
        }}
        aria-hidden="true"
      />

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

      {/* Futuristic Tactical Command Center Overlay */}
      <div className="pointer-events-none relative z-10 flex min-h-dvh flex-col justify-between gap-3 p-3 sm:p-4 lg:h-full">
        <LobbyTopNav
          profile={profile}
          multiplayerRoom={multiplayerRoom}
          touchEnabled={touchEnabled}
          touchSetting={settings.touchControls}
          onOpenMenu={(menu) => setActiveMenu(menu)}
          onToggleTouch={(val) => updateSettings({ touchControls: val })}
        />

        {/* Middle Row: Left Mode Selector | Open Center 3D Hero | Right Player Info */}
        <div className="my-auto flex flex-col items-stretch justify-between gap-3 lg:flex-row lg:items-center">
          <LobbyModePanel
            modes={GAME_MODES}
            selectedMode={selectedMode}
            onSelectMode={(modeId) => setSelectedMode(modeId)}
          />

          <LobbyPlayerInfoPanel
            profile={profile}
            activeOp={activeOp}
            weapon={weapon}
            armor={armor}
            scope={scope}
            outfit={outfit}
            onModifyLoadout={() => setActiveMenu("customize")}
            onOpenMissions={() => setActiveMenu("missions")}
          />
        </div>

        <LobbyBottomActionBar
          currentMode={currentMode}
          multiplayerRoom={multiplayerRoom}
          onPlay={handlePlay}
          onOpenRoom={() => {
            playClick();
            setActiveMenu("multiplayer");
          }}
        />
      </div>

      {/* Menu Dialogs (Customize, Missions, Rooms, Inventory, Leaderboard, Controls, Settings, Auth) */}
      <LobbyModals />
    </div>
  );
}
