import { useState } from "react";
import { Shield, Heart, Armchair, BriefcaseMedical, Crosshair, Pause, Package, Compass, Target, Settings, X, Map as MapIcon, ZoomIn, ZoomOut, Keyboard, Gamepad2 } from "lucide-react";
import { SCOPE_CATALOG, buildMatchArsenal, scopeById, weaponById } from "../../data/armory.js";
import { projectMapCoords, TREASURE_CONFIG } from "../../game3d/combatUtils.js";
import { MAP_ZONES } from "../../game3d/mapZones.js";
import { ControlsGuidePanel, SettingsPanel } from "../lobby/LobbyModals.jsx";
import { Button } from "../ui/button.jsx";
import { TacticalMap3D } from "./TacticalMap3D.jsx";
import { TouchMatchOverlay, useIsTouchEnabled } from "./TouchNavControls.jsx";
import { WeaponPreview3D } from "./WeaponPreview3D.jsx";

function compassLabel(rad) {
  const deg = (((-rad * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return `${dirs[Math.round(deg / 45) % 8]} ${Math.round(deg)}°`;
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Flat schematic, used only where WebGL is unavailable. */
function TacticalRadarSurface({ hud, zoom = 1, interactive = false, showGrid = false, onClick }) {
  const playerPos = hud.playerPos || { x: 0, y: 0, z: 20 };
  const centerProj = projectMapCoords(0, 0, playerPos, zoom);
  const treasure = hud.treasure || { x: TREASURE_CONFIG.x, z: TREASURE_CONFIG.z, unlocked: false };
  const treasureProj = projectMapCoords(treasure.x, treasure.z, playerPos, zoom);
  const playerProj = projectMapCoords(playerPos.x, playerPos.z, playerPos, zoom);

  // Scale world roads & structures cleanly under zoom
  const roadNS = projectMapCoords(0, 0, playerPos, zoom);
  const bridgeProj = projectMapCoords(0, 34, playerPos, zoom);

  return (
    <div
      onClick={onClick}
      onMouseDown={interactive ? (e) => e.stopPropagation() : undefined}
      className={`relative h-full w-full overflow-hidden bg-[#0E1319] ${interactive ? "cursor-pointer" : ""}`}
    >
      {showGrid && (
        <div className="pointer-events-none absolute inset-0">
          {[25, 50, 75].map((pct) => (
            <div key={`g-${pct}`}>
              <div className="absolute inset-x-0 border-t border-dashed border-[#243242]/80" style={{ top: `${pct}%` }} />
              <div className="absolute inset-y-0 border-l border-dashed border-[#243242]/80" style={{ left: `${pct}%` }} />
            </div>
          ))}
          <span className="absolute left-1/2 top-1.5 -translate-x-1/2 font-mono text-[10px] font-bold text-[#94A3B8]">N</span>
          <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold text-[#94A3B8]">S</span>
          <span className="absolute left-1.5 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold text-[#94A3B8]">W</span>
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold text-[#94A3B8]">E</span>
        </div>
      )}
      {/* Roads & Creek Schematic */}
      <div
        className="pointer-events-none absolute bg-[#27303C]/80"
        style={{
          left: `${roadNS.leftPct}%`,
          top: `${roadNS.topPct}%`,
          width: `${Math.max(4, 9.5 * roadNS.diameterFactor * 0.5)}%`,
          height: `${130 * roadNS.diameterFactor * 0.5}%`,
          transform: "translate(-50%, -50%)",
        }}
      />
      <div
        className="pointer-events-none absolute bg-[#1E3A4C]/70"
        style={{
          left: `${bridgeProj.leftPct}%`,
          top: `${bridgeProj.topPct}%`,
          width: `${160 * bridgeProj.diameterFactor * 0.5}%`,
          height: `${Math.max(3, 7 * bridgeProj.diameterFactor * 0.5)}%`,
          transform: "translate(-50%, -50%)",
        }}
      />

      {/* Connected 6-Zone Tactical Map Layout */}
      {MAP_ZONES.map((z) => {
        const zp = projectMapCoords(z.x, z.z, playerPos, zoom);
        return (
          <div
            key={z.id}
            title={z.label}
            className="pointer-events-none absolute flex items-center justify-center border"
            style={{
              left: `${zp.leftPct}%`,
              top: `${zp.topPct}%`,
              width: `${z.w * zp.diameterFactor * 0.5}%`,
              height: `${z.d * zp.diameterFactor * 0.5}%`,
              backgroundColor: z.color,
              borderColor: z.border,
              transform: "translate(-50%, -50%)",
            }}
          >
            {showGrid && (
              <span className="truncate px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-white drop-shadow">
                {z.label}
              </span>
            )}
          </div>
        );
      })}

      {/* Shrinking Blue Safe Zone Circle */}
      {hud.zoneShrinking !== false && (
        <div
          aria-label="Shrinking Safe Zone"
          className="pointer-events-none absolute rounded-full border-2 border-[#38BDF8]/80"
          style={{
            left: `${centerProj.leftPct}%`,
            top: `${centerProj.topPct}%`,
            width: `${(hud.zoneRadius || 78) * centerProj.diameterFactor}%`,
            height: `${(hud.zoneRadius || 78) * centerProj.diameterFactor}%`,
            transform: "translate(-50%, -50%)",
          }}
        />
      )}

      {/* Active Ground & Crate Loots */}
      {(hud.lootItems || []).map((item) => {
        const pt = projectMapCoords(item.x, item.z, playerPos, zoom);
        const color =
          item.kind === "weapon" ? "bg-[#F59E0B]" : item.kind === "ammo" ? "bg-[#38BDF8]" : "bg-[#22C55E]";
        return (
          <span
            key={item.id}
            title={item.label}
            className={`absolute h-1.5 w-1.5 ${color}`}
            style={{
              left: `${pt.leftPct}%`,
              top: `${pt.topPct}%`,
              transform: "translate(-50%, -50%)",
            }}
          />
        );
      })}

      {/* Golden Treasure Chest Marker */}
      <span
        aria-label="Treasure Location"
        title={treasure.unlocked ? "Golden Treasure (UNLOCKED)" : "Golden Treasure (Locked — Kill Opponents)"}
        className={`absolute rotate-45 border ${
          showGrid ? "h-4 w-4" : "h-3 w-3"
        } ${
          treasure.unlocked
            ? "border-white bg-[#FACC15] shadow-[0_0_8px_#FACC15]"
            : "border-[#FBBF24] bg-[#92400E]"
        }`}
        style={{
          left: `${treasureProj.leftPct}%`,
          top: `${treasureProj.topPct}%`,
          transform: "translate(-50%, -50%) rotate(45deg)",
        }}
      />

      {/* Alive Hostile Opponents */}
      {(hud.enemies || []).map(
        (en) =>
          en.alive && (() => {
            const ep = projectMapCoords(en.x, en.z, playerPos, zoom);
            return (
              <span
                key={en.id}
                className={`absolute rounded-full bg-[#EF4444] ${showGrid ? "h-3 w-3 border border-[#FCA5A5]" : "h-2 w-2"}`}
                style={{
                  left: `${ep.leftPct}%`,
                  top: `${ep.topPct}%`,
                  transform: "translate(-50%, -50%)",
                }}
              />
            );
          })(),
      )}

      {/* Player Operator Position */}
      <span
        aria-label="Player Marker"
        className={`absolute rounded-full border border-white bg-[#4ADE80] ${
          showGrid ? "h-3.5 w-3.5 shadow-[0_0_10px_#4ADE80]" : "h-2.5 w-2.5"
        }`}
        style={{
          left: `${playerProj.leftPct}%`,
          top: `${playerProj.topPct}%`,
          transform: "translate(-50%, -50%)",
        }}
      />
    </div>
  );
}

export function GameHud3D({
  mode,
  loadout,
  settings,
  hud,
  elapsedSec,
  objectiveText,
  hitmarkerVisible,
  challengeToast,
  paused,
  onTogglePause,
  onToggleInventory,
  onToggleControls,
  onToggleMap,
  onZoomMap,
  onSetMapZoom,
  onTriggerNearestTask,
  onInteractOrClaim,
  onUseMedkit,
  onMeleeAction,
  onFireAction,
  onReloadAction,
  onToggleScope,
  onSelectScope,
  onCycleScope,
  onStepScopeZoom,
  onToggleSprint,
  onSelectWeapon,
  onTouchMove,
  onTouchLook,
  onTouchJump,
  onTouchCrouch,
  onTouchShoot,
  onToggleTouchControls,
  onExitMatch,
  showInventory,
  showControlsGuide = false,
  showFullMap = false,
  mapZoom = 1,
}) {
  const [showInMatchSettings, setShowInMatchSettings] = useState(false);
  const touchEnabled = useIsTouchEnabled(settings?.touchControls);
  const weapon = weaponById(hud.activeWeaponId || loadout.primaryWeaponId);
  const currentScope = scopeById(hud.activeScopeId || loadout.scopeId);
  const weaponSlots =
    hud.weaponSlots && hud.weaponSlots.length > 0
      ? hud.weaponSlots
      : buildMatchArsenal(loadout).map((id, idx) => {
          const def = weaponById(id);
          return { id, slot: idx + 1, name: def.name, kind: def.kind, mag: def.magSize, reserve: def.reserveMax };
        });

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-2 sm:p-4 [@media(max-height:480px)]:p-2">
      {/* Top Row: Objective, Compass + Timer, Mini-Map Radar */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:flex-nowrap sm:gap-4">
        {/* Top Left: Objective, Treasure Status & Match State */}
        <div className="tactical-panel max-w-[185px] border-l-2 border-l-[#FF9933] px-2 py-1.5 text-[10px] sm:max-w-xs sm:px-3.5 sm:py-2.5 sm:text-xs [@media(max-height:480px)]:max-w-[200px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] uppercase tracking-wider text-[#FF9933] sm:gap-2 sm:text-[11px]">
            <span className="flex items-center gap-1"><Target className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> Bharat Ops</span>
            <span className={hud.treasure?.unlocked ? "text-[#4ADE80]" : "text-[#FBBF24]"}>
              {hud.treasure?.unlocked
                ? "KALASH READY"
                : `KEY: ${hud.kills}/${hud.treasure?.requiredKills ?? 3}`}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 font-medium text-white sm:mt-1 sm:line-clamp-none">{objectiveText}</p>
          {settings.showFps && (
            <p className="mt-0.5 font-mono text-[10px] text-[#4ADE80] sm:mt-1 sm:text-[11px]">FPS: {hud.measuredFps}</p>
          )}
        </div>

        {/* Top Center: Compass, Zone Shrink & Timer */}
        <div className="order-last flex w-full flex-col items-center gap-1 sm:order-none sm:w-auto sm:gap-1.5">
          <div className="tactical-panel flex items-center gap-2.5 whitespace-nowrap px-2.5 py-1 font-mono text-[10px] sm:gap-4 sm:px-4 sm:py-1.5 sm:text-xs [@media(max-height:480px)]:gap-2.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
            <span className="flex items-center gap-1 text-[#D99B26]">
              <Compass className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> {compassLabel(hud.headingRad || 0)}
            </span>
            <span className="text-white">{formatTimer(elapsedSec)}</span>
            <span className="text-[#CBD5E1]">KILLS: <strong>{hud.kills}</strong></span>
            {mode !== "training-ground" && (
              <span className="text-[#38BDF8]">ZONE: <strong>{hud.zoneRadius}m</strong></span>
            )}
          </div>

          {(hud.lootBanner || challengeToast) && (
            <div
              data-testid="loot-banner"
              className="border border-[#D99B26] bg-[#151B22]/95 px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#FBBF24] sm:px-3 sm:py-1 sm:text-xs"
            >
              {hud.lootBanner || challengeToast}
            </div>
          )}
        </div>

        {/* Top Right: Zoomable Shrinking Mini-Map + Map Modal Trigger & Pause */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2 [@media(max-height:480px)]:flex-row-reverse [@media(max-height:480px)]:items-start">
          <div className="tactical-panel p-1 sm:p-1.5">
            <div className="relative h-20 w-20 sm:h-32 sm:w-32 [@media(max-height:480px)]:h-20 [@media(max-height:480px)]:w-20" aria-label="Tactical Mini-Map">
              <TacticalMap3D
                hud={hud}
                zoom={mapZoom}
                onClick={onToggleMap}
                fallback={<TacticalRadarSurface hud={hud} zoom={mapZoom} interactive onClick={onToggleMap} />}
              />
              <span className="pointer-events-none absolute left-1 top-1 bg-black/70 px-1 font-mono text-[9px] text-[#CBD5E1]">
                {mapZoom.toFixed(1)}x
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Zoom Out Map"
                onClick={() => onZoomMap?.(-0.5)}
                className="border border-[#2B3440] bg-[#141920] px-1.5 py-0.5 font-mono text-[10px] text-[#CBD5E1] hover:border-[#64748B]"
              >
                -
              </button>
              <button
                type="button"
                aria-label="Open Full Map"
                onClick={onToggleMap}
                className="flex flex-1 items-center justify-center gap-1 border border-[#38BDF8]/60 bg-[#13202E] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#7DD3FC] hover:bg-[#192D40]"
              >
                <MapIcon className="h-3 w-3" /> [M] Map
              </button>
              <button
                type="button"
                aria-label="Zoom In Map"
                onClick={() => onZoomMap?.(0.5)}
                className="border border-[#2B3440] bg-[#141920] px-1.5 py-0.5 font-mono text-[10px] text-[#CBD5E1] hover:border-[#64748B]"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-1 sm:gap-1.5">
            <Button
              size="sm"
              variant={touchEnabled ? "default" : "outline"}
              onClick={onToggleTouchControls}
              aria-label="Toggle Touch Navigation"
              title="Show / Hide On-Screen Touch Navigation Pad"
            >
              <Gamepad2 className="h-3.5 w-3.5" /> Touch
            </Button>
            <Button size="sm" variant="outline" onClick={onToggleControls} aria-label="Open Controls Guide">
              <Keyboard className="h-3.5 w-3.5" /> [H] Keys
            </Button>
            <Button size="sm" variant="outline" onClick={onToggleInventory} aria-label="Toggle Inventory">
              <Package className="h-3.5 w-3.5" /> Bag [Tab]
            </Button>
            <Button size="sm" variant="outline" onClick={onTogglePause} aria-label="Pause Game">
              <Pause className="h-3.5 w-3.5" /> Esc
            </Button>
          </div>
        </div>
      </div>

      {/* Center Reticle + Tactical Optic Scope Overlay + Melee Status + Interaction Prompt */}
      {touchEnabled && !paused && (
        <TouchMatchOverlay
          crouching={Boolean(hud.crouching)}
          onTouchMove={onTouchMove}
          onTouchLook={onTouchLook}
          onTouchJump={onTouchJump}
          onTouchCrouch={onTouchCrouch}
          onTouchShoot={onTouchShoot}
        />
      )}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
        {hud.scoped && (
          <div
            data-testid="scope-overlay"
            className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
          >
            <div
              className={`relative flex items-center justify-center rounded-full border-2 bg-[#070B10]/15 shadow-[0_0_0_9999px_rgba(6,9,13,0.58)] ${
                currentScope.fov <= 36 ? "h-56 w-56 sm:h-80 sm:w-80 [@media(max-height:480px)]:!h-52 [@media(max-height:480px)]:!w-52" : "h-48 w-48 sm:h-64 sm:w-64 [@media(max-height:480px)]:!h-44 [@media(max-height:480px)]:!w-44"
              }`}
              style={{ borderColor: currentScope.reticleColor }}
            >
              {/* Crosshair Lines & Mil-Dot Stadia Tick Marks */}
              <div className="absolute h-px w-full opacity-65" style={{ backgroundColor: currentScope.reticleColor }} />
              <div className="absolute h-full w-px opacity-65" style={{ backgroundColor: currentScope.reticleColor }} />
              {[-60, -30, 30, 60].map((offsetPx) => (
                <div
                  key={`hx-${offsetPx}`}
                  className="absolute h-2 w-px opacity-75"
                  style={{
                    left: `calc(50% + ${offsetPx}px)`,
                    backgroundColor: currentScope.reticleColor,
                  }}
                />
              ))}
              {[24, 48, 72].map((offsetPx) => (
                <div
                  key={`vy-${offsetPx}`}
                  className="absolute h-px w-2.5 opacity-75"
                  style={{
                    top: `calc(50% + ${offsetPx}px)`,
                    backgroundColor: currentScope.reticleColor,
                  }}
                />
              ))}
              <div className="h-9 w-9 rounded-full border opacity-80" style={{ borderColor: currentScope.reticleColor }} />
              <div
                className={`h-1.5 w-1.5 rounded-full ${
                  hud.scopedTargetDist ? "bg-[#EF4444] shadow-[0_0_8px_#EF4444]" : ""
                }`}
                style={hud.scopedTargetDist ? undefined : { backgroundColor: currentScope.reticleColor }}
              />

              {/* Top Target Rangefinder */}
              <span className="absolute top-3 border border-[#334155] bg-[#0D131A]/90 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#E2E8F0]">
                {hud.scopedTargetDist ? (
                  <span className="text-[#F87171]">TARGET {hud.scopedTargetDist}M</span>
                ) : (
                  "CLEAR · READY"
                )}
              </span>

              {/* Bottom Zoom Tier + Interactive +/- Controls */}
              <div className="pointer-events-auto absolute bottom-3 flex items-center gap-1.5 border border-[#334155] bg-[#0D131A]/92 px-2 py-0.5 font-mono text-[10px]">
                <button
                  type="button"
                  aria-label="Scope Zoom Out"
                  onClick={() => onStepScopeZoom?.(-1)}
                  className="px-1 text-[#CBD5E1] hover:text-white"
                >
                  -
                </button>
                <span className="uppercase tracking-widest" style={{ color: currentScope.reticleColor }}>
                  {hud.scopeZoomLabel || currentScope.zoomLabel}
                </span>
                <button
                  type="button"
                  aria-label="Scope Zoom In"
                  onClick={() => onStepScopeZoom?.(1)}
                  className="px-1 text-[#CBD5E1] hover:text-white"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}
        {(!hud.scoped || hitmarkerVisible) && (
          <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
            <Crosshair className={`h-5 w-5 ${hitmarkerVisible ? "text-[#F59E0B]" : "text-white/75"}`} />
          </div>
        )}
        {hud.meleeAction && (
          <div
            data-testid="melee-feedback"
            className={`mt-2 border px-3 py-0.5 font-mono text-xs font-bold uppercase tracking-widest ${
              hud.meleeAction.hit
                ? "border-[#F97316] bg-[#1C120B]/95 text-[#FDBA74]"
                : "border-[#38BDF8]/70 bg-[#10161F]/90 text-[#93C5FD]"
            }`}
          >
            {hud.meleeAction.label}
            {hud.meleeAction.hit ? ` -${hud.meleeAction.damage} HP${hud.meleeAction.ko ? " · KO!" : ""}` : " STRIKE"}
          </div>
        )}
        {hud.nearTreasure && !paused && (
          <button
            type="button"
            onClick={onInteractOrClaim}
            className={`pointer-events-auto mt-6 border px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-white ${
              hud.treasure?.unlocked
                ? "border-[#FACC15] bg-[#3B2A06]/95 text-[#FEF08A] hover:bg-[#523A08]"
                : "border-[#EF4444] bg-[#241214]/95 text-[#FCA5A5]"
            }`}
          >
            {hud.treasure?.unlocked
              ? "[E] Claim Golden Treasure!"
              : `Treasure Locked — Defeat ${Math.max(0, (hud.treasure?.requiredKills ?? 3) - hud.kills)} More Opponent(s)`}
          </button>
        )}
        {hud.activeVehicle && !paused && (
          <div className="pointer-events-auto mt-10 border border-[#F2A900] bg-[#0B1018]/92 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FDE68A] shadow-lg">
            {hud.activeVehicle.name} · {hud.activeVehicle.speedKmh} KM/H · [W/A/S/D] Steer · [Shift] Boost · [E] Exit
          </div>
        )}
        {!hud.activeVehicle && !hud.nearTreasure && !hud.nearestWeaponLoot && !hud.nearestSeat && !hud.seated && hud.nearestVehicle && !paused && (
          <button
            type="button"
            onClick={onInteractOrClaim}
            className="pointer-events-auto mt-10 border border-[#38BDF8] bg-[#0B1422]/92 px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#BAE6FD] shadow-lg hover:bg-[#1E3A5F]"
          >
            [E] Drive {hud.nearestVehicle.name}
          </button>
        )}
        {!hud.activeVehicle && !hud.nearTreasure && hud.nearestWeaponLoot && !paused && (
          <button
            type="button"
            onClick={onInteractOrClaim}
            className="pointer-events-auto mt-6 border border-[#F59E0B] bg-[#1F170A]/95 px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-[#FDE68A] hover:bg-[#332610]"
          >
            [E] Equip &amp; Replace Gun: {hud.nearestWeaponLoot.label}
          </button>
        )}
        {!hud.activeVehicle && (hud.seated || (hud.nearestSeat && !hud.nearTreasure && !hud.nearestWeaponLoot)) && !paused && (
          <button
            type="button"
            onClick={onInteractOrClaim}
            className="pointer-events-auto mt-10 flex items-center gap-2 border border-[#F2A900] bg-[#10141A]/95 px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#FDE68A] hover:bg-[#2A2210]"
          >
            <Armchair className="h-4 w-4" /> {hud.seated ? "[E] Stand Up" : `[E] Sit on ${hud.nearestSeat.label}`}
          </button>
        )}
        {!hud.nearTreasure && !hud.nearestWeaponLoot && !hud.nearestSeat && !hud.seated && hud.nearestTask && !paused && (
          <button
            type="button"
            onClick={onTriggerNearestTask}
            className="pointer-events-auto mt-10 border border-[#D99B26] bg-[#10141A]/95 px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-white hover:bg-[#1B222C]"
          >
            [E] {hud.nearestTask.label} ({hud.nearestTask.rewardHint})
          </button>
        )}
      </div>

      {/* Bottom Row: Health & Shield (Left) | Weapon & Ammo (Right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        <div className="tactical-panel w-36 space-y-1.5 p-2 sm:w-60 sm:space-y-2 sm:p-3 [@media(max-height:480px)]:w-36 [@media(max-height:480px)]:space-y-1 [@media(max-height:480px)]:p-1.5">
          <div>
            <div className="mb-0.5 flex justify-between font-mono text-[10px] text-[#93C5FD] sm:mb-1 sm:text-[11px]">
              <span className="flex items-center gap-1"><Shield className="h-3 w-3" /> SHIELD</span>
              <span>{hud.shield}/{hud.maxShield}</span>
            </div>
            <div className="bar-3d h-2 w-full bg-[#0D1014] sm:h-3">
              <div className="h-full bg-[#38BDF8] transition-all" style={{ width: `${(hud.shield / Math.max(1, hud.maxShield)) * 100}%` }} />
            </div>
          </div>
          <div>
            <div className="mb-0.5 flex justify-between font-mono text-[10px] text-[#FCA5A5] sm:mb-1 sm:text-[11px]">
              <span className="flex items-center gap-1"><Heart className="h-3 w-3" /> HEALTH</span>
              <span>{hud.hp}/{hud.maxHp}</span>
            </div>
            <div className="bar-3d h-2 w-full bg-[#0D1014] sm:h-3">
              <div className="h-full bg-[#22C55E] transition-all" style={{ width: `${(hud.hp / Math.max(1, hud.maxHp)) * 100}%` }} />
            </div>
          </div>
          <button
            type="button"
            data-touch-control="true"
            onClick={onUseMedkit}
            disabled={!hud.medkits}
            aria-label={`Use medkit, ${hud.medkits || 0} in bag`}
            className={`pointer-events-auto flex w-full items-center justify-between border px-2 py-1 font-mono text-[10px] font-bold uppercase sm:text-[11px] ${
              hud.medkits ? "border-[#4ADE80]/70 bg-[#0F2417] text-[#BBF7D0]" : "border-[#2B3440] bg-[#141920] text-[#64748B]"
            }`}
          >
            <span className="flex items-center gap-1.5"><BriefcaseMedical className="h-3.5 w-3.5" /> Medkit</span>
            <span>{hud.medkits ? `x${hud.medkits} [G]` : "x0"}</span>
          </button>
        </div>

        <div className="tactical-panel ui-3d w-52 p-2 text-right sm:w-auto sm:min-w-64 sm:p-3 [@media(max-height:480px)]:w-56 [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:p-1.5">
          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <span className="border border-[#D99B26]/50 px-1 py-0.5 font-mono text-[8px] uppercase text-[#FBBF24] sm:px-1.5 sm:text-[9px]">
              {weapon.kind || "rifle"}
            </span>
            <span className="truncate font-mono text-[10px] uppercase text-[#D99B26] sm:text-[11px]">{weapon.name}</span>
          </div>
          <div className="font-mono text-lg font-bold text-white sm:text-2xl [@media(max-height:480px)]:text-base">
            {hud.reloading ? "RELOADING" : `${hud.mag} / ${hud.reserve}`}
          </div>

          {/* Interactive 3-Slot Weapon Switcher ([1] [2] [3] or Q) */}
          <div className="pointer-events-auto mt-1.5 flex flex-wrap justify-end gap-1" role="group" aria-label="Weapon Slots">
            {weaponSlots.map((slotItem, idx) => {
              const isActive = (hud.activeWeaponId || weapon.id) === slotItem.id;
              return (
                <button
                  key={slotItem.id}
                  type="button"
                  onClick={() => onSelectWeapon?.(idx)}
                  className={`border px-2 py-0.5 font-mono text-[10px] uppercase transition-colors ${
                    isActive
                      ? "border-[#D99B26] bg-[#3F4A3C] text-white"
                      : "border-[#2B3440] bg-[#141920] text-[#94A3B8] hover:border-[#64748B]"
                  }`}
                >
                  [{slotItem.slot}] {slotItem.name.split(" ")[0]}
                </button>
              );
            })}
          </div>

          {/* Scope Optic Option Strip (1.2x - 8x or [O] Cycle) */}
          <div className="pointer-events-auto mt-1.5 flex flex-wrap items-center justify-end gap-1" role="group" aria-label="Scope Options">
            <span className="mr-1 font-mono text-[9px] uppercase text-[#8F9AA8]">Scope:</span>
            {SCOPE_CATALOG.map((sc) => {
              const active = currentScope.id === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScope?.(sc.id)}
                  title={`${sc.name} ([O] to cycle)`}
                  className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase transition-colors ${
                    active
                      ? "border-[#38BDF8] bg-[#16324A] text-white"
                      : "border-[#2B3440] bg-[#141920] text-[#94A3B8] hover:border-[#64748B]"
                  }`}
                >
                  {sc.shortLabel}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onCycleScope?.()}
              aria-label="Cycle Scope Option"
              className="border border-[#38BDF8]/50 bg-[#101822] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#7DD3FC] hover:bg-[#192836]"
            >
              [O]
            </button>
          </div>

          {/* Clickable Run, Shoot + Melee Actions */}
          <div className="pointer-events-auto mt-1.5 flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              onClick={() => onToggleSprint?.()}
              className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                hud.sprinting
                  ? "border-[#4ADE80] bg-[#143322] text-white"
                  : "border-[#94A3B8]/60 bg-[#141920] text-[#E2E8F0] hover:bg-[#1E293B]"
              }`}
            >
              [Z] Run
            </button>
            <button
              type="button"
              onClick={() => onToggleScope?.()}
              className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                hud.scoped
                  ? "border-[#38BDF8] bg-[#16324A] text-white"
                  : "border-[#38BDF8]/60 bg-[#141920] text-[#7DD3FC] hover:bg-[#192836]"
              }`}
            >
              [V] Scope
            </button>
            <button
              type="button"
              onClick={() => onFireAction?.()}
              className="border border-[#FBBF24]/70 bg-[#251E10] px-2 py-0.5 font-mono text-[10px] uppercase text-[#FDE047] hover:bg-[#3A2E14]"
            >
              [F] Shoot
            </button>
            <button
              type="button"
              onClick={() => onMeleeAction?.("punch")}
              className="border border-[#F97316]/60 bg-[#181D24] px-2 py-0.5 font-mono text-[10px] uppercase text-[#FDBA74] hover:bg-[#2A221B]"
            >
              [P] Punch
            </button>
            <button
              type="button"
              onClick={() => onMeleeAction?.("kick")}
              className="border border-[#38BDF8]/60 bg-[#181D24] px-2 py-0.5 font-mono text-[10px] uppercase text-[#7DD3FC] hover:bg-[#192836]"
            >
              [K] Kick
            </button>
            <button
              type="button"
              onClick={() => onReloadAction?.()}
              className="border border-[#4ADE80]/60 bg-[#122019] px-2 py-0.5 font-mono text-[10px] uppercase text-[#86EFAC] hover:bg-[#193024]"
            >
              [R] Reload
            </button>
          </div>
          <div className="mt-1 hidden font-mono text-[10px] text-[#8F9AA8] sm:block [@media(max-height:480px)]:!hidden">Shift/Z Run · LMB/F Shoot · RMB/V Scope · Wheel/O Zoom · 1-3 Gun</div>
        </div>
      </div>

      {/* Accessible Interactive Zoomable Tactical Sector Map Modal ([M] Key) */}
      {showFullMap && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tactical Sector Map"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggleMap?.();
          }}
        >
          <div className="tactical-panel flex h-[88dvh] w-[95vw] max-w-5xl flex-col overflow-hidden border-[#38BDF8]/50 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C3542] bg-[#10141A] px-3 py-2.5 sm:px-5 sm:py-3">
              <div>
                <h2 className="font-display text-base font-bold uppercase tracking-wider text-white sm:text-lg">
                  Bharat Sector Tactical Map
                </h2>
                <p className="font-mono text-[10px] text-[#38BDF8] sm:text-xs">
                  Pos: ({Math.round(hud.playerPos?.x || 0)}, {Math.round(hud.playerPos?.z || 20)}) · Zone: {hud.zoneRadius}m · Zoom: {mapZoom.toFixed(1)}x · Kills: {hud.kills}/{hud.treasure?.requiredKills ?? 3}
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Button size="sm" variant="outline" onClick={() => onZoomMap?.(-0.5)} aria-label="Full Map Zoom Out">
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <input
                  type="range"
                  min="1"
                  max="4"
                  step="0.5"
                  aria-label="Map Zoom Level"
                  value={mapZoom}
                  onChange={(e) => onSetMapZoom?.(Number(e.target.value))}
                  className="w-20 sm:w-28"
                />
                <Button size="sm" variant="outline" onClick={() => onZoomMap?.(0.5)} aria-label="Full Map Zoom In">
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onToggleMap}
                  aria-label="Close Tactical Map"
                  className="border border-[#F87171]/60 bg-[#2A1418] text-white hover:bg-[#471D24]"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div
              className="relative flex min-h-0 flex-1 items-center justify-center border-b border-[#2C3542] bg-[#090D12] p-2 sm:p-4"
              onWheel={(e) => onZoomMap?.(e.deltaY < 0 ? 0.5 : -0.5)}
            >
              <div className="relative aspect-square w-[min(86vw,64dvh)] max-h-full max-w-full border border-[#334155] shadow-[0_0_32px_rgba(0,0,0,0.65)]">
                <TacticalMap3D hud={hud} zoom={mapZoom} labels fallback={<TacticalRadarSurface hud={hud} zoom={mapZoom} showGrid />} />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#10141A] px-3 py-2 font-mono text-[10px] text-[#CBD5E1] sm:gap-3 sm:px-4 sm:py-2.5 sm:text-[11px]">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#4ADE80]" /> You</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Opponent</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-[#F59E0B]" /> Gun Loot</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-[#38BDF8]" /> Ammo/Mag</span>
              <span className="flex items-center gap-1.5"><span className="font-bold leading-none text-[#22C55E]">✚</span> Health Kit</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rotate-45 bg-[#FACC15]" /> Treasure</span>
              <span className="text-[#38BDF8]">Blue Ring = Shrinking Zone</span>
            </div>
          </div>
        </div>
      )}

      {/* PUBG-Style 3-Column Tactical Backpack / Bag Screen */}
      {showInventory && (() => {
        const totalReserve = weaponSlots.reduce((sum, s) => sum + (Number(s.reserve) || 0), 0);
        const totalMag = weaponSlots.reduce((sum, s) => sum + (Number(s.mag) || 0), 0);
        const bagMax = 240;
        const bagUsed = Math.min(
          bagMax,
          Math.round(totalReserve * 0.45 + totalMag * 0.5 + (hud.shield > 0 ? 35 : 0) + (hud.unlockedCount || 0) * 15 + 42),
        );
        const bagPct = Math.round((bagUsed / bagMax) * 100);
        const scopeOpts = [
          { id: "scope-iron", label: "Off" },
          { id: "scope-reddot", label: "1.2x" },
          { id: "scope-holo", label: "2x" },
          { id: "scope-acog", label: "4x" },
          { id: "scope-sniper", label: "8x" },
        ];
        const bagRows = [
          {
            id: "ammo",
            label: `${weapon.kind === "shotgun" ? "12G Shells" : weapon.kind === "pistol" ? "9mm Ammo" : "5.56mm Ammo"}`,
            sub: `Active Mag: ${hud.mag} · Reserve: ${hud.reserve}`,
            qty: `${hud.reserve}`,
            accent: "#F2A900",
            actionLabel: hud.reserve > 0 ? "Reload [R]" : null,
            onAction: hud.reserve > 0 ? () => onReloadAction?.() : null,
          },
          {
            id: "shield",
            label: "Kavach Shield Vest",
            sub: `Integrity: ${Math.round(hud.shield)} / ${hud.maxShield}`,
            qty: `${Math.round(hud.shield)}`,
            accent: "#38BDF8",
          },
          {
            id: "hp",
            label: "Health Kits",
            sub: `Health: ${Math.round(hud.hp)} / ${hud.maxHp} · Each kit +40 HP`,
            qty: `x${hud.medkits || 0}`,
            accent: "#4ADE80",
            actionLabel: hud.medkits ? "Use [G]" : null,
            onAction: hud.medkits ? () => onUseMedkit?.() : null,
          },
          {
            id: "keys",
            label: "Kalash Vault Keys",
            sub: "Eliminate hostiles to unlock treasure",
            qty: `${hud.unlockedCount || 0}/${hud.totalTasks || 3}`,
            accent: "#FBBF24",
          },
          {
            id: "nade",
            label: "Frag Grenade",
            sub: "Tactical throwable utility",
            qty: "x1",
            accent: "#94A3B8",
          },
        ];

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tactical Backpack Inventory"
            className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#06090F]/82 p-2.5 backdrop-blur-sm sm:p-5"
          >
            <div className="modal-3d flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden border border-[#F2A900]/40 bg-[#0C1119]/95 shadow-2xl">
              {/* Top Bag Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 bg-[#101620] px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <Package className="h-5 w-5 text-[#F2A900]" />
                  <div>
                    <h3 className="font-display text-sm font-black uppercase tracking-[0.14em] text-white sm:text-base">
                      Tactical Backpack <span className="text-[#F2A900]">Lv. 2</span>
                    </h3>
                    <div className="flex items-center gap-2 font-mono text-[10px] text-[#94A3B8]">
                      <span>Capacity: {bagUsed} / {bagMax}</span>
                      <div className="h-1.5 w-24 overflow-hidden bg-white/10">
                        <div className="h-full bg-[#F2A900]" style={{ width: `${bagPct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleInventory}
                  className="border border-white/25 bg-black/30 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:border-[#F2A900] hover:text-[#F2A900]"
                >
                  Close [Tab]
                </button>
              </div>

              {/* 3-Column PUBG Bag Body */}
              <div className="ui-3d grid flex-1 gap-3 overflow-y-auto p-3 sm:p-4 lg:grid-cols-[0.85fr_1.15fr_1.1fr]">
                {/* Column 1: VICINITY / GROUND LOOT */}
                <section className="flex flex-col border border-white/10 bg-[#0F151F]/90 p-3">
                  <div className="mb-2 border-b border-white/10 pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#94A3B8]">
                    Vicinity / Ground
                  </div>
                  {hud.interactPrompt ? (
                    <div className="space-y-2.5 border border-[#F2A900]/55 bg-[#F2A900]/10 p-3">
                      <div className="font-mono text-[11px] font-bold uppercase text-[#FDE68A]">
                        {hud.interactPrompt}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onInteractOrClaim?.();
                        }}
                        className="w-full bg-[#F2A900] py-1.5 font-mono text-[10px] font-black uppercase tracking-wider text-[#0B0E14] hover:bg-[#FFC233]"
                      >
                        Pick Up / Equip [E]
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center py-8 text-center font-mono text-[11px] text-[#64748B]">
                      <Package className="mb-2 h-6 w-6 opacity-40" />
                      No weapons or loot directly underneath you.
                    </div>
                  )}
                </section>

                {/* Column 2: INVENTORY / BAG ITEMS */}
                <section className="flex flex-col border border-white/10 bg-[#0F151F]/90 p-3">
                  <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#F2A900]">
                    <span>Bag Contents</span>
                    <span className="text-[#94A3B8]">{bagPct}% Full</span>
                  </div>
                  <div className="space-y-2">
                    {bagRows.map((row) => (
                      <div
                        key={row.id}
                        className="card-3d flex items-center justify-between gap-2 border border-white/10 bg-[#131B27] px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-7 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: row.accent }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-bold uppercase text-white">
                              {row.label}
                            </div>
                            <div className="truncate font-mono text-[9px] text-[#94A3B8]">{row.sub}</div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {row.actionLabel && row.onAction && (
                            <button
                              type="button"
                              onClick={row.onAction}
                              className="border border-[#F2A900]/60 bg-[#F2A900]/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#FDE68A] hover:bg-[#F2A900]/30"
                            >
                              {row.actionLabel}
                            </button>
                          )}
                          <span className="min-w-[34px] text-right font-mono text-xs font-black text-white">
                            {row.qty}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Column 3: EQUIPPED WEAPONS & SCOPE */}
                <section className="flex flex-col border border-white/10 bg-[#0F151F]/90 p-3">
                  <div className="mb-2 border-b border-white/10 pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#CBD5E1]">
                    Equipped Weapons
                  </div>
                  <div className="mb-2.5">
                    <WeaponPreview3D
                      weaponId={hud.activeWeaponId || loadout.primaryWeaponId}
                      className="h-28 w-full"
                    />
                  </div>
                  <div className="space-y-2">
                    {weaponSlots.map((slot, idx) => {
                      const active = slot.id === (hud.activeWeaponId || loadout.primaryWeaponId);
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => onSelectWeapon?.(idx)}
                          className={`flex w-full items-center justify-between border px-3 py-2 text-left transition-colors ${
                            active
                              ? "border-[#F2A900] bg-[#F2A900]/14"
                              : "border-white/10 bg-[#131B27] hover:border-white/30"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1 font-mono text-[9px] font-black ${active ? "bg-[#F2A900] text-[#0B0E14]" : "bg-white/15 text-[#CBD5E1]"}`}>
                                {idx + 1}
                              </span>
                              <span className="truncate font-display text-xs font-bold uppercase text-white">
                                {slot.name}
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono text-[9px] uppercase text-[#94A3B8]">
                              {slot.kind} · {active ? "Equipped" : "Click to Switch"}
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-mono text-xs font-bold text-[#FDE68A]">
                            {slot.mag} / <span className="text-[#94A3B8]">{slot.reserve}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Scope Optic Selector */}
                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase text-[#94A3B8]">
                      <span>Scope Optic</span>
                      <span className="font-bold text-[#7DD3FC]">{currentScope.name}</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {scopeOpts.map((sc) => {
                        const sel = (hud.activeScopeId || loadout.scopeId) === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => onSelectScope?.(sc.id)}
                            className={`border py-1 font-mono text-[10px] font-bold uppercase ${
                              sel
                                ? "border-[#38BDF8] bg-[#38BDF8]/20 text-[#BAE6FD]"
                                : "border-white/15 bg-black/30 text-[#94A3B8] hover:text-white"
                            }`}
                          >
                            {sc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-white/10 bg-[#101620] px-4 py-2.5">
                <span className="font-mono text-[10px] text-[#94A3B8]">
                  Tip: Walk over yellow/green crates to refill ammo &amp; armor · Press <kbd className="border border-white/25 px-1 text-white">Tab</kbd> anytime
                </span>
                <Button variant="hero" size="sm" onClick={onToggleInventory}>
                  Resume Combat
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pause Menu */}
      {paused && !showInventory && !showInMatchSettings && !showControlsGuide && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="tactical-panel w-full max-w-sm space-y-3 p-5 text-center">
            <img
              src="/assets/logo.jpg"
              alt="AI Arena Logo"
              className="mx-auto h-16 w-16 rounded border border-[#D99B26]/70 bg-[#0D1014] object-cover"
            />
            <h2 className="font-display text-xl font-bold uppercase text-white">Deployment Paused</h2>
            <p className="font-mono text-xs text-[#8F9AA8]">Click anywhere in the arena to lock mouse aim.</p>
            <Button variant="hero" className="w-full" onClick={onTogglePause}>Resume Match</Button>
            <Button variant="outline" className="w-full" onClick={onToggleControls}>
              <Keyboard className="h-4 w-4" /> Controls &amp; Key Guide
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setShowInMatchSettings(true)}>
              <Settings className="h-4 w-4" /> Settings &amp; Avatars
            </Button>
            <Button variant="destructive" className="w-full" onClick={onExitMatch}>Return to Lobby</Button>
          </div>
        </div>
      )}

      {/* In-Match Controls & Key Guide Modal ([H] Key) */}
      {showControlsGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Controls Key Guide Modal">
          <div className="tactical-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#2C3542] bg-[#10141A] px-5 py-3.5">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">Controls &amp; Key Guide</h2>
                <p className="font-mono text-xs text-[#8F9AA8]">Complete Keyboard, Mouse &amp; Combat Reference</p>
              </div>
              <Button variant="ghost" size="icon" onClick={onToggleControls} aria-label="Close Controls Guide">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="overflow-y-auto p-5">
              <ControlsGuidePanel />
            </div>
          </div>
        </div>
      )}

      {/* In-Match Settings, Navigations & Live Avatar Switcher */}
      {paused && showInMatchSettings && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
          <div className="tactical-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#2C3542] bg-[#10141A] px-5 py-3.5">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">Settings &amp; Avatars</h2>
                <p className="font-mono text-xs text-[#8F9AA8]">All Navigations, Live Avatar Switcher, Audio &amp; Controls</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowInMatchSettings(false)} aria-label="Close In-Match Settings">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="overflow-y-auto p-5">
              <SettingsPanel inMatch={true} onClose={() => setShowInMatchSettings(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
