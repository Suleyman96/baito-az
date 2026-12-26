"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type District = { slug: string; label: string };
export type Place = { id: number; name: string; latitude?: number | null; longitude?: number | null };

// Throws when the list could not be loaded, so a failure is not mistaken for a district without places
async function fetchPlaces(district: string): Promise<Place[]> {
  const res = await fetch(`/api/districts/${encodeURIComponent(district)}/locations`);
  if (!res.ok) throw new Error(`Places request failed: ${res.status}`);
  return res.json();
}

/**
 * City/district + village pair. Picking a district loads only that district's places (a city or district
 * can have hundreds), so the page does not carry all of Azerbaijan's ~4,600 places. The server renders the
 * initially chosen district's places (`places`), so that choice also works without JavaScript.
 */
export function LocationSelect({
  districts,
  district: initialDistrict,
  location,
  places: initialPlaces,
  labels,
  className,
  villageName = "location",
  invalid = false,
  describedBy,
  requiredError,
  onPlace,
  onInitialPlace,
}: {
  districts: District[];
  district?: string;
  location?: number;
  /** Places of the initial district, when the server already has them */
  places?: Place[];
  /** loading, loadFailed: shown in the village select while its list loads, or when it could not be loaded */
  labels: { allDistricts: string; allVillages: string; loading: string; loadFailed: string };
  className: string;
  /** Form field name of the village select */
  villageName?: string;
  /** The village has an error; `describedBy` is the id of its message */
  invalid?: boolean;
  describedBy?: string;
  /** The village must be chosen; the message when it is not (useLiveValidation) */
  requiredError?: string;
  /** The user picked another village, or a district (then without a village) */
  onPlace?: (district: string, place: Place | undefined) => void;
  /** The initial village (`location`), once its district's list has loaded; not called when `places` has it already */
  onInitialPlace?: (place: Place) => void;
}) {
  const [district, setDistrict] = useState(initialDistrict ?? "");
  const [village, setVillage] = useState(location ? String(location) : "");
  const [places, setPlaces] = useState<Place[]>(initialPlaces ?? []);
  const [loading, setLoading] = useState(!!initialDistrict && !initialPlaces);
  const districtSelect = useRef<HTMLSelectElement>(null);
  // The district whose places failed to load; opening the village select tries again
  const [failed, setFailed] = useState("");
  // Loaded lists, so switching back to a district does not fetch again; the latest choice wins a race
  const cache = useRef(new Map<string, Place[]>(initialDistrict && initialPlaces ? [[initialDistrict, initialPlaces]] : []));
  const latest = useRef(initialDistrict ?? "");
  const latestVillage = useRef(village);

  function load(slug: string) {
    latest.current = slug;
    setFailed("");
    const cached = cache.current.get(slug);
    if (!slug || cached) {
      setPlaces(cached ?? []);
      setLoading(false);
      return;
    }
    setPlaces([]);
    setLoading(true);
    fetchPlaces(slug).then(
      (list) => {
        cache.current.set(slug, list);
        if (latest.current !== slug) return;
        setPlaces(list);
        setLoading(false);
      },
      // Not cached, so the next attempt asks the server again
      () => {
        if (latest.current !== slug) return;
        setPlaces([]);
        setFailed(slug);
        setLoading(false);
      },
    );
  }

  function pick(slug: string) {
    setDistrict(slug);
    setVillage("");
    latestVillage.current = "";
    load(slug);
    onPlace?.(slug, undefined);
  }

  // The browser reports a choice twice: "input", then "change". A form that draws itself anew on "input"
  // (useLiveValidation, the job's preview) set these selects back to their old value before "change" came, so the
  // choice was lost. They take it on "input"; "change" is for browsers that send only that
  function chooseDistrict(slug: string) {
    if (slug !== latest.current) pick(slug);
  }
  function chooseVillage(id: string) {
    if (id === latestVillage.current) return;
    latestVillage.current = id;
    setVillage(id);
    onPlace?.(district, places.find((p) => String(p.id) === id));
  }

  // React hears no change event for a district picked before the page's scripts had started, or put back by the
  // browser when the person returns to the page: the district showed, but its villages never came
  const catchUp = useEffectEvent(() => {
    const shown = districtSelect.current?.value ?? "";
    if (shown !== latest.current) pick(shown);
  });
  useEffect(() => {
    catchUp();
    // The browser may put the fields back after React has started
    const later = () => setTimeout(catchUp);
    if (document.readyState !== "complete") addEventListener("load", later);
    addEventListener("pageshow", later);
    return () => {
      removeEventListener("load", later);
      removeEventListener("pageshow", later);
    };
  }, []);

  const foundInitial = useEffectEvent((place: Place | undefined) => {
    // Unless another one was picked meanwhile
    if (place && village === String(place.id)) onInitialPlace?.(place);
  });

  // A district chosen before (e.g. kept after a form error) whose places the server did not send
  useEffect(() => {
    if (initialDistrict && !initialPlaces) {
      fetchPlaces(initialDistrict).then(
        (list) => {
          cache.current.set(initialDistrict, list);
          if (latest.current !== initialDistrict) return;
          setPlaces(list);
          setLoading(false);
          foundInitial(list.find((p) => p.id === location));
        },
        () => {
          if (latest.current !== initialDistrict) return;
          setFailed(initialDistrict);
          setLoading(false);
        },
      );
    }
  }, [initialDistrict, initialPlaces, location]);

  return (
    <>
      <select
        ref={districtSelect}
        name="district"
        value={district}
        onInput={(e) => chooseDistrict(e.currentTarget.value)}
        onChange={(e) => chooseDistrict(e.target.value)}
        aria-label={labels.allDistricts}
        className={className}
      >
        <option value="">{labels.allDistricts}</option>
        {districts.map((d) => (
          <option key={d.slug} value={d.slug}>
            {d.label}
          </option>
        ))}
      </select>
      <select
        name={villageName}
        value={village}
        onInput={(e) => chooseVillage(e.currentTarget.value)}
        onChange={(e) => chooseVillage(e.target.value)}
        onFocus={() => failed && load(failed)}
        aria-label={labels.allVillages}
        required={!!requiredError}
        data-required={requiredError}
        aria-invalid={!!failed || invalid || undefined}
        aria-describedby={describedBy}
        // Not disabled while it loads: Tab right after choosing a district would skip it
        aria-busy={loading}
        className={className}
      >
        <option value="">{loading ? labels.loading : failed ? labels.loadFailed : labels.allVillages}</option>
        {places.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </>
  );
}
