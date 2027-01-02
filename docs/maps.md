# Points on the map

## Where a point comes from

| `geoSource` | Source | Shown as |
|---|---|---|
| `PIN` | The employer put a pin on the map for this job | Exact; rounded for a private person |
| `COMPANY` | The company's own point, after the employer said that the work is there | Exact; rounded for a private person |
| `PLACE` | The centre of the village, town or district (Wikidata) | "≈" |

The job form asks "where should the job be on the map?" and offers the village's centre, a new pin and, when there is one, the company's point. Changing the village takes the pin away, because it was about the other village.

## The job map (`/map`)

- `src/lib/map/areas.ts` and `jobs.ts` decide what is searched, grouped and written on the pins; `job-canvas.ts` draws it. The mobile app has the same rules in `apps/mobile/src/map/areas.ts`.
- A job whose place is not exact has "≈" and a broken line on its pin, a circle of 1 km, and a sentence on its card.
- One map is made when `/map` is opened. Filters, searches and the change between light and dark keep it.
- The visitor's position is asked for after an explanation, rounded to about 100 m and kept in the open page only. With a map, the distances are worked out in the browser, and the searched rectangle is on a coarse grid because addresses are logged. Without a map the position goes to `GET /api/v1/jobs` in the `X-Position` header. OpenFreeMap can tell which area the map shows.

## The map of workers (`/map/workers`)

- It shows the people of the directory (`/workers`), with the same filters: only visible profiles. A pin has the profession, a card adds the place and a link to the profile. Names are not sent to this page.
- A profile has no address, so the point is the centre of the village or town, else of the district.
- `getWorkerPins` in `src/lib/worker-directory.ts` reads at most 300 people at once; moving the map searches nothing. `src/lib/map/workers.ts` groups them, and `job-canvas.ts` draws them too.

## The library and the tiles

[MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) draws all maps of the website, with the tiles of [OpenFreeMap](https://openfreemap.org): free, without a key, an account or a limit, and so without a setting. Checked on 28 December 2026.

- `src/lib/map/maplibre.ts` has what every map needs: the light and dark styles, local names, the page's scrolling and what counts as broken. `job-canvas.ts` is the job map, `pin-map.ts` the small maps with one pin.
- The library is about 270 kB, and its worker 145 kB, when compressed. Both are loaded only when a map opens.
- OpenFreeMap asks for its name, OpenMapTiles and OpenStreetMap to be shown. The line is in the corner of every map and must stay readable.
- There is no promise that the service is always up. When the style or the list of tiles does not load, or the browser has no WebGL, `/map` shows the list, a company page only the address, and the form asks for another choice. A single missing tile changes nothing.
- The browser asks OpenFreeMap directly. What it can see is in the [privacy policy](../apps/web/src/i18n/legal/az.ts); theirs is at <https://openfreemap.org/privacy/>.
- "Open in Google Maps" is only a link (`src/lib/maps-link.ts`) and needs no key.

There is no address search: the map starts at the chosen village, and the employer puts the pin. So a point is always the employer's own information. The mobile app uses the same map on Android and Apple's on iPhones (`apps/mobile/README.md`).
