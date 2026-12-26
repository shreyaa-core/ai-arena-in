import { Suspense, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Coins,
  Eraser,
  Gift,
  Hammer,
  Layers,
  Trash2,
  Vault,
} from "lucide-react";
import {
  BUILD_CATEGORIES,
  BUILD_COLORS,
  BUILD_GRID_SIZE,
  BUILD_HALF,
  BUILD_MAX_LEVELS,
  BUILD_PIECES,
  getBuildPiece,
} from "../../data/houseCatalog.js";
import { useGame } from "../../context/GameContext.jsx";
import { BuildBlockMesh, HouseModel3D } from "../../game3d/HouseModel3D.jsx";
import { Item3D } from "../game3d/Item3D.jsx";

function BuildGridCells({ level, onHoverCell, onPlaceCell }) {
  const cells = useMemo(() => {
    const arr = [];
    for (let x = -BUILD_HALF; x <= BUILD_HALF; x++) {
      for (let z = -BUILD_HALF; z <= BUILD_HALF; z++) {
        arr.push([x, z]);
      }
    }
    return arr;
  }, []);

  return (
    <group position={[0, level + 0.015, 0]}>
      <gridHelper args={[BUILD_GRID_SIZE, BUILD_GRID_SIZE, "#F2A900", "#475569"]} />
      {cells.map(([cx, cz]) => (
        <mesh
          key={`${cx}:${cz}`}
          position={[cx, 0.005, cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            onHoverCell?.(cx, cz);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 6) return; // ignore orbit drag release
            onPlaceCell?.(cx, cz);
          }}
        >
          <planeGeometry args={[0.98, 0.98]} />
          <meshBasicMaterial transparent opacity={0.0} />
        </mesh>
      ))}
    </group>
  );
}

export function HouseBuilderPanel() {
  const {
    profile,
    bankedCoins,
    dailyClaimedToday,
    depositCoins,
    withdrawCoins,
    claimDailyCoins,
    houseState,
    placeBuildBlock,
    removeBuildBlock,
    clearCustomHouse,
  } = useGame();

  const [tab, setTab] = useState("build"); // build | vault
  const [tool, setTool] = useState("place"); // place | erase
  const [category, setCategory] = useState("structure");
  const [selectedPieceId, setSelectedPieceId] = useState("wall");
  const [selectedColor, setSelectedColor] = useState("#B4533A");
  const [level, setLevel] = useState(0); // 0..3 -> Floor 1..4
  const [hoverCell, setHoverCell] = useState(null); // { x, z }

  const totalCoins = profile.credits + bankedCoins;
  const activePiece = getBuildPiece(selectedPieceId);
  const blocks = houseState?.customBlocks || [];

  const handlePieceSelect = (piece) => {
    setSelectedPieceId(piece.id);
    setSelectedColor(piece.defaultColor);
    setTool("place");
  };

  const handlePlaceCell = (cx, cz) => {
    if (tool !== "place") return;
    placeBuildBlock(selectedPieceId, cx, level, cz, selectedColor);
  };

  const handleBlockClick = (block, e) => {
    if (e.delta > 6) return;
    if (tool === "erase") {
      removeBuildBlock(block.id);
      return;
    }
    // Clicking an existing block in Build mode places directly on top or replaces floor cleanly
    if (block.type === "floor" && selectedPieceId !== "floor") {
      placeBuildBlock(selectedPieceId, block.x, block.y, block.z, selectedColor);
    } else if (block.y + 1 < BUILD_MAX_LEVELS) {
      placeBuildBlock(selectedPieceId, block.x, block.y + 1, block.z, selectedColor);
    } else {
      placeBuildBlock(selectedPieceId, block.x, block.y, block.z, selectedColor);
    }
  };

  const filteredPieces = BUILD_PIECES.filter((p) => p.category === category);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.22fr_1fr]" role="region" aria-label="Manual 3D House Builder and Coin Vault">
      {/* Left: Interactive 3D Manual Build Grid */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border border-white/12 bg-[#10141A] px-2.5 py-1.5">
          {/* Build / Erase Toggle */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTool("place")}
              className={`flex items-center gap-1 border px-2 py-1 font-mono text-[10px] font-bold uppercase ${
                tool === "place"
                  ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                  : "border-white/15 bg-black/30 text-[#CBD5E1] hover:text-white"
              }`}
            >
              <Hammer className="h-3 w-3" /> Place
            </button>
            <button
              type="button"
              onClick={() => setTool("erase")}
              className={`flex items-center gap-1 border px-2 py-1 font-mono text-[10px] font-bold uppercase ${
                tool === "erase"
                  ? "border-red-400 bg-red-500/85 text-white"
                  : "border-white/15 bg-black/30 text-[#CBD5E1] hover:text-white"
              }`}
            >
              <Eraser className="h-3 w-3" /> Erase (Refund)
            </button>
          </div>

          {/* Floor Level Selector */}
          <div className="flex items-center gap-1 font-mono text-[10px]">
            <Layers className="h-3 w-3 text-[#F2A900]" />
            {[0, 1, 2, 3].map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevel(lv)}
                className={`h-6 w-6 border font-bold ${
                  level === lv
                    ? "border-[#F2A900] bg-[#F2A900]/25 text-[#FDE68A]"
                    : "border-white/15 text-[#94A3B8] hover:text-white"
                }`}
              >
                {lv + 1}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={clearCustomHouse}
            disabled={blocks.length === 0}
            className="flex items-center gap-1 border border-white/15 px-2 py-1 font-mono text-[10px] font-bold uppercase text-red-300 hover:border-red-400 disabled:opacity-35"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>

        {/* 3D Canvas */}
        <div className="relative h-[300px] w-full overflow-hidden border border-[#F2A900]/35 bg-[#162230] sm:h-[340px]">
          <Canvas shadows dpr={[1, 1.5]}>
            <PerspectiveCamera makeDefault position={[8.5, 7.2, 9.8]} fov={42} />
            <color attach="background" args={["#1A2738"]} />
            <fog attach="fog" args={["#1A2738", 20, 46]} />
            <ambientLight intensity={0.6} />
            <hemisphereLight args={["#B8D4F2", "#2D4222", 0.72]} />
            <directionalLight position={[12, 16, 10]} intensity={2.0} castShadow color="#FFE8C2" />
            <directionalLight position={[-10, 8, -8]} intensity={0.85} color="#93C5FD" />

            {/* Grass Ground Base */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
              <planeGeometry args={[28, 28]} />
              <meshStandardMaterial color="#3B6229" roughness={0.95} />
            </mesh>

            <Suspense fallback={null}>
              {/* Manually Placed Blocks */}
              <HouseModel3D
                houseState={houseState}
                onBlockClick={handleBlockClick}
              />

              {/* Interactive Build Grid at Active Floor Level */}
              <BuildGridCells
                level={level}
                onHoverCell={(cx, cz) => setHoverCell({ x: cx, z: cz })}
                onPlaceCell={handlePlaceCell}
              />

              {/* Ghost Block Preview under Cursor */}
              {tool === "place" && hoverCell && (
                <BuildBlockMesh
                  ghost
                  block={{
                    type: selectedPieceId,
                    x: hoverCell.x,
                    y: level,
                    z: hoverCell.z,
                    color: selectedColor,
                  }}
                />
              )}
            </Suspense>

            <OrbitControls
              enablePan={false}
              minDistance={5}
              maxDistance={20}
              maxPolarAngle={Math.PI * 0.48}
              target={[0, 1.0, 0]}
            />
          </Canvas>

          <div className="pointer-events-none absolute left-2 top-2 border border-white/15 bg-black/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#FDE68A]">
            {tool === "place"
              ? `Click Grid to Place ${activePiece.name} (★ ${activePiece.cost}) · Drag to Rotate`
              : "Click Any Block to Remove & Refund 100% Coins"}
          </div>
          <div className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1.5 border border-[#F2A900]/50 bg-black/70 px-2 py-1 font-mono text-[10px] font-bold text-white">
            <Coins className="h-3.5 w-3.5 text-[#F2A900]" />
            <span>Total: {totalCoins.toLocaleString()}</span>
          </div>
        </div>

        {/* Stat Strip */}
        <div className="grid grid-cols-3 gap-2 text-center font-mono">
          <div className="border border-white/12 bg-[#10141A] p-1.5">
            <div className="text-[9px] uppercase text-[#94A3B8]">Wallet</div>
            <div className="text-sm font-black text-[#F2A900]">{profile.credits.toLocaleString()}</div>
          </div>
          <div className="border border-white/12 bg-[#10141A] p-1.5">
            <div className="text-[9px] uppercase text-[#94A3B8]">Vault Stored</div>
            <div className="text-sm font-black text-emerald-400">{bankedCoins.toLocaleString()}</div>
          </div>
          <div className="border border-white/12 bg-[#10141A] p-1.5">
            <div className="text-[9px] uppercase text-[#94A3B8]">Blocks Placed</div>
            <div className="text-sm font-black text-white">{blocks.length}</div>
          </div>
        </div>
      </div>

      {/* Right: Manual Design Palette / Coin Vault */}
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { id: "build", label: "Manual Builder", icon: Hammer },
            { id: "vault", label: "Coin Vault", icon: Vault },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-wider ${
                  tab === t.id
                    ? "border-[#F2A900] bg-[#F2A900] text-[#0B0E14]"
                    : "border-white/15 bg-[#10141A] text-[#CBD5E1] hover:border-[#F2A900]/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === "build" && (
          <div className="space-y-3">
            {/* Categories */}
            <div className="flex flex-wrap gap-1.5">
              {BUILD_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                    category === c.id
                      ? "border-[#F2A900] bg-[#F2A900]/20 text-[#FDE68A]"
                      : "border-white/15 bg-[#10141A] text-[#94A3B8] hover:text-white"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Piece Buttons */}
            <div className="grid grid-cols-2 gap-2">
              {filteredPieces.map((piece) => {
                const selected = selectedPieceId === piece.id && tool === "place";
                const canAfford = totalCoins >= piece.cost;
                return (
                  <button
                    key={piece.id}
                    type="button"
                    onClick={() => handlePieceSelect(piece)}
                    className={`flex flex-col items-start justify-between border p-2 text-left transition-colors ${
                      selected
                        ? "border-[#F2A900] bg-[#F2A900]/16"
                        : "border-white/12 bg-[#10141A] hover:border-white/35"
                    }`}
                  >
                    <Item3D item={piece} color={selected ? selectedColor : piece.defaultColor} className="mb-1 h-16 w-full" />
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate font-display text-xs font-bold uppercase text-white">
                        {piece.name}
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold ${
                          canAfford ? "text-[#F2A900]" : "text-red-400"
                        }`}
                      >
                        ★ {piece.cost}
                      </span>
                    </div>
                    <span className="mt-0.5 text-[10px] leading-tight text-[#94A3B8]">{piece.desc}</span>
                  </button>
                );
              })}
            </div>

            {/* Manual Paint Color Palette */}
            <div className="border border-white/12 bg-[#10141A] p-2.5">
              <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                <span>Block Paint Color</span>
                <span className="text-white">{BUILD_COLORS.find((c) => c.hex === selectedColor)?.name || "Custom"}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BUILD_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Color ${c.name}`}
                    onClick={() => setSelectedColor(c.hex)}
                    className={`h-6 w-6 rounded-sm border-2 transition-transform ${
                      selectedColor === c.hex ? "scale-110 border-[#F2A900]" : "border-white/25 hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <p className="font-mono text-[10px] text-[#94A3B8]">
              Pick any block &amp; color, choose floor level (1–4), and click on the 3D grid to build your house brick by brick. Erasing refunds 100% of your coins.
            </p>
          </div>
        )}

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

            <div className="space-y-2 border border-white/12 bg-[#10141A] p-3">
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

            <div className="space-y-2 border border-white/12 bg-[#10141A] p-3">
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
          </div>
        )}
      </div>
    </div>
  );
}
