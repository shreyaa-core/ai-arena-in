import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import * as THREE from "three";
import {
  type GraphicsPreset,
  type GraphicsQuality,
  resolveGraphicsPreset,
} from "../performance/index.ts";
import { TACTICAL_PALETTE } from "./materialLibrary.ts";

export interface GameCanvasProps {
  quality?: GraphicsQuality;
  enablePhysics?: boolean;
  cameraPosition?: [number, number, number];
  cameraFov?: number;
  className?: string;
  onFpsSample?: (fps: number) => void;
  children?: ReactNode;
}

/**
 * Throttled FPS monitor that reads elapsed deltas via refs without triggering
 * React state updates inside the WebGL frame loop.
 */
function FpsTelemetryProbe({ onFpsSample }: { onFpsSample?: (fps: number) => void }) {
  const framesRef = useRef(0);
  const windowStartRef = useRef(typeof performance !== "undefined" ? performance.now() : 0);

  useFrame(() => {
    if (!onFpsSample) return;
    framesRef.current += 1;
    const now = performance.now();
    const elapsed = now - windowStartRef.current;
    if (elapsed >= 750) {
      const fps = Math.round((framesRef.current * 1000) / elapsed);
      framesRef.current = 0;
      windowStartRef.current = now;
      onFpsSample(fps);
    }
  });

  return null;
}

function TacticalLightingRig({ preset }: { preset: GraphicsPreset }) {
  return (
    <>
      <color attach="background" args={[TACTICAL_PALETTE.obsidianBg]} />
      <fog attach="fog" args={[TACTICAL_PALETTE.fogTint, preset.fogNear, preset.fogFar]} />

      {/* Balanced hemisphere fill for clear architectural detail & shadows */}
      <hemisphereLight
        args={[TACTICAL_PALETTE.skyFill, TACTICAL_PALETTE.groundBounce, 1.12]}
      />

      {/* Primary directional key light */}
      <directionalLight
        position={[32, 46, 26]}
        intensity={2.55}
        color="#f5f8ff"
        castShadow={preset.shadows}
        shadow-mapSize={[preset.shadowMapSize, preset.shadowMapSize]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.03}
        shadow-camera-near={2}
        shadow-camera-far={125}
        shadow-camera-left={-54}
        shadow-camera-right={54}
        shadow-camera-top={54}
        shadow-camera-bottom={-54}
      />

      {/* Cool rear rim light separating character & weapon silhouettes from background */}
      <directionalLight
        position={[-24, 18, -32]}
        intensity={0.65}
        color="#9dbff2"
      />

      {/* Restrained cool/warm architectural accent lights */}
      <pointLight
        position={[-18, 7, -14]}
        color={TACTICAL_PALETTE.neonPurple}
        intensity={12}
        distance={36}
        decay={2}
      />
      <pointLight
        position={[18, 7, -14]}
        color={TACTICAL_PALETTE.neonBlue}
        intensity={12}
        distance={36}
        decay={2}
      />
      <pointLight
        position={[0, 5.5, 10]}
        color={TACTICAL_PALETTE.neonYellow}
        intensity={8}
        distance={26}
        decay={2}
      />

      {/* Offline procedural environment lighting (zero external HDRI fetch) */}
      <Environment resolution={preset.environmentResolution} frames={1} environmentIntensity={0.62}>
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[30, 30, 1]}
          color="#a8c0e8"
        />
        <Lightformer
          form="ring"
          intensity={1.9}
          position={[18, 6, -14]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[10, 10, 1]}
          color={TACTICAL_PALETTE.neonBlue}
        />
        <Lightformer
          form="ring"
          intensity={1.7}
          position={[-18, 6, -14]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[10, 10, 1]}
          color={TACTICAL_PALETTE.neonPurple}
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          position={[0, 3, 18]}
          rotation={[0, Math.PI, 0]}
          scale={[16, 4, 1]}
          color={TACTICAL_PALETTE.neonYellow}
        />
      </Environment>

      {preset.contactShadows && (
        <ContactShadows
          position={[0, 0.02, 0]}
          opacity={0.42}
          scale={56}
          blur={1.85}
          far={12}
          resolution={preset.contactShadowResolution}
          frames={1}
          color="#05080f"
        />
      )}
    </>
  );
}

/**
 * Reusable 3D rendering foundation for AI Arena.
 * Configures WebGL renderer, tone mapping, color management, shadows, fog,
 * environment lighting, contact shadows, and optional Rapier physics.
 */
export function GameCanvas({
  quality = "medium",
  enablePhysics = false,
  cameraPosition = [0, 7.5, 21],
  cameraFov = 58,
  className = "h-full w-full",
  onFpsSample,
  children,
}: GameCanvasProps) {
  const preset = useMemo(() => resolveGraphicsPreset(quality), [quality]);
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  if (contextLost) {
    return (
      <div className={`flex items-center justify-center bg-[#0a0e17] text-slate-200 ${className}`}>
        <div className="rounded-lg border border-amber-500/40 bg-slate-900/90 px-5 py-4 text-center">
          <p className="text-sm font-semibold tracking-wider text-amber-400">
            WebGL Context Lost
          </p>
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="mt-3 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Restore Renderer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <Canvas
        shadows={preset.shadows ? "percentage" : false}
        dpr={preset.dpr}
        camera={{
          fov: cameraFov,
          near: 0.15,
          far: preset.drawDistance,
          position: cameraPosition,
        }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: preset.toneMappingExposure,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl }) => {
          cleanupRef.current?.();
          const dom = gl.domElement;
          let disposed = false;
          const handleLost = (e: Event) => {
            if (disposed) return;
            e.preventDefault();
            setContextLost(true);
          };
          dom.addEventListener("webglcontextlost", handleLost, false);
          cleanupRef.current = () => {
            disposed = true;
            dom.removeEventListener("webglcontextlost", handleLost, false);
          };
        }}
      >
        <TacticalLightingRig preset={preset} />
        <FpsTelemetryProbe onFpsSample={onFpsSample} />
        {enablePhysics ? (
          <Physics gravity={[0, -24, 0]}>{children}</Physics>
        ) : (
          children
        )}
      </Canvas>
    </div>
  );
}
