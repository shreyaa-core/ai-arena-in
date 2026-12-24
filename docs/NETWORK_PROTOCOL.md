# AI ARENA — Multiplayer Network Protocol (Phase 01)

**Transport (New Authoritative Server):** Colyseus over WebSocket (`ws://` / `wss://`)  
**Legacy Transport (Preserved During Migration):** Socket.IO (`server/sockets/socketHandler.js`)  
**Target Capacity:** `10` players per competitive match (`2` min to start, configurable for training/squad)

---

## 1. Authority & Synchronization Model

- **One Authority Rule:** A match runs on **either** Colyseus (authoritative competitive mode) **or** legacy Socket.IO (deprecated rooms/chat). Never both simultaneously.
- **Simulation Tick Rates:**
  - Client render loop: Display refresh (`60–144 Hz`, delta-time clamped `<= 0.05s`).
  - Client input send rate: `20–30 Hz` (sequenced `InputFrame` messages).
  - Server simulation tick: Fixed `20 Hz` patch broadcast (`50ms` interval) with optional `60 Hz` internal sub-step for fast projectiles/collision.
- **Client Prediction & Reconciliation:**
  1. Local player applies `InputFrame` immediately using `movement/stepMovement()`.
  2. Each frame stores `{ seq, input, predictedPos }` in `PredictionBuffer`.
  3. Server processes queued inputs, validates speed/bounds/collision, and updates `lastProcessedSeq`.
  4. On authoritative snapshot receipt, client drops acknowledged inputs (`<= lastProcessedSeq`). If server position diverges beyond tolerance (`> 0.35m`), client smoothly reconciles/replays unacknowledged inputs.
- **Remote Entity Interpolation:**
  - Remote players are rendered `~100ms` behind live server time (2 ticks) using a timestamped `SnapshotBuffer` with linear position interpolation and shortest-angle yaw slerp.

---

## 2. Client → Server Messages

| Message Type | Payload Schema | Rate / Trigger | Server Validation |
|---|---|---|---|
| `player:input` | `{ seq, dt, moveX, moveZ, yaw, pitch, jump, crouch, sprint, isAiming }` | `20–30 Hz` | Clamp `moveX/Z ∈ [-1,1]`, `dt ∈ (0, 0.1]`, reject stale `seq`, verify alive state. |
| `player:shoot` | `{ seq, weaponId, origin, direction, clientTime }` | On fire | Verify alive, ammo > 0, cooldown elapsed (`fireRateRpm`), valid weapon ownership, server-side raycast/LOS & distance check. |
| `player:reload` | `{ weaponId }` | On reload | Verify weapon equipped and mag < max. |
| `player:switch_weapon` | `{ weaponId }` | On switch | Verify weapon is in player loadout / picked up. |
| `player:interact` | `{ targetId, kind }` (`"pickup"` \| `"vehicle_enter"` \| `"vehicle_exit"`) | On `[E]` | Verify proximity (`<= 4.5m`) and availability. |
| `room:ready` | `{ ready: boolean }` | Lobby phase | Verify sender is room member. |
| `room:team` | `{ squadTeam: "ALPHA" \| "BRAVO" }` | Squad lobby | Enforce team cap (`ceil(maxPlayers / 2)`). |
| `room:chat` | `{ message: string }` | User action | Trim, cap `160` chars, rate-limit. |

> **Security Guarantee:** Clients **never** send `damage`, `targetHp`, `kills`, or `alive` state. All combat outcomes are computed exclusively by the server.

---

## 3. Server → Client State & Events

### Synchronized Room State (`AuthoritativeMatchState`)
- `roomCode: string`
- `mode: GameMode`
- `status: "waiting" | "countdown" | "active" | "finished"`
- `maxPlayers: number` (`<= 10`)
- `zoneRadius: number`
- `zoneCenter: { x: number; z: number }`
- `matchTimeSec: number`
- `players: Map<sessionId, AuthoritativePlayer>`
  - `sessionId`, `userId`, `alias`, `squadTeam`, `archetype`, `avatarTop`, `weaponId`
  - `pos: { x, y, z }`, `vel: { x, y, z }`, `rotY`, `pitch`
  - `animState`, `isAiming`, `isShooting`, `isCrouched`
  - `hp` (`0..100`), `shield` (`0..50`), `kills`, `alive`, `ready`
  - `lastProcessedSeq: number`
- `vehicles: Map<vehicleId, AuthoritativeVehicle>`
  - `id`, `kind`, `pos`, `rotY`, `speed`, `driverSessionId`

### Ephemeral Events (`Broadcast`)
| Event Type | Payload | Purpose |
|---|---|---|
| `combat:shot` | `{ shooterId, weaponId, origin, endPoint, hit }` | Remote muzzle flash, tracer, audio cue. |
| `combat:damage` | `{ attackerId, targetId, damage, shieldAbsorbed, hpRemaining, killed }` | Hit marker, damage indicator, kill feed. |
| `match:countdown` | `{ secondsRemaining }` | Pre-match sync. |
| `match:finished` | `{ winnerTeam, winnerIds, summary }` | Results screen + persistence trigger. |
| `zone:phase` | `{ phase, targetRadius, shrinkDurationSec }` | Safe-zone warning & minimap ring. |
| `room:error` | `{ code, message }` | Rejects invalid actions without mutating state. |

---

## 4. Connection Lifecycle & Reconnection

1. Client obtains JWT from existing Express `/api/auth/login` or `/api/auth/me` (or guest token for casual modes).
2. Client calls `colyseus.joinOrCreate("arena_match", { mode, token, loadout })`.
3. Server verifies token via `server/src/auth/`, assigns spawn/team, and accepts up to `10` players.
4. On unexpected WebSocket drop during `"active"` match, Colyseus holds the player slot for `20s` via `allowReconnection(client, 20)`.
5. On match `"finished"`, server writes one authoritative summary record via `server/src/persistence/` to PostgreSQL (`multiplayer_matches`, `leaderboards`, `reward_transactions`).
