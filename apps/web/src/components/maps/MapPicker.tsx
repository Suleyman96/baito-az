"use client";

import { Crosshair, MapPin, MapPinPlus, Plus, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { createMap, geocode, MAPS_API_KEY } from "@/lib/google-maps";
import { buttonClass, dangerHover, inputClass, noticeClass } from "../ui";

type Texts = {
  mapLabel: string;
  mapHint: string;
  findOnMap: string;
  clearLocation: string;
  mapUnavailable: string;
  addressNotFound: string;
  locationSet: string;
  centre: string;
  keyboard: string;
  moved: string;
  moveFirst: string;
};
/** An area to show while there is no pin; `near` is added to what is searched */
export type MapArea = { name: string; near: string; latitude: number; longitude: number; zoom: number };

/**
 * The user puts a pin on Google Maps: clicks the map, drags the pin or, with the keyboard, moves the map and puts the
 * pin in its middle. The point goes into hidden latitude/longitude inputs. Without an API key, or if the map fails to
 * load, it says so.
 *
 * The address search only moves the map and never sets the point: Google's terms do not allow keeping a point found by
 * its Geocoding, or showing it on another company's map, as the iPhone app would (docs/maps.md).
 */
export function MapPicker({
  latitude,
  longitude,
  area,
  search,
  onPoint,
  texts,
  describedBy,
}: {
  latitude: string;
  longitude: string;
  area?: MapArea;
  /** Its own search field; without it, the search uses the form's `address` field */
  search?: { label: string; placeholder: string };
  onPoint?: (point: { latitude: string; longitude: string } | null) => void;
  texts: Texts;
  /** Id of the point's error message */
  describedBy?: string;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const picker = useRef<{ map: google.maps.Map; marker: google.maps.marker.AdvancedMarkerElement } | null>(null);
  /** Where the search put the middle of the map: not a place for the pin until the user has moved the map */
  const found = useRef<google.maps.LatLngLiteral | null>(null);
  const [point, setPoint] = useState<google.maps.LatLngLiteral | null>(
    latitude && longitude ? { lat: Number(latitude), lng: Number(longitude) } : null,
  );
  const [failed, setFailed] = useState(!MAPS_API_KEY);
  const [message, setMessage] = useState<"moved" | "moveFirst" | "addressNotFound" | null>(null);

  // Rounded to ~1 m; more digits add nothing
  const round = (n: number) => String(Math.round(n * 1e6) / 1e6);

  function place(latLng: google.maps.LatLngLiteral) {
    if (picker.current) {
      picker.current.marker.position = latLng;
      picker.current.marker.map = picker.current.map;
    }
    setPoint(latLng);
    setMessage(null);
    onPoint?.({ latitude: round(latLng.lat), longitude: round(latLng.lng) });
  }
  const placeFromMap = useEffectEvent(place);

  const showArea = useEffectEvent(() => {
    if (!picker.current || !area || point) return;
    picker.current.map.setCenter({ lat: area.latitude, lng: area.longitude });
    picker.current.map.setZoom(area.zoom);
    found.current = null;
  });

  const start = useEffectEvent((element: HTMLElement) => createMap(element, point, { interactive: true }));

  useEffect(() => {
    if (!MAPS_API_KEY || !box.current) return;
    let cancelled = false;
    start(box.current)
      .then(({ map, marker }) => {
        if (cancelled) return;
        picker.current = { map, marker };
        showArea();
        map.addListener("click", (e: google.maps.MapMouseEvent) => e.latLng && placeFromMap(e.latLng.toJSON()));
        marker.addListener("dragend", () => {
          const p = marker.position;
          if (p) placeFromMap(p instanceof google.maps.LatLng ? p.toJSON() : { lat: Number(p.lat), lng: Number(p.lng) });
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Another village was picked in the form
  useEffect(() => showArea(), [area?.latitude, area?.longitude]);

  async function find(form: HTMLFormElement | null) {
    const field = search ? searchField.current : (form?.elements.namedItem("address") as HTMLInputElement | null);
    const text = field?.value.trim();
    if (!text || !picker.current) return field?.focus();
    const result = await geocode(area ? `${text}, ${area.near}` : text);
    if (!result) return setMessage("addressNotFound");
    picker.current.map.setCenter(result);
    picker.current.map.setZoom(17);
    found.current = result;
    setMessage("moved");
  }

  function pinInMiddle() {
    const middle = picker.current?.map.getCenter()?.toJSON();
    if (!middle) return;
    const f = found.current;
    if (f && Math.abs(f.lat - middle.lat) < 1e-6 && Math.abs(f.lng - middle.lng) < 1e-6) return setMessage("moveFirst");
    place(middle);
  }

  function clear() {
    if (picker.current) picker.current.marker.map = null;
    setPoint(null);
    onPoint?.(null);
  }

  return (
    <div role="group" aria-label={texts.mapLabel} aria-describedby={describedBy} className="space-y-2.5">
      <span className="block text-label">{texts.mapLabel}</span>
      <input type="hidden" name="latitude" value={point ? round(point.lat) : ""} />
      <input type="hidden" name="longitude" value={point ? round(point.lng) : ""} />
      {failed ? (
        <p className={noticeClass.info}>{texts.mapUnavailable}</p>
      ) : (
        <>
          <p className="text-small text-muted">{texts.mapHint}</p>
          {search && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 basis-56 space-y-1.5">
                <span className="block text-small font-semibold">{search.label}</span>
                <input
                  ref={searchField}
                  type="text"
                  enterKeyHint="search"
                  autoComplete="off"
                  maxLength={200}
                  placeholder={search.placeholder}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    // Searches, and does not send the form
                    e.preventDefault();
                    void find(null);
                  }}
                  className={inputClass}
                />
              </label>
              <button type="button" onClick={() => void find(null)} className={`${buttonClass.secondary} min-h-13`}>
                <Crosshair className="size-4" aria-hidden />
                {texts.findOnMap}
              </button>
            </div>
          )}
          <div className="relative">
            <div ref={box} className="h-[min(20rem,70dvh)] w-full overflow-hidden rounded-card border border-line-strong bg-surface-2" />
            <Plus className="pointer-events-none absolute left-1/2 top-1/2 size-6 -translate-1/2 text-[#0b1b33]" aria-hidden />
            {area && <span className="pointer-events-none absolute left-3 top-3 max-w-[70%] truncate rounded-small bg-surface px-3 py-1.5 text-small font-bold">{area.name}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!search && (
              <button type="button" onClick={(e) => void find(e.currentTarget.form)} className={buttonClass.secondary}>
                <Crosshair className="size-4" aria-hidden />
                {texts.findOnMap}
              </button>
            )}
            <button type="button" onClick={pinInMiddle} aria-describedby={`${id}-keyboard`} className={buttonClass.secondary}>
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
        {message && <p className={message === "addressNotFound" ? "text-error" : ""}>{texts[message]}</p>}
        {point && (
          <p className="flex items-center gap-1.5 text-brand-strong">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {texts.locationSet}: {round(point.lat)}, {round(point.lng)}
          </p>
        )}
      </div>
    </div>
  );
}
