import { describe, expect, it } from "vitest";
import {
  GRAPHICS_PRESETS,
  PRIMARY_GRAPHICS_QUALITIES,
  resolveGraphicsPreset,
} from "../../client/src/game/performance/index.ts";
import {
  TACTICAL_PALETTE,
  getSharedGeometryLibrary,
  getSharedMaterialLibrary,
} from "../../client/src/game/scene/materialLibrary.ts";
import {
  computeTargetFov,
  toggleCameraMode,
} from "../../client/src/game/camera/index.ts";

describe("Phase 02 3D Rendering Foundation", () => {
  it("provides ordered Low, Medium, and High graphics presets", () => {
    expect(PRIMARY_GRAPHICS_QUALITIES).toEqual(["low", "medium", "high"]);
    expect(GRAPHICS_PRESETS.low.shadows).toBe(false);
    expect(GRAPHICS_PRESETS.low.contactShadows).toBe(false);
    expect(GRAPHICS_PRESETS.medium.shadows).toBe(true);
    expect(GRAPHICS_PRESETS.medium.contactShadows).toBe(true);
    expect(GRAPHICS_PRESETS.high.shadowMapSize).toBeGreaterThan(
      GRAPHICS_PRESETS.medium.shadowMapSize,
    );
    expect(resolveGraphicsPreset("unknown").quality).toBe("medium");
  });

  it("reuses singleton PBR materials and geometries across calls", () => {
    const matA = getSharedMaterialLibrary();
    const matB = getSharedMaterialLibrary();
    expect(matA).toBe(matB);
    expect(matA.gunmetal.metalness).toBeGreaterThan(0.7);
    expect(matA.asphalt.roughness).toBeGreaterThan(0.7);
    expect(TACTICAL_PALETTE.neonYellow).toBe("#f0b429");
    expect(TACTICAL_PALETTE.neonPurple).toBe("#7c5cd6");
    expect(TACTICAL_PALETTE.neonBlue).toBe("#3b9fd8");

    const geoA = getSharedGeometryLibrary();
    const geoB = getSharedGeometryLibrary();
    expect(geoA).toBe(geoB);
  });

  it("supports camera mode switching and dynamic FOV math", () => {
    expect(toggleCameraMode("tps")).toBe("fps");
    expect(toggleCameraMode("fps")).toBe("tps");
    expect(computeTargetFov({ isAiming: false, scopeFov: null }, 0, false)).toBe(72);
    expect(computeTargetFov({ isAiming: false, scopeFov: null }, 8, true)).toBe(80);
    expect(computeTargetFov({ isAiming: true, scopeFov: 36 }, 0, false)).toBe(36);
  });
});
