# AI ARENA — Game Systems Specification (Phase 01)

This document defines the exact responsibilities, public interfaces, and dependency boundaries for every module inside `client/src/game/` and `server/src/`.

---

## 1. Client Game Systems (`client/src/game/`)

| System | Directory | Responsibility | Key Contracts | Depends On |
|---|---|---|---|---|
| **Core** | `core/` | Shared immutable types, gameplay constants (`MAX_PLAYERS = 10`, tick rates, physics bounds), feature flags (`VITE_USE_COLYSEUS`), Web/Tauri `PlatformAdapter`, fixed-timestep accumulator. | `GameConfig`, `Vec3`, `InputFrame`, `PlayerSnapshot`, `MatchSnapshot`, `PlatformAdapter` | *None* |
| **Scene** | `scene/` | Bridge contract between Three.js/R3F canvas and headless engine state; manages lighting/sky/world mount configs. | `SceneConfig`, `TimeOfDayMode`, `RenderFrameState` | `core/` |
| **Camera** | `camera/` | Independent camera state supporting **Third-Person (`tps`)** and **First-Person (`fps`)**, smooth mode switching, ADS zoom FOV (`1.2x–8x`), dynamic movement/vehicle FOV, recoil kick. | `CameraMode`, `CameraState`, `CameraConfig`, `computeCameraPose()` | `core/` |
| **Characters** | `characters/` | Operator rig/appearance descriptor, team/squad identity, equipped weapon/armor/optic binding, alive/downed/eliminated status. | `OperatorDescriptor`, `CharacterEntity` | `core/`, `weapons/` |
| **Animation** | `animation/` | Explicit finite-state machine for `idle`, `walk`, `run`, `sprint`, `crouch`, `jump`, `aim`, `shoot`, `reload`, `hit`, `dead` with transition metadata. | `AnimationState`, `AnimationTransition`, `resolveAnimationState()` | `core/` |
| **Movement** | `movement/` | Pure delta-time velocity-vector momentum solver (acceleration, friction, sprint/crouch speed, jump gravity, arena bounds) plus client-side prediction input buffer & reconciliation helper. | `MovementState`, `MovementParams`, `stepMovement()`, `PredictionBuffer` | `core/` |
| **Physics** | `physics/` | Unified collision & ground height query abstraction wrapping Rapier 2.2 on client (and deterministic height/AABB checks on server). | `GroundSample`, `RaycastHit`, `PhysicsWorldAdapter` | `core/` |
| **Weapons** | `weapons/` | Weapon stats (damage, fire rate, mag size, reload time, range, recoil, optic FOV), switching rules, ammo tracking. | `WeaponSpec`, `WeaponRuntimeState`, `canFireWeapon()` | `core/` |
| **Combat** | `combat/` | Client shot intent creation (origin, direction, weapon, sequence), shield-absorption preview math, hit-marker & elimination events. **Never authoritative in multiplayer.** | `ShotIntent`, `DamageResult`, `applyShieldedDamage()` | `core/`, `weapons/` |
| **Maps** | `maps/` | Map metadata, 6-zone layout, spawn points, safe-zone phases, terrain height sampler signature. | `MapDefinition`, `ZoneDefinition`, `SpawnPoint` | `core/` |
| **Multiplayer** | `multiplayer/` | Transport-agnostic client interface, Colyseus connection lifecycle contract, snapshot interpolation buffer for remote entities. | `MultiplayerTransport`, `ConnectionState`, `SnapshotBuffer` | `core/` |
| **Audio** | `audio/` | Spatial sound cue definitions (gunshot, reload, footstep, hit, elimination, vehicle) decoupled from Web Audio implementation. | `AudioCue`, `AudioEvent`, `AudioSystemAdapter` | `core/` |
| **Effects** | `effects/` | Event definitions for muzzle flash, bullet tracers, shell casings, hit sparks, elimination shockwaves. | `VfxEvent`, `VfxEmitterAdapter` | `core/` |
| **Performance** | `performance/` | Runtime graphics presets (`low`, `medium`, `high`, `ultra`) controlling shadows, DPR, draw distance, instancing density, and post-processing. | `GraphicsQuality`, `GraphicsPreset`, `GRAPHICS_PRESETS` | `core/` |
| **UI** | `ui/` | Read-only throttled HUD snapshot interface consumed by React UI components (prevents 60fps React re-renders). | `HudSnapshot`, `KillFeedEntry`, `MinimapBlip` | `core/`, `camera/`, `weapons/` |

---

## 2. Server Authoritative Systems (`server/src/`)

| System | Directory | Responsibility | Key Contracts |
|---|---|---|---|
| **Rooms** | `rooms/` | Colyseus match room lifecycle (create, join, leave, reconnect, start, finish, dispose) capped at `MAX_PLAYERS = 10`. | `MatchRoomConfig`, `RoomLifecycleHooks` |
| **Schemas** | `schemas/` | Authoritative state schema definitions synchronized over WebSocket to clients. | `AuthoritativePlayer`, `AuthoritativeVehicle`, `AuthoritativeMatchState` |
| **Simulation** | `simulation/` | Fixed-timestep (`20 Hz` network broadcast, `60 Hz` internal step max) movement validation, anti-teleport/speed gating, safe-zone shrink loop. | `SimulationConfig`, `validateMovementStep()`, `stepSafeZone()` |
| **Combat** | `combat/` | Server-side shot validation (fire-rate, ammo, range, LOS hook), weapon damage lookup, 60% shield absorption, elimination & match-end resolution. | `ServerShotRequest`, `ServerHitResult`, `resolveServerShot()` |
| **Matchmaking** | `matchmaking/` | Public/private room queue, mode filtering (`solo-survival`, `squad`, `mission`, `training-ground`), team balancing (`ALPHA`/`BRAVO`). | `MatchmakeRequest`, `MatchmakeTicket` |
| **Auth** | `auth/` | Verifies existing Express JWT tokens when clients join Colyseus rooms; supports guest identities safely in non-ranked modes. | `VerifiedSession`, `AuthVerifierAdapter` |
| **Persistence** | `persistence/` | Writes completed match summaries, kills, placements, XP, and coin rewards into existing PostgreSQL tables (`multiplayer_matches`, `leaderboards`, `reward_transactions`). | `MatchResultRecord`, `MatchPersistenceAdapter` |

---

## 3. Existing Code Mapping (Future Incremental Migration)

| Existing File | Target System(s) |
|---|---|
| `client/src/game3d/ArenaWorld3D.jsx` | `movement/`, `camera/`, `combat/`, `scene/` |
| `client/src/game3d/CharacterModel.jsx` | `characters/`, `animation/` |
| `client/src/game3d/ShooterLibAssets.jsx` + `client/src/data/armory.js` | `weapons/` |
| `client/src/game3d/CombatVFX.jsx` | `effects/` |
| `client/src/game3d/ArenaSixZones.jsx` + `mapZones.js` | `maps/` |
| `client/src/game3d/ShooterColliderProp.jsx` + `ModKitColliderProp.jsx` | `physics/` |
| `client/src/services/socketService.js` | `multiplayer/` (legacy fallback until Colyseus parity) |
| `client/src/utils/audio3d.js` | `audio/` |
| `client/src/components/game3d/GameHud3D.jsx` | `ui/` consumer |
| `server/sockets/socketHandler.js` | Replaced for competitive matches by `server/src/rooms/` + `simulation/` + `combat/` |
