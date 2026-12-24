export type GraphicsQuality = "low" | "medium" | "high" | "ultra";

export const PRIMARY_GRAPHICS_QUALITIES: readonly GraphicsQuality[] = [
  "low",
  "medium",
  "high",
];

export interface GraphicsPreset {
  quality: GraphicsQuality;
  label: string;
  dpr: [number, number];
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  contactShadows: boolean;
  contactShadowResolution: number;
  ambientOcclusionHint: boolean;
  drawDistance: number;
  fogNear: number;
  fogFar: number;
  instancingDensity: number;
  postProcessing: boolean;
  toneMappingExposure: number;
  environmentResolution: number;
  lodDistances: [number, number];
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    quality: "low",
    label: "Low",
    dpr: [1, 1],
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    contactShadows: false,
    contactShadowResolution: 128,
    ambientOcclusionHint: false,
    drawDistance: 120,
    fogNear: 28,
    fogFar: 112,
    instancingDensity: 0.4,
    postProcessing: false,
    toneMappingExposure: 1.0,
    environmentResolution: 64,
    lodDistances: [18, 42],
  },
  medium: {
    quality: "medium",
    label: "Medium",
    dpr: [1, 1.5],
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    contactShadows: true,
    contactShadowResolution: 256,
    ambientOcclusionHint: false,
    drawDistance: 175,
    fogNear: 38,
    fogFar: 162,
    instancingDensity: 0.72,
    postProcessing: false,
    toneMappingExposure: 1.04,
    environmentResolution: 128,
    lodDistances: [28, 64],
  },
  high: {
    quality: "high",
    label: "High",
    dpr: [1, 2],
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    contactShadows: true,
    contactShadowResolution: 512,
    ambientOcclusionHint: true,
    drawDistance: 230,
    fogNear: 46,
    fogFar: 215,
    instancingDensity: 1.0,
    postProcessing: true,
    toneMappingExposure: 1.08,
    environmentResolution: 256,
    lodDistances: [38, 86],
  },
  ultra: {
    quality: "ultra",
    label: "Ultra",
    dpr: [1.5, 2],
    antialias: true,
    shadows: true,
    shadowMapSize: 4096,
    contactShadows: true,
    contactShadowResolution: 512,
    ambientOcclusionHint: true,
    drawDistance: 280,
    fogNear: 52,
    fogFar: 260,
    instancingDensity: 1.0,
    postProcessing: true,
    toneMappingExposure: 1.1,
    environmentResolution: 256,
    lodDistances: [46, 105],
  },
};

export function resolveGraphicsPreset(quality: string | undefined): GraphicsPreset {
  if (quality === "low" || quality === "medium" || quality === "high" || quality === "ultra") {
    return GRAPHICS_PRESETS[quality];
  }
  return GRAPHICS_PRESETS.medium;
}

export function detectRecommendedQuality(): GraphicsQuality {
  if (typeof navigator === "undefined") return "medium";
  const cores = navigator.hardwareConcurrency || 4;
  const isTouchSmall =
    typeof window !== "undefined" &&
    window.innerWidth <= 820 &&
    ("ontouchstart" in window || navigator.maxTouchPoints > 0);
  if (isTouchSmall || cores <= 4) return "low";
  if (cores >= 8) return "high";
  return "medium";
}

export * from "./FrameTimeMonitor.ts";
