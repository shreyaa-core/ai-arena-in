import { useState } from "react";
import {
  Award,
  Bell,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Flame,
  Gamepad2,
  Keyboard,
  Play,
  Settings,
  Shield,
  Sliders,
  Target,
  Trophy,
  User,
  Users,
  Wifi,
} from "lucide-react";
import { Button } from "../ui/button.jsx";
import { playClick } from "../../utils/audio3d.js";

const MODE_ICON_MAP = {
  "solo-survival": Crosshair,
  "training-ground": Target,
  "battle-royale": Flame,
  squad: Users,
  ranked: Award,
  mission: Compass,
};

const DAILY_NOTIFICATIONS = [
  { id: "n1", tag: "DAILY", text: "Eliminate 3 hostiles in Ladakh Outpost for +150 Credits." },
  { id: "n2", tag: "OPS", text: "Golden Kalash vault unlocked after clearing sector threats." },
  { id: "n3", tag: "SQUAD", text: "Create or join a live combat room directly from Rooms." },
];

export function LobbyTopNav({
  profile,
  multiplayerRoom,
  touchEnabled,
  touchSetting,
  onOpenMenu,
  onToggleTouch,
}) {
  const [showAlerts, setShowAlerts] = useState(false);

  const navItems = [
    { id: "customize", label: "Customize", icon: Sliders, accent: true },
    { id: "missions", label: "Missions", icon: Target },
    {
      id: "multiplayer",
      label: multiplayerRoom
        ? `Room ${multiplayerRoom.code} (${multiplayerRoom.players?.length || 1}/${multiplayerRoom.maxPlayers || 6})`
        : "Rooms",
      icon: Users,
      active: Boolean(multiplayerRoom),
    },
    { id: "inventory", label: "Inventory", icon: Briefcase },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    { id: "controls", label: "Controls", icon: Keyboard },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <header className="lobby-topbar pointer-events-auto relative z-30 flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 2xl:flex-nowrap">
      {/* Left: Brand Emblem & Identity */}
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
            className="h-9 w-9 shrink-0 rounded-xs border border-[#F2A900]/80 bg-[#0A0D12] object-cover shadow-[0_0_12px_rgba(242,169,0,0.28)]"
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

        {/* Center: Refined Horizontal Navigation */}
        <nav className="flex flex-wrap items-center gap-0.5 border-l border-white/15 pl-2 2xl:flex-nowrap" aria-label="Lobby Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                variant={item.active ? "default" : "ghost"}
                size="sm"
                className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#E2E8F0] transition-colors hover:border-[#F2A900] hover:bg-white/5 hover:text-white whitespace-nowrap"
                onClick={() => {
                  playClick();
                  setShowAlerts(false);
                  onOpenMenu(item.id);
                }}
              >
                <Icon className={`h-3.5 w-3.5 ${item.accent ? "text-[#F2A900]" : ""}`} />
                {item.label}
              </Button>
            );
          })}
          <Button
            variant={touchEnabled ? "default" : "ghost"}
            size="sm"
            className="rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] hover:border-[#F2A900] whitespace-nowrap"
            aria-label="Toggle Touch Navigation"
            onClick={() => {
              playClick();
              onToggleTouch(touchSetting === "on" ? "off" : "on");
            }}
          >
            <Gamepad2 className="h-3.5 w-3.5" /> Touch
          </Button>
        </nav>
      </div>

      {/* Right: Online Status, Credits, Notifications & Profile */}
      <div className="relative flex shrink-0 items-center gap-2">
        <div className="hidden items-center gap-1.5 border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-emerald-400 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34D399]" />
          <Wifi className="h-3 w-3" /> Online
        </div>

        <div className="border-l-2 border-[#F2A900] bg-[#0B0F14]/80 px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider text-[#F2A900] whitespace-nowrap">
          Credits: <strong className="text-white">{profile.credits}</strong>
        </div>

        <button
          type="button"
          aria-label="Notifications"
          onClick={() => {
            playClick();
            setShowAlerts((v) => !v);
          }}
          className="relative flex h-9 w-9 items-center justify-center border border-white/15 bg-[#0B0F14]/80 text-[#CBD5E1] transition-colors hover:border-[#F2A900] hover:text-white"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EF4444] shadow-[0_0_6px_#EF4444]" />
        </button>

        {showAlerts && (
          <div className="lobby-glass absolute right-0 top-11 z-40 w-72 p-3 text-left shadow-2xl" role="region" aria-label="Notifications Panel">
            <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F2A900]">
              <span>Combat Feed & Alerts</span>
              <button type="button" className="text-[#94A3B8] hover:text-white" onClick={() => setShowAlerts(false)}>
                Close
              </button>
            </div>
            <ul className="space-y-2 text-[11px] text-[#CBD5E1]">
              {DAILY_NOTIFICATIONS.map((n) => (
                <li key={n.id} className="border-l-2 border-[#EF4444]/70 pl-2 leading-snug">
                  <span className="mr-1.5 font-mono text-[9px] font-bold uppercase text-[#F2A900]">{n.tag}</span>
                  {n.text}
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            playClick();
            setShowAlerts(false);
            onOpenMenu("auth");
          }}
          className="flex items-center gap-2 border border-white/15 bg-[#0B0F14]/80 px-3 py-1 text-left transition-colors hover:border-[#F2A900] whitespace-nowrap"
        >
          <User className="h-4 w-4 text-[#F2A900]" />
          <div className="leading-tight">
            <div className="text-xs font-bold uppercase tracking-wider text-white">{profile.alias}</div>
            <div className="font-mono text-[10px] text-[#F2A900]">Lv.{profile.level}</div>
          </div>
        </button>
      </div>
    </header>
  );
}

export function LobbyModePanel({ modes, selectedMode, onSelectMode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentMode = modes.find((m) => m.id === selectedMode) || modes[0];

  return (
    <aside className="lobby-glass lobby-panel-in pointer-events-auto w-full lg:w-[272px]" aria-label="Game Mode Panel">
      <button
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        className="flex w-full items-center justify-between border-b border-white/10 px-3 py-2 text-left lg:cursor-default"
      >
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#F2A900]">Deployment Mode</div>
          <div className="text-xs font-bold uppercase tracking-wider text-white lg:hidden">{currentMode.label}</div>
        </div>
        <span className="font-mono text-[10px] text-[#94A3B8] lg:block hidden">{currentMode.capacity}</span>
        <span className="text-[#F2A900] lg:hidden">{mobileOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span>
      </button>

      <div
        className={`${mobileOpen ? "grid" : "hidden"} gap-1.5 p-2.5 lg:grid`}
        role="radiogroup"
        aria-label="Game Mode Selector"
      >
        {modes.map((m) => {
          const active = m.id === selectedMode;
          const Icon = MODE_ICON_MAP[m.id] || Crosshair;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                playClick();
                onSelectMode(m.id);
              }}
              className={`group flex items-start gap-2.5 border px-2.5 py-2 text-left transition-all ${
                active
                  ? "border-[#F2A900] bg-[#F2A900]/16 text-white shadow-[inset_3px_0_0_#F2A900]"
                  : "border-white/10 bg-[#12171F]/70 text-[#9AA5B4] hover:border-white/30 hover:bg-[#19202B]/85 hover:text-white"
              }`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                  active ? "border-[#F2A900]/80 bg-[#F2A900]/20 text-[#F2A900]" : "border-white/10 bg-black/30 text-[#94A3B8] group-hover:text-[#F2A900]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold uppercase tracking-wider">{m.label}</span>
                  {active && <span className="h-1.5 w-1.5 shrink-0 bg-[#EF4444]" />}
                </div>
                <p className="mt-0.5 line-clamp-1 text-[10px] text-[#94A3B8]">{m.map}</p>
              </div>
            </button>
          );
        })}
        <p className="mt-1 border-t border-white/10 px-1 pt-2 text-[11px] leading-snug text-[#CBD5E1]/80">
          {currentMode.description}
        </p>
      </div>
    </aside>
  );
}

export function LobbyPlayerInfoPanel({
  profile,
  activeOp,
  weapon,
  armor,
  scope,
  outfit,
  onModifyLoadout,
  onOpenMissions,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside className="lobby-panel-in pointer-events-auto flex w-full flex-col gap-2 lg:w-[290px]" aria-label="Player Information Panel">
      <div className="lobby-glass overflow-hidden">
        {/* Operator Header */}
        <div
          className="flex items-center justify-between gap-2.5 border-b border-white/10 p-2.5"
          role="group"
          aria-label="User Character"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {activeOp.thumbUrl && (
              <img
                src={activeOp.thumbUrl}
                alt={profile.alias}
                className="h-12 w-12 shrink-0 rounded-xs border border-[#F2A900]/80 bg-[#0A0D12] object-cover shadow-[0_0_10px_rgba(242,169,0,0.22)]"
              />
            )}
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold uppercase tracking-wider text-white">
                {profile.alias}
              </div>
              <div className="truncate font-mono text-[10px] text-[#F2A900]">
                {activeOp.name} · {activeOp.gender}
              </div>
              <div className="mt-0.5 font-mono text-[10px] uppercase text-[#94A3B8]">
                Lv. {profile.level} · Bharat Ops
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Toggle Loadout Details"
            onClick={() => setMobileOpen((v) => !v)}
            className="text-[#F2A900] lg:hidden"
          >
            {mobileOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* Loadout Details + Modify Loadout Button */}
        <div className={`${mobileOpen ? "block" : "hidden"} p-2.5 lg:block`}>
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
            <span>Active Loadout</span>
            <span className="text-[#F2A900]">{outfit.name}</span>
          </div>
          <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
            <div className="flex justify-between gap-2 border-b border-white/5 pb-1">
              <span className="text-[#8F9AA8]">Primary</span>
              <span className="truncate font-semibold text-white">{weapon.name}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-white/5 pb-1">
              <span className="text-[#8F9AA8]">Armor</span>
              <span className="truncate font-semibold text-white">{armor.name}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-white/5 pb-1">
              <span className="text-[#8F9AA8]">Scope Optic</span>
              <span className="truncate font-semibold text-[#7DD3FC]">{scope.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#8F9AA8]">Tactical Gear</span>
              <span className="truncate font-semibold text-[#F8FAFC]">Frag &amp; Med Kit</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 w-full rounded-none border-[#F2A900]/80 bg-[#F2A900]/12 font-bold uppercase tracking-[0.12em] text-[#F2A900] hover:bg-[#F2A900] hover:text-[#0A0D12]"
            onClick={() => {
              playClick();
              onModifyLoadout();
            }}
          >
            <Sliders className="h-3.5 w-3.5" /> Modify Loadout
          </Button>
        </div>
      </div>

      {/* Compact Daily Mission Preview */}
      <button
        type="button"
        onClick={() => {
          playClick();
          onOpenMissions();
        }}
        className="lobby-glass hidden w-full border-l-2 border-l-[#EF4444] p-2.5 text-left transition-colors hover:border-[#F2A900] lg:block"
      >
        <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.15em]">
          <span className="text-[#EF4444]">Daily Mission</span>
          <span className="text-[#F2A900]">+150 CR</span>
        </div>
        <div className="mt-1 text-xs font-semibold text-white">Sector Clearance: 3 Hostiles</div>
        <div className="mt-1.5 h-1 w-full bg-white/10">
          <div className="h-full w-1/3 bg-[#F2A900]" />
        </div>
      </button>
    </aside>
  );
}

export function LobbyBottomActionBar({ currentMode, multiplayerRoom, onPlay, onOpenRoom }) {
  const statusText = multiplayerRoom?.code
    ? `Room ${multiplayerRoom.code} · Ready (${multiplayerRoom.players?.length || 1}/${multiplayerRoom.maxPlayers || 6})`
    : "Matchmaking Ready · Direct Deploy";

  return (
    <div className="pointer-events-auto flex flex-col items-stretch gap-2 lg:flex-row lg:items-end lg:justify-between">
      {/* Matchmaking Status + Primary Action Area */}
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
        <Button
          variant="hero"
          size="lg"
          className="lobby-cta-btn h-12 min-w-[230px] rounded-none border-b-2 border-[#B47A00] bg-[#F2A900] px-7 font-display text-base font-black uppercase tracking-[0.15em] text-[#0A0D12] hover:bg-[#FFC233]"
          onClick={onPlay}
        >
          <Play className="h-4 w-4 fill-current" /> Play {currentMode.label}
        </Button>

        <Button
          variant="outline"
          size="lg"
          className="h-12 rounded-none border-white/25 bg-[#0A0E14]/82 px-5 font-bold uppercase tracking-[0.12em] text-white hover:border-[#F2A900] hover:text-[#F2A900]"
          onClick={onOpenRoom}
        >
          <Shield className="h-4 w-4 text-[#F2A900]" /> Room
        </Button>

        <div className="hidden items-center gap-2 border border-white/10 bg-[#0A0D12]/72 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#CBD5E1] xl:flex">
          <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_6px_#34D399]" />
          {statusText}
        </div>
      </div>

      {/* Compact Keyboard Shortcut Status Bar */}
      <div className="hidden whitespace-nowrap border border-white/10 bg-[#0A0D12]/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#CBD5E1]/85 backdrop-blur-xs md:block">
        WASD Move · Shift/Z Run · C Crouch · G Inspect · R Reload
      </div>
    </div>
  );
}
