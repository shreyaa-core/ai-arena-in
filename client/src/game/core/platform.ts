/**
 * Platform abstraction boundary for Browser and Windows PC (Tauri) packaging.
 * Gameplay systems must depend on PlatformAdapter instead of calling window/navigator directly.
 */
export type RuntimePlatform = "web" | "tauri";

export interface PlatformAdapter {
  readonly platform: RuntimePlatform;
  isFullscreen(): boolean;
  requestFullscreen(): Promise<void>;
  exitFullscreen(): Promise<void>;
  readStorage(key: string): string | null;
  writeStorage(key: string, value: string): void;
  getAppVersion(): string;
}

export function createWebPlatformAdapter(appVersion = "2.0.0"): PlatformAdapter {
  return {
    platform: "web",
    isFullscreen: () => typeof document !== "undefined" && Boolean(document.fullscreenElement),
    requestFullscreen: async () => {
      if (typeof document !== "undefined" && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    },
    exitFullscreen: async () => {
      if (typeof document !== "undefined" && document.exitFullscreen && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    },
    readStorage: (key) => {
      try {
        return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      } catch {
        return null;
      }
    },
    writeStorage: (key, value) => {
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
      } catch {
        // Storage unavailable (private mode / quota exceeded)
      }
    },
    getAppVersion: () => appVersion,
  };
}
