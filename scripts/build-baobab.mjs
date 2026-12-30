// Sculpts the baobab's trunk, roots and branches as one continuous surface and
// writes public/models/baobab.bin. Run with: npm run baobab:build
//
// The tree is described as blended rounded shapes (a signed distance field) and
// turned into a mesh with surface nets. Format, little endian:
// uint32 vertices, uint32 indices, float32 scale, then int16 xyz positions,
// int8 xyz normals, uint8 shade (how open the bark is to light), padding to 4
// bytes, uint16 or uint32 indices.
import { readFileSync, writeFileSync } from "node:fs";

const CELL = 0.064;
const MIN = [-3.3, -0.25, -3.1];
const MAX = [3.3, 7.6, 3.1];

let seed = 11;
const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const between = (a, b) => a + (b - a) * random();
const mix = (a, b, t) => a + (b - a) * t;
const canopy = (lon, lat, z = 0) => [(lon - 17) * 0.075, 5.25 + (lat - 1) * 0.075, z];

// Twigs must end among the leaves, so they are checked against the map.
const map = JSON.parse(readFileSync(new URL("../src/components/baobab/africa.json", import.meta.url), "utf8"));
const rings = [...map.countries, ...map.unlabelled].flatMap(({ polygons }) => polygons.map(([outer]) => outer));
const leafy = (x, y) => {
  const [lon, lat] = [(x / 0.075 + 17) * 100, ((y - 5.25) / 0.075 + 1) * 100];
  return rings.some((ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      if (ring[i + 1] > lat !== ring[j + 1] > lat && lon < ((ring[j] - ring[i]) * (lat - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) inside = !inside;
    }
    return inside;
  });
};

/** Smooth path through points, each [x, y, z, radius]. */
function smooth(points, steps = 7) {
  const result = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(i - 1, 0)], points[i], points[i + 1], points[Math.min(i + 2, points.length - 1)]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      result.push(
        p1.map(
          (_, k) =>
            0.5 *
            (2 * p1[k] +
              (p2[k] - p0[k]) * t +
              (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
              (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t),
        ),
      );
    }
  }
  return [...result, points.at(-1)];
}

const segments = [];
let limbCount = 0;
const add = (points) => {
  const path = smooth(points);
  limbCount++;
  for (let i = 0; i < path.length - 1; i++) segments.push([path[i], path[i + 1], limbCount]);
};

// Roots: they leave the trunk as ridges, wander, fork, and sink into the soil.
const rootAngles = [-150, -118, -84, -57, -30, 27, 52, 80, 112, 148, 180].map((d) => (d * Math.PI) / 180);
for (const angle of rootAngles) {
  const reach = between(2.35, 2.95);
  const at = (r, turn, y, radius) => [Math.sin(angle + turn) * r, y, Math.cos(angle + turn) * r, radius];
  const [w1, w2, w3] = [between(-0.1, 0.1), between(-0.22, 0.22), between(-0.3, 0.3)];
  add([at(0.75, 0, 0.62, 0.25), at(1.2, w1 * 0.5, 0.27, 0.215), at(1.65, w1, 0.11, 0.16), at(2.1, w2, 0.02, 0.11), at(reach, w3, -0.14, 0.05)]);
  const side = random() > 0.5 ? 1 : -1;
  add([at(1.4, w1, 0.15, 0.13), at(1.8, w1 + side * 0.2, 0.03, 0.09), at(2.25, w1 + side * 0.36, -0.12, 0.05)]);
}

// Limbs: thick and stubby at the crown of the trunk, then forking into the canopy.
const limbs = [
  { from: [-0.5, 2.35, 0.05], via: [-1.2, 3.55, 0.12], r: 0.4, to: [[-10, 10, 0.1], [-4, 14, 0.3], [-7, 25, 0.0], [-13, 17, -0.1]] },
  { from: [-0.2, 2.6, -0.2], via: [-0.62, 4.2, -0.3], r: 0.36, to: [[3, 8, -0.15], [2, 23, -0.2], [8, 32, -0.1], [-3, 31, 0]] },
  { from: [0.05, 2.7, 0.1], via: [0.05, 4.2, 0.12], r: 0.34, to: [[13, 14, 0.25], [18, 25, 0.1], [22, 8, 0.3], [14, 3, 0.2]] },
  { from: [0.3, 2.6, -0.2], via: [0.65, 4.1, -0.3], r: 0.36, to: [[27, 26, -0.1], [31, 13, -0.2], [28, 1, -0.2], [24, 18, -0.25]] },
  { from: [0.5, 2.35, 0.1], via: [1.05, 3.6, 0.15], r: 0.36, to: [[36, 1, 0.1], [41, 8, 0.05], [33, -11, 0.15], [36, 14, 0]] },
  { from: [0.62, 2.1, 0], via: [1.5, 2.95, 0.05], r: 0.24, to: [[45.5, -21, 0.05], [47.5, -17.5, 0]] },
  { from: [-0.1, 2.5, 0.35], via: [0.02, 3.3, 0.38], r: 0.26, to: [[17, -16, 0.25], [25, -15, 0.3], [21, -5, 0.3]] },
];
for (const { from, via, r, to } of limbs) {
  const wobble = () => between(-0.09, 0.09);
  const middle = from.map((n, i) => mix(n, via[i], 0.5) + wobble());
  add([[...from, r], [...middle, r * 0.8], [...via, r * 0.56]]);
  for (const [lon, lat, z] of to) {
    const end = canopy(lon, lat, z);
    const bend = via.map((n, i) => mix(n, end[i], 0.5) + between(-0.13, 0.13));
    const radius = r * 0.36;
    add([[...via, r * 0.5], [...bend, radius * 0.85], [...end, 0.06]]);
    for (let twig = 0; twig < 3; twig++) {
      const start = bend.map((n, i) => mix(n, end[i], between(0.2, 0.9)));
      const tip = [start[0] + between(-0.42, 0.42), start[1] + between(0.05, 0.42), start[2] + between(-0.3, 0.3)];
      if (![-0.12, 0.12].every((d) => leafy(tip[0] + d, tip[1]) && leafy(tip[0], tip[1] + d))) continue;
      const half = start.map((n, i) => mix(n, tip[i], 0.5) + between(-0.05, 0.05));
      add([[...start, 0.08], [...half, 0.068], [...tip, 0.055]]);
    }
  }
}

// Value noise, for lumps in the bark.
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y, z) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const edge = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(edge(0, 0), edge(1, 0), v), mix(edge(0, 1), edge(1, 1), v), w) * 2 - 1;
};

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

function trunkDistance(x, y, z) {
  const angle = Math.atan2(x, z);
  const rho = Math.hypot(x, z);
  const h = Math.min(Math.max(y, 0), 3);
  // Swollen, bottle-like body narrowing to the shoulders.
  let r = 0.9 + 0.17 * Math.sin(Math.min(h / 2.5, 1) * Math.PI) - 0.42 * Math.pow(Math.max(0, h - 1.9) / 1.1, 1.6);
  r *= 1 + 0.045 * Math.sin(angle * 7 + 1.1 * Math.sin(h * 1.3)) + 0.022 * Math.sin(angle * 15 - h * 1.7);
  let ridge = 0;
  for (const root of rootAngles) {
    const off = Math.atan2(Math.sin(angle - root), Math.cos(angle - root));
    ridge = Math.max(ridge, Math.exp(-(off * off) / 0.035));
  }
  r += Math.exp(-h / 0.34) * (0.16 + 0.36 * ridge);
  const side = (rho - r) * 0.85;
  return -smin(-side, -(y - 2.95), 0.5);
}

function field(x, y, z, near) {
  let d = trunkDistance(x, y, z);
  // Pieces of one limb join plainly; separate limbs melt into each other.
  const limbs = new Map();
  for (const [a, b, limb] of near) {
    const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    const radius = mix(a[3], b[3], t);
    const to = Math.hypot(px - bx * t, py - by * t, pz - bz * t) - radius;
    if (!(limbs.get(limb)?.[0] <= to)) limbs.set(limb, [to, radius]);
  }
  for (const [to, radius] of limbs.values()) d = smin(d, to, 0.03 + radius * 0.8);
  // Lumps and upright wrinkles, then a natural hollow in the front.
  d += 0.022 * noise(x * 3.1, y * 2.1, z * 3.1) + 0.012 * noise(x * 9, y * 3, z * 9);
  const hollow = (Math.hypot(x / 0.27, (y - 1.12) / 0.5, (z - 0.98) / 0.62) - 1 + 0.12 * noise(x * 5, y * 4, 3)) * 0.27;
  return -smin(-d, hollow, 0.1);
}

const size = MIN.map((low, i) => Math.ceil((MAX[i] - low) / CELL) + 1);
const [nx, ny, nz] = size;
const values = new Float32Array(nx * ny * nz).fill(1);
const id = (i, j, k) => i + nx * (j + ny * k);

// Only nearby limbs matter to a block of cells.
const BLOCK = 10;
const nearby = (cx, cy, cz, reach) =>
  segments.filter(([a, b]) => {
    const m = [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
    const half = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2;
    return Math.hypot(m[0] - cx, m[1] - cy, m[2] - cz) < half + Math.max(a[3], b[3]) + reach;
  });
for (let k0 = 0; k0 < nz; k0 += BLOCK)
  for (let j0 = 0; j0 < ny; j0 += BLOCK)
    for (let i0 = 0; i0 < nx; i0 += BLOCK) {
      const c = [i0, j0, k0].map((n, i) => MIN[i] + (n + BLOCK / 2) * CELL);
      const reach = BLOCK * CELL * 0.87;
      const near = nearby(...c, reach + 0.3);
      if (near.length === 0 && Math.abs(trunkDistance(...c)) > reach * 1.6) {
        if (trunkDistance(...c) > 0) continue;
      }
      for (let k = k0; k < Math.min(k0 + BLOCK, nz); k++)
        for (let j = j0; j < Math.min(j0 + BLOCK, ny); j++)
          for (let i = i0; i < Math.min(i0 + BLOCK, nx); i++)
            values[id(i, j, k)] = field(MIN[0] + i * CELL, MIN[1] + j * CELL, MIN[2] + k * CELL, near);
    }

// Surface nets: one vertex per crossed cell, one quad per crossed edge.
const vertex = new Int32Array(values.length).fill(-1);
const positions = [];
const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1, (n >> 1) & 1, n >> 2]);
const edges = [];
for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
for (let k = 0; k < nz - 1; k++)
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const v = corners.map(([a, b, c]) => values[id(i + a, j + b, k + c)]);
      const inside = v.filter((n) => n < 0).length;
      if (inside === 0 || inside === 8) continue;
      const sum = [0, 0, 0];
      let count = 0;
      for (const [a, b] of edges) {
        if (v[a] < 0 === v[b] < 0) continue;
        const t = v[a] / (v[a] - v[b]);
        for (let n = 0; n < 3; n++) sum[n] += mix(corners[a][n], corners[b][n], t);
        count++;
      }
      vertex[id(i, j, k)] = positions.length / 3;
      [i, j, k].forEach((n, axis) => positions.push(MIN[axis] + (n + sum[axis] / count) * CELL));
    }
const indices = [];
const quad = (a, b, c, d, flip) => {
  if (Math.min(a, b, c, d) < 0) return;
  indices.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
};
for (let k = 1; k < nz - 1; k++)
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const here = values[id(i, j, k)] < 0;
      const V = (a, b, c) => vertex[id(i - a, j - b, k - c)];
      if (here !== values[id(i + 1, j, k)] < 0) quad(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !here);
      if (here !== values[id(i, j + 1, k)] < 0) quad(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !here);
      if (here !== values[id(i, j, k + 1)] < 0) quad(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !here);
    }

// Normals and shade come from the field itself, so they stay smooth.
const sample = (x, y, z) => {
  const g = [x, y, z].map((n, i) => Math.min(Math.max((n - MIN[i]) / CELL, 0), size[i] - 1.001));
  const [i, j, k] = g.map(Math.floor);
  const [u, v, w] = [g[0] - i, g[1] - j, g[2] - k];
  const edge = (b, c) => mix(values[id(i, j + b, k + c)], values[id(i + 1, j + b, k + c)], u);
  return mix(mix(edge(0, 0), edge(1, 0), v), mix(edge(0, 1), edge(1, 1), v), w);
};
const count = positions.length / 3;
const scale = 8 / 32767;
const P = new Int16Array(count * 3);
const N = new Int8Array(count * 3);
const shade = new Uint8Array(count);
for (let n = 0; n < count; n++) {
  const p = positions.slice(n * 3, n * 3 + 3);
  const e = CELL * 0.8;
  const g = [0, 1, 2].map((axis) => {
    const [up, down] = [[...p], [...p]];
    up[axis] += e;
    down[axis] -= e;
    return sample(...up) - sample(...down);
  });
  const length = Math.hypot(...g) || 1;
  const normal = g.map((x) => x / length);
  let open = 1;
  for (const [reach, weight] of [[0.1, 0.35], [0.22, 0.35], [0.45, 0.3]]) {
    const free = Math.min(1, Math.max(0, sample(...p.map((x, i) => x + normal[i] * reach)) / reach));
    open -= weight * (1 - free);
  }
  for (let a = 0; a < 3; a++) {
    P[n * 3 + a] = Math.round(p[a] / scale);
    N[n * 3 + a] = Math.round(normal[a] * 127);
  }
  shade[n] = Math.round(Math.max(0, open) * 255);
}
const I = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
const head = Buffer.alloc(12);
head.writeUInt32LE(count, 0);
head.writeUInt32LE(indices.length, 4);
head.writeFloatLE(scale, 8);
const body = [head, P, N, shade].map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength));
const used = body.reduce((total, part) => total + part.length, 0);
const file = Buffer.concat([...body, Buffer.alloc((4 - (used % 4)) % 4), Buffer.from(I.buffer)]);
writeFileSync(new URL("../public/models/baobab.bin", import.meta.url), file);
console.log(`${count} points, ${indices.length / 3} triangles, ${Math.round(file.length / 1024)} KB`);
