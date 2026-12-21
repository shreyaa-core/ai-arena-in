import { Suspense, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { ArrowDownToLine, ArrowUpFromLine, Check, Coins, Gift, Hammer, Home, Plus, Trash2, Vault } from "lucide-react";
import { HOUSE_PARTS, HOUSE_SLOTS, YARD_PROPS, YARD_SLOTS, getYardProp } from "../../data/houseCatalog.js";
import { useGame } from "../../context/GameContext.jsx";
import { HouseModel3D } from "../../game3d/HouseModel3D.jsx";

export function HouseBuilderPanel() {
  const {
    profile,
    bankedCoins,
    dailyClaimedToday,
    depositCoins,
    withdrawCoins,
    claimDailyCoins,
    houseState,
    buyOrEquipHousePart,
    buyYardProp,
    removeYardProp,
  } = useGame();

  const [tab, setTab] = useState("build"); // build | yard | vault
  const [activeSlot, setActiveSlot] = useState("walls");
  const totalCoins = profile.credits + bankedCoins;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.08fr_1fr]" role="region" aria-label="My House and Coin Vault">
      {/* Live Interactive 3D House Preview */}
      <div className="flex flex-col gap-2">
        <div className="relative h-[270px] w-full overflow-hidden border border-[#F2A900]/35 bg-gradient-to-b from-[#1A2636] via-[#131C28] to-[#0D1117] sm:h-[320px]">
          <Canvas shadows dpr={[1, 1.5]}>
            <PerspectiveCamera makeDefault position={[8.2, 5.4, 9.8]} fov={40} />
            <color attach="background" args={["#1A2738"]} />
            <fog attach="fog" args={["#1A2738", 18, 42]} />
            <ambientLight intensity={0.55} />
            <hemisphereLight args={["#A8C4E0", "#2A3622", 0.7]} />
            <directionalLight position={[10, 14, 10]} intensity={2.1} castShadow color="#FFE4B5" />
            <directionalLight position={[-8, 6, -8]} intensity={0.9} color="#93C5FD" />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
              <planeGeometry args={[28, 28]} />
              <meshStandardMaterial color="#3B6229" roughness={0.95} />
            </mesh>
            <Suspense fallback={null}>
              <HouseModel3D houseState={houseState} />
            </Suspense>
            <OrbitControls
              enablePan={false}
              minDistance={6}
              maxDistance={18}
              maxPolarAngle={Math.PI * 0.47}
              target={[0, 1.6, 0]}
            />
          </Canvas>
          <div className="pointer-events-none absolute left-2.5 top-2 border border-white/15 bg-black/55 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#FDE68A]">
            Drag to Rotate · Scroll to Zoom
          </div>
          <div className="pointer-events-none absolute bottom-2 right-2.5 flex items-center gap-1.5 border border-[#F2A900]/50 bg-black/65 px-2 py-1 font-mono text-[10px] font-bold text-white">
            <Coins className="h-3.5 w-3.5 text-[#F2A900]" />
            <span>Total: {totalCoins.toLocaleString()}</span>
          </div>
        </div>

        {/* Compact Coin Summary Strip */}
        <div className="grid grid-cols-3 gap-2 text-center font-mono">
          <div className="border border-white/12 bg-[#10141A] p-2">
            <div className="text-[9px] uppercase text-[#94A3B8]">Wallet</div>
            <div className="text-sm font-black text-[#F2A900]">{profile.credits.toLocaleString()}</div>
          </div>
          <div className="border border-white/12 bg-[#10141A] p-2">
            <div className="text-[9px] uppercase text-[#94A3B8]">Vault Stored</div>
            <div className="text-sm font-black text-emerald-400">{bankedCoins.toLocaleString()}</div>
          </div>
          <div className="border border-white/12 bg-[#10141A] p-2">
            <div className="text-[9px] uppercase text-[#94A3B8]">Yard Items</div>
            <div className="text-sm font-black text-white">
              {houseState.yardProps.length} / {YARD_SLOTS.length}
            </div>
          </div>
        </div>
      </div>

      {/* Right Control Panel */}
      <div className="flex flex-col gap-3">
        {/* Top Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "build", label: "Build House", icon: Hammer },
            { id: "yard", label: "Yard Props", icon: Home },
            { id: "vault", label: "Coin Vault", icon: Vault },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  active
                    ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                    : "border-white/15 bg-[#10141A] text-[#CBD5E1] hover:border-[#F2A900]/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* BUILD HOUSE TAB */}
        {tab === "build" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {HOUSE_SLOTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSlot(s.id)}
                  className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                    activeSlot === s.id
                      ? "border-[#F2A900] bg-[#F2A900]/20 text-[#FDE68A]"
                      : "border-white/15 bg-[#10141A] text-[#94A3B8] hover:text-white"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {(HOUSE_PARTS[activeSlot] || []).map((part) => {
                const owned = houseState.ownedPartIds.includes(part.id);
                const equipped = houseState.equipped[activeSlot] === part.id;
                const canAfford = totalCoins >= part.cost;
                return (
                  <div
                    key={part.id}
                    className={`flex items-center justify-between gap-3 border p-2.5 ${
                      equipped
                        ? "border-[#F2A900] bg-[#F2A900]/10"
                        : "border-white/12 bg-[#10141A]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {activeSlot === "theme" && (
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40"
                            style={{ backgroundColor: part.wallHex }}
                          />
                        )}
                        <span className="truncate font-display text-xs font-bold uppercase text-white">
                          {part.name}
                        </span>
                      </div>
                      {part.desc && <p className="mt-0.5 text-[11px] text-[#94A3B8]">{part.desc}</p>}
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!owned && !canAfford)}
                      onClick={() => buyOrEquipHousePart(activeSlot, part.id)}
                      className={`shrink-0 flex items-center gap-1 border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase ${
                        equipped
                          ? "border-[#F2A900]/50 bg-[#F2A900]/20 text-[#FDE68A]"
                          : owned
                            ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            : canAfford
                              ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14] hover:bg-[#FFC233]"
                              : "cursor-not-allowed border-white/10 bg-white/5 text-[#64748B]"
                      }`}
                    >
                      {equipped ? (
                        <><Check className="h-3 w-3" /> Built</>
                      ) : owned ? (
                        "Use"
                      ) : (
                        <>★ {part.cost}</>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* YARD PROPS TAB */}
        {tab === "yard" && (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {YARD_PROPS.map((prop) => {
                const canAfford = totalCoins >= prop.cost && houseState.yardProps.length < YARD_SLOTS.length;
                return (
                  <div key={prop.id} className="flex flex-col justify-between gap-2 border border-white/12 bg-[#10141A] p-2.5">
                    <div>
                      <div className="font-display text-xs font-bold uppercase text-white">{prop.name}</div>
                      <p className="mt-0.5 text-[10px] text-[#94A3B8]">{prop.desc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => buyYardProp(prop.id)}
                      className={`flex items-center justify-center gap-1 border py-1 font-mono text-[10px] font-bold uppercase ${
                        canAfford
                          ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14] hover:bg-[#FFC233]"
                          : "cursor-not-allowed border-white/10 bg-white/5 text-[#64748B]"
                      }`}
                    >
                      <Plus className="h-3 w-3" /> Place · ★ {prop.cost}
                    </button>
                  </div>
                );
              })}
            </div>

            {houseState.yardProps.length > 0 && (
              <div className="border-t border-white/10 pt-2">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  Placed In Your Yard ({houseState.yardProps.length})
                </div>
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {houseState.yardProps.map((item) => {
                    const meta = getYardProp(item.propId);
                    return (
                      <span
                        key={item.instanceId}
                        className="inline-flex items-center gap-1.5 border border-white/15 bg-[#121822] px-2 py-0.5 font-mono text-[10px] text-[#E2E8F0]"
                      >
                        {meta.name}
                        <button
                          type="button"
                          aria-label={`Remove ${meta.name}`}
                          onClick={() => removeYardProp(item.instanceId)}
                          className="text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* COIN VAULT TAB */}
        {tab === "vault" && (
          <div className="space-y-3">
            <div className="border border-[#F2A900]/35 bg-[#141A24] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#F2A900]">
                    Daily Stash Reward
                  </div>
                  <div className="mt-0.5 text-xs text-[#CBD5E1]">
                    Store free daily coins directly inside your Vault.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={dailyClaimedToday}
                  onClick={claimDailyCoins}
                  className={`flex shrink-0 items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-bold uppercase ${
                    dailyClaimedToday
                      ? "cursor-not-allowed border-white/10 bg-white/5 text-[#64748B]"
                      : "border-[#F2A900] bg-[#F2A900] text-[#0B0E14] hover:bg-[#FFC233]"
                  }`}
                >
                  <Gift className="h-3.5 w-3.5" />
                  {dailyClaimedToday ? "Claimed" : "+150 Coins"}
                </button>
              </div>
            </div>

            <div className="border border-white/12 bg-[#10141A] p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                <ArrowDownToLine className="h-3.5 w-3.5" /> Store Coins in Vault (Wallet → Vault)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[50, 100, profile.credits].map((amt, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={profile.credits <= 0}
                    onClick={() => depositCoins(i === 2 ? profile.credits : amt)}
                    className="border border-emerald-500/45 bg-emerald-500/12 py-1.5 font-mono text-[10px] font-bold uppercase text-emerald-300 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {i === 2 ? "Store All" : `+${amt}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-white/12 bg-[#10141A] p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                <ArrowUpFromLine className="h-3.5 w-3.5" /> Withdraw to Wallet (Vault → Wallet)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[50, 100, bankedCoins].map((amt, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={bankedCoins <= 0}
                    onClick={() => withdrawCoins(i === 2 ? bankedCoins : amt)}
                    className="border border-sky-400/45 bg-sky-500/12 py-1.5 font-mono text-[10px] font-bold uppercase text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {i === 2 ? "Withdraw All" : `-${amt}`}
                  </button>
                ))}
              </div>
            </div>

            <p className="font-mono text-[10px] text-[#94A3B8]">
              Coins earned from matches and daily rewards are saved automatically on your device. Both Wallet and Vault coins can be used to build and upgrade your house.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
