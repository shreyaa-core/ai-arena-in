/**
 * Turns the website's characters (client/public/assets/models/avatars, Microsoft
 * Rocketbox, MIT licence) into light ones for the game: one mesh, one picture, and
 * no face bones or outfits that are not worn. See README.md in this folder.
 *
 *   node convert_characters.mjs <avatars folder> <game's assets/characters folder>
 */
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import draco from "draco3dgltf";
import sharp from "sharp";

const CHARACTERS = {
  vikram: "arjun_smart.glb",
  ananya: "priya_casual.glb",
  aisha: "aisha_formal.glb",
  kenji: "kenji_formal.glb",
  leo: "leo_smart.glb",
};
const WORN = /^(Body|Hair|Outfit_original|Skin_original)/;
const CELL = 512; // The picture is 2 x 2 cells
const FACE = /^(Bip01 |mixamorig:(Left|Right)Eye$)/; // These follow the head

/** 4 x 4 matrices, column by column, as glTF stores them. */
const multiply = (a, b) =>
  Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((t, k) => t + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));
const move = (m, [x, y, z], w) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r] * w);
/** For matrices that only turn and move, as the bones do here. */
const undo = (m) => {
  const turn = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
  const at = move(turn, [m[12], m[13], m[14]], 1);
  return [...turn.slice(0, 12), -at[0], -at[1], -at[2], 1];
};

const [from, to] = process.argv.slice(2);
if (!to) throw new Error("Usage: node convert_characters.mjs <avatars folder> <output folder>");
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "draco3d.decoder": await draco.createDecoderModule() });

for (const [id, file] of Object.entries(CHARACTERS)) {
  const source = (await io.read(path.join(from, file))).getRoot();
  const nodes = source.listNodes();
  const worn = nodes.filter((n) => n.getMesh() && WORN.test(n.getName()));

  // Bones: everything but the face, parents first
  const joints = worn[0].getSkin().listJoints();
  const parentOf = new Map();
  for (const n of nodes) for (const c of n.listChildren()) parentOf.set(c, n);
  const kept = [];
  const visit = (n) => {
    if (joints.includes(n) && !FACE.test(n.getName())) kept.push(n);
    n.listChildren().forEach(visit);
  };
  joints.filter((j) => !joints.includes(parentOf.get(j))).forEach(visit);
  const indexOf = new Map(kept.map((n, i) => [n, i]));
  const boneFor = (n) => {
    while (!indexOf.has(n)) n = parentOf.get(n);
    return indexOf.get(n);
  };

  // One cell of the picture for each different texture
  const cells = [];
  const layers = [];
  const cellFor = async (material) => {
    const image = material.getBaseColorTexture().getImage();
    const known = cells.findIndex((c) => Buffer.compare(c, image) === 0);
    if (known >= 0) return known;
    cells.push(image);
    if (cells.length > 4) throw new Error(`${id}: more than 4 textures`);
    const n = cells.length - 1;
    const opaque = material.getAlphaMode() === "OPAQUE";
    let picture = sharp(Buffer.from(image)).resize(CELL, CELL);
    picture = opaque ? picture.removeAlpha().ensureAlpha() : picture.ensureAlpha();
    layers.push({ input: await picture.raw().toBuffer(), left: (n % 2) * CELL, top: (n >> 1) * CELL });
    return n;
  };

  const out = { position: [], normal: [], uv: [], joints: [], weights: [], indices: [] };
  let odd = 0;
  for (const node of worn) {
    const nodeJoints = node.getSkin().listJoints();
    const boneOf = nodeJoints.map(boneFor);
    // Every part is stored in its own compressed scale. The skeleton leads back to metres
    const metres = nodeJoints.map((n, i) => multiply(n.getWorldMatrix(), node.getSkin().getInverseBindMatrices().getElement(i, [])));
    const real = metres[0];
    if (metres.some((m) => m.some((v, i) => Math.abs(v - real[i]) > 2e-3))) throw new Error(`${id}: ${node.getName()} is not bound in its rest pose`);
    for (const p of node.getMesh().listPrimitives()) {
      const cell = await cellFor(p.getMaterial());
      if (p.getMaterial().getBaseColorFactor().some((v) => v !== 1)) throw new Error(`${id}: ${node.getName()} is tinted`);
      const base = out.position.length / 3;
      const at = (name) => p.getAttribute(name);
      const shrink = 1 - 2 / CELL; // Half a pixel in from the edge, so cells do not mix
      for (let i = 0; i < at("POSITION").getCount(); i++) {
        out.position.push(...move(real, at("POSITION").getElement(i, []), 1));
        const n = move(real, at("NORMAL").getElement(i, []), 0);
        out.normal.push(...n.map((v) => v / Math.hypot(...n)));
        const [u, v] = at("TEXCOORD_0").getElement(i, []);
        if (u < -0.01 || v < -0.01 || u > 1.01 || v > 1.01) odd++;
        const inside = (x) => Math.min(1, Math.max(0, x)) * shrink + 1 / CELL;
        out.uv.push((inside(u) + (cell % 2)) / 2, (inside(v) + (cell >> 1)) / 2);
        // Weights of face bones add up on the head
        const sums = new Map();
        const j = at("JOINTS_0").getElement(i, []);
        const w = at("WEIGHTS_0").getElement(i, []);
        j.forEach((joint, k) => w[k] > 0 && sums.set(boneOf[joint], (sums.get(boneOf[joint]) ?? 0) + w[k]));
        const top = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const total = top.reduce((t, [, x]) => t + x, 0);
        for (let k = 0; k < 4; k++) {
          out.joints.push(top[k]?.[0] ?? 0);
          out.weights.push(top[k] ? top[k][1] / total : 0);
        }
      }
      out.indices.push(...Array.from(p.getIndices().getArray(), (i) => i + base));
    }
  }

  const doc = new Document();
  const buffer = doc.createBuffer();
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const bones = kept.map((n) =>
    doc.createNode(n.getName().replace("mixamorig:", "")).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()));
  kept.forEach((n, i) => indexOf.has(parentOf.get(n)) && bones[indexOf.get(parentOf.get(n))].addChild(bones[i]));
  const binds = kept.flatMap((n) => undo(n.getWorldMatrix()));
  const newSkin = doc.createSkin().setInverseBindMatrices(accessor("MAT4", new Float32Array(binds))).setSkeleton(bones[0]);
  bones.forEach((b) => newSkin.addJoint(b));
  const primitive = doc.createPrimitive()
    .setAttribute("POSITION", accessor("VEC3", new Float32Array(out.position)))
    .setAttribute("NORMAL", accessor("VEC3", new Float32Array(out.normal)))
    .setAttribute("TEXCOORD_0", accessor("VEC2", new Float32Array(out.uv)))
    .setAttribute("JOINTS_0", accessor("VEC4", new Uint8Array(out.joints)))
    .setAttribute("WEIGHTS_0", accessor("VEC4", new Float32Array(out.weights)))
    .setIndices(accessor("SCALAR", new Uint16Array(out.indices)));
  const body = doc.createNode("Body").setMesh(doc.createMesh("Body").addPrimitive(primitive)).setSkin(newSkin);
  doc.getRoot().setDefaultScene(doc.createScene(id).addChild(bones[0]).addChild(body));
  doc.getRoot().getAsset().copyright = "Microsoft Rocketbox, MIT licence";
  await io.write(path.join(to, `${id}.glb`), doc);
  // Cells are copied, not blended, so hair keeps its see-through parts
  const picture = Buffer.alloc(CELL * CELL * 16);
  for (const { input, left, top } of layers) {
    for (let y = 0; y < CELL; y++) input.copy(picture, ((top + y) * CELL * 2 + left) * 4, y * CELL * 4, (y + 1) * CELL * 4);
  }
  await sharp(picture, { raw: { width: CELL * 2, height: CELL * 2, channels: 4 } }).png().toFile(path.join(to, `${id}.png`));
  console.log(id, "bones", kept.length, "triangles", out.indices.length / 3, "points", out.position.length / 3, "textures", cells.length, "uv outside", odd,
    "worn", worn.map((n) => n.getName()).join(" "));
}
