# AI Arena IN — Game Design & Controls

## 1. Core Gameplay Loop

1. **Customize & Prepare (Lobby):** Choose your operator avatar, outfit, primary weapon (with live 3D GLB turntable preview), scope optic (`1.2x–8x`), and time of day (**Morning / Day / Eve / Night**). Freely roam the entire lobby courtyard and rear meadow.
2. **Deploy into Bharat Sector:** Pick a mode from the streamlined **3-card Game Modes panel**:
   - **`Solo / Squad`**: Combined card with an inline **`SOLO` | `SQUAD`** toggle (`solo-survival` or `squad`).
   - **`Mission`**: Tactical objective operations (`mission`).
   - **`Training`**: Practice range (`training-ground`).
3. **Fight, Drive & Loot:** Eliminate hostiles with weapons, CQC strikes, or **vehicle roadkills** (`Tactical SUV` / `Sports Interceptor`). Loot replaced weapons, ammo refills, and medkits while staying inside the shrinking zone.
4. **Claim the Golden Kalash:** Reach the required kill threshold to unlock the treasure vault at the North Plaza and press **`[E]`** to claim victory.
5. **Save Coins & Build Your Home Universe:** Click **`Enter Home Universe`** or the top-right **Coins `+` pill** to teleport to your private 3D valley, store coins in your **Coin Vault**, claim daily **`+150 Coins`**, and manually build your own house block by block.

## 2. Controls Reference

### Combat & Movement
| Action | Key / Input |
| :--- | :--- |
| Move / Steer Car | `W` `A` `S` `D` or Arrow Keys / Touch Thumbstick |
| Sprint / Car Turbo Boost | `Shift` (hold) or `Z` (toggle sprint) |
| Crouch | `C` |
| Jump | `Space` |
| Shoot | `Left Click (LMB)` or `F` / Touch `FIRE` |
| Aim / Scope (`1.2x–8x`) | `Right Click (RMB)` or `V` |
| Cycle Scope Zoom | `Mouse Wheel` (scoped) or `O` |
| Reload / Refill Mag | `R` |
| Switch Weapon Slots | `1` / `2` / `3` or `Q` |
| Punch / Heavy Kick | `P` / `K` |
| Interact / Equip Loot / Drive or Exit Car | `E` |
| PUBG-Style Tactical Backpack | `Tab` (`Bag [Tab]` button) |
| Tactical Full Map / Zoom | `M` / `-` `+` (`[` `]`) |
| Controls Guide / Pause | `H` / `Esc` |

### Home Universe (`screen === "home"`)
| Action | Key / Input |
| :--- | :--- |
| Free-Roam Avatar | `WASD` / Arrows (`Shift` run, `Space` jump, `C` crouch) |
| Toggle Live Build Mode | `B` or `Build Mode [B]` button |
| Place / Erase Block | Click 3D grid or block (`Erase` refunds **100%** coins) |
| Switch Floor Level (`1–4`) | Floor level buttons in Live Build Tools |
| Open Coin Vault | `V` or `Vault` button |
| Return to Arena Lobby | `Esc` or `← Arena Lobby` button |

## 3. Vehicles & Roadkill Mechanics

- **Tactical SUV** (`maxSpeed: 13.5`, boost `19.5`) spawns near the player at `[5.2, 0, 12.0]`.
- **Sports Interceptor** (`maxSpeed: 16.5`, boost `23.0`) spawns at `[-11.5, 0, -4.0]`.
- Driving faster than `3.2 m/s` damages opponents on impact (`100 DMG` instant roadkill at `>= 6.5 m/s`, `65 DMG` on slower bumps), knocks them back, triggers sparks/elimination shockwave VFX, drops loot, refills `+12` reserve ammo, and counts toward unlocking the **Golden Kalash**.

## 4. Home Universe Manual House Builder & Coin Vault

- **9×9 Build Grid × 4 Floor Levels (`y = 0..3`)** with live ghost block preview.
- **16 Placeable Textured Pieces:**
  - *Structure:* `Floor Tile`, `Solid Block`, `Pillar`, `Stairs`
  - *Doors / Windows:* `Door Block`, `Window Wall`, `Glass Cube`
  - *Roof:* `Flat Roof`, `Pitched Roof`, `Solar Panel`
  - *Decor:* `Street Lamp`, `Pine Tree`, `Fence`, `Supply Crate`, `Table`, `Bed`
- **10 Paint Colors:** `Brick`, `Cream`, `Olive`, `Slate`, `Navy`, `Wood`, `Gold`, `Dark`, `Clay`, `Sky Glass`.
- **Coin Vault:** Move coins between **Wallet** and **Vault**, claim daily **`+150 Coins`**, and spend combined Wallet + Vault coins seamlessly when building. Erasing or clearing refunds **100%** of block coin costs.
