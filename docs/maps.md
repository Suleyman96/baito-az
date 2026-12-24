# Points on the map

## Where a point comes from

| `geoSource` | Source | Shown as |
|---|---|---|
| `PIN` | The employer put a pin on the map for this job | Exact; rounded for a private person |
| `COMPANY` | The company's own point, after the employer said that the work is there | Exact; rounded for a private person |
| `PLACE` | The centre of the village, town or district (Wikidata) | "≈" |

The job form asks "where should the job be on the map?" and offers only what is possible: the company's point when there is one, a new pin when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set. Without either it says that the village's centre is used. Changing the village takes the pin away, because it was about the other village.

## The job map (`/map`)

- `src/lib/map/areas.ts` and `jobs.ts` decide what is searched, grouped and written on the pins; `google-canvas.ts` is the only file that talks to Google. The iPhone app has the same rules in `apps/mobile/src/map/areas.ts`.
- A job whose place is not exact has "≈" and a broken line on its pin, a circle of 1 km, and a sentence on its card.
- Google counts every new map. One is made when `/map` is opened, and again when the visitor changes between light and dark; filters and searches keep it.
- The visitor's position is asked for after an explanation, rounded to about 100 m and kept in the open page only. With a map, the distances are worked out in the browser, and the searched rectangle is on a coarse grid because addresses are logged. Without a map the position goes to `GET /api/v1/jobs` in the `X-Position` header. Google can tell which area the map shows.

## The key

`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is part of the page, so everyone can read it. Its restrictions are what protects it:

- Enable **Maps JavaScript API** (all maps) and **Geocoding API** (the address search in `MapPicker`), and restrict the key to these two.
- Application restriction "Websites": the site's addresses, such as `https://baito.work` and `https://*.baito.work`. Use another key with `http://localhost:3000` for development.
- Create a Map ID (type JavaScript, vector or raster) for `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`; without one, Google's `DEMO_MAP_ID` is used, which is meant for development.
- Set a daily limit for both services and a budget alert.

## The address search never sets a point

Checked on 24 December 2026, for customers with a billing address outside the European Economic Area ([other terms](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms) apply inside it):

- [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), section 6.3: a latitude and longitude from the Geocoding API may be kept for 30 days. Keeping them longer is allowed only for the user who asked, not for showing them to other users.
- Section 6.2: Geocoding results must not be used with a map that is not Google's. The iPhone app shows jobs on Apple's map.
- [Platform terms](https://cloud.google.com/maps-platform/terms), section 3.2.3: no caching beyond that, no content made from Google's, no use of its services with or near another map.

So the search in `MapPicker` only moves the map. The user then puts the pin, by clicking the map, dragging the pin or moving the map and pressing "Put the pin in the middle of the map". That button refuses the exact point that the search found.

**Not settled by the terms:** they do not mention a point that a user clicks on a Google map. We treat it as the employer's own information about their workplace. Ask Google or a lawyer before launch if this must be certain, together with the use of Google's map on the website and Apple's in the app.

## Points saved before this change

The search used to set the company's point, and nothing in the database tells such a point from a clicked one. The search never worked without a key, so a database that never ran with one has none. Check before the first launch with a key:

```sql
SELECT count(*) FROM "Company" WHERE latitude IS NOT NULL;
```

If a database did run with a key, remove these points and ask the companies to put their pin again. Saving the company form without a point does it, and moves the company's jobs to their village's centre.
