import data from "./africa.json";

// Borders from Natural Earth 1:50m (public domain), simplified. Two disputed
// areas, Western Sahara and Somaliland, are drawn as leaves only: no name and
// nothing to tap. That was the club's decision; do not label them here.

type Shape = { area: number; center: number[]; polygons: number[][][] };
export type Country = Shape & { id: string; name: string };

export const countries: Country[] = data.countries;
export const unlabelledAreas: Shape[] = data.unlabelled;

/** Rings are flat lists of longitude and latitude in hundredths of a degree. */
function insideRing(ring: number[], lon: number, lat: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (ay > lat !== by > lat && lon < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export const contains = (shape: Shape, lon: number, lat: number) =>
  shape.polygons.some((rings) => rings.filter((ring) => insideRing(ring, lon * 100, lat * 100)).length % 2 === 1);

/** Small countries win within a finger's width, so they can be tapped too. */
export function countryAt(lon: number, lat: number) {
  const near = countries
    .filter(({ area }) => area < 3)
    .map((country) => ({ country, distance: Math.hypot(country.center[0] - lon, country.center[1] - lat) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (near.distance < 1.3) return near.country;
  return countries.find((country) => contains(country, lon, lat));
}
