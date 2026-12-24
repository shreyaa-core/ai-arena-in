import type { TimeOfDayMode, Vec3 } from "../core/types.ts";

export interface SceneConfig {
  timeOfDay: TimeOfDayMode;
  shadowsEnabled: boolean;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
}

export interface RenderFrameState {
  timeSec: number;
  dt: number;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  measuredFps: number;
}

export const DEFAULT_SCENE_CONFIG: SceneConfig = {
  timeOfDay: "day",
  shadowsEnabled: true,
  fogNear: 55,
  fogFar: 210,
  ambientIntensity: 0.72,
};

export * from "./materialLibrary.ts";
export * from "./GameCanvas.tsx";
export * from "./TacticalEnvironment3D.tsx";
export * from "./RenderLabPreview.tsx";
export * from "./TrainingScene.tsx";
export * from "./ShootingRangeScene.tsx";
export * from "./NeonDistrictScene.tsx";
export * from "./MovementTestScene.tsx";
