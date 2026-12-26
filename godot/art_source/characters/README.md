# Characters and their movements

Everything here comes from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT licence, see `THIRD_PARTY_NOTICES.md`). The game uses only the results in `godot/assets/characters/`. You need this folder only to change them.

## Characters: `convert_characters.mjs`

Reads the website's five characters and writes one `.glb` and one `.png` each: a single mesh, a single picture, 52 joints and about 7,000 to 9,000 triangles. Only the outfit worn by default is kept, and the face does not move.

In a folder outside this repository:

```sh
npm install @gltf-transform/core@4 @gltf-transform/extensions@4 draco3dgltf sharp
cp <repository>/godot/art_source/characters/convert_characters.mjs .
node convert_characters.mjs <repository>/client/public/assets/models/avatars <repository>/godot/assets/characters
```

## Movements: `moves/build_moves.gd`

Reads recorded movements (`.fbx`, not stored here) and writes `moves_male.res` and `moves_female.res`. The recordings use the same skeleton as the characters.

1. Get these from the library's `Assets/Animations/all_animations_max_motextr_static` and `..._xy` folders, once starting with `m_` and once with `f_`: `idle_neutral_01`, `crouch_idle` (static), `walk_neutral`, `run_neutral`, `run_fast_01` (xy).
2. Save them in `moves/` as `m_walk_neutral.fbx` and so on, without `.max`.
3. From the repository root:

```sh
godot --headless --path godot/art_source/characters/moves --import
godot --headless --path godot/art_source/characters/moves --quit-after 3 --script res://build_moves.gd -- <full path>/godot/assets/characters
```

The library has no jump, no crouched walk and no one who falls down. The script makes them from the recorded idle and walk. It leaves the fingers out, because `player/arms.gd` bends them around whatever is held.

Run the "First run" command from `godot/README.md` after either step.
