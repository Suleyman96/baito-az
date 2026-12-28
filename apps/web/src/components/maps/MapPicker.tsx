"use client";

import { MapPin, MapPinPlus, Plus, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import type { Point } from "@/lib/geo";
import type { MapControlTexts } from "@/lib/map/canvas";
import { buttonClass, dangerHover, noticeClass } from "../ui";
import { usePinMap } from "./usePinMap";

type Texts = {
  mapLabel: string;
  mapHint: string;
  clearLocation: string;
  mapUnavailable: string;
  locationSet: string;
  centre: string;
  keyboard: string;
  controls: MapControlTexts;
};
/** An area to show while there is no pin */
export type MapArea = Point & { name: string; zoom: number };

/** Middle of the four districts the site started in (Zaqatala, Balakən, Qax, Şəki) */
const REGION = { latitude: 41.45, longitude: 46.85, zoom: 8 };
const PIN_ZOOM = 14;

/**
 * The user puts a pin on the map: clicks the map, drags the pin or, with the keyboard, moves the map and puts the pin
 * in its middle. The point goes into hidden latitude/longitude inputs. If the map cannot open, it says so.
 */
export function MapPicker({
  latitude,
  longitude,
  area,
  onPoint,
  texts,
  describedBy,
}: {
  latitude: string;
  longitude: string;
  area?: MapArea;
  onPoint?: (point: { latitude: string; longitude: string } | null) => void;
  texts: Texts;
  /** Id of the point's error message */
  describedBy?: string;
}) {
  const id = useId();
  const [point, setPoint] = useState<Point | null>(latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : null);
  const { box, map, failed } = usePinMap("", () => ({
    middle: point ?? area ?? REGION,
    zoom: point ? PIN_ZOOM : (area ?? REGION).zoom,
    mark: point && "pin",
    label: texts.controls.map,
    texts: texts.controls,
    onPin: (next) => place(next),
  }));

  // Rounded to ~1 m; more digits add nothing
  const round = (n: number) => String(Math.round(n * 1e6) / 1e6);

  function place(next: Point) {
    map?.setPin(next);
    setPoint(next);
    onPoint?.({ latitude: round(next.latitude), longitude: round(next.longitude) });
  }

  const showArea = useEffectEvent(() => {
    if (area && !point) map?.show(area, area.zoom);
  });

  // Another village was picked in the form, perhaps while the map was loading
  useEffect(() => showArea(), [map, area?.latitude, area?.longitude]);

  function clear() {
    map?.setPin(null);
    setPoint(null);
    onPoint?.(null);
  }

  return (
    <div role="group" aria-label={texts.mapLabel} aria-describedby={describedBy} className="space-y-2.5">
      <span className="block text-label">{texts.mapLabel}</span>
      <input type="hidden" name="latitude" value={point ? round(point.latitude) : ""} />
      <input type="hidden" name="longitude" value={point ? round(point.longitude) : ""} />
      {failed ? (
        <p className={noticeClass.info}>{texts.mapUnavailable}</p>
      ) : (
        <>
          <p className="text-small text-muted">{texts.mapHint}</p>
          <div className="relative">
            <div ref={box} className="h-[min(20rem,70dvh)] w-full overflow-hidden rounded-card border border-line-strong bg-surface-2" />
            <Plus className="pointer-events-none absolute left-1/2 top-1/2 size-6 -translate-1/2 text-foreground" aria-hidden />
            {area && <span className="pointer-events-none absolute left-3 top-3 max-w-[70%] truncate rounded-small bg-surface px-3 py-1.5 text-small font-bold">{area.name}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => map && place(map.middle())} aria-describedby={`${id}-keyboard`} className={buttonClass.secondary}>
              <MapPinPlus className="size-4" aria-hidden />
              {texts.centre}
            </button>
            {point && (
              <button type="button" onClick={clear} className={`${buttonClass.secondary} ${dangerHover}`}>
                <X className="size-4" aria-hidden />
                {texts.clearLocation}
              </button>
            )}
          </div>
          <p id={`${id}-keyboard`} className="text-small text-muted">
            {texts.keyboard}
          </p>
        </>
      )}
      <div role="status" data-field-status className="space-y-1 text-small font-semibold empty:hidden">
        {point && (
          <p className="flex items-center gap-1.5 text-brand-strong">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {texts.locationSet}: {round(point.latitude)}, {round(point.longitude)}
          </p>
        )}
      </div>
    </div>
  );
}
