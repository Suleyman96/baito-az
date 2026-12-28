import type { Locator, Page, Route } from "@playwright/test";
import sharp from "sharp";

export const TILES = "https://tiles.openfreemap.org";

const source = { tiles: [`${TILES}/planet/test/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a>', tilejson: "3.0.0" };
const style = (background: string) => ({
  version: 8,
  sources: { openmaptiles: { type: "vector", url: `${TILES}/planet` } },
  layers: [
    { id: "background", type: "background", paint: { "background-color": background } },
    { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water" },
  ],
});

/**
 * Stands in for OpenFreeMap, whose address does not exist in the tests: an empty map, white or black. Its tiles are
 * missing, which a map must bear. The library itself is the real one.
 */
export async function serveMap(page: Page, { source: withSource = true } = {}) {
  const json = (body: object) => (route: Route) => route.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } });
  const missing = (route: Route) => route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } });
  await page.route(`${TILES}/**`, missing);
  await page.route(`${TILES}/styles/liberty`, json(style("#ffffff")));
  await page.route(`${TILES}/styles/dark`, json(style("#000000")));
  if (withSource) await page.route(`${TILES}/planet`, json(source));
}

/** The color of the map below the middle of an element, clear of a pin and its shadow, as [red, green, blue] */
export async function colorBelow(page: Page, element: Locator) {
  const { x, y, width, height } = (await element.boundingBox())!;
  const clip = { x: Math.round(x + width / 2), y: Math.round(y + height / 2 + 50), width: 1, height: 1 };
  return [...(await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer())].slice(0, 3);
}
export const WHITE = [255, 255, 255];
