# AI ARENA — Phase 00 Technical Project Audit

**Repository:** `https://github.com/shreyaa-core/ai-arena-in`  
**Local Path:** `C:\Users\DELL77\Documents\portfolio\ai-arena`  
**Branch / Baseline Commit:** `main` @ `3983ba6`  
**Audit Date:** 2026-12-24  
**Scope:** Read-only architectural audit (no application code modified)

---

## 1. Executive Summary

AI Arena is a working browser-based 3D tactical shooter prototype built on **React 19, Vite 6, Three.js, React Three Fiber (R3F), Drei, Rapier 2.2, and Socket.IO 4.8**, paired with an **Express 5 + PostgreSQL** backend (`server/` + `database/schema.sql`).

The codebase is written entirely in **ES Module JavaScript** (`.js` / `.jsx` — zero `.ts` / `.tsx` files in `client/` or `server/`). The frontend deploys cleanly as a static site to Vercel (`https://ai-arena-in.vercel.app/`), while the backend and PostgreSQL database are separate services not currently connected in the static-only deployment.

Before introducing **Colyseus** for a 10-player authoritative competitive server or packaging with **Tauri**, several key architectural decisions must be resolved cleanly so the existing working lobby, arena, progression, and deployed Vercel build remain intact.

---

## 2. Frontend Audit (`client/`)

### 2.1 `client/package.json` Snapshot
- **Package Name:** `ai-arena-in-client` (`v2.0.0`, `"type": "module"`)
- **Core UI & Routing:** `react@^19.2.0`, `react-dom@^19.2.0`, `react-router-dom@^7.6.0`, `lucide-react@^0.575.0`, `sonner@^2.0.7`, `recharts@^2.15.4`, `qrcode@^1.5.4`, `tailwindcss@^4.2.1`, `@tailwindcss/vite@^4.2.1`, `zod@^3.25.76`
- **3D & Physics:** `three@^0.187.0`, `@react-three/fiber@^9.8.2`, `@react-three/drei@^10.7.9`, `@react-three/rapier@^2.2.0`
- **Realtime:** `socket.io-client@^4.8.1`
- **Fonts:** `@fontsource/chakra-petch`, `@fontsource/roboto`, `@fontsource/share-tech-mono`
- **Testing & Tooling:** `vite@^6.3.5`, `vitest@^3.2.4`, `@testing-library/react@^16.0.0`, `jsdom@^25.0.1`, `eslint@^9.32.0`
- **TypeScript:** Not installed.

### 2.2 `client/src/` Structure
43 source files total:
- **Entry & Routing:** `main.jsx`, `App.jsx`
- **State & Services:** `context/GameContext.jsx`, `services/apiClient.js`, `services/socketService.js`
- **Data Catalogs:** `data/armory.js`, `data/houseCatalog.js`
- **Styles & Utils:** `styles/index.css` (single CSS file across the entire app), `utils/audio3d.js`, `utils/cn.js`
- **Lobby & Modals (`components/lobby/`):** `LobbyScreen.jsx`, `LobbyModals.jsx`, `MultiplayerRoomPanel.jsx`, `HouseBuilderModal.jsx`
- **In-Match UI (`components/game3d/`):** `ArenaMatchContainer.jsx`, `GameHud3D.jsx`, `TouchNavControls.jsx`, `WeaponPreview3D.jsx`, `ChallengeTerminalModal.jsx`
- **Home Universe (`components/home/`):** `HomeUniverseScreen.jsx`
- **Shared UI (`components/ui/`):** `button.jsx`, `input.jsx`, `progress.jsx`, `sonner.jsx`, `textarea.jsx`
- **3D Engine & Scenes (`game3d/`):**
  - `LobbyScene3D.jsx` — 3D lobby showcase & free-roam corridor/meadow
  - `ArenaWorld3D.jsx` — Main 3D match arena, movement, combat, vehicles, camera
  - `CharacterModel.jsx` — Rigged GLB operator character, animations, weapon grip mount
  - `WorldEnvironment.jsx`, `ArenaSixZones.jsx`, `ArenaLandmarks.jsx`, `InstancedEnvProps.jsx`, `mapZones.js`
  - `RealisticSky.jsx` — Procedural shader sky dome (Morning / Day / Evening / Night)
  - `ShooterLibAssets.jsx`, `ShooterColliderProp.jsx`, `ModKitAssets.jsx`, `ModKitColliderProp.jsx`
  - `CombatVFX.jsx`, `combatUtils.js`
  - `HouseModel3D.jsx`, `textures3d.js`

### 2.3 Routes & Universes
`client/src/App.jsx` defines a single React Router route (`<Route path="/">`, with `*` redirecting to `/`) rendering `GameViewportRouter()`, which switches on `GameContext.screen`:
- `"lobby"` → `LobbyScreen.jsx` (eager)
- `"playing"` → `ArenaMatchContainer.jsx` (lazy-loaded)
- `"home"` → `HomeUniverseScreen.jsx` (lazy-loaded)

### 2.4 Lobby, 3D Scene, Characters & Movement
- **Single Lobby Source of Truth:** Verified only one `LobbyScreen.jsx` and one `LobbyScene3D.jsx` exist in the repository.
- **Character Rendering:** `CharacterModel.jsx` loads rigged GLB models, applies tactical clothing/top options, attaches 3D GLB weapon models via `WEAPON_GRIP_CONFIG`, and plays idle/walk/run/sprint/crouch/jump/aim/shoot animations.
- **Movement:** Delta-time velocity-vector momentum movement (`vx`, `vz`) with ground sampling (`sampleArenaGroundY(x, z)`) across flat ground, ramps, and bridges. Free-roam movement is enabled across the lobby corridor/meadow as well as the match arena.
- **Vehicles:** Two driveable vehicles (`Tactical SUV`, `Sports Interceptor`) in the arena with `[E]` enter/exit, steering, boost, bridge driving, and speed-scaled roadkills.

### 2.5 Camera Controls
- **Third-Person (TPS):** Implemented in `ArenaWorld3D.jsx` with mouse/pointer-lock/touch/arrow yaw & pitch control, dynamic FOV (`72` walk, `75` run, `80` sprint, `62–72` driving), and scoped ADS zoom FOV (`1.2x–8x` via `scopeById`).
- **First-Person (FPS):** **Not implemented.** There is no FPS view or TPS/FPS toggle (`fps` identifiers in `ArenaWorld3D.jsx` are strictly FPS performance counters).

### 2.6 Physics Systems
- **Rapier (`@react-three/rapier@^2.2.0`)** is installed and wraps static/prop colliders (`ShooterColliderProp.jsx`, `ModKitColliderProp.jsx`) in the 3D scene.
- Player ground height sampling, vehicle kinematics, and some arena hit/boundary checks still run via custom JS helpers alongside Rapier rather than a single unified rigid-body/character-controller authority.

### 2.7 Socket.IO Client Integration
- Handled in `client/src/services/socketService.js` using `socket.io-client@^4.8.1`.
- Powers room listing, creation, matchmaking, join/leave, ready toggles, team switching, host controls, chat, live `player:state` / `player:moved`, `player:hit`, `room:zone`, and `room:event` updates.

### 2.8 Authentication & Player Profile
- `GameContext.jsx` + `services/apiClient.js` manage session state, guest fallback (persisted locally), loadout, coins/vault, daily bonus, and profile metadata.
- When running frontend-only without the backend/PostgreSQL server, `GET /api/auth/me` fails (HTTP 500 in dev proxy / offline mode) and the client falls back to local guest state.

---

## 3. Backend Audit (`server/` & `database/`)

### 3.1 `server/package.json` Snapshot
- **Package Name:** `ai-arena-in-server` (`v2.0.0`, `"type": "module"`)
- **Framework & Security:** `express@^5.1.0`, `cors@^2.8.5`, `helmet@^8.1.0`, `cookie-parser@^1.4.7`, `express-rate-limit@^7.5.0`, `zod@^3.25.76`, `dotenv@^16.5.0`
- **Auth:** `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`
- **Database:** `pg@^8.14.1` (PostgreSQL)
- **Realtime:** `socket.io@^4.8.1`
- **Tests:** `node --test ../tests/server/*.test.js`

### 3.2 REST API Endpoints (`server/routes/`)
| Route File | Base | Endpoints |
|---|---|---|
| `adminRoutes.js` | `/api/admin` | `GET /analytics`, `GET /missions` |
| `aiRoutes.js` | `/api/ai` | `GET /status`, `POST /chat`, `POST /evaluate`, `POST /playground`, `POST /efficiency-question`, `POST /vision`, `POST /stt` |
| `authRoutes.js` | `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `PATCH /me`, `POST /migrate-guest` |
| `challengeRoutes.js` | `/api/challenges` | `POST /request`, `POST /submit`, `POST /consume-unlock` |
| `gameRoutes.js` | `/api/game` | `GET /state`, `POST /attempts`, `POST /assessments`, `GET /shop`, `GET /equipment`, `POST /loadout`, `POST /matches/complete`, `POST /shop/buy`, `POST /daily-bonus`, `POST /skills/unlock`, `GET /leaderboard` |
| `passportRoutes.js` | `/api/passport` | `GET /me`, `GET /verify/:code` |

### 3.3 Database Schema (`database/schema.sql`)
27 PostgreSQL tables exist covering identity, progression, missions, economy, and multiplayer history:
- **Identity & Auth:** `users`, `refresh_sessions`, `characters`, `profiles`, `player_settings`, `friends`
- **Progression & Skills:** `player_progress`, `skill_mastery`, `skill_tree`, `user_skill_unlocks`, `tutorials`, `tutorial_progress`, `achievements`, `player_achievements`
- **Missions & AI Assessment:** `worlds`, `missions`, `mission_attempts`, `assessments`, `assessment_details`, `quests`, `quest_progress`, `ai_usage_logs`
- **Economy & Inventory:** `items`, `inventory`, `reward_transactions`
- **Competitive / Matches:** `leaderboards`, `multiplayer_matches`

### 3.4 Existing Multiplayer Architecture (`server/sockets/socketHandler.js`)
- **Transport:** Socket.IO inside the same Node.js/Express process.
- **Room Capacity:** `MAX_PLAYERS_PER_ROOM = 6`, `MIN_PLAYERS_PER_ROOM = 2` (below the 10-player target).
- **Arena Bounds:** `ARENA_HALF_EXTENT = 88`.
- **Events (`socket.on`):** `room:list`, `room:create`, `room:matchmake`, `room:join`, `room:leave`, `room:ready`, `room:team`, `room:config`, `room:kick`, `room:chat`, `room:start`, `room:restart`, `player:state`, `player:hit`, `player:task_unlocked`, `disconnect`.
- **Server-Broadcast Events (`io.to` / `socket.to`):** `room:update`, `room:started`, `room:zone`, `room:event`, `player:moved`.
- **State Authority Level:** **Partially authoritative / relay hybrid.**
  - Server owns room lifecycle, team balancing, spawn assignment, safe-zone radius, HP/shield math, and match finish conditions.
  - `player:state` performs bounds clamping and a basic speed gate (`dist <= 22 * dt + 2.5`) before relaying `player:moved`, with no server-side world collision or fixed-tick simulation.
  - `player:hit` accepts client-reported `{ targetSocketId, damage }` clamped to `1..85` without server-side raycast, line-of-sight, fire-rate, or ammo verification.
  - Room state is held strictly **in-memory** (`rooms` Map).

### 3.5 Legacy / Unused Template Directories
The repository root (`ai-arena/`) still contains unused template artifacts outside `client/` and `server/` (`.lovable`, `.output`, `.tanstack`, `.wrangler`, root `public/` with only `favicon.svg` and `robots.txt`).

---

## 4. Test & Build Baseline (`3983ba6`)
- **Client unit tests (`vitest run`):** `12/12` passing (last verified baseline).
- **Server tests (`node --test`):** `16/16` passing (last verified baseline).
- **Vite production build:** Clean (`~9.5s`).

---

## 5. Recommendations

### 5.1 Reuse vs. Refactor vs. Newly Build

| Category | Systems | Rationale |
|---|---|---|
| **Reuse As-Is** | `RealisticSky.jsx`, `textures3d.js`, `CombatVFX.jsx`, `WeaponPreview3D.jsx`, `HouseModel3D.jsx`, `HomeUniverseScreen.jsx`, `LobbyModals.jsx`, `TouchNavControls.jsx`, `database/schema.sql`, `authRoutes`, `gameRoutes`, `passportRoutes`, `aiRoutes` | Working, modular, and independent of the multiplayer authority transport. |
| **Refactor** | `ArenaWorld3D.jsx` (decouple movement/camera/combat simulation from React component), `CharacterModel.jsx` (clean animation state machine + remote interpolation), `GameContext.jsx` (separate persistent account state from ephemeral match state), `LobbyScreen.jsx` (align with live backend status when deployed) | Reduces re-renders and lets both solo/local and Colyseus multiplayer drive the same simulation core. |
| **Newly Build** | Colyseus authoritative 10-player match server (`game-server/` or `server/colyseus/`), shared deterministic movement/collision/combat math module, server-side raycast/hit validation, client snapshot interpolation & reconciliation, FPS camera mode + TPS/FPS toggle, automated multiplayer load/E2E tests, Tauri PC wrapper (post-browser stabilization) | Required to hit competitive 10-player integrity and smooth FPS/TPS gameplay. |

### 5.2 Genuinely Necessary Dependencies
- **Now (Phase 1+ multiplayer):**
  - Server: `colyseus` (or `@colyseus/core` + `@colyseus/ws-transport`), `@colyseus/schema`
  - Client: `colyseus.js`
  - Dev/Type safety (optional incremental): `typescript` only when introducing shared schemas or the new Colyseus server (do not rewrite working `client/src/` wholesale).
- **Later (after browser game stabilizes):**
  - `@tauri-apps/cli` + `@tauri-apps/api` for Windows PC packaging.
- **Avoid Adding:** Duplicate physics engines, extra state managers (Zustand/Redux only if profiling shows `GameContext` causes bottlenecks), or competing WebSocket frameworks beyond Socket.IO (chat/legacy) and Colyseus (authoritative match).

### 5.3 Safe Migration Strategy (Zero Downtime on Vercel)
1. **Feature-flag the new transport:** Add a runtime flag (e.g. `VITE_USE_COLYSEUS=true`) so `https://ai-arena-in.vercel.app/` continues running its existing lobby, solo/training mode, and Socket.IO fallback seamlessly while Colyseus is developed and verified.
2. **One authority per match:** Route new competitive 10-player matches exclusively through Colyseus. Keep Socket.IO only for legacy rooms/chat until parity is verified, then deprecate Socket.IO combat events (`player:state`, `player:hit`).
3. **Incremental TypeScript boundary:** Write the new Colyseus match server and shared message/schema definitions in TypeScript (`.ts`) while keeping existing `client/src/*.jsx` working unchanged.
4. **Deploy backend separately:** Host Express + PostgreSQL + Colyseus on a persistent Node/container host (Vercel only serves static `client/dist/`). Configure CORS and `VITE_API_URL` / `VITE_COLYSEUS_URL` cleanly via environment variables.
5. **Phase-gate every change:** Require unit tests, `vite build`, and live browser verification before merging to `main`.
