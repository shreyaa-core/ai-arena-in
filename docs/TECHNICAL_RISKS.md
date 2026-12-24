# AI ARENA — Technical Risks & Mitigations

**Repository:** `https://github.com/shreyaa-core/ai-arena-in`  
**Baseline Commit:** `main` @ `3983ba6`  
**Audit Date:** 2026-12-24

---

## Risk Register

| ID | Risk | Severity | Area | Current Evidence | Mitigation |
|---|---|---|---|---|---|
| **R1** | **Dual-authority conflict (Socket.IO vs. Colyseus)** | **Critical** | Multiplayer Architecture | `server/sockets/socketHandler.js` already runs live match state (`room:update`, `player:state`, `player:hit`, `room:zone`). Adding Colyseus alongside it without clear ownership will create split-brain player positions, HP, and eliminations. | Assign **one authority per match**: Colyseus owns competitive 10-player match simulation (`pos`, `hp`, `hits`, `zone`, `weapons`). Keep Socket.IO only for legacy rooms/chat behind a feature flag until deprecated. |
| **R2** | **Client-trusted hit & damage reporting** | **Critical** | Security / Anti-Cheat | `socketHandler.js` accepts `player:hit` with client-supplied `{ targetSocketId, damage }` (only clamped `1..85` server-side). No server-side raycast, line-of-sight, weapon fire-rate, or ammo validation exists. | In the new Colyseus server, send **shot inputs** (origin/direction/weapon/sequence) and validate range, fire-rate, ammo, LOS, and authoritative weapon damage server-side. |
| **R3** | **Static frontend hosting without live backend/DB** | **High** | Deployment / Ops | Vercel serves only `client/dist/` (`https://ai-arena-in.vercel.app/`). In frontend-only mode, `GET /api/auth/me` fails (HTTP 500) and falls back to local guest state; multiplayer rooms and PostgreSQL persistence require a separate persistent Node server. | Deploy Express + PostgreSQL + Colyseus on a dedicated stateful host (WebSocket-capable). Configure `VITE_API_URL`, `VITE_SOCKET_URL` / `VITE_COLYSEUS_URL`, and strict CORS allowlists. |
| **R4** | **Pure JavaScript codebase vs. TypeScript server plan** | **Medium** | Tooling / Maintainability | Zero `.ts` / `.tsx` files exist in `client/` or `server/`. A sudden full-repo rewrite to TypeScript risks regressions across 43 frontend and 35 backend files. | Adopt TypeScript **incrementally** for the new Colyseus server and shared protocol/schema types. Leave existing working `.js`/`.jsx` files untouched unless actively refactored. |
| **R5** | **Heavy initial 3D & Rapier bundle size** | **Medium** | Performance / Load Time | Rapier WASM (`~2.26 MB` chunk) and GLB weapon/character assets increase initial download and parse times, especially on mobile networks. | Keep `ArenaMatchContainer` and `HomeUniverseScreen` lazy-loaded, compress GLB textures, preload only lobby essentials, and add a runtime graphics preset (`Low` / `Medium` / `High` / `Ultra`). |
| **R6** | **Unhashed static image caching** | **Medium** | Caching / Updates | Public images such as `/assets/loading-bg.jpg` do not include Vite content hashes in their filenames, so stale artwork can persist in browser/CDN caches after deploys. | Enforce appropriate `Cache-Control` headers in `client/vercel.json` (already fixed for dot-regex escaping in `285a754`) and use query versioning or hashed imports for frequently updated assets. |
| **R7** | **In-memory multiplayer room state** | **Medium** | Reliability / Scaling | `server/sockets/socketHandler.js` stores all active rooms inside an in-memory JS `Map`. Any server restart drops all active matches and prevents horizontal scaling. | Persist match results to the existing `multiplayer_matches` and `leaderboards` PostgreSQL tables upon match completion. Plan Redis/presence adapter when scaling beyond one Colyseus node. |
| **R8** | **Large monolithic `ArenaWorld3D.jsx` coupling** | **Medium** | Code Architecture | Movement, camera, vehicle physics, enemy AI, combat, and React rendering live closely together in `ArenaWorld3D.jsx`, making unit testing, FPS camera addition, and network reconciliation harder. | Extract pure delta-time simulation helpers (movement, weapon state, camera controller) out of React components into `client/src/game3d/systems/` before wiring Colyseus reconciliation. |
| **R9** | **No FPS camera or TPS↔FPS toggle** | **Low** | Gameplay Completeness | Only Third-Person (TPS) with ADS zoom exists today; competitive shooters expect seamless TPS/FPS support. | Design camera controller as a mode-switching module (`"tps"` | `"fps"`) sharing the same yaw/pitch and recoil inputs without duplicating movement logic. |
| **R10** | **Legacy template directories in repo root** | **Low** | Repo Hygiene | Root `ai-arena/` still contains unused `.lovable`, `.output`, `.tanstack`, `.wrangler`, and a minimal root `public/` folder (`favicon.svg`, `robots.txt`). | Do not delete during audit; verify CI/Vercel root dir (`client/`) and remove unused root scaffolding in a dedicated cleanup commit later. |
| **R11** | **Missing automated multiplayer & E2E load tests** | **Medium** | QA / Stability | Current baseline covers `12` client unit tests and `16` server unit tests, but has no automated 10-player WebSocket load test, desync test, or hit-validation suite. | Add Colyseus room integration tests and a headless 10-bot load script before promoting competitive multiplayer to production. |

---

## Immediate Pre-Phase-1 Guardrails
1. Do **not** run Socket.IO and Colyseus combat state simultaneously in the same match.
2. Keep `https://ai-arena-in.vercel.app/` protected behind a feature flag during migration.
3. Run both `vitest run` (`client/`), `node --test` (`server/`), and `vite build` at the end of every phase.
