import type { JobPin } from "@baito/contracts";

import { azerbaijan, contains, fitRegion, groupPins, isOnePlace, nearbyRegion, nearestPlace, needsSearch, regionOf, toBounds, toSearchBounds } from "@/map/areas";

const screen = { width: 390, height: 780 };
const pin = (id: string, latitude: number, longitude: number): JobPin => ({
  id,
  title: id,
  employmentType: "ONE_DAY",
  category: "other",
  company: { id: "company", name: "Şirkət", logo: null, isPrivatePerson: false },
  place: { district: "zaqatala", locationId: 1, name: "Zaqatala şəhəri" },
  position: { latitude, longitude, approximate: false },
  pay: { min: 40, max: null, period: "JOB" },
});

describe("the searched area", () => {
  it("covers what is visible", () => {
    for (const region of [azerbaijan, nearbyRegion({ latitude: 41.6348, longitude: 46.6433 })]) {
      expect(contains(toSearchBounds(region), toBounds(region))).toBe(true);
    }
  });

  it("does not tell where in it the user is", () => {
    const searched = new Set<string>();
    // A walk of 11 km, asking every 110 m
    for (let step = 0; step < 100; step++) {
      const place = { latitude: 41.6 + step / 1000, longitude: 46.6433 };
      const bounds = toSearchBounds(nearbyRegion(place));
      expect(contains(bounds, toBounds(nearbyRegion(place)))).toBe(true);
      searched.add(JSON.stringify(bounds));
    }
    expect(searched.size).toBeLessThanOrEqual(4);
  });

  it("is as tall as the screen", () => {
    const asked = nearbyRegion({ latitude: 41.63, longitude: 46.64 });
    const shown = fitRegion(asked, screen);
    expect(shown.longitudeDelta).toBe(asked.longitudeDelta);
    expect(shown.latitudeDelta / asked.latitudeDelta).toBeCloseTo(1.49, 1);
    expect(contains(toSearchBounds(shown), toBounds(shown))).toBe(true);
  });

  it("is searched again after moving away, or closer when there was too much", () => {
    const start = nearbyRegion({ latitude: 41.63, longitude: 46.64 });
    const searched = toSearchBounds(start);
    expect(needsSearch(searched, toBounds(start), false)).toBe(false);
    expect(needsSearch(searched, toBounds({ ...start, latitude: 41.8 }), false)).toBe(true);
    const closer = toBounds({ ...start, latitudeDelta: 0.02, longitudeDelta: 0.02 });
    expect(needsSearch(searched, closer, false)).toBe(false);
    expect(needsSearch(searched, closer, true)).toBe(true);
  });
});

it("is not searched again while the map stays in what was searched, and always once it leaves it", () => {
  const street = { latitude: 41.6316, longitude: 46.6448, latitudeDelta: 0.02, longitudeDelta: 0.012 };
  const northward = (searched: ReturnType<typeof toSearchBounds>) => {
    let metres = 0;
    while (!needsSearch(searched, toBounds({ ...street, latitude: street.latitude + metres / 111_000 }), false)) metres += 50;
    return metres;
  };
  // The grid adds up to about 1 km around a view of a few streets
  expect(northward(toSearchBounds(street))).toBeLessThanOrEqual(1150);
  // After zooming in, the wider area that was searched before still counts
  expect(northward(toSearchBounds(nearbyRegion(street)))).toBeGreaterThan(3000);
});

it("finds the district a pin is near", () => {
  const places = [
    { slug: "sheki", center: { latitude: 41.1919, longitude: 47.1706 } },
    { slug: "unknown", center: null },
    { slug: "qax", center: { latitude: 41.4182, longitude: 46.9204 } },
  ];
  expect(nearestPlace({ latitude: 41.4, longitude: 46.95 }, places)?.slug).toBe("qax");
  expect(nearestPlace({ latitude: 41.4, longitude: 46.95 }, [])).toBeNull();
});

describe("pins", () => {
  const pins = [pin("a", 41.63, 46.64), pin("b", 41.631, 46.641), pin("c", 41.2, 47.17)];

  it("are joined while they would cover each other, and parted closer up", () => {
    const far = groupPins(pins, azerbaijan, screen);
    expect(far.map((group) => group.pins.map(({ id }) => id))).toEqual([["a", "b"], ["c"]]);
    const close = { latitude: 41.63, longitude: 46.64, latitudeDelta: 0.004, longitudeDelta: 0.002 };
    expect(groupPins(pins, close, screen)).toHaveLength(3);
  });

  it("never hide the chosen one", () => {
    const groups = groupPins(pins, azerbaijan, screen, "b");
    expect(groups.map((group) => group.pins.map(({ id }) => id))).toEqual([["a"], ["b"], ["c"]]);
  });

  it("of one village cannot be parted by zooming", () => {
    expect(isOnePlace([pin("a", 41.19, 47.17), pin("b", 41.19, 47.17)])).toBe(true);
    expect(isOnePlace(pins)).toBe(false);
  });

  it("all fit into the region made for them", () => {
    const visible = toBounds(regionOf(pins.map(({ position }) => position)));
    for (const { position } of pins) {
      expect(position.latitude).toBeLessThan(visible.north);
      expect(position.latitude).toBeGreaterThan(visible.south);
    }
  });
});
