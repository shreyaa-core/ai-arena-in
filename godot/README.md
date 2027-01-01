# AI Arena: Godot game

The 10-player battle game set in Esplanade and Park Street, Kolkata. It lives beside the React + Vite website in this repository and shares no code with it.

**Status:** Phases 1 (project setup), 2 (map import), 3 (3D roads and buildings), 4 (textures, trees, lamps, sky), 5 (player and camera), 6 (weapons and combat), 7 (vehicles), 8 (multiplayer networking) and 9 (rounds, loot and matchmaking) are done. You can explore the whole district on foot or by car as one of five characters, and fight practice opponents with five guns. Over the network, ten fighters play rounds: find guns in the streets, stay in the shrinking safe zone, and be the last one standing. The website opens the browser build (Phase 10, partly done).

## Run it

Needs [Godot 4.8](https://godotengine.org/download) (standard version, not .NET). On Windows: `winget install GodotEngine.GodotEngine`.

| What | Command, from the repository root |
|---|---|
| Open in the editor | `godot --editor --path godot` |
| Play | `godot --path godot` |
| First run on a new computer | `godot --headless --path godot --import` |
| Tests | `godot --headless --path godot --script res://tests/run_tests.gd` |
| Import the map again after changing it | `godot --headless --path godot --script res://map/import_city.gd` |
| Build the 3D city again after that, or after changing `map/` code | `godot --headless --path godot --quit-after 2 --script res://map/build_city.gd` |
| Paint the textures again (needs a screen), then run the "First run" command | `godot --path godot --quit-after 600 --script res://map/paint_textures.gd` |
| Run only some tests | `godot --headless --path godot --script res://tests/run_tests.gd -- test_settings test_project` |
| Measure this computer | `godot --path godot res://dev/walk_check.tscn -- --bench` (`city_check` measures the city alone, `combat_check` with `-- --bench --opponents=9` a fight of ten) |
| Make the sounds again (needs Python), then run the "First run" command | `python godot/art_source/sounds/make_sounds.py godot/assets/sounds` |
| Run a match for others, without a window | `godot --headless --path godot res://net/server.tscn` (options below, under Network) |
| Run a matchmaker, which starts matches as people come | `godot --headless --path godot res://net/matchmaker.tscn` (options below, under Matchmaking) |
| Browser build | `npm run export:web` in the main folder, with the engine's path in `GODOT` if `godot` is not a command. Needs Chrome |
| Windows build | `godot --headless --path godot --export-release Windows` |

Builds need the export templates (Editor > Manage Export Templates) and go to `build/`, which git ignores.

## Folders

One folder per part of the game. Each holds its own scenes, scripts and materials.

| Folder | Holds | Filled in |
|---|---|---|
| `core/` | Settings and other code every part may use | Phase 1 |
| `ui/` | Menus and in-match display | Phase 1 onwards |
| `dev/` | Test scenes for developers | Phase 1 |
| `tests/` | Automatic tests, left out of builds | Every phase |
| `map/` | Map import, roads, buildings, environment | Phases 2 to 4 |
| `player/` | Movement, camera, animation | Phase 5 |
| `combat/` | Weapons, damage, health, respawn | Phase 6 |
| `vehicles/` | Cars and their physics | Phase 7 |
| `match/` | Rounds, safe zone, loot, spawn points, practice opponents | Phases 6 and 9 |
| `net/` | Match server, connection, prediction, matchmaker | Phases 8 and 9 |
| `assets/` | Finished models, textures and sounds | Phase 4 onwards |
| `art_source/` | Sources of the models: Blender files and conversion scripts, also for sounds. Godot ignores this folder | Phase 4 onwards |

**Who may use whom:** `core` uses nothing else. `map`, `player`, `combat` and `vehicles` use `core`. `match` puts those together. `net` carries a match over the network. `ui` only reads and shows; no game rule lives there.

## Decisions

**Compatibility renderer.** It is the only Godot renderer that runs in browsers, and the lightest one for low-cost computers. Sunlight with shadows comes out brighter in it than without, so each quality level in `core/settings.gd` sets its own sun strength.

**Browser build without threads.** The threaded build needs special security headers on the whole website, which can break sign-in windows and embedded content.

**The server decides everything (Phase 8).** A Godot program without graphics runs each match, at most 10 players, using the same movement and combat code as the game. Players send only their inputs. Browsers cannot use Godot's usual UDP networking, so everyone connects by WebSocket.

This replaces the Colyseus plan in `docs/GAME_ARCHITECTURE.md` for this game only. A JavaScript server would need a second copy of all movement, vehicle and collision rules.

**Accounts stay in the existing Express server (Phases 9 and 10).** It will hand a signed-in player a short-lived match ticket, and the match server will check it. The game never sees passwords.

**One map source.** `map/import_city.gd` reads `public/data/esplanade-parkstreet.geojson`, the same file the website uses, and writes `map/kolkata.res`. The game loads only the small result. A test fails if the two no longer match.

**The map stores facts, not guesses.** `map/city_map.gd` describes the data. Only 129 of the 4,677 buildings have a mapped height or floor count; the rest are marked unknown. Only the Park Street Flyover is a real bridge. OpenStreetMap's `layer` tag on other lanes is drawing order, not height.

**The city is built ahead of time.** `map/build_city.gd` turns the map into `map/kolkata_city.scn` in about 5 seconds, so players only load finished shapes. A test builds it again and fails if the saved copy is out of date.

| File in `map/` | Job |
|---|---|
| `city_builder.gd` | Splits the city into 200 m blocks, so what is out of view costs nothing |
| `street_plan.gd` | Divides the ground into road, pavement and open ground without gaps or overlaps |
| `building_maker.gd` | Walls, shops, awnings and roof, and the estimate where no height is mapped |
| `tree_maker.gd` | The shapes of the four kinds of tree, near and far |
| `street_planter.gd` | Where trees, street lamps and street furniture stand |
| `prop_maker.gd` | Benches, tea stalls, post boxes and planters |
| `tank_maker.gd` | The water tank on the Maidan, with its water and fountain |
| `open_space.gd` | Quick answers to "is there room here?" |
| `surface.gd` | The list of pictures and how a colour picks one |
| `paint_textures.gd` | Paints every picture into `assets/textures/` |
| `daylight.tscn`, `daylight.gd` | Sun, sky, haze, bloom, colours, shining lamps and falling leaves, by day or in the evening |
| `flyover_maker.gd` | Ramps, deck, side walls and pillars |
| `mesh_part.gd` | Collects triangles for both the picture and the collision |

**Heights.** Ground and pavement are at 0, roads at -0.1 m, the flyover deck at 5.6 m. Unmapped buildings get 1 to 6 floors of 3.3 m, depending on their footprint, and always the same number. Road widths come from the map where given, otherwise from the kind of road.

**Left out on purpose:** the 3 pedestrian subways. Where 5 lanes pass through an archway in a building, the building is solid for now.

**Two materials draw nearly everything.** All walls, roads and lawns share one texture array and one shader (`map/materials/city.tres`), and all trees share another (`tree.tres`). Fewer materials mean fewer draw calls and a shorter freeze when shaders compile. The alpha of a vertex colour is the picture number, see `map/surface.gd`. Use `Surface.tint()` instead of setting it by hand.

**Light on surfaces.** The shader of the city works with roughness and slopes (PBR). `reliefs.png` has a layer for each picture in `surfaces.png`: red and green are the slope, blue the roughness and alpha what glows. Repaint both with `paint_textures.gd`. Cars use `vehicles/paint.gdshader`. Characters and cars are lit per corner and the water works out its own light, to keep loading short.

**Day and evening.** `Settings.evening` is saved, and T or the menu changes it. It is each player's own choice and has no effect on the match. The shader global `evening` lights windows, signs and lamps. Of 1,569 lamps only the nearest really shine on things: 4 on Medium, 6 on High and none on Low. All have a painted patch of light (group `evening_only`).

**Copies.** Trees, lamps, patches of light and street furniture are MultiMeshes: one shape per block, drawn many times in one call.

**Particles** (`match/bursts.gd`, the fountain, the leaves) run on the graphics card and share two shaders, `map/materials/flight.gdshader` and `drop.gdshader`. Do not use `ParticleProcessMaterial`: browsers need 1.4 seconds to prepare each kind, and 17 with turbulence. Bursts are made once and used again.

**All textures and trees are our own work,** made by the scripts above, so they need no licence entry.

**What is real and what is made up.** Real: building outlines, roads, fenced parks, the flyover's route, and the place of Shaheed Minar (added by hand, as the map file lacks it). Made up: wall colours, windows, shops, roof tanks, each tree, each lamp, all street furniture, and the size and place of the water tank. The open Maidan west of Chowringhee Road is filled in as grass, because the file has only its fenced parts.

**Solid or not.** Walls, roof tanks, tree trunks, lamp posts and street furniture stop players and shots. Leaves and awnings do not.

## Player

| File in `player/` | Job |
|---|---|
| `player_input.gd` | What a player wants to do in one physics step |
| `player.gd` | Turns that into movement: speeds, jumping, crouching, kerbs, walls |
| `character.gd` | The visible body and its animation |
| `camera_rig.gd` | The camera over the right shoulder |

**Movement knows nothing about keys.** `Player.step()` gets a `PlayerInput` and nothing else, so the match server can run the same code (Phase 8). `Character` only gets told how the player moves, so other people's players will look like your own.

**Speeds** are constants at the top of `player.gd`: walk 1.6, crouch 2, run 4.4 and sprint 7 metres per second. Jumps are 1.05 m high. Animations play at the pace that matches the speed, so feet do not slide; a test measures that.

**Keys:** W A S D or arrows to run, Shift to sprint, X to switch between walking and running, C (hold) to crouch, Space to jump. X and not Ctrl, because Ctrl+W closes a browser tab.

**Anything moved in `_process` needs `physics_interpolation_mode = 2` (off).** Physics runs 60 times a second and Godot smooths what it moves in between. Cameras move once per picture and must be left alone.

**Real and made up.** Idle, walk, run, sprint and crouch are motion capture. The jump and the crouched walk are made from those by `art_source/characters/moves/build_moves.gd`.

## Combat

| File | Job |
|---|---|
| `combat/weapon.gd`, `combat/weapons/*.tres` | Everything that makes one gun different from another. Change numbers here |
| `combat/arsenal.gd` | Magazines, reloading, changing guns, rate of fire |
| `combat/gunfire.gd` | What a shot strikes |
| `combat/health.gd`, `combat/hitbox.gd` | Health, shield, and the parts of a body |
| `player/arms.gd` | Turns the upper body to the view and puts both hands on the gun |
| `match/fighter.gd` | A player with guns and health |
| `match/skirmish.gd`, `match/spawn_points.gd` | Eliminations, coming back, and where |
| `match/shot_effects.gd`, `ui/hud.gd` | What you see and hear. They change nothing in the game |
| `match/practice_opponent.gd` | Plays a fighter by script, to have someone to fight when few people are there |

**Damage.** Everyone has 100 health and a shield of 50, which takes 60% of each hit until it is used up. The head counts 1.5 to 2.5 times, depending on the gun, and legs 0.75. Damage falls to half at the end of a gun's range. Shots arrive at once.

**The crosshair and the gun are not in the same place,** because the camera stands beside the player. A shot first finds the point under the crosshair, then flies there from the eyes. So a wall right in front of you stops it, even if the camera sees past the wall.

**Coming back.** After 4 seconds, on a street at least 45 m from everyone else where possible, with full health and magazines. Nothing hurts you for 2.5 seconds or until you shoot.

**No armed animations were needed.** The MIT library has none, so `arms.gd` places the gun and bends both arms to it, whatever the legs do. A new gun needs only its model and the place of the left hand. Walking sideways turns the legs and not the chest.

**Guns share the characters' shader,** so browsers have nothing more to prepare. Effects are drawn once, too small to see, when a fight opens; otherwise the first shot would stutter.

**Not in yet:** picking up guns, rounds and health kits (Phase 9, with loot; until then everyone carries all five guns), punching and kicking.

## Vehicles

| File | Job |
|---|---|
| `vehicles/car_model.gd`, `vehicles/models/*.tres` | Everything that makes one car different from another. Change numbers here |
| `vehicles/car.gd` | Driving, springs, crashes, damage, fire. Knows nothing about people |
| `match/parking.gd` | Free places at the left edge of the streets |
| `match/garage.gd` | Everything between fighters and cars: getting in and out, running over, explosions, new cars |
| `match/car_effects.gd` | Engine, tyres, smoke and explosions. Changes nothing in the game |
| `dev/drive_check.tscn` | The fight scene with 16 cars and no opponents |

**Keys:** E to get in or out, W and S to drive, brake and reverse, A and D to steer, Space for the handbrake. The camera returns behind the car one second after the mouse rests.

**Cars are not loose physics objects.** `Car.step()` moves a car from `throttle`, `steering` and `handbrake` only, like `Player.step()`, so the match server can run it and a browser can replay it (Phase 8). Four rays feel the ground and springs carry the body over kerbs and ramps. A car cannot roll over.

**Grip.** Steering alone never makes a car slide, because it turns no faster than its tyres hold. The handbrake takes most of the grip away, for sharp corners.

**Damage.** A car stands 350 to 600 damage from shots and crashes. The driver takes 30% of each shot at the car, and part of a hard crash. Under 40% strength it smokes. At zero it burns for 4 seconds and explodes, which hurts everyone within 7.5 m who is not behind a wall. After 25 seconds a new car stands where it was first parked, once nobody is near.

**Getting out** works below 22 km/h, at the driver's door on the right if there is room, else on another side, else on the roof.

**Parked cars cost nothing:** they stop calculating until someone gets in or something hits them. They share the characters' shader, so browsers have nothing more to prepare.

**Not in yet:** passengers (they need teams, Phase 9), shooting from a car, and practice opponents who drive.

## Rounds and loot

| File in `match/` | Job |
|---|---|
| `round.gd` | Waiting, playing, results, and again. Places and the winner |
| `zone.gd` | The circles of one round and how much it hurts outside |
| `loot.gd` | What lies in the streets, who picks it up, and what the eliminated leave behind |
| `walking_map.gd` | Where one can walk, so that practice opponents find their way |
| `practice_opponent.gd` | Plays a fighter: looks for loot, stays in the zone, shoots |
| `loot_view.gd`, `zone_view.gd` | Show loot and the edge of the zone |
| `watcher.gd` | Watching others after one is out |

**A round.** The first person starts a wait of 20 seconds, cut to 5 when ten are there. Until then nobody can be hurt. Practice opponents fill the empty places. Everyone starts with a pistol, no shield, and at least 100 m from the others where there is room. Nobody comes back until the round ends, which is when one fighter is left or no person is. After 12 seconds of results it starts again. Whoever joins in the middle watches until then.

**The safe zone** shrinks five times in five minutes, from 250 m to nothing. The whole plan is made at the start, and where the edge is depends only on the time, so it is sent once. Times, sizes and damage are the constants at the top of `zone.gd`.

**Loot:** 115 things on the pavements: 40 guns, 35 boxes of ammunition, 25 health kits, 15 shields (`MIX` in `loot.gd`). Walking over something picks it up. A health kit helps at once below 75 health and goes into the bag otherwise (5 at most, G uses one: 40 health and 35 shield).

**Without rounds:** `dev/combat_check.tscn` and a server with `--endless` are a fight without an end, with all guns.

## Network

| File in `net/` | Job |
|---|---|
| `wire.gd` | The messages, as bytes. Raise `VERSION` with every change to them |
| `match_server.gd` | Runs one match and decides everything in it |
| `server.gd`, `server.tscn` | The match server as a program, in the real city |
| `match_client.gd` | Your side: obeys at once, corrects itself, shows the others |
| `matchmaker.gd`, `matchmaker_program.gd`, `matchmaker.tscn` | Send people to matches and start new ones |
| `match_reporter.gd` | Tells the matchmaker how many people a match has |
| `ticket.gd` | A signed seat in one match |
| `rewind.gd` | Checks shots against where the target stood on the shooter's screen |
| `online_match.tscn` | A match as you see it |

**Start a match:** "Play with others", then "Start a match on this computer". It runs as a program of its own and ends one minute after the last person leaves. By hand: `godot --headless --path godot res://net/server.tscn`, or `AIArena.exe --headless -- --server`. Options after `--`: `--port=4190`, `--address=*` (all network cards; `127.0.0.1` for this computer only), `--opponents=0` (practice opponents to fill up with), `--quit-when-empty`, `--endless`.

**Join a match:** type its address or that of a matchmaker, such as `192.168.1.20`. Port 4190 is added if there is none. A page opened over https may only join `wss://` addresses, which need a certificate on the server (Phase 10).

**What travels.** The game sends its `PlayerInput` 60 times a second, two per message, never positions or hits. The server answers 20 times a second with what happened, plus events such as shots at once. That is about 8 KB per second for each person.

**Your own fighter obeys at once.** The game carries out each order itself and remembers the result. When the server's answer differs, it takes that answer and repeats the orders since then with `replay()`. This is why everything a step depends on must be in `motion()` or `Arsenal.state()`, and why steps must not use chance or the clock.

**Others are shown 7 ticks in the past,** about 0.12 seconds, moving between positions that have already arrived. Shots are checked against that past, for up to 0.6 seconds.

**Cheating.** The server ignores messages it does not understand, limits every wish, and gives nobody more steps than time has passed. A changed game can still aim by itself or see through walls, because it is told where everyone is.

**Try a slow connection:** `godot --path godot res://net/online_match.tscn -- --join=127.0.0.1 --lag=200`.

**Not in yet:** sign-in, encrypted connections and a hosted server (Phase 10).

## On the website

The lobby button "Kolkata Battle" opens the browser build at `/city-game/`, which `client/vite.config.js` serves from `build/web` and copies into the finished site. The page hands over name, character and matchmaker in the address (`client/src/utils/cityGame.js`); `ui/website.gd` checks them. Export both builds first, then run `npm run matchmaker` in the main folder: on http pages it is expected on port 4190 of the same computer. It reads `.env` and only lets this computer in; add `-- --address=*` for others.

A hosted site needs `VITE_MATCHMAKER_URL` (a `wss://` address) and, if the build is kept elsewhere, `VITE_CITY_GAME_URL`. The build is not in git. Still to do: a hosted server with a certificate.

**Loading.** `web/shell.html` is the page around the game, with the loading screen. While the files download, `web/graphics.mjs` has the browser prepare all graphics programs at once in the background; the game would make them one by one with the page frozen. `scripts/export-web.mjs` plays the new build for 45 seconds and writes down which programs those are (`graphics.json`). After an export from the editor run `npm run export:web -- --record-only`, or the first start is slow again. The list is recorded in Low quality; other settings prepare a few more programs when chosen.

**Sign-in.** A signed-in player gets a pass from the website (`POST /api/city/pass`), valid for 12 hours, which the page hands to the game after `#` in the address. The match checks its signature (`net/player_pass.gd`) and uses the name in it. Anyone without a pass plays as "Name (guest)". One account plays once in a match.

**Results.** After each round the match server, never the player's browser, sends the results to `POST /api/city/results` (`net/result_post.gd`), signed. The website gives XP and coins by the same rules as its other matches and counts each round once. If the website is down, the match tries again for about two minutes, then the results are lost.

Both need the same long random `CITY_GAME_SECRET` for the website's server and the matchmaker; `CITY_GAME_WEBSITE` is where the server answers. Without a secret everyone is a guest and nothing is saved. Whoever knows the secret can write any result, so keep it out of git.

## Matchmaking

`godot --headless --path godot res://net/matchmaker.tscn`, or `AIArena.exe --headless -- --matchmaker`. Options after `--`: `--port=4190`, `--address=*`, `--matches=4` (at most), `--opponents=9`, `--public=wss://example.org/{port}` when matches are reached at another address.

People join it like a match. It sends them to the fullest match where people are waiting. If there is none, it starts one, a program of its own on the next port (4191 and up), so these ports must be reachable too. When no more may be started, people watch a running round until the next one, and when every seat is taken they wait in line. A match ends one minute after its last person leaves.

**Tickets.** The matchmaker keeps a seat for 20 seconds and signs a ticket for it, which works once, for one match, within a minute. Its matches let nobody in without one. The secret behind the signature is made up at each start and handed to the matches as an environment variable; it is never written down or sent.

## Performance limits

Measured on an Intel i3-1125G4 with UHD Graphics. The empty city runs at about 260 FPS or more on Low, 147 on Medium and 91 on High, from eight places, in the evening. The graphics test holds 4,624 plain blocks, about as many as the 4,677 mapped buildings. Real buildings with textures, players and vehicles will cost much more.

- Target: 60 FPS at Low in the browser on that computer.
- A match server with ten people needs a quarter to half of one processor core and 200 MB of memory there. A matchmaker needs hardly any, and 105 MB.
- The first 3D picture in Chrome froze for 4 to 13 seconds while shaders compiled, before any game content. Every new kind of material adds to this. Share a few materials, and prepare them behind a loading screen.
- A round of ten, with loot, zone and map, holds 57 to 60 FPS in Chrome on Low, and 49 to 59 on Medium. Low has no shadows, because they alone cost it 5 to 10 FPS there; a shorter reach or harder edges did not help.
- The browser download is about 30 MB compressed: 10 MB engine, 20 MB city, characters and textures.
- Opening the city in Chrome takes 10 to 11 seconds the first time with the files on the same computer, plus the download elsewhere. About 5 of them go into preparing graphics in the background; the longest freeze is 2 seconds. Characters are lit per corner because the usual material added 3 seconds.
- Textures are compressed for computers only. Phones would need `for_mobile` in `export_presets.cfg` and a larger download.

## Rules for models

- 1 unit is 1 metre, and north is -Z. Position (0, 0) is Chowringhee Road at Lindsay Street. In Blender, apply scale and rotation, face models along +Y, and export glTF (`.glb`).
- Keep the `.blend` in `art_source/` and the `.glb` in `assets/`.
- Only use assets whose licence allows it. Add each one to `THIRD_PARTY_NOTICES.md` in the same change.
- Every screen that shows the map must show "© OpenStreetMap contributors" (ODbL licence).
