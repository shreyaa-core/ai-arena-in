# Cars

The five cars are Quaternius models (CC0, free for any use) that the website already has in `client/public/assets/shooter-lib`. `convert_vehicles.mjs` turns the front towards -Z, makes each car a little higher so that it suits people 1.8 m tall, cuts out the four wheels so they can turn, and gives all cars one small picture with their colours.

In a folder outside this repository:

```sh
npm install @gltf-transform/core@4 sharp
cp <repository>/godot/art_source/vehicles/convert_vehicles.mjs .
node convert_vehicles.mjs <repository>/client/public/assets/shooter-lib <repository>/godot/assets/vehicles
```

Then run the "First run" command from `godot/README.md`. Colours are listed at the top of the script. Speed, grip and strength are in `godot/vehicles/models/`.
