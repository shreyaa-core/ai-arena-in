import { type PlatformAdapter, createWebPlatformAdapter } from "./platform.ts";

export interface ResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const DESKTOP_RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: "720p", label: "1280 × 720 (HD)", width: 1280, height: 720 },
  { id: "900p", label: "1600 × 900 (HD+)", width: 1600, height: 900 },
  { id: "1080p", label: "1920 × 1080 (Full HD)", width: 1920, height: 1080 },
  { id: "1440p", label: "2560 × 1440 (QHD)", width: 2560, height: 1440 },
];

export interface WebGLCapabilityReport {
  webgl2Supported: boolean;
  rendererInfo: string;
  maxTextureSize: number;
  pointerLockSupported: boolean;
}

export function isTauriRuntime(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

/**
 * Creates the active runtime PlatformAdapter (shared between Web and Windows Tauri).
 */
export function createRuntimePlatformAdapter(appVersion = "2.0.0"): PlatformAdapter {
  const web = createWebPlatformAdapter(appVersion);
  if (!isTauriRuntime()) return web;

  return {
    ...web,
    platform: "tauri",
  };
}

/**
 * Runtime WebGL2 / GPU acceleration / pointer-lock probe for benchmarking
 * inside browsers and Windows WebView2 before shipping an installer.
 */
export function probeWebGLCapabilities(): WebGLCapabilityReport {
  if (typeof document === "undefined") {
    return {
      webgl2Supported: false,
      rendererInfo: "unavailable",
      maxTextureSize: 0,
      pointerLockSupported: false,
    };
  }

  const pointerLockSupported = "pointerLockElement" in document;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) {
      return {
        webgl2Supported: false,
        rendererInfo: "software-or-missing",
        maxTextureSize: 0,
        pointerLockSupported,
      };
    }
    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererInfo = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));

    return {
      webgl2Supported: true,
      rendererInfo,
      maxTextureSize,
      pointerLockSupported,
    };
  } catch {
    return {
      webgl2Supported: false,
      rendererInfo: "error",
      maxTextureSize: 0,
      pointerLockSupported,
    };
  }
}
