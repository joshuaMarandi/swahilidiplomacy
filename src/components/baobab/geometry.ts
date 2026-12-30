import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";
import { contains, countries, unlabelledAreas } from "./africa";

const CENTRE = { lon: 17, lat: 1, y: 5.25 };
const SCALE = 0.075;

export const toX = (lon: number) => (lon - CENTRE.lon) * SCALE;
export const toY = (lat: number) => CENTRE.y + (lat - CENTRE.lat) * SCALE;
export const toLon = (x: number) => x / SCALE + CENTRE.lon;
export const toLat = (y: number) => (y - CENTRE.y) / SCALE + CENTRE.lat;

const allShapes = [...countries, ...unlabelledAreas];

/** Repeatable randomness, so the tree looks the same on every visit. */
export function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Reads the sculpted wood written by scripts/build-baobab.mjs. */
export function readWood(file: ArrayBuffer) {
  const view = new DataView(file);
  const count = view.getUint32(0, true);
  const indices = view.getUint32(4, true);
  const scale = view.getFloat32(8, true);
  const packed = new Int16Array(file, 12, count * 3);
  const normals = new Int8Array(file, 12 + count * 6, count * 3);
  const shade = new Uint8Array(file, 12 + count * 9, count);
  const start = Math.ceil((12 + count * 10) / 4) * 4;
  const index = count > 65535 ? new Uint32Array(file, start, indices) : new Uint16Array(file, start, indices);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(packed, (n) => n * scale), 3));
  geometry.setAttribute("normal", new BufferAttribute(Float32Array.from(normals, (n) => n / 127), 3));
  geometry.setAttribute("shade", new BufferAttribute(shade, 1, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** A baobab leaf: five pointed leaflets spread like a hand, slightly cupped. */
export function leafShape() {
  const positions: number[] = [];
  for (const [degrees, length] of [
    [0, 1],
    [52, 0.88],
    [-52, 0.88],
    [104, 0.62],
    [-104, 0.62],
  ]) {
    const angle = (degrees * Math.PI) / 180;
    const along = (forward: number, side: number, lift: number) => [
      Math.sin(angle) * forward + Math.cos(angle) * side,
      Math.cos(angle) * forward - Math.sin(angle) * side,
      lift,
    ];
    const [base, left, right, tip] = [
      along(0, 0, 0),
      along(length * 0.58, -0.2, 0.1),
      along(length * 0.58, 0.2, 0.1),
      along(length, 0, -0.08),
    ];
    positions.push(...base, ...right, ...tip, ...base, ...tip, ...left);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export type Leaf = { matrix: Matrix4; country: string | null; tone: number };

/** Leaves fill the outline of Africa, deep in the middle and thin at the edge. */
export function leaves(): Leaf[] {
  const next = random(7);
  const result: Leaf[] = [];
  const step = 0.92;
  const rows = new Map<string, boolean>();
  const land = (lon: number, lat: number) => {
    const key = `${Math.round(lon)},${Math.round(lat)}`;
    if (!rows.has(key)) rows.set(key, allShapes.some((shape) => contains(shape, Math.round(lon), Math.round(lat))));
    return rows.get(key)!;
  };
  /** 0 at the coast, 1 well inland. */
  const depth = (lon: number, lat: number) => {
    let clear = 0;
    for (const reach of [1.5, 3, 5, 7.5]) {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        if (land(lon + Math.cos(angle) * reach, lat + Math.sin(angle) * reach)) clear++;
      }
    }
    return clear / 32;
  };

  for (const shape of allShapes) {
    const country = "id" in shape ? (shape.id as string) : null;
    const flat = shape.polygons.map(([outer]) => outer).flat();
    const lons = flat.filter((_, i) => i % 2 === 0);
    const lats = flat.filter((_, i) => i % 2 === 1);
    const spots: [number, number][] = [];
    for (let lat = Math.min(...lats) / 100; lat <= Math.max(...lats) / 100; lat += step) {
      for (let lon = Math.min(...lons) / 100; lon <= Math.max(...lons) / 100; lon += step) {
        const spot: [number, number] = [lon + (next() - 0.5) * step, lat + (next() - 0.5) * step];
        if (contains(shape, ...spot)) spots.push(spot);
      }
    }
    const small = spots.length < 4;
    if (small) for (let i = 0; i < 4; i++) spots.push([shape.center[0] + next() * 0.5, shape.center[1] + next() * 0.5]);

    for (const [lon, lat] of spots) {
      const inland = small ? 0.1 : depth(lon, lat);
      // Clumps: foliage billows instead of lying in a sheet.
      const billow = Math.sin(lon * 0.9 + lat * 0.35) * Math.cos(lat * 0.8 - lon * 0.25);
      const front = 0.06 + 0.5 * Math.sqrt(inland) + 0.2 * billow * inland;
      for (const layer of small ? [1] : [1, 0.55, -0.7]) {
        const z = front * layer + (next() - 0.5) * 0.12;
        const size = (small ? 0.075 : 0.125) * (0.75 + next() * 0.5);
        result.push({
          country,
          // Brighter where light falls: near the front and on top of a clump.
          tone: Math.min(1, Math.max(0, 0.24 + layer * 0.22 + billow * 0.36 + (next() - 0.5) * 0.45)),
          matrix: new Matrix4().compose(
            new Vector3(toX(lon), toY(lat), z),
            new Quaternion().setFromEuler(
              new Euler((next() - 0.6) * 1.5, (next() - 0.5) * 1.6, next() * Math.PI * 2),
            ),
            new Vector3(size, size, size),
          ),
        });
      }
    }
  }
  return result;
}

/** Grassland in uneven patches, the same under the tree and across the plain. */
function groundColour(x: number, z: number) {
  const patch =
    0.5 + 0.28 * Math.sin(x * 0.9 + 2 * Math.sin(z * 0.8)) + 0.22 * Math.sin(x * 2.3 - z * 1.9 + Math.sin(x * 0.7));
  const grain = 0.86 + 0.14 * Math.sin(x * 9.1 + z * 4.7) * Math.sin(z * 11.3 - x * 3.1);
  return [(0.05 + 0.06 * patch) * grain, (0.135 + 0.05 * patch) * grain, (0.05 + 0.02 * patch) * grain];
}

const RINGS = 14;
const AROUND = 72;

/** Height of the earth at a point, so grass can stand on it. */
export function earthHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(x, z);
  const rim = 3.05 + 0.05 * Math.sin(angle * 3 + 1) + 0.025 * Math.sin(angle * 7);
  const t = Math.min(r / rim, 1);
  return 0.05 * (1 - t) - 0.3 * Math.pow(t, 7) + 0.018 * Math.sin(x * 4) * Math.cos(z * 5) * (1 - t);
}

/** A low, uneven mound of earth for the roots to sink into. */
export function earth() {
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    for (let i = 0; i <= AROUND; i++) {
      const angle = ((i % AROUND) / AROUND) * Math.PI * 2;
      const rim = 3.05 + 0.05 * Math.sin(angle * 3 + 1) + 0.025 * Math.sin(angle * 7);
      const r = (j / RINGS) * rim;
      const [x, z] = [Math.sin(angle) * r, Math.cos(angle) * r];
      positions.push(x, earthHeight(x, z), z);
      // The rim melts into the plain around it.
      colours.push(...groundColour(x, z), Math.min(1, (1 - j / RINGS) * 4));
      if (j < RINGS && i < AROUND) {
        const a = j * (AROUND + 1) + i;
        index.push(a, a + AROUND + 1, a + 1, a + 1, a + AROUND + 1, a + AROUND + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Blades of grass, five to a tuft. */
function tufts(spots: [x: number, z: number][], height: (x: number, z: number) => number, next: () => number, tall = 1) {
  const positions: number[] = [];
  const colours: number[] = [];
  for (const [x, z] of spots) {
    // Some tufts are green, some dry and golden. Tips catch the light.
    const dry = next() ** 2;
    const root = [0.04 + 0.05 * dry, 0.12 + 0.02 * dry, 0.045];
    const tip = [0.13 + 0.3 * dry, 0.26 + 0.08 * dry, 0.08 + 0.02 * dry];
    for (let blade = 0; blade < 5; blade++) {
      const turn = next() * Math.PI * 2;
      const [bx, bz] = [x + (next() - 0.5) * 0.09, z + (next() - 0.5) * 0.09];
      const y = height(bx, bz) - 0.02;
      const top = (0.09 + next() * 0.13) * tall;
      const [wx, wz] = [Math.cos(turn) * 0.013, Math.sin(turn) * 0.013];
      const lean = 0.05 * next() * tall;
      positions.push(bx - wx, y, bz - wz, bx + wx, y, bz + wz, bx + Math.sin(turn) * lean, y + top, bz + lean);
      colours.push(...root, ...root, ...tip);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    "normal",
    new Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3),
  );
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** Tufts of grass around the mound, thinner close to the trunk. */
export function grass() {
  const next = random(23);
  const spots = Array.from({ length: 420 }, (): [number, number] => {
    const angle = next() * Math.PI * 2;
    const r = 1.5 + Math.sqrt(next()) * 1.42;
    return [Math.sin(angle) * r, Math.cos(angle) * r];
  });
  return tufts(spots, earthHeight, next);
}

const PLAIN = { width: 34, back: -7.2, front: 6.2 };
const plainHeight = (x: number, z: number) =>
  -0.24 + 0.05 * Math.sin(x * 0.42 + z * 0.3) + 0.022 * Math.sin(x * 1.7 - z * 1.1);

/** Where feet stand: the open plain, or the mound under the tree. */
export const footing = (x: number, z: number) => Math.max(plainHeight(x, z), earthHeight(x, z));

/** The savanna the tree stands on. It reaches past both sides of the screen and fades out near and far. */
export function plain() {
  const [across, deep] = [200, 40];
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= deep; j++) {
    const t = j / deep;
    const z = PLAIN.back + (PLAIN.front - PLAIN.back) * t;
    for (let i = 0; i <= across; i++) {
      const x = (i / across - 0.5) * 2 * PLAIN.width;
      const ease = (n: number) => Math.min(1, Math.max(0, n)) ** 1.5;
      positions.push(x, plainHeight(x, z), z);
      colours.push(...groundColour(x, z), ease(t * 9) * ease((1 - t) * 6));
      if (j < deep && i < across) {
        const a = j * (across + 1) + i;
        index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Taller, sparser grass across the plain. */
export function plainGrass() {
  const next = random(57);
  const spots: [number, number][] = [];
  while (spots.length < 3400) {
    const [x, z] = [(next() - 0.5) * 2 * 26, PLAIN.back + 0.8 + next() * 11.4];
    if (Math.hypot(x, z) > 2.9) spots.push([x, z]);
  }
  return tufts(spots, plainHeight, next, 1.9);
}
