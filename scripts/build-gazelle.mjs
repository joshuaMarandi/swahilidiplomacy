// Turns the still gazelle in assets/models/gazelle.glb into a running one:
// public/models/gazelle.glb, with a skeleton and a gallop.
//
// Source: "Gazelle" by hendrikReyneke, https://skfb.ly/osDGE, CC BY 4.0.
// Changed here: shorter tail with a white underside, skeleton, gallop, smaller pictures.
//
// The model faces +x, stands on y = 0 and is 1 high at the shoulder.
import sharp from "sharp";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { newGlb, openGlb } from "./glb.mjs";

const SOURCE = "assets/models/gazelle.glb";
const TARGET = "public/models/gazelle.glb";
/** Ground covered by one stride, in shoulder heights. src/components/baobab/herd.tsx uses the same number. */
const STRIDE = 3.2;
const FRAMES = 32;
const SECONDS = 0.5;
const TRIANGLES = 3200;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const smooth = (a, b, n) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---------- Read ----------
const { source, bytes, read } = openGlb(SOURCE);
const { attributes, indices } = source.meshes[0].primitives[0];
const [rawPosition, rawNormal, uv, index] = [attributes.POSITION, attributes.NORMAL, attributes.TEXCOORD_0, indices].map(read);
const count = rawPosition.length / 3;
const point = Array.from({ length: count }, (_, k) => [rawPosition[k * 3 + 1] / 136, (0.3 - rawPosition[k * 3 + 2]) / 136, -rawPosition[k * 3] / 136]);
const normal = Array.from({ length: count }, (_, k) => [rawNormal[k * 3 + 1], -rawNormal[k * 3 + 2], -rawNormal[k * 3]]);

// Corners in the same place are one spot on the skin, and spots have neighbours.
const spots = new Map();
const spot = point.map((p) => {
  const key = p.map((n) => n.toFixed(4)).join();
  if (!spots.has(key)) spots.set(key, spots.size);
  return spots.get(key);
});
const near = Array.from({ length: spots.size }, () => new Set());
for (let t = 0; t < index.length; t += 3) {
  const corners = [0, 1, 2].map((i) => spot[index[t + i]]);
  for (const a of corners) for (const b of corners) if (a !== b) near[a].add(b);
}
const home = [];
spot.forEach((s, k) => (home[s] ??= point[k]));

// ---------- Tail ----------
const tailRoot = [-0.425, 0.945];
const tailLength = 0.375;
const onTail = home.map(() => false);
point.forEach((p, k) => {
  const [u, v] = [uv[k * 2], uv[k * 2 + 1]];
  if (u > 0.905 && u < 0.995 && v > 0.625 && v < 0.85 && p[0] < -0.4 && p[2] > -0.03) onTail[spot[k]] = true;
});
const down = (p) => clamp(Math.hypot(p[0] - tailRoot[0], p[1] - tailRoot[1]) / tailLength);
const slices = Array.from({ length: 13 }, (_, i) => {
  const near = home.filter((p, s) => onTail[s] && Math.abs(down(p) - i / 12) < 0.07);
  return [0, 1, 2].map((axis) => near.reduce((sum, p) => sum + p[axis], 0) / near.length);
});
const middle = (t) => {
  const at = clamp(t) * 12;
  const i = Math.min(11, Math.floor(at));
  return slices[i].map((n, axis) => mix(n, slices[i + 1][axis], at - i));
};
const tailAt = point.map((p, k) => (onTail[spot[k]] ? down(p) : -1));
const underside = point.map((_, k) => (tailAt[k] < 0 ? 0 : smooth(-0.75, -0.1, normal[k][0])));
point.forEach((p, k) => {
  const t = tailAt[k];
  if (t < 0) return;
  // Shorter, and fuller towards the brush. The root keeps its place in the rump.
  const [from, to] = [middle(t), middle(t * 0.8)];
  to[2] = 0.02; // The source tail hangs to one side.
  const wide = 1 + smooth(0, 0.18, t) * 1.0 * (1 - smooth(0.3, 0.55, t) * 0.95);
  for (const axis of [0, 1, 2]) p[axis] = to[axis] + (p[axis] - from[axis]) * (axis === 1 ? 1 : wide);
});
spot.forEach((s, k) => (home[s] = point[k]));

// ---------- Skeleton ----------
/** name: [parent, joint, end of the bone, how thick the flesh around it is] */
const leg = {
  L: { z: 0.105, hind: [[-0.31, 0.83], [-0.17, 0.635], [-0.45, 0.4], [-0.36, 0.1], [-0.3, 0]], fore: [[0.36, 0.72], [0.215, 0.565], [0.168, 0.3], [0.17, 0.095], [0.235, 0]] },
  R: { z: -0.1, hind: [[-0.31, 0.83], [-0.19, 0.625], [-0.51, 0.4], [-0.455, 0.1], [-0.395, 0]], fore: [[0.36, 0.72], [0.245, 0.565], [0.268, 0.3], [0.32, 0.095], [0.375, 0]] },
};
const bones = {
  hips: [null, [-0.2, 0.86, 0], [-0.42, 0.86, 0], 0.16],
  spine: ["hips", [-0.1, 0.86, 0], [0.12, 0.82, 0], 0.17],
  chest: ["spine", [0.14, 0.85, 0], [0.4, 0.78, 0], 0.17],
  neck: ["chest", [0.42, 0.84, 0.01], [0.55, 0.94, 0.03], 0.1],
  nape: ["neck", [0.55, 0.94, 0.03], [0.66, 1.04, 0.05], 0.08],
  head: ["nape", [0.67, 1.05, 0.05], [0.79, 0.84, 0.055], 0.06],
  tail1: ["hips", [-0.42, 0.945, 0], [...middle(0.27).slice(0, 2), 0.02], 0.02],
  tail2: ["tail1", [...middle(0.27).slice(0, 2), 0.02], [...middle(0.54).slice(0, 2), 0.02], 0.02],
  tail3: ["tail2", [...middle(0.54).slice(0, 2), 0.02], [...middle(0.8).slice(0, 2), 0.02], 0.02],
};
const at = ([x, y], z) => [x, y, z];
for (const side of ["L", "R"]) {
  const { z, hind, fore } = leg[side];
  for (const [parent, names, line, thick] of [
    ["hips", ["thigh", "shin", "cannon", "hoof"], hind, [0.11, 0.055, 0.03, 0.035]],
    ["chest", ["arm", "fore", "shank", "paw"], fore, [0.09, 0.045, 0.028, 0.035]],
  ])
    names.forEach((name, i) => {
      bones[name + side] = [i ? names[i - 1] + side : parent, at(line[i], z), at(line[i + 1], z), thick[i]];
    });
}
for (const [side, z] of [["L", 0.105], ["R", -0.012]]) {
  bones[`horn${side}`] = ["head", [0.755, 1.09, z], [0.6, 1.48, z * 1.6], 0.02];
  bones[`ear${side}`] = ["head", [0.65, 1.09, z + (z > 0 ? 0.02 : -0.02)], [0.645, 1.19, z + (z > 0 ? 0.1 : -0.1)], 0.02];
}
const names = Object.keys(bones);
const limb = (name) => /[LR]$/.test(name) && !/^(horn|ear)/.test(name);

// ---------- Skin ----------
const away = (p, a, b) => {
  const ab = b.map((n, i) => n - a[i]);
  const t = clamp(ab.reduce((sum, n, i) => sum + n * (p[i] - a[i]), 0) / ab.reduce((sum, n) => sum + n * n, 0));
  return Math.hypot(...p.map((n, i) => n - a[i] - ab[i] * t));
};
let weight = home.map((p, s) => {
  const all = names.map((name) => {
    const [, from, to, thick] = bones[name];
    if (onTail[s] !== name.startsWith("tail")) return 0;
    if (limb(name) && Math.sign(p[2]) !== (name.endsWith("L") ? 1 : -1)) return 0;
    if (/^(horn)/.test(name)) return p[1] > 1.13 && p[0] > 0.5 && !(p[0] < 0.69 && p[1] < 1.23) && Math.sign(p[2] - 0.045) === (name.endsWith("L") ? 1 : -1) ? 1e9 : 0;
    // Everything that is not a horn or an ear leaves those bones alone.
    if (/^(ear)/.test(name)) return p[0] < 0.7 && p[1] > 1.1 && Math.abs(p[2] - 0.045) > 0.06 && Math.sign(p[2] - 0.045) === (name.endsWith("L") ? 1 : -1) ? 1e5 : 0;
    return (thick / Math.max(away(p, from, to), 0.004)) ** 5;
  });
  const total = all.reduce((sum, n) => sum + n, 0);
  return all.map((n) => n / total);
});
const horns = weight.map((w) => w[names.indexOf("hornL")] + w[names.indexOf("hornR")] > 0.5);
for (let round = 0; round < 14; round++) {
  weight = weight.map((own, s) => {
    if (horns[s]) return own;
    const around = [...near[s]].filter((n) => !horns[n]);
    return own.map((n, b) => n * 0.45 + (0.55 * around.reduce((sum, other) => sum + weight[other][b], 0)) / Math.max(1, around.length));
  });
}
const [joints, weights] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
spot.forEach((s, k) => {
  const best = weight[s].map((n, b) => [n, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
  const total = best.reduce((sum, [n]) => sum + n, 0);
  let left = 255;
  best.forEach(([n, b], i) => {
    const share = i === 3 ? left : Math.min(left, Math.round((n / total) * 255));
    left -= share;
    joints[k * 4 + i] = share ? b : 0;
    weights[k * 4 + i] = share;
  });
  weights[k * 4] += left;
});

// ---------- Gallop ----------
// Everything turns about the z axis. Angles are how far a bone has turned from
// the standing pose. Each hoof moves back exactly as fast as the ground while
// it is down, so it never slides.
const DOWN = 0.2;
const turn = ([x, y], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const angleOf = ([x, y]) => Math.atan2(y, x);
const settle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Two bones that reach from one point to another, bending to the given side. */
function reach(from, to, upper, lower, side) {
  const line = sub(to, from);
  const far = Math.hypot(...line);
  const length = Math.min(far, (upper + lower) * 0.998);
  const bend = Math.acos(clamp((upper ** 2 + length ** 2 - lower ** 2) / (2 * upper * length), -1, 1));
  const knee = add(from, [Math.cos(angleOf(line) + side * bend) * upper, Math.sin(angleOf(line) + side * bend) * upper]);
  return { knee, short: Math.max(0, far - length) };
}

const hoofPath = { hind: { centre: -0.17, lift: 0.17, gather: 0.05 }, fore: { centre: 0.36, lift: 0.3, gather: -0.1 } };
let worst = 0;
function moment(p) {
  const wave = (peak, times = 1) => Math.cos(2 * Math.PI * times * (p - peak));
  const flex = -wave(0.38);
  const pitch = 0.055 * wave(0.33);
  const world = { hips: pitch + 0.2 * flex, spine: pitch + 0.02 * flex, chest: pitch - 0.13 * flex - 0.02 };
  world.neck = 0.02 + 0.07 * wave(0.45);
  world.nape = 0.1 + 0.05 * wave(0.5);
  world.head = 0.42 + 0.04 * wave(0.55);
  world.tail1 = -1.0 + 0.32 * wave(0.05);
  world.tail2 = -1.25 + 0.5 * wave(0.17);
  world.tail3 = -1.35 + 0.7 * wave(0.29);
  for (const side of ["L", "R"]) {
    world[`horn${side}`] = world.head;
    world[`ear${side}`] = world.head + 0.45 + 0.06 * wave(0.2, 2);
  }
  const place = { hips: [bones.hips[1][0], bones.hips[1][1] - 0.045 + 0.04 * wave(0.37, 2)] };
  for (const name of ["spine", "chest"]) {
    const parent = bones[name][0];
    place[name] = add(place[parent], turn(sub(bones[name][1], bones[parent][1]), world[parent]));
  }

  for (const [kind, parts, parent, lands] of [
    ["hind", ["thigh", "shin", "cannon", "hoof"], "hips", { L: 0, R: 0.08 }],
    ["fore", ["arm", "fore", "shank", "paw"], "chest", { L: 0.55, R: 0.46 }],
  ])
    for (const side of ["L", "R"]) {
      const line = leg[side][kind];
      const { centre, lift, gather } = hoofPath[kind];
      const u = (((p - lands[side]) % 1) + 1) % 1;
      const half = (DOWN * STRIDE) / 2;
      const hind = kind === "hind";
      let [x, y, tip, shank] = [0, 0, 0, 0];
      // tip: the hoof tilts onto its toe. shank: lean of the lower leg.
      if (u < DOWN) {
        const t = u / DOWN;
        x = centre + half - u * STRIDE;
        tip = -0.7 * smooth(0.6, 1, t);
        shank = hind ? mix(0.38, -0.62, t) : mix(0.42, -0.62, t);
      } else {
        const t = (u - DOWN) / (1 - DOWN);
        // Leaves and meets the ground at ground speed, with a swing forward between.
        const slope = -STRIDE * (1 - DOWN);
        const [h0, h1, h2, h3] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2];
        x = centre + h0 * -half + h1 * slope * 0.42 + h2 * half + h3 * slope * 0.42 + gather * Math.sin(Math.PI * t) ** 2;
        y = lift * Math.sin(Math.PI * t ** 0.85) ** 1.3;
        tip = -0.7 * (1 - smooth(0, 0.25, t)) - (hind ? 1.0 : 1.5) * Math.sin(Math.PI * t) ** 2;
        const fold = Math.sin(Math.PI * clamp(t * 1.08)) ** 1.2;
        shank = mix(-0.62, hind ? 0.38 : 0.42, smooth(0.05, 0.95, t)) - (hind ? 0.45 : 1.25) * fold;
      }
      const root = add(place[parent], turn(sub(line[0], bones[parent][1]), world[parent]));
      // The shoulder blade slides with the leg.
      if (!hind) root[0] += (x - centre) * 0.2;
      const lengths = [0, 1, 2, 3].map((i) => Math.hypot(...sub(line[i + 1], line[i])));
      const toe = [x, y];
      const fetlock = add(toe, turn(sub(line[3], line[4]), tip));
      const upright = Math.PI / 2;
      const canon = (lean) => add(fetlock, [Math.cos(upright - lean * -1) * lengths[2], Math.sin(upright - lean * -1) * lengths[2]]);
      let joint = canon(shank);
      let found = reach(root, joint, lengths[0], lengths[1], hind ? 1 : -1);
      // Lean the lower leg towards the body until the bones can reach.
      for (let i = 0; i < 60 && found.short > 1e-4; i++) {
        const options = [shank - 0.03, shank + 0.03].map((lean) => ({ lean, far: Math.hypot(...sub(canon(lean), root)) }));
        shank = options.sort((a, b) => a.far - b.far)[0].lean;
        joint = canon(shank);
        found = reach(root, joint, lengths[0], lengths[1], hind ? 1 : -1);
      }
      worst = Math.max(worst, found.short);
      const now = [root, found.knee, joint, fetlock, toe];
      parts.forEach((name, i) => {
        world[name + side] = settle(angleOf(sub(now[i + 1], now[i])) - angleOf(sub(line[i + 1], line[i])));
      });
      world[`root${kind}${side}`] = root;
    }
  return { place, world };
}
const turns = (name) => frames.map(({ world }) => ((world[name] - world[bones[name][0]]) * 180) / Math.PI);
const frames = Array.from({ length: FRAMES + 1 }, (_, i) => moment((i % FRAMES) / FRAMES));
const track = (name) => {
  let before = 0;
  return frames.flatMap(({ world }) => {
    const parent = bones[name][0];
    let angle = world[name] - (parent ? world[parent] : 0);
    while (angle - before > Math.PI) angle -= 2 * Math.PI;
    while (angle - before < -Math.PI) angle += 2 * Math.PI;
    before = angle;
    return [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)];
  });
};
/** Where a leg hangs from, seen from its parent bone: the shoulder blades move. */
const slide = (name, kind, side) =>
  frames.flatMap(({ world, place }) => {
    const parent = bones[name][0];
    return [...turn(sub(world[`root${kind}${side}`], place[parent]), -world[parent]), bones[name][1][2] - bones[parent][1][2]];
  });

// ---------- Pictures ----------
const [colourView, normalView] = source.images.map((image) => bytes(image.bufferView));
const { data: paint, info } = await sharp(colourView).removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (let t = 0; t < index.length; t += 3) {
  const c = [0, 1, 2].map((i) => index[t + i]);
  if (c.some((k) => tailAt[k] < 0)) continue;
  const [a, b, d] = c.map((k) => [uv[k * 2] * info.width, uv[k * 2 + 1] * info.height]);
  const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
  if (!area) continue;
  const range = (axis) => [Math.floor(Math.min(a[axis], b[axis], d[axis])) - 1, Math.ceil(Math.max(a[axis], b[axis], d[axis])) + 1];
  const [[x0, x1], [y0, y1]] = [range(0), range(1)];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const w1 = ((x - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / area;
      const w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
      const w = [1 - w1 - w2, w1, w2];
      if (w.some((n) => n < -0.4)) continue;
      const blend = (list) => c.reduce((sum, k, i) => sum + list[k] * w[i], 0);
      const [along, under] = [blend(tailAt), blend(underside)];
      const at = (y * info.width + x) * 3;
      const hair = 0.86 + 0.14 * Math.sin(x * 2.3 + Math.sin(y * 0.35) * 2);
      const light = (paint[at] + paint[at + 1] + paint[at + 2]) / 3 / 150;
      const fur = [176, 118, 76].map((n) => n * clamp(light, 0.75, 1.15) * hair);
      const white = [236, 230, 219].map((n) => n * hair);
      const dark = [38, 29, 25].map((n) => n * hair);
      const tip = smooth(0.7, 0.84, along + 0.03 * Math.sin(x * 1.9));
      const mine = smooth(0.03, 0.16, along);
      for (const i of [0, 1, 2]) paint[at + i] = mix(paint[at + i], mix(mix(fur[i], white[i], under), dark[i], tip), mine);
    }
}
const colour = await sharp(paint, { raw: { width: info.width, height: info.height, channels: 3 } }).modulate({ brightness: 1.16, saturation: 0.8, hue: 5 }).webp({ quality: 82 }).toBuffer();
const bumps = await sharp(normalView).removeAlpha().resize(512).webp({ quality: 80 }).toBuffer();

// ---------- Fewer triangles ----------
// Ten of them run at once, at most 150 pixels tall. Folds of the coat stay in the normal map.
await MeshoptSimplifier.ready;
const guide = Float32Array.from(point.flatMap((_, k) => [...normal[k], uv[k * 2], uv[k * 2 + 1]]));
const [fewer] = MeshoptSimplifier.simplifyWithAttributes(
  Uint32Array.from(index), Float32Array.from(point.flat()), 3, guide, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, TRIANGLES * 3, 0.03,
);
const kept = [...new Set(fewer)];
const renamed = new Map(kept.map((k, i) => [k, i]));
const keep = (data, size) => kept.flatMap((k) => Array.from(data.slice(k * size, k * size + size)));

// ---------- Write ----------
const { store, accessor, save } = newGlb();
const floats = (list) => Float32Array.from(list);
const bound = (pick) => [0, 1, 2].map((axis) => pick(...[point.reduce((best, p) => pick(best, p[axis]), point[0][axis])]));
const vertex = 34962;
const primitive = {
  attributes: {
    POSITION: accessor(floats(keep(point.flat(), 3)), "VEC3", 5126, { min: bound(Math.min), max: bound(Math.max) }, vertex),
    NORMAL: accessor(floats(keep(normal.flat(), 3)), "VEC3", 5126, {}, vertex),
    TEXCOORD_0: accessor(floats(keep(uv, 2)), "VEC2", 5126, {}, vertex),
    JOINTS_0: accessor(Uint8Array.from(keep(joints, 4)), "VEC4", 5121, {}, vertex),
    WEIGHTS_0: accessor(Uint8Array.from(keep(weights, 4)), "VEC4", 5121, { normalized: true }, vertex),
  },
  indices: accessor(Uint16Array.from(fewer, (k) => renamed.get(k)), "SCALAR", 5123, {}, 34963),
  material: 0,
};
const nodes = names.map((name) => {
  const [parent, joint] = bones[name];
  const from = parent ? bones[parent][1] : [0, 0, 0];
  const children = names.flatMap((other, i) => (bones[other][0] === name ? [i] : []));
  return { name, translation: joint.map((n, i) => n - from[i]), ...(children.length && { children }) };
});
nodes.push({ name: "Gazelle", mesh: 0, skin: 0 }, { name: "Model", children: [0, names.length] });
const inverse = names.flatMap((name) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...bones[name][1].map((n) => -n), 1]);
const times = accessor(floats(frames.map((_, i) => (i / FRAMES) * SECONDS)), "SCALAR", 5126, { min: [0], max: [SECONDS] });
const [samplers, channels] = [[], []];
const animate = (name, path, data) => {
  channels.push({ sampler: samplers.length, target: { node: names.indexOf(name), path } });
  samplers.push({ input: times, output: accessor(floats(data), path === "rotation" ? "VEC4" : "VEC3", 5126), interpolation: "LINEAR" });
};
for (const name of names) animate(name, "rotation", track(name));
animate("hips", "translation", frames.flatMap(({ place }) => [...place.hips, 0]));
for (const side of ["L", "R"]) animate(`arm${side}`, "translation", slide(`arm${side}`, "fore", side));

const inverseBindMatrices = accessor(floats(inverse), "MAT4", 5126);
const images = [colour, bumps].map((data) => ({ mimeType: "image/webp", bufferView: store(data) }));
const json = {
  asset: {
    version: "2.0",
    generator: "scripts/build-gazelle.mjs",
    copyright: 'Based on "Gazelle" by hendrikReyneke (https://skfb.ly/osDGE), CC BY 4.0. Tail, skeleton and gallop changed or added.',
  },
  extensionsUsed: ["EXT_texture_webp"],
  extensionsRequired: ["EXT_texture_webp"],
  scene: 0,
  scenes: [{ nodes: [nodes.length - 1] }],
  nodes,
  meshes: [{ name: "Gazelle", primitives: [primitive] }],
  skins: [{ joints: names.map((_, i) => i), inverseBindMatrices, skeleton: 0 }],
  materials: [{ name: "Coat", pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 }, normalTexture: { index: 1, scale: 0.55 } }],
  textures: [0, 1].map((i) => ({ sampler: 0, extensions: { EXT_texture_webp: { source: i } } })),
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  images,
  animations: [{ name: "Gallop", samplers, channels }],
};
const size = save(TARGET, json);
console.log(`${TARGET}: ${Math.round(size / 1024)} KB, ${names.length} bones, ${fewer.length / 3} triangles, legs fall short by at most ${worst.toFixed(4)}`);
console.log(`tail spots ${onTail.filter(Boolean).length}, horn spots ${horns.filter(Boolean).length}`);
for (const name of ["thighL", "shinL", "armL", "foreL"]) console.log(name, Math.round(Math.min(...turns(name))), Math.round(Math.max(...turns(name))));
