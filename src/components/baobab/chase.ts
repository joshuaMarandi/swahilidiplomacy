// Who runs where and when. Nothing here draws, so tests can follow every animal
// round the tree and check that nobody runs through the roots or each other.

/** Scene units in a metre. The baobab is then about seven metres tall. */
export const METRE = 1.2;
/** Roots showing above the ground end inside this distance from the middle of the trunk. */
export const ROOTS = 2.9;

export type Edges = { left: number; right: number };
type Way = "front" | "behind" | "around";
export type Runner = {
  kind: "antelope" | "lion";
  /** Height at the shoulder, in metres. */
  height: number;
  way: Way;
  /** Which of the two tracks on its side of the tree. */
  row: 0 | 1;
  /** Seconds after the first animal, and units a second. */
  start: number;
  speed: number;
  /** Speeds up and slows down a little, each in its own rhythm. */
  sway: number;
  /** Colour of the coat, multiplied over the fur. */
  tint: string;
};

const antelope = (height: number, way: Way, row: 0 | 1, start: number, speed: number, tint: string): Runner => ({
  kind: "antelope", height, way, row, start, speed, sway: height * 23, tint,
});

/** From a fawn of half a metre to a full-grown ram of one metre. The fastest lead each track. */
export const RUNNERS: Runner[] = [
  antelope(0.96, "front", 0, 0, 6.5, "#FFFFFF"),
  antelope(0.87, "behind", 0, 0.15, 6.45, "#F1E2CF"),
  antelope(0.72, "front", 1, 0.4, 6.4, "#FFEBD2"),
  antelope(1.0, "behind", 1, 0.5, 6.35, "#E2CDB6"),
  antelope(0.82, "front", 0, 0.85, 6.3, "#EBD7C0"),
  antelope(0.58, "behind", 0, 0.95, 6.25, "#FFF3E2"),
  antelope(0.5, "front", 1, 1.25, 6.15, "#FFF0DA"),
  antelope(0.78, "behind", 1, 1.4, 6.15, "#F6DEC6"),
  antelope(0.66, "behind", 0, 1.8, 6.05, "#EFDCC8"),
  antelope(0.92, "around", 0, 2.35, 6, "#FAE8D4"),
  { kind: "lion", height: 1.2, way: "around", row: 0, start: 2.95, speed: 6, sway: 4, tint: "#FFFFFF" },
];

const ease = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};
/** 0 far from the tree, 1 beside it. */
const beside = (x: number) => ease((8.5 - Math.abs(x)) / 5.7);
const LOOP = { across: 4.35, deep: 3.62 };

export type Spot = { x: number; z: number; heading: number; bend: number };
export type Route = { length: number; at: (distance: number) => Spot };

/** A smooth line from off one side of the screen to off the other. */
function route(way: Way, row: 0 | 1, { left, right }: Edges): Route {
  const [start, end] = [left - 2.6, right + 2.6];
  const [near, far] = way === "around" ? [-LOOP.deep, -0.2] : [3.42 + row * 0.8, 0.7 + row * 0.85].map((z) => (way === "front" ? z : -z));
  const points: [number, number][] = [];
  const straight = (from: number, to: number) => {
    const steps = Math.ceil(Math.abs(to - from) / 0.1);
    for (let i = 0; i < steps; i++) {
      const x = from + ((to - from) * i) / steps;
      points.push([x, far + (near - far) * beside(x)]);
    }
  };
  if (way === "around") {
    straight(start, 0);
    for (let i = 0; i < 240; i++) {
      const angle = (i / 240) * Math.PI * 2;
      points.push([Math.sin(angle) * LOOP.across, -Math.cos(angle) * LOOP.deep]);
    }
    straight(0, end);
  } else straight(start, end);
  points.push([end, far + (near - far) * beside(end)]);

  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = along[along.length - 1];
  const spot = (distance: number): [number, number] => {
    const d = Math.min(length, Math.max(0, distance));
    let [low, high] = [0, along.length - 1];
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if (along[half] <= d) low = half;
      else high = half;
    }
    const t = (d - along[low]) / (along[high] - along[low] || 1);
    // Before the start and after the end the line simply carries on.
    const over = distance - d;
    return [points[low][0] + (points[high][0] - points[low][0]) * t + over, points[low][1] + (points[high][1] - points[low][1]) * t];
  };
  const direction = (d: number) => {
    const [a, b] = [spot(d - 0.45), spot(d + 0.45)];
    return Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  };
  return {
    length,
    at: (distance) => {
      const [x, z] = spot(distance);
      const [before, after] = [direction(distance - 0.4), direction(distance + 0.4)];
      return { x, z, heading: direction(distance), bend: Math.atan2(Math.sin(after - before), Math.cos(after - before)) / 0.8 };
    },
  };
}

export type Chase = { seconds: number; at: (runner: number, time: number) => { distance: number; route: Route } };

/** The whole chase for one screen width. It starts again, unseen, every `seconds`. */
export function chase(edges: Edges): Chase {
  const routes = RUNNERS.map(({ way, row }) => route(way, row, edges));
  // On a narrow screen the next herd is soon at the tree, so it waits for the lion to leave.
  const pause = Math.max(0.9, 2.4 - 0.1 * (edges.right - edges.left));
  const seconds = Math.max(...RUNNERS.map(({ speed }, i) => routes[i].length / speed)) + pause;
  return {
    seconds,
    at: (i, time) => {
      const { start, speed, sway } = RUNNERS[i];
      const t = (((time - start) % seconds) + seconds) % seconds;
      return { distance: speed * t + 0.3 * (Math.sin(t * 1.4 + sway) - Math.sin(sway)), route: routes[i] };
    },
  };
}
