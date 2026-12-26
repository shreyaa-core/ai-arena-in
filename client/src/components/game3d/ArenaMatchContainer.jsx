import React, { useCallback, useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, RotateCcw } from "lucide-react";
import { useGame } from "../../context/GameContext.jsx";
import { CITY } from "../../game3d/city.js";
import { ArenaWorld3D } from "../../game3d/ArenaWorld3D.jsx";
import { getSocket } from "../../services/socketService.js";
import { playMatchOutcome, playRewardSound, startAmbientMusic, stopAmbientMusic } from "../../utils/audio3d.js";
import { Button } from "../ui/button.jsx";
import { GameHud3D } from "./GameHud3D.jsx";

class MatchViewportGuard extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: false };
  }
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    if (this.state.err) {
      return (
        <div className="flex h-full items-center justify-center bg-[#0D1014] text-xs uppercase tracking-widest text-[#8F9AA8]">
          3D Arena Simulation Active
        </div>
      );
    }
    return this.props.children;
  }
}

export function ArenaMatchContainer() {
  const {
    selectedMode,
    loadout,
    unlockedItemIds,
    settings,
    activeMission,
    multiplayerRoom,
    leaveMultiplayerRoom,
    setScreen,
    recordMatchOutcome,
    applyRewardDelta,
    updateLoadout,
    updateSettings,
  } = useGame();

  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    mag: 30,
    reserve: 120,
    reloading: false,
    kills: 0,
    aliveCount: CITY.enemies.length + 1,
    playerPos: { x: CITY.spawn.x, y: 0, z: CITY.spawn.z },
    headingRad: CITY.spawn.rotY + Math.PI,
    nearestTask: null,
    enemies: [],
    zoneRadius: CITY.zone.start,
    measuredFps: 60,
    sprinting: false,
    activeScopeId: loadout.scopeId || "scope-holo",
  });

  const [elapsedSec, setElapsedSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showFullMap, setShowFullMap] = useState(false);
  const [mapZoom, setMapZoom] = useState(1);
  const [unlockedTaskIds, setUnlockedTaskIds] = useState([]);
  const [damageMultiplier, setDamageMultiplier] = useState(1);
  const [hitmarkerVisible, setHitmarkerVisible] = useState(false);
  const [challengeToast, setChallengeToast] = useState("");
  const [matchResult, setMatchResult] = useState(null);
  const [matchRunKey, setMatchRunKey] = useState(0);
  const [remotePlayers, setRemotePlayers] = useState(() => {
    if (!multiplayerRoom?.players) return [];
    const sock = getSocket();
    return multiplayerRoom.players.filter((p) => p.socketId !== sock.id);
  });
  const [serverZoneRadius, setServerZoneRadius] = useState(null);
  const [serverPlayerVitals, setServerPlayerVitals] = useState(null);
  const combatActionsRef = useRef(null);

  useEffect(() => {
    startAmbientMusic();
    return () => stopAmbientMusic();
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (!paused && !matchResult) {
        setElapsedSec((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [paused, matchResult]);

  // Escape, Tab, Controls Guide (H/F1), Map (M), & Map Zoom ([ / ]) key listeners
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === "Escape" && !matchResult) {
        if (showControlsGuide) {
          setShowControlsGuide(false);
          return;
        }
        if (showFullMap) {
          setShowFullMap(false);
          return;
        }
        setPaused((p) => !p);
      }
      if (e.code === (settings.keybindings?.inventory || "Tab") && !matchResult) {
        e.preventDefault();
        setShowInventory((v) => !v);
      }
      if (
        (e.code === "KeyH" || e.code === "F1" || (e.key || "").toLowerCase() === "h") &&
        !matchResult &&
        !paused
      ) {
        e.preventDefault();
        setShowControlsGuide((v) => !v);
      }
      if (
        (e.code === (settings.keybindings?.map || "KeyM") || (e.key || "").toLowerCase() === "m") &&
        !matchResult &&
        !paused
      ) {
        e.preventDefault();
        setShowFullMap((v) => !v);
      }
      if (e.code === "BracketRight" || e.key === "=" || e.key === "+") {
        setMapZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)));
      }
      if (e.code === "BracketLeft" || e.key === "-") {
        setMapZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [matchResult, paused, showFullMap, showControlsGuide, settings.keybindings]);

  // Socket multiplayer state sync
  useEffect(() => {
    if (!multiplayerRoom?.code || multiplayerRoom?.isLocal) return;
    const sock = getSocket();
    setRemotePlayers((multiplayerRoom.players || []).filter((p) => p.socketId !== sock.id));

    const onRoomUpdate = (room) => {
      if (!room) return;
      setRemotePlayers((room.players || []).filter((p) => p.socketId !== sock.id));
      const me = (room.players || []).find((p) => p.socketId === sock.id);
      if (me) {
        setServerPlayerVitals({ hp: me.hp, shield: me.shield, alive: me.alive, kills: me.kills });
      }
    };
    const onPlayerMoved = (mv) => {
      setRemotePlayers((prev) =>
        prev.map((p) =>
          p.socketId === mv.socketId
            ? {
                ...p,
                pos: mv.pos,
                rotY: mv.rotY,
                animState: mv.animState,
                weaponId: mv.weaponId || p.weaponId,
                avatarTop: mv.avatarTop || p.avatarTop,
                isAiming: Boolean(mv.isAiming),
                isShooting: Boolean(mv.isShooting),
              }
            : p,
        ),
      );
    };
    const onRoomZone = (z) => {
      if (typeof z?.zoneRadius === "number") setServerZoneRadius(z.zoneRadius);
    };
    const onRoomEvent = (ev) => {
      if (ev?.type === "task_unlocked") {
        setChallengeToast(`${ev.alias} authorized ${ev.taskType}`);
        setTimeout(() => setChallengeToast(""), 3200);
      } else if (ev?.type === "player_eliminated") {
        setChallengeToast(`${ev.attackerAlias} eliminated ${ev.targetAlias}`);
        setTimeout(() => setChallengeToast(""), 3200);
      }
    };
    sock.on("room:update", onRoomUpdate);
    sock.on("player:moved", onPlayerMoved);
    sock.on("room:zone", onRoomZone);
    sock.on("room:event", onRoomEvent);
    return () => {
      sock.off("room:update", onRoomUpdate);
      sock.off("player:moved", onPlayerMoved);
      sock.off("room:zone", onRoomZone);
      sock.off("room:event", onRoomEvent);
    };
  }, [multiplayerRoom?.code]);

  const finalizeMatch = useCallback(
    async ({ won, reason }) => {
      if (matchResult) return;
      playMatchOutcome(won);
      if (document.pointerLockElement) document.exitPointerLock?.();

      const summary = {
        mode: selectedMode,
        won,
        reason,
        kills: hud.kills,
        tasksUnlocked: unlockedTaskIds.length,
        survivedSeconds: elapsedSec,
        xpEarned: hud.kills * 20 + unlockedTaskIds.length * 15 + (won ? 80 : 25),
        creditsEarned: hud.kills * 10 + unlockedTaskIds.length * 10 + (won ? 50 : 15),
      };

      setMatchResult(summary);
      await recordMatchOutcome(summary);
    },
    [matchResult, selectedMode, hud.kills, unlockedTaskIds.length, elapsedSec, recordMatchOutcome],
  );

  const handleActivateFieldTask = useCallback(
    (taskObj) => {
      if (!taskObj || matchResult) return;
      if (unlockedTaskIds.includes(taskObj.id) && taskObj.taskType !== "unlock_extraction") return;

      setUnlockedTaskIds((prev) => Array.from(new Set([...prev, taskObj.id])));
      const earnedXp = taskObj.taskType === "access_mission_terminal" ? 45 : 35;
      const bonusCredits =
        taskObj.taskType === "access_intel" ? 80 : taskObj.taskType === "unlock_vehicle" ? 60 : 25;
      applyRewardDelta({ xp: earnedXp, credits: bonusCredits });

      playRewardSound();
      if (taskObj.taskType === "unlock_supply_crate") combatActionsRef.current?.refillSupply?.();
      if (taskObj.taskType === "repair_equipment") combatActionsRef.current?.repairFull?.();
      if (taskObj.taskType === "upgrade_equipment") setDamageMultiplier((m) => Math.min(1.8, m + 0.35));
      if (taskObj.taskType === "obtain_equipment") {
        updateLoadout({ primaryWeaponId: "weapon-m24" });
        combatActionsRef.current?.restoreWeaponSwap?.();
      }
      if (taskObj.taskType === "unlock_extraction") {
        finalizeMatch({ won: true, reason: "Extraction Authorized & Secured" });
        return;
      }

      if (multiplayerRoom?.code && !multiplayerRoom?.isLocal) {
        getSocket().emit("player:task_unlocked", { code: multiplayerRoom.code, taskType: taskObj.taskType });
      }

      setChallengeToast(`${taskObj.label} Activated (+${earnedXp} XP)`);
      setTimeout(() => setChallengeToast(""), 3200);
    },
    [matchResult, unlockedTaskIds, applyRewardDelta, updateLoadout, finalizeMatch, multiplayerRoom?.code],
  );

  const handleHitEnemy = useCallback(() => {
    setHitmarkerVisible(true);
    setTimeout(() => setHitmarkerVisible(false), 120);
  }, []);

  const requiredTreasureKills = hud.treasure?.requiredKills ?? (selectedMode === "training-ground" ? 1 : 3);
  const treasureReady = Boolean(hud.treasure?.unlocked);
  const objectiveText =
    activeMission?.objectiveSummary ||
    (treasureReady
      ? `GOLDEN KALASH UNLOCKED! Follow the Golden Beacon to ${CITY.treasure.street} and press [E] to claim it!`
      : selectedMode === "training-ground"
        ? `Pokhran Drill (${hud.kills}/${requiredTreasureKills} kill), collect Loots & claim the Golden Kalash [E].`
        : `Mission: Defeat hostiles (${hud.kills}/${requiredTreasureKills}) to unlock the Golden Kalash Treasure, loot guns/mags & stay inside shrinking zone.`);

  const isSimulationPaused =
    paused || showInventory || showFullMap || showControlsGuide || Boolean(matchResult);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0D1014]">
      <MatchViewportGuard>
        <ArenaWorld3D
          key={matchRunKey}
          mode={selectedMode}
          loadout={loadout}
          unlockedItemIds={unlockedItemIds}
          settings={settings}
          paused={isSimulationPaused}
          unlockedTaskIds={unlockedTaskIds}
          damageMultiplier={damageMultiplier}
          onHudUpdate={setHud}
          onRequestTaskChallenge={handleActivateFieldTask}
          onHitEnemy={handleHitEnemy}
          onMatchEnd={finalizeMatch}
          combatActionsRef={combatActionsRef}
          multiplayerRoom={multiplayerRoom}
          remotePlayers={remotePlayers}
          serverZoneRadius={serverZoneRadius}
          serverPlayerVitals={serverPlayerVitals}
        />
      </MatchViewportGuard>

      {!matchResult && (
        <GameHud3D
          mode={selectedMode}
          loadout={loadout}
          settings={settings}
          hud={hud}
          elapsedSec={elapsedSec}
          objectiveText={objectiveText}
          hitmarkerVisible={hitmarkerVisible}
          challengeToast={challengeToast}
          paused={paused}
          showInventory={showInventory}
          showControlsGuide={showControlsGuide}
          showFullMap={showFullMap}
          mapZoom={mapZoom}
          onZoomMap={(delta) => setMapZoom((z) => Math.max(1, Math.min(4, +(z + delta).toFixed(1))))}
          onSetMapZoom={setMapZoom}
          onToggleMap={() => setShowFullMap((v) => !v)}
          onToggleControls={() => setShowControlsGuide((v) => !v)}
          onTogglePause={() => setPaused((p) => !p)}
          onToggleInventory={() => setShowInventory((v) => !v)}
          onTriggerNearestTask={() => handleActivateFieldTask(hud.nearestTask)}
          onInteractOrClaim={() => combatActionsRef.current?.interactOrClaim?.()}
          onUseMedkit={() => combatActionsRef.current?.useMedkit?.()}
          onMeleeAction={(kind) => combatActionsRef.current?.[kind]?.()}
          onFireAction={() => combatActionsRef.current?.fireShot?.()}
          onReloadAction={() => combatActionsRef.current?.reloadMag?.()}
          onToggleScope={() => combatActionsRef.current?.toggleScope?.()}
          onSelectScope={(scopeId) => {
            combatActionsRef.current?.selectScope?.(scopeId);
            updateLoadout({ scopeId });
          }}
          onCycleScope={() => combatActionsRef.current?.cycleScope?.()}
          onStepScopeZoom={(delta) => combatActionsRef.current?.stepScopeZoom?.(delta)}
          onToggleSprint={() => combatActionsRef.current?.toggleSprint?.()}
          onSelectWeapon={(slotIdx) => combatActionsRef.current?.switchWeapon?.(slotIdx)}
          onTouchMove={(strafe, fwd) => combatActionsRef.current?.setTouchMove?.(strafe, fwd)}
          onTouchLook={(dx, dy) => combatActionsRef.current?.lookDelta?.(dx, dy)}
          onTouchJump={() => combatActionsRef.current?.triggerJump?.()}
          onTouchCrouch={() => combatActionsRef.current?.toggleCrouch?.()}
          onTouchShoot={(active) => combatActionsRef.current?.setTouchShooting?.(active)}
          onToggleTouchControls={() => {
            const next = settings.touchControls === "on" ? "off" : "on";
            updateSettings({ touchControls: next });
          }}
          onExitMatch={() => {
            leaveMultiplayerRoom();
            setScreen("lobby");
          }}
        />
      )}

      {/* Post-Match Combat Performance Summary */}
      {matchResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
          <div className="tactical-panel w-full max-w-xl border-[#D99B26] p-6">
            <div className="flex items-center justify-between border-b border-[#2C3542] pb-3">
              <div>
                <p className="font-mono text-xs uppercase text-[#D99B26]">
                  {matchResult.won ? "Operation Complete" : "Operation Terminated"}
                </p>
                <h2 className="font-display text-2xl font-bold uppercase text-white">
                  {matchResult.won ? "Extraction Victory" : "Operator Down"}
                </h2>
              </div>
              <Award className={`h-9 w-9 ${matchResult.won ? "text-[#D99B26]" : "text-[#64748B]"}`} />
            </div>

            <p className="mt-3 text-xs text-[#94A3B8]">{matchResult.reason}</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="border border-[#28313D] bg-[#10141A] p-3.5">
                <h3 className="font-mono text-xs uppercase text-[#8F9AA8]">Combat Performance</h3>
                <div className="mt-2 space-y-1 text-xs text-white">
                  <div className="flex justify-between"><span>Hostiles Neutralized</span><strong>{matchResult.kills}</strong></div>
                  <div className="flex justify-between"><span>Stations Cleared</span><strong>{matchResult.tasksUnlocked}</strong></div>
                  <div className="flex justify-between"><span>Time Elapsed</span><strong>{matchResult.survivedSeconds}s</strong></div>
                </div>
              </div>

              <div className="border border-[#3F4A3C] bg-[#131914] p-3.5">
                <h3 className="font-mono text-xs uppercase text-[#D99B26]">Mission Standing</h3>
                <div className="mt-1 font-mono text-3xl font-bold text-white">
                  {matchResult.won ? "VICTORY" : matchResult.kills >= 3 ? "BRAVO" : "MIA"}
                </div>
                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  Bharat Sector Combat Ops · {matchResult.kills} Hostile(s) Neutralized.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border border-[#28313D] bg-[#141A21] px-4 py-2.5 font-mono text-xs">
              <span className="flex items-center gap-1.5 text-[#4ADE80]">
                <CheckCircle2 className="h-4 w-4" /> Rewards Credited
              </span>
              <span className="text-[#D99B26]">+{matchResult.xpEarned} XP · +{matchResult.creditsEarned} Credits</span>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  leaveMultiplayerRoom();
                  setScreen("lobby");
                }}
              >
                Return to Lobby
              </Button>
              <Button
                variant="hero"
                onClick={() => {
                  setMatchResult(null);
                  setUnlockedTaskIds([]);
                  setElapsedSec(0);
                  setPaused(false);
                  setMatchRunKey((k) => k + 1);
                }}
              >
                <RotateCcw className="h-4 w-4" /> Deploy Again
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
