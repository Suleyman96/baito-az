import type { JobPin, Position } from "@baito/contracts";

export type Point = { latitude: number; longitude: number };
/** The visible part of a map: its centre and how many degrees it shows */
export type Region = Point & { latitudeDelta: number; longitudeDelta: number };
/** The rectangle of a map search */
export type Bounds = { north: number; south: number; east: number; west: number };

export const azerbaijan: Region = { latitude: 40.3, longitude: 47.7, latitudeDelta: 4.6, longitudeDelta: 6.4 };

/** A town with what is around it */
export const districtRegion = (center: Point): Region => ({ ...center, latitudeDelta: 0.3, longitudeDelta: 0.3 });
/** What can be reached on foot or by a short ride */
export const nearbyRegion = (center: Point): Region => ({ ...center, latitudeDelta: 0.09, longitudeDelta: 0.09 });

export const toBounds = ({ latitude, longitude, latitudeDelta, longitudeDelta }: Region): Bounds => ({
  north: latitude + latitudeDelta / 2,
  south: latitude - latitudeDelta / 2,
  east: longitude + longitudeDelta / 2,
  west: longitude - longitudeDelta / 2,
});

/** How tall the map draws a latitude: more, the farther it is from the equator (Web Mercator) */
const drawnHeight = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));

/** Where on the visible map a point is, from 0 (left, top) to 1 (right, bottom), or null outside it */
export function placeOnMap({ latitude, longitude }: Point, region: Region): { x: number; y: number } | null {
  const { north, south, east, west } = toBounds(region);
  if (latitude > north || latitude < south || longitude > east || longitude < west) return null;
  return {
    x: (longitude - west) / (east - west),
    y: (drawnHeight(north) - drawnHeight(latitude)) / (drawnHeight(north) - drawnHeight(south)),
  };
}

/** What a screen of this size shows when it is asked for a region: all of it, and more on its longer side */
export function fitRegion(region: Region, { width, height }: { width: number; height: number }): Region {
  // A degree of longitude is shorter than one of latitude, the more so farther north
  const squareness = Math.cos((region.latitude * Math.PI) / 180) * (height / width);
  return {
    ...region,
    latitudeDelta: Math.max(region.latitudeDelta, region.longitudeDelta * squareness),
    longitudeDelta: Math.max(region.longitudeDelta, region.latitudeDelta / squareness),
  };
}

/** About 1 km */
const smallestStep = 0.01;
const limit = (value: number, most: number) => Math.min(most, Math.max(-most, Number(value.toFixed(2))));

/**
 * The rectangle to search for a visible region: somewhat larger, starting on a coarse grid. The sides are part of a
 * web address, which servers log, and the middle of a map that shows the user is where the user is. Its size is
 * always the same for one zoom, so the address tells only the square of the grid, several kilometres wide. It also
 * gives neighbouring views the same address, and so one saved answer.
 */
export function toSearchBounds(region: Region): Bounds {
  const { south, west } = toBounds(region);
  const span = Math.max(region.latitudeDelta, region.longitudeDelta);
  const step = smallestStep * 2 ** Math.max(0, Math.ceil(Math.log2(span / 4 / smallestStep)));
  const start = (value: number) => Math.floor(value / step) * step;
  const length = (delta: number) => (Math.ceil(delta / step) + 1) * step;
  return {
    north: limit(start(south) + length(region.latitudeDelta), 90),
    south: limit(start(south), 90),
    east: limit(start(west) + length(region.longitudeDelta), 180),
    west: limit(start(west), 180),
  };
}

export const contains = (outer: Bounds, inner: Bounds) =>
  outer.north >= inner.north && outer.south <= inner.south && outer.east >= inner.east && outer.west <= inner.west;

const height = ({ north, south }: Bounds) => north - south;

/** The map shows something that was not searched, or a search that found too much is worth repeating closer up */
export function needsSearch(searched: Bounds, visible: Bounds, truncated: boolean): boolean {
  return !contains(searched, visible) || (truncated && height(visible) < height(searched) / 3);
}

function extent(points: Point[]): Bounds {
  const latitudes = points.map(({ latitude }) => latitude);
  const longitudes = points.map(({ longitude }) => longitude);
  return {
    north: Math.max(...latitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    west: Math.min(...longitudes),
  };
}

/** The closest useful view: a few streets */
const closestDelta = 0.01;

/** The region that shows all these points with a margin */
export function regionOf(points: Point[]): Region {
  const { north, south, east, west } = extent(points);
  return {
    latitude: (north + south) / 2,
    longitude: (east + west) / 2,
    latitudeDelta: Math.max((north - south) * 1.6, closestDelta),
    longitudeDelta: Math.max((east - west) * 1.6, closestDelta),
  };
}

/** The one of these places that is closest to a point */
export function nearestPlace<Place extends { center: Point | null }>({ latitude, longitude }: Point, places: Place[]): Place | null {
  const narrowing = Math.cos((latitude * Math.PI) / 180);
  const distance = ({ center }: Place) =>
    center ? Math.hypot(center.latitude - latitude, (center.longitude - longitude) * narrowing) : Infinity;
  return places.reduce<Place | null>((best, place) => (best && distance(best) <= distance(place) ? best : place), null);
}

/** What the map needs of a pin: a job, or someone who looks for work */
type Pin = { id: string; position: Position };
export type PinGroup<Item extends Pin = JobPin> = Point & { id: string; pins: Item[] };

/** The room a pin with its pay takes on the screen */
export const payPinRoom = { width: 76, height: 40 };

/**
 * Joins pins that would cover each other. The first pin of a group keeps its place on the map, so groups do not
 * wander while the map moves; `first` is the chosen pin, which is never hidden in a group.
 */
export function groupPins<Item extends Pin>(
  pins: Item[],
  region: Region,
  mapSize: { width: number; height: number },
  first?: string | null,
  pinRoom = payPinRoom,
): PinGroup<Item>[] {
  const roomLatitude = (region.latitudeDelta / Math.max(1, mapSize.height)) * pinRoom.height;
  const roomLongitude = (region.longitudeDelta / Math.max(1, mapSize.width)) * pinRoom.width;
  const groups: PinGroup<Item>[] = [];
  for (const pin of pins) {
    const { latitude, longitude } = pin.position;
    const near =
      pin.id !== first &&
      groups.find(
        (group) =>
          group.id !== first &&
          Math.abs(group.latitude - latitude) < roomLatitude &&
          Math.abs(group.longitude - longitude) < roomLongitude,
      );
    if (near) near.pins.push(pin);
    else groups.push({ id: pin.id, latitude, longitude, pins: [pin] });
  }
  return groups;
}

/** Pins of one village share its middle, so no zoom can part them */
export function isOnePlace(pins: Pin[]): boolean {
  const { north, south, east, west } = extent(pins.map(({ position }) => position));
  return Math.max(north - south, east - west) < closestDelta / 10;
}
