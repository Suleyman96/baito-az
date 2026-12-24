import { describe, expect, it } from "vitest";
import { approximatePoint, boundingBox, distanceKm, NO_POSITION, pickJobPosition, storedPoint, type Point } from "../geo";

const baku = { latitude: 40.4093, longitude: 49.8671 };
const ganja = { latitude: 40.6828, longitude: 46.3606 };
const pin = { latitude: 41.63172, longitude: 46.64289 };
const village = { latitude: 41.65, longitude: 46.61 };
const district = { latitude: 41.63, longitude: 46.64 };
const empty = { latitude: null, longitude: null };

describe("approximatePoint", () => {
  it("keeps 2 decimals and does not move a rounded point again", () => {
    expect(approximatePoint(pin)).toEqual({ latitude: 41.63, longitude: 46.64 });
    expect(approximatePoint(approximatePoint(pin))).toEqual(approximatePoint(pin));
  });

  it("moves a point less than 0.75 km", () => {
    for (let i = 0; i < 200; i++) {
      const point = { latitude: 38.4 + i * 0.01737, longitude: 44.8 + i * 0.02931 };
      expect(distanceKm(point, approximatePoint(point))).toBeLessThan(0.75);
    }
  });
});

describe("storedPoint", () => {
  it("rounds a private person's point and keeps a company's exact", () => {
    expect(storedPoint(pin, true)).toEqual({ latitude: 41.63, longitude: 46.64 });
    expect(storedPoint(pin, false)).toEqual(pin);
  });

  it("gives values the database accepts as rounded: at most 2 decimals", () => {
    for (let i = -18000; i <= 18000; i += 7) {
      const { latitude, longitude } = storedPoint({ latitude: i / 200.3, longitude: i / 100.7 }, true);
      expect(`${latitude} ${longitude}`).toMatch(/^-?\d+(\.\d{1,2})? -?\d+(\.\d{1,2})?$/);
    }
  });
});

describe("pickJobPosition", () => {
  const all = { pin, company: baku, workIsAtCompany: true, village, district };

  it("follows the order: pin, company, village, district, nothing", () => {
    const company = { privatePerson: false };
    expect(pickJobPosition({ ...company, ...all })).toEqual({ ...pin, geoSource: "PIN", geoExact: true });
    expect(pickJobPosition({ ...company, ...all, pin: null })).toEqual({ ...baku, geoSource: "COMPANY", geoExact: true });
    expect(pickJobPosition({ ...company, village, district })).toEqual({ ...village, geoSource: "PLACE", geoExact: false });
    expect(pickJobPosition({ ...company, village: empty, district })).toEqual({ ...district, geoSource: "PLACE", geoExact: false });
    expect(pickJobPosition({ ...company, village: empty, district: empty })).toEqual(NO_POSITION);
  });

  it("uses the company's point only when the employer confirmed it", () => {
    expect(pickJobPosition({ privatePerson: false, company: baku, village })).toMatchObject({ geoSource: "PLACE" });
  });

  it("never returns a private person's exact point", () => {
    expect(pickJobPosition({ privatePerson: true, ...all })).toEqual({ latitude: 41.63, longitude: 46.64, geoSource: "PIN", geoExact: false });
    expect(pickJobPosition({ privatePerson: true, ...all, pin: null })).toEqual({ latitude: 40.41, longitude: 49.87, geoSource: "COMPANY", geoExact: false });
  });

  it("skips incomplete and impossible points", () => {
    for (const bad of [{ latitude: 41, longitude: null }, { latitude: 91, longitude: 46 }, { latitude: 41, longitude: 181 }, { latitude: NaN, longitude: 46 }]) {
      expect(pickJobPosition({ privatePerson: false, pin: bad, district })).toMatchObject({ geoSource: "PLACE" });
    }
  });

  it("accepts zero as a coordinate", () => {
    expect(pickJobPosition({ privatePerson: false, pin: { latitude: 0, longitude: 0 } })).toMatchObject({ geoSource: "PIN", latitude: 0 });
  });
});

describe("distanceKm", () => {
  it("measures known distances", () => {
    expect(distanceKm(baku, baku)).toBe(0);
    // One degree of latitude
    expect(distanceKm({ latitude: 40, longitude: 48 }, { latitude: 41, longitude: 48 })).toBeCloseTo(111.19, 1);
    expect(distanceKm(baku, ganja)).toBeGreaterThan(290);
    expect(distanceKm(baku, ganja)).toBeLessThan(305);
    expect(distanceKm(baku, ganja)).toBeCloseTo(distanceKm(ganja, baku), 9);
  });
});

describe("boundingBox", () => {
  const inside = (p: Point, box: ReturnType<typeof boundingBox>) =>
    p.latitude >= box.minLatitude && p.latitude <= box.maxLatitude && p.longitude >= box.minLongitude && p.longitude <= box.maxLongitude;

  it("holds every point within the radius and stays tight", () => {
    const box = boundingBox(baku, 25);
    for (let lat = -0.4; lat <= 0.4; lat += 0.01) {
      for (let lng = -0.5; lng <= 0.5; lng += 0.01) {
        const point = { latitude: baku.latitude + lat, longitude: baku.longitude + lng };
        if (distanceKm(baku, point) <= 25) expect(inside(point, box)).toBe(true);
      }
    }
    expect(distanceKm(baku, { ...baku, latitude: box.maxLatitude })).toBeCloseTo(25, 6);
    expect(distanceKm(baku, { ...baku, longitude: box.maxLongitude })).toBeLessThan(25.01);
  });

  it("covers all longitudes at a pole", () => {
    expect(boundingBox({ latitude: 89.99, longitude: 10 }, 25)).toMatchObject({ maxLatitude: 90, minLongitude: -180, maxLongitude: 180 });
  });
});
