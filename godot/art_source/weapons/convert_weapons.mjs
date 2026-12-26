/**
 * Turns five Quaternius guns (CC0) from the website into the game's: one mesh each, in
 * metres, barrel towards -Z, trigger hand at (0, 0, 0), all coloured by one small picture.
 *
 *   node convert_weapons.mjs <client/public/assets/shooter-lib> <game's assets/weapons folder>
 *
 * Needs the same npm packages as ../characters/convert_characters.mjs.
 */
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import sharp from "sharp";

/** `metres` is the whole length, `grip` the trigger hand in the original's units. */
const GUNS = {
  rifle: { file: "assaultrifle", metres: 0.88, grip: [0, 0] },
  smg: { file: "submachinegun", metres: 0.62, grip: [0, 0] },
  shotgun: { file: "shotgun", metres: 1.0, grip: [0, 0] },
  sniper: { file: "sniperrifle", metres: 1.15, grip: [-0.1, -0.2] },
  pistol: { file: "pistol", metres: 0.21, grip: [0, 0.1] },
};

/** The originals are nearly black; these stay readable against dark clothes. */
const COLORS = {
  Black: "#2b2d31", Black2: "#1f2124", DarkMetal: "#3d4046", Metal: "#5b6068", LightMetal: "#8b929c",
  Grey: "#4a4f55", DarkWood: "#6b452a", Green: "#4d5a3d", Glass: "#7fb6d6",
};
const NAMES = Object.keys(COLORS);
const CELLS = 4; // The picture is 4 x 4 cells of one colour each
const CELL = 8;

const [from, to] = process.argv.slice(2);
if (!to) throw new Error("Usage: node convert_weapons.mjs <shooter-lib folder> <output folder>");
const io = new NodeIO();

for (const [id, gun] of Object.entries(GUNS)) {
  const source = await io.read(path.join(from, `q-guns50-${gun.file}-1.glb`));
  const parts = source.getRoot().listNodes().filter((node) => node.getMesh());
  const xs = parts.flatMap((node) => node.getMesh().listPrimitives().flatMap((p) => [p.getAttribute("POSITION").getMin([])[0], p.getAttribute("POSITION").getMax([])[0]]));
  const scale = gun.metres / (Math.max(...xs) - Math.min(...xs));
  const points = [], normals = [], uvs = [], corners = [];
  for (const node of parts) {
    const color = NAMES.indexOf(node.getName());
    if (color < 0) throw new Error(`${id}: no colour for ${node.getName()}`);
    if (node.getMatrix().some((v, i) => v !== (i % 5 ? 0 : 1))) throw new Error(`${id}: ${node.getName()} is moved`);
    for (const part of node.getMesh().listPrimitives()) {
      const first = points.length / 3;
      const position = part.getAttribute("POSITION");
      const normal = part.getAttribute("NORMAL");
      for (let i = 0; i < position.getCount(); i++) {
        const [x, y, z] = position.getElement(i, []);
        const [nx, ny, nz] = normal.getElement(i, []);
        points.push(z * scale, (y - gun.grip[1]) * scale, -(x - gun.grip[0]) * scale);
        normals.push(nz, ny, -nx);
        uvs.push(((color % CELLS) + 0.5) / CELLS, (Math.floor(color / CELLS) + 0.5) / CELLS);
      }
      corners.push(...Array.from(part.getIndices().getArray(), (i) => i + first));
    }
  }
  const doc = new Document();
  const buffer = doc.createBuffer();
  const list = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const mesh = doc.createMesh(id).addPrimitive(
    doc.createPrimitive()
      .setAttribute("POSITION", list("VEC3", new Float32Array(points)))
      .setAttribute("NORMAL", list("VEC3", new Float32Array(normals)))
      .setAttribute("TEXCOORD_0", list("VEC2", new Float32Array(uvs)))
      .setIndices(list("SCALAR", new Uint16Array(corners))),
  );
  doc.getRoot().setDefaultScene(doc.createScene(id).addChild(doc.createNode("Gun").setMesh(mesh)));
  await io.write(path.join(to, `${id}.glb`), doc);
  console.log(id, "scale", scale.toFixed(4), "triangles", corners.length / 3, "points", points.length / 3);
}

const size = CELLS * CELL;
const pixels = Buffer.alloc(size * size * 4, 255);
NAMES.forEach((name, color) => {
  const rgb = [1, 3, 5].map((i) => parseInt(COLORS[name].slice(i, i + 2), 16));
  for (let y = 0; y < CELL; y++)
    for (let x = 0; x < CELL; x++)
      pixels.set(rgb, ((Math.floor(color / CELLS) * CELL + y) * size + (color % CELLS) * CELL + x) * 4);
});
await sharp(pixels, { raw: { width: size, height: size, channels: 4 } }).png().toFile(path.join(to, "colors.png"));
