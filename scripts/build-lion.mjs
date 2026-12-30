// Makes the lion in assets/models/lion.glb light enough for phones:
// public/models/lion.glb, with its gallop only.
//
// Source: "Black-Maned Male Lion - Rigged & Animated" by AnimalAnimator,
// https://animalanimator.com, CC BY 4.0.
// Changed here: far fewer triangles and hairs, smaller pictures, other movements left out.
//
// The model faces +x, stands on y = 0 and is 1 high at the shoulder.
import sharp from "sharp";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { newGlb, openGlb } from "./glb.mjs";

const SOURCE = "assets/models/lion.glb";
const TARGET = "public/models/lion.glb";
/** Height of the back between the shoulder blades in the source. */
const SHOULDER = 1.2;
const FRAMES = 32;
/** One tuft of the mane in this many stays, each a little wider. */
const TUFTS = 2;
const WIDER = 1.35;

const { source, bytes, read } = openGlb(SOURCE);
const material = (primitive) => source.materials[primitive.material].name.replace("male_lion_", "");
const picture = (texture) => bytes(source.images[source.textures[texture].source].bufferView);
const list = source.meshes.flatMap(({ primitives }) => primitives).map((primitive) => {
  const { POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0 } = primitive.attributes;
  const [position, normal, uv, joints, weights] = [POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0].map(read);
  return { name: material(primitive), look: source.materials[primitive.material], position, normal, uv, joints, weights, index: read(primitive.indices) };
});

// ---------- Pictures ----------
// Skin, claws, eyes and tongue share one picture, so they are drawn in one go.
// Each has a box in it: x, y, width, height, and how often the picture repeats sideways.
const SHEET = [1536, 1024];
const BOXES = { body: [0, 0, 1024, 1024, 1], head: [1024, 0, 512, 512, 1], claws: [1024, 512, 128, 128, 1], tongue: [1152, 512, 128, 128, 1], eye: [1024, 640, 256, 128, 2] };
const TRIANGLES = { body: 6000, head: 3600, claws: 360, tongue: 120, eye: 160 };
async function sheet(pick, background) {
  const tiles = [];
  for (const { name, look } of list.filter(({ name }, i) => BOXES[name] && list.findIndex((other) => other.name === name) === i)) {
    const texture = pick(look);
    if (texture === undefined) continue;
    const [left, top, width, height, times] = BOXES[name];
    const input = await sharp(picture(texture)).removeAlpha().resize(width / times, height, { fit: "fill" }).png().toBuffer();
    for (let i = 0; i < times; i++) tiles.push({ input, left: left + (i * width) / times, top });
  }
  return sharp({ create: { width: SHEET[0], height: SHEET[1], channels: 3, background } }).composite(tiles).png().toBuffer();
}
const skin = await sheet((look) => look.pbrMetallicRoughness.baseColorTexture.index, "#a87a45");
const bumps = await sheet((look) => look.normalTexture?.index, "#8080ff");
const maneLook = list.find(({ name }) => name === "mane_cards").look;
const images = [
  await sharp(skin).webp({ quality: 82 }).toBuffer(),
  await sharp(bumps).resize(SHEET[0] / 2).webp({ quality: 80 }).toBuffer(),
  await sharp(picture(maneLook.pbrMetallicRoughness.baseColorTexture.index)).resize(512).webp({ quality: 80, alphaQuality: 90 }).toBuffer(),
];

// ---------- Fewer triangles ----------
await MeshoptSimplifier.ready;
/** Keeps the corners that are still used, and joins parts drawn together. */
function gather(parts) {
  const all = { position: [], normal: [], uv: [], joints: [], weights: [], index: [] };
  for (const part of parts) {
    const kept = [...new Set(part.index)];
    const first = all.position.length / 3;
    const renamed = new Map(kept.map((k, i) => [k, first + i]));
    for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2], ["joints", 4], ["weights", 4]])
      for (const k of kept) for (let i = 0; i < size; i++) all[key].push(part[key][k * size + i]);
    for (const k of part.index) all.index.push(renamed.get(k));
  }
  return all;
}
function simplify(part, triangles, error) {
  const count = part.position.length / 3;
  const guide = new Float32Array(count * 5);
  for (let k = 0; k < count; k++) guide.set([...part.normal.slice(k * 3, k * 3 + 3), ...part.uv.slice(k * 2, k * 2 + 2)], k * 5);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(part.index), Float32Array.from(part.position), 3, guide, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, triangles * 3, error,
  );
  return { ...part, index: Array.from(index) };
}

const hide = gather(
  list.filter(({ name }) => BOXES[name]).map((part) => {
    const [left, top, width, height, times] = BOXES[part.name];
    const small = simplify(part, TRIANGLES[part.name], 0.05);
    return { ...small, uv: part.uv.map((n, i) => (i % 2 ? (top + n * height) / SHEET[1] : (left + (n * width) / times) / SHEET[0])) };
  }),
);

// The mane is thousands of separate strips of hair, all built alike.
const hair = list.find(({ name }) => name === "mane_cards");
const strip = 36;
const position = [...hair.position];
for (let first = 0; first < position.length / 3; first += strip) {
  // Widen each strip about its own middle line, found from the corners at the same place along it.
  const rows = new Map();
  for (let k = first; k < first + strip; k++) {
    const row = hair.uv[k * 2 + 1].toFixed(3);
    rows.set(row, [...(rows.get(row) ?? []), k]);
  }
  for (const row of rows.values())
    for (const axis of [0, 1, 2]) {
      const middle = row.reduce((sum, k) => sum + hair.position[k * 3 + axis], 0) / row.length;
      for (const k of row) position[k * 3 + axis] = middle + (hair.position[k * 3 + axis] - middle) * WIDER;
    }
}
const tufts = hair.index.filter((_, i) => Math.floor(hair.index[i - (i % 3)] / strip) % TUFTS === 0);
const mane = gather([simplify({ ...hair, position, index: tufts }, Math.round((tufts.length / 3) * 0.16), 0.2)]);

// ---------- Gallop ----------
const clip = source.animations.find(({ name }) => name === "Run_Gallop");
const { input } = clip.samplers[0];
const seconds = read(input).at(-1);
/** A smooth curve through the source's 15 poses, so nothing jerks between them. The last pose is the first again. */
function curve(values, size) {
  const poses = values.length / size - 1;
  const pose = (i) => values.slice((((i % poses) + poses) % poses) * size, (((i % poses) + poses) % poses) * size + size);
  return Array.from({ length: FRAMES + 1 }, (_, frame) => {
    const at = ((frame % FRAMES) / FRAMES) * poses;
    const [i, t] = [Math.floor(at), at % 1];
    const near = [-1, 0, 1, 2].map((n) => pose(i + n));
    // The same turn can be written with either sign.
    if (size === 4) for (const n of [0, 2, 3]) if (near[n].reduce((sum, value, axis) => sum + value * near[1][axis], 0) < 0) near[n] = near[n].map((value) => -value);
    const [a, b, c, d] = near;
    const point = b.map((_, k) => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))));
    const length = size === 4 ? Math.hypot(...point) : 1;
    return point.map((n) => n / length);
  }).flat();
}

// ---------- Write ----------
const { store, accessor, save } = newGlb();
const vertex = 34962;
const primitive = ({ position, normal, uv, joints, weights, index }, look) => {
  const bound = (pick) => [0, 1, 2].map((axis) => position.reduce((best, n, i) => (i % 3 === axis ? pick(best, n) : best), position[axis]));
  const shares = Uint8Array.from(weights, (n) => Math.round(n * 255));
  // Rounded shares must still add up to one whole.
  for (let k = 0; k < shares.length; k += 4) shares[k] += 255 - (shares[k] + shares[k + 1] + shares[k + 2] + shares[k + 3]);
  return {
    attributes: {
      POSITION: accessor(Float32Array.from(position), "VEC3", 5126, { min: bound(Math.min), max: bound(Math.max) }, vertex),
      // Small whole numbers here halve the file.
      NORMAL: accessor(Int8Array.from({ length: (normal.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(normal[Math.floor(i / 4) * 3 + (i % 4)] * 127))), "VEC3", 5120, { normalized: true }, vertex, 4),
      TEXCOORD_0: accessor(Uint16Array.from(uv, (n) => Math.round(Math.min(1, Math.max(0, n)) * 65535)), "VEC2", 5123, { normalized: true }, vertex),
      JOINTS_0: accessor(Uint8Array.from(joints), "VEC4", 5121, {}, vertex),
      WEIGHTS_0: accessor(shares, "VEC4", 5121, { normalized: true }, vertex),
    },
    indices: accessor(Uint16Array.from(index), "SCALAR", 5123, {}, 34963),
    material: look,
  };
};
const meshes = [
  { name: "Skin", primitives: [primitive(hide, 0)] },
  { name: "Mane", primitives: [primitive(mane, 1)] },
];

const [{ joints, inverseBindMatrices }] = source.skins;
const nodes = source.nodes.map(({ name, children, translation, rotation, scale }) => ({ name, children, translation, rotation, scale }));
const rig = source.scenes[0].nodes[0];
const root = nodes[rig].children.find((child) => joints.includes(child));
nodes[rig] = { name: "Lion", children: [root, nodes.length, nodes.length + 1], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: [1, 1, 1].map((n) => n / SHOULDER) };
nodes.push({ name: "Skin", mesh: 0, skin: 0 }, { name: "Mane", mesh: 1, skin: 0 });

const times = accessor(Float32Array.from({ length: FRAMES + 1 }, (_, i) => (i / FRAMES) * seconds), "SCALAR", 5126, { min: [0], max: [seconds] });
const [samplers, channels] = [[], []];
for (const { sampler, target } of clip.channels) {
  const size = target.path === "rotation" ? 4 : 3;
  const values = read(clip.samplers[sampler].output);
  // Parts that never move only need to be put in place once.
  if (values.every((n, i) => Math.abs(n - values[i % size]) < 2e-4)) {
    nodes[target.node][target.path] = values.slice(0, size);
    continue;
  }
  channels.push({ sampler: samplers.length, target });
  samplers.push({ input: times, output: accessor(Float32Array.from(curve(values, size)), size === 4 ? "VEC4" : "VEC3", 5126), interpolation: "LINEAR" });
}

const size = save(TARGET, {
  asset: {
    version: "2.0",
    generator: "scripts/build-lion.mjs",
    copyright: "3D model by Animal Animator: https://animalanimator.com, CC BY 4.0. Simplified for the web.",
  },
  extensionsUsed: ["EXT_texture_webp", "KHR_mesh_quantization"],
  extensionsRequired: ["EXT_texture_webp", "KHR_mesh_quantization"],
  scene: 0,
  scenes: [{ nodes: [rig] }],
  nodes,
  meshes,
  skins: [{ joints, skeleton: root, inverseBindMatrices: accessor(Float32Array.from(read(inverseBindMatrices)), "MAT4", 5126) }],
  materials: [
    { name: "Skin", pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 }, normalTexture: { index: 1 } },
    { name: "Mane", doubleSided: true, alphaMode: "MASK", alphaCutoff: 0.22, pbrMetallicRoughness: { baseColorTexture: { index: 2 }, metallicFactor: 0, roughnessFactor: 0.85 } },
  ],
  textures: images.map((_, source) => ({ sampler: 0, extensions: { EXT_texture_webp: { source } } })),
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
  images: images.map((data) => ({ mimeType: "image/webp", bufferView: store(data) })),
  animations: [{ name: "Gallop", samplers, channels }],
});
console.log(`${TARGET}: ${Math.round(size / 1024)} KB, skin ${hide.index.length / 3} and mane ${mane.index.length / 3} triangles, ${channels.length} moving parts`);
