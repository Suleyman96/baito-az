"use client";

import type { MapControlTexts } from "@/lib/map/canvas";
import { usePinMap } from "./usePinMap";

/** Map to look at, with the company's pin or only the area around an approximate point. Renders nothing if the map cannot open. */
export function MapView({ latitude, longitude, approximate, label, texts }: { latitude: number; longitude: number; approximate: boolean; label: string; texts: MapControlTexts }) {
  const { box, failed } = usePinMap(`${latitude} ${longitude} ${approximate}`, () => ({
    middle: { latitude, longitude },
    zoom: approximate ? 12 : 14,
    mark: approximate ? "area" : "pin",
    label,
    texts,
  }));

  if (failed) return null;
  return <div ref={box} className="h-56 w-full overflow-hidden rounded-card border border-line bg-surface-2" />;
}
