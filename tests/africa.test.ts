import { describe, expect, it } from "vitest";
import { contains, countries, countryAt, unlabelledAreas } from "@/components/baobab/africa";

describe("the canopy map", () => {
  it("has 54 countries, each reachable at its own centre or leaves", () => {
    expect(new Set(countries.map(({ id }) => id)).size).toBe(54);
    for (const country of countries.filter(({ area }) => area < 3)) {
      expect(countryAt(country.center[0], country.center[1])?.name).toBe(country.name);
    }
  });

  it.each([
    ["Tanzania", 39.2, -6.8],
    ["Kenya", 36.8, -1.3],
    ["DR Congo", 15.4, -4.4],
    ["Lesotho", 28.2, -29.6],
    ["South Africa", 24, -31],
    ["Gambia", -15.6, 13.4],
    ["Morocco", -6.8, 33.9],
    ["Somalia", 45.3, 2.1],
  ])("finds %s", (name, lon, lat) => {
    expect(countryAt(lon, lat)?.name).toBe(name);
  });

  it("gives the two disputed areas leaves but no name", () => {
    for (const [lon, lat] of [
      [-13, 25],
      [45.5, 9.5],
    ]) {
      expect(countryAt(lon, lat)).toBeUndefined();
      expect(unlabelledAreas.some((area) => contains(area, lon, lat))).toBe(true);
    }
  });

  it("ignores the sea", () => {
    expect(countryAt(0, -15)).toBeUndefined();
  });
});
