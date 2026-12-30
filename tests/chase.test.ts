import { describe, expect, it } from "vitest";
import { chase, METRE, ROOTS, RUNNERS } from "@/components/baobab/chase";

// Phones, a tablet, laptops and a wide screen.
const screens = [{ left: -2.9, right: 2.9 }, { left: -3.4, right: 3.4 }, { left: -5, right: 5 }, { left: -10, right: 4 }, { left: -13.5, right: 5.5 }, { left: -18, right: 8 }];
/** Circles along the body: how far from the middle, and how wide. In shoulder heights. */
const body = {
  antelope: [[-0.45, 0.17], [-0.15, 0.2], [0.15, 0.2], [0.45, 0.17], [0.75, 0.14]],
  lion: [[-0.65, 0.22], [-0.3, 0.25], [0, 0.25], [0.35, 0.3], [0.65, 0.34], [0.9, 0.2]],
};

describe("the chase", () => {
  it("has ten antelopes of ten sizes, all smaller than the lion", () => {
    const heights = RUNNERS.filter((r) => r.kind === "antelope").map((r) => r.height);
    const lion = RUNNERS.find((r) => r.kind === "lion")!;
    expect(new Set(heights).size).toBe(10);
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([0.5, 1]);
    expect(lion.height).toBe(1.2);
    for (const way of ["front", "behind", "around"]) expect(RUNNERS.some((r) => r.kind === "antelope" && r.way === way)).toBe(true);
  });

  it.each(screens)("keeps everyone clear of the roots and of each other from $left to $right", (edges) => {
    const { seconds, at } = chase(edges);
    let [roots, others] = [Infinity, Infinity];
    let closest = "";
    for (let time = 0; time < seconds; time += 1 / 30) {
      const circles = RUNNERS.map((runner, i) => {
        const { distance, route } = at(i, time);
        const { x, z, heading } = route.at(distance);
        const size = runner.height * METRE;
        return body[runner.kind].map(([ahead, wide]) => ({ x: x + Math.cos(heading) * ahead * size, z: z - Math.sin(heading) * ahead * size, wide: wide * size }));
      });
      circles.forEach((mine, i) => {
        for (const a of mine) {
          roots = Math.min(roots, Math.hypot(a.x, a.z) - a.wide - ROOTS);
          for (let j = i + 1; j < circles.length; j++)
            for (const b of circles[j]) {
              const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.wide - b.wide;
              if (gap < others) [others, closest] = [gap, `${i} and ${j} at ${time.toFixed(2)} s, x ${a.x.toFixed(1)}, z ${a.z.toFixed(1)}`];
            }
        }
      });
    }
    expect(roots, "distance to the roots").toBeGreaterThan(0);
    expect(others, closest).toBeGreaterThan(0.1);
  });

  it.each(screens)("starts again out of sight from $left to $right", (edges) => {
    const { seconds, at } = chase(edges);
    RUNNERS.forEach(({ start, height }, i) => {
      const long = height * METRE;
      const [first, last] = [start, start + seconds - 1e-6].map((time) => {
        const { distance, route } = at(i, time);
        return route.at(distance).x;
      });
      expect(first + long).toBeLessThan(edges.left);
      expect(last - long).toBeGreaterThan(edges.right);
    });
  });

  it("turns smoothly", () => {
    const { seconds, at } = chase(screens[4]);
    RUNNERS.forEach((_, i) => {
      for (let time = RUNNERS[i].start; time < RUNNERS[i].start + seconds - 0.05; time += 1 / 60) {
        const [a, b] = [time, time + 1 / 60].map((t) => { const { distance, route } = at(i, t); return { distance, ...route.at(distance) }; });
        expect(b.distance).toBeGreaterThan(a.distance);
        expect(Math.abs(Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)))).toBeLessThan(0.06);
      }
    });
  });
});
