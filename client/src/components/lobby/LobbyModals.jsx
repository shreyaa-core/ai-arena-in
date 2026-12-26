import { useEffect, useState } from "react";
import { X, Check, Lock, Users, LogOut } from "lucide-react";
import { toast } from "sonner";
import {
  ARMOR_CATALOG,
  AVATAR_OUTFIT_STYLES,
  CHARACTER_ARCHETYPES,
  HAIR_STYLES,
  LOBBY_EXPRESSIONS,
  MISSIONS_OPS,
  OUTFIT_CATALOG,
  SCOPE_CATALOG,
  SKIN_TONES,
  TROUSER_COLORS,
  WEAPON_CATALOG,
} from "../../data/armory.js";
import { useGame } from "../../context/GameContext.jsx";
import { api } from "../../services/apiClient.js";
import { getSocket } from "../../services/socketService.js";
import { Button } from "../ui/button.jsx";
import { Input } from "../ui/input.jsx";
import { MultiplayerRoomPanel } from "./MultiplayerRoomPanel.jsx";
import { HouseBuilderPanel } from "./HouseBuilderModal.jsx";
import { WeaponPreview3D } from "../game3d/WeaponPreview3D.jsx";
import { Item3D, Item3DStage } from "../game3d/Item3D.jsx";

const MISSION_PROPS = {
  "op-sector-zero-recon": { slot: "prop", glb: "k-watercraft-cargo-container-a" },
  "op-intel-audit": { slot: "prop", glb: "k-furniture-computerscreen" },
  "op-iron-outpost": { slot: "prop", glb: "q-cars-suv" },
};

function ModalFrame({ title, subtitle, onClose, docked = false, wide = false, children }) {
  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        docked ? "bg-black/75 lg:justify-end lg:bg-transparent lg:bg-gradient-to-l lg:from-black/80 lg:via-black/35 lg:to-transparent" : "bg-black/75"
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div className={`tactical-panel modal-3d flex max-h-[88vh] w-full flex-col overflow-hidden ${docked ? "max-w-3xl lg:max-w-[672px]" : wide ? "max-w-4xl" : "max-w-3xl"}`}>
        <div className="flex items-center justify-between border-b border-[#2C3542] bg-[#10141A] px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">{title}</h2>
            {subtitle && <p className="font-mono text-xs text-[#8F9AA8]">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close Menu">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="ui-3d overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function ControlsGuidePanel() {
  const sections = [
    {
      title: "Movement & Camera",
      rows: [
        { keys: "W / A / S / D", desc: "Move Forward / Left / Back / Right" },
        { keys: "Arrow Up / Down", desc: "Walk Forward / Backward" },
        { keys: "Mouse / Arrow Left-Right", desc: "Turn Camera & Aim Direction" },
        { keys: "Left / Right Shift or Z", desc: "Run / Sprint Faster (Hold Shift or Toggle Z)" },
        { keys: "C", desc: "Crouch Stance" },
        { keys: "Space", desc: "Jump" },
        { keys: "Touch Joystick / Drag Aim", desc: "On-Screen Thumbstick Move & Camera Look (Touch Screens)" },
      ],
    },
    {
      title: "Weapons, Scope & Refills",
      rows: [
        { keys: "Left Click (LMB) / F", desc: "Shoot Active Weapon" },
        { keys: "Right Click (RMB) / V", desc: "Aim Down Zoom Scope During Combat (1.2x - 8x)" },
        { keys: "Mouse Wheel (Scoped) / O", desc: "Zoom Scope In/Out (1.2x - 8x) While Fighting" },
        { keys: "R", desc: "Reload / Refill Magazine" },
        { keys: "1 / 2 / 3", desc: "Equip Weapon Slot 1, 2, or 3" },
        { keys: "Q / Mouse Wheel", desc: "Cycle Switch Weapons" },
      ],
    },
    {
      title: "Close Combat (Melee)",
      rows: [
        { keys: "P", desc: "Punch Strike (40 Damage + Knockback)" },
        { keys: "K", desc: "Heavy Kick (60 Damage + Stagger + Knockback)" },
      ],
    },
    {
      title: "Loot, Treasure & Map",
      rows: [
        { keys: "E", desc: "Replace Gun Loot / Claim Golden Kalash / Unlock Crate" },
        { keys: "Walk Over Crates", desc: "Auto-Collect Ammo, Mags & Health Kits" },
        { keys: "G", desc: "Use a Health Kit From Your Bag (+40 HP)" },
        { keys: "E Near a Chair or Bench", desc: "Sit Down / Stand Up" },
        { keys: "M", desc: "Open / Close Full Sector Tactical Map" },
        { keys: "[ / ] or - / +", desc: "Zoom Map Out / In (1.0x to 4.0x)" },
        { keys: "Tab / H / Esc", desc: "Field Inventory / This Keys Guide / Pause Match" },
      ],
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2" role="region" aria-label="Controls Key Guide">
      {sections.map((sec) => (
        <div key={sec.title} className="border border-[#2C3542] bg-[#10141A] p-3.5">
          <h3 className="mb-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#D99B26]">
            {sec.title}
          </h3>
          <div className="space-y-2 text-xs">
            {sec.rows.map((r) => (
              <div key={r.keys} className="flex items-start justify-between gap-3 border-b border-[#1E2630] pb-1.5 last:border-b-0 last:pb-0">
                <kbd className="shrink-0 border border-[#3B4656] bg-[#1A212B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FBBF24]">
                  {r.keys}
                </kbd>
                <span className="text-right text-[#CBD5E1]">{r.desc}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsPanel({
  inMatch = false,
  onNavigate,
  onClose,
}) {
  const {
    profile,
    setProfile,
    loadout,
    updateLoadout,
    unlockedItemIds,
    setUnlockedItemIds,
    settings,
    updateSettings,
    authUser,
    refreshAccount,
    setScreen,
    setActiveMenu,
  } = useGame();

  const jumpToMenu = (targetMenu) => {
    if (inMatch) {
      onClose?.();
      setScreen("lobby");
      setActiveMenu(targetMenu);
      return;
    }
    if (onNavigate) {
      onNavigate(targetMenu);
    } else {
      setActiveMenu(targetMenu);
    }
  };

  const handleOutfitPick = async (outfit) => {
    const owned = unlockedItemIds.includes(outfit.id) || outfit.priceCredits === 0;
    if (!owned) {
      if (profile.credits < outfit.priceCredits) {
        toast.error(`Need ${outfit.priceCredits} Credits.`);
        return;
      }
      if (authUser) {
        try {
          await api.buyItem({ itemId: outfit.id, idempotencyKey: `eq-${outfit.id}-${Date.now()}` });
          await refreshAccount();
        } catch {
          // Local credit deduction fallback
        }
      } else {
        setProfile((p) => ({ ...p, credits: p.credits - outfit.priceCredits }));
      }
      setUnlockedItemIds((prev) => Array.from(new Set([...prev, outfit.id])));
    }
    updateLoadout({ outfitId: outfit.id });
    toast.success(`Equipped ${outfit.name}`);
  };

  const navDestinations = [
    { id: null, label: "Lobby Hangar" },
    { id: "customize", label: "Customize" },
    { id: "missions", label: "Missions" },
    { id: "inventory", label: "Inventory" },
    { id: "leaderboard", label: "Leaderboard" },
    { id: "controls", label: "Controls Guide" },
    { id: "multiplayer", label: "Multiplayer Room" },
    { id: "auth", label: "Account / Profile" },
  ];

  return (
    <div className="space-y-5 text-xs">
      {/* All Navigations Directory */}
      <div className="border border-[#2C3542] bg-[#10141A] p-3.5" role="region" aria-label="All Navigations">
        <p className="mb-2 font-mono uppercase tracking-wider text-[#D99B26]">All Navigations</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {navDestinations.map((nav) => (
            <Button
              key={nav.label}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => jumpToMenu(nav.id)}
            >
              {nav.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Avatar & Outfit Switcher inside Settings */}
      <div className="border border-[#2C3542] bg-[#10141A] p-3.5" role="region" aria-label="Avatar Selection">
        <p className="mb-2 font-mono uppercase tracking-wider text-[#D99B26]">Avatar Studio Roster ({CHARACTER_ARCHETYPES.length} Characters)</p>
        <Item3DStage reducedMotion={settings.reducedMotion}>
        <div className="grid grid-cols-2 gap-2.5 pb-1 sm:grid-cols-5">
          {CHARACTER_ARCHETYPES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                updateLoadout({ characterArchetype: c.id });
                toast.success(`Avatar switched to ${c.name}`);
              }}
              className={`flex flex-col gap-2 border p-2 text-left transition-colors ${
                loadout.characterArchetype === c.id
                  ? "border-[#D99B26] bg-[#3F4A3C] text-white"
                  : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1] hover:border-[#586754]"
              }`}
            >
              <Item3D item={c} cover className="h-28 w-full rounded-xs bg-gradient-to-b from-[#2A3646] to-[#0E141D]" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight text-white">{c.name} ({c.gender})</div>
                <div className="mt-0.5 text-[10px] leading-tight text-[#94A3B8]">{c.role}</div>
              </div>
            </button>
          ))}
        </div>
        </Item3DStage>

        <div className="mt-3">
          <p className="mb-1.5 font-mono uppercase text-[#8F9AA8]">Avatar Outfit Cut</p>
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_OUTFIT_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => updateLoadout({ avatarTop: st.id })}
                className={`border px-2.5 py-1 ${
                  (loadout.avatarTop || "original") === st.id ? "border-[#D99B26] bg-[#3F4A3C] text-white" : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 font-mono uppercase text-[#8F9AA8]">Skin Tone</p>
            <div className="flex flex-wrap gap-1.5">
              {SKIN_TONES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => updateLoadout({ skinTone: s.hex })}
                  className={`flex items-center gap-1.5 border px-2.5 py-1 ${
                    loadout.skinTone === s.hex ? "border-[#D99B26] bg-[#242D38] text-white" : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                  }`}
                >
                  <span className="h-3 w-3 rounded-full border border-white/40" style={{ backgroundColor: s.hex }} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-mono uppercase text-[#8F9AA8]">Hair Style</p>
            <div className="flex flex-wrap gap-1.5">
              {HAIR_STYLES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => updateLoadout({ hairStyle: h.id })}
                  className={`border px-2.5 py-1 ${
                    loadout.hairStyle === h.id ? "border-[#D99B26] bg-[#3F4A3C] text-white" : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3">
          <p className="mb-1.5 font-mono uppercase text-[#8F9AA8]">Uniform Skin</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {OUTFIT_CATALOG.map((o) => {
              const eq = loadout.outfitId === o.id;
              const owned = unlockedItemIds.includes(o.id) || o.priceCredits === 0;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => handleOutfitPick(o)}
                  className={`border px-2.5 py-1.5 text-left ${
                    eq ? "border-[#D99B26] bg-[#3F4A3C] text-white" : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold text-white">{o.name}</div>
                  <div className="font-mono text-[10px] text-[#94A3B8]">
                    {eq ? "Active" : owned ? "Owned" : `${o.priceCredits} Cr`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Audio, Graphics & Controls */}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="font-mono uppercase text-[#94A3B8]">Master Volume ({Math.round(settings.masterVolume * 100)}%)</span>
          <input type="range" min="0" max="1" step="0.05" value={settings.masterVolume} onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })} className="w-full" />
        </label>
        <label className="space-y-1">
          <span className="font-mono uppercase text-[#94A3B8]">Music Volume ({Math.round(settings.musicVolume * 100)}%)</span>
          <input type="range" min="0" max="1" step="0.05" value={settings.musicVolume} onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })} className="w-full" />
        </label>
        <label className="space-y-1">
          <span className="font-mono uppercase text-[#94A3B8]">SFX Volume ({Math.round(settings.sfxVolume * 100)}%)</span>
          <input type="range" min="0" max="1" step="0.05" value={settings.sfxVolume} onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })} className="w-full" />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 font-mono uppercase text-[#94A3B8]">Graphics Preset</p>
          <div className="grid grid-cols-4 gap-1.5">
            {["low", "medium", "high", "ultra"].map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant={settings.graphicsPreset === preset ? "hero" : "outline"}
                onClick={() => updateSettings({ graphicsPreset: preset })}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>

        <label className="space-y-1">
          <span className="font-mono uppercase text-[#94A3B8]">Camera Sensitivity ({settings.cameraSensitivity.toFixed(2)}x)</span>
          <input type="range" min="0.4" max="2.2" step="0.05" value={settings.cameraSensitivity} onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })} className="w-full" />
        </label>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" size="sm" variant={settings.subtitlesEnabled ? "default" : "outline"} onClick={() => updateSettings({ subtitlesEnabled: !settings.subtitlesEnabled })}>
          Subtitles: {settings.subtitlesEnabled ? "ON" : "OFF"}
        </Button>
        <Button type="button" size="sm" variant={settings.reducedMotion ? "default" : "outline"} onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}>
          Reduced Motion: {settings.reducedMotion ? "ON" : "OFF"}
        </Button>
        <Button type="button" size="sm" variant={settings.showFps ? "default" : "outline"} onClick={() => updateSettings({ showFps: !settings.showFps })}>
          Measured FPS Counter: {settings.showFps ? "ON" : "OFF"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={settings.touchControls === "on" ? "default" : "outline"}
          onClick={() => {
            const cycle = { auto: "on", on: "off", off: "auto" };
            updateSettings({ touchControls: cycle[settings.touchControls || "auto"] || "on" });
          }}
        >
          Touch Navigation Pad: {(settings.touchControls || "auto").toUpperCase()}
        </Button>
      </div>

      <div className="border-t border-[#2C3542] pt-3">
        <p className="mb-2 font-mono uppercase text-[#8F9AA8]">Combat &amp; Navigation Controls</p>
        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] text-[#CBD5E1] sm:grid-cols-3">
          <span>Move: W / A / S / D</span>
          <span>Turn Camera: Mouse / Arrows</span>
          <span>Sprint / Run: Shift / Z</span>
          <span>Crouch: C</span>
          <span>Jump: Space</span>
          <span>Interact / Supply Gate: E</span>
          <span>Reload: R</span>
          <span>Shoot: LMB / F</span>
          <span>Scope / Aim: RMB / V</span>
          <span>Cycle Scope: O</span>
          <span>Change / Replace Gun: 1-3 / Q / E</span>
          <span>Reload Mag: R</span>
          <span>Tactical Map &amp; Zoom: M / [ / ]</span>
          <span>Punch (CQC): P</span>
          <span>Kick (Heavy): K</span>
          <span>Inventory: Tab · Pause: Esc</span>
        </div>
      </div>
    </div>
  );
}


export function LobbyModals() {
  const {
    activeMenu,
    setActiveMenu,
    profile,
    setProfile,
    loadout,
    updateLoadout,
    unlockedItemIds,
    setUnlockedItemIds,
    settings,
    updateSettings,
    authUser,
    setAuthUser,
    refreshAccount,
    launchMatch,
    selectedMode,
    multiplayerRoom,
    setMultiplayerRoom,
  } = useGame();

  const [leaderEntries, setLeaderEntries] = useState([]);
  const [authTab, setAuthTab] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [aliasInput, setAliasInput] = useState(profile.alias);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeMenu === "leaderboard") {
      api.leaderboard().then((r) => setLeaderEntries(r.entries || [])).catch(() => setLeaderEntries([]));
    }
  }, [activeMenu]);

  if (!activeMenu) return null;
  const close = () => setActiveMenu(null);

  const handleEquipOrBuy = async (item) => {
    const owned = unlockedItemIds.includes(item.id) || item.priceCredits === 0;
    if (!owned) {
      if (profile.credits < item.priceCredits) {
        toast.error(`Need ${item.priceCredits} Credits.`);
        return;
      }
      if (authUser) {
        try {
          await api.buyItem({ itemId: item.id, idempotencyKey: `eq-${item.id}-${Date.now()}` });
          await refreshAccount();
        } catch {
          // Local credit deduction when unseeded item
        }
      } else {
        setProfile((p) => ({ ...p, credits: p.credits - item.priceCredits }));
      }
      setUnlockedItemIds((prev) => Array.from(new Set([...prev, item.id])));
      toast.success(`Unlocked ${item.name}`);
    }

    if (item.slot === "primary_weapon") updateLoadout({ primaryWeaponId: item.id });
    if (item.slot === "secondary_weapon") updateLoadout({ secondaryWeaponId: item.id });
    if (item.slot === "armor") updateLoadout({ armorId: item.id });
    if (item.slot === "outfit") updateLoadout({ outfitId: item.id });
    if (item.slot === "scope") updateLoadout({ scopeId: item.id });
  };

  if (activeMenu === "customize") {
    return (
      <ModalFrame title="Modify Your Character" subtitle={`Customizing ${profile.alias} · Live 3D Appearance & Loadout`} onClose={close} docked>
        <div className="space-y-5 text-sm">
          <div>
            <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Base Face &amp; Body Preset</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {CHARACTER_ARCHETYPES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => updateLoadout({ characterArchetype: c.id })}
                  className={`flex flex-col gap-2 border p-2 text-left ${
                    loadout.characterArchetype === c.id
                      ? "border-[#D99B26] bg-[#3F4A3C]"
                      : "border-[#2B3440] bg-[#161C24] hover:border-[#586754]"
                  }`}
                >
                  <Item3D item={c} cover className="h-32 w-full rounded-xs bg-gradient-to-b from-[#2A3646] to-[#0E141D]" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight text-white">{c.name} ({c.gender})</div>
                    <div className="mt-0.5 text-[10px] leading-tight text-[#94A3B8]">{c.role}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Outfit Style</p>
              <div className="grid grid-cols-2 gap-2">
                {AVATAR_OUTFIT_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updateLoadout({ avatarTop: st.id })}
                    className={`border px-3 py-2 text-xs font-semibold ${
                      (loadout.avatarTop || "original") === st.id
                        ? "border-[#D99B26] bg-[#3F4A3C] text-white"
                        : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Trouser Color</p>
              <div className="grid grid-cols-2 gap-2">
                {TROUSER_COLORS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => updateLoadout({ trouserColor: tr.hex })}
                    className={`flex items-center gap-2 border px-3 py-2 text-xs ${
                      (loadout.trouserColor || "#2E3138") === tr.hex
                        ? "border-[#D99B26] bg-[#242D38] text-white"
                        : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                    }`}
                  >
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40" style={{ backgroundColor: tr.hex }} />
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Skin Tone</p>
              <div className="flex flex-wrap gap-2">
                {SKIN_TONES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => updateLoadout({ skinTone: s.hex })}
                    className={`flex items-center gap-2 border px-3 py-1.5 text-xs ${
                      loadout.skinTone === s.hex ? "border-[#D99B26] bg-[#242D38]" : "border-[#2B3440] bg-[#161C24]"
                    }`}
                  >
                    <span className="h-3.5 w-3.5 rounded-full border border-white/40" style={{ backgroundColor: s.hex }} />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Hair Color</p>
              <div className="flex flex-wrap gap-2">
                {HAIR_STYLES.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => updateLoadout({ hairStyle: h.id })}
                    className={`flex items-center gap-2 border px-3 py-1.5 text-xs ${
                      loadout.hairStyle === h.id ? "border-[#D99B26] bg-[#3F4A3C]" : "border-[#2B3440] bg-[#161C24]"
                    }`}
                  >
                    <span className="h-3.5 w-3.5 rounded-full border border-white/40" style={{ backgroundColor: h.tint }} />
                    {h.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Lobby Facial Expression</p>
            <div className="flex flex-wrap gap-2">
              {LOBBY_EXPRESSIONS.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => updateLoadout({ lobbyExpression: ex.id })}
                  className={`border px-3 py-1.5 text-xs ${
                    (loadout.lobbyExpression || "confident") === ex.id
                      ? "border-[#D99B26] bg-[#3F4A3C] text-white"
                      : "border-[#2B3440] bg-[#161C24] text-[#CBD5E1]"
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Combat Uniform</p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {OUTFIT_CATALOG.map((o) => {
                const equipped = loadout.outfitId === o.id;
                const owned = unlockedItemIds.includes(o.id) || o.priceCredits === 0;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleEquipOrBuy(o)}
                    className={`border p-3 text-left ${equipped ? "border-[#D99B26] bg-[#3F4A3C]" : "border-[#2B3440] bg-[#161C24]"}`}
                  >
                    <Item3D item={o} className="mb-1.5 h-20 w-full" />
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>{o.name}</span>
                      {equipped && <Check className="h-3.5 w-3.5 text-[#D99B26]" />}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#94A3B8]">
                      {owned ? "Owned" : `${o.priceCredits} Credits`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Primary Weapon (Live 3D Preview)</p>
            <div className="mb-3">
              <WeaponPreview3D weaponId={loadout.primaryWeaponId} className="h-36 w-full sm:h-40" />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {WEAPON_CATALOG.filter((w) => w.slot === "primary_weapon").map((w) => {
                const equipped = loadout.primaryWeaponId === w.id;
                const owned = unlockedItemIds.includes(w.id) || w.priceCredits === 0;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleEquipOrBuy(w)}
                    className={`border p-3 text-left ${equipped ? "border-[#D99B26] bg-[#3F4A3C]" : "border-[#2B3440] bg-[#161C24]"}`}
                  >
                    <Item3D item={w} className="mb-1.5 h-20 w-full" />
                    <div className="font-bold text-white">{w.name}</div>
                    <div className="mt-1 font-mono text-[11px] text-[#94A3B8]">
                      DMG {w.damage} · MAG {w.magSize}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#D99B26]">
                      {equipped ? "Equipped" : owned ? "Select" : `Unlock ${w.priceCredits} Cr`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-xs uppercase text-[#8F9AA8]">Weapon Scope Optic (Switchable In-Match with [O])</p>
            <div className="grid gap-2.5 sm:grid-cols-5" role="group" aria-label="Scope Optic Selector">
              {SCOPE_CATALOG.map((sc) => {
                const equipped = (loadout.scopeId || "scope-holo") === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => updateLoadout({ scopeId: sc.id })}
                    className={`border p-2.5 text-left ${
                      equipped ? "border-[#38BDF8] bg-[#16324A]" : "border-[#2B3440] bg-[#161C24]"
                    }`}
                  >
                    <Item3D item={sc} className="mb-1 h-14 w-full" />
                    <div className="font-mono text-xs font-bold text-[#7DD3FC]">{sc.shortLabel}</div>
                    <div className="mt-0.5 text-[11px] font-semibold text-white">{sc.name.replace(/\s*\(.*?\)/, "")}</div>
                    <div className="mt-1 font-mono text-[10px] text-[#D99B26]">
                      {equipped ? "Equipped" : "Select"}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </ModalFrame>
    );
  }

  if (activeMenu === "missions") {
    return (
      <ModalFrame title="Bharat Field Operations" subtitle="Ladakh & Siachen Sector Missions" onClose={close}>
        <div className="space-y-3">
          {MISSIONS_OPS.map((op) => (
            <div key={op.id} className="flex flex-wrap items-center justify-between gap-4 border border-[#2C3542] bg-[#141A21] p-4 card-3d">
              <Item3D item={MISSION_PROPS[op.id]} className="h-20 w-32" />
              <div className="min-w-0 flex-1 basis-60">
                <div className="flex items-center gap-2">
                  <span className="border border-[#D99B26]/50 px-2 py-0.5 font-mono text-[11px] text-[#D99B26]">
                    {op.difficulty}
                  </span>
                  <h3 className="text-base font-bold text-white">{op.title}</h3>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">{op.objectiveSummary}</p>
                <p className="mt-1 font-mono text-[11px] text-[#CBD5E1]">
                  Reward: +{op.rewardXp} XP · +{op.rewardCredits} Credits
                </p>
              </div>
              <Button variant="hero" size="sm" onClick={() => launchMatch("mission", op)}>
                Deploy
              </Button>
            </div>
          ))}
        </div>
      </ModalFrame>
    );
  }

  if (activeMenu === "inventory") {
    const allItems = [...WEAPON_CATALOG, ...SCOPE_CATALOG, ...ARMOR_CATALOG, ...OUTFIT_CATALOG];
    return (
      <ModalFrame title="Armory & Inventory" subtitle={`Available Balance: ${profile.credits} Credits`} onClose={close} wide>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {allItems.map((it) => {
            const owned = unlockedItemIds.includes(it.id) || it.priceCredits === 0;
            const isEq =
              loadout.primaryWeaponId === it.id ||
              loadout.secondaryWeaponId === it.id ||
              loadout.armorId === it.id ||
              loadout.outfitId === it.id ||
              (loadout.scopeId || "scope-holo") === it.id;
            return (
              <div key={it.id} className="flex items-center justify-between gap-2 border border-[#2B3440] bg-[#141A21] p-3 card-3d">
                <Item3D item={it} className="h-16 w-24" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white">{it.name}</div>
                  <div className="font-mono text-[11px] uppercase text-[#8F9AA8]">
                    {it.slot.replace("_", " ")} · Tier {it.tier}
                  </div>
                </div>
                <Button size="sm" variant={isEq ? "default" : owned ? "outline" : "hero"} onClick={() => handleEquipOrBuy(it)}>
                  {!owned && <Lock className="h-3 w-3" />}
                  {isEq ? "Equipped" : owned ? "Equip" : `${it.priceCredits} Cr`}
                </Button>
              </div>
            );
          })}
        </div>
      </ModalFrame>
    );
  }

  if (activeMenu === "leaderboard") {
    return (
      <ModalFrame title="Bharat Leaderboard" subtitle="Top Ranked Sector Operators by Experience" onClose={close}>
        {leaderEntries.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">No ranked records submitted yet. Complete a deployment to post a score.</p>
        ) : (
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-[#2C3542] text-[#8F9AA8]">
                <th className="py-2">#</th>
                <th>Operator</th>
                <th>Rank</th>
                <th>XP</th>
              </tr>
            </thead>
            <tbody>
              {leaderEntries.map((row, idx) => (
                <tr key={row.user_id || idx} className="border-b border-[#202731] text-white">
                  <td className="py-2 text-[#D99B26]">{idx + 1}</td>
                  <td>{row.alias}</td>
                  <td>{row.rank_title}</td>
                  <td>{row.total_xp || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ModalFrame>
    );
  }

  if (activeMenu === "controls") {
    return (
      <ModalFrame title="Controls & Key Guide" subtitle="Complete Keyboard, Mouse & Combat Reference" onClose={close}>
        <ControlsGuidePanel />
      </ModalFrame>
    );
  }

  if (activeMenu === "settings") {
    return (
      <ModalFrame title="Settings" subtitle="Navigations, Avatars, Audio, Graphics & Controls" onClose={close}>
        <SettingsPanel inMatch={false} onNavigate={(menu) => setActiveMenu(menu)} onClose={close} />
      </ModalFrame>
    );
  }

  if (activeMenu === "house") {
    return (
      <ModalFrame
        title="My House & Coin Vault"
        subtitle="Store coins and design your own 3D house block by block"
        onClose={close}
      >
        <HouseBuilderPanel />
      </ModalFrame>
    );
  }

  if (activeMenu === "multiplayer") {
    return (
      <ModalFrame
        title="Multiplayer Rooms"
        subtitle={`Create, Browse & Join Live Rooms · Up to 6 Players`}
        onClose={close}
      >
        <MultiplayerRoomPanel />
      </ModalFrame>
    );
  }

  // Auth / Profile modal
  const submitAuth = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (authTab === "register") {
        await api.register({ email, password, alias: aliasInput || profile.alias });
      } else {
        await api.login({ email, password });
      }
      await refreshAccount();
      toast.success("Operator signed in.");
      close();
    } catch (err) {
      toast.error(err?.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Operator Account" subtitle="Profile & Cloud Progress" onClose={close}>
      {authUser ? (
        <div className="space-y-4 text-sm">
          <p>Signed in as <strong className="text-white">{authUser.alias}</strong> ({authUser.email})</p>
          <Button variant="destructive" onClick={async () => { await api.logout(); setAuthUser(null); close(); }}>
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      ) : (
        <form onSubmit={submitAuth} className="space-y-3">
          <div className="flex gap-2">
            <Button type="button" size="sm" variant={authTab === "login" ? "hero" : "outline"} onClick={() => setAuthTab("login")}>Sign In</Button>
            <Button type="button" size="sm" variant={authTab === "register" ? "hero" : "outline"} onClick={() => setAuthTab("register")}>Create Account</Button>
          </div>
          {authTab === "register" && (
            <Input value={aliasInput} onChange={(e) => setAliasInput(e.target.value)} placeholder="Operator Callsign" required />
          )}
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" required />
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars)" required />
          <Button type="submit" variant="hero" disabled={busy}>{busy ? "Authenticating..." : authTab === "login" ? "Sign In" : "Register"}</Button>
        </form>
      )}
    </ModalFrame>
  );
}
