import type { JobPin } from "@baito/contracts";
import type { Point } from "@/lib/geo";

// Which part of the map is shown and searched, and which pins are joined. No map service here, so it is unit-tested.
// The app has the same rules in apps/mobile/src/map/areas.ts

/** The visible part of a map: its centre and how many degrees it shows */
export type Region = Point & { latitudeDelta: number; longitudeDelta: number };
/** The size of the map on the screen, in pixels */
export type MapSize = { width: number; height: number };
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

/** What the rules below need of a job */
type Pin = Pick<JobPin, "id" | "position">;

export type PinGroup<P extends Pin = JobPin> = Point & { id: string; pins: P[] };

/** The room a pin with its pay takes on the screen, in pixels */
const pinRoom = { width: 76, height: 40 };

/**
 * Joins pins that would cover each other. The first pin of a group keeps its place on the map, so groups do not
 * wander while the map moves; `first` is the chosen pin, which is never hidden in a group.
 */
export function groupPins<P extends Pin>(pins: P[], region: Region, mapSize: MapSize, first?: string | null, room = pinRoom): PinGroup<P>[] {
  const roomLatitude = (region.latitudeDelta / Math.max(1, mapSize.height)) * room.height;
  const roomLongitude = (region.longitudeDelta / Math.max(1, mapSize.width)) * room.width;
  const groups: PinGroup<P>[] = [];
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

/** Jobs of one village share its middle, so no zoom can part them */
export function isOnePlace(pins: Pin[]): boolean {
  const { north, south, east, west } = extent(pins.map(({ position }) => position));
  return Math.max(north - south, east - west) < closestDelta / 10;
}
