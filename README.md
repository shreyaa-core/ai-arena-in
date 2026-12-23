# AI Arena IN (`ai-arena-in`) — Bharat Sector 3D Tactical Combat

**Live Deployment (Vercel):** [https://ai-arena-in.vercel.app](https://ai-arena-in.vercel.app)

**AI Arena IN (`ai-arena-in`)** is a browser-based, third-person 3D tactical shooter and survival game set in Bharat Sector, built with **React 19**, **Vite 6**, **Three.js / React Three Fiber**, **Drei**, **Rapier Physics**, **Node.js / Express 5**, **Socket.IO**, and **PostgreSQL**. Players customize rigged human operators, equip 3D GLB weapons and `1.2x–8x` scopes, drive tactical vehicles, loot supplies, manage their PUBG-style backpack, claim the **Golden Kalash** treasure, and enter a separate full-screen **3D Home Universe** to store coins and manually build their own house block by block.

## Key Features

- **Cinematic 3D Lobby:** Reference-matched tactical HUD, dual-ring gold launchpad with `<ContactShadows>` AO, `AI ARENA` wall sign, dusk/sky lighting, floating dust motes, smooth camera transitions (`Customize` hero close-up), and full free-roam ground movement across the alley and rear meadow (`WASD` / Arrows / touch joystick).
- **Simplified Game Modes:** Combined **`Solo / Squad`** selector card (inline toggle), **`Mission`**, and **`Training`** modes, plus live **Multiplayer Rooms** (Socket.IO, up to 6 players).
- **Dedicated 3D Home Universe & Coin Vault:** Full-screen sunlit world (`screen === "home"`) with smooth rolling hills, animated shimmering pond, 3-tier pine trees, stepping-stone path, and your walkable avatar. Switch to **Live Build Mode (`[B]`)** to place/erase (100% coin refund) **16 modular textured block types** across **4 floor levels** and **10 paint colors**, saved in `localStorage`. Store/withdraw coins and claim daily **`+150` coins** inside the **Coin Vault (`[V]`)**.
- **Dynamic Time-of-Day Sky Modes:** Live **Morning / Day / Evening / Night** switcher in both the Lobby and Home Universe (`RealisticSky.jsx`) with procedural atmospheric gradients, glowing sun/moon, smooth drifting clouds, and a 460-star night field.
- **Rigged 3D Characters & Real GLB Weapons:** 20+ selectable human GLB avatars + `HostileHuman.glb` with idle, walk, run, sprint, jump, crouch, aim, shoot, reload, inspect, punch, kick, and defeat animations, plus grounded opponent feet & shadows. Five optimized CC0 weapon GLBs (`rifle`, `marksman`, `shotgun`, `smg`, `pistol`) from `Touhid-HZ/shooter-asset-library` with metallic PBR sheen, centralized grip configs, recoil kickback, brass shell ejection, and live **3D gunsmith turntable previews** in Loadout and `Bag [Tab]`.
- **Tactical Battlefield & Driveable Cars:** Connected 6-zone map with Rapier physics, shrinking zone, loot crates, impact sparks, elimination shockwaves, and dynamic muzzle light. Two live driveable vehicles (**Tactical SUV** and **Sports Interceptor**) — press **`[E]`** to enter/exit, **`WASD`** to steer, **`Shift`** to turbo boost, and **ram opponents** for speed-scaled roadkills, knockback, VFX, loot drops, and kill credit.
- **PUBG-Style Controls & Backpack:** Translucent frosted-glass PUBG Mobile-style touch controls with sprint `LOCK` pill, and a 3-column **`Bag [Tab]`** screen (`Vicinity / Ground`, `Bag Contents` with capacity bar, and `Equipped Weapons` with live 3D weapon preview + scope selector).
- **Cinematic Loading Screen:** Preloaded full-screen AI Arena artwork with a single live slanted gold progress bar (`18% → 100%`), safety timeout, and smooth close-zoom reveal into the lobby.

## Quick Installation & Local Run

1. **Configure Environment Variables (optional for offline/guest play):**
   ```powershell
   copy .env.example .env
   ```
   Fill in PostgreSQL settings, JWT secrets, and optional backend `GROQ_API_KEY` / `GEMINI_API_KEY`. *(API keys remain strictly backend-side.)*

2. **Install Dependencies:**
   ```powershell
   npm install
   npm --prefix client install
   npm --prefix server install
   ```

3. **Run Tests & Production Build:**
   ```powershell
   npm.cmd --prefix client run test
   npm.cmd --prefix server run test
   npm.cmd --prefix client run build
   ```

4. **Start Development Servers:**
   ```powershell
   npm.cmd run dev
   ```
   Open **http://localhost:5173/** in a WebGL-capable browser.

## Docker Deployment

```powershell
docker compose up --build -d
```
- **Client (Nginx):** `http://localhost` (port `80`)
- **API & Socket Server:** `http://localhost:5000`
- **PostgreSQL 16:** port `5432` (auto-initialized from `database/`)

## Documentation

- [Implementation Status](IMPLEMENTATION_STATUS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Game Design & Controls](docs/GAME_DESIGN.md)
- [Asset Inventory & Licensing](docs/ASSET_INVENTORY.md)
- [Testing & Performance](docs/TESTING_AND_PERFORMANCE.md)
- [Database Setup & pgAdmin Guide](DATABASE_SETUP.md)
- [API Reference](docs/API_REFERENCE.md)
