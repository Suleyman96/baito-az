import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { groupPins, regionOf, type MapSize, type PinGroup, type Region } from "./areas";
import type { PinView } from "./canvas";

// How job seekers are written on the map. Only the profession and the place reach the browser: the map shows no names

export type WorkerMapTexts = Pick<Dictionary, "map" | "mapControls" | "workerMap">;

/** Someone of the public directory, at the centre of the village, town or district they live in */
export type WorkerPin = {
  /** The user's, as in /workers/{id} */
  id: string;
  /** In the page's language */
  profession: string;
  place: string;
  position: { latitude: number; longitude: number; approximate: true };
};

/** The most people on one map; the directory has the rest */
export const MAX_WORKER_PINS = 300;

/** Professions are longer than the pay on a job's pin */
const pinRoom = { width: 150, height: 40 };

export const groupWorkers = (pins: WorkerPin[], region: Region, size: MapSize) => groupPins(pins, region, size, null, pinRoom);

/** Everyone found, and for one village also what is around it */
export function workersRegion(pins: WorkerPin[]): Region {
  const region = regionOf(pins.map(({ position }) => position));
  return { ...region, latitudeDelta: Math.max(region.latitudeDelta, 0.3), longitudeDelta: Math.max(region.longitudeDelta, 0.3) };
}

/** "Ofisiant", or "Ofisiant +2" for three people in one place */
export function toWorkerPinViews(groups: PinGroup<WorkerPin>[], lit: string[], { map, workerMap }: WorkerMapTexts): PinView[] {
  return groups.map(({ id, latitude, longitude, pins }) => {
    const [first, ...others] = pins;
    const common = { id, latitude, longitude, chosen: pins.some((pin) => lit.includes(pin.id)) };
    if (others.length === 0) return { ...common, look: "approximate", text: first.profession, label: `${first.profession}, ${first.place}, ${map.approximatePlace}` };
    const professions = [...new Set(pins.map(({ profession }) => profession))];
    return {
      ...common,
      look: "group",
      text: `${first.profession} +${others.length}`,
      label: `${t(workerMap.group, { count: pins.length })}: ${professions.slice(0, 3).join(", ")}${professions.length > 3 ? "…" : ""}`,
    };
  });
}
