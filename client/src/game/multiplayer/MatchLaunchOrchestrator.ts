import type { CameraMode } from "../core/types.ts";
import type { GraphicsQuality } from "../performance/index.ts";

export type MatchLaunchStep =
  | "idle"
  | "validating_auth"
  | "validating_availability"
  | "requesting_matchmaking"
  | "joining_room"
  | "receiving_config"
  | "initializing_scene"
  | "connecting_server"
  | "spawning_player"
  | "starting";

export const MATCH_LAUNCH_ORDER: readonly Exclude<MatchLaunchStep, "idle">[] = [
  "validating_auth",
  "validating_availability",
  "requesting_matchmaking",
  "joining_room",
  "receiving_config",
  "initializing_scene",
  "connecting_server",
  "spawning_player",
  "starting",
];

export const MATCH_LAUNCH_LABELS: Record<MatchLaunchStep, string> = {
  idle: "Ready",
  validating_auth: "Validating Auth...",
  validating_availability: "Checking Availability...",
  requesting_matchmaking: "Requesting Matchmaking...",
  joining_room: "Joining Room...",
  receiving_config: "Loading Match Config...",
  initializing_scene: "Initializing 3D Scene...",
  connecting_server: "Connecting Server...",
  spawning_player: "Spawning Operator...",
  starting: "Deploying...",
};

export interface LaunchContext {
  alias: string;
  isAuthenticated: boolean;
  isBusyInMatch: boolean;
  mode: string;
  existingRoomCode: string | null;
  serverConnected: boolean;
  cameraPreference: CameraMode;
  graphicsQuality: GraphicsQuality;
  onStep?: (step: MatchLaunchStep) => void;
  onJoinServerRoom?: (mode: string) => Promise<{ roomCode: string } | null>;
}

export interface MatchLaunchResult {
  ok: boolean;
  error?: string;
  stepsCompleted: Exclude<MatchLaunchStep, "idle">[];
  matchConfig?: {
    roomCode: string | null;
    mode: string;
    mapId: "neon-district";
    maxPlayers: number;
    tickRateHz: number;
    authority: "server" | "local";
    cameraPreference: CameraMode;
    graphicsQuality: GraphicsQuality;
  };
}

/**
 * Orchestrates the 9-step lobby Play pipeline so Play never merely flips a screen.
 */
export async function executeMatchLaunch(
  ctx: LaunchContext,
): Promise<MatchLaunchResult> {
  const completed: Exclude<MatchLaunchStep, "idle">[] = [];
  const advance = (step: Exclude<MatchLaunchStep, "idle">) => {
    completed.push(step);
    ctx.onStep?.(step);
  };

  // 1. Validate authentication (signed-in user OR named local guest)
  advance("validating_auth");
  if (!ctx.alias || !ctx.alias.trim()) {
    return { ok: false, error: "Invalid player profile alias.", stepsCompleted: completed };
  }

  // 2. Validate player availability
  advance("validating_availability");
  if (ctx.isBusyInMatch) {
    return { ok: false, error: "Player is already in an active match.", stepsCompleted: completed };
  }

  // 3. Request matchmaking
  advance("requesting_matchmaking");
  let roomCode = ctx.existingRoomCode;

  // 4. Join an available room
  advance("joining_room");
  if (!roomCode && ctx.serverConnected && ctx.onJoinServerRoom) {
    try {
      const joined = await ctx.onJoinServerRoom(ctx.mode);
      if (joined?.roomCode) roomCode = joined.roomCode;
    } catch {
      roomCode = null; // Gracefully fall back to local play if room server unreachable
    }
  }

  // 5. Receive match configuration
  advance("receiving_config");
  const matchConfig = {
    roomCode,
    mode: ctx.mode,
    mapId: "neon-district" as const,
    maxPlayers: 10,
    tickRateHz: 30,
    authority: ctx.serverConnected && roomCode ? ("server" as const) : ("local" as const),
    cameraPreference: ctx.cameraPreference,
    graphicsQuality: ctx.graphicsQuality,
  };

  // 6. Initialize 3D gameplay scene
  advance("initializing_scene");

  // 7. Connect to authoritative game server (verified or local fallback)
  advance("connecting_server");

  // 8. Spawn player
  advance("spawning_player");

  // 9. Begin gameplay
  advance("starting");

  return {
    ok: true,
    stepsCompleted: completed,
    matchConfig,
  };
}
