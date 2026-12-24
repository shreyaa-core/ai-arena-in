import { useState } from "react";
import { OrbitControls } from "@react-three/drei";
import type { AnimationState } from "../core/types.ts";
import { ALL_ANIMATION_STATES } from "../animation/CharacterStateMachine.ts";
import { CharacterModel } from "../characters/CharacterModel.tsx";
import {
  type GraphicsQuality,
  PRIMARY_GRAPHICS_QUALITIES,
  detectRecommendedQuality,
} from "../performance/index.ts";
import { GameCanvas } from "./GameCanvas.tsx";
import { TacticalEnvironment3D } from "./TacticalEnvironment3D.tsx";

/**
 * Standalone preview surface for Phase 02 rendering + Phase 03 character/animation verification.
 * Accessible at /render-lab without affecting the existing lobby on /.
 */
export function RenderLabPreview() {
  const [quality, setQuality] = useState<GraphicsQuality>(() => detectRecommendedQuality());
  const [animState, setAnimState] = useState<AnimationState>("idle");
  const [fps, setFps] = useState<number>(60);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0e17] text-slate-100">
      <GameCanvas quality={quality} cameraPosition={[0, 2.5, 6.2]} cameraFov={48} onFpsSample={setFps}>
        <TacticalEnvironment3D quality={quality} />
        <CharacterModel
          position={[0, 0.28, 0]}
          rotationY={Math.PI}
          weaponSlot="assault"
          stateOverride={animState}
        />
        <OrbitControls
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.04}
          minDistance={2.5}
          maxDistance={28}
          target={[0, 1.25, 0]}
        />
      </GameCanvas>

      {/* Top preset & FPS bar */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120]/80 px-3 py-2 backdrop-blur-md">
        <a
          href="/"
          className="rounded border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-400 hover:text-slate-950"
        >
          ← Lobby
        </a>
        <span className="text-xs font-bold tracking-wider text-amber-400">
          RENDER &amp; CHAR LAB
        </span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
          {fps} FPS
        </span>
        <div className="flex items-center gap-1">
          {PRIMARY_GRAPHICS_QUALITIES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQuality(preset)}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase transition ${
                quality === preset
                  ? "bg-amber-400 text-slate-950"
                  : "bg-white/5 text-slate-300 hover:bg-white/15"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom animation state selector */}
      <div className="pointer-events-auto absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#0b1120]/80 p-2 backdrop-blur-md">
        {ALL_ANIMATION_STATES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setAnimState(st)}
            className={`rounded px-2 py-1 text-[10px] font-semibold uppercase tracking-wide transition ${
              animState === st
                ? "bg-sky-400 text-slate-950"
                : "bg-white/5 text-slate-300 hover:bg-white/15"
            }`}
          >
            {st.replace("_", " ")}
          </button>
        ))}
      </div>
    </div>
  );
}
