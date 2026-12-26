/**
 * Turns five Quaternius cars (CC0) from the website into the game's: front towards -Z,
 * wheels on the ground at y = 0, and each wheel a node of its own so it can turn.
 * All are coloured by one small picture.
 *
 *   node convert_vehicles.mjs <client/public/assets/shooter-lib> <game's assets/vehicles folder>
 *
 * Needs the same npm packages as ../weapons/convert_weapons.mjs.
 */
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import sharp from "sharp";

const CARS = { taxi: "taxi", hatchback: "normalcar1", suv: "suv", police: "cop", sports: "sportscar" };
/** The originals are flat toys. These sizes suit people 1.8 m tall. */
const BODY = [1.08, 1.27, 1.08];
const WHEEL = 1.12;

const COLORS = {
  Yellow: "#e8b010", White: "#d9d9d4", Blue: "#3f6ea8", Orange: "#d8641c", DarkOrange: "#a8480f",
  Black: "#1d1e20", Grey: "#73777d", Windows: "#222b33", TailLights: "#c0201a", Headlights: "#f4e3b0",
  BlueLights: "#2456d8", WhiteLights: "#f2f2f2",
};
const NAMES = Object.keys(COLORS);
const CELLS = 4;
const CELL = 8;

const [from, to] = process.argv.slice(2);
if (!to) throw new Error("Usage: node convert_vehicles.mjs <shooter-lib folder> <output folder>");
const io = new NodeIO();

/** Splits triangles into groups that share corners. */
function islands(corners, points) {
  const parent = new Map();
  const find = (k) => {
    while (parent.get(k) !== k) parent.set(k, (k = parent.get(parent.get(k))));
    return k;
  };
  const key = (i) => points[i].map((v) => Math.round(v * 2000)).join();
  for (const i of corners) if (!parent.has(key(i))) parent.set(key(i), key(i));
  for (let t = 0; t < corners.length; t += 3)
    for (const j of [1, 2]) parent.set(find(key(corners[t])), find(key(corners[t + j])));
  const groups = new Map();
  for (let t = 0; t < corners.length; t += 3) {
    const root = find(key(corners[t]));
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(corners[t], corners[t + 1], corners[t + 2]);
  }
  return [...groups.values()];
}

const boxOf = (list) => [0, 1, 2].map((k) => [Math.min(...list.map((p) => p[k])), Math.max(...list.map((p) => p[k]))]);

for (const [id, file] of Object.entries(CARS)) {
  const source = await io.read(path.join(from, `q-cars-${file}.glb`));
  const body = [];
  const wheels = {};
  for (const node of source.getRoot().listNodes().filter((n) => n.getMesh())) {
    const color = NAMES.indexOf(node.getName());
    if (color < 0) throw new Error(`${id}: no colour for ${node.getName()}`);
    for (const part of node.getMesh().listPrimitives()) {
      const position = part.getAttribute("POSITION");
      const normal = part.getAttribute("NORMAL");
      const points = Array.from({ length: position.getCount() }, (_, i) => position.getElement(i, []));
      for (const corners of islands(Array.from(part.getIndices().getArray()), points)) {
        const box = boxOf(corners.map((i) => points[i]));
        const middle = box.map(([a, b]) => (a + b) / 2);
        const size = box.map(([a, b]) => b - a);
        // Tyres and hubs: low, at a side, as long as they are high
        const isWheel = box[1][1] < 0.85 && size[0] < 0.4 && Math.abs(middle[0]) > 0.5 && size[1] < 0.8 && size[2] < 0.8
          && Math.abs(size[1] - size[2]) < 0.06 && Math.abs(middle[2]) > 0.8 && middle[1] > 0.2 && middle[1] < 0.5;
        const name = isWheel ? `Wheel${middle[2] > 0 ? "Front" : "Back"}${middle[0] > 0 ? "Left" : "Right"}` : "Body";
        const list = isWheel ? (wheels[name] ??= []) : body;
        for (const i of corners) list.push({ point: points[i], normal: normal.getElement(i, []), color });
      }
    }
  }
  if (Object.keys(wheels).length !== 4) throw new Error(`${id}: wheels ${Object.keys(wheels)}`);

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(id);
  doc.getRoot().setDefaultScene(scene);
  const add = (name, corners, scale, middle, at) => {
    const seen = new Map();
    const p = [], n = [], uv = [], order = [];
    for (const { point, normal, color } of corners) {
      // Half a turn, so the front is at -Z
      const v = [-(point[0] - middle[0]) * scale[0], (point[1] - middle[1]) * scale[1], -(point[2] - middle[2]) * scale[2]];
      let w = [-normal[0] / scale[0], normal[1] / scale[1], -normal[2] / scale[2]];
      const length = Math.hypot(...w) || 1;
      w = w.map((c) => c / length);
      const key = [...v, ...w].map((c) => c.toFixed(4)).join() + color;
      if (!seen.has(key)) {
        seen.set(key, p.length / 3);
        p.push(...v);
        n.push(...w);
        uv.push(((color % CELLS) + 0.5) / CELLS, (Math.floor(color / CELLS) + 0.5) / CELLS);
      }
      order.push(seen.get(key));
    }
    const list = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const mesh = doc.createMesh(name).addPrimitive(
      doc.createPrimitive()
        .setAttribute("POSITION", list("VEC3", new Float32Array(p)))
        .setAttribute("NORMAL", list("VEC3", new Float32Array(n)))
        .setAttribute("TEXCOORD_0", list("VEC2", new Float32Array(uv)))
        .setIndices(list("SCALAR", new Uint16Array(order))),
    );
    scene.addChild(doc.createNode(name).setMesh(mesh).setTranslation(at));
    return order.length / 3;
  };
  const triangles = [add("Body", body, BODY, [0, 0, 0], [0, 0, 0])];
  const report = [];
  for (const [name, corners] of Object.entries(wheels)) {
    const box = boxOf(corners.map((c) => c.point));
    const middle = box.map(([a, b]) => (a + b) / 2);
    const radius = ((box[1][1] - box[1][0]) / 2) * WHEEL;
    const at = [-middle[0] * BODY[0], radius, -middle[2] * BODY[2]];
    triangles.push(add(name, corners, [WHEEL, WHEEL, WHEEL], middle, at));
    report.push(`${name} at ${at.map((v) => v.toFixed(2))}`);
  }
  await io.write(path.join(to, `${id}.glb`), doc);
  console.log(id, "triangles", triangles.join("+"), report.join("; "), "body", boxOf(body.map((c) => c.point)).map((b, k) => b.map((v) => (v * BODY[k]).toFixed(2))).join(" / "));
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
