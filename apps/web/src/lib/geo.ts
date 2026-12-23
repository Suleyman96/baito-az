// Points on the map: where a job is shown, and how far it is. No database here, so it is unit-tested

export type Point = { latitude: number; longitude: number };
export type GeoSource = "PIN" | "COMPANY" | "PLACE";

/** The four position fields of a job: all set, or no point at all. */
export type JobPosition =
  | { latitude: number; longitude: number; geoSource: GeoSource; geoExact: boolean }
  | { latitude: null; longitude: null; geoSource: null; geoExact: false };

type MaybePoint = { latitude: number | null; longitude: number | null } | null | undefined;

const EARTH_RADIUS_KM = 6371;
/** 2 decimals: a grid of about 1.1 km by 0.85 km in Azerbaijan. The database refuses finer approximate points */
const APPROXIMATE_DECIMALS = 2;

export const NO_POSITION: JobPosition = { latitude: null, longitude: null, geoSource: null, geoExact: false };

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (radians: number) => (radians * 180) / Math.PI;

/** The point if it is complete and valid, otherwise null. */
function validPoint(point: MaybePoint): Point | null {
  if (!point || point.latitude === null || point.longitude === null) return null;
  const { latitude, longitude } = point;
  // Written so that NaN fails too
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

/** Moves a point to the nearest grid corner, up to about 0.7 km away, so it no longer shows a person's home. */
export function approximatePoint({ latitude, longitude }: Point): Point {
  const factor = 10 ** APPROXIMATE_DECIMALS;
  return { latitude: Math.round(latitude * factor) / factor, longitude: Math.round(longitude * factor) / factor };
}

/** The employer's own point as it may be stored: rounded for a private person, whose work may be at home. */
export function storedPoint(point: Point, privatePerson: boolean): Point {
  return privatePerson ? approximatePoint(point) : point;
}

/**
 * The position to save for a job: its own pin, else the company's point (only when the employer confirmed
 * the work is there), else the centre of the village or town, else of the district.
 * A private person's pin or company point is always rounded: the work may be at their home.
 */
export function pickJobPosition(input: {
  /** The employer is a private person (Company.nameKey is null) */
  privatePerson: boolean;
  pin?: MaybePoint;
  company?: MaybePoint;
  workIsAtCompany?: boolean;
  village?: MaybePoint;
  district?: MaybePoint;
}): JobPosition {
  const own = (point: Point, geoSource: GeoSource): JobPosition => ({
    ...storedPoint(point, input.privatePerson),
    geoSource,
    geoExact: !input.privatePerson,
  });

  const pin = validPoint(input.pin);
  if (pin) return own(pin, "PIN");
  const company = input.workIsAtCompany ? validPoint(input.company) : null;
  if (company) return own(company, "COMPANY");
  const place = validPoint(input.village) ?? validPoint(input.district);
  return place ? { ...place, geoSource: "PLACE", geoExact: false } : NO_POSITION;
}

/** Straight-line distance over the ground (haversine), in kilometres. */
export function distanceKm(from: Point, to: Point): number {
  const latitudeHalf = Math.sin(radians(to.latitude - from.latitude) / 2);
  const longitudeHalf = Math.sin(radians(to.longitude - from.longitude) / 2);
  const h = latitudeHalf ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * longitudeHalf ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type BoundingBox = { minLatitude: number; maxLatitude: number; minLongitude: number; maxLongitude: number };

/**
 * The smallest rectangle that holds every point within `radiusKm`, for the indexed search. Its corners are
 * farther away than the radius, so check distanceKm afterwards. Not for areas crossing the 180° meridian.
 */
export function boundingBox(center: Point, radiusKm: number): BoundingBox {
  const angle = radiusKm / EARTH_RADIUS_KM;
  const latitudeSpan = degrees(angle);
  const minLatitude = Math.max(-90, center.latitude - latitudeSpan);
  const maxLatitude = Math.min(90, center.latitude + latitudeSpan);
  // Around a pole every longitude is inside the radius
  if (minLatitude === -90 || maxLatitude === 90) return { minLatitude, maxLatitude, minLongitude: -180, maxLongitude: 180 };
  const longitudeSpan = degrees(Math.asin(Math.sin(angle) / Math.cos(radians(center.latitude))));
  return {
    minLatitude,
    maxLatitude,
    minLongitude: Math.max(-180, center.longitude - longitudeSpan),
    maxLongitude: Math.min(180, center.longitude + longitudeSpan),
  };
}
