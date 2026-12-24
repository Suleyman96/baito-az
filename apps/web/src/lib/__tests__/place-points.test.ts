import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import regions from "../../../prisma/data/az-regions.json";
import points from "../../../prisma/data/place-points.json";
import { distanceKm } from "../geo";

type Entry = [latitude: number, longitude: number, item: string];
const districts = points.districts as unknown as Record<string, Entry>;
const places = points.places as unknown as Record<string, Entry>;
const toPoint = ([latitude, longitude]: Entry) => ({ latitude, longitude });
const official = regions.districts.flatMap(({ slug, locations }) => locations.map(({ code, name }) => ({ slug, code, name })));

describe("the points of districts and places", () => {
  it("cover every district, and list every place without a point", () => {
    expect(Object.keys(districts).sort()).toEqual(regions.districts.map(({ slug }) => slug).sort());
    const without = official.filter(({ code }) => !(code in places)).map(({ slug, name }) => `${slug} ${name}`);
    expect(points.unresolved.map(([slug, name]) => `${slug} ${name}`).sort()).toEqual(without.sort());
    expect(Object.keys(places).length + without.length).toBe(official.length);
  });

  it("are in Azerbaijan, near their district, and name their Wikidata item", () => {
    for (const entry of [...Object.values(districts), ...Object.values(places)]) {
      const [latitude, longitude, item] = entry;
      expect(latitude > 38.38 && latitude < 41.92 && longitude > 44.75 && longitude < 50.7).toBe(true);
      expect(item).toMatch(/^Q\d+$/);
    }
    const far = official.filter(({ slug, code }) => places[code] && distanceKm(toPoint(districts[slug]), toPoint(places[code])) > 75);
    expect(far).toEqual([]);
  });

  it("are what the migration saves", () => {
    const sql = readFileSync(new URL("../../../prisma/migrations/20261224130000_place_points/migration.sql", import.meta.url), "utf8");
    const saved = [...sql.matchAll(/^ {2}\('([^']+)', ([\d.]+), ([\d.]+)\),?$/gm)].map(([, key, latitude, longitude]) => [key, Number(latitude), Number(longitude)]);
    const listed = [...Object.entries(districts), ...Object.entries(places)].map(([key, [latitude, longitude]]) => [key, latitude, longitude]);
    // JavaScript moves keys that are numbers to the front, so the order says nothing
    expect(saved.sort()).toEqual(listed.sort());
  });
});
