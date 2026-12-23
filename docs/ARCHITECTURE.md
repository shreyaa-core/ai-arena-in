# AI Arena IN — System Architecture

AI Arena IN is a pure-JavaScript ES6+ monorepo separating the React 19 + Three.js/R3F 3D client (`client/`), the Express 5 + Socket.IO server (`server/`), and the PostgreSQL relational database (`database/`).

## 1. Repository Layout

```text
ai-arena/
├── client/                          # React 19 + Vite 6 + Three.js + R3F + Drei + Rapier
│   ├── index.html                   # Full-screen #ai-arena-loader splash markup
│   ├── vercel.json                  # Cache headers (immutable hashed assets, revalidate media/GLB)
│   ├── public/assets/               # Logo, loading-bg.jpg, character GLBs, shooter-lib GLBs
│   └── src/
│       ├── App.jsx                  # Screen router: lobby | playing | home (lazy-loaded)
│       ├── main.jsx                 # Entry point + loader progress bar & close-zoom exit
│       ├── styles/index.css         # Tailwind v4 + lobby glass/skew + loader zoom CSS
│       ├── context/GameContext.jsx  # Auth, profile, XP, Wallet/Vault coins, houseState, settings
│       ├── data/
│       │   ├── armory.js            # Operators, modes, weapons, scopes, armor, outfits
│       │   └── houseCatalog.js      # 16 manual build blocks, 10 paint colors, 9x9x4 grid config
│       ├── game3d/
│       │   ├── LobbyScene3D.jsx     # Rapier-free 3D lobby, launchpad, free-roam hero, meadow house
│       │   ├── ArenaWorld3D.jsx     # Rapier 3D combat loop, AI, ground sampling, driveable cars/roadkill
│       │   ├── WorldEnvironment.jsx # Battlefield terrain, bridge, buildings, instanced forest
│       │   ├── ArenaSixZones.jsx    # Six connected tactical map zones
│       │   ├── ArenaLandmarks.jsx   # Orbital spire, dropship, barricades, towers
│       │   ├── CharacterModel.jsx   # Rigged GLB characters, IK arms, animations, recoil, shadows
│       │   ├── ShooterLibAssets.jsx # CC0 GLB loader, metallic weapon PBR, WEAPON_GRIP_CONFIG
│       │   ├── HouseModel3D.jsx     # Textured modular block renderer (reused in Lobby & Home Universe)
│       │   ├── RealisticSky.jsx     # Procedural Morning/Day/Evening/Night sky dome, stars & clouds
│       │   ├── CombatVFX.jsx        # Dust motes, hit sparks, kill shockwaves, brass shell casings
│       │   └── textures3d.js        # Cached procedural PBR canvas textures (grass, brick, shingle, water)
│       └── components/
│           ├── home/HomeUniverseScreen.jsx   # Full-screen playable 3D Home Universe + Build & Vault
│           ├── lobby/LobbyScreen.jsx         # Reference-matched HUD + simplified 3-mode selector
│           ├── lobby/LobbyModals.jsx         # Customize (with 3D gun preview), Rooms, Bag, Settings
│           └── game3d/
│               ├── ArenaMatchContainer.jsx   # Match lifecycle & HUD bridge
│               ├── GameHud3D.jsx             # Tactical HUD, minimap, drive prompts, 3-col Bag [Tab]
│               ├── TouchNavControls.jsx      # PUBG-style translucent thumbstick & circular buttons
│               └── WeaponPreview3D.jsx       # Live rotating 3D GLB gunsmith turntable
├── server/                          # Node.js + Express 5 + Socket.IO + pg
├── database/                        # schema.sql, migrations/, seeds/, pgadmin_full_setup.sql
├── tests/                           # client/ (Vitest: 12 tests), server/ (node --test: 16 tests)
└── docs/                            # Architecture, Game Design, API, Database, Testing
```

## 2. Three Lazy-Loaded 3D Universes

| Route State (`screen`) | Component | Physics | Purpose |
| :--- | :--- | :--- | :--- |
| `"lobby"` | `LobbyScene3D` + `LobbyScreen` | None (lightweight) | Showcase, free-roam courtyard & meadow, mode selection, customization, rooms |
| `"playing"` | `ArenaMatchContainer` + `ArenaWorld3D` | Rapier 3D | Tactical combat, loot, shrinking zone, driveable cars & roadkill, treasure |
| `"home"` | `HomeUniverseScreen` | Lightweight custom | Sunlit free-roam valley, live manual block-by-block house builder, Coin Vault |

## 3. Performance & Grounding Design

- **Zero Rapier in Lobby & Home Universe:** Keeps initial lobby bundle fast (`LobbyScene3D` `~19 kB`, `HomeUniverseScreen` `~19 kB`, `CombatVFX` `~4.2 kB`, `RealisticSky` `~5.8 kB`).
- **GPU Instancing:** 2,200 lobby grass clumps (`LobbyGrassField`), outer forest batches, and perimeter buttresses use single-draw-call `InstancedMesh`.
- **Cached Procedural PBR Textures:** `textures3d.js` caches all generated canvas textures (`meadow`, `brick`, `asphalt`, `stone`, `wood`, `water`, `tint-masonry`, `roof-shingle`) with anisotropy.
- **Exact Ground Height Sampling:** `sampleArenaGroundY(x, z)` keeps non-Rapier AI enemies and driveable vehicles smoothly flush on top of the stone creek bridge (`y = 0.50` / `0.53`) and both ramps (`z = 25.8..29.5` and `z = 38.5..42.2`).
- **Local Persistence:** `GameContext.jsx` persists alias, level, XP, Wallet coins, Vault-stored coins, daily reward claim date, custom 3D house blocks, loadout, unlocked items, `timeOfDay`, and settings in `localStorage`.
