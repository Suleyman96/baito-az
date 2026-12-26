"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatPlace } from "@/lib/format";
import { MAPS_API_KEY } from "@/lib/google-maps";
import { LocationSelect, type Place } from "./LocationSelect";
import { MapPicker, type MapArea } from "./maps/MapPicker";
import { FieldGroup, inputClass, noticeClass } from "./ui";

export type District = { slug: string; label: string; latitude: number | null; longitude: number | null };
type Workplace = "PLACE" | "COMPANY" | "PIN";
const WORKPLACES: readonly string[] = ["PLACE", "COMPANY", "PIN"] satisfies Workplace[];

/**
 * Where a job is: its village or town and, on the map, the middle of it, the company's own point or a pin. Only what
 * is possible is offered: the company's point when it has one, and a new pin when the site has a map.
 */
export function PlaceFields({
  dict,
  districts,
  places,
  values: v,
  employer,
  error,
}: {
  dict: Dictionary;
  districts: District[];
  /** Places of the district in `values`, when the server already has them */
  places?: Place[];
  values: Record<string, string>;
  employer: { privatePerson: boolean; hasPoint: boolean };
  error: (field: "locationId" | "workplace") => string | undefined;
}) {
  const id = useId();
  const t = dict.postJob;
  const w = t.workplace;
  const options = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState(v.latitude && v.longitude ? { latitude: v.latitude, longitude: v.longitude } : null);
  const saved = WORKPLACES.includes(v.workplace) ? (v.workplace as Workplace) : "PLACE";
  const [workplace, setWorkplace] = useState<Workplace>(saved === "COMPANY" && !employer.hasPoint ? "PLACE" : saved);
  const [changed, setChanged] = useState(false);
  /** The village that the choice was made for */
  const chosenIn = useRef(v.locationId);
  const [district, setDistrict] = useState(v.district);
  const [village, setVillage] = useState(places?.find((p) => String(p.id) === v.locationId));

  const offered: { value: Workplace; label: string; hint: string }[] = [
    { value: "PLACE", label: w.place, hint: w.placeHint },
    ...(employer.hasPoint ? [{ value: "COMPANY" as const, label: employer.privatePerson ? w.privatePoint : w.company, hint: w.companyHint }] : []),
    ...(MAPS_API_KEY ? [{ value: "PIN" as const, label: w.pin, hint: w.pinHint }] : pin ? [{ value: "PIN" as const, label: w.pinKept, hint: w.pinKeptHint }] : []),
  ];

  // Chosen before the page's scripts had started
  useEffect(() => {
    const checked = options.current?.querySelector<HTMLInputElement>("input:checked")?.value;
    if (checked) setWorkplace(checked as Workplace);
  }, []);

  function onPlace(slug: string, place: Place | undefined) {
    setDistrict(slug);
    setVillage(place);
    if (!place) return;
    // The pin, or "at the company", was about the other village
    const other = !!chosenIn.current && chosenIn.current !== String(place.id) && workplace !== "PLACE";
    if (other) {
      setWorkplace("PLACE");
      setPin(null);
    }
    setChanged(other);
    chosenIn.current = String(place.id);
  }

  const inDistrict = districts.find((d) => d.slug === district);
  const point = village?.latitude != null ? village : inDistrict;
  const area: MapArea | undefined =
    inDistrict && point?.latitude != null && point.longitude != null
      ? {
          name: village ? formatPlace({ name: village.name, district: inDistrict }, dict) : inDistrict.label,
          // Place names are known to the search in Azerbaijani
          near: [village?.name, inDistrict.label, "Azərbaycan"].filter(Boolean).join(", "),
          latitude: point.latitude,
          longitude: point.longitude,
          zoom: village?.latitude != null ? 14 : 10,
        }
      : undefined;
  const problem = error("workplace");

  return (
    <>
      {/* District + village; the error belongs to the village select */}
      <FieldGroup label={t.location} error={error("locationId")} noteId="location-note" required>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <LocationSelect
            districts={districts}
            district={v.district || undefined}
            location={v.locationId ? Number(v.locationId) : undefined}
            places={places}
            labels={{ allDistricts: t.chooseDistrict, allVillages: t.chooseVillage, loading: dict.home.loading, loadFailed: dict.errorPage.placesFailed }}
            villageName="locationId"
            className={inputClass}
            invalid={!!error("locationId")}
            describedBy={error("locationId") ? "location-note" : undefined}
            requiredError={t.errors.locationRequired}
            onPlace={onPlace}
            onInitialPlace={setVillage}
          />
        </div>
      </FieldGroup>

      {offered.length === 1 ? (
        <>
          <input type="hidden" name="workplace" value="PLACE" />
          <p className={noticeClass.info}>{w.onlyPlace}</p>
        </>
      ) : (
        <FieldGroup label={w.label} error={problem} noteId={`${id}-error`}>
          <div ref={options} className="space-y-1">
            {offered.map(({ value, label, hint }) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
                <input
                  type="radio"
                  name="workplace"
                  value={value}
                  checked={workplace === value}
                  onChange={() => {
                    setWorkplace(value);
                    setChanged(false);
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                />
                <span className="min-w-0">
                  <span className="block text-label">{label}</span>
                  <span className="block text-small text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </FieldGroup>
      )}
      {changed && (
        <p role="status" data-field-status className={noticeClass.warning}>
          {w.changed}
        </p>
      )}
      {employer.privatePerson && workplace !== "PLACE" && <p className={noticeClass.info}>{w.privateNote}</p>}
      {workplace === "PIN" &&
        (MAPS_API_KEY ? (
          <MapPicker
            latitude={pin?.latitude ?? ""}
            longitude={pin?.longitude ?? ""}
            onPoint={setPin}
            area={area}
            search={{ label: w.searchLabel, placeholder: w.searchPlaceholder }}
            texts={{ ...dict.account, ...dict.mapPicker, mapLabel: w.mapLabel, mapHint: w.mapHint, findOnMap: w.search, addressNotFound: w.notFound, mapUnavailable: w.mapUnavailable }}
            describedBy={problem ? `${id}-error` : undefined}
          />
        ) : (
          <>
            <input type="hidden" name="latitude" value={pin?.latitude ?? ""} />
            <input type="hidden" name="longitude" value={pin?.longitude ?? ""} />
          </>
        ))}
    </>
  );
}
