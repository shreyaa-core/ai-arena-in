# Guns

The five guns are Quaternius models (CC0, free for any use) that the website already has in `client/public/assets/shooter-lib`. `convert_weapons.mjs` turns each into one mesh in metres, with the barrel towards -Z and the trigger hand at (0, 0, 0), and gives all of them one small picture with their colours.

In a folder outside this repository:

```sh
npm install @gltf-transform/core@4 sharp
cp <repository>/godot/art_source/weapons/convert_weapons.mjs .
node convert_weapons.mjs <repository>/client/public/assets/shooter-lib <repository>/godot/assets/weapons
```

Then run the "First run" command from `godot/README.md`. If a gun's size or grip changes, also change `support` and `muzzle` in `godot/combat/weapons/`. A test checks them.
