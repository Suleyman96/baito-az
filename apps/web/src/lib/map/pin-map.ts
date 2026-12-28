import { Marker } from "maplibre-gl";
import type { Point } from "@/lib/geo";
import type { MapControlTexts } from "./canvas";
import { drawAreas, openMap, toLngLat } from "./maplibre";

export type PinMap = {
  /** Puts the pin there, or takes it away */
  setPin: (point: Point | null) => void;
  show: (middle: Point, zoom: number) => void;
  middle: () => Point;
  destroy: () => void;
};

export type PinMapOptions = {
  middle: Point;
  zoom: number;
  /** An approximate place gets a circle and never a pin */
  mark: "pin" | "area" | null;
  texts: MapControlTexts;
  label: string;
  /** With it the visitor puts the pin: a click on the map, or dragging the pin */
  onPin?: (point: Point) => void;
};

/** A small map with one pin, to look at or to put it */
export async function createPinMap(element: HTMLElement, { middle, zoom, mark, texts, label, onPin }: PinMapOptions, onBroken: () => void): Promise<PinMap> {
  const { map, destroy } = await openMap(element, { center: toLngLat(middle), zoom, texts, label, zoomButtons: !!onPin, leaveRoomToScroll: onPin ? "short" : "always", onBroken });
  const marker = new Marker({ color: "var(--token-action-primary)", draggable: !!onPin });
  const toPoint = ({ lat, lng }: { lat: number; lng: number }): Point => ({ latitude: lat, longitude: lng });

  if (mark === "pin") marker.setLngLat(toLngLat(middle)).addTo(map);
  if (mark === "area") drawAreas(map, [middle]);
  if (onPin) {
    marker.on("dragend", () => onPin(toPoint(marker.getLngLat())));
    map.on("click", ({ lngLat, originalEvent }) => {
      if (!marker.getElement().contains(originalEvent.target as Node)) onPin(toPoint(lngLat));
    });
  }

  return {
    setPin: (point) => void (point ? marker.setLngLat(toLngLat(point)).addTo(map) : marker.remove()),
    show: (next, nextZoom) => void map.jumpTo({ center: toLngLat(next), zoom: nextZoom }),
    middle: () => toPoint(map.getCenter()),
    destroy,
  };
}
