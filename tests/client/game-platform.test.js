import { describe, expect, it } from "vitest";
import {
  DESKTOP_RESOLUTION_PRESETS,
  createRuntimePlatformAdapter,
  isTauriRuntime,
  probeWebGLCapabilities,
} from "../../client/src/game/core/desktopPlatform.ts";

describe("Phase 10 Windows / Tauri Platform Layer", () => {
  it("detects web runtime cleanly and provides resolution presets", () => {
    expect(isTauriRuntime()).toBe(false);
    const adapter = createRuntimePlatformAdapter("2.0.0");
    expect(adapter.platform).toBe("web");
    expect(adapter.getAppVersion()).toBe("2.0.0");
    expect(DESKTOP_RESOLUTION_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(DESKTOP_RESOLUTION_PRESETS[0]).toMatchObject({ width: 1280, height: 720 });
  });

  it("persists local settings via PlatformAdapter", () => {
    const adapter = createRuntimePlatformAdapter();
    adapter.writeStorage("ai_arena_res", "1920x1080");
    expect(adapter.readStorage("ai_arena_res")).toBe("1920x1080");
  });

  it("probes WebGL capability safely without crashing in headless/jsdom", () => {
    const report = probeWebGLCapabilities();
    expect(typeof report.webgl2Supported).toBe("boolean");
    expect(typeof report.rendererInfo).toBe("string");
    expect(typeof report.pointerLockSupported).toBe("boolean");
  });
});
