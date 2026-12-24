# AI ARENA — Modular Game Architecture (Phase 01)

**Repository:** `https://github.com/shreyaa-core/ai-arena-in`  
**Status:** Architecture Foundation (existing app code preserved untouched)  
**Target:** 10-player competitive futuristic tactical shooter (Browser + Windows PC via Tauri)

---

## 1. High-Level Separation of Concerns

```mermaid
flowchart TB
    subgraph Website["Website & Account Layer (Existing React App)"]
        Lobby["LobbyScreen.jsx"]
        Account["Auth / Profile / Passport / Shop"]
        Home["HomeUniverseScreen.jsx"]
        GameCtx["GameContext.jsx"]
    end

    subgraph GameEngine["Reusable Game Engine Layer (client/src/game/)"]
        Core["core/ (types, constants, config, platform, loop)"]
        InputMov["movement/ + physics/ (delta-time prediction)"]
        Cam["camera/ (TPS & FPS controller)"]
        CharAnim["characters/ + animation/"]
        Combat["weapons/ + combat/ + effects/ + audio/"]
        Scene["scene/ + maps/ + performance/"]
        NetClient["multiplayer/ (Colyseus transport + snapshots)"]
        GameUI["ui/ (HUD snapshot contract)"]
    end

    subgraph Backend["Authoritative Server Layer (server/src/)"]
        Rooms["rooms/ (Colyseus ArenaMatchRoom, max 10)"]
        Schemas["schemas/ (State & player contracts)"]
        Sim["simulation/ (Fixed 20Hz/60Hz tick & collision)"]
        SrvCombat["combat/ (Server-side hit/damage validation)"]
        Match["matchmaking/ (Queue & region routing)"]
        Auth["auth/ (JWT session bridge)"]
        Persist["persistence/ (Match results -> PostgreSQL)"]
    end

    Website -->|"Start match / loadout snapshot"| Core
    GameUI -->|"Read-only HUD snapshot"| Website
    Core --> InputMov & Cam & CharAnim & Combat & Scene & NetClient
    NetClient <-->|"WebSocket (Colyseus)"| Rooms
    Rooms --> Schemas & Sim & SrvCombat & Match & Auth & Persist
```

### Core Architectural Rules
1. **Website stays independent from gameplay math:** Lobby, auth, inventory, missions, shop, leaderboard, and Home Universe remain in the existing React app (`client/src/components/`, `client/src/context/`).
2. **One authority per match:**
   - **Offline / Solo / Training:** Local deterministic simulation in `client/src/game/`.
   - **Competitive 10-player multiplayer:** Authoritative Colyseus server (`server/src/`). Legacy Socket.IO remains isolated for chat/legacy rooms until deprecated behind `VITE_USE_COLYSEUS`.
3. **Zero circular dependencies:** Strict layered import direction:
   ```
   core/  <--  movement/, physics/, weapons/, maps/, audio/, performance/
          <--  characters/, animation/, camera/, combat/, effects/
          <--  scene/, multiplayer/, ui/
   ```
4. **Rendering ≠ Networking:** Three.js / R3F components consume immutable or ref-based render snapshots. They never hold socket instances or compute authoritative damage.
5. **Client Prediction ≠ Authoritative State:**
   - Client predicts local player movement immediately from `InputFrame` sequences.
   - Server runs the authoritative simulation and emits `AuthoritativeSnapshot` with `lastProcessedSeq`.
   - Client reconciles local state against server snapshots and interpolates remote entities.

---

## 2. Directory Layout

### Client (`client/src/game/`)
```text
client/src/game/
  core/          # Strong types, constants, feature flags, platform adapter (Web/Tauri), fixed-step loop
  scene/         # Scene bootstrap contract & R3F bridge types
  camera/        # TPS / FPS camera state, switching, ADS FOV math
  characters/    # Operator entity model & loadout binding contracts
  animation/     # Explicit locomotion/combat animation state machine
  movement/      # Pure delta-time velocity/momentum solver + prediction buffer
  physics/       # Unified collision queries & Rapier adapter boundary
  weapons/       # Weapon stats, recoil, ammo, switching contracts
  combat/        # Client shot intent, hit feedback, health/shield view model
  maps/          # Zone definitions, spawns, terrain height sampler interface
  multiplayer/   # Transport interface, Colyseus client boundary, snapshot interpolator
  audio/         # Spatial audio cue interface
  effects/       # Muzzle flash, tracers, shell casings, impact VFX event bus
  performance/   # Low / Medium / High / Ultra graphics presets & runtime budget
  ui/            # Read-only HUD snapshot types (decouples React HUD from frame loop)
```

### Server (`server/src/`)
```text
server/src/
  rooms/         # Colyseus room contracts & lifecycle (ArenaMatchRoom, max 10 players)
  schemas/       # Typed authoritative state schemas (PlayerState, VehicleState, MatchState)
  simulation/    # Fixed-timestep server tick, movement validation, safe-zone shrink
  combat/        # Server-side shot validation, raycast interface, damage/shield/kill logic
  matchmaking/   # Queue, mode, squad balancing, region routing contracts
  auth/          # JWT token verification bridge to existing Express auth
  persistence/   # Adapter interface writing completed matches to existing PostgreSQL tables
```

---

## 3. Desktop Packaging Readiness (Windows / Tauri)

To ship the exact same game engine as both a **browser app** and a **Windows desktop executable (Tauri)** without diverging codebases:
- All runtime-specific capabilities (fullscreen, pointer lock, local file storage, window focus, version info, native audio device hints) sit behind `PlatformAdapter` in `client/src/game/core/platform.ts`.
- Default implementation targets Web (`"web"`). When Tauri is added after browser stabilization, a `"tauri"` adapter plugs into the same interface without editing gameplay systems.
- Static assets remain relative-path safe and lazy-loaded.

---

## 4. Migration Strategy from Existing Codebase

No existing application files were rewritten in Phase 01:
- `client/src/game3d/*.jsx` continues powering the live deployed site (`https://ai-arena-in.vercel.app/`).
- `server/app.js`, `server/routes/*`, `server/sockets/socketHandler.js`, and `database/schema.sql` remain untouched and operational.
- Subsequent phases will incrementally move simulation logic from `ArenaWorld3D.jsx` into `client/src/game/` and attach Colyseus rooms in `server/src/` behind `VITE_USE_COLYSEUS`.
