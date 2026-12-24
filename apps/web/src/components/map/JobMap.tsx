"use client";

import type { JobPin, UserPosition } from "@baito/contracts";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { currentTheme, subscribeToTheme } from "@/components/ThemeToggle";
import { buttonClass, noticeClass } from "@/components/ui";
import { t } from "@/lib/format";
import { MAPS_API_KEY } from "@/lib/google-maps";
import { fetchPins } from "@/lib/map/api";
import { azerbaijan, contains, groupPins, isOnePlace, nearbyRegion, needsSearch, regionOf, toBounds, toSearchBounds, type Bounds, type MapSize, type Region } from "@/lib/map/areas";
import type { JobCanvas } from "@/lib/map/canvas";
import { approximateAreas, toPinViews, withDistances } from "@/lib/map/jobs";
import { ChosenJobs, MapJobRows, type RowContext } from "./MapJobRows";
import { NearestJobs } from "./NearestJobs";
import { NearMe } from "./NearMe";

type JobMapProps = RowContext & {
  /** Of the API, as a query string */
  filters: string;
  /** Where the map opens, and moves to when the filters lead somewhere else */
  start: Region;
  /** The job type links, in one row with the buttons on wide screens */
  tabs: ReactNode;
  /** The whole list from the server: shown until the map has its jobs, and always when there is no map */
  children: ReactNode;
};

const toolbarClass = "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between";

/**
 * Jobs on a map with the same jobs in a list beside it (on phones: one of the two). Without a Google Maps key, or when
 * the map breaks, a message and the list. The visitor's position stays in this component's memory.
 */
export function JobMap({ filters, start, tabs, children, ...context }: JobMapProps) {
  const { texts } = context;
  const m = texts.map;
  const [broken, setBroken] = useState(!MAPS_API_KEY);
  const [position, setPosition] = useState<UserPosition | null>(null);

  if (!broken) {
    return (
      <MapWithList {...context} filters={filters} start={start} tabs={tabs} position={position} onPosition={setPosition} onBroken={() => setBroken(true)}>
        {children}
      </MapWithList>
    );
  }
  return (
    <div className="space-y-4">
      <div className={toolbarClass}>
        {tabs}
        <div>
          <NearMe texts={m} withMap={false} active={position !== null} onFound={setPosition} onForget={() => setPosition(null)} />
        </div>
      </div>
      <div role="status" className={noticeClass.info}>
        <p className="font-bold text-foreground">{m.unavailable}</p>
        <p>{m.unavailableText}</p>
      </div>
      {position ? <NearestJobs {...context} key={`${filters} ${position.latitude} ${position.longitude}`} filters={filters} position={position} /> : children}
    </div>
  );
}

type Search = { bounds: Bounds; filters: string; attempt: number };
type Found = { search: Search; pins: JobPin[]; truncated: boolean };

const same = (a: Search, b: Search) => a.filters === b.filters && a.attempt === b.attempt && contains(a.bounds, b.bounds) && contains(b.bounds, a.bounds);

type MapWithListProps = JobMapProps & { position: UserPosition | null; onPosition: (position: UserPosition | null) => void; onBroken: () => void };

function MapWithList({ filters, start, tabs, position, onPosition, onBroken, children, ...context }: MapWithListProps) {
  const { lang, texts } = context;
  const m = texts.map;
  const box = useRef<HTMLDivElement>(null);
  const chosenBox = useRef<HTMLElement>(null);
  const [canvas, setCanvas] = useState<JobCanvas | null>(null);
  /** On phones only one of the two is shown */
  const [view, setView] = useState<"map" | "list">("map");
  const [visible, setVisible] = useState<{ region: Region; size: MapSize } | null>(null);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState<Search | null>(null);
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  /** The page moved the map, not the visitor: what it then shows is searched without asking */
  const movedByPage = useRef<"always" | "ifNew" | null>("always");

  // ---- Search

  useEffect(() => {
    if (!bounds) return;
    const search = { bounds, filters, attempt };
    const abort = new AbortController();
    fetchPins(filters, bounds, abort.signal).then(
      ({ items, truncated }) => setFound({ search, pins: items, truncated }),
      () => !abort.signal.aborted && setFailed(search),
    );
    return () => abort.abort();
  }, [bounds, filters, attempt]);

  const search = bounds && { bounds, filters, attempt };
  const isFailed = search !== null && failed !== null && same(failed, search);
  const isLoading = !isFailed && (search === null || found === null || !same(found.search, search));
  const searchNeeded = !isLoading && bounds !== null && visible !== null && needsSearch(bounds, toBounds(visible.region), found?.truncated ?? false);

  const jobs = useMemo(() => withDistances(found?.pins ?? [], position), [found, position]);
  const chosen = jobs.filter(({ id }) => chosenIds.includes(id));
  const chosenId = chosen.length === 1 ? chosen[0].id : null;
  const groups = useMemo(() => (visible ? groupPins(jobs, visible.region, visible.size, chosenId) : []), [jobs, visible, chosenId]);

  // ---- Map

  const onRest = useEffectEvent((region: Region, size: MapSize) => {
    setVisible({ region, size });
    const move = movedByPage.current;
    movedByPage.current = null;
    if (move === "always" || (move === "ifNew" && (!bounds || needsSearch(bounds, toBounds(region), found?.truncated ?? false)))) setBounds(toSearchBounds(region));
  });

  const onChoose = useEffectEvent((id: string) => {
    const group = groups.find((each) => each.id === id);
    if (!group) return;
    if (group.pins.length > 1 && !isOnePlace(group.pins)) return moveTo(regionOf(group.pins.map((pin) => pin.position)), "ifNew");
    setChosenIds(group.pins.map((pin) => pin.id));
  });

  const breakDown = useEffectEvent(onBroken);
  const openAt = useEffectEvent(() => visible?.region ?? start);

  // Google can only be told the theme when a map is made
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => subscribeToTheme(() => setTheme(currentTheme())), []);

  useEffect(() => {
    let left = false;
    let made: JobCanvas | null = null;
    // The code of the map is loaded only here, when a map is really opened
    import("@/lib/map/google-canvas")
      .then(async ({ createGoogleCanvas }) => {
        if (left || !box.current) return;
        made = await createGoogleCanvas(box.current, { region: openAt(), dark: (theme ?? currentTheme()) === "dark", onRest: (...at) => onRest(...at), onChoose: (id) => onChoose(id), onBroken: () => breakDown() });
        if (left) made.destroy();
        else setCanvas(made);
      })
      .catch(() => !left && breakDown());
    return () => {
      left = true;
      made?.destroy();
      setCanvas(null);
    };
  }, [theme]);

  function moveTo(region: Region, searchThere: "always" | "ifNew") {
    movedByPage.current = searchThere;
    setChosenIds([]);
    canvas?.show(region);
  }

  // Another district in the filters: the map goes there
  const openedAt = useRef(start);
  const followStart = useEffectEvent(() => {
    const { latitude, longitude, latitudeDelta } = openedAt.current;
    openedAt.current = start;
    if (latitude !== start.latitude || longitude !== start.longitude || latitudeDelta !== start.latitudeDelta) moveTo(start, "always");
  });
  useEffect(() => {
    if (canvas) followStart();
  }, [canvas, start]);

  const pinViews = useMemo(() => toPinViews(groups, [...chosenIds, ...(pointedAt ? [pointedAt] : [])], texts, lang), [groups, chosenIds, pointedAt, texts, lang]);
  useEffect(() => canvas?.setPins(pinViews), [canvas, pinViews]);
  useEffect(() => {
    if (visible) canvas?.setAreas(approximateAreas(groups, visible.region));
  }, [canvas, groups, visible]);
  useEffect(() => canvas?.setVisitor(position && { ...position, label: m.visitor }), [canvas, position, m.visitor]);

  // ---- Choosing

  // The card takes the keyboard focus and gives it back to its pin
  const chosenKey = chosen.map(({ id }) => id).join();
  useEffect(() => {
    if (!chosenKey) return;
    chosenBox.current?.focus({ preventScroll: true });
    // Only as far as needed: focus() alone would move the pin out of sight
    chosenBox.current?.scrollIntoView({ block: "nearest" });
  }, [chosenKey]);

  function closeChosen() {
    const pin = groups.find(({ pins }) => pins.some(({ id }) => chosenIds.includes(id)));
    setChosenIds([]);
    if (pin) canvas?.focusPin(pin.id);
  }

  function showNearby(next: UserPosition) {
    onPosition(next);
    setView("map");
    moveTo(nearbyRegion(next), "always");
  }

  const isEmpty = found !== null && !isLoading && !isFailed && jobs.length === 0;

  return (
    <div className="space-y-3">
      <div className={toolbarClass}>
        {tabs}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <NearMe texts={m} withMap active={position !== null} onFound={showNearby} onForget={() => onPosition(null)} />
          <div role="group" aria-label={m.view} className="flex rounded-small bg-surface-2 p-0.5 lg:hidden">
            {(["map", "list"] as const).map((each) => (
              <button
                key={each}
                type="button"
                aria-pressed={view === each}
                onClick={() => setView(each)}
                className="min-h-11 rounded-small px-3.5 text-label text-muted focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-background aria-pressed:text-foreground"
              >
                  {each === "map" ? m.asMap : m.asList}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative gap-7 max-lg:space-y-4 lg:flex lg:flex-row-reverse lg:items-start">
        {/* Behind the list on phones it keeps its size: a map without one cannot move, and the list follows the map */}
        <section aria-label={m.label} className={`h-[calc(100dvh-25rem)] min-h-[min(24rem,70dvh)] overflow-hidden rounded-card border border-line bg-surface-2 lg:sticky lg:top-23 lg:h-[clamp(min(28rem,70dvh),100dvh-14rem,48rem)] lg:flex-1 ${view === "map" ? "relative" : "max-lg:invisible max-lg:absolute max-lg:inset-x-0 max-lg:top-0"}`}>
          <div ref={box} className="absolute inset-0" />
          <div className="pointer-events-none absolute inset-x-14 top-3 z-10 flex justify-center">
            <MapMessage
              texts={context.texts}
              loading={isLoading}
              failed={isFailed}
              searchNeeded={searchNeeded}
              empty={isEmpty}
              tooMany={found?.truncated ? found.pins.length : null}
              onSearch={() => visible && setBounds(toSearchBounds(visible.region))}
              onRetry={() => setAttempt(attempt + 1)}
            />
          </div>
          {chosen.length > 0 && <ChosenJobs ref={chosenBox} jobs={chosen} lang={lang} texts={texts} onClose={closeChosen} />}
        </section>

        {/* Until there is a map to look at, phones have the list below its place */}
        <div className={`min-w-0 lg:flex-1 ${canvas && view === "map" ? "max-lg:hidden" : ""}`}>
          {found === null ? (
            children
          ) : (
            <section aria-busy={isLoading}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                {/* Announced when another area or filter was searched */}
                <h2 aria-live="polite" className="text-title lg:text-heading">
                  {t(m.here, { count: jobs.length })}
                </h2>
                {position && jobs.length > 1 && <p className="text-small text-muted">{m.nearestFirst}</p>}
              </div>
              {isEmpty ? (
                <div className="space-y-4 py-6">
                  <p>{m.nothingHere}</p>
                  <button type="button" onClick={() => moveTo(azerbaijan, "always")} className={buttonClass.secondary}>
                    {m.wholeCountry}
                  </button>
                </div>
              ) : (
                // Another search starts at its first rows again
                <MapJobRows {...context} key={JSON.stringify(found.search)} jobs={jobs} step={20} onPoint={setPointedAt} />
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

type MapMessageProps = { texts: JobMapProps["texts"]; loading: boolean; failed: boolean; searchNeeded: boolean; empty: boolean; tooMany: number | null; onSearch: () => void; onRetry: () => void };

/** One line at the top of the map: what to do next, or what is wrong. */
function MapMessage({ texts, loading, failed, searchNeeded, empty, tooMany, onSearch, onRetry }: MapMessageProps) {
  const m = texts.map;
  const look = "pointer-events-auto rounded-full bg-surface px-4 text-small font-bold shadow-[0_3px_10px_rgba(11,27,51,0.25)]";
  const button = `${look} min-h-11 text-token-text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`;
  if (searchNeeded) {
    return (
      <button type="button" onClick={onSearch} className={button}>
        {m.searchHere}
      </button>
    );
  }
  if (failed) {
    return (
      <button type="button" onClick={onRetry} className={button}>
        {m.failed} {texts.retry}
      </button>
    );
  }
  const text = loading ? texts.loading : empty ? m.nothingHere : tooMany !== null ? t(m.tooMany, { count: tooMany }) : null;
  return <div role="status">{text && <p className={`${look} rounded-control! py-2`}>{text}</p>}</div>;
}
